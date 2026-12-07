/* Contêiner "Resumo anual": uma linha por ano com Receita, Gasto, Aporte líquido, Patrimônio, Variação % contra o ano anterior, Rendimento da renda fixa e da renda variável,
   e as barras do patrimônio por ano. Tudo calculado no navegador:
   - Receita, Gasto e Aporte vêm dos Lançamentos (gasto = só o SEU; aporte = lançamentos tipo Aporte; previstos de data futura ficam de fora).
   - Patrimônio = o último fechamento registrado em cada ano (fonte Histórico, bloco Evolução). Ano sem fechamento fica com "–".
   - Rendimento = quanto a classe cresceu entre o fim do ano anterior e o fim do ano, menos o que você aportou nela. Precisa de fechamento nos dois anos.
     Quais classes são "renda variável" se escolhe em Configurações → Esta página → Investimentos.
   Configuração: { titulo, lancamentos: 'transacoes', historico: 'historico', posicoes: 'posicoes' } (vazios usam essas fontes se existirem). Estilo: css/invest.css (iv-tabela). */
Containers.registrar('anual', ctx => {
  const h = Util.h, PADRAO = { titulo: 'Desempenho anual', lancamentos: '', historico: '', posicoes: '' };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  const pega = (v, id) => v || (Fontes.obter(id) ? id : '');
  const lancId = () => pega(c().lancamentos, 'transacoes'), histId = () => pega(c().historico, 'historico'), posId = () => pega(c().posicoes, 'posicoes');
  let msg = '', grafico = null;
  const fPct = new Intl.NumberFormat(undefined, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const raiz = h('section', 'box iv-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="iv-titulo"></h2><div class="acoes-topo"><button type="button" class="mini iv-engrenagem" title="Configurar o resumo anual" aria-label="Configurar o resumo anual">⚙</button></div></div>
    <p class="iv-aviso" hidden></p>
    <div class="iv-grafico"></div>
    <div class="iv-rolagem"><table class="iv-tabela iv-anual"></table></div>
    <p class="iv-msg" aria-live="polite"></p>`;
  const q = s => raiz.querySelector(s);
  function render() {
    q('.iv-titulo').textContent = c().titulo; q('.iv-msg').textContent = msg; const av = q('.iv-aviso'), tab = q('.iv-anual'), area = q('.iv-grafico'); tab.replaceChildren(); av.hidden = true;
    const l = lancId() && Fontes.registrosEmCache(lancId()), hi = histId() && Fontes.registrosEmCache(histId()), po = posId() && Fontes.registrosEmCache(posId());
    if (!l && !hi) { av.hidden = false; av.textContent = (!lancId() && !histId()) ? 'Crie a fonte dos lançamentos (aba Transações) e as fontes dos investimentos (aba Investimentos).' : (msg ? '' : 'Carregando…'); area.replaceChildren(); grafico = null; return; }
    const classes = po ? Invest.classes(po.registros) : {}, norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(), mapa = {}; Object.keys(classes).forEach(a => { mapa[norm(a)] = classes[a]; });
    const linhas = Invest.anual(l ? Financeiro.normalizar(l.registros) : [], hi ? Invest.fechamentos(hi.registros) : [], { classeDe: d => mapa[norm(d)] || '', variaveis: Invest.config().variaveis });
    if (!linhas.length) { av.hidden = false; av.textContent = 'Ainda não há lançamentos nem fechamentos para resumir.'; area.replaceChildren(); grafico = null; return; }
    const comPat = linhas.filter(x => x.patrimonio != null);
    if (comPat.length) { const d = { tipo: 'barras', rotulos: comPat.map(x => String(x.ano)), series: [{ nome: 'Patrimônio', valores: comPat.map(x => x.patrimonio) }], formato: 'moeda', valores: true, titulo: 'Patrimônio por ano' }; if (!grafico) { grafico = Desenho.grafico(d); area.replaceChildren(grafico.el); } else { grafico.atualizar(d); if (!area.contains(grafico.el)) area.replaceChildren(grafico.el); } }
    else { area.replaceChildren(h('p', 'dg-vazio', 'O patrimônio por ano aparece depois do primeiro fechamento (bloco Evolução, aba Investimentos).')); grafico = null; }
    const thead = h('thead'), tr0 = h('tr'); ['Ano', 'Receita', 'Gasto', 'Aporte líq.', 'Patrimônio', 'Variação', 'Rend. fixa', 'Rend. variável'].forEach((x, i) => { const th = h('th', i ? 'num' : '', x); th.scope = 'col'; tr0.append(th); }); thead.append(tr0); tab.append(thead);
    const corpo = h('tbody'), mo = (v, sinal) => { const e = h('td', 'num'); if (v == null) e.textContent = '–'; else { if (sinal) { e.classList.add(v > 0 ? 'sobe' : v < 0 ? 'desce' : 'x'); if (v) e.append(v > 0 ? '▲ ' : '▼ '); e.append(Moeda.valor(Math.abs(v))); } else e.append(Moeda.valor(v)); } return e; };
    linhas.slice().reverse().forEach(x => {
      const tr = h('tr'); tr.append(h('th', 'ativo', String(x.ano)), mo(x.receita), mo(x.gasto), mo(x.aporte || null), mo(x.patrimonio));
      const v = h('td', 'num ' + (x.variacao == null || x.variacao === 0 ? '' : x.variacao > 0 ? 'sobe' : 'desce')); v.textContent = x.variacao == null ? '–' : (x.variacao > 0 ? '▲ ' : x.variacao < 0 ? '▼ ' : '') + fPct.format(Math.abs(x.variacao)); tr.append(v, mo(x.rendFixa, true), mo(x.rendVariavel, true)); corpo.append(tr);
    });
    tab.append(corpo);
  }
  async function carregar(forcar) {
    try { for (const id of [lancId(), histId(), posId()]) if (id) await Fontes.ler(id, { forcar: !!forcar }); msg = ''; } catch (err) { msg = 'Não consegui ler: ' + ((err && err.message) || err); } render();
  }
  const CAMPOS = [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' }];
  q('.iv-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Resumo anual · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: c, aoMudar: (k, v) => { ctx.ajustar({ [k]: v }); render(); Painel.titulo(c().titulo); } });
  ['moeda-mudou', 'valores-ocultos', 'invest-mudou'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && ev.detail && [lancId(), histId(), posId()].includes(ev.detail.id)) render(); });
  document.addEventListener('fontes-mudou', () => { if (raiz.isConnected) { render(); carregar(); } });
  return { raiz, iniciar() { render(); if (ctx.visivel()) carregar(); }, aparecer() { carregar(); } };
});