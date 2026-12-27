/* Investimentos: carteira de ativos e alocação por classe (js/containers/carteira.js e alocacao.js). Reaproveita .lc-chip e .lc-campo de lancamentos.css. */
  .iv-vazio { display: grid; gap: .5rem; justify-items: start; padding: .6rem 0; font-size: .9rem; color: var(--soft); }
  .iv-vazio p, .iv-aviso { margin: 0; font-size: .9rem; color: var(--soft); }
  .iv-vazio[hidden], .iv-form[hidden], .iv-barra[hidden], .iv-aviso[hidden], .iv-meta[hidden] { display: none; }
  .iv-form { display: grid; gap: .55rem; padding: .7rem; margin: .6rem 0; border: 1px solid var(--line); border-radius: calc(.6rem * var(--raio)); background: color-mix(in srgb, var(--ink) 3%, transparent); }
  .iv-form input[type="text"], .iv-form input[type="date"], .iv-form select { width: 100%; min-width: 0; box-sizing: border-box; padding: .4rem .5rem; border: 1px solid var(--line); border-radius: calc(.4rem * var(--raio)); background: var(--card); font: inherit; font-size: .9rem; color: var(--ink); }
  .iv-barra { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem .8rem; margin: .7rem 0 .4rem; }
  .iv-pills { display: flex; flex-wrap: wrap; gap: .3rem; flex: 1 1 12rem; }
  .iv-pill { padding: .25rem .7rem; border: 1px solid var(--line); border-radius: 999px; background: transparent; color: var(--soft); font: inherit; font-size: .8rem; font-weight: 600; cursor: pointer; }
  .iv-pill.ativa { background: var(--ink); border-color: var(--ink); color: var(--bg); }
  .iv-zer { display: flex; align-items: center; gap: .3rem; font-size: .8rem; color: var(--soft); }
  .iv-ult { font-size: .75rem; color: var(--soft); }
  .iv-msg { min-height: 0; margin: .3rem 0; font-size: .85rem; color: var(--soft); }
  .iv-msg:empty { display: none; }
  .iv-rolagem { overflow-x: auto; }
  .iv-tabela { width: 100%; border-collapse: collapse; font-size: .88rem; font-variant-numeric: tabular-nums; }
  .iv-tabela th, .iv-tabela td { padding: .5rem .55rem; border-bottom: 1px solid color-mix(in srgb, var(--line) 70%, transparent); text-align: left; white-space: nowrap; }
  .iv-tabela thead th { font-size: .76rem; font-weight: 600; color: var(--soft); border-bottom: 1px solid var(--line); }
  .iv-tabela .num { text-align: right; }
  .iv-tabela td.ativo, .iv-tabela th.ativo { display: table-cell; font-weight: 600; }
  .iv-tabela .ativo strong { display: block; } .iv-tabela .ativo small { display: block; font-size: .7rem; font-weight: 400; color: var(--soft); }
  .iv-tabela tr.zerado td, .iv-tabela tr.zerado th { opacity: .45; }
  .iv-tabela tfoot th, .iv-tabela tfoot td { font-weight: 700; border-top: 2px solid var(--ink); border-bottom: 0; }
  .iv-tabela .sobe { color: color-mix(in srgb, var(--ok, #1d7a55) 85%, var(--ink)); font-weight: 600; }
  .iv-tabela .desce { color: color-mix(in srgb, var(--erro) 80%, var(--ink)); font-weight: 600; }
  .iv-tabela .nada { text-align: center; color: var(--soft); padding: 1rem; }
  .iv-tabela td.acoes { text-align: right; } .iv-tabela td.acoes .mini { margin-left: .2rem; }
  .iv-tabela .perigo { background: color-mix(in srgb, var(--erro) 15%, var(--card)); border-color: var(--erro); color: var(--erro); font-weight: 700; }
  .iv-tabela td { vertical-align: top; }
  .iv-tabela small { display: block; font-size: .72rem; font-weight: 400; color: var(--soft); }
  .iv-tabela td.acoes .mini { padding: .25rem .55rem; min-width: 0; height: auto; font-size: .8rem; margin-left: .2rem; }
  .iv-box .iv-chips .lc-chip:first-child { grid-column: 1 / -1; border: 0; background: none; padding: 0; }
  .iv-box .iv-chips .lc-chip:first-child .valor { font-size: 2.1rem; font-weight: 800; }
  .iv-meta { display: grid; gap: .35rem; margin-bottom: 1.2rem; }
  .iv-meta p, .iv-classe p { margin: 0; }
  .iv-meta-topo strong { font-size: 2.1rem; font-weight: 800; margin-right: .2rem; }
  .iv-progresso, .iv-trilho { position: relative; height: .7rem; border-radius: 999px; background: color-mix(in srgb, var(--ink) 8%, transparent); }
  .iv-progresso i, .iv-trilho i { position: absolute; inset: 0 auto 0 0; border-radius: 999px; background: var(--destaque, var(--ink)); }
  .iv-trilho b { position: absolute; top: -.25rem; bottom: -.25rem; width: 3px; margin-left: -1.5px; background: var(--ink); box-shadow: 0 0 0 2px var(--card); }
  .iv-classe { display: grid; gap: .4rem; padding: .8rem 0; border-top: 1px solid var(--line); font-variant-numeric: tabular-nums; }
  .iv-classe-topo, .iv-classe-pe { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .3rem 1rem; }
  .iv-sub, .iv-classe small { font-size: .82rem; color: var(--soft); }
  .iv-acaofalta { font-weight: 700; color: var(--destaque, var(--ink)); }
  .iv-alvo { display: flex; align-items: center; gap: .4rem; }
  .iv-alvo input.iv-ideal[type="text"] { width: 7rem; padding: .25rem .4rem; border: 1px solid var(--line); border-radius: calc(.4rem * var(--raio)); background: var(--card); font: inherit; text-align: right; color: var(--ink); }
  .iv-tabela td.acoes { display: table-cell; margin: 0; }
  .iv-aviso[hidden] { display: none; }
  .iv-rolagem { overflow-x: auto; }
  @media (max-width: 36rem) {
    .iv-tabela thead, .iv-tabela .preco { display: none; }
    .iv-tabela, .iv-tabela tbody, .iv-tabela tfoot { display: block; }
    .iv-tabela tr { display: grid; grid-template-columns: 1fr 1fr; padding: .6rem 0; border-bottom: 1px solid var(--line); }
    .iv-tabela th, .iv-tabela td, .iv-tabela td.ativo { display: block; border: 0; padding: .15rem 0; white-space: normal; }
    .iv-tabela .ativo, .iv-tabela .acoes, .iv-tabela .nada { grid-column: 1 / -1; }
    .iv-tabela td.atual { text-align: left; }
    .iv-tabela tfoot th { grid-column: 1 / -1; }
    .iv-tabela tfoot .acoes { display: none; }
  }

  /* ---------- aba Investimentos ---------- */
  .iv-carteira { display: grid; gap: calc(1rem * var(--pad)); }
  .iv-carteira > [hidden] { display: none; }
  .ct-area > .iv-carteira { order: -1 !important; }
  .iv-topo p { margin: 0; }
  .iv-rotulo, .iv-ref { font-size: .85rem; color: var(--soft); }
  .iv-total .valor { font-size: clamp(2.1rem, 9vw, 2.8rem); font-weight: 800; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
  .iv-resultado { font-size: .92rem; }
  .iv-carteira .sobe { color: color-mix(in srgb, var(--ok, #1d7a55) 85%, var(--ink)); font-weight: 600; }
  .iv-carteira .desce { color: color-mix(in srgb, var(--erro) 80%, var(--ink)); font-weight: 600; }
  .iv-pe { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; margin-top: .5rem; }
  .iv-pe .iv-ref { flex: 1 1 11rem; }
  .iv-cot { width: 12rem; min-height: 2.6rem; white-space: nowrap; }
  .iv-nav { display: flex; gap: .25rem; margin-top: .8rem; padding: .25rem; border: 1px solid var(--line); border-radius: 999px; }
  .iv-nav:empty { display: none; }
  .iv-aba { flex: 1; min-height: 2.6rem; border: 0; border-radius: 999px; background: transparent; color: var(--soft); font: inherit; font-size: .9rem; font-weight: 700; cursor: pointer; }
  .iv-aba.ativa { background: var(--ink); color: var(--bg); }
  .iv-lista .iv-barra { margin-top: 0; }
  .iv-ativos { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  .iv-ativos th, .iv-ativos td { padding: .55rem .4rem; text-align: left; border-bottom: 1px solid var(--line); vertical-align: middle; }
  .iv-ativos .num { text-align: right; white-space: nowrap; }
  .iv-ativos thead th { font-size: .76rem; color: var(--soft); font-weight: 600; }
  .iv-ativos small, .iv-folha small { display: block; font-size: .76rem; font-weight: 400; color: var(--soft); }
  .iv-grupo th { padding-top: 1rem; font-size: .82rem; color: var(--soft); }
  .iv-grupo th > span:first-child::before { content: ""; display: inline-block; width: .7rem; height: .7rem; margin-right: .4rem; border-radius: 3px; background: var(--iv-cor); }
  .iv-grupo th > span:last-child { float: right; }
  .iv-item { cursor: pointer; }
  .iv-item td:first-child { box-shadow: inset 4px 0 0 var(--iv-cor); padding-left: .7rem; }
  .iv-item:hover, .iv-item.escolhido { background: color-mix(in srgb, var(--ink) 7%, transparent); }
  .iv-item.zerado td { opacity: .45; }
  .iv-abrir { display: block; width: 100%; min-height: 2.8rem; padding: 0; border: 0; background: none; color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
  .iv-ativos .atual { font-weight: 700; }
  .iv-ativos tfoot th, .iv-ativos tfoot td { font-weight: 700; border-top: 2px solid var(--ink); border-bottom: 0; }
  .iv-ativos .nada { text-align: center; color: var(--soft); padding: 1rem; }
  .iv-acoes { position: sticky; bottom: 0; z-index: 3; display: flex; gap: .5rem; padding: .6rem 0 calc(.6rem + env(safe-area-inset-bottom, 0px)); background: var(--bg); }
  .iv-acoes .mini, .iv-acoes .lc-salvar { min-height: 3rem; }
  .iv-acoes .lc-salvar { flex: 1; font-size: 1rem; }
  .iv-sombra { position: fixed; inset: 0; z-index: 30; background: rgba(0, 0, 0, .55); }
  .iv-folha { position: fixed; left: 0; right: 0; bottom: 0; z-index: 31; max-height: 85vh; overflow-y: auto; margin: 0 auto; max-width: 34rem; border-top: 5px solid var(--iv-cor); border-radius: calc(1.4rem * var(--raio)) calc(1.4rem * var(--raio)) 0 0; padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px)); }
  .iv-folha dl { display: grid; grid-template-columns: 1fr auto; gap: .45rem 1rem; margin: .5rem 0 1rem; font-size: .92rem; }
  .iv-folha dt { color: var(--soft); } .iv-folha dd { margin: 0; text-align: right; font-weight: 600; }
  .iv-folha-acoes, .iv-par { display: flex; gap: .5rem; } .iv-folha-acoes { flex-direction: column; }
  .iv-par > * { flex: 1; }
  .iv-folha-acoes button { min-height: 2.8rem; }
  .iv-folha .iv-apagar { color: var(--erro); }
  .iv-folha .iv-apagar.perigo { border-color: var(--erro); background: color-mix(in srgb, var(--erro) 15%, var(--card)); font-weight: 700; }
  .iv-classe .iv-trilho i { background: var(--iv-cor, var(--destaque, var(--ink))); }

  /* telas menores: uma aba por vez, sem as colunas extras */
  @media (max-width: 71.99rem) {
    .painel-estudo:not(.el-editando) .ct-area[data-vista="carteira"] > :is(.iv-aloc, .iv-evol),
    .painel-estudo:not(.el-editando) .ct-area[data-vista="alocacao"] > .iv-evol,
    .painel-estudo:not(.el-editando) .ct-area[data-vista="evolucao"] > .iv-aloc,
    .painel-estudo:not(.el-editando) .ct-area:is([data-vista="alocacao"], [data-vista="evolucao"]) > .iv-carteira > :is(.iv-lista, .iv-acoes) { display: none; }
  }
  @media (max-width: 44rem) { .iv-ativos .extra, .iv-ativos thead { display: none; } }
  @media (min-width: 44.01rem) { .iv-ativos .iv-abrir small { display: none; } }

  /* tela larga: tudo junto, com a alocação (ou o ativo escolhido) à direita */
  @media (min-width: 72rem) {
    .iv-nav { display: none; }
    .painel-estudo:not(.el-editando) .ct-area[data-vista]:not(.livre) { grid-template-columns: minmax(0, 2fr) minmax(20rem, 1fr); grid-template-rows: auto auto auto 1fr; }
    .painel-estudo:not(.el-editando) .ct-area[data-vista]:not(.livre) > .iv-carteira { display: contents; }
    .painel-estudo:not(.el-editando) .ct-area[data-vista]:not(.livre) .iv-topo { grid-column: 1 / -1; grid-row: 1; background: none; border-color: transparent; box-shadow: none; }
    .iv-topo .iv-resumo { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 1rem; }
    .iv-botoes .lc-salvar { padding-inline: 1.6rem; }
    .painel-estudo:not(.el-editando) .ct-area[data-vista]:not(.livre) .iv-lista { grid-column: 1; grid-row: 2; }
    .painel-estudo:not(.el-editando) .ct-area[data-vista]:not(.livre) > .iv-evol { grid-column: 1; grid-row: 3; }
    .painel-estudo:not(.el-editando) .ct-area[data-vista]:not(.livre) > .iv-aloc,
    .painel-estudo:not(.el-editando) .ct-area[data-vista]:not(.livre) .iv-detalhe { grid-column: 2; grid-row: 2 / span 3; min-width: 0; }
    .painel-estudo:not(.el-editando) .ct-area[data-detalhe]:not(.livre) > .iv-aloc { display: none; }
    .iv-sombra { display: none; }
    .iv-folha { position: static; max-height: none; border-radius: calc(1rem * var(--raio)); }
  }
  .iv-botoes { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .5rem; }
  .iv-botoes > button { min-height: 2.8rem; }
  .iv-form h3, .iv-sub { margin: .2rem 0; font-size: .95rem; }
  .iv-evol .iv-sub { margin-top: 1.1rem; }
  .iv-rendeu { display: grid; gap: .15rem; margin: .8rem 0; }
  .iv-rendeu strong { font-size: 2rem; font-variant-numeric: tabular-nums; }
  .iv-evol .sobe { color: color-mix(in srgb, var(--ok, #1d7a55) 85%, var(--ink)); }
  .iv-evol .desce { color: color-mix(in srgb, var(--erro) 80%, var(--ink)); }
  .iv-conta { display: grid; grid-template-columns: 1fr auto; margin: 0; font-variant-numeric: tabular-nums; }
  .iv-conta dt, .iv-conta dd { margin: 0; padding: .45rem 0; border-bottom: 1px solid var(--line); }
  .iv-conta dd { text-align: right; font-weight: 700; }
  .iv-rend { list-style: none; margin: 0; padding: 0; font-variant-numeric: tabular-nums; }
  .iv-rend li { display: flex; justify-content: space-between; gap: 1rem; padding: .5rem 0; border-bottom: 1px solid var(--line); }
  .iv-rend li > span:last-child { text-align: right; font-weight: 700; }
  .iv-rend small { display: block; font-size: .76rem; font-weight: 400; color: var(--soft); }
  .iv-topo[hidden] { display: none; }
  .iv-resultado small { display: block; margin-top: .15rem; font-size: .78rem; font-weight: 400; color: var(--soft); }
  .iv-msg-lista:empty, .iv-topo .iv-msg:empty { display: none; }
  .iv-lista .acoes-topo { display: flex; align-items: center; gap: .4rem; }
  .iv-topo .iv-botoes { justify-content: flex-start; margin-top: .6rem; }
  .iv-novo > button { white-space: nowrap; }