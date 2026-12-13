/* Contêiner "Resumo financeiro": os números do período da página (◀ mês ▶): Entradas, Saídas (minhas), Saldo e A receber, cada um com a
   variação contra o período anterior (▲ subiu / ▼ caiu, em texto, não só cor). Calcula no navegador a partir da fonte dos lançamentos
   (js/core/financeiro.js): só gastos MEUS contam como saída; aporte, transferência e empréstimo não são gasto; o que é de outra pessoa fica "a receber".
   Para outros números (horas, contagens, médias) use o "Resumo com números" (numeros.js), que aceita qualquer fonte.
   Configuração: { titulo, fonte }. Sem fonte: "escolha uma fonte" (e um botão para usar a fonte "transacoes", se ela existir). Os valores levam .valor (ocultar valores).
   "Em carteira" = entradas − saídas minhas − o que foi investido (aportes), de todos os meses até hoje; vem em destaque no topo e não segue o ◀ mês ▶, só o limite dele.
   Criado pela tela com "+ Contêiner". Estilo: css/lancamentos.css (lc-chip) e css/financeiro.css (rf-*). Carregue depois de lancamentos.js. */
Containers.registrar('resumofin', ctx => {
  const h = Util.h, PADRAO = { titulo: 'Resumo do período', fonte: '' };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  const fonteId = () => c().fonte || '';
  let msg = '', carregando = false;
  const raiz = h('section', 'box rf-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="rf-titulo"></h2>
      <div class="acoes-topo"><button type="button" class="mini rf-engrenagem" title="Configurar o resumo" aria-label="Configurar o resumo">⚙</button></div>
    </div>
    <p class="rf-periodo"></p>
    <div class="rf-chips lc-totais"></div>
    <p class="rf-msg" aria-live="polite"></p>`;
  const q = s => raiz.querySelector(s);
  const pct = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
  const variacao = (atual, ant) => {
    if (ant === 0 || ant == null) return atual ? 'sem período anterior para comparar' : '';
    const p = (atual - ant) / Math.abs(ant);
    return (p >= 0 ? '▲ ' : '▼ ') + pct.format(Math.abs(p)) + (p >= 0 ? ' a mais' : ' a menos') + ' que no período anterior';
  };
  function render() {
    q('.rf-titulo').textContent = c().titulo;
    const chips = q('.rf-chips'); chips.replaceChildren(); q('.rf-periodo').textContent = Periodo.atual().rotulo;
    const aviso = t => { q('.rf-msg').textContent = t; };
    const id = fonteId();
    if (!id) {
      aviso('Escolha no ⚙ a fonte dos lançamentos.');
      const t = Fontes.obter('transacoes');
      if (t) { const b = h('button', 'mini', 'Usar a fonte “' + t.nome + '”'); b.type = 'button'; b.onclick = () => { ctx.ajustar({ fonte: t.id }); carregar(); }; chips.append(b); }
      return;
    }
    if (!Fontes.obter(id)) return aviso('A fonte escolhida não existe mais. Escolha outra no ⚙.');
    const reg = Fontes.registrosEmCache(id); if (!reg) return aviso(carregando ? 'Carregando…' : msg || 'Ainda sem dados.');
    const lanc = Financeiro.porGasto(Financeiro.normalizar(reg.registros)), per = Periodo.atual(), ant = Periodo.deslocado(-1);
    const dentro = p => lanc.filter(l => l.iso >= p.de && l.iso <= p.ate);
    const s = Financeiro.somas(dentro(per), lanc), a = Financeiro.somas(dentro(ant));
    const chip = (rot, v, va, cls, extra) => {
      const e = h('div', 'lc-chip ' + (cls || '')); e.append(h('span', 'lc-chip-rot', rot), Moeda.valor(v));
      const t = extra || variacao(v, va); if (t) e.append(h('span', 'lc-chip-extra rf-var', t)); chips.append(e);
    };
    // o saldo da carteira: soma dos saldos de todos os meses até hoje (ou até o fim do mês escolhido, se ele já passou)
    const hoje = Financeiro.hojeIso(), cart = Financeiro.carteira(lanc, per.ate < hoje ? per.ate : hoje), fd = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' });
    const [ca, cm, cd] = cart.ate.split('-').map(Number);
    chip('Em carteira', cart.total, null, 'carteira ' + (cart.total < 0 ? 'negativo' : 'entrada'), 'entradas ' + Moeda.formatar(cart.entradas) + ' − saídas ' + Moeda.formatar(cart.saidas) + ' − investido ' + Moeda.formatar(cart.investido) + (cart.aReceber > 0.005 ? ' − a receber ' + Moeda.formatar(cart.aReceber) : ''));
    const em = chips.lastChild; em.append(h('span', 'lc-chip-extra', cart.meses + (cart.meses === 1 ? ' mês' : ' meses') + ' · até ' + fd.format(new Date(ca, cm - 1, cd))));
    chip('Entradas', s.entradas, a.entradas, 'entrada'); chip('Saídas', s.saidas, a.saidas, 'saida', s.previstas ? 'previsto: ' + Moeda.formatar(s.previstas) + ' · ' + variacao(s.saidas, a.saidas) : '');
    chip('Saldo', s.saldo, a.saldo, s.saldo < 0 ? 'negativo' : 'entrada', ''); chip('A receber', s.aReceber, null, 'receber', '');
    aviso('');
  }
  async function carregar(forcar) {
    const id = fonteId(); if (!id) return render();
    Financeiro.garantirCampos(id); carregando = true; msg = ''; render();
    try { await Fontes.ler(id, { forcar: !!forcar }); } catch (err) { msg = 'Não consegui ler a fonte: ' + err.message; }
    carregando = false; render();
  }
  const mudar = (chave, valor) => { ctx.ajustar({ [chave]: valor }); render(); Painel.titulo(c().titulo); };
  const CAMPOS = [
    { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    FontesUI.campo({ valor: () => fonteId(), get eu() { return c().titulo; }, nenhuma: 'Nenhuma (escolha uma)', aoEscolher: id => { ctx.ajustar({ fonte: id }); msg = ''; Painel.atualizar(); carregar(); } })
  ];
  q('.rf-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Resumo financeiro · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: c, aoMudar: mudar });
  ['periodo-mudou', 'moeda-mudou', 'valores-ocultos', 'contas-mudou'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && fonteId() && ev.detail && ev.detail.id === fonteId()) render(); });
  document.addEventListener('fontes-mudou', () => { if (!raiz.isConnected) return; render(); if (fonteId() && !Fontes.registrosEmCache(fonteId())) carregar(); });
  return { raiz, iniciar() { render(); if (fonteId() && ctx.visivel()) carregar(); }, aparecer() { if (fonteId()) carregar(); else render(); } };
});