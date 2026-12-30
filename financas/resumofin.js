/* Contêiner "Resumo financeiro": os números do período da página (◀ mês ▶): Entradas, Saídas e Saldo, cada um com a variação contra o período anterior
   (▲ subiu / ▼ caiu, em texto, não só cor). Calcula no navegador a partir dos lançamentos em partidas dobradas (financeiro.js e contabil.js):
   entrada = receita, saída = despesa na data da compra (compra no cartão conta no mês da compra, não no da fatura).
   Em destaque: "Total investido" = valor de HOJE da Carteira de ativos (com a última cotação salva), SEM os fundos; "Em fundos" mostra os fundos à parte
   (o que é fundo se ajusta no ⚙; ver Invest.separarFundos). "Em carteira" é só Banco e Dinheiro, fora o reservado para a fatura, e segue o limite do ◀ mês ▶.
   Configuração: { titulo, fundos: 'Fundo, Fundos' }. Os valores levam .valor (ocultar valores). Estilo: lancamentos.css (lc-chip) e financeiro.css (rf-*). */
Containers.registrar('resumofin', ctx => {
  const h = Util.h, PADRAO = { titulo: 'Resumo do período', fundos: 'Fundo, Fundos' };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  let msg = '', carregando = false, erroPos = '';
  const posId = () => (Fontes.obter('posicoes') ? 'posicoes' : '');
  const raiz = h('section', 'box rf-box'), topo = h('div', 'box-topo'), titulo = h('h2', 'rf-titulo'), acoes = h('div', 'acoes-topo'), engrenagem = h('button', 'mini rf-engrenagem', '⚙');
  engrenagem.type = 'button'; engrenagem.title = engrenagem.ariaLabel = 'Configurar o resumo'; acoes.append(engrenagem); topo.append(titulo, acoes);
  const periodoEl = h('p', 'rf-periodo'), chips = h('div', 'rf-chips lc-totais'), msgEl = h('p', 'rf-msg'); msgEl.setAttribute('aria-live', 'polite');
  raiz.append(topo, periodoEl, chips, msgEl);
  const pct = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
  const variacao = (atual, ant) => {
    if (ant === 0 || ant == null) return atual ? 'sem período anterior para comparar' : '';
    const p = (atual - ant) / Math.abs(ant);
    return (p >= 0 ? '▲ ' : '▼ ') + pct.format(Math.abs(p)) + (p >= 0 ? ' a mais' : ' a menos') + ' que no período anterior';
  };
  function render() {
    titulo.textContent = c().titulo; chips.replaceChildren(); periodoEl.textContent = Periodo.atual().rotulo;
    const m = Financeiro.emCache();
    if (!m) { msgEl.textContent = carregando ? 'Carregando…' : msg || 'Ainda sem dados. Abra Transações e toque em “Criar abas e contas iniciais”.'; return; }
    const per = Periodo.atual(), ant = Periodo.deslocado(-1), s = Financeiro.somas(m, per.de, per.ate), a = Financeiro.somas(m, ant.de, ant.ate);
    const chip = (rot, v, va, cls, extra) => {
      const e = h('div', 'lc-chip ' + (cls || '')); e.append(h('span', 'lc-chip-rot', rot), Moeda.valor(v));
      const t = extra || variacao(v, va); if (t) e.append(h('span', 'lc-chip-extra rf-var', t)); chips.append(e);
    };
    const hoje = Financeiro.hojeIso(), ate = per.ate < hoje ? per.ate : hoje, cart = Financeiro.carteira(m, ate);
    const [ca, cm, cd] = ate.split('-').map(Number), fd = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' });
    chipsInvestidos(m, hoje, fd);
    chip('Em carteira', cart.total, null, cart.total < 0 ? 'negativo' : 'entrada', 'Banco e Dinheiro' + (cart.reservado ? ' (fora ' + Moeda.formatar(cart.reservado) + ' reservado p/ fatura)' : '') + (cart.adiantado > 0 ? ' · à parte: ' + Moeda.formatar(cart.adiantado) + ' que já te pagaram' : ''));
    chip('Entradas', s.entradas, a.entradas, 'entrada'); chip('Saídas', s.saidas, a.saidas, 'saida', s.previstas ? 'previsto: ' + Moeda.formatar(s.previstas) + ' · ' + variacao(s.saidas, a.saidas) : '');
    chip('Saldo', s.saldo, a.saldo, s.saldo < 0 ? 'negativo' : 'entrada', '');
    if (cart.aDevolver > 0.005) chip('A devolver', cart.aDevolver, null, 'negativo', 'pagaram a mais');
    msgEl.textContent = '';
  }
  // "Total investido" (valor de hoje, sem fundos) e "Em fundos": não seguem o ◀ mês ▶, porque só existe a cotação atual
  function chipsInvestidos(m, hoje, fd) {
    const cartao = (rot, v, cls, ...extra) => { const e = h('div', 'lc-chip ' + cls); e.append(h('span', 'lc-chip-rot', rot), v); const x = h('span', 'lc-chip-extra rf-var'); x.append(...extra); e.append(x); chips.append(e); };
    const reg = posId() ? Fontes.registrosEmCache(posId()) : null;
    if (posId() && !reg) {                    // sem a carteira lida, não mostra um número que ainda vai mudar
      const espera = erroPos || 'Carregando…';
      cartao('Total investido', h('span', 'valor', '–'), 'investido', espera); cartao('Em fundos', h('span', 'valor', '–'), '', espera); return;
    }
    const itens = reg ? Invest.carteira(reg.registros, m, { taxa: Invest.config().taxa, hoje }).itens : [];
    const r = Invest.separarFundos(itens, m, c().fundos, hoje), extra = [];
    if (r.porAportes) extra.push('aportes − retiradas (Carteira de ativos vazia)');
    else {
      if (r.resultado != null) extra.push(r.resultado < 0 ? '▼ ' : '▲ ', Moeda.valor(Math.abs(r.resultado)), (r.resultadoPct == null ? '' : ' (' + pct.format(Math.abs(r.resultadoPct)) + ')') + ' sobre o que você pôs · ');
      const [a, me, d] = r.atualizado.split('-').map(Number);
      extra.push(r.atualizado ? 'valores de ' + fd.format(new Date(a, me - 1, d)) : 'valor atual');
    }
    cartao('Total investido', Moeda.valor(r.investido), 'investido ' + (r.investido < 0 ? 'negativo' : 'entrada'), ...extra);
    cartao('Em fundos', Moeda.valor(r.fundos), '', r.qtdFundos ? 'para gastar depois' : 'nenhum fundo encontrado (ajuste no ⚙)');
  }
  async function carregar(forcar) {
    carregando = true; msg = ''; render(); const r = await Financeiro.ler(!!forcar);
    if (!r.ok) msg = 'Ainda não li as abas (' + r.erro + ').'; carregando = false; render();
    if (!posId()) return;
    try { await Fontes.ler(posId(), { forcar: !!forcar }); erroPos = ''; } catch (err) { erroPos = 'Não consegui ler a carteira.'; }
    render();
    // saldos com "% do CDI": busca o CDI para o valor de hoje (se falhar, fica o último saldo)
    const reg = Fontes.registrosEmCache(posId()), hoje = Financeiro.hojeIso();
    const desde = ((reg && reg.registros) || []).filter(x => Number(x.cdi) > 0 && x.atualizado && x.atualizado.iso && x.atualizado.iso < hoje).map(x => x.atualizado.iso).sort()[0];
    if (desde) { try { await Invest.atualizarCdi(desde, hoje); render(); } catch (e) { /* sem CDI agora */ } }
  }
  engrenagem.onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Resumo financeiro · as mudanças valem na hora', alvo: raiz, campos: [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' }, { chave: 'fundos', rotulo: 'O que é fundo (classes ou nomes, separados por vírgula)', tipo: 'texto', dica: 'Fica fora do “Total investido” e aparece em “Em fundos”.' }], valores: c, aoMudar: (k, v) => { ctx.ajustar({ [k]: v }); render(); Painel.titulo(c().titulo); } });
  ['periodo-mudou', 'moeda-mudou', 'valores-ocultos', 'invest-mudou', 'fontes-mudou'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && ev.detail && ['pd-diario', 'pd-contas', 'posicoes'].includes(ev.detail.id)) render(); });
  return { raiz, iniciar() { render(); if (ctx.visivel()) carregar(false); }, aparecer() { carregar(false); } };
});