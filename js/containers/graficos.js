/* Tipo de container "graficos": gráficos de barras, linhas e histograma lidos de intervalos da planilha, desenhados em SVG,
   com período anterior apagado, dia da semana, marcas de compromissos da agenda e cache.
   "imp" (caixa) marca os dias do gráfico (não o de meses) que têm compromissos pendentes da agenda; "impCat" escolhe a categoria da agenda ('' = todas;
   sem o campo, gráficos antigos = as que começam com "Imp"). O fundo do dia, o losango e a dica usam a cor da categoria (Categorias da agenda); dia com
   categorias de cores diferentes vira listras; categoria sem cor = o dourado de antes.
   Nos gráficos de BARRAS com um mês por barra, bolinhas numa faixa no topo (centralizadas na coluna do mês, de cima para baixo) mostram os compromissos PENDENTES da agenda daquele mês, na cor do prazo
   (as mesmas faixas da Agenda: atrasado = preto, vermelho, amarelo, verde). Opções no ⚙ do gráfico: "compromissos" ('auto' liga sozinho se os
   rótulos forem meses | 'sim' | 'nao'), "compromissosMax" (bolinhas por mês, padrão 5; o resto vira +N) e "anoMeses" (ano, quando o rótulo só traz o mês;
   vazio = ano de hoje). O mês vem da data da célula ou do rótulo (jan, janeiro/26, 03/2026, 2026-03). Não lê o Sheets: usa os itens que a Agenda já tem.
   "compromissosCor" ('categoria' padrão | 'prazo'): com 'categoria' a bolinha leva a cor da categoria (Categorias e cores), sem borda (categoria sem cor = cor do prazo, com contorno fino). O prazo fica na dica ao tocar.
   Cada mês com compromissos ganha um fio de 1 px, bem apagado, da última bolinha até o eixo (atrás das barras), para mostrar a que mês elas pertencem.
   "mesAbrev" (caixa no ⚙ das barras): mostra o mês abreviado (Jan, Fev…, pelo idioma do navegador) no eixo, se cada barra for um mês; desligado = rótulos de sempre.
   Em cada gráfico de linhas, "frente" ('liq' padrão | 'per') escolhe a linha desenhada por cima.
   Com uma FONTE o gráfico pode usar uma VISÃO (g.usaVisao + g.visao; ver js/core/visoes.js e visoes-ui.js): os registros são agrupados e calculados aqui, na hora
   (por dia, semana, mês…; vários cálculos; filtros; semana atual/anterior), sem fórmula na planilha. Sem isso, nada muda: cada registro da fonte (ou cada linha do intervalo) é uma barra.
   Configuração (em js/paginas.js): { titulo, graficos: [lista] } (null = lista padrão; o ⚙ do quadro edita a lista). */
Containers.registrar('graficos', ctx => {
  // sem gráficos de fábrica: a lista é a que o aparelho guardou (ajustes do container). Quem é novo começa sem nenhum e cria pelo "+ Gráfico".
  // lista de gráficos: a do código (padrão) ou a que você montou (fica neste navegador, em ct-defs-v1)
  const graficos = JSON.parse(JSON.stringify(ctx.def().graficos || []));
  const persistir = () => ctx.ajustar({ graficos });
  let editandoId = null;                                  // gráfico aberto no painel de configuração

  const corCss = (v, padrao) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || padrao;
  const IMP = '#C9A227';   // dourado discreto para os dias importantes
  const CORES = { get liq() { return corCss('--g-liq', '#4B3BFF'); }, get per() { return corCss('--g-per', '#E08A00'); } };
  const CACHE = 'ct-cache-' + ctx.id, TTL = 10 * 60 * 1000;
  const salvoCache = LS.get(CACHE, null) || {};
  const estado = { dados: salvoCache.dados || {}, em: salvoCache.em || 0, carregando: false, erro: '' };
  // de onde vem cada gráfico: uma FONTE (g.fonte; ver Fontes em js/core/fontes.js) ou, sem fonte, aba + células (como sempre)
  const assFonte = id => { const f = Fontes.obter(id); return f ? JSON.stringify([f.aba, f.intervalo, f.linhaCabecalho, f.campos]) : ''; };
  const sig = g => (g.fonte ? 'fonte:' + g.fonte + ':' + assFonte(g.fonte) : g.aba + '!' + g.intervalo) + (usaVisao(g) ? '#vis' : '') + (g.tipo === 'histograma' ? '#h' : (g.anterior && !g.fonte ? '+' + g.anterior : '') + (g.diaSemana ? '#d' : ''));
  const semOrigem = g => !g.fonte && !(g.aba && g.intervalo);
  const usaVisao = g => !!(g.fonte && g.usaVisao && g.visao && g.tipo !== 'histograma');   // a visão só vale com fonte e fora do histograma
  const onde = g => g.fonte ? 'a fonte “' + ((Fontes.obter(g.fonte) || {}).nome || g.fonte) + '”' : g.aba + '!' + g.intervalo;
  const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  // dia da semana de uma linha [rótulo, líquido, perdido, data ISO]: usa a data da célula; se faltar, tenta ler dd/mm[/aaaa] do rótulo
  function dataLinha(l) {
    let d = /^\d{4}-\d{2}-\d{2}T/.test(l[3] || '') ? new Date(l[3]) : null;
    if (!d) { const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(l[0] || ''); if (m) d = new Date(m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : new Date().getFullYear(), +m[2] - 1, +m[1]); }
    return d && !isNaN(d) ? d : null;
  }
  const diaSem = l => { const d = dataLinha(l); return d ? DIAS[d.getDay()] : null; };
  // itens PENDENTES da agenda que caem num dia: [{ nome (+ hora), cat, cor }]; concluídos não marcam.
  // Quais categorias contam: g.impCat = nome de uma categoria da agenda; '' = todas; sem o campo (gráficos antigos) = as que começam com "Imp", como era.
  // cor = a cor que você deu à categoria (Categorias da agenda); sem cor, o dourado de sempre.
  const semAcento = t => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const casaCategoria = (g, cat) => g.impCat === undefined ? /^imp/i.test(cat) : (g.impCat === '' || semAcento(Categorias.agenda.canonico(cat)) === semAcento(Categorias.agenda.canonico(g.impCat)));
  const impDoDia = (d, g) => ctx.consultar('agenda-itens')
    .filter(x => !x.feita && casaCategoria(g, x.cat) && x.t[0] === d.getFullYear() && x.t[1] === d.getMonth() && x.t[2] === d.getDate())
    .map(x => ({ nome: x.desc + (x.hora ? ' · ' + x.hora : ''), cat: Categorias.agenda.canonico(x.cat), cor: Categorias.agenda.cor(x.cat) || IMP }));
  const rotuloImp = g => g.impCat === undefined ? 'Importante' : (g.impCat || 'Compromissos');
  /* ---------- compromissos da agenda sobre as barras dos meses ---------- */
  const NOMES_MES = { janeiro: 0, jan: 0, fevereiro: 1, fev: 1, marco: 2, mar: 2, abril: 3, abr: 3, maio: 4, mai: 4, junho: 5, jun: 5, julho: 6, jul: 6, agosto: 7, ago: 7, setembro: 8, set: 8, outubro: 9, out: 9, novembro: 10, nov: 10, dezembro: 11, dez: 11 };
  const COR_PRAZO = ['#111111', '#F2A7A7', '#FFD966', '#B7E1CD'];      // as mesmas cores da data na lista da Agenda (css/agenda.css): v0 a v3
  const p2 = n => String(n).padStart(2, '0');
  // mês (0-11) e ano (ou null, se o rótulo só traz o mês) de uma linha [rótulo, líquido, perdido, valor bruto]; null se não for um mês
  function mesDeLinha(l) {
    const bruto = String(l[3] || '');
    if (/^\d{4}-\d{2}-\d{2}T/.test(bruto)) {                           // célula de data: +12 h tira o risco do fuso empurrar para o mês vizinho
      const d = new Date(Date.parse(bruto) + 12 * 36e5);
      if (!isNaN(d)) return { m: d.getMonth(), a: d.getFullYear() };
    }
    const t = String(l[0] || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    let r;
    if ((r = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/.exec(t))) return +r[2] >= 1 && +r[2] <= 12 ? { m: +r[2] - 1, a: +r[1] } : null;        // 2026-03
    if ((r = /^(?:\d{1,2}\/)?(\d{1,2})\/(\d{4})$/.exec(t))) return +r[1] >= 1 && +r[1] <= 12 ? { m: +r[1] - 1, a: +r[2] } : null;     // 03/2026 ou 15/03/2026
    if ((r = /^([a-z]+)\.?(?:\s*(?:de|\/|-)?\s*(\d{2}|\d{4}))?$/.exec(t)) && r[1] in NOMES_MES) return { m: NOMES_MES[r[1]], a: r[2] ? (+r[2] < 100 ? 2000 + +r[2] : +r[2]) : null };   // mar, março, mar/26
    return null;
  }
  // Mês abreviado no eixo (opção "mesAbrev" do gráfico): só vale se CADA barra for um mês diferente (data do Sheets, "mar/26", "03/2026" ou "dd/mm" sem ano,
  // em que o mês é a 2ª parte). O nome vem do idioma do navegador (Intl), com inicial maiúscula e sem ponto. Devolve { rot, dicas } ou null (aí o eixo fica como está).
  let fmtMes = null;
  function nomeMesAbrev(m) {
    if (!fmtMes) {
      const lang = navigator.language || document.documentElement.lang || undefined;
      try { fmtMes = new Intl.DateTimeFormat(lang, { month: 'short', timeZone: 'UTC' }); } catch { fmtMes = new Intl.DateTimeFormat(undefined, { month: 'short', timeZone: 'UTC' }); }
    }
    const t = fmtMes.format(new Date(Date.UTC(2021, m, 15))).replace(/\./g, '').trim();
    return t.charAt(0).toLocaleUpperCase() + t.slice(1);
  }
  function rotulosMeses(linhas) {
    const ddmm = l => {                                                    // "dd/mm" sem ano: o mês é a 2ª parte
      const r = /^(\d{1,2})\/(\d{1,2})$/.exec(String(l[0] || '').trim());
      return r && +r[1] >= 1 && +r[1] <= 31 && +r[2] >= 1 && +r[2] <= 12 ? { m: +r[2] - 1, a: null } : null;
    };
    const ks = linhas.map(l => { const r = mesDeLinha(l) || ddmm(l); return r ? (r.a != null ? r.a : 0) * 12 + r.m : null; });
    if (ks.length < 2 || ks.some(k => k == null) || new Set(ks).size !== ks.length) return null;
    const rot = ks.map(k => nomeMesAbrev(k % 12));
    return { rot, dicas: rot.map((r, i) => r + (linhas[i][0] && linhas[i][0] !== r ? ' · ' + linhas[i][0] : '')) };
  }
  // compromissos pendentes por linha (lista de { dia, nome, nivel } ou null); null = este gráfico não mostra compromissos
  function compromissosPorLinha(g, linhas) {
    if (g.tipo !== 'barras' || g.compromissos === 'nao') return null;
    const aCfg = Number(g.anoMeses), ano = aCfg >= 1900 && aCfg <= 2200 ? aCfg : new Date().getFullYear();
    const ks = linhas.map(l => { const r = mesDeLinha(l); return r ? (r.a != null ? r.a : ano) * 12 + r.m : null; });
    const ok = ks.filter(k => k != null);
    // automático: só liga se (quase) todas as barras são meses, sem repetir; ligado à força: serve a qualquer gráfico com meses nos rótulos
    if (!ok.length || (g.compromissos !== 'sim' && (ok.length < 2 || ok.length < linhas.length * 0.6 || new Set(ok).size !== ok.length))) return null;
    const itens = ctx.consultar('agenda-itens').filter(x => !x.feita);
    if (!itens.length) return null;
    const cfgAg = ctx.consultar('agenda-config')[0] || {}, verm = cfgAg.vermelho != null ? +cfgAg.vermelho : 7, amar = cfgAg.amarelo != null ? +cfgAg.amarelo : 30;
    const hj = new Date(), h0 = Date.UTC(hj.getFullYear(), hj.getMonth(), hj.getDate()), por = new Map();
    itens.slice().sort((x, y) => Date.UTC(...x.t) - Date.UTC(...y.t) || String(x.hora).localeCompare(String(y.hora))).forEach(x => {
      const dias = Math.round((Date.UTC(...x.t) - h0) / 864e5), k = x.t[0] * 12 + x.t[1];
      if (!por.has(k)) por.set(k, []);
      por.get(k).push({ dia: p2(x.t[2]) + '/' + p2(x.t[1] + 1), nome: x.desc, nivel: dias < 0 ? 0 : dias <= verm ? 1 : dias <= amar ? 2 : 3, cat: x.cat || '' });
    });
    const visto = new Set();
    const lista = ks.map(k => { if (k == null || visto.has(k)) return null; visto.add(k); return por.get(k) || null; });
    lista.porCategoria = g.compromissosCor !== 'prazo';       // padrão: cor da categoria (anel = prazo); 'prazo' só se a pessoa escolher
    return lista.some(Boolean) ? lista : null;
  }
  const h = Util.h;
  // Hora ou duração vira horas (número); número puro segue a opção "formato dos tempos" das Configurações da planilha (cfg.planilha)
  function emHoras(valor, formato, exibido) {
    if (exibido === '' || exibido == null) return null;
    const t = String(exibido).trim(), f = formato || '';
    const m = t.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?/);                 // 12:30 ou 12:30:00 (hora, duração ou texto)
    if (m && (/[hH\[]/.test(f) || typeof valor !== 'number')) return Number(m[1]) + Number(m[2]) / 60 + (Number(m[3]) || 0) / 3600;
    const u = /^\[(h+|m+|s+)\]/i.exec(f);                                  // duração só em horas, minutos ou segundos: [h], [m], [s]
    if (u && /^-?\d+([.,]\d+)?$/.test(t)) { const n = Number(t.replace(',', '.')), k = u[1][0].toLowerCase(); return k === 'h' ? n : k === 'm' ? n / 60 : n / 3600; }
    if (typeof valor === 'number') return cfg.planilha.formatoTempo === 'min' ? valor / 60 : valor * 24;
    return null;
  }
  const sv = (tag, attrs, txt) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (txt != null) e.textContent = txt; return e; };

  const horaTxt = x => { const m = Math.round(x * 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };
  const passo = max => { for (const p of [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]) if (max / p <= 5) return p; return 10000; };

  const passoN = max => [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000].find(p => max / p <= 5) || 2000;

  /* ---------- desenho do gráfico (SVG feito à mão, sem bibliotecas) ---------- */
  function desenharSvg(plot, tipo, rot, series, tip, unid = 'h', dicas, marcas, hoje, frente, cmps, cmpsMax = 5) {
    const velho = plot.querySelector('svg'); if (velho) velho.remove();
    tip.hidden = true;
    const W = Math.max(260, plot.clientWidth), ML = 46, MR = 10, MB = 30;
    let H = 240, MT = 12;                                       // H e MT crescem só se as bolinhas dos compromissos precisarem de espaço em cima
    const pw = W - ML - MR, ph = H - MT - MB, n = rot.length;   // ph não muda (a faixa extra fica acima do gráfico)
    const vis = series.filter(s => !s.oculta);
    const max = Math.max(unid === 'n' ? 1 : 0.5, ...vis.flatMap(s => s.valores));
    const st = unid === 'n' ? passoN(max) : passo(max), topo = Math.ceil(max / st - 1e-9) * st;
    const gw = pw / n;
    // bolinhas dos compromissos (só barras): numa FAIXA no topo, acima da área das barras; em cada mês ficam centralizadas na coluna (no mesmo x do rótulo)
    // e empilhadas de CIMA PARA BAIXO (a 1ª no topo); o "+N" vem depois da última. A faixa cresce o quanto precisar (nunca cobre as barras)
    const rb = Math.max(2.5, Math.min(4.5, gw / 2 - 1.5)), passoB = 2 * rb + 2;
    const mostradas = l => Math.min(l.length, cmpsMax);
    const alturaB = l => 4 + mostradas(l) * passoB + (l.length > cmpsMax ? 11 : 0);
    const bol = tipo === 'barras' && cmps && cmps.some(Boolean) ? cmps : null;
    if (bol) {
      const faixa = Math.max(0, ...bol.map(l => l ? alturaB(l) : 0)), extra = Math.max(0, Math.ceil(faixa + 6) - MT);
      MT += extra; H += extra;
    }
    const y = v => MT + ph - (v / topo) * ph;
    const svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Gráfico de estudo' });
    svg.style.cssText = 'width:100%;height:auto;display:block;touch-action:pan-y';

    for (let k = 0; k * st <= topo + 1e-9; k++) {
      const v = k * st;
      svg.append(sv('line', { x1: ML, x2: W - MR, y1: y(v), y2: y(v), stroke: 'var(--line)', 'stroke-width': 1 }),
        sv('text', { x: ML - 6, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--soft)' }, unid === 'n' ? String(v) : v + 'h'));
    }
    const cada = Math.ceil(n / Math.max(1, Math.floor(pw / 48)));
    rot.forEach((r, i) => {
      if (i % cada && i !== hoje) return;
      svg.append(sv('text', { x: ML + gw * (i + .5), y: H - 10, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': i === hoje ? 700 : 400, fill: i === hoje ? 'var(--ink)' : 'var(--soft)' }, r.length > 9 ? r.slice(0, 8) + '…' : r));
    });

    // dias com compromisso: faixa leve na cor da categoria e um pequeno losango no topo (sem alarme)
    if (marcas) marcas.forEach((n, i) => {
      if (!n) return;
      const cx = ML + gw * (i + .5), cores = [...new Set(n.map(x => x.cor))], fx = gw / cores.length;       // um dia com categorias de cores diferentes vira listras
      cores.forEach((c, k) => svg.append(sv('rect', { x: ML + gw * i + fx * k, y: MT, width: fx, height: ph, fill: c, opacity: c === IMP ? 0.12 : 0.18 })));
      svg.append(sv('polygon', { points: [[cx, MT + 2], [cx + 5, MT + 7], [cx, MT + 12], [cx - 5, MT + 7]].map(p => p.join(',')).join(' '), fill: cores[0], opacity: cores[0] === IMP ? 0.85 : 0.9 }));
    });
    // mês com compromissos: um fio de 1 px (opacidade baixa) liga a última bolinha ao eixo do mês, ATRÁS das barras (só aparece onde não há barra)
    if (bol) bol.forEach((l, i) => { if (!l) return; const cx = ML + gw * (i + .5), de = 4 + mostradas(l) * passoB + (l.length > cmpsMax ? 11 : 0) - 1; svg.append(sv('line', { x1: cx, x2: cx, y1: de, y2: y(0), stroke: 'var(--ink)', 'stroke-width': 1, 'stroke-linecap': 'round', opacity: 0.14, 'pointer-events': 'none' })); });
    const marca = sv('rect', { y: MT, height: ph, width: gw, fill: 'var(--ink)', opacity: 0.06, visibility: 'hidden' });
    svg.append(marca);

    // o período anterior (fundo) é desenhado primeiro, apagado
    if (tipo === 'linhas') {
      // ordem de desenho: período anterior (fundo), depois as demais, e por último a série escolhida em "frente"
      const camada = s => s.fundo ? 0 : s.chave === frente ? 2 : 1;
      vis.slice().sort((x, y2) => camada(x) - camada(y2)).forEach(s => {
        const pts = s.valores.map((v, i) => [ML + gw * (i + .5), y(v)]);
        const fx = s.fundo ? { 'stroke-dasharray': '5 4', opacity: 0.45 } : {};
        if (pts.length > 1) svg.append(sv('path', Object.assign({ d: pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' '), fill: 'none', stroke: s.cor, 'stroke-width': s.fundo ? 2 : 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, fx)));
        pts.forEach((p, i) => svg.append(sv('circle', Object.assign({ cx: p[0], cy: p[1], r: i === hoje && s.chave === 'liq' && !s.fundo ? 5.5 : 3.5, fill: s.cor }, s.fundo ? { opacity: 0.45 } : {}))));
      });
    } else {
      const prim = vis.filter(s => !s.fundo), k = Math.max(1, prim.length);
      const bw = tipo === 'histograma' ? gw * 0.9 : Math.min(26, (gw * 0.74) / k);
      const xb = (si, i) => ML + gw * i + gw / 2 - (k * bw) / 2 + si * bw;
      const barra = (x, v, w, cor, op) => { if (v > 0) svg.append(sv('rect', { x, y: y(v), width: Math.max(1, w), height: Math.max(1, (v / topo) * ph), rx: tipo === 'histograma' ? 1 : 2, fill: cor, opacity: op })); };
      vis.filter(s => s.fundo).forEach(s => s.valores.forEach((v, i) => barra(xb(0, i) - 3, v, bw + 5, s.cor, 0.3)));
      prim.forEach((s, si) => s.valores.forEach((v, i) => barra(xb(si, i) + .5, v, bw - 1, s.cor, 1)));
    }

    if (bol) bol.forEach((l, i) => {
      if (!l) return;
      const cx = ML + gw * (i + .5), ns = mostradas(l);
      for (let k = 0; k < ns; k++) {
        const cc = bol.porCategoria ? Categorias.agenda.cor(l[k].cat) : '';           // cor da categoria (se ligado e se ela tiver cor); o anel guarda a cor do prazo
        svg.append(sv('circle', { cx, cy: 4 + rb + k * passoB, r: rb, fill: cc || COR_PRAZO[l[k].nivel], stroke: cc ? 'none' : 'var(--ink)', 'stroke-opacity': 0.45, 'stroke-width': 1, 'data-c': i, 'data-k': k }));
      }
      if (l.length > ns) svg.append(sv('text', { x: cx, y: 4 + ns * passoB + 7, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 700, fill: 'var(--soft)', 'data-c': i }, '+' + (l.length - ns)));
    });

    function mostrar(ev) {
      const r = svg.getBoundingClientRect(), esc = W / r.width;
      const i = Math.floor(((ev.clientX - r.left) * esc - ML) / gw);
      if (i < 0 || i >= n) { esconder(); return -1; }
      marca.setAttribute('x', ML + gw * i); marca.setAttribute('visibility', 'visible');
      tip.replaceChildren();
      tip.append(h('b', null, (dicas && dicas[i]) || rot[i]));
      series.forEach(s => {
        const l = h('div', 'gf-tip-l');
        const p = h('i'); p.style.background = s.cor;
        l.append(p, document.createTextNode(s.nome + ': ' + (unid === 'n' ? s.valores[i] : horaTxt(s.valores[i])))); tip.append(l);
      });
      if (marcas && marcas[i]) {
        const t2 = h('b', null, marcas.rotulo || 'Compromissos'); t2.style.marginTop = '.3rem'; tip.append(t2);
        marcas[i].forEach(x => { const l = h('div', 'gf-tip-l'), p = h('i'); p.style.background = x.cor; l.append(p, document.createTextNode(x.nome)); tip.append(l); });
      }
      if (bol && bol[i]) {                                           // compromissos do mês: dd/mm e nome; o da bolinha sob o dedo/mouse fica em negrito
        const sel = ev.target && ev.target.getAttribute ? Number(ev.target.getAttribute('data-k')) : NaN, t3 = h('b', null, 'Compromissos'); t3.style.marginTop = '.3rem'; tip.append(t3);
        bol[i].slice(0, 12).forEach((c, k) => {
          const l = h('div', 'gf-tip-l'), p = h('i'), cc = bol.porCategoria ? Categorias.agenda.cor(c.cat) : '';
          p.style.background = cc || COR_PRAZO[c.nivel]; p.style.boxShadow = cc ? 'inset 0 0 0 2px ' + COR_PRAZO[c.nivel] : 'inset 0 0 0 1px rgba(128,128,128,.7)';
          const tx = h('span', null, c.dia + ' · ' + c.nome + (cc && c.cat ? ' (' + c.cat + ')' : '')); if (k === sel) tx.style.fontWeight = '700';
          l.append(p, tx); tip.append(l);
        });
        if (bol[i].length > 12) tip.append(h('div', 'gf-tip-l', '+' + (bol[i].length - 12) + ' outros'));
      }
      tip.hidden = false;
      const cx = (ML + gw * (i + .5)) / esc;
      tip.style.left = Math.max(0, Math.min(cx + 12, plot.clientWidth - tip.offsetWidth)) + 'px';
      return i;
    }
    // toque: soltar o dedo esconderia a dica na hora; num mês com compromissos ela fica uns segundos (ou até tocar fora do gráfico)
    let fixo = false, tempo = 0;
    const largar = () => { fixo = false; clearTimeout(tempo); document.removeEventListener('pointerdown', fora, true); esconder(); };
    const fora = ev => { if (!svg.contains(ev.target)) largar(); };
    function esconder() { marca.setAttribute('visibility', 'hidden'); tip.hidden = true; }
    svg.addEventListener('pointermove', mostrar);
    svg.addEventListener('pointerdown', ev => {
      const i = mostrar(ev);
      clearTimeout(tempo); document.removeEventListener('pointerdown', fora, true); fixo = false;
      if (ev.pointerType !== 'mouse' && i >= 0 && bol && bol[i]) { fixo = true; tempo = setTimeout(largar, 6000); document.addEventListener('pointerdown', fora, true); }
    });
    svg.addEventListener('pointerleave', () => { if (!fixo) esconder(); });
    plot.prepend(svg);
  }

  /* ---------- cartão de um gráfico ---------- */
  function cartao(g) {
    const card = h('div', 'gf-card');
    const topo = h('div', 'gf-topo'), sub = h('span', 'gf-sub');
    card.dataset.id = g.id; if (g.id === editandoId) card.classList.add('editando');
    const alca = h('span', 'gf-alca', '⋮⋮'); alca.title = 'Arraste para mudar a ordem';
    const tit = h('h3', null, g.titulo || 'Gráfico'); tit.title = 'Clique para editar'; tit.onclick = () => editar(g);
    const ed = h('button', 'gf-editar', '✎'); ed.type = 'button'; ed.title = 'Editar este gráfico'; ed.setAttribute('aria-label', 'Editar o gráfico ' + (g.titulo || '')); ed.onclick = () => editar(g);
    topo.append(alca, tit, ed, sub);
    const leg = h('div', 'gf-leg'), plot = h('div', 'gf-plot'), tip = h('div', 'gf-tip'), msg = h('p', 'gf-msg');
    tip.hidden = true; plot.append(tip);
    card.append(topo, leg, plot, msg);
    const ocultas = new Set();
    let ultimo = null, larg = 0;

    const aviso = (t, erro) => { msg.textContent = t; msg.className = 'gf-msg' + (erro ? ' erro' : ''); msg.hidden = !t; };
    const pintar = () => { if (ultimo && plot.clientWidth > 0) { larg = plot.clientWidth; desenharSvg(plot, g.tipo, ultimo.rot, ultimo.series, tip, ultimo.unid, ultimo.dicas, ultimo.marcas, ultimo.hoje, ultimo.frente, ultimo.cmps, ultimo.cmpsMax); } };

    // histograma: quantas vezes você começou a estudar em cada faixa de horário do dia
    function histograma(d) {
      if (!d.minutos.length) return aviso('Não achei horários em ' + onde(g) + ' (esperado: a coluna Início, como 14:30)' + (d.amostra ? '. Primeiras linhas lidas: ' + d.amostra.map(l => l.join(' | ')).join(' / ') : '') + '.', true);
      const passo = g.passo === 30 ? 30 : 60, cont = Array(1440 / passo).fill(0);
      d.minutos.forEach(m => cont[Math.floor(m / passo)]++);
      const rot = cont.map((_, i) => { const m = i * passo, hh = String(Math.floor(m / 60)).padStart(2, '0'); return passo === 60 ? hh + 'h' : hh + ':' + String(m % 60).padStart(2, '0'); });
      [[60, '1 h'], [30, '30 min']].forEach(([v, t]) => {
        const b = h('button', 'gf-leg-b', t); b.type = 'button'; b.setAttribute('aria-pressed', String(passo === v));
        b.onclick = () => { g.passo = v; persistir(); atualizar(); };
        leg.append(b);
      });
      ultimo = { rot, unid: 'n', series: [{ nome: 'Inícios', chave: 'liq', cor: CORES.liq, valores: cont }] };
      sub.textContent = d.minutos.length + ' inícios · pico ' + rot[cont.indexOf(Math.max(...cont))];
      pintar();
    }

    // gráfico com VISÃO: os registros da fonte (já em cache) são agrupados e calculados agora; o desenho é o mesmo de sempre
    const PALETA = ['#2E9E6B', '#B04FD1', '#D1495B', '#2A9DB5', '#8A6D3B', '#5C7CFA'];
    function visao() {
      const f = Fontes.obter(g.fonte), c = Fontes.registrosEmCache(g.fonte);
      if (!f || !c) return aviso(estado.carregando ? 'Carregando…' : 'Ainda sem dados. Use ↻ Atualizar.');
      const r = Visoes.calcular(c.registros, g.visao, f);
      if (!r.ok) return aviso('Visão incompleta: ' + r.avisos.join('; '), true);
      if (!r.rotulos.length) return aviso('Nenhum registro neste período.');
      const v = Visoes.limpar(g.visao), tempo = r.series.some(s => s.unidade === 'duracao'), dado = r.series.filter(s => tempo ? s.unidade === 'duracao' : true);
      if (!dado.length) return aviso('Nenhum registro neste período.');
      const unid = tempo ? 'h' : 'n', separa = dado.some(s => s.categoria);
      const conv = vs => vs.map(x => x == null ? 0 : tempo ? x / 60 : Math.round(x * 100) / 100);      // tempo vem em minutos: o desenho usa horas
      const series = dado.map((s, i) => {
        const chave = separa ? s.chave : i === 0 ? 'liq' : i === 1 ? 'per' : s.chave;
        const cor = separa ? (Categorias.cor(s.categoria) || PALETA[i % PALETA.length]) : i === 0 ? CORES.liq : i === 1 ? CORES.per : PALETA[i % PALETA.length];
        return { nome: separa ? Categorias.canonico(s.categoria) : s.nome, chave, cor, valores: conv(s.valores), oculta: ocultas.has(chave) };
      });
      const ant = !separa && r.anterior && r.anterior.find(a => a.chave === dado[0].chave);                // período anterior: só do 1º cálculo
      if (ant) series.push({ nome: 'Anterior', chave: 'ant', cor: series[0].cor, fundo: true, valores: conv(ant.valores), oculta: ocultas.has('ant') });
      const dia = v.agrupar === 'dia';
      const linhas = r.chaves.map((k, i) => { const x = new Date(k * 864e5); return [r.rotulos[i], 0, 0, v.agrupar === 'categoria' ? '' : new Date(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()).toISOString()]; });
      const rot = r.rotulos.map((t, i) => (g.diaSemana && r.diasSemana[i]) || t), dicas = r.dicas.map((t, i) => (g.diaSemana && r.diasSemana[i] ? r.diasSemana[i] + ' · ' : '') + t);
      const marcas = g.imp && dia ? linhas.map(l => { const d = dataLinha(l), n = d ? impDoDia(d, g) : []; return n.length ? n : null; }) : null;
      if (marcas) marcas.rotulo = rotuloImp(g);
      const hj = new Date(), hoje = dia ? linhas.findIndex(l => { const d = dataLinha(l); return d && d.getFullYear() === hj.getFullYear() && d.getMonth() === hj.getMonth() && d.getDate() === hj.getDate(); }) : -1;
      const cmps = v.agrupar === 'mes' ? compromissosPorLinha(g, linhas) : null, cmpsMax = Math.min(10, Math.max(1, Number(g.compromissosMax) || 5));
      ultimo = { rot, series, dicas, marcas, hoje: hoje >= 0 ? hoje : null, frente: !separa && g.frente === 'per' && series[1] ? 'per' : series[0].chave, cmps, cmpsMax, unid };
      const soma = a => a.reduce((x, y) => x + y, 0);
      sub.textContent = dado.filter(s => s.como === 'somar' || s.como === 'contar').map((s, i) => s.nome + ' ' + (tempo ? horaTxt(soma(conv(s.valores))) : soma(conv(s.valores)).toLocaleString(undefined, { maximumFractionDigits: 2 }))).join(' · ');
      series.forEach(s => {
        const b = h('button', 'gf-leg-b' + (s.oculta ? ' off' : '')); b.type = 'button';
        const p = h('i'); p.style.background = s.cor; if (s.fundo) p.style.opacity = 0.35; b.append(p, document.createTextNode(s.nome));
        b.title = 'Clique para ' + (s.oculta ? 'mostrar' : 'ocultar');
        b.onclick = () => { const k = s.chave; if (ocultas.has(k)) ocultas.delete(k); else if (series.filter(x => !x.oculta).length > 1) ocultas.add(k); atualizar(); };
        leg.append(b);
      });
      if (marcas && marcas.some(Boolean)) { const lg = h('span', 'gf-leg-imp'), b = h('b'); b.style.background = IMP; lg.append(b, document.createTextNode(marcas.rotulo)); leg.append(lg); }
      if (cmps) { const lg = h('span', 'gf-leg-imp gf-leg-cmp' + (cmps.porCategoria ? ' por-cat' : '')); lg.append(h('b'), document.createTextNode('Compromissos')); leg.append(lg); }
      const extra = r.avisos.concat(dado.length < r.series.length ? ['misturei tipos de valor: mostrei só os de tempo'] : []);
      if (extra.length) aviso(extra.join(' · '));
      pintar();
    }

    function atualizar() {
      const v = plot.querySelector('svg'); if (v) v.remove();
      leg.replaceChildren(); sub.textContent = ''; ultimo = null; aviso('');
      if (!Sheets.pronto()) return aviso('Configure a URL e o token (Configurações) para ver os gráficos.');
      if (semOrigem(g)) return aviso('Escolha uma fonte de dados (✎ do gráfico) ou a aba e as células.');
      const d = estado.dados[g.id];
      if (!d || d.sig !== sig(g)) return aviso(estado.carregando ? 'Carregando…' : estado.erro ? 'Não consegui carregar: ' + estado.erro : 'Ainda sem dados. Use ↻ Atualizar.', !!estado.erro && !estado.carregando);
      if (d.erro) return aviso(d.erro, true);
      if (g.tipo === 'histograma') return histograma(d);
      if (usaVisao(g)) return visao();
      if (!d.linhas || !d.linhas.some(l => l[1] != null || l[2] != null))
        return aviso('Não consegui interpretar os tempos de ' + onde(g) + ' (esperado: rótulo, tempo líquido, perdido)' + (d.amostra ? '. Primeiras linhas lidas: ' + d.amostra.map(l => l.join(' | ')).join(' / ') : '') + '.', true);
      const linhas = d.linhas.slice();
      while (linhas.length && linhas[0][1] == null && linhas[0][2] == null) linhas.shift();   // ignora cabeçalho
      let rot = linhas.map(l => (g.diaSemana && diaSem(l)) || l[0] || '');
      let dicas = g.diaSemana ? linhas.map((l, i) => rot[i] + (l[0] && l[0] !== rot[i] ? ' · ' + l[0] : '')) : null;
      const meses = g.mesAbrev && g.tipo === 'barras' ? rotulosMeses(linhas) : null;
      if (meses) { rot = meses.rot; dicas = meses.dicas; }
      const liq = linhas.map(l => l[1] || 0), per = linhas.map(l => l[2] || 0);
      const ant = d.ant && d.ant.length ? d.ant.map(l => l[1] || 0) : null;
      const series = [{ nome: 'Tempo líquido', chave: 'liq', cor: CORES.liq, valores: liq, oculta: ocultas.has('liq') }];
      const temPer = d.tres === undefined ? per.some(x => x > 0) : d.tres;      // intervalo com 3 colunas = mostra o perdido, mesmo que seja zero
      if (temPer) series.push({ nome: 'Perdido', chave: 'per', cor: CORES.per, valores: per, oculta: ocultas.has('per') });
      if (ant) series.push({ nome: 'Anterior', chave: 'ant', cor: CORES.liq, fundo: true, valores: ant, oculta: ocultas.has('ant') });
      const marcas = g.imp ? linhas.map(l => { const d = dataLinha(l), n = d ? impDoDia(d, g) : []; return n.length ? n : null; }) : null;
      if (marcas) marcas.rotulo = rotuloImp(g);
      const hj = new Date(), hoje = linhas.findIndex(l => { const d = dataLinha(l); return d && d.getFullYear() === hj.getFullYear() && d.getMonth() === hj.getMonth() && d.getDate() === hj.getDate(); });
      const cmps = compromissosPorLinha(g, linhas), cmpsMax = Math.min(10, Math.max(1, Number(g.compromissosMax) || 5));
      ultimo = { rot, series, dicas, marcas, hoje: hoje >= 0 ? hoje : null, frente: g.frente || 'liq', cmps, cmpsMax };
      const soma = a => a.reduce((s, x) => s + x, 0);
      sub.textContent = 'Líquido ' + horaTxt(soma(liq)) + (temPer ? ' · Perdido ' + horaTxt(soma(per)) : ' · sem coluna de perdido (use 3 colunas)') + (temPer && d.linhas.every(l => l[2] == null) ? ' · não entendi o formato do perdido' : '') + (ant ? ' · Anterior ' + horaTxt(soma(ant)) : '');
      series.forEach(s => {
        const b = h('button', 'gf-leg-b' + (s.oculta ? ' off' : '')); b.type = 'button';
        const p = h('i'); p.style.background = s.cor; if (s.fundo) p.style.opacity = 0.35; b.append(p, document.createTextNode(s.nome));
        b.title = 'Clique para ' + (s.oculta ? 'mostrar' : 'ocultar');
        b.onclick = () => { const k = s.chave; if (ocultas.has(k)) ocultas.delete(k); else if (series.filter(x => !x.oculta).length > 1) ocultas.add(k); atualizar(); };
        leg.append(b);
      });
      if (marcas && marcas.some(Boolean)) {                              // legenda: uma etiqueta por categoria que aparece (na cor dela); legado = "Importante"
        const vistos = new Map(); marcas.forEach(m => (m || []).forEach(x => { if (!vistos.has(x.cat)) vistos.set(x.cat, x.cor); }));
        (g.impCat === undefined ? [[marcas.rotulo, [...vistos.values()][0]]] : [...vistos]).forEach(([nome, cor]) => { const lg = h('span', 'gf-leg-imp'), b = h('b'); b.style.background = cor; lg.append(b, document.createTextNode(nome)); leg.append(lg); });
      }
      if (cmps) { const lg = h('span', 'gf-leg-imp gf-leg-cmp' + (cmps.porCategoria ? ' por-cat' : '')); lg.append(h('b'), document.createTextNode('Compromissos')); leg.append(lg); }
      pintar();
    }
    const ro = new ResizeObserver(() => requestAnimationFrame(() => { if (plot.clientWidth !== larg) pintar(); }));   // no próximo quadro: evita o aviso "ResizeObserver loop"
    ro.observe(plot);
    card.atualizar = atualizar; card.desligar = () => ro.disconnect();
    return card;
  }

  // Gráfico com FONTE: os registros viram o mesmo formato das células. Papéis: rótulo ('rotulo' ou a 1ª data/texto), tempo líquido ('liquido' ou a 1ª coluna
  // de duração/número) e perdido ('perdido' ou a 2ª); duração vem em minutos (vira horas) e número vale horas. Histograma: 'inicio' ou a 1ª coluna de hora.
  // Cada registro é UMA barra: para uma tabela-resumo. Agrupar registros soltos (por dia, mês...) vem com as Visões.
  function converterFonte(r, g) {
    const f = Fontes.obter(g.fonte); if (!f) return { erro: 'a fonte escolhida não existe mais: escolha outra no ✎ do gráfico' };
    const ok = c => r.meta.colunas[c.chave], acha = (chave, ...tipos) => f.campos.find(c => ok(c) && c.chave === chave) || f.campos.find(c => ok(c) && tipos.includes(c.tipo));
    if (g.tipo === 'histograma') {
      const c = acha('inicio', 'hora'); if (!c) return { erro: 'a fonte “' + f.nome + '” precisa de uma coluna de hora (papel “inicio”)' };
      return { minutos: r.registros.map(x => x[c.chave]).filter(m => typeof m === 'number' && m >= 0 && m < 1440).map(Math.floor), amostra: [] };
    }
    const liq = acha('liquido', 'duracao', 'numero'), tempo = c => ok(c) && c !== liq && ['duracao', 'numero'].includes(c.tipo);
    const per = f.campos.find(c => ok(c) && c.chave === 'perdido' && c !== liq) || f.campos.find(tempo);
    const rot = acha('rotulo', 'data', 'texto', 'categoria');
    if (!liq) return { erro: 'a fonte “' + f.nome + '” precisa de uma coluna de tempo (papel “liquido”, do tipo duração ou número)' };
    const horas = (c, x) => { const v = c ? x[c.chave] : null; return typeof v !== 'number' ? null : c.tipo === 'duracao' ? v / 60 : v; };
    const p2 = n => String(n).padStart(2, '0');
    const linhas = r.registros.map(x => {
      const v = rot ? x[rot.chave] : '', t = v && Array.isArray(v.t) ? v.t : null;
      return [t ? p2(t[2]) + '/' + p2(t[1] + 1) : String(v == null ? '' : v).trim(), horas(liq, x), per ? horas(per, x) : null, t ? new Date(t[0], t[1], t[2]).toISOString() : ''];
    }).slice(-500);
    return { linhas, amostra: linhas.slice(0, 3), tres: !!per };
  }

  // O script devolve as células; aqui viram [rótulo, líquido(h), perdido(h)]
  function converter(r, g) {
    if (!r || !r.ok) return { erro: (r && r.erro) || 'o script não respondeu para este gráfico' };
    const ex = r.exibidos || [], va = r.valores || [], fo = r.formatos || [];
    if (g.tipo === 'histograma') {   // só os horários de início (minutos desde 00:00)
      const minutos = [];
      ex.forEach(l => { const m = /(\d{1,2}):(\d{2})/.exec(l[0]); if (m && +m[1] < 24) minutos.push(+m[1] * 60 + +m[2]); });
      return { minutos, amostra: ex.slice(0, 3) };
    }
    if (ex.length && ex[0].length < 2) return { erro: 'o intervalo precisa ter ao menos 2 colunas (rótulo e tempo líquido)' };
    const tres = ex.length && ex[0].length >= 3;
    return {
      linhas: ex.map((e, i) => [String(e[0]).trim(), emHoras(va[i][1], fo[i][1], e[1]), tres ? emHoras(va[i][2], fo[i][2], e[2]) : null, String((va[i] || [])[0] || '')]).slice(-500),
      amostra: ex.slice(0, 3), tres: !!tres
    };
  }

  /* ---------- onde os gráficos aparecem ---------- */
  const raiz = h('section', 'box gf-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="gf-titulo"></h2>
      <div class="acoes-topo">
        <button type="button" class="mini gf-nova" title="Adicionar um gráfico">+ Gráfico</button>
        <button type="button" class="mini gf-atualizar" title="Atualizar gráficos" aria-label="Atualizar gráficos">↻</button>
        <button type="button" class="mini gf-engrenagem" title="Escolher os gráficos" aria-label="Configurar os gráficos" aria-expanded="false">⚙</button></div>
    </div>
    <p class="status-linha gf-status" role="status"></p>
    <div class="gf-grade"></div>`;
  const q = x => raiz.querySelector(x), grade = q('.gf-grade');
  q('.gf-titulo').textContent = ctx.def().titulo || 'Gráficos de estudo';
  const visivel = () => ctx.visivel();

  function renderizar(c) {
    (c._cards || []).forEach(x => x.desligar());
    c._cards = graficos.filter(g => g.ativo).map(cartao);
    c.replaceChildren(...c._cards);
    if (!c._cards.length) { const p = h('p', 'gf-msg', 'Nenhum gráfico ativo. Use "+ Gráfico".'); c.append(p); }
    c._cards.forEach(x => x.atualizar());
  }
  document.addEventListener('categorias-mudou', () => { if (visivel()) renderizarTudo(); });   // mudou a cor de uma categoria: as bolinhas se repintam
  document.addEventListener('agenda-atualizada', () => renderizarTudo());
  document.addEventListener('fontes-mudou', () => { if (visivel() && graficos.some(g => g.ativo && g.fonte)) { renderizarTudo(); carregar(); } });   // uma fonte foi editada: relê o que mudou   // a agenda chegou ou mudou: remarca os dias
  function renderizarTudo() { if (visivel()) renderizar(grade); rodape(); }

  function rodape() {
    const t = Util.textoAtualizado(estado);
    raiz.querySelectorAll('.gf-status').forEach(e => { e.textContent = t; });
  }

  async function carregar(forcar) {
    if (!Sheets.pronto()) { renderizarTudo(); return; }
    const ativos = graficos.filter(g => g.ativo && (g.fonte || g.intervalo));
    if (!ativos.length || estado.carregando) return;
    const velho = Date.now() - estado.em > TTL || ativos.some(g => !estado.dados[g.id] || estado.dados[g.id].sig !== sig(g));
    if (!forcar && !velho) { rodape(); return; }
    estado.carregando = true; estado.erro = ''; renderizarTudo();
    try {
      Util.exigirInternet();
      const itens = [], mapa = [], hist = g => g.tipo === 'histograma', normais = ativos.filter(g => !g.fonte), porFonte = ativos.filter(g => g.fonte);
      normais.forEach(g => {
        itens.push(hist(g) ? { acao: 'ler', aba: g.aba, intervalo: g.intervalo, retorno: ['exibidos'], limite: 1000 } : { acao: 'ler', aba: g.aba, intervalo: g.intervalo, retorno: ['exibidos', 'valores', 'formatos'] });
        mapa.push([g, false]);
        if (!hist(g) && g.anterior) { itens.push({ acao: 'ler', aba: g.aba, intervalo: g.anterior, retorno: ['exibidos', 'valores', 'formatos'] }); mapa.push([g, true]); }
      });
      if (normais.length) {
        const d = await Sheets.lote(itens);
        if (!d.ok) throw new Error(d.erro || 'resposta inesperada');
        if (!d.resultados) throw new Error('o script está numa versão antiga: cole o novo apps-script.gs (v-generico-1) e publique uma nova versão');
        normais.forEach(g => { estado.dados[g.id] = { sig: sig(g) }; });
        mapa.forEach(([g, ant], i) => { const c = converter(d.resultados[i], g); if (ant) estado.dados[g.id].ant = c.erro ? null : c.linhas; else Object.assign(estado.dados[g.id], c); });
      }
      for (const id of [...new Set(porFonte.map(g => g.fonte))]) {      // uma leitura por fonte, mesmo que vários gráficos a usem
        let r = null, erro = '';
        try { r = await Fontes.ler(id, { forcar }); } catch (err) { erro = err.message; }
        porFonte.filter(g => g.fonte === id).forEach(g => { estado.dados[g.id] = Object.assign({ sig: sig(g) }, r ? (usaVisao(g) ? { visao: true } : converterFonte(r, g)) : { erro: 'não consegui ler a fonte: ' + erro }); });
      }
      estado.em = Date.now();
      LS.set(CACHE, { em: estado.em, dados: estado.dados });
    } catch (err) {
      estado.erro = err instanceof SyntaxError ? 'resposta inesperada do script (token, URL ou versão antiga)' : (err.name === 'TimeoutError' || err.name === 'AbortError' || (err.name === 'TypeError' && /fetch|network|load failed/i.test(err.message))) ? 'sem conexão com o script' : err.message;
    } finally { estado.carregando = false; renderizarTudo(); }
  }

  raiz.querySelectorAll('.gf-atualizar').forEach(b => b.onclick = () => carregar(true));
  let diaVisto = new Date().toDateString();
  setInterval(() => { rodape(); const d = new Date().toDateString(); if (d !== diaVisto) { diaVisto = d; if (visivel()) renderizarTudo(); } }, 30000);   // virou o dia: as cores dos prazos mudam

  // avisos de fora (ver Util.avisar): o tema mudou / uma sessão foi gravada na planilha
  document.addEventListener('tema-mudou', () => { if (visivel()) renderizarTudo(); });
  document.addEventListener('sessao-enviada', () => { estado.em = 0; LS.set(CACHE, { em: 0, dados: estado.dados }); if (visivel()) carregar(true); });

  /* ---------- editar, adicionar e ordenar: painel padrão ao lado (vale na hora) e arrastar pela alça ---------- */
  const guardar = () => { persistir(); renderizarTudo(); if (visivel()) carregar(); };
  const marcarEditando = () => grade.querySelectorAll('.gf-card').forEach(c => c.classList.toggle('editando', c.dataset.id === editandoId));
  const nTipo = v => v.tipo !== 'histograma';
  const COMP = v => v.tipo === 'barras' && v.compromissos !== 'nao';
  const CAMPOS_G = [
    { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    { chave: 'tipo', rotulo: 'Tipo', tipo: 'selecao', recarrega: true, opcoes: [['barras', 'Barras'], ['linhas', 'Linhas'], ['histograma', 'Histograma (horário de início)']] },
    { tipo: 'abas', abas: [
      { rotulo: 'Dados', campos: [
        { tipo: 'custom', marcador: 'fonte', montar: () => document.createComment('fonte') },     // o seletor de fonte entra aqui (ver editar)
        { chave: 'usaVisao', rotulo: 'Calcular com uma visão (agrupar, somar, filtrar)', tipo: 'caixa', recarrega: true, mostrarSe: v => nTipo(v) && !!v.fonte, dica: 'Desligado: cada registro da fonte vira uma barra (tabela-resumo pronta). Ligado: o site agrupa e calcula, sem fórmula na planilha.' },
        { tipo: 'custom', marcador: 'visao', mostrarSe: v => nTipo(v) && !!v.fonte && !!v.usaVisao, montar: () => document.createComment('visao') },
        { chave: 'aba', rotulo: 'Aba da planilha', tipo: 'aba', mostrarSe: v => !v.fonte },
        { chave: 'intervalo', rotulo: 'Células', tipo: 'intervalo', mostrarSe: v => !v.fonte, dica: 'Rótulo (data), tempo líquido e perdido. Intervalos abertos como I3:K pegam até a última linha. No histograma: a coluna Início.' },
        { chave: 'anterior', rotulo: 'Período anterior (opcional)', tipo: 'intervalo', opcional: true, mostrarSe: v => nTipo(v) && !v.fonte, dica: 'Mesmo formato; aparece apagado atrás. Ex.: Q26:S33' },
        { chave: 'ativo', rotulo: 'Mostrar este gráfico', tipo: 'caixa' }
      ] },
      { rotulo: 'Aparência', campos: [
        { chave: 'diaSemana', rotulo: 'Mostrar o dia da semana (Seg, Ter…) no eixo', tipo: 'caixa', mostrarSe: nTipo, dica: 'A primeira coluna precisa ser uma data.' },
        { chave: 'imp', rotulo: 'Marcar os dias com compromissos da agenda', tipo: 'caixa', recarrega: true, mostrarSe: nTipo, dica: 'Só os pendentes. O fundo do dia usa a cor da categoria (Categorias da agenda).' },
        Object.assign(Categorias.agenda.campo({ chave: 'impCat', rotulo: 'Quais compromissos marcar', vazio: 'Todas as categorias', dica: 'Escolha uma categoria da agenda, ou todas.',
          mudar: (k, v) => { if (editandoGrafico) { editandoGrafico[k] = v; guardar(); } }, voltar: () => editar(editandoGrafico) }), { mostrarSe: v => nTipo(v) && !!v.imp }),
        { chave: 'mesAbrev', rotulo: 'Mostrar o mês abreviado (Jan, Fev…) no eixo', tipo: 'caixa', mostrarSe: v => v.tipo === 'barras', dica: 'Só vale quando cada barra é um mês. O idioma segue o do navegador.' },
        { chave: 'frente', rotulo: 'Linha na frente', tipo: 'selecao', mostrarSe: v => v.tipo === 'linhas', opcoes: [['liq', 'Tempo líquido'], ['per', 'Perdido']], dica: 'Qual linha fica por cima quando as duas se cruzam.' },
        { chave: 'passo', rotulo: 'Faixa do histograma', tipo: 'selecao', numero: true, mostrarSe: v => v.tipo === 'histograma', opcoes: [[60, '1 hora'], [30, '30 minutos']] }
      ] },
      { rotulo: 'Compromissos', campos: [
        { chave: 'compromissos', rotulo: 'Compromissos da agenda nos meses', tipo: 'selecao', recarrega: true, mostrarSe: v => v.tipo === 'barras', opcoes: [['auto', 'Automático (se as barras forem meses)'], ['sim', 'Ligado'], ['nao', 'Desligado']], dica: 'Bolinhas sobre a barra do mês, na cor do prazo da Agenda (só os pendentes).' },
        { chave: 'compromissosCor', rotulo: 'Cor das bolinhas', tipo: 'selecao', recarrega: true, mostrarSe: COMP, opcoes: [['prazo', 'Cor do prazo (como na Agenda)'], ['categoria', 'Cor da categoria']] },
        Object.assign(Categorias.agenda.campoCores({ voltar: () => editar(editandoGrafico) }), { mostrarSe: v => COMP(v) && v.compromissosCor === 'categoria' }),
        { chave: 'compromissosMax', rotulo: 'Bolinhas por mês (no máximo)', tipo: 'numero', min: 1, max: 10, mostrarSe: COMP, dica: 'O resto aparece como +N.' },
        { chave: 'anoMeses', rotulo: 'Ano dos meses (se o rótulo só tiver o mês)', tipo: 'numero', min: 0, mostrarSe: COMP, dica: 'Deixe 0 para usar o ano de hoje.' }
      ] }
    ] }
  ];
  // o seletor de fonte deste gráfico entra no lugar do marcador da aba Dados
  const comFonte = g => CAMPOS_G.map(c => c.tipo !== 'abas' ? c : Object.assign({}, c, { abas: c.abas.map(a => Object.assign({}, a, { campos: a.campos.map(x =>
    x.marcador === 'visao' ? Object.assign(VisoesUI.campo({ visao: () => g.visao, fonte: () => Fontes.obter(g.fonte), aoMudar: nv => { g.visao = nv; guardar(); } }), { mostrarSe: x.mostrarSe }) :
    x.marcador === 'fonte' ? FontesUI.campo({ valor: () => g.fonte || '', get eu() { return (ctx.def().titulo || 'Gráficos') + ' › ' + (g.titulo || 'gráfico'); }, nenhuma: 'Nenhuma (aba e células abaixo)', aoEscolher: id => { g.fonte = id; guardar(); Painel.atualizar(); } }) : x) })) }));
  let editandoGrafico = null;                                      // o gráfico do painel aberto (para o "‹ Voltar" do editor de categorias)
  function editar(g) {
    editandoId = g.id; editandoGrafico = g; marcarEditando();
    Painel.abrir({
      id: 'g:' + g.id, titulo: g.titulo || 'Gráfico', subtitulo: 'Gráfico · as mudanças valem na hora', campos: comFonte(g), valores: () => Object.assign({ impCat: 'Imp', passo: 60, frente: 'liq', compromissos: 'auto', compromissosMax: 5, anoMeses: 0, compromissosCor: 'categoria' }, g),
      aoMudar(chave, valor) {
        g[chave] = valor;
        if (chave === 'tipo' && valor === 'histograma') g.passo = g.passo || 60;
        if (chave === 'usaVisao' && valor && !g.visao) g.visao = Visoes.padrao(Fontes.obter(g.fonte)) || Visoes.limpar({ calculos: [{ campo: '', como: 'contar' }] });
        if (chave === 'titulo') {                                       // só o título: troca o texto sem redesenhar
          persistir(); Painel.titulo(valor || 'Gráfico');
          grade.querySelectorAll('.gf-card').forEach(c => { if (c.dataset.id === g.id) c.querySelector('h3').textContent = valor || 'Gráfico'; });
          return;
        }
        guardar(); if (chave === 'tipo') Painel.atualizar();
      },
      botoes: [{ rotulo: '‹ Voltar ao quadro', acao: () => abrirQuadro() }, { rotulo: 'Excluir este gráfico', perigo: true, acao: () => {
        if (!confirm('Excluir o gráfico “' + (g.titulo || 'sem título') + '”?')) return;
        graficos.splice(graficos.indexOf(g), 1); Painel.fechar(); guardar();
      } }],
      aoFechar: () => { if (editandoId === g.id) { editandoId = null; marcarEditando(); } }
    });
  }
  const novo = () => {
    const g = { id: 'g' + Date.now().toString(36), titulo: 'Novo gráfico', tipo: 'barras', fonte: '', aba: '', intervalo: '', ativo: true };
    graficos.push(g); persistir(); renderizarTudo(); editar(g);
  };
  const removerTodos = () => {
    if (!confirm('Remover todos os gráficos deste quadro? Nada muda na planilha.')) return;
    Painel.fechar(); graficos.splice(0, graficos.length); guardar();
  };
  q('.gf-nova').onclick = novo;
  /* ---------- o ⚙ do quadro: título e a lista de todos os gráficos (mostrar, ordenar, configurar, excluir) ---------- */
  const mover = (g, d) => {
    const i = graficos.indexOf(g), j = i + d; if (j < 0 || j >= graficos.length) return;
    graficos.splice(i, 1); graficos.splice(j, 0, g); persistir(); renderizarTudo(); Painel.atualizar();
  };
  const NOME_TIPO = { barras: 'Barras', linhas: 'Linhas', histograma: 'Histograma' };
  const listaGraficos = () => {
    const raizL = h('div', 'gf-lista');
    raizL.append(h('h3', 'pn-secao', 'Gráficos do quadro'));
    if (!graficos.length) raizL.append(h('p', 'pn-dica', 'Nenhum gráfico ainda. Use “+ Adicionar gráfico” abaixo.'));
    graficos.forEach((g, i) => {
      const lin = h('div', 'gf-lin' + (g.ativo ? '' : ' off'));
      const cx = h('input'); cx.type = 'checkbox'; cx.checked = !!g.ativo; cx.title = cx.ariaLabel = 'Mostrar o gráfico ' + (g.titulo || 'sem título'); cx.dataset.foco = 'at:' + g.id;
      cx.onchange = () => { g.ativo = cx.checked; guardar(); Painel.atualizar(); };
      const nome = h('div', 'gf-lin-nome'); nome.append(h('b', null, g.titulo || 'Sem título'), h('small', null, (NOME_TIPO[g.tipo] || g.tipo) + (g.ativo ? '' : ' · oculto')));
      const bt = (rot, dica, fn, off) => { const b = h('button', 'mini', rot); b.type = 'button'; b.title = b.ariaLabel = dica; b.disabled = !!off; b.onclick = fn; return b; };
      const conf = bt('Configurar ›', 'Configurar o gráfico ' + (g.titulo || ''), () => editar(g)); conf.classList.add('gf-lin-conf');
      const mv = h('div', 'gf-lin-mv'); mv.append(bt('↑', 'Subir', () => mover(g, -1), i === 0), bt('↓', 'Descer', () => mover(g, 1), i === graficos.length - 1));
      const ex = bt('✕', 'Excluir o gráfico ' + (g.titulo || ''), () => { if (!confirm('Excluir o gráfico “' + (g.titulo || 'sem título') + '”?')) return; graficos.splice(graficos.indexOf(g), 1); guardar(); Painel.atualizar(); }); ex.classList.add('gf-lin-x');
      lin.append(cx, nome, mv, conf, ex); raizL.append(lin);
    });
    return raizL;
  };
  const abrirQuadro = () => Painel.abrir({
    id: 'cfg:' + ctx.id, titulo: ctx.def().titulo || 'Gráficos de estudo', subtitulo: 'Quadro de gráficos · as mudanças valem na hora', alvo: raiz,
    campos: [{ chave: 'titulo', rotulo: 'Título do quadro', tipo: 'texto' }, { tipo: 'custom', montar: listaGraficos }], valores: () => ({ titulo: ctx.def().titulo || 'Gráficos de estudo' }),
    aoMudar(chave, valor) { ctx.ajustar({ titulo: valor }); q('.gf-titulo').textContent = valor; Painel.titulo(valor); },
    botoes: [{ rotulo: '+ Adicionar gráfico', acao: novo }, { rotulo: 'Remover todos os gráficos', perigo: true, acao: removerTodos }]
  });
  q('.gf-engrenagem').onclick = abrirQuadro;

  // arrastar pela alça (⋮⋮) para mudar a ordem; vale com mouse e com toque
  let arr = null;
  grade.addEventListener('pointerdown', ev => {
    const alca = ev.target.closest('.gf-alca'); if (!alca || ev.button > 0) return;
    arr = { card: alca.closest('.gf-card'), pid: ev.pointerId, x0: ev.clientX, y0: ev.clientY, on: false };
    ev.preventDefault();
  });
  window.addEventListener('pointermove', ev => {
    if (!arr || ev.pointerId !== arr.pid) return;
    if (!arr.on) { if (Math.hypot(ev.clientX - arr.x0, ev.clientY - arr.y0) < 5) return; arr.on = true; arr.card.classList.add('arrastando'); document.body.classList.add('arrastando-gf'); }
    if (ev.clientY < 70) scrollBy(0, -12); else if (ev.clientY > innerHeight - 70) scrollBy(0, 12);
    const alvo = document.elementFromPoint(ev.clientX, ev.clientY);
    const c = alvo && alvo.closest('.gf-card');
    if (!c || c === arr.card || c.parentNode !== grade) return;
    const fs = [...grade.children];
    if (fs.indexOf(arr.card) < fs.indexOf(c)) c.after(arr.card); else c.before(arr.card);   // o cartão vai trocando de lugar enquanto você arrasta
  });
  const soltar = ev => {
    if (!arr || ev.pointerId !== arr.pid) return;
    const fim = arr; arr = null; document.body.classList.remove('arrastando-gf'); fim.card.classList.remove('arrastando');
    if (!fim.on) return;
    const ordem = [...grade.children].map(c => c.dataset.id).filter(Boolean), novos = ordem.map(id => graficos.find(g => g.id === id));
    let k = 0; graficos.forEach((g, i) => { if (ordem.includes(g.id)) graficos[i] = novos[k++]; });     // os desligados ficam onde estavam
    persistir(); renderizarTudo();
  };
  window.addEventListener('pointerup', soltar); window.addEventListener('pointercancel', soltar);

  return {
    raiz,
    iniciar() {
      renderizarTudo(); carregar();
      // "no nível": o quadro fica nítido quando o topo dele passa de ~55% da altura da tela
      if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => raiz.classList.toggle('em-foco', en.isIntersecting), { rootMargin: '0px 0px -45% 0px' }).observe(raiz);
      else raiz.classList.add('em-foco');
    },
    aparecer() { renderizarTudo(); carregar(); }
  };
});