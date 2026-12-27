/* Contêiner "Evolução da carteira": quanto sua carteira valia ao longo do tempo.
   
   Mostra o valor REAL que você registrou. O botão "Registrar fechamento" grava, na fonte Histórico, uma linha por ativo com o valor de hoje (pede para
     apertar duas vezes; não registra duas vezes no mesmo dia). Gráfico empilhado por classe, uma coluna por fechamento.
   No alto, o desempenho no período (1 mês a 12 meses): começo, aportes, rendimento, comparação com o CDI e quanto rendeu cada ativo (Invest.desempenho).
   Configuração: { titulo, periodo: '1m' | '3m' | '6m' | 'ano' | '12m', fonte: 'historico', operacoes: 'operacoes', posicoes: 'posicoes' }. Valores com .valor (ocultar valores).
   Criado pela tela com "+ Contêiner". Estilo: css/invest.css (iv-*). Carregue depois de carteira.js. */
Containers.registrar('evolucao', ctx => {
  const h = Util.h, PADRAO = { titulo: 'Evolução da carteira', fonte: '', operacoes: '', posicoes: '', modo: 'fechamentos', periodo: '3m' };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  const pega = (v, id) => v || (Fontes.obter(id) ? id : '');
  const histId = () => pega(c().fonte, 'historico'), opId = () => pega(c().operacoes, 'operacoes'), posId = () => pega(c().posicoes, 'posicoes');
  let msg = '', ocupado = false, pedindo = false, timer = 0, grafico = null;
  const fData = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' }), fMes = new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit' });
  const dataDe = iso => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
  const raiz = h('section', 'box iv-box iv-evol');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="iv-titulo"></h2><div class="acoes-topo"><button type="button" class="mini iv-engrenagem" title="Configurar a evolução" aria-label="Configurar a evolução">⚙</button></div></div>
    <div class="iv-desempenho"></div>
    <h3 class="iv-sub">Patrimônio ao longo do tempo</h3>
    <div class="iv-barra"><div class="iv-pills"></div><span class="iv-ult"></span><span class="iv-acao"></span></div>
    <p class="iv-aviso" hidden></p>
    <div class="iv-grafico"></div>
    <p class="iv-msg" aria-live="polite"></p>`;
  const q = s => raiz.querySelector(s);
  const aviso = t => { const a = q(':scope > .iv-aviso'); a.hidden = !t; a.textContent = t || ''; };

  function dadosFechamentos() { const r = histId() && Fontes.registrosEmCache(histId()); return r ? Invest.fechamentos(r.registros) : null; }
  const fP = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });
  // primeiro dia do período escolhido
  function comecoDe(p, hoje) {
    const [a, m, d] = hoje.split('-').map(Number); if (p === 'ano') return (a - 1) + '-12-31';
    const meses = parseInt(p, 10) || 3, ultimo = new Date(a, m - meses, 0).getDate(), x = new Date(a, m - 1 - meses, Math.min(d, ultimo));
    return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  }
  function carteiraAtual() { const r = posId() && Fontes.registrosEmCache(posId()); return r ? Invest.carteira(r.registros, Financeiro.emCache(), { taxa: Invest.config().taxa }).itens : null; }
  function desempenho() {
    const caixa = q('.iv-desempenho'); caixa.replaceChildren(); const itens = carteiraAtual(); if (!itens || !itens.some(i => !i.zerado)) return;
    const pills = h('div', 'iv-pills'); pills.setAttribute('role', 'group'); pills.setAttribute('aria-label', 'Período');
    [['1m', '1 mês'], ['3m', '3 meses'], ['6m', '6 meses'], ['ano', 'No ano'], ['12m', '12 meses']].forEach(([k, t]) => { const b = h('button', 'iv-pill' + (c().periodo === k ? ' ativa' : ''), t); b.type = 'button'; b.setAttribute('aria-pressed', String(c().periodo === k)); b.onclick = () => { ctx.ajustar({ periodo: k }); render(); buscarCdi(); }; pills.append(b); });
    caixa.append(pills);
    const hoje = Financeiro.hojeIso(), m = Financeiro.emCache(), rh = histId() && Fontes.registrosEmCache(histId()), ro = opId() && Fontes.registrosEmCache(opId());
    const r = Invest.desempenho({ itens, fechs: rh ? Invest.fechamentos(rh.registros) : [], ops: ro ? Invest.operacoes(ro.registros) : [], aportes: m ? Financeiro.aportes(m, hoje) : [], serie: Invest.serieCdi(), de: comecoDe(c().periodo, hoje), hoje });
    if (!r.linhas.length) { caixa.append(h('p', 'iv-aviso', 'Para medir este período falta um ponto de partida: use “+ Registrar fechamento” e, a partir do dia seguinte, o rendimento aparece aqui. Saldos com “% do CDI” são estimados assim que o CDI for carregado.')); return; }
    const cor = v => v > 0.004 ? 'sobe' : v < -0.004 ? 'desce' : '';
    const com = v => { const e = h('span'); e.append(v > 0.004 ? '▲ ' : v < -0.004 ? '▼ ' : '', Moeda.valor(Math.abs(v))); return e; };
    const destaque = h('div', 'iv-rendeu'), grande = h('strong', cor(r.total.rendimento)); grande.append(com(r.total.rendimento));
    const nota = h('span', 'iv-aviso', (r.total.pct == null ? '' : fP.format(r.total.pct) + ' no período') + (r.cdi == null ? '' : ' · CDI: ' + fP.format(r.cdi)) + (r.total.pct != null && r.cdi > 0 && r.total.pct > 0 ? ' · ' + Math.round(r.total.pct / r.cdi * 100) + '% do CDI' : ''));
    destaque.append(h('span', 'iv-aviso', 'Rendeu desde ' + fData.format(dataDe(r.inicio))), grande, nota); caixa.append(destaque);
    const conta = h('dl', 'iv-conta');
    [['Você tinha', Moeda.valor(r.total.inicio)], [r.total.aportes < -0.004 ? 'Você retirou' : 'Você aportou', Moeda.valor(Math.abs(r.total.aportes))], ['Rendimento', com(r.total.rendimento)], ['Hoje', Moeda.valor(r.total.fim)]].forEach(([t, v]) => { const dd = h('dd'); dd.append(v); conta.append(h('dt', null, t), dd); });
    caixa.append(conta, h('h3', 'iv-sub', 'Quanto rendeu cada ativo'));
    const lista = h('ul', 'iv-rend');
    r.linhas.forEach(l => { const li = h('li'), nome = h('span'), val = h('span', cor(l.rendimento)); nome.append(h('strong', null, l.ativo)); if (l.estimado) nome.append(h('small', null, 'estimado pelo CDI')); else if (l.semCdi) nome.append(h('small', null, 'sem “% do CDI”: conta só a mudança do saldo')); val.append(com(l.rendimento)); if (l.pct != null) val.append(h('small', null, fP.format(l.pct))); li.append(nome, val); lista.append(li); });
    caixa.append(lista);
    if (r.fora.length) caixa.append(h('p', 'iv-aviso', 'Fora da conta, por não haver fechamento no período: ' + r.fora.join(', ') + '.'));
    if (r.linhas.some(l => l.estimado) && !r.comFechamento) caixa.append(h('p', 'iv-aviso', 'A estimativa supõe que o saldo atual, menos os aportes anotados no Diário, ficou aplicado o período todo.'));
  }
  // o CDI vem do Banco Central; sem ele, os saldos ficam sem estimativa
  async function buscarCdi() {
    const hoje = Financeiro.hojeIso(), rh = histId() && Fontes.registrosEmCache(histId()), de = comecoDe(c().periodo, hoje);
    const antes = rh ? Invest.fechamentos(rh.registros).filter(f => f.iso <= de).pop() : null;
    try { await Invest.atualizarCdi(antes ? antes.iso : de, hoje); render(); } catch (e) { /* sem CDI agora */ }
  }
  function render() {
    desempenho();
    q('.iv-titulo').textContent = c().titulo; q('.iv-msg').textContent = msg; aviso('');
    const pills = q('.iv-barra > .iv-pills'); pills.replaceChildren();
    const acao = q('.iv-acao'); acao.replaceChildren(); const area = q('.iv-grafico');
    if (!Fontes.obter('historico') || !Fontes.obter('operacoes')) {                          // quem criou só as fontes da Etapa 5 precisa destas duas
      const b = h('button', 'mini', 'Criar as fontes que faltam (Operações e Histórico)'); b.type = 'button';
      b.onclick = () => { Invest.criarFontes(); msg = 'Fontes criadas. No ⚙ → Fonte de dados de cada uma, use “Criar aba no Google Sheets”.'; render(); }; acao.append(b);
    }
    let d = null, extra = '';
    {
      if (!histId() || !Fontes.obter(histId())) { aviso('Crie as fontes dos investimentos na Carteira (botão “Criar as fontes dos investimentos”) e as abas no Google Sheets. A fonte “Histórico” guarda os fechamentos.'); area.replaceChildren(); grafico = null; return; }
      const f = dadosFechamentos(); if (!f) { aviso(msg ? '' : 'Carregando…'); area.replaceChildren(); grafico = null; return; }
      const grava = Fontes.obter(histId()).modo === 'auto' && posId();
      if (grava) { const b = h('button', 'mini' + (pedindo ? ' perigo' : ''), pedindo ? 'Registrar agora?' : '+ Registrar fechamento'); b.type = 'button'; b.disabled = ocupado; b.onclick = registrar; acao.append(b); }
      if (!f.length) { aviso('Nenhum fechamento ainda. Use “+ Registrar fechamento” para guardar o valor de hoje; a evolução aparece a partir do segundo.'); area.replaceChildren(); grafico = null; return; }
      const atual = carteiraAtual(), hojeIso = Financeiro.hojeIso();   // o valor de hoje entra como última coluna
      if (atual && f[f.length - 1].iso < hojeIso) { const porClasse = {}; atual.filter(i => !i.zerado).forEach(i => { const k = i.classe || 'Sem classe'; porClasse[k] = (porClasse[k] || 0) + i.atual; }); f.push({ iso: hojeIso, porClasse, hoje: true }); }
      const classes = [...new Set(f.flatMap(x => Object.keys(x.porClasse)))];
      d = { tipo: 'empilhadas', rotulos: f.map(x => x.hoje ? 'hoje' : fMes.format(dataDe(x.iso)) + (f.filter(y => y.iso.slice(0, 7) === x.iso.slice(0, 7)).length > 1 ? ' ' + x.iso.slice(8) : '')), series: classes.map(cl => ({ nome: cl, valores: f.map(x => x.porClasse[cl] || 0) })), formato: 'moeda', valores: f.length <= 12, titulo: 'Evolução do patrimônio' };
      const ult = f.filter(x => !x.hoje).pop(); q('.iv-ult').textContent = 'Último: ' + fData.format(dataDe(ult.iso)); extra = '';
    }
    if (!grafico) { grafico = Desenho.grafico(d); area.replaceChildren(grafico.el); } else { grafico.atualizar(d); if (!area.contains(grafico.el)) area.replaceChildren(grafico.el); }
  }
  const erroTxt = e => /internet|conexão/i.test((e && e.message) || '') ? 'Sem conexão: nada foi alterado.' : (e && e.message) || 'erro desconhecido';
  async function carregar(forcar) {
    try { if (histId()) await Fontes.ler(histId(), { forcar: !!forcar }); if (posId()) await Fontes.ler(posId(), {}); if (opId()) await Fontes.ler(opId(), {}); await Financeiro.ler(false); msg = ''; } catch (err) { msg = 'Não consegui ler: ' + erroTxt(err); } render(); await buscarCdi();
  }
  function registrar() {
    if (ocupado) return;
    if (!pedindo) { pedindo = true; clearTimeout(timer); timer = setTimeout(() => { pedindo = false; render(); }, 4000); return render(); }
    pedindo = false; clearTimeout(timer); ocupado = true; msg = 'Registrando…'; render();
    (async () => {
      try {
        await Fontes.ler(histId(), { forcar: true }); await Fontes.ler(posId(), { forcar: true });
        const hoje = Financeiro.hojeIso(), ja = Invest.fechamentos(Fontes.registrosEmCache(histId()).registros).some(x => x.iso === hoje);
        if (ja) throw new Error('Já existe um fechamento de hoje. Se precisar refazer, apague as linhas de hoje na aba Histórico.');
        const lan = Financeiro.emCache(), cart = Invest.carteira(Fontes.registrosEmCache(posId()).registros, lan, { taxa: Invest.config().taxa });
        const itens = cart.itens.filter(i => i.atual > 0); if (!itens.length) throw new Error('Nenhum ativo com valor para registrar. Cadastre-os na Carteira.');
        let n = 0;
        try { for (const i of itens) { const reg = { data: hoje, ativo: i.ativo, valor: i.atual }; if (i.classe) reg.classe = i.classe; if (i.quantidade > 0) reg.quantidade = i.quantidade; if (i.preco != null) reg.preco = i.preco; await Fontes.gravar(histId(), reg); n++; } }
        catch (err) { throw new Error('Gravei ' + n + ' de ' + itens.length + ' ativos; parou: ' + erroTxt(err)); }
        msg = 'Fechamento de hoje registrado (' + n + ' ativos).';
      } catch (err) { msg = erroTxt(err); }
      ocupado = false; render(); try { await Fontes.ler(histId(), { forcar: true }); } catch (e) { /* relê na próxima */ } render();
    })();
  }
  const mudar = (k, v) => { ctx.ajustar({ [k]: v }); render(); Painel.titulo(c().titulo); };
  const CAMPOS = [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' }];
  q('.iv-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Evolução · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: c, aoMudar: mudar });
  ['moeda-mudou', 'valores-ocultos'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && ev.detail && [histId(), opId(), posId()].includes(ev.detail.id)) render(); });
  document.addEventListener('fontes-mudou', () => { if (!raiz.isConnected) return; render(); carregar(); });
  const inicio = () => carregar();
  return { raiz, iniciar() { render(); if (ctx.visivel()) inicio(); }, aparecer() { inicio(); } };
});