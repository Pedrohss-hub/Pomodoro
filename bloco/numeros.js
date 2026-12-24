/* Tipo de container "numeros" (Resumo com números): um ou mais números calculados a partir de uma FONTE, sem fórmula na planilha.
   Exemplos: "horas de estudo na semana atual", "quantos registros neste mês", "média do valor no trimestre anterior".
   Só lê (nada é gravado). A conta é uma VISÃO (js/core/visoes.js) com agrupar = 'total': o ⚙ tem a fonte, o período (por calendário),
   os cálculos (pode haver vários, cada um vira um cartão), filtros e, se quiser, o valor do período anterior ao lado.
   Configuração: { titulo, fonte: 'id da fonte' | '', visao: { agrupar: 'total', periodo, calculos: [...], filtros: [...], anterior, primeiroDia } }
   Sem fonte escolhida mostra "escolha uma fonte" (não dá erro). Tempo aparece como 3h45 ou 30 min; números no formato do idioma do navegador.
   Dinheiro: "Formato dos números" = Dinheiro mostra os valores na moeda escolhida (js/core/moeda.js; some no "ocultar valores"). "Seguir o período da página" usa o período
   da barra ◀ mês ▶ (js/core/periodo.js) no lugar do período da visão e mostra a variação contra o período anterior (▲/▼ com texto).
   Se refaz sozinho quando a fonte é lida de novo ou editada, e uma vez por minuto (virou o dia, a semana...).
   Criado pela tela com "+ Contêiner" (js/core/novo-conteiner.js). Estilo: css/numeros.css. Carregue depois de containers.js, fontes.js e visoes-ui.js. */
Containers.registrar('numeros', ctx => {
  const h = Util.h;
  const PADRAO = { titulo: 'Resumo', fonte: '', visao: null, formato: 'auto', seguePagina: false };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  const fonteId = () => c().fonte || '';
  let msg = '', carregando = false, ass = '';

  const raiz = h('section', 'box num-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="num-titulo"></h2>
      <div class="acoes-topo"><button type="button" class="mini num-engrenagem" title="Configurar o resumo" aria-label="Configurar o resumo">⚙</button></div>
    </div>
    <p class="num-periodo"></p>
    <div class="num-cartoes"></div>
    <p class="num-msg" aria-live="polite"></p>`;
  const q = s => raiz.querySelector(s);

  const tempoTxt = min => { const m = Math.round(min); return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };
  const valorTxt = (x, unidade) => x == null ? '–' : unidade === 'duracao' ? tempoTxt(x) : c().formato === 'moeda' && unidade !== 'n' ? Moeda.formatar(x) : Number(x).toLocaleString(undefined, { maximumFractionDigits: unidade === 'n' ? 0 : 2 });
  const dataChave = f => { const k = (f.campos || []).find(x => x.papel === 'data') || (f.campos || []).find(x => x.tipo === 'data'); return k ? k.chave : ''; };
  const noIntervalo = (regs, chave, p) => regs.filter(r => r[chave] && r[chave].iso && r[chave].iso >= p.de && r[chave].iso <= p.ate);
  const variacao = (atual, ant) => { if (atual == null || ant == null || ant === 0) return null; const p = (atual - ant) / Math.abs(ant), t = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 }).format(Math.abs(p)); return (p >= 0 ? '▲ ' : '▼ ') + t + ' (' + (p >= 0 ? 'subiu' : 'caiu') + ')'; };
  const dataCurta = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit' });
  const nomePeriodo = k => (Visoes.PERIODOS.find(p => p[0] === k) || [])[1] || '';

  // visão de agora: a guardada; sem ela (fonte nova), uma inicial sensata. Sempre com agrupar 'total'
  const visaoAgora = () => {
    const f = Fontes.obter(fonteId()), v = c().visao;
    const base = v || (f && Visoes.padrao(f)) || { calculos: [{ campo: '', como: 'contar' }] };
    return Visoes.limpar(Object.assign({}, base, { agrupar: 'total', separar: false }));
  };

  function render() {
    q('.num-titulo').textContent = c().titulo || 'Resumo';
    const cart = q('.num-cartoes'); cart.replaceChildren(); q('.num-periodo').textContent = '';
    const aviso = t => { q('.num-msg').textContent = t; };
    if (!fonteId()) return aviso('Escolha uma fonte de dados no ⚙ para ver os números.');
    const f = Fontes.obter(fonteId()), reg = Fontes.registrosEmCache(fonteId());
    if (!f) return aviso('A fonte escolhida não existe mais. Escolha outra no ⚙.');
    if (!reg) return aviso(carregando ? 'Carregando…' : msg || 'Ainda sem dados. Abra a página de novo ou use o ⚙.');
    const pagina = !!c().seguePagina && typeof Periodo !== 'undefined' && !!dataChave(f);                   // usa a barra de período da página, não o período da visão
    const v = pagina ? Object.assign({}, visaoAgora(), { periodo: 'tudo', anterior: false }) : visaoAgora();
    const r = Visoes.calcular(pagina ? noIntervalo(reg.registros, dataChave(f), Periodo.atual()) : reg.registros, v, f);
    if (!r.ok) return aviso('Falta acertar no ⚙: ' + r.avisos.join('; '));
    const r2 = pagina ? Visoes.calcular(noIntervalo(reg.registros, dataChave(f), Periodo.deslocado(-1)), v, f) : null;
    q('.num-periodo').textContent = pagina ? Periodo.atual().rotulo : v.periodo === 'tudo' ? 'Todos os registros' : nomePeriodo(v.periodo) + (r.periodo ? ' · ' + dataCurta.format(new Date(...r.periodo.de)) + ' – ' + dataCurta.format(new Date(...r.periodo.ate)) : '');
    r.series.forEach(s => {
      const ant = pagina ? (r2 && r2.ok && r2.series.find(a => a.chave === s.chave)) : r.anterior && r.anterior.find(a => a.chave === s.chave), card = h('div', 'num-cartao');
      const principal = h('strong', 'num-valor' + (c().formato === 'moeda' && s.unidade !== 'duracao' && s.unidade !== 'n' ? ' valor' : ''), valorTxt(s.valores[0], s.unidade));
      card.append(principal, h('span', 'num-nome', s.nome));
      if (ant) { const a = h('span', 'num-ant'); a.append('Período anterior: ', h('span', c().formato === 'moeda' ? 'valor' : null, valorTxt(ant.valores[0], s.unidade))); card.append(a); if (pagina) { const vr = variacao(s.valores[0], ant.valores[0]); if (vr) card.append(h('span', 'num-var', vr)); } }
      cart.append(card);
    });
    aviso(r.avisos.join(' · '));
  }

  async function carregar(forcar) {
    const id = fonteId(); if (!id) return render();
    carregando = true; msg = ''; render();
    try { await Fontes.ler(id, { forcar: !!forcar }); } catch (err) { msg = 'Não consegui ler a fonte: ' + err.message; }
    carregando = false; render();
  }

  /* ---------- ⚙ ---------- */
  const mudar = (chave, valor) => { ctx.ajustar({ [chave]: valor }); render(); Painel.titulo(c().titulo); };
  const CAMPOS = [
    { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    FontesUI.campo({ valor: () => fonteId(), get eu() { return c().titulo; }, nenhuma: 'Nenhuma (escolha uma)',
      aoEscolher: id => { ctx.ajustar({ fonte: id, visao: null }); msg = ''; Painel.atualizar(); carregar(); } }),
    { chave: 'formato', rotulo: 'Formato dos números', tipo: 'selecao', opcoes: [['auto', 'Automático'], ['moeda', 'Dinheiro (moeda escolhida)']] },
    { chave: 'seguePagina', rotulo: 'Seguir o período da página (◀ mês ▶)', tipo: 'caixa', dica: 'Usa o período da barra do topo e mostra a variação contra o anterior.' },
    VisoesUI.campo({ resumo: true, visao: visaoAgora, fonte: () => Fontes.obter(fonteId()), aoMudar: nv => { ctx.ajustar({ visao: nv }); render(); } })   // sem fonte, a própria seção pede para escolher uma
  ];
  q('.num-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Resumo · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: c, aoMudar: mudar });

  ['periodo-mudou', 'moeda-mudou', 'valores-ocultos'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && fonteId() && ev.detail && ev.detail.id === fonteId()) render(); });
  document.addEventListener('fontes-mudou', () => { if (!raiz.isConnected) return; const f = Fontes.obter(fonteId()), a = JSON.stringify(f ? [f.aba, f.intervalo, f.linhaCabecalho, f.campos] : null); if (a !== ass) { ass = a; if (fonteId()) carregar(true); else render(); } });
  setInterval(() => { if (raiz.isConnected) render(); }, 60000);   // virou o dia ou a semana: muda o período

  return {
    raiz,
    iniciar() { const f = Fontes.obter(fonteId()); ass = JSON.stringify(f ? [f.aba, f.intervalo, f.linhaCabecalho, f.campos] : null); render(); if (fonteId() && ctx.visivel()) carregar(); },
    aparecer() { if (fonteId()) carregar(); else render(); }
  };
});