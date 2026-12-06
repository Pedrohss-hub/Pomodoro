/* Contêiner "Gráficos financeiros": barras, barras agrupadas, empilhadas, linhas e rosca em dinheiro, desenhados por js/core/desenho.js.
   Cada gráfico escolhe DE ONDE vêm os dados:
   - "Tabela pronta da planilha": você calcula na própria planilha (fórmulas suas) e o site só LÊ o resultado (aba + intervalo, ex.: Resumo!A1:C13), sem pesar o site.
     Primeira coluna = rótulos, demais colunas = números (uma série por coluna; o nome vem da primeira linha, se for cabeçalho). Aceita "R$ 1.234,56", "-R$ 28,81", "41,4%".
   - "Lançamentos": o site calcula, na hora, a partir da fonte dos lançamentos (js/core/financeiro.js): gasto por categoria, por mês, entrada × saída,
     saldo por mês e faturas do cartão. Segue o período da página (js/core/periodo.js). Só gastos MEUS; previstos de data futura ficam de fora (menos nas faturas).
   Opções por gráfico (⚙): título, tipo, origem, formato (moeda | número | percentual), valor em cada barra, cores das categorias (e ícone no nome), ordenar, largura (meia | inteira).
   Configuração: { titulo, graficos: [...] }. Quem é novo começa sem nenhum e cria pelo ⚙ ou pelos botões do bloco vazio. Os valores levam .valor (ocultar valores).
   A leitura da planilha é guardada por 10 min neste aparelho (sem internet mostra o último que leu). Criado pela tela com "+ Contêiner".
   Carregue depois de desenho.js, financeiro.js, fontes-ui.js, periodo.js, moeda.js e categorias.js. Estilo: css/financeiro.css (gx-*, dg-*). */
Containers.registrar('graficosfin', ctx => {
  const h = Util.h, TTL = 10 * 60 * 1000;
  const graficos = JSON.parse(JSON.stringify(ctx.def().graficos || []));
  const persistir = () => ctx.ajustar({ graficos });
  const CACHE = 'ct-cache-' + ctx.id, cache = (typeof LS !== 'undefined' ? LS.get(CACHE, null) : null) || {};
  const salvarCache = () => { try { LS.set(CACHE, cache); } catch (e) { /* cache é só um extra */ } };
  const TIPOS = [['barras', 'Barras'], ['agrupadas', 'Barras agrupadas (uma por série)'], ['empilhadas', 'Barras empilhadas'], ['linhas', 'Linhas'], ['rosca', 'Rosca (pizza com furo)']];
  const FORMATOS = [['moeda', 'Dinheiro'], ['numero', 'Número'], ['percentual', 'Percentual']];
  const corCss = (v, padrao) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || padrao;
  const novoId = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const sufixoCat = r => String(r).replace(/^[^\p{L}\p{N}]+/u, '').trim();           // "🎡 Lazer" → "Lazer" (o rótulo da planilha pode trazer emoji)

  const raiz = h('section', 'box gx-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="gx-titulo"></h2>
      <div class="acoes-topo"><button type="button" class="mini gx-engrenagem" title="Configurar os gráficos" aria-label="Configurar os gráficos">⚙</button></div>
    </div>
    <div class="gx-vazio" hidden></div>
    <div class="gx-grade"></div>`;
  const q = s => raiz.querySelector(s);
  const c = () => Object.assign({ titulo: 'Gráficos' }, ctx.def());
  const vivos = new Map();                                                         // id do gráfico -> { card, corpo, nota, inst }

  /* ---------- os dados de um gráfico ---------- */
  async function lerTabela(g, forcar) {
    const chave = g.aba + '!' + g.intervalo, c0 = cache[chave];
    if (!forcar && c0 && Date.now() - c0.em < TTL) return { d: c0.d, nota: '' };
    try {
      Util.exigirInternet();
      const d = await Sheets.ler(g.aba, g.intervalo, { retorno: ['exibidos', 'valores'], limite: 500 });
      if (!d || !d.ok) throw new Error((d && d.erro) || 'a planilha não respondeu');
      cache[chave] = { em: Date.now(), d: { exibidos: d.exibidos, valores: d.valores } }; salvarCache();
      return { d: cache[chave].d, nota: '' };
    } catch (err) {
      if (c0) return { d: c0.d, nota: 'Sem conexão com a planilha: mostrando o que foi lido da última vez.' };
      throw err;
    }
  }
  async function calcular(g, forcar) {
    if (g.origem === 'lancamentos') {
      if (!g.fonte) return { aviso: 'Escolha a fonte dos lançamentos no ⚙.' };
      if (!Fontes.obter(g.fonte)) return { aviso: 'A fonte escolhida não existe mais. Escolha outra no ⚙.' };
      let reg = Fontes.registrosEmCache(g.fonte);
      if (!reg || forcar) { await Fontes.ler(g.fonte, { forcar: !!forcar }); reg = Fontes.registrosEmCache(g.fonte); }
      if (!reg) return { aviso: 'Ainda sem dados da fonte.' };
      const faltando = (reg.meta && reg.meta.faltando) || [];
      if (faltando.some(k => k === 'data' || k === 'valor')) return { aviso: 'Faltam colunas na aba: ' + faltando.join(', ') + '.' };
      return { t: Financeiro.agregar(Financeiro.normalizar(reg.registros), g.preset || 'gasto-categoria', Periodo.atual(), { previstos: g.previstos }), nota: '' };
    }
    if (!g.aba || !g.intervalo) return { aviso: 'Informe a aba e o intervalo no ⚙ (ex.: Resumo!A1:C13).' };
    const r = await lerTabela(g, forcar);
    return { t: Financeiro.lerTabela(r.d, { cabecalho: g.cabecalho !== false }), nota: r.nota };
  }
  // do que foi calculado para o que o Desenho entende: ordem, cores e formato
  function paraDesenho(g, t) {
    let rotulos = t.rotulos.slice(), series = t.series.map(s => Object.assign({}, s, { valores: s.valores.slice() })), cats = (t.categorias || rotulos.map(sufixoCat)).slice();
    if (g.ordenar === 'desc' && series.length) {
      const ordem = rotulos.map((_, i) => i).sort((a, b) => (series.reduce((s, x) => s + (x.valores[b] || 0), 0)) - (series.reduce((s, x) => s + (x.valores[a] || 0), 0)));
      rotulos = ordem.map(i => rotulos[i]); cats = ordem.map(i => cats[i]); series.forEach(s => { s.valores = ordem.map(i => s.valores[i]); });
    }
    const PAPEL = { entrada: corCss('--ok', '#1d7a55'), saida: corCss('--erro', '#B3261E'), minha: corCss('--destaque', '#4B3BFF'), outras: corCss('--aviso', '#B35A00') };
    series.forEach(s => { if (s.papel && PAPEL[s.papel]) s.cor = PAPEL[s.papel]; });
    if (g.corCategoria !== false && series.length === 1 && (g.tipo === 'barras' || g.tipo === 'rosca')) {
      const cores = cats.map(n => { try { return n ? Categorias.financeiro.cor(n) || '' : ''; } catch (e) { return ''; } });
      if (cores.some(Boolean)) series[0].cores = cores.map(x => x || undefined);
      rotulos = rotulos.map((r, i) => { try { return cats[i] && !/^\p{Extended_Pictographic}/u.test(r) ? Categorias.financeiro.rotulo(cats[i]) : r; } catch (e) { return r; } });
    }
    return { tipo: g.tipo || 'barras', rotulos, series, formato: g.formato || 'moeda', valores: g.valores !== false, titulo: g.titulo || 'Gráfico' };
  }
  async function atualizarUm(g, forcar) {
    const v = vivos.get(g.id); if (!v) return;
    v.nota.textContent = ''; v.corpo.classList.remove('erro');
    let r;
    try { if (!v.inst) v.corpo.replaceChildren(h('p', 'dg-vazio', 'Carregando…')); r = await calcular(g, forcar); }
    catch (err) { v.corpo.classList.add('erro'); v.corpo.replaceChildren(h('p', 'dg-vazio', 'Não consegui ler: ' + (err && err.message || err))); v.inst = null; return; }
    if (!vivos.has(g.id) || vivos.get(g.id) !== v) return;                          // o gráfico foi removido enquanto lia
    if (r.aviso) { v.corpo.replaceChildren(h('p', 'dg-vazio', r.aviso)); v.inst = null; return; }
    const d = paraDesenho(g, r.t); v.nota.textContent = r.nota || '';
    if (v.inst && v.corpo.contains(v.inst.el)) v.inst.atualizar(d); else { v.corpo.replaceChildren(); v.inst = Desenho.grafico(d); v.corpo.append(v.inst.el); }
  }

  /* ---------- o quadro ---------- */
  function montar() {
    q('.gx-titulo').textContent = c().titulo;
    const grade = q('.gx-grade'), vazio = q('.gx-vazio'); grade.replaceChildren(); vivos.clear(); vazio.replaceChildren();
    vazio.hidden = graficos.length > 0;
    if (!graficos.length) {
      vazio.append(h('p', null, 'Nenhum gráfico ainda. Escolha um jeito de começar:'));
      const b1 = h('button', 'gx-btn', '+ Gráfico de uma tabela da planilha'), b2 = h('button', 'gx-btn', '+ Gráficos prontos dos lançamentos');
      b1.type = b2.type = 'button'; b1.onclick = () => { graficos.push(novo('tabela')); persistir(); montar(); abrirConfig(); }; b2.onclick = () => { prontos(); persistir(); montar(); carregarTodos(); };
      vazio.append(b1, b2); return;
    }
    graficos.forEach(g => {
      const card = h('article', 'gx-card' + (g.largura === 'inteira' ? ' inteira' : '')), corpo = h('div', 'gx-corpo'), nota = h('p', 'gx-nota');
      card.append(h('h3', 'gx-card-t', g.titulo || 'Gráfico'), corpo, nota); grade.append(card);
      vivos.set(g.id, { card, corpo, nota, inst: null });
    });
  }
  const carregarTodos = forcar => graficos.forEach(g => atualizarUm(g, forcar));
  const novo = origem => ({ id: novoId(), titulo: origem === 'tabela' ? 'Novo gráfico' : 'Gasto por categoria', tipo: 'barras', origem, aba: '', intervalo: '', cabecalho: true, fonte: origem === 'lancamentos' && Fontes.obter('transacoes') ? 'transacoes' : '', preset: 'gasto-categoria', formato: 'moeda', valores: true, corCategoria: true, ordenar: '', largura: 'meia' });
  function prontos() {
    const fonte = Fontes.obter('transacoes') ? 'transacoes' : '';
    ['gasto-categoria', 'entrada-saida', 'faturas'].forEach((p, i) => { const pr = Financeiro.PRESETS.find(x => x.id === p); graficos.push(Object.assign(novo('lancamentos'), { titulo: pr.nome, preset: p, tipo: pr.tipo, fonte, largura: i === 1 ? 'inteira' : 'meia' })); });
  }

  /* ---------- ⚙ ---------- */
  const rot = (texto, el, cls) => { const l = h('label', 'gx-campo' + (cls ? ' ' + cls : '')); l.append(h('span', null, texto), el); return l; };
  const sel = (opcoes, valor, aoMudar, rotulo) => { const s = h('select'); if (rotulo) s.setAttribute('aria-label', rotulo); opcoes.forEach(([k, t]) => s.append(new Option(t, k))); s.value = valor; s.onchange = () => aoMudar(s.value); return s; };
  const txt = (valor, aoMudar, ph, rotulo) => { const i = h('input'); i.type = 'text'; i.value = valor || ''; i.placeholder = ph || ''; if (rotulo) i.setAttribute('aria-label', rotulo); i.onchange = () => aoMudar(i.value.trim()); return i; };
  const cx = (texto, marcado, aoMudar) => { const l = h('label', 'gx-caixa'), i = h('input'); i.type = 'checkbox'; i.checked = marcado; i.onchange = () => aoMudar(i.checked); l.append(i, h('span', null, texto)); return l; };
  let aberto = null, apagando = null;
  const aplicar = (g, forcar) => { persistir(); const v = vivos.get(g.id); if (v) v.card.querySelector('.gx-card-t').textContent = g.titulo || 'Gráfico'; if (v) v.card.classList.toggle('inteira', g.largura === 'inteira'); atualizarUm(g, forcar); };
  function editor() {
    const caixa = h('div', 'gx-editor');
    const desenhar = () => {
      caixa.replaceChildren();
      graficos.forEach((g, i) => {
        const bloco = h('div', 'gx-ed-card'), topo = h('div', 'gx-ed-topo');
        const nome = h('button', 'gx-ed-nome', (g.titulo || 'Gráfico')); nome.type = 'button'; nome.setAttribute('aria-expanded', String(aberto === g.id)); nome.onclick = () => { aberto = aberto === g.id ? null : g.id; desenhar(); };
        const bt = (t, titulo, fn, cls) => { const b = h('button', 'mini' + (cls ? ' ' + cls : ''), t); b.type = 'button'; b.title = b.ariaLabel = titulo; b.onclick = fn; return b; };
        const mover = d => { const j = i + d; if (j < 0 || j >= graficos.length) return; [graficos[i], graficos[j]] = [graficos[j], graficos[i]]; persistir(); montar(); carregarTodos(); desenhar(); };
        const pede = apagando === g.id;
        topo.append(nome, bt('↑', 'Subir', () => mover(-1)), bt('↓', 'Descer', () => mover(1)), bt('⧉', 'Duplicar', () => { const cp = JSON.parse(JSON.stringify(g)); cp.id = novoId(); cp.titulo += ' (cópia)'; graficos.splice(i + 1, 0, cp); persistir(); montar(); carregarTodos(); desenhar(); }),
          bt(pede ? 'Remover?' : '✕', pede ? 'Confirmar: remover este gráfico (não apaga nada da planilha)' : 'Remover', () => { if (!pede) { apagando = g.id; desenhar(); setTimeout(() => { if (apagando === g.id) { apagando = null; if (caixa.isConnected) desenhar(); } }, 4000); return; } apagando = null; graficos.splice(i, 1); persistir(); montar(); carregarTodos(); desenhar(); }, pede ? 'perigo' : ''));
        bloco.append(topo);
        if (aberto === g.id) {
          const corpo = h('div', 'gx-ed-corpo');
          corpo.append(rot('Título', txt(g.titulo, v => { g.titulo = v; nome.textContent = v || 'Gráfico'; aplicar(g); }, 'Nome do gráfico', 'Título do gráfico')));
          corpo.append(rot('Tipo', sel(TIPOS, g.tipo || 'barras', v => { g.tipo = v; aplicar(g); }, 'Tipo de gráfico')));
          corpo.append(rot('De onde vêm os dados', sel([['tabela', 'Tabela pronta da planilha (você calcula no Sheets)'], ['lancamentos', 'Lançamentos (o site calcula na hora)']], g.origem || 'tabela', v => { g.origem = v; if (v === 'lancamentos' && !g.fonte && Fontes.obter('transacoes')) g.fonte = 'transacoes'; aplicar(g); desenhar(); }, 'Origem dos dados')));
          if ((g.origem || 'tabela') === 'tabela') {
            corpo.append(rot('Aba da planilha', txt(g.aba, v => { g.aba = v; aplicar(g, true); }, 'Ex.: Resumo', 'Aba da planilha')));
            corpo.append(rot('Intervalo', txt(g.intervalo, v => { g.intervalo = v.toUpperCase(); aplicar(g, true); }, 'Ex.: A1:C13', 'Intervalo')));
            corpo.append(cx('A primeira linha do intervalo é o cabeçalho (nome das séries)', g.cabecalho !== false, v => { g.cabecalho = v; aplicar(g); }));
            corpo.append(h('p', 'dica', 'Primeira coluna = rótulos; as outras = números (cada uma vira uma série). O site só lê; a conta é a da sua planilha.'));
          } else {
            corpo.append(FontesUI.campo({ valor: () => g.fonte || '', get eu() { return g.titulo; }, nenhuma: 'Nenhuma (escolha uma)', aoEscolher: id => { g.fonte = id; aplicar(g, true); } }).montar());
            corpo.append(rot('Gráfico pronto', sel(Financeiro.PRESETS.map(p => [p.id, p.nome]), g.preset || 'gasto-categoria', v => { g.preset = v; const p = Financeiro.PRESETS.find(x => x.id === v); if (p) { g.tipo = p.tipo; g.formato = p.formato; } aplicar(g); desenhar(); }, 'Gráfico pronto')));
            corpo.append(cx('Incluir lançamentos previstos (data futura)', !!g.previstos, v => { g.previstos = v; aplicar(g); }));
          }
          corpo.append(rot('Formato dos valores', sel(FORMATOS, g.formato || 'moeda', v => { g.formato = v; aplicar(g); }, 'Formato dos valores')));
          corpo.append(cx('Mostrar o valor em cada barra', g.valores !== false, v => { g.valores = v; aplicar(g); }));
          corpo.append(cx('Usar as cores e ícones das categorias financeiras', g.corCategoria !== false, v => { g.corCategoria = v; aplicar(g); }));
          corpo.append(rot('Ordem', sel([['', 'Como está'], ['desc', 'Maior primeiro']], g.ordenar || '', v => { g.ordenar = v; aplicar(g); }, 'Ordem')));
          corpo.append(rot('Largura', sel([['meia', 'Meia (dois por linha)'], ['inteira', 'Inteira']], g.largura || 'meia', v => { g.largura = v; aplicar(g); }, 'Largura')));
          bloco.append(corpo);
        }
        caixa.append(bloco);
      });
      const mais = h('button', 'gx-btn', '+ Gráfico de tabela da planilha'), mais2 = h('button', 'gx-btn', '+ Gráfico dos lançamentos'); mais.type = mais2.type = 'button';
      mais.onclick = () => { const g = novo('tabela'); graficos.push(g); aberto = g.id; persistir(); montar(); carregarTodos(); desenhar(); };
      mais2.onclick = () => { const g = novo('lancamentos'); graficos.push(g); aberto = g.id; persistir(); montar(); carregarTodos(); desenhar(); };
      const acoes = h('div', 'gx-ed-acoes'); acoes.append(mais, mais2); caixa.append(acoes);
    };
    desenhar(); return caixa;
  }
  const CAMPOS = [{ chave: 'titulo', rotulo: 'Título do quadro', tipo: 'texto' }, { tipo: 'custom', montar: editor }];
  const abrirConfig = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Gráficos financeiros · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: c, aoMudar: (k, v) => { ctx.ajustar({ [k]: v }); q('.gx-titulo').textContent = c().titulo; Painel.titulo(c().titulo); } });
  q('.gx-engrenagem').onclick = abrirConfig;

  const doPeriodo = g => g.origem === 'lancamentos';
  document.addEventListener('periodo-mudou', () => { if (raiz.isConnected) graficos.filter(doPeriodo).forEach(g => atualizarUm(g)); });
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && ev.detail) graficos.filter(g => doPeriodo(g) && g.fonte === ev.detail.id).forEach(g => atualizarUm(g)); });
  document.addEventListener('fontes-mudou', () => { if (raiz.isConnected) graficos.filter(doPeriodo).forEach(g => atualizarUm(g)); });
  ['moeda-mudou', 'categorias-mudou', 'contas-mudou'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) carregarTodos(); }));

  return {
    raiz,
    iniciar() { montar(); if (ctx.visivel()) carregarTodos(); },
    aparecer() { carregarTodos(); }
  };
});