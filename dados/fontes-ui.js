/* Tela das fontes de dados (js/core/fontes.js): criar, editar, duplicar e apagar fontes, e escolher uma fonte dentro do ⚙ de um contêiner.
   Tudo vale na hora (como nas categorias): cada campo que você muda já é guardado. Apagar uma fonte NUNCA mexe na planilha.

   Como usar:
     FontesUI.abrir()                  abre o painel "Fontes de dados" (lista de todas as fontes; toque numa para editar)
     FontesUI.abrir('agenda')          abre direto no editor dessa fonte
     FontesUI.campo({ valor: () => id, aoEscolher(id), eu })   o mesmo seletor já como campo do Painel (tipo 'custom'); é o que Agenda, Calendário, Gráficos e Sessões usam no ⚙
     FontesUI.seletor({ rotulo, valor: 'id' | '', aoEscolher(id), nenhuma: 'Nenhuma (como hoje)', eu: 'nome deste contêiner' })
        devolve um elemento (para o Painel, campo tipo 'custom'): escolher a fonte, "Editar fonte", "+ Nova fonte" e o aviso "usada também por: …"
        (a Etapa 2 coloca isto no ⚙ de cada contêiner). aoEscolher('') = sem fonte.
   O editor tem: nome, o botão "Escolher aba e colunas manualmente" (desligado = Automática, o padrão das fontes novas; ligado = Minha aba), aba, e — só no manual — intervalo, linha do cabeçalho e "Descobrir colunas"; campos (coluna, tipo e papel),
   "Descobrir colunas" (lê a aba e sugere os campos; só ACRESCENTA, nunca troca os que você já tem), pré-visualização e "usada por".
   Modo Automática: o botão "Criar aba no Google Sheets" (no editor) e "Criar abas no Google Sheets" (na lista) só criam DEPOIS de você confirmar uma janela que lista as abas e colunas;
   uma aba que já existe nunca é alterada. Precisa do script v-generico-3 ou mais novo (se for antigo, a tela avisa).
   Também entra nas Configurações ("Fontes de dados"). Estilo: css/fontes.css (classes fo-*). Texto entra sempre como texto, nunca como HTML.
   Carregue depois de fontes.js, painel.js, configuracoes.js, campos.js e controles.js. */
const FontesUI = (() => {
  const h = Util.h;
  const TIPOS = [['texto', 'Texto'], ['categoria', 'Categoria'], ['numero', 'Número'], ['data', 'Data'], ['hora', 'Hora'], ['duracao', 'Duração'], ['simnao', 'Sim/Não']];
    const CABECALHOS = [['auto', 'Procurar sozinho'], ['0', 'Sem cabeçalho (uso letras: A, B…)'], ['1', 'Linha 1 do intervalo'], ['2', 'Linha 2'], ['3', 'Linha 3']];
  const PID = 'cfg:fontes';
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const p2 = n => String(n).padStart(2, '0');
  let abas = [], abasPedidas = false, irPara = null, seq = 0;

  const carregarAbas = () => {                                         // nomes das abas da planilha, para sugerir no campo "Aba"
    if (abasPedidas || !Sheets.pronto()) return;
    abasPedidas = true;
    Sheets.abas().then(d => { if (d && d.ok && Array.isArray(d.abas)) abas = d.abas.map(String); }).catch(() => { abasPedidas = false; });
  };

  // valor de uma célula como aparece na pré-visualização
  function formatar(tipo, v) {
    if (v === null || v === undefined || v === '') return '—';
    if (tipo === 'data') return v && v.t ? p2(v.t[2]) + '/' + p2(v.t[1] + 1) + '/' + v.t[0] : '—';
    if (tipo === 'hora') return p2(Math.floor(v / 60)) + ':' + p2(v % 60);
    if (tipo === 'duracao') { const s = Math.round(v * 60); return Math.floor(s / 3600) + ':' + p2(Math.floor(s % 3600 / 60)) + ':' + p2(s % 60); }
    if (tipo === 'numero') return Number(v).toLocaleString(undefined, { maximumFractionDigits: 6 });
    if (tipo === 'simnao') return v ? 'Sim' : 'Não';
    return String(v);
  }

  /* ---------- peças pequenas ---------- */
  function entrada(valor, rotulo, foco, aoMudar, placeholder) {
    const i = h('input'); i.type = 'text'; i.value = valor == null ? '' : valor; i.autocomplete = 'off'; i.setAttribute('aria-label', rotulo);
    if (placeholder) i.placeholder = placeholder;
    if (foco) i.dataset.foco = foco;
    i.addEventListener('change', () => aoMudar(i.value));
    return i;
  }
  function selecao(opcoes, valor, rotulo, foco, aoMudar) {
    const s = h('select'); opcoes.forEach(([v, r]) => s.append(new Option(r, v))); s.value = String(valor); s.setAttribute('aria-label', rotulo);
    if (foco) s.dataset.foco = foco;
    s.onchange = () => aoMudar(s.value);
    return s;
  }
  function rotulado(rotulo, ctl, dica) {
    const c = h('div', 'fo-campo'), l = h('label', 'pn-rotulo', rotulo);
    ctl.id = ctl.id || 'fo-' + (++seq); l.htmlFor = ctl.id;
    c.append(l, ctl); if (dica) c.append(h('p', 'pn-dica', dica));
    return c;
  }
  const botao = (rotulo, acao, cls) => { const b = h('button', cls || 'painel-btn', rotulo); b.type = 'button'; b.onclick = acao; return b; };
  // ícone de planilha: texto fixo do código (nunca dado digitado), por isso innerHTML é seguro aqui
  const ICONE_SHEETS = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="1.5" width="11" height="13" rx="1.5"/><path d="M2.5 5.5h11M2.5 9.5h11M7 5.5v9"/></svg>';
  function botaoSheets(rotulo, acao, desligado) {                       // botão que deixa claro: isto acontece no Google Sheets
    const b = h('button', 'painel-btn fo-sheets-btn'), ic = h('span', 'fo-sheets-ic'); ic.innerHTML = ICONE_SHEETS;
    b.type = 'button'; b.append(ic, h('span', null, rotulo)); b.onclick = acao; b.disabled = !!desligado; return b;
  }

  /* ---------- o conteúdo do painel: a lista de fontes e o editor ---------- */
  function conteudo(idInicial, opcoes) {
    const raiz = h('div', 'fo');
    const est = { id: idInicial || null, nova: !!(opcoes && opcoes.nova), previa: null, cab: null, erro: '', msg: '', ocupado: false, conf: null };      // conf: a janela "Criar no Google Sheets"
    carregarAbas();

    const limparNova = () => {                                           // uma fonte criada agora e deixada vazia não fica guardada
      if (!est.nova || !est.id) return;
      const f = Fontes.obter(est.id);
      if (f && !f.aba && !f.campos.length) Fontes.apagar(est.id);
      est.nova = false;
    };
    const ir = id => { limparNova(); est.id = id || null; est.nova = false; est.previa = null; est.cab = null; est.erro = ''; est.msg = ''; if (!est.conf || est.conf.fase !== 'enviando') est.conf = null; desenhar(); };
    const mudar = campos => { est.previa = null; est.erro = ''; Fontes.ajustar(est.id, campos); };     // guarda na hora (a lista se redesenha por 'fontes-mudou')

    /* --- lista --- */
    function telaLista() {
      const t = h('div', 'fo-tela'), lista = Fontes.lista();
      const itens = h('div', 'fo-lista');
      if (!lista.length) itens.append(h('p', 'pn-dica', 'Você ainda não tem fontes. Toque em “+ Nova fonte”.'));
      lista.forEach(f => {
        const us = Fontes.usos(f.id);
        const b = h('button', 'fo-item'); b.type = 'button'; b.dataset.foco = 'f:' + f.id;
        b.append(h('b', null, f.nome), h('small', null, [f.aba || 'sem aba', f.modo === 'auto' ? 'Automática' : 'Minha aba', f.campos.length + (f.campos.length === 1 ? ' campo' : ' campos'), us.length ? 'usada por ' + us.length : ''].filter(Boolean).join(' · ')));
        b.onclick = () => ir(f.id);
        itens.append(b);
      });
      const autos = lista.filter(f => f.modo === 'auto');
      if (est.conf) t.append(cartaoCriar());
      t.append(itens);
      if (autos.length && !est.conf) t.append(botaoSheets('Criar abas no Google Sheets', () => pedirCriar(autos.map(f => f.id))));
      t.append(botao('+ Nova fonte', () => { const f = Fontes.criar({ nome: 'Nova fonte', modo: 'auto' }); est.id = f.id; est.nova = true; est.previa = null; est.cab = null; desenhar(); }),
        h('p', 'pn-dica', 'Uma fonte diz de onde vêm os registros (aba e colunas). Vários contêineres podem usar a mesma. Apagar uma fonte nunca apaga dados da planilha.'));
      return t;
    }

    /* --- editor --- */
    function telaEditar() {
      const f = Fontes.obter(est.id);
      if (!f) { est.id = null; return telaLista(); }
      const t = h('div', 'fo-tela');
      const topo = h('div', 'fo-topo'); topo.append(botao('← Fontes', () => ir(null), 'mini fo-voltar'));
      t.append(topo);

      t.append(rotulado('Nome', entrada(f.nome, 'Nome da fonte', 'nome', v => mudar({ nome: v.trim() || f.nome }))));

      /* modo: Automática (padrão) ou "Minha aba" (escolha manual, ligada por este botão) */
      const manual = f.modo !== 'auto';
      const sw = h('label', 'pn-caixa fo-manual'), chk = h('input'); chk.type = 'checkbox'; chk.checked = manual; chk.dataset.foco = 'manual';
      chk.onchange = () => mudar({ modo: chk.checked ? 'minha' : 'auto' });
      sw.append(chk, h('span', null, 'Escolher aba e colunas manualmente'));
      t.append(sw, h('p', 'pn-dica', manual
        ? 'Manual: você aponta a aba, o intervalo e as colunas. Pode usar fórmulas suas na planilha. Desligue para o site cuidar da aba.'
        : 'Automática: o site cria e organiza a aba para você, só quando você clicar em “Criar aba no Google Sheets” e confirmar. Uma aba que já existe não é alterada.'));

      const aba = entrada(f.aba, 'Aba', 'aba', v => mudar({ aba: v.trim() }), 'Nome da aba');
      Combo.ligar(aba, () => abas);
      t.append(rotulado(manual ? 'Aba' : 'Nome da aba', aba));

      if (manual) {
        const inter = entrada(f.intervalo, 'Intervalo (opcional)', 'intervalo', v => {
          const val = v.trim().toUpperCase();
          if (val && !Util.REGEX_INTERVALO.test(val)) { est.erro = 'Intervalo inválido. Use o formato A3:G (ou deixe vazio para a aba inteira).'; return desenhar(); }
          mudar({ intervalo: val });
        }, 'Vazio = aba inteira (até a coluna Z)');
        t.append(rotulado('Intervalo (opcional)', inter));

        t.append(rotulado('Cabeçalho', selecao(CABECALHOS, f.linhaCabecalho === 'auto' ? 'auto' : String(f.linhaCabecalho), 'Linha do cabeçalho', 'cabecalho',
          v => mudar({ linhaCabecalho: v === 'auto' ? 'auto' : Number(v) })), 'A linha com os nomes das colunas. “Procurar sozinho” olha as 8 primeiras linhas.'));
      }

      /* campos */
      t.append(h('h3', 'pn-secao', 'Campos (colunas que o site usa)'));
      const lc = h('div', 'fo-campos');
      if (!f.campos.length) lc.append(h('p', 'pn-dica', 'Nenhum campo ainda. ' + (manual ? 'Use “Descobrir colunas” ou “+ Campo”.' : 'Toque em “+ Campo”.')));
      f.campos.forEach((c, i) => {
        const l = h('div', 'fo-campo-linha');
        const col = entrada(c.cabecalho, 'Nome da coluna na planilha', 'col:' + i, v => mudar({ campos: f.campos.map((x, k) => k === i ? Object.assign({}, x, { cabecalho: v.trim() }) : x) }), 'Coluna (nome ou letra)');
        Combo.ligar(col, () => est.cab || (est.previa && est.previa.meta.cabecalho) || []);
        const tipo = selecao(TIPOS, c.tipo, 'Tipo do campo', 'tipo:' + i, v => mudar({ campos: f.campos.map((x, k) => k === i ? Object.assign({}, x, { tipo: v }) : x) }));
        const papel = entrada(c.chave, 'Papel do campo (nome que os contêineres usam)', 'papel:' + i, v => {
          const k = v.trim();
          if (!/^[a-z][a-z0-9_]{0,29}$/i.test(k) || k.toLowerCase() === 'linha') { est.erro = 'Papel inválido: use letras, números e _ (começando por letra; “linha” é reservado).'; return desenhar(); }
          if (f.campos.some((x, j) => j !== i && x.chave.toLowerCase() === k.toLowerCase())) { est.erro = 'Já existe um campo com o papel “' + k + '”.'; return desenhar(); }
          mudar({ campos: f.campos.map((x, j) => j === i ? Object.assign({}, x, { chave: k }) : x) });
        }, 'Papel (ex.: data)');
        const x = h('button', 'fo-x', '✕'); x.type = 'button'; x.title = x.ariaLabel = 'Tirar o campo ' + (c.chave); x.onclick = () => mudar({ campos: f.campos.filter((_, k) => k !== i) });
        l.append(col, tipo, x, papel);
        lc.append(l);
      });
      t.append(lc);
      if (est.erro) { const e = h('p', 'pn-erro', est.erro); t.append(e); }
      const acoes = h('div', 'fo-acoes');
      acoes.append(botao('+ Campo', () => mudar({ campos: f.campos.concat([{ chave: Fontes.chaveDe('campo', f.campos.map(c => c.chave)), cabecalho: '', tipo: 'texto' }]) })));
      if (manual) { acoes.append(botao(est.ocupado === 'descobrir' ? 'Lendo…' : 'Descobrir colunas', descobrir)); if (est.ocupado === 'descobrir') acoes.lastChild.disabled = true; }
      t.append(acoes);

      /* modo Automática: criar a aba no Google Sheets */
      if (!manual) {
        t.append(h('h3', 'pn-secao', 'Aba no Google Sheets'));
        if (est.conf) t.append(cartaoCriar());
        else t.append(botaoSheets('Criar aba no Google Sheets', () => pedirCriar([f.id])), h('p', 'pn-dica', 'Cria a aba “' + (f.aba || '…') + '” na sua planilha, com os campos acima como colunas.'));
      }

      /* pré-visualização */
      t.append(h('h3', 'pn-secao', 'Pré-visualização'));
      const pv = botao(est.ocupado === 'previa' ? 'Lendo…' : 'Ler amostra', ler); pv.disabled = !!est.ocupado || !f.aba || !f.campos.length;
      t.append(pv);
      if (est.msg) t.append(h('p', 'pn-dica', est.msg));
      if (est.previa) t.append(tabela(f, est.previa));

      /* usada por, duplicar, apagar */
      const us = Fontes.usos(f.id);
      t.append(h('p', 'pn-dica fo-usos', us.length ? 'Usada por: ' + us.join(', ') + '.' : 'Nenhum contêiner usa esta fonte ainda.'));
      const fim = h('div', 'fo-acoes');
      fim.append(botao('Duplicar', () => { const n = Fontes.duplicar(f.id); if (n) ir(n.id); }),
        botao('Apagar fonte', () => {
          if (confirm('Apagar a fonte “' + f.nome + '”?\nNada muda na planilha.' + (us.length ? '\nContêineres que a usam: ' + us.join(', ') + '.' : ''))) { est.nova = false; Fontes.apagar(f.id); ir(null); }
        }, 'painel-btn perigo'));
      t.append(fim);
      return t;
    }

    function tabela(f, r) {
      const caixa = h('div', 'fo-previa');
      const m = r.meta, regs = r.registros;
      caixa.append(h('p', 'pn-dica', regs.length + (regs.length === 1 ? ' registro lido' : ' registros lidos') + (regs.length > 5 ? ' (mostrando 5)' : '') + '.'));
      m.avisos.forEach(a => caixa.append(h('p', 'fo-aviso', a)));
      const col = Object.entries(m.colunas).map(([k, l]) => k + ' → coluna ' + l).join(' · ');
      if (col) caixa.append(h('p', 'pn-dica', 'Colunas achadas: ' + col));
      if (regs.length) {
        const rol = h('div', 'fo-rolagem'), tb = h('table', 'fo-tab'), cab = h('tr');
        f.campos.forEach(c => cab.append(h('th', null, c.chave)));
        tb.append(h('thead')); tb.firstChild.append(cab);
        const corpo = h('tbody');
        regs.slice(0, 5).forEach(reg => { const tr = h('tr'); f.campos.forEach(c => tr.append(h('td', null, formatar(c.tipo, reg[c.chave])))); corpo.append(tr); });
        tb.append(corpo); rol.append(tb); caixa.append(rol);
      }
      return caixa;
    }

    async function ler() {
      const f = Fontes.obter(est.id); if (!f) return;
      est.ocupado = 'previa'; est.msg = 'Lendo a planilha…'; est.erro = ''; desenhar();
      try { est.previa = await Fontes.lerDefinicao(f, { limite: 50 }); est.cab = est.previa.meta.cabecalho; est.msg = ''; }
      catch (err) { est.previa = null; est.msg = ''; est.erro = 'Não consegui ler: ' + err.message; }
      est.ocupado = false; desenhar();
    }

    async function descobrir() {
      const f = Fontes.obter(est.id); if (!f) return;
      est.ocupado = 'descobrir'; est.msg = 'Lendo a planilha…'; est.erro = ''; desenhar();
      try {
        const d = await Fontes.descobrir(f);
        est.cab = d.cabecalho;
        const novos = d.campos.filter(c => !f.campos.some(x => norm(x.cabecalho) === norm(c.cabecalho)));
        est.ocupado = false;
        est.msg = d.aviso || (novos.length ? novos.length + (novos.length === 1 ? ' coluna nova acrescentada.' : ' colunas novas acrescentadas.') + ' Confira o tipo de cada uma.' : 'Todas as colunas já estão nos seus campos.');
        if (novos.length) mudar({ campos: f.campos.concat(novos) }); else desenhar();
      } catch (err) { est.ocupado = false; est.msg = ''; est.erro = 'Não consegui ler: ' + err.message; desenhar(); }
    }

    /* --- janela "Criar no Google Sheets": mostra o que vai acontecer e só cria depois do seu OK --- */
    async function pedirCriar(ids) {
      est.conf = { fase: 'carregando', itens: [], erro: '' }; desenhar();
      try {
        const existentes = await Fontes.abasExistentes(); abas = existentes;
        est.conf = { fase: 'confirmar', erro: '', itens: ids.map(id => Fontes.obter(id)).filter(Boolean).map(f => {
          const p = Fontes.planoDeAba(f);
          return { id: f.id, nome: f.nome, aba: p.aba, cabecalho: p.cabecalho, problemas: p.problemas, existe: !!p.aba && Fontes.temAba(existentes, p.aba), resultado: '', erro: false };
        }) };
      } catch (err) { est.conf = { fase: 'erro', itens: [], erro: 'Não consegui falar com o Google Sheets: ' + err.message }; }
      desenhar();
    }
    async function executarCriar() {
      const c = est.conf; if (!c || c.fase !== 'confirmar') return;
      c.fase = 'enviando'; desenhar();
      for (const i of c.itens) {
        if (i.existe) i.resultado = 'já existe, não foi alterada';
        else if (i.problemas.length) { i.resultado = 'não criada: ' + i.problemas[0]; i.erro = true; }
        else {
          try {
            const r = await Fontes.criarAba(i.id);
            i.resultado = r.criada ? 'Criada no Google Sheets (' + r.colunas + (r.colunas === 1 ? ' coluna)' : ' colunas)') : 'já existe, não foi alterada';
            if (r.criada && !Fontes.temAba(abas, i.aba)) abas.push(i.aba);
          } catch (err) { i.resultado = 'não criada: ' + err.message; i.erro = true; }
        }
        desenhar();
      }
      c.fase = 'pronto'; desenhar();
    }
    function cartaoCriar() {
      const c = est.conf, card = h('div', 'fo-conf'), tit = h('div', 'fo-conf-tit'), ic = h('span', 'fo-sheets-ic'); ic.innerHTML = ICONE_SHEETS;
      tit.append(ic, h('b', null, c.fase === 'pronto' ? 'Resultado no Google Sheets' : 'Criar na sua planilha (Google Sheets)'));
      card.append(tit);
      const fechar = () => { est.conf = null; desenhar(); };
      if (c.fase === 'carregando') { card.append(h('p', 'pn-dica', 'Consultando a sua planilha no Google Sheets…')); return card; }
      if (c.fase === 'erro') { card.append(h('p', 'pn-erro', c.erro), botao('Fechar', fechar, 'mini')); return card; }
      if (c.fase === 'confirmar') card.append(h('p', 'pn-dica', 'Nada é criado antes do seu OK. Uma aba que já existe nunca é alterada.'));
      const ul = h('ul', 'fo-conf-lista');
      c.itens.forEach(i => {
        const li = h('li'), criavel = !i.resultado && !i.existe && !i.problemas.length;
        li.append(h('b', null, 'Aba “' + (i.aba || i.nome) + '”'));
        const txt = i.resultado || (i.existe ? 'já existe na sua planilha: não será alterada' : i.problemas.length ? 'não dá para criar: ' + i.problemas[0] : 'será criada com as colunas:');
        li.append(h('span', i.erro || (!i.resultado && !i.existe && i.problemas.length) ? 'fo-aviso' : 'pn-dica', ' ' + txt));
        if (criavel) { const cs = h('div', 'fo-chips'); i.cabecalho.forEach(n => cs.append(h('span', 'fo-chip', n))); li.append(cs); }
        ul.append(li);
      });
      card.append(ul);
      const acoes = h('div', 'fo-acoes');
      if (c.fase === 'confirmar') acoes.append(botaoSheets('Criar no Google Sheets', executarCriar, !c.itens.some(i => !i.existe && !i.problemas.length)), botao('Cancelar', fechar, 'mini'));
      else if (c.fase === 'enviando') acoes.append(h('p', 'pn-dica', 'Criando no Google Sheets…'));
      else acoes.append(botao('Fechar', fechar, 'mini'));
      card.append(acoes);
      return card;
    }

    function desenhar() {
      const a = document.activeElement, foco = a && raiz.contains(a) && a.dataset ? a.dataset.foco : null;
      raiz.replaceChildren(est.id ? telaEditar() : telaLista());
      if (foco) { const n = [...raiz.querySelectorAll('[data-foco]')].find(x => x.dataset.foco === foco); if (n && !n.disabled) n.focus({ preventScroll: true }); }
    }
    let naPagina = false;                                                // o aviso pode chegar durante a montagem (antes de entrar na página): só se desliga depois de ter entrado e saído
    const aoMudar = () => { if (raiz.isConnected) naPagina = true; else { if (naPagina) document.removeEventListener('fontes-mudou', aoMudar); return; } desenhar(); };
    document.addEventListener('fontes-mudou', aoMudar);
    irPara = ir;
    desenhar();
    return raiz;
  }

  function abrir(id, opcoes) {
    const aberto = document.querySelector('dialog[open]'); if (aberto) aberto.close();       // o painel flutua por cima da página: fecha as Configurações antes
    const p = Painel.aberto();
    if (p && p.id === PID && irPara) { irPara(id); return; }                                   // já aberto: só muda de tela (abrir de novo fecharia o painel)
    Painel.abrir({ id: PID, titulo: 'Fontes de dados', subtitulo: 'Aba, colunas e tipos · as mudanças valem na hora',
      campos: [{ tipo: 'custom', montar: () => conteudo(id, opcoes) }], valores: () => ({}), aoMudar: () => {}, aoFechar: () => { irPara = null; } });
  }

  /* ---------- a seção "Fonte de dados" para o ⚙ de um contêiner ---------- */
  function seletor(o) {
    const raiz = h('div', 'fo-sel'), sel = h('select'), info = h('p', 'pn-dica fo-usos');
    let atual = (typeof o.valor === 'function' ? o.valor() : o.valor) || '';
    sel.id = 'fo-sel-' + (++seq); sel.setAttribute('aria-label', o.rotulo || 'Fonte de dados');
    const editar = botao('Editar fonte', () => abrir(atual), 'mini'), nova = botao('+ Nova fonte', () => {
      const f = Fontes.criar({ nome: 'Nova fonte', modo: 'auto' }); atual = f.id; if (o.aoEscolher) o.aoEscolher(atual); abrir(f.id, { nova: true });
    }, 'mini');
    function popular() {
      const lista = Fontes.lista();
      sel.replaceChildren(new Option(o.nenhuma || 'Nenhuma (como hoje)', ''), ...lista.map(f => new Option(f.nome + (f.aba ? ' · ' + f.aba : ''), f.id)));
      if (!lista.some(f => f.id === atual)) atual = '';
      sel.value = atual; editar.disabled = !atual;
      const outros = atual ? Fontes.usos(atual).filter(n => n !== o.eu) : [];
      info.textContent = outros.length ? 'Usada também por: ' + outros.join(', ') + '. Mudar a fonte aqui muda para todos eles.' : '';
      info.hidden = !outros.length;
    }
    sel.onchange = () => { atual = sel.value; popular(); if (o.aoEscolher) o.aoEscolher(atual); };
    let naPagina = false;
    const aoMudar = () => { if (raiz.isConnected) naPagina = true; else { if (naPagina) document.removeEventListener('fontes-mudou', aoMudar); return; } popular(); };
    document.addEventListener('fontes-mudou', aoMudar);
    const l = h('label', 'pn-rotulo', o.rotulo || 'Fonte de dados'); l.htmlFor = sel.id;
    const bt = h('div', 'fo-acoes'); bt.append(editar, nova);
    raiz.append(l, sel, bt, info); popular();
    return raiz;
  }

  // entrada nas Configurações (vale para o site todo)
  try {
    Configuracoes.secao({ id: 'fontes', titulo: 'Fontes de dados', montar: corpo => {
      corpo.append(h('p', 'dica', 'Uma fonte diz de onde vêm os registros (aba e colunas). Os contêineres podem escolher uma, em vez de cada um repetir a configuração.'));
      const b = h('button', 'painel-btn', 'Abrir fontes de dados'); b.type = 'button'; b.onclick = () => abrir(); corpo.append(b);
    } });
  } catch (e) { console.error('fontes: não consegui criar a seção nas Configurações:', e); }

  // campo pronto para o Painel (tipo 'custom'): a seção "Fonte de dados" de qualquer contêiner.
  //   o: { valor: () => id da fonte escolhida ('' = nenhuma), aoEscolher(id), eu: 'nome deste contêiner', rotulo?, nenhuma? }
  const campo = o => ({ tipo: 'custom', montar: () => seletor(o) });

  return { abrir, seletor, campo };
})();