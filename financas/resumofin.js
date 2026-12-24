/* Contêiner "Resumo financeiro": os números do período da página (◀ mês ▶): Entradas, Saídas, Saldo e A receber, cada um com a variação contra o período anterior
   (▲ subiu / ▼ caiu, em texto, não só cor). Calcula no navegador a partir dos lançamentos em partidas dobradas (js/core/financeiro.js e contabil.js):
   entrada = receita, saída = despesa na data da compra (compra no cartão conta no mês da compra, não no da fatura); o que é de outra pessoa fica "a receber" até eu assumir.
   Em destaque: "Total investido" (aportes − retiradas, até hoje) e "Em carteira" (só Banco e Dinheiro, fora o que está reservado para a fatura); "Reservado p/ fatura" aparece quando há.
   Os dois não seguem o ◀ mês ▶, só o limite dele. Configuração: { titulo }. Os valores levam .valor (ocultar valores).
   Criado pela tela com "+ Contêiner". Estilo: css/lancamentos.css (lc-chip) e css/financeiro.css (rf-*). Carregue depois de lancamentos.js. */
Containers.registrar('resumofin', ctx => {
  const h = Util.h, PADRAO = { titulo: 'Resumo do período' };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  let msg = '', carregando = false;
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
    const hoje = Financeiro.hojeIso(), ate = per.ate < hoje ? per.ate : hoje, cart = Financeiro.carteira(m, ate), investido = Financeiro.aportes(m, ate).reduce((x, y) => x + y.valor, 0);
    const [ca, cm, cd] = ate.split('-').map(Number), fd = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' });
    chip('Total investido', investido, null, 'investido ' + (investido < 0 ? 'negativo' : 'entrada'), 'aportes − retiradas · até ' + fd.format(new Date(ca, cm - 1, cd)));
    chip('Em carteira', cart.total, null, cart.total < 0 ? 'negativo' : 'entrada', 'Banco e Dinheiro' + (cart.reservado ? ' (fora ' + Moeda.formatar(cart.reservado) + ' reservado p/ fatura)' : ''));
    chip('Entradas', s.entradas, a.entradas, 'entrada'); chip('Saídas', s.saidas, a.saidas, 'saida', s.previstas ? 'previsto: ' + Moeda.formatar(s.previstas) + ' · ' + variacao(s.saidas, a.saidas) : '');
    chip('Saldo', s.saldo, a.saldo, s.saldo < 0 ? 'negativo' : 'entrada', ''); chip('A receber', cart.aReceber, null, 'receber', 'até ' + fd.format(new Date(ca, cm - 1, cd)));
    if (cart.aDevolver > 0.005) chip('A devolver', cart.aDevolver, null, 'negativo', 'pagaram a mais');
    msgEl.textContent = '';
  }
  async function carregar(forcar) {
    carregando = true; msg = ''; render(); const r = await Financeiro.ler(!!forcar);
    if (!r.ok) msg = 'Ainda não li as abas (' + r.erro + ').'; carregando = false; render();
  }
  engrenagem.onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Resumo financeiro · as mudanças valem na hora', alvo: raiz, campos: [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' }], valores: c, aoMudar: (k, v) => { ctx.ajustar({ [k]: v }); render(); Painel.titulo(c().titulo); } });
  ['periodo-mudou', 'moeda-mudou', 'valores-ocultos'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && ev.detail && ['pd-diario', 'pd-contas'].includes(ev.detail.id)) render(); });
  return { raiz, iniciar() { render(); if (ctx.visivel()) carregar(false); }, aparecer() { carregar(false); } };
});