/* Tipo de container "agenda": lê uma aba (Status, ID, Descrição, Horas, Categoria, Rest, Data), mostra a lista ordenada por data
   e deixa concluir, editar, adicionar e excluir itens (grava na planilha pelo Sheets).
   Repetir (só ao criar um item novo): "A cada N dias", "Todo mês" ou "Todo ano" + quantas vezes. O site grava uma linha comum para cada data
   (sem coluna nova na planilha); acabaram as datas, é só criar o item de novo.
   Edição rápida: clique no item e ele vira um formulário na própria linha (Enter salva, Esc cancela). A tela muda NA HORA e a gravação
   vai em segundo plano, em fila (a linha de status mostra "Salvando…"); só os campos que mudaram são enviados, e a agenda NÃO é relida
   depois de gravar. Se o script recusar, a mudança é desfeita e você é avisado.
   Oferece aos outros containers: 'agenda-itens' (a lista) e 'agenda-config' ({ vermelho, amarelo }, para colorir pelo prazo igual à lista).
   Configuração (em js/paginas.js): { aba, intervalo, vermelho, amarelo, concluidas, titulo, altura }.
     altura = altura máxima da lista, em rem (1 rem ≈ 16 px); passou disso, a lista rola (padrão 32).
     alturaModo = 'fixa' (padrão) | 'auto': em tela larga a agenda ocupa a altura da linha do layout (acompanha o bloco ao lado) e a lista rola por dentro; em tela estreita vale "altura".
     corCategoria = true pinta a etiqueta da categoria com a cor dela (Categorias e cores, js/core/categorias.js); desligado = como sempre. */
Containers.registrar('agenda', ctx => {
  const PADRAO = { titulo: 'Agenda', fonte: '', aba: '', intervalo: '', vermelho: 7, amarelo: 30, concluidas: false, altura: 32, alturaModo: 'fixa', corCategoria: false };
  const a = () => Object.assign({}, PADRAO, ctx.def());              // configuração de agora (padrão + o que você mudou)
  const CACHE = 'ct-cache-' + ctx.id, TTL = 10 * 60 * 1000, REGEX = Util.REGEX_INTERVALO;
  const salvo = LS.get(CACHE, null) || {};
  const est = { itens: salvo.itens || [], meta: salvo.meta || null, sig: salvo.sig || '', em: salvo.em || 0, carregando: false, erro: '' };
  // de onde vem: uma FONTE (Fontes, js/core/fontes.js) ou, sem fonte, a aba e as células guardadas neste contêiner (como sempre)
  const fonteId = () => a().fonte || '';
  const semOrigem = () => !fonteId() && !(a().aba && a().intervalo);
  const sig = () => { const id = fonteId(), f = id ? Fontes.obter(id) : null; return id ? 'fonte:' + id + ':' + (f ? JSON.stringify([f.aba, f.intervalo, f.linhaCabecalho, f.campos]) : '') : a().aba + '!' + a().intervalo; };
  const salvarCache = () => LS.set(CACHE, { itens: est.itens.filter(x => !x.pend), meta: est.meta, sig: est.sig, em: est.em });   // item ainda não gravado fica de fora
  let seq = 0, ed = null, pend = 0, fila = Promise.resolve(), mudancas = 0;   // ed = edição aberta na lista; pend = gravações no ar; mudancas = conta as mudanças feitas na tela
  est.itens.forEach(x => { x.uid = ++seq; });                                // uid: identifica o item na tela (a linha da planilha ainda pode não existir)
  const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const h = Util.h;
  const p2 = n => String(n).padStart(2, '0');

  /* ---------- HTML do container (só texto fixo: nada digitado por você entra aqui) ---------- */
  const raiz = h('section', 'box ag-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="ag-titulo"></h2>
      <div class="acoes-topo">
        <button type="button" class="mini ag-nova" title="Adicionar item na agenda">+ Novo</button>
        <button type="button" class="mini ag-atualizar" title="Atualizar agenda" aria-label="Atualizar agenda">↻</button>
        <button type="button" class="mini ag-engrenagem" title="De onde ler" aria-label="Configurar a agenda" aria-expanded="false">⚙</button></div>
    </div>
    <p class="status-linha ag-status" role="status"></p>
    <div class="ag-lista"></div>`;
  const q = s => raiz.querySelector(s);
  // outros containers (ex.: o gráfico semanal) leem os itens da agenda por aqui
  ctx.publicar('agenda-itens', () => est.itens);
  ctx.publicar('agenda-config', () => [{ vermelho: a().vermelho, amarelo: a().amarelo }]);   // os gráficos usam as mesmas faixas de prazo
  const avisarMudou = () => Util.avisar('agenda-atualizada');
  const lista = q('.ag-lista');
  Categorias.agenda.fornecer('agenda:' + ctx.id, () => est.itens.map(x => x.cat));      // o editor de categorias mostra os nomes que a agenda já usa
  // etiqueta da categoria; com a opção "Cor das categorias" ligada, leva a cor dela (se tiver)
  const etiqueta = cat => {
    const t = h('span', 'ag-tag', cat), k = a().corCategoria ? Categorias.agenda.cor(cat) : '';
    if (k) { t.classList.add('cat-cor'); t.style.setProperty('--cat', k); }
    return t;
  };

  raiz.append(h('datalist')); raiz.lastChild.id = 'ag-cats-' + ctx.id;   // sugestões de categoria para a edição na linha

  /* ---------- ler: linhas da planilha -> itens [{desc, hora, cat, feita, t:[ano, mês, dia]}] ordenados por data e hora ---------- */
  // As colunas são achadas pelo cabeçalho (Status, Descrição, Horas, Categoria, Data) se ele estiver no intervalo;
  // sem cabeçalho, vale a ordem Status, ID, Descrição, Horas, Categoria, Rest, Data.
  const letra = n => { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
  const numCol = s => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
  function converter(r) {
    const ex = r.exibidos || [], va = r.valores || [];
    const m0 = /^([A-Z]+)(\d+)/.exec(r.intervalo || ''), c0 = m0 ? numCol(m0[1]) : 1, l0 = m0 ? +m0[2] : 1;   // canto superior esquerdo lido
    let col = { st: 0, desc: 2, hora: 3, cat: 4, data: 6 }, ini = 0;
    for (let i = 0; i < Math.min(ex.length, 8); i++) {
      const l = ex[i].map(c => String(c).trim().toLowerCase()), f = re => l.findIndex(c => re.test(c));
      if (f(/^descri/) >= 0 && f(/^data/) >= 0) { col = { st: f(/^status/), desc: f(/^descri/), hora: f(/^hora/), cat: f(/^categ/), data: f(/^data/) }; ini = i + 1; break; }
    }
    const itens = [];
    ex.slice(ini).forEach((e, k) => {
      const linha = l0 + ini + k;
      const v = va[ini + k] || [], desc = String(e[col.desc] || '').trim();
      if (!desc) return;
      let d = /^\d{4}-\d{2}-\d{2}T/.test(String(v[col.data])) ? new Date(v[col.data]) : null;
      if (!d) { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(e[col.data]); if (m) d = new Date(+m[3], +m[2] - 1, +m[1]); }
      if (!d || isNaN(d)) return;                                   // linha sem data
      const hm = /(\d{1,2}):(\d{2})/.exec(e[col.hora] || '');
      itens.push({
        uid: ++seq, linha, desc, cat: String(e[col.cat] || '').trim(), t: [d.getFullYear(), d.getMonth(), d.getDate()],
        hora: hm && (+hm[1] || +hm[2]) ? hm[1].padStart(2, '0') + ':' + hm[2] : '',       // 00:00 = sem horário
        feita: col.st >= 0 && (v[col.st] === true || /^(true|verdadeiro|sim)$/i.test(String(e[col.st])))
      });
    });
    if (!itens.length && ex.some(l => l.some(c => String(c).trim() && !/^(true|false)$/i.test(String(c).trim()))))
      throw new Error('não reconheci a agenda. Primeiras linhas lidas: ' + ex.filter(l => l.some(c => String(c).trim())).slice(0, 2).map(l => l.join(' | ')).join(' / ') + '. Confira a aba e as células (ex.: A2:G, com o cabeçalho).');
    const L = c => c >= 0 ? letra(c0 + c) : '';
    est.meta = { aba: a().aba, primeira: l0 + ini, editavel: !r.truncado && !!m0, cols: { st: L(col.st), desc: L(col.desc), hora: L(col.hora), cat: L(col.cat), data: L(col.data) } };
    return ordenar(itens);
  }
  const ordenar = itens => itens.sort((x, y) => Date.UTC(...x.t) - Date.UTC(...y.t) || x.hora.localeCompare(y.hora));

  /* ---------- desenhar ---------- */
  const msg = (t, erro) => lista.replaceChildren(h('p', 'ag-msg' + (erro ? ' erro' : ''), t));

  function render() {
    q('.ag-titulo').textContent = a().titulo;
    raiz.style.setProperty('--ag-altura', String(Math.max(8, Number(a().altura) || 32)));
    raiz.classList.toggle('ag-auto', a().alturaModo === 'auto');     // automática: em tela larga a lista ocupa a altura que o layout der (css/agenda.css)
    if (ed) return;                                                  // edição aberta: a lista só é refeita quando ela fechar
    if (!Sheets.pronto()) return msg('Configure a URL e o token (Configurações) para ver a agenda.');
    if (semOrigem()) return msg('Escolha uma fonte de dados no ⚙ (ou a aba e as células) para ver a agenda.');
    if (est.sig !== sig()) return msg(est.carregando ? 'Carregando…' : est.erro ? 'Não consegui carregar: ' + est.erro : 'Ainda sem dados. Use ↻.', !!est.erro && !est.carregando);
    const { vermelho, amarelo, concluidas } = a();
    const hoje = new Date(), h0 = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    const itens = est.itens.filter(x => concluidas || !x.feita);
    if (!itens.length) return msg('Nada pendente na agenda.');
    const nivel = d => d < 0 ? 0 : d <= vermelho ? 1 : d <= amarelo ? 2 : 3;
    const rel = d => d === 0 ? 'hoje' : d === 1 ? 'amanhã' : d < 0 ? 'há ' + (-d) + ' d' : 'em ' + d + ' d';
    lista.replaceChildren(...itens.map(x => {
      const dias = Math.round((Date.UTC(...x.t) - h0) / 864e5);
      const li = h('div', 'ag-item' + (x.feita ? ' feita' : '')); li.dataset.uid = x.uid; li.tabIndex = 0; li.title = 'Clique para editar';
      const data = h('div', 'ag-data v' + nivel(dias));
      data.append(h('b', null, p2(x.t[2]) + '/' + p2(x.t[1] + 1) + (x.t[0] !== hoje.getFullYear() ? '/' + String(x.t[0]).slice(2) : '')),
        h('small', null, DIAS[new Date(x.t[0], x.t[1], x.t[2]).getDay()] + ' · ' + rel(dias)));
      const meta = h('div', 'ag-meta');
      if (x.hora) meta.append(h('span', null, x.hora));
      if (x.cat) meta.append(etiqueta(x.cat));
      const corpo = h('div'); corpo.append(h('div', 'ag-desc', x.desc), meta);
      const chk = h('button', 'ag-chk', '✓'); chk.type = 'button'; chk.title = x.feita ? 'Concluído (clique para desmarcar)' : 'Marcar como concluído'; chk.setAttribute('aria-label', chk.title); chk.setAttribute('aria-pressed', String(x.feita));
      li.append(data, corpo, chk);
      return li;
    }));
  }

  function rodape() {
    q('.ag-status').textContent = pend ? 'Salvando…' : Util.textoAtualizado(est);
    q('.ag-status').classList.toggle('salvando', pend > 0);
  }

  // lê pela FONTE: cada registro vira um item da agenda (papéis: texto, data; e, se existirem, status, hora, categoria)
  async function lerPelaFonte(forcar) {
    const f = Fontes.obter(fonteId());
    if (!f) throw new Error('a fonte escolhida não existe mais: escolha outra no ⚙');
    const r = await Fontes.ler(f.id, { forcar }), col = r.meta.colunas;
    if (!Fontes.comoAgenda(r)) throw new Error('a fonte “' + f.nome + '” precisa de colunas com os papéis “texto” e “data” (e, se quiser, “status”, “hora” e “categoria”)');
    const itens = Fontes.comoAgenda(r); itens.forEach(x => { x.uid = ++seq; });
    est.meta = { aba: r.meta.aba, primeira: r.meta.primeiraLinha, editavel: !r.meta.truncado && r.meta.primeiraLinha != null,
      cols: { st: col.status || '', desc: col.texto, hora: col.hora || '', cat: col.categoria || '', data: col.data } };
    return { itens: ordenar(itens), em: r.em };
  }

  async function carregar(forcar) {
    if (!Sheets.pronto() || semOrigem()) { render(); return; }
    if (est.carregando || pend) return;                           // gravando: a tela já está mais nova que a planilha
    if (!forcar && est.sig === sig() && Date.now() - est.em < TTL) { rodape(); return; }
    est.carregando = true; est.erro = ''; render(); rodape();
    const v0 = mudancas;
    try {
      Util.exigirInternet();
      let itens, em = Date.now();
      if (fonteId()) { const l = await lerPelaFonte(forcar); itens = l.itens; em = l.em || em; }
      else {
        const d = await Sheets.ler(a().aba, a().intervalo, { retorno: ['exibidos', 'valores'], limite: 3000 });
        if (!d.ok) throw new Error(d.erro || 'resposta inesperada');
        if (v0 !== mudancas) return;                                // você mexeu enquanto lia: essa leitura já é velha
        itens = converter(d);
      }
      if (v0 !== mudancas) return;
      est.itens = itens; est.sig = sig(); est.em = em;
      salvarCache(); avisarMudou();
    } catch (err) {
      est.erro = err.message;
    } finally { est.carregando = false; render(); rodape(); }
  }

  q('.ag-atualizar').onclick = () => carregar(true);

  /* ---------- editar, concluir, adicionar e excluir: a tela muda na hora e a planilha recebe em segundo plano ---------- */
  const valHora = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m ? (+m[1] * 60 + +m[2]) / 1440 : 0; };   // fração do dia (00:00 = sem horário)
  const valData = t => ({ iso: new Date(t[0], t[1], t[2], 12).toISOString(), como: 'data' });
  async function gravar(itens) {
    const d = await Sheets.lote(itens);
    if (!d.ok) throw new Error(d.erro || 'resposta inesperada');
    if (!d.resultados) throw new Error('o script está numa versão antiga: atualize o apps-script.gs');
    const ruim = d.resultados.find(r => !r.ok); if (ruim) throw new Error(ruim.erro || 'o script recusou a gravação');
    if (fonteId()) Fontes.invalidar(fonteId());                     // a aba mudou: quem ler a mesma fonte depois vai à planilha
    return d.resultados;
  }
  // escreve só as colunas pedidas (a coluna Rest e o ID ficam como estão); colunas vizinhas vão numa escrita só
  function escritas(linha, campos) {
    const m = est.meta, v = Object.keys(campos).filter(k => m.cols[k]).map(k => [numCol(m.cols[k]), campos[k]]).sort((x, y) => x[0] - y[0]);
    const out = []; let i = 0;
    while (i < v.length) {
      let j = i; while (j + 1 < v.length && v[j + 1][0] === v[j][0] + 1) j++;
      out.push({ acao: 'escrever', aba: m.aba, intervalo: letra(v[i][0]) + linha, valores: [v.slice(i, j + 1).map(x => x[1])] }); i = j + 1;
    }
    return out;
  }
  const podeEditar = () => { if (!est.meta || !est.meta.editavel) { est.erro = 'edição indisponível: releia a agenda (↻) ou confira o intervalo'; rodape(); return false; } return true; };
  const achar = uid => est.itens.find(x => x.uid === +uid);
  const linhaDe = x => { if (x.linha == null) throw new Error('o item anterior não foi gravado'); return x.linha; };   // item novo recebe a linha quando o script responde

  // Põe a gravação na fila (uma de cada vez, na ordem). pedido() é chamado só na hora de enviar; aoOk(resultados) e desfazer() são da tela.
  function enfileirar(pedido, aoOk, desfazer) {
    pend++; mudancas++; rodape();
    fila = fila.then(async () => {
      try { const r = await gravar(pedido()); est.erro = ''; if (aoOk) aoOk(r); }
      catch (err) {
        desfazer(); mudancas++; est.em = 0; salvarCache(); render(); avisarMudou();
        mostrar('erro', 'Agenda: não consegui gravar (' + err.message + '). Desfiz a mudança na tela.');
        est.erro = 'não consegui gravar: ' + err.message;
      } finally {
        pend--; rodape();
        if (!pend && !est.carregando && est.em === 0) carregar(true);       // depois de uma falha, relê para a tela voltar a bater com a planilha
      }
    });
  }

  function alternar(x) {
    if (!podeEditar()) return;
    const antes = x.feita; x.feita = !antes; salvarCache(); render(); avisarMudou();       // avisa já: o gráfico remarca os dias "Imp"
    enfileirar(() => escritas(linhaDe(x), { st: x.feita }), null, () => { x.feita = antes; });
  }

  function editarItem(x, n) {
    const campos = {};
    if (n.desc !== x.desc) campos.desc = n.desc;
    if (n.hora !== x.hora) campos.hora = valHora(n.hora);
    if (n.cat !== x.cat) campos.cat = n.cat;
    if (n.t.join() !== x.t.join()) campos.data = valData(n.t);
    if (!Object.keys(campos).length) return;                         // nada mudou: nada a enviar
    const velho = { desc: x.desc, hora: x.hora, cat: x.cat, t: x.t };
    Object.assign(x, n); ordenar(est.itens); salvarCache(); avisarMudou();
    enfileirar(() => escritas(linhaDe(x), campos), null, () => { Object.assign(x, velho); ordenar(est.itens); });
  }

  function criarItem(n) {
    const m = est.meta, x = Object.assign({ uid: ++seq, linha: null, feita: false, pend: true }, n);
    est.itens.push(x); ordenar(est.itens); avisarMudou();
    enfileirar(() => {
      const cols = {}; [['desc', x.desc], ['hora', valHora(x.hora)], ['cat', x.cat], ['data', valData(x.t)]].forEach(([k, v]) => { if (m.cols[k]) cols[m.cols[k]] = v; });
      return [{ acao: 'anexar', aba: m.aba, linhaInicial: m.primeira, colunaChave: m.cols.desc, colunas: cols }];
    }, r => { x.linha = typeof r[0].linha === 'number' ? r[0].linha : null; delete x.pend; if (x.linha == null) est.em = 0; salvarCache(); },
    () => { est.itens = est.itens.filter(i => i !== x); });
  }

  function excluirItem(x) {
    const pos = est.itens.indexOf(x), cols = est.meta.cols;
    est.itens.splice(pos, 1); salvarCache(); avisarMudou();
    enfileirar(() => { const l = linhaDe(x); return [
      ...['desc', 'hora', 'cat', 'data'].filter(k => cols[k]).map(k => ({ acao: 'limpar', aba: est.meta.aba, intervalo: cols[k] + l })),
      ...escritas(l, { st: false })]; },
    null, () => { est.itens.splice(Math.min(pos, est.itens.length), 0, x); ordenar(est.itens); });
  }

  /* ---------- itens que se repetem: gera as datas (a 1ª é a própria data escolhida) ---------- */
  const ultimoDia = (ano, mes) => new Date(ano, mes + 1, 0).getDate();
  function datasRepetidas(t, modo, n, vezes) {
    const out = [];
    for (let i = 0; i < vezes; i++) {
      let d;
      if (modo === 'dias') d = new Date(t[0], t[1], t[2] + i * n);
      else if (modo === 'mes') { const m = new Date(t[0], t[1] + i, 1); d = new Date(m.getFullYear(), m.getMonth(), Math.min(t[2], ultimoDia(m.getFullYear(), m.getMonth()))); }   // dia 31 em mês curto cai no último dia
      else { const y = t[0] + i; d = new Date(y, t[1], Math.min(t[2], ultimoDia(y, t[1]))); }   // 29/02 em ano comum cai em 28/02
      out.push([d.getFullYear(), d.getMonth(), d.getDate()]);
    }
    return out;
  }
  const MAX_VEZES = 60;

  /* ---------- edição na própria linha ---------- */
  const hojeISO = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  function criarForm(x) {
    const f = h('form', 'ag-item ag-edit'); f.autocomplete = 'off'; f.noValidate = true;
    const campo = (tipo, cls, rotulo, extra) => { const i = h('input', cls); i.type = tipo; i.title = rotulo; i.setAttribute('aria-label', rotulo); return Object.assign(i, extra); };
    const desc = campo('text', 'ag-f-desc', 'Descrição', { maxLength: 120, placeholder: 'Descrição', value: x ? x.desc : '' });
    const data = campo('date', 'ag-f-data', 'Data', { value: x ? x.t[0] + '-' + p2(x.t[1] + 1) + '-' + p2(x.t[2]) : hojeISO() });
    const hora = campo('time', 'ag-f-hora', 'Hora (opcional)', { value: x ? x.hora : '' });
    const cat = campo('text', 'ag-f-cat', 'Categoria', { maxLength: 40, placeholder: 'Categoria', value: x ? x.cat : '' }); cat.setAttribute('list', 'ag-cats-' + ctx.id);
    const linha = h('div', 'ag-linha'); linha.append(data, hora, cat);
    // repetir: só para item novo (editar mexe só neste item)
    const rep = h('select', 'ag-f-rep'); rep.title = 'Repetir'; rep.setAttribute('aria-label', 'Repetir');
    [['', 'Não repete'], ['dias', 'A cada … dias'], ['mes', 'Todo mês (mesmo dia)'], ['ano', 'Todo ano (mesma data)']].forEach(([v, r]) => rep.append(new Option(r, v)));
    const nDias = campo('number', 'ag-f-n', 'A cada quantos dias', { min: 1, max: 365, value: '30' });
    const vezes = campo('number', 'ag-f-vezes', 'Quantas vezes (contando a data escolhida)', { min: 2, max: MAX_VEZES, value: '12' });
    const rotulo = (txt, el) => { const l = h('label', 'ag-rot'); l.append(h('span', null, txt), el); return l; };
    const wN = rotulo('Dias entre uma e outra', nDias), wV = rotulo('Quantas vezes', vezes);
    const linhaRep = h('div', 'ag-linha ag-rep'); linhaRep.append(rep, wN, wV);
    const ajustarRep = () => { wN.hidden = rep.value !== 'dias'; wV.hidden = !rep.value; };
    rep.onchange = () => { vezes.value = rep.value === 'ano' ? '5' : rep.value === 'mes' ? '12' : String(Math.max(2, Math.min(MAX_VEZES, Math.floor(365 / (Math.max(1, +nDias.value) || 30))))); ajustarRep(); };
    nDias.oninput = () => { if (rep.value === 'dias') vezes.value = String(Math.max(2, Math.min(MAX_VEZES, Math.floor(365 / (Math.max(1, +nDias.value) || 30))))); };
    ajustarRep();
    const erro = h('p', 'pl-erro ag-erro'); erro.hidden = true; erro.setAttribute('role', 'alert');
    const btns = h('div', 'pl-btns');
    const btn = (cls, txt, tipo) => { const b = h('button', 'pl-btn ' + cls, txt); b.type = tipo || 'button'; return b; };
    const excluir = btn('perigo ag-excluir', 'Excluir'), cancelar = btn('ag-cancelar', 'Cancelar'), salvar = btn('pri ag-salvar', 'Salvar', 'submit');
    if (x) btns.append(excluir);
    btns.append(h('span', 'grow'), cancelar, salvar);
    f.append(desc, linha); if (!x) f.append(linhaRep); f.append(erro, btns);
    const falha = t => { erro.textContent = t; erro.hidden = false; };
    cancelar.onclick = () => fechar();
    excluir.onclick = () => { if (!confirm('Excluir "' + x.desc + '" da agenda? Isso limpa a linha na planilha.')) return; fechar(); excluirItem(x); render(); };
    f.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fechar(); } });   // Esc cancela (e não fecha o painel)
    f.addEventListener('submit', ev => {                              // Enter em qualquer campo cai aqui
      ev.preventDefault();
      const mm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data.value);
      if (!desc.value.trim()) { falha('Escreva a descrição.'); desc.focus(); return; }
      if (!mm) { falha('Escolha a data.'); data.focus(); return; }
      const n = { desc: desc.value.trim(), t: [+mm[1], +mm[2] - 1, +mm[3]], hora: hora.value, cat: cat.value.trim() };
      if (x) { fechar(); editarItem(x, n); render(); return; }
      let datas = [n.t];
      if (rep.value) {
        const dd = Math.floor(+nDias.value), vz = Math.floor(+vezes.value);
        if (rep.value === 'dias' && !(dd >= 1 && dd <= 365)) { falha('Escreva de quantos em quantos dias (de 1 a 365).'); nDias.focus(); return; }
        if (!(vz >= 2 && vz <= MAX_VEZES)) { falha('Quantas vezes: de 2 a ' + MAX_VEZES + '.'); vezes.focus(); return; }
        datas = datasRepetidas(n.t, rep.value, dd, vz);
      }
      fechar(); datas.forEach(t => criarItem(Object.assign({}, n, { t })));
      render();
    });
    return f;
  }
  function fechar() { ed = null; render(); }
  function abrir(x) {                                                 // x = item para editar, ou null para um item novo
    if (!podeEditar()) return;
    if (ed) { ed = null; render(); }                                   // outra edição aberta: cancela e refaz a lista
    const f = criarForm(x); ed = { x, f };
    const dl = raiz.querySelector('datalist');
    // sugestões: as categorias que você criou + as que já estão na agenda; sem nenhuma criada, a lista de sempre
    const usadas = est.itens.map(i => i.cat).filter(Boolean), propria = Categorias.agenda.temPropria();
    dl.replaceChildren(...(propria ? Categorias.agenda.sugestoes(usadas) : [...new Set(['Imp', 'Outros', ...usadas])]).map(c => new Option('', c)));
    if (x) { const li = lista.querySelector('[data-uid="' + x.uid + '"]'); if (!li) { ed = null; return; } li.replaceWith(f); }
    else { const m = lista.querySelector('.ag-msg'); if (m) m.remove(); lista.prepend(f); lista.scrollTop = 0; }
    f.querySelector('.ag-f-desc').focus(); f.scrollIntoView({ block: 'nearest' });
  }

  lista.addEventListener('click', ev => {
    const li = ev.target.closest('.ag-item'); if (!li || li.classList.contains('ag-edit')) return;
    const x = achar(li.dataset.uid); if (!x) return;
    if (ev.target.closest('.ag-chk')) { if (ed) { ed = null; render(); } alternar(x); return; }
    abrir(x);
  });
  lista.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.classList.contains('ag-item') && !ev.target.classList.contains('ag-edit')) { const x = achar(ev.target.dataset.uid); if (x) abrir(x); } });
  q('.ag-nova').onclick = () => abrir(null);
  window.addEventListener('beforeunload', ev => { if (pend) { ev.preventDefault(); ev.returnValue = ''; } });   // fechar a aba com gravação no ar: o navegador pergunta

  // "Altura automática" só faz sentido em tela larga e quando há OUTRO bloco, em outra coluna, cuja borda de baixo chega até a da agenda (ele decide a altura da linha)
  function vizinhoDecide() {
    if (!matchMedia('(min-width: 72rem)').matches || !raiz.parentElement) return false;
    const r = raiz.getBoundingClientRect();
    return [...raiz.parentElement.children].some(el => {
      if (el === raiz || el.hidden || /(^|\s)el-/.test(el.className)) return false;
      const e = el.getBoundingClientRect();
      return e.width > 0 && e.height > 0 && (e.left >= r.right - 1 || e.right <= r.left + 1) && e.top < r.bottom - 1 && e.bottom >= r.bottom - 2;
    });
  }

  /* ---------- configuração: o ⚙ abre o painel padrão ao lado (o container continua visível) ---------- */
  const CAMPOS = [
    { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    { tipo: 'abas', abas: [
      { rotulo: 'Dados', campos: [
        FontesUI.campo({ valor: () => fonteId(), get eu() { return a().titulo; }, nenhuma: 'Nenhuma (aba e células abaixo)',
          aoEscolher: id => { ctx.ajustar({ fonte: id }); Painel.atualizar(); render(); rodape(); if (ctx.visivel()) carregar(true); } }),
        { chave: 'aba', rotulo: 'Aba da planilha', tipo: 'aba', mostrarSe: v => !v.fonte },
        { chave: 'intervalo', rotulo: 'Células', tipo: 'intervalo', mostrarSe: v => !v.fonte, dica: 'Colunas, nesta ordem: Status, ID, Descrição, Horas, Categoria, Rest, Data. Ex.: A3:G' },
        { chave: 'concluidas', rotulo: 'Mostrar também os itens concluídos', tipo: 'caixa' }
      ] },
      { rotulo: 'Aparência', campos: [
        { chave: 'alturaModo', rotulo: 'Altura da lista', tipo: 'selecao', recarrega: true, mostrarSe: v => v.alturaModo === 'auto' || vizinhoDecide(),
          opcoes: [['fixa', 'Fixa (a medida abaixo)'], ['auto', 'Automática (acompanha o layout)']], dica: 'Automática: a lista cresce até onde o bloco ao lado vai e rola por dentro. Só aparece quando há um bloco ao lado que decide a altura.' },
        { chave: 'altura', rotulo: 'Altura máxima da lista', tipo: 'numero', min: 8, max: 80, mostrarSe: v => v.alturaModo !== 'auto', dica: 'Em rem (1 rem ≈ 16 px). Passou disso, a lista rola.' },
        { chave: 'altura', rotulo: 'Altura no celular', tipo: 'numero', min: 8, max: 80, mostrarSe: v => v.alturaModo === 'auto', dica: 'Em rem. Em tela estreita cada bloco fica sozinho na linha, então vale esta medida.' },
        { chave: 'corCategoria', rotulo: 'Cor das categorias nas etiquetas', tipo: 'caixa', dica: 'A etiqueta de cada item usa a cor que você deu à categoria.' },
        Categorias.agenda.campoCores({ voltar: () => abrirConfig() }),
        { tipo: 'titulo', rotulo: 'Cores do prazo' },
        { chave: 'vermelho', rotulo: 'Data em vermelho até (dias)', tipo: 'numero', min: 0, dica: 'Passou disso, fica amarela; mais longe ainda, verde.' },
        { chave: 'amarelo', rotulo: 'Data em amarelo até (dias)', tipo: 'numero', min: 0 }
      ] }
    ] }
  ];
  const abrirConfig = () => Painel.abrir({
    id: 'cfg:' + ctx.id, titulo: a().titulo, subtitulo: 'Agenda · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: a,
    aoMudar(chave, valor) {
      const mud = { [chave]: valor };
      if (chave === 'vermelho') mud.amarelo = Math.max(valor, a().amarelo);        // o amarelo nunca fica antes do vermelho
      ctx.ajustar(mud); q('.ag-titulo').textContent = a().titulo; Painel.titulo(a().titulo);
      render(); if (ctx.visivel() && (chave === 'aba' || chave === 'intervalo')) carregar();
      if (chave === 'vermelho') Painel.atualizar();
      if (chave === 'vermelho' || chave === 'amarelo') avisarMudou();               // as bolinhas dos gráficos mudam de cor
    }
  });
  q('.ag-engrenagem').onclick = abrirConfig;

  // a fonte foi editada (aba, colunas...): se ela é a desta agenda, relê
  document.addEventListener('fontes-mudou', () => { if (fonteId() && est.sig !== sig()) { render(); if (ctx.visivel()) carregar(true); } });
  setInterval(() => { render(); rodape(); }, 60000);        // vira o dia sem precisar recarregar
  document.addEventListener('categorias-mudou', render);    // criou, renomeou ou pintou uma categoria

  return {
    raiz,
    iniciar() {
      render(); rodape(); avisarMudou(); if (ctx.visivel()) carregar();
      // apagadinho quando fora da vista, igual aos gráficos
      if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => raiz.classList.toggle('em-foco', en.isIntersecting), { rootMargin: '0px 0px -45% 0px' }).observe(raiz);
      else raiz.classList.add('em-foco');
    },
    aparecer() { render(); carregar(); }
  };
});