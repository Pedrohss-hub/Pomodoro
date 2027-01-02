/* Contêiner "Resumo financeiro". Em cima, o que você tem HOJE: Total investido (Carteira de ativos, sem o que está guardado), Guardado (dinheiro separado para
   gastar depois; o que conta se ajusta no ⚙, ver Invest.separarFundos) e Em carteira (Banco e Dinheiro, fora o que é da fatura).
   Embaixo, o período da página (◀ mês ▶): Entrou, Saiu e Sobrou, cada um com a variação e duas barras (período anterior e atual) na mesma escala.
   A seta diz se subiu ou caiu; a cor diz se isso é bom ou ruim. Saída = despesa na data da compra. Valores levam .valor (ocultar). Estilo: financeiro.css (rs-*). */
Containers.registrar('resumofin', ctx => {
  const h = Util.h, PADRAO = { titulo: 'Resumo do período', fundos: 'Fundo, Fundos, Guardado' };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  let msg = '', carregando = false, erroPos = '';
  const posId = () => (Fontes.obter('posicoes') ? 'posicoes' : '');
  const raiz = h('section', 'box rs-box'), topo = h('div', 'rs-tem'), cab = h('div', 'rs-cab'), fluxo = h('div', 'rs-fluxo'), msgEl = h('p', 'rf-msg'); msgEl.setAttribute('aria-live', 'polite');
  const titulo = h('h2', 'rs-periodo'), comparado = h('span', 'rs-comparado'), engrenagem = h('button', 'mini rf-engrenagem', '⚙');
  engrenagem.type = 'button'; engrenagem.title = engrenagem.ariaLabel = 'Configurar o resumo'; cab.append(titulo, comparado, engrenagem);
  raiz.append(topo, cab, fluxo, msgEl);
  const pct = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 0 }), pct1 = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
  const fMes = new Intl.DateTimeFormat(undefined, { month: 'long' }), fCurto = new Intl.DateTimeFormat(undefined, { month: 'short' });
  const nomeDe = (p, curto) => { if (p.tipo === 'mes') return (curto ? fCurto : fMes).format(p.inicio).replace('.', ''); if (p.tipo === 'trimestre') return 'T' + (Math.floor(p.inicio.getMonth() / 3) + 1); return String(p.inicio.getFullYear()); };
  function cartao(cls, rot, valor, ...sub) { const e = h('div', 'rs-cartao ' + cls), v = h('strong'); v.append(valor); const x = h('span', 'rs-sub'); x.append(...sub); e.append(h('span', 'rs-rot', rot), v, x); topo.append(e); }
  // o que você tem hoje: não segue o ◀ mês ▶ no investido e no guardado, porque só existe a cotação atual
  function oQueTem(m, ate) {
    const hoje = Financeiro.hojeIso(), reg = posId() ? Fontes.registrosEmCache(posId()) : null, traco = () => h('span', 'valor', '–');
    if (posId() && !reg) { const espera = erroPos || 'Carregando…'; cartao('investido', 'Total investido', traco(), espera); cartao('', 'Guardado', traco(), espera); }
    else {
      const itens = reg ? Invest.carteira(reg.registros, m, { taxa: Invest.config().taxa, hoje }).itens : [], r = Invest.separarFundos(itens, m, c().fundos, hoje);
      const sub = [];
      if (r.resultadoPct != null) { const e = h('b', r.resultado < 0 ? 'ruim' : 'bom', (r.resultado < 0 ? '▼ ' : '▲ ') + pct1.format(Math.abs(r.resultadoPct))); e.title = 'Comparado ao preço de compra'; sub.push(e); }
      cartao('investido', 'Total investido', Moeda.valor(r.investido), ...sub);
      cartao('', 'Guardado', Moeda.valor(r.fundos), r.qtdFundos ? 'Para gastar depois' : 'Nada encontrado (ajuste no ⚙)');
    }
    const cart = Financeiro.carteira(m, ate), sub = ['Banco e Dinheiro'];
    if (cart.aDevolver > 0.005) sub.push(' · a devolver ', Moeda.valor(cart.aDevolver));
    cartao(cart.total < 0 ? 'negativo' : 'carteira', 'Em carteira', Moeda.valor(cart.total), ...sub);
  }
  function render() {
    topo.replaceChildren(); fluxo.replaceChildren(); comparado.textContent = '';
    const per = Periodo.atual(), ant = Periodo.deslocado(-1); titulo.textContent = per.tipo === 'mes' ? nomeDe(per) : per.rotulo;
    const m = Financeiro.emCache();
    if (!m) { msgEl.textContent = carregando ? 'Carregando…' : msg || 'Ainda sem dados. Abra Transações e toque em “Criar abas e contas iniciais”.'; return; }
    const s = Financeiro.somas(m, per.de, per.ate), a = Financeiro.somas(m, ant.de, ant.ate), hoje = Financeiro.hojeIso();
    oQueTem(m, per.ate < hoje ? per.ate : hoje);
    comparado.textContent = 'comparado com ' + nomeDe(ant);
    const max = Math.max(1, ...[s.entradas, s.saidas, s.saldo, a.entradas, a.saidas, a.saldo].map(Math.abs));
    const barra = (rot, v, cls) => { const l = h('div', 'rs-barra ' + cls), trilho = h('span', 'rs-trilho'), i = h('i'), n = h('span', 'rs-num'); i.style.width = Math.abs(v) / max * 100 + '%'; trilho.append(i); n.append(Moeda.valor(v)); l.append(h('span', null, rot), trilho, n); return l; };
    const bloco = (rot, v, va, subirEhBom, cls, nota) => {
      const e = h('div', 'rs-cartao ' + cls + (v < 0 ? ' negativo' : '')), linha = h('div', 'rs-linha'), valor = h('strong'); valor.append(Moeda.valor(v)); linha.append(h('span', 'rs-rot', rot));
      if (va && !(v === 0 && per.ate >= hoje)) { const p = (v - va) / Math.abs(va); if (Math.abs(p) >= 0.005) linha.append(h('span', 'rs-selo ' + ((p > 0) === subirEhBom ? 'bom' : 'ruim'), (p > 0 ? '▲ ' : '▼ ') + pct.format(Math.abs(p)))); }
      e.append(linha, valor, barra(nomeDe(ant, true), va, 'antes'), barra(nomeDe(per, true), v, 'agora'));
      if (nota) { const x = h('span', 'rs-sub'); x.append(...nota); e.append(x); }
      fluxo.append(e);
    };
    bloco('Entrou', s.entradas, a.entradas, true, 'entrou');
    bloco('Saiu', s.saidas, a.saidas, false, 'saiu', s.previstas ? ['Ainda previsto: ', Moeda.valor(s.previstas)] : null);
    bloco('Sobrou', s.saldo, a.saldo, true, 'sobrou');
    msgEl.textContent = '';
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
  engrenagem.onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Resumo financeiro · as mudanças valem na hora', alvo: raiz, campos: [{ chave: 'fundos', rotulo: 'O que é dinheiro guardado (classes ou nomes, separados por vírgula)', tipo: 'texto', dica: 'Fica fora do “Total investido” e aparece em “Guardado”.' }], valores: c, aoMudar: (k, v) => { ctx.ajustar({ [k]: v }); render(); } });
  ['periodo-mudou', 'moeda-mudou', 'valores-ocultos', 'invest-mudou', 'fontes-mudou'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && ev.detail && ['pd-diario', 'pd-contas', 'posicoes'].includes(ev.detail.id)) render(); });
  return { raiz, iniciar() { render(); if (ctx.visivel()) carregar(false); }, aparecer() { carregar(false); } };
});
