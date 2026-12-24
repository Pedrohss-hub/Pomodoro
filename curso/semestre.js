/* Container "horario" (tabela de horários) e container "notas" (notas e média). Ver js/containers/horario.js e notas.js.
   Usa só as variáveis do site (cores, raio, espaço), então acompanha o tema. */
  .hor-box, .not-box { container-type: inline-size; min-width: 0; }
  .hor-box .box-topo, .not-box .box-topo { flex-wrap: wrap; gap: .4rem .75rem; margin-bottom: .75rem; }
  .hor-aviso { margin: .5rem 0 0; color: var(--erro); font-size: .82rem; font-weight: 600; }

  /* tabela da semana */
  .hor-corpo { overflow-y: auto; }
  .hor-rolagem { overflow-x: auto; }
  .hor-tabela { display: grid; grid-template-columns: 2.6rem repeat(var(--hor-cols, 5), minmax(3.6rem, 1fr)); gap: 0 .25rem; min-width: 0; }
  .hor-dia-cab { padding: .2rem 0 .35rem; text-align: center; font-size: .75rem; font-weight: 700; color: var(--soft); }
  .hor-dia-cab.hoje { color: var(--destaque); }
  .hor-eixo { position: relative; grid-column: 1; grid-row: 2; font-size: .66rem; color: var(--soft); font-variant-numeric: tabular-nums; }
  .hor-eixo span { position: absolute; right: .2rem; transform: translateY(-.45em); }
  .hor-col { position: relative; grid-row: 2; border-left: 1px solid var(--line); background: repeating-linear-gradient(135deg, transparent 0 .35rem, color-mix(in srgb, var(--line) 55%, transparent) .35rem .45rem); }   /* o fundo listrado só aparece nas faixas escondidas */
  .hor-faixa { position: absolute; left: 0; right: 0; background: repeating-linear-gradient(to bottom, var(--card) 0, var(--card) calc(2.6rem - 1px), var(--line) calc(2.6rem - 1px), var(--line) 2.6rem); }   /* 2.6rem = ALT_HORA em horario.js */
  .hor-pausa { right: .5rem !important; color: var(--soft); font-weight: 700; }
  .hor-col.hoje .hor-faixa { background-color: color-mix(in srgb, var(--destaque) 7%, var(--card)); }
  .hor-bloco { position: absolute; display: flex; flex-direction: column; gap: .05rem; box-sizing: border-box; overflow: hidden; padding: .15rem .25rem; border: 1px solid color-mix(in srgb, var(--cor) 55%, var(--card)); border-left: 4px solid var(--cor); border-radius: calc(.4rem * var(--raio)); background: color-mix(in srgb, var(--cor) 20%, var(--card)); color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
  .hor-bloco:hover, .hor-bloco:focus-visible { background: color-mix(in srgb, var(--cor) 32%, var(--card)); outline: none; z-index: 1; }
  .hor-bloco b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .74rem; line-height: 1.2; }
  .hor-bloco small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .64rem; color: var(--soft); line-height: 1.2; }
  .hor-lista { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .75rem; }
  .hor-chip { display: inline-flex; align-items: center; gap: .4rem; max-width: 100%; padding: calc(.25rem * var(--btn)) calc(.65rem * var(--btn)); border: 1.5px solid var(--line); border-radius: calc(999px * var(--raio)); background: transparent; color: var(--ink); cursor: pointer; font: inherit; font-size: calc(.8rem * var(--btn)); font-weight: 600; }
  .hor-chip i { flex: none; width: .7rem; height: .7rem; border-radius: 50%; background: var(--cor); }
  .hor-chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hor-chip:hover { border-color: var(--cor); }
  @container (max-width: 28rem) {
    .hor-tabela { grid-template-columns: 2.1rem repeat(var(--hor-cols, 5), minmax(2.9rem, 1fr)); gap: 0 .15rem; }
    .hor-bloco { padding: .1rem .15rem; border-left-width: 3px; }
    .hor-bloco b { font-size: .66rem; } .hor-bloco .hor-hora { display: none; }   /* no celular some o horário (já está no eixo), mas a sala continua */
    .hor-bloco .hor-sala { white-space: normal; overflow-wrap: anywhere; font-size: .6rem; color: var(--ink); opacity: .8; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; }
  }

  /* pop-up de edição */
  .dlg-hor { max-height: 92vh; overflow: auto; }
  .hor-form .hd-rot { display: block; font-weight: 600; font-size: .85rem; margin-bottom: .25rem; }
  .hor-form input[type="text"], .hor-form input[type="time"], .hor-form select { width: 100%; box-sizing: border-box; padding: .5rem .6rem; border: 1.5px solid var(--line); border-radius: calc(.5rem * var(--raio)); background: var(--card); font: inherit; color: inherit; }
  .hor-form input[type="color"] { width: 100%; height: 2.4rem; padding: .15rem; border: 1.5px solid var(--line); border-radius: calc(.5rem * var(--raio)); background: var(--card); }
  .hd-horarios { display: grid; gap: .5rem; margin-bottom: .6rem; }
  .hd-linha { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) auto; gap: .35rem; align-items: center; }
  .hd-linha input[type="text"] { grid-column: 1 / 4; }

  /* notas: visual leve, sem bordas pesadas; destaque só por peso de fonte e cinza */
  .not-lista { display: grid; gap: .5rem; overflow-y: auto; align-content: start; grid-auto-rows: max-content; padding-right: .15rem; }
  .not-card { --cor: var(--soft); min-width: 0; border: 1px solid var(--line); border-radius: calc(.8rem * var(--raio)); background: var(--card); overflow: hidden; }
  .not-card:not(.fechado) { border-color: color-mix(in srgb, var(--soft) 45%, var(--line)); }
  .not-cab { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; column-gap: .6rem; row-gap: .1rem; width: 100%; box-sizing: border-box; padding: .7rem .85rem; border: 0; background: transparent; color: var(--ink); font: inherit; text-align: left; cursor: pointer; }
  .not-cab:hover { background: color-mix(in srgb, var(--ink) 3%, transparent); }
  .not-cab i { width: .6rem; height: .6rem; border-radius: 50%; background: var(--cor); }
  .not-nome { min-width: 0; overflow-wrap: anywhere; font-size: .95rem; font-weight: 700; }
  .not-pend { font-size: .72rem; color: color-mix(in srgb, var(--erro) 70%, var(--soft)); white-space: nowrap; }
  .not-nota { display: grid; justify-items: end; line-height: 1.1; }
  .not-media { font-size: 1.2rem; font-weight: 700; font-variant-numeric: tabular-nums; }
  .not-nota small { font-size: .65rem; color: var(--soft); }
  .not-l2 { grid-column: 2 / -1; display: flex; flex-wrap: wrap; align-items: baseline; gap: .1rem .5rem; min-width: 0; }
  .not-meta { min-width: 0; font-size: .8rem; color: var(--soft); }
  .not-meta b { color: var(--ink); font-weight: 700; }
  .not-meta.ok { color: color-mix(in srgb, var(--ok, #1d7a55) 75%, var(--soft)); }
  .not-meta.alerta { color: color-mix(in srgb, var(--erro) 70%, var(--soft)); }
  .not-meta.aviso { color: color-mix(in srgb, var(--aviso, #B35A00) 80%, var(--soft)); }
  /* selo da situação (texto + símbolo, não só cor) */
  .not-selo { padding: .05rem .45rem; border: 1px solid currentColor; border-radius: 999px; font-size: .68rem; font-weight: 700; white-space: nowrap; color: var(--soft); }
  .not-selo[hidden], .not-faixa[hidden], .not-rec[hidden], .not-rec-sim[hidden], .f-ponto[hidden], .not-faixa span[hidden] { display: none; }
  .not-selo.aprovada { color: color-mix(in srgb, var(--ok, #1d7a55) 80%, var(--ink)); }
  .not-selo.rec { color: color-mix(in srgb, var(--aviso, #B35A00) 85%, var(--ink)); }
  .not-selo.reprovada { color: color-mix(in srgb, var(--erro) 80%, var(--ink)); }
  /* faixa 0–máx: reprovado | REC | aprovado, com a média marcada */
  .not-faixa { display: grid; gap: .25rem; }
  .f-barra { position: relative; display: flex; height: .5rem; border-radius: 999px; overflow: visible; background: color-mix(in srgb, var(--ink) 6%, transparent); }
  .f-barra > span { height: 100%; }
  .f-rep { background: color-mix(in srgb, var(--erro) 45%, var(--card)); border-radius: 999px 0 0 999px; }
  .f-rec { background: color-mix(in srgb, var(--aviso, #B35A00) 45%, var(--card)); }
  .f-apr { background: color-mix(in srgb, var(--ok, #1d7a55) 45%, var(--card)); border-radius: 0 999px 999px 0; }
  .f-ponto { position: absolute; top: 50%; width: .85rem; height: .85rem; margin: -.425rem 0 0 -.425rem; border: 2px solid var(--card); border-radius: 50%; background: var(--ink); box-shadow: 0 0 0 1px var(--ink); }
  .f-ponto.dep { background: var(--card); border-color: var(--ink); box-shadow: none; }
  .f-rotulos { display: flex; font-size: .64rem; color: var(--soft); }
  .f-rotulos span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; box-sizing: border-box; padding-right: .2rem; }
  /* bloco da recuperação */
  .not-rec { display: grid; gap: .4rem; padding: .65rem .7rem; border: 1px solid color-mix(in srgb, var(--aviso, #B35A00) 40%, var(--line)); border-radius: calc(.6rem * var(--raio)); background: color-mix(in srgb, var(--aviso, #B35A00) 6%, transparent); }
  .not-rec p { margin: 0; font-size: .85rem; }
  .not-rec .not-sub { margin-bottom: 0; }
  .not-rec-nota { display: flex; align-items: center; gap: .5rem; font-size: .85rem; font-weight: 600; }
  .not-card .not-rec-nota input[type="text"] { width: 4.2rem; }
  .not-rec-nota { white-space: nowrap; }
  .not-rec-res.ok b { color: color-mix(in srgb, var(--ok, #1d7a55) 85%, var(--ink)); }
  .not-rec-res.alerta { color: color-mix(in srgb, var(--erro) 70%, var(--soft)); }
  .not-rec-sim { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .2rem .6rem; align-items: center; font-size: .8rem; color: var(--soft); }
  .not-rec-sim input[type="range"] { width: 100%; min-width: 0; accent-color: var(--destaque, var(--ink)); }
  .not-rec-sim output { grid-column: 1 / -1; color: var(--ink); }
  /* como a disciplina trata a recuperação */
  .not-recfg { display: grid; gap: .5rem; }
  .not-recfg-l { display: grid; gap: .2rem; font-size: .82rem; }
  .not-recfg-l select { padding: .3rem .4rem; border: 1px solid var(--line); border-radius: calc(.4rem * var(--raio)); background: var(--card); font: inherit; font-size: .85rem; color: inherit; max-width: 100%; }
  .not-recfg-pesos { display: grid; grid-template-columns: minmax(0, 1fr) 4.2rem; gap: .35rem .5rem; align-items: center; font-size: .82rem; }
  .not-recfg-teto { display: flex; align-items: center; gap: .4rem; }
  .not-card .not-recfg-teto input[type="text"] { width: 5.5rem; }
  .not-card.fechado .not-corpo { display: none; }
  .not-corpo { display: grid; gap: 1rem; padding: .25rem .85rem .9rem; border-top: 1px solid var(--line); padding-top: .85rem; }
  .not-sub { display: block; margin-bottom: .35rem; font-size: .68rem; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--soft); }
  .not-tab { display: grid; gap: .15rem; }
  .not-linha { display: grid; grid-template-columns: minmax(0, 1fr) 3.4rem 4.2rem 1.8rem; gap: .4rem; align-items: center; }
  .not-linha.cabeca { font-size: .68rem; color: var(--soft); margin-bottom: .1rem; }
  .not-linha.cabeca span:nth-child(2), .not-linha.cabeca span:nth-child(3) { text-align: center; }
  .not-card input[type="text"] { width: 100%; box-sizing: border-box; min-width: 0; padding: .4rem .45rem; border: 0; border-radius: calc(.4rem * var(--raio)); background: color-mix(in srgb, var(--ink) 5%, transparent); font: inherit; font-size: .85rem; color: inherit; }
  .not-card input[type="text"]:focus { outline: 2px solid color-mix(in srgb, var(--destaque) 55%, transparent); outline-offset: 0; background: var(--card); }
  .not-card input.n-nome { background: transparent; border-bottom: 1px solid var(--line); border-radius: 0; padding-left: .1rem; }
  .not-card input.n-nome:focus { border-bottom-color: var(--destaque); outline: 0; }
  .not-card input.n-num { text-align: center; font-variant-numeric: tabular-nums; }
  .not-card input.erro { color: var(--erro); }
  .not-card .mini { padding: .2rem .5rem; border-color: transparent; background: transparent; color: var(--soft); font-size: .8rem; }
  .not-card .mini:hover { color: var(--ink); background: color-mix(in srgb, var(--ink) 6%, transparent); }
  .not-linha .mini, .not-req .mini, .not-med-topo .mini:last-child { opacity: .55; } .not-linha .mini:hover, .not-req .mini:hover { opacity: 1; color: var(--erro); }
  .not-acoes { display: flex; flex-wrap: wrap; gap: .25rem .5rem; }
  .not-acoes .mini { border: 1px dashed var(--line); color: var(--ink); }
  .not-reqs { display: grid; gap: .3rem; }
  .not-req { display: grid; grid-template-columns: auto minmax(0, 1fr) 1.8rem; gap: .5rem; align-items: center; }
  .not-req.feito input[type="text"] { text-decoration: line-through; color: var(--soft); }
  .not-pres-linha { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .4rem 1rem; font-size: .85rem; }
  .not-pres-linha label { display: flex; align-items: center; gap: .5rem; white-space: nowrap; }
  .not-pres-linha input { width: 3.6rem; }
  .not-faltas-box { display: inline-flex; align-items: center; gap: .3rem; }
  .not-faltas { min-width: 1.5rem; text-align: center; font-variant-numeric: tabular-nums; }
  .not-pres-info { margin: .3rem 0 0; font-size: .78rem; color: var(--soft); }
  .not-pres-info.alerta { color: color-mix(in srgb, var(--erro) 70%, var(--soft)); }
  /* médias calculadas */
  .not-card.com-medias .c-peso { display: none; }
  .not-card.com-medias .not-linha { grid-template-columns: minmax(0, 1fr) 4.2rem 1.8rem; }
  .not-meds { display: grid; gap: .5rem; }
  .not-med { padding: .55rem; border-radius: calc(.6rem * var(--raio)); background: color-mix(in srgb, var(--ink) 3.5%, transparent); }
  .not-med-topo { display: grid; grid-template-columns: minmax(0, 1fr) auto auto 1.8rem; gap: .3rem; align-items: center; }
  .not-med-val { min-width: 2.2rem; text-align: right; font-variant-numeric: tabular-nums; }
  .not-med-corpo { display: grid; gap: .7rem; margin-top: .6rem; padding-top: .6rem; border-top: 1px solid var(--line); }
  .not-ent, .not-se { display: grid; gap: .25rem; }
  .not-se { padding-left: .6rem; border-left: 2px solid var(--line); }
  .not-ent select, .not-final select { padding: .3rem .4rem; border: 1px solid var(--line); border-radius: calc(.4rem * var(--raio)); background: var(--card); font: inherit; font-size: .85rem; color: inherit; max-width: 100%; }
  .not-ent-item { display: grid; grid-template-columns: auto minmax(0, 1fr) 3.4rem; gap: .5rem; align-items: center; font-size: .82rem; }
  .not-ent-item span { overflow-wrap: anywhere; }
  .not-cond, .not-se-min { display: flex; align-items: center; gap: .5rem; font-size: .82rem; }
  .not-se-min input { width: 3.4rem; }
  .not-final { font-size: .85rem; font-weight: 600; }

  /* abas de semestres */
  .hor-abas { display: flex; flex-wrap: wrap; gap: .35rem; margin-bottom: .6rem; }
  .hor-aba { padding: .3rem .7rem; border: 1px solid var(--line); border-radius: 999px; background: transparent; color: var(--soft); font: inherit; font-size: .8rem; font-weight: 600; cursor: pointer; }
  .hor-aba:hover { color: var(--ink); border-color: var(--soft); }
  .hor-aba.ativa { background: var(--ink); border-color: var(--ink); color: var(--bg); }
  .hor-aba.nova { border-style: dashed; }
  .hor-abas-acoes { display: flex; flex-wrap: wrap; gap: .25rem 1rem; margin: -.2rem 0 .6rem; }
  .hor-link { padding: 0; border: 0; background: none; color: var(--soft); font: inherit; font-size: .78rem; text-decoration: underline; cursor: pointer; }
  .hor-link:hover { color: var(--ink); } .hor-link.perigo:hover { color: var(--erro); }
  .hor-abas-acoes[hidden] { display: none; }
  .not-card .not-pres-linha input[type="text"] { width: 3.6rem; }
/* escolher disciplina do planejador (js/core/vinculo.js) */
.dlg-vin .vin-lista { display: flex; flex-direction: column; max-height: 50vh; overflow: auto; margin-top: .5rem; }
.dlg-vin .vin-item { display: grid; grid-template-columns: 6rem 1fr auto; gap: .5rem; flex: none; text-align: left; padding: .5rem .25rem; border: 0; border-bottom: 1px solid var(--line); background: none; color: inherit; font: inherit; font-size: .85rem; cursor: pointer; }
.dlg-vin .vin-item.nova { display: block; color: var(--destaque); font-weight: 600; }
.dlg-vin .vin-item:hover, .dlg-vin .vin-item:focus-visible { background: color-mix(in srgb, var(--destaque) 10%, transparent); }
/* escolha do período que o semestre planejado mostra */
.hor-abas-acoes .hor-per { font-size: .8rem; color: var(--soft); }
.hor-abas-acoes .hor-per select { width: auto; font: inherit; padding: .1rem 1.8rem .1rem .4rem; }