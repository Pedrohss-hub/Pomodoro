/* Desenho: gráficos em SVG (barras, barras agrupadas, empilhadas, linhas e rosca) para dados em dinheiro ou números. Sem biblioteca.
   Ajusta-se sozinho à largura do bloco (celular incluso): refaz o desenho quando a largura muda.

   Como usar:
     const g = Desenho.grafico({
       tipo: 'barras' | 'agrupadas' | 'empilhadas' | 'linhas' | 'rosca',
       rotulos: ['Jan', 'Fev', …],                         // eixo X (ou as fatias da rosca)
       series: [ { nome: 'Entrada', valores: [10, null, 30], cor: '#1d7a55', cores: ['#…', …] (uma cor por barra/fatia; vale mais que `cor`) } ],
       formato: 'moeda' | 'numero' | 'percentual',          // moeda: js/core/moeda.js (a moeda escolhida); percentual: 0,25 = 25%
       valores: true,                                       // valor escrito em cada barra/ponto (some sozinho onde não cabe; a dica sempre mostra)
       titulo: 'Gasto por categoria'                        // só para o texto de acessibilidade
     });
     container.append(g.el);                                // g.el é um <div class="dg">; g.atualizar(novosDados) redesenha
   Cuidados: rótulo comprido do eixo X é inclinado e abreviado; valor que não cabe na barra não é escrito (evita um texto por cima do outro);
   os números levam a classe .valor (o botão "ocultar valores" os borra); cada barra tem <title> com rótulo, série e valor.
   Cores: a paleta abaixo, ou a cor que você passar. Estilo: css/financeiro.css (classes dg-*). Carregue depois de moeda.js. */
const Desenho = (() => {
  const h = Util.h, NS = 'http://www.w3.org/2000/svg';
  const PALETA = ['#4B3BFF', '#E08A00', '#1d7a55', '#B3261E', '#7B3FA0', '#0F7B8A', '#8A6D00', '#5B6B7A'];
  const S = (tag, attrs, texto) => { const e = document.createElementNS(NS, tag); Object.entries(attrs || {}).forEach(([k, v]) => { if (v != null) e.setAttribute(k, v); }); if (texto != null) e.textContent = texto; return e; };
  const fNum = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }), fNumC = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
  const fPct = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
  const fmt = (v, formato, compacto) => v == null || !Number.isFinite(v) ? '–'
    : formato === 'moeda' && typeof Moeda !== 'undefined' ? Moeda.formatar(v, { compacto: !!compacto })
      : formato === 'percentual' ? fPct.format(v) : (compacto ? fNumC : fNum).format(v);
  const largTexto = (t, tam) => String(t).length * tam * 0.58;                      // largura aproximada de um texto, sem medir no DOM
  const corte = (t, max) => { t = String(t == null ? '' : t); return t.length > max ? t.slice(0, max - 1) + '…' : t; };

  // marcas "bonitas" do eixo Y: de `min` a `max` em passos de 1, 2 ou 5 × 10^k
  function marcas(min, max, n) {
    const faixa = (max - min) || 1, bruto = faixa / n, mag = Math.pow(10, Math.floor(Math.log10(bruto))), r = bruto / mag;
    const passo = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * mag, lo = Math.floor(min / passo + 1e-9) * passo, hi = Math.ceil(max / passo - 1e-9) * passo, m = [];
    for (let v = lo; v <= hi + passo / 2; v += passo) m.push(Math.abs(v) < passo / 1e6 ? 0 : v);
    return { lo, hi, m };
  }
  const corFatia = (s, i) => (s.cores && s.cores[i]) || PALETA[i % PALETA.length];          // rosca: cada fatia uma cor
  const corDe = (s, k, i) => (s.cores && s.cores[i]) || s.cor || PALETA[k % PALETA.length];

  function cartesiano(d, W) {
    const n = d.rotulos.length, ns = d.series.length, emp = d.tipo === 'empilhadas', linhas = d.tipo === 'linhas', FS = 11;
    let min = 0, max = 0;
    for (let i = 0; i < n; i++) {
      if (emp) { let pos = 0, neg = 0; d.series.forEach(s => { const v = s.valores[i]; if (v > 0) pos += v; else if (v < 0) neg += v; }); max = Math.max(max, pos); min = Math.min(min, neg); }
      else d.series.forEach(s => { const v = s.valores[i]; if (v != null && Number.isFinite(v)) { max = Math.max(max, v); min = Math.min(min, v); } });
    }
    if (max === min) max = min + 1;
    const { lo, hi, m } = marcas(min, max, 4);
    const eixoTxt = m.map(v => fmt(v, d.formato, true)), esq = Math.min(90, Math.max(...eixoTxt.map(t => largTexto(t, FS))) + 12), dir = 10;
    const area = W - esq - dir, slot = area / Math.max(1, n);
    const rotulos = d.rotulos.map(r => String(r == null ? '' : r));
    const girar = Math.max(0, ...rotulos.map(r => largTexto(r, FS))) > slot - 4;
    const corteX = girar ? 16 : Math.max(4, Math.floor((slot - 4) / (FS * 0.58)));
    const baixo = girar ? Math.min(78, Math.max(...rotulos.map(r => largTexto(corte(r, corteX), FS))) * 0.64 + 10) : 22;
    const topo = 12 + (ns > 1 ? 24 : 0), plotH = 230, H = topo + plotH + baixo;
    const y = v => topo + (1 - (v - lo) / (hi - lo)) * plotH, y0 = y(0);
    const svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img', 'aria-label': (d.titulo || 'Gráfico') + ': ' + n + ' itens, ' + ns + ' série(s)' });
    // grade e eixo Y
    m.forEach((v, i) => { const yy = y(v); svg.append(S('line', { x1: esq, x2: W - dir, y1: yy, y2: yy, class: v === 0 ? 'dg-zero' : 'dg-grade' }), S('text', { x: esq - 6, y: yy + 4, 'text-anchor': 'end', class: 'dg-eixo valor' }, eixoTxt[i])); });
    // legenda (várias séries)
    if (ns > 1) { let x = esq; d.series.forEach((s, k) => { svg.append(S('rect', { x, y: 4, width: 10, height: 10, rx: 2, fill: corDe(s, k, -1) }), S('text', { x: x + 14, y: 13, class: 'dg-leg' }, s.nome)); x += 14 + largTexto(s.nome, FS) + 14; }); }
    const nomeSerie = s => ns > 1 ? s.nome + ': ' : '';
    const valorTxt = (cx, yy, v, larg, abaixo) => {                              // só escreve o valor se couber na largura disponível
      let t = fmt(v, d.formato, false); if (largTexto(t, 10) > larg) t = fmt(v, d.formato, true);      // não coube inteiro: tenta o formato curto (R$ 2,8 mil)
      if (largTexto(t, 10) > larg) return null;
      return S('text', { x: cx, y: abaixo ? yy + 12 : yy - 4, 'text-anchor': 'middle', class: 'dg-val valor' }, t);
    };
    const pos = new Array(n).fill(0), neg = new Array(n).fill(0), pontos = d.series.map(() => []);
    d.series.forEach((s, k) => {
      for (let i = 0; i < n; i++) {
        const v = s.valores[i]; if (v == null || !Number.isFinite(v)) { pontos[k].push(null); continue; }
        const x0 = esq + i * slot, grupo = slot * (ns > 1 && !emp ? 0.82 : 0.62), gx = x0 + (slot - grupo) / 2, cor = corDe(s, k, i);
        const dica = rotulos[i] + ' · ' + nomeSerie(s) + fmt(v, d.formato, false);
        if (linhas) { const cx = x0 + slot / 2; pontos[k].push([cx, y(v)]); continue; }
        let bw, bx, ya, yb;
        if (emp) { bw = grupo; bx = gx; if (v >= 0) { ya = y(pos[i] + v); yb = y(pos[i]); pos[i] += v; } else { ya = y(neg[i]); yb = y(neg[i] + v); neg[i] += v; } }
        else { bw = ns > 1 ? (grupo - (ns - 1) * 2) / ns : grupo; bx = gx + k * (bw + 2); ya = Math.min(y(v), y0); yb = Math.max(y(v), y0); }
        const r = S('rect', { x: bx, y: ya, width: Math.max(1, bw), height: Math.max(1, yb - ya), rx: 2, fill: cor }); r.append(S('title', null, dica)); svg.append(r);
        if (d.valores && !emp) { const t = valorTxt(bx + bw / 2, v >= 0 ? ya : yb, v, ns > 1 ? bw + 4 : slot - 2, v < 0); if (t) svg.append(t); }
        else if (d.valores && emp && yb - ya > 14) { const t = valorTxt(bx + bw / 2, ya + (yb - ya) / 2 - 2, v, bw + 4, true); if (t) { t.setAttribute('class', 'dg-val dg-dentro valor'); svg.append(t); } }
      }
      if (linhas) {
        const cor = corDe(s, k, -1), seg = pontos[k].filter(Boolean);
        if (seg.length > 1) svg.append(S('polyline', { points: seg.map(p => p[0] + ',' + p[1]).join(' '), fill: 'none', stroke: cor, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
        pontos[k].forEach((p, i) => { if (!p) return; const c = S('circle', { cx: p[0], cy: p[1], r: 3.2, fill: cor }); c.append(S('title', null, rotulos[i] + ' · ' + nomeSerie(s) + fmt(s.valores[i], d.formato, false))); svg.append(c);
          if (d.valores) { const t = valorTxt(p[0], p[1] - 2, s.valores[i], slot - 2, false); if (t) svg.append(t); } });
      }
    });
    // rótulos do eixo X (inclinados se não couberem)
    rotulos.forEach((r, i) => {
      const cx = esq + i * slot + slot / 2, txt = corte(r, corteX), base = topo + plotH + 14;
      const t = girar ? S('text', { x: cx, y: base - 2, 'text-anchor': 'end', transform: 'rotate(-40 ' + cx + ' ' + (base - 2) + ')', class: 'dg-eixo' }, txt) : S('text', { x: cx, y: base, 'text-anchor': 'middle', class: 'dg-eixo' }, txt);
      if (txt !== r) t.append(S('title', null, r)); svg.append(t);
    });
    return svg;
  }

  function rosca(d, W) {
    const s = d.series[0] || { valores: [] }, vals = d.rotulos.map((_, i) => Math.max(0, Number(s.valores[i]) || 0)), total = vals.reduce((a, b) => a + b, 0);
    const caixa = h('div', 'dg-rosca');
    if (!(total > 0)) return null;
    const tam = Math.min(W, 240), R = tam / 2 - 4, r = R * 0.6, c = tam / 2;
    const svg = S('svg', { viewBox: '0 0 ' + tam + ' ' + tam, width: tam, height: tam, role: 'img', 'aria-label': (d.titulo || 'Gráfico') + ': ' + d.rotulos.length + ' fatias' });
    const pt = (rr, a) => [c + rr * Math.sin(a), c - rr * Math.cos(a)];
    let ang = 0;
    vals.forEach((v, i) => {
      if (!(v > 0)) return;
      const fim = ang + (v / total) * Math.PI * 2, cheia = v / total > 0.9999, cor = corFatia(s, i);
      const f = cheia ? fim - 0.0001 : fim, [x1, y1] = pt(R, ang), [x2, y2] = pt(R, f), [x3, y3] = pt(r, f), [x4, y4] = pt(r, ang), grande = f - ang > Math.PI ? 1 : 0;
      const p = S('path', { d: 'M' + x1 + ',' + y1 + ' A' + R + ',' + R + ' 0 ' + grande + ' 1 ' + x2 + ',' + y2 + ' L' + x3 + ',' + y3 + ' A' + r + ',' + r + ' 0 ' + grande + ' 0 ' + x4 + ',' + y4 + ' Z', fill: cor });
      p.append(S('title', null, d.rotulos[i] + ': ' + fmt(v, d.formato, false) + ' (' + fPct.format(v / total) + ')')); svg.append(p); ang = fim;
    });
    svg.append(S('text', { x: c, y: c - 2, 'text-anchor': 'middle', class: 'dg-centro-r' }, 'Total'), S('text', { x: c, y: c + 16, 'text-anchor': 'middle', class: 'dg-centro valor' }, fmt(total, d.formato, true)));
    const leg = h('ul', 'dg-legenda');
    vals.forEach((v, i) => {
      if (!(v > 0)) return; const li = h('li'), ponto = h('i'); ponto.style.background = corFatia(s, i);
      const val = h('span', 'valor', fmt(v, d.formato, false)); li.append(ponto, h('span', 'dg-leg-nome', String(d.rotulos[i])), val, h('span', 'dg-leg-pct', fPct.format(v / total))); leg.append(li);
    });
    caixa.append(svg, leg); return caixa;
  }

  function grafico(dados) {
    const el = h('div', 'dg'); let d = dados, ultima = 0;
    const vazio = () => d.rotulos.length === 0 || d.series.length === 0 || d.series.every(s => s.valores.every(v => v == null || !Number.isFinite(v)));
    function desenhar(forcar) {
      const W = Math.max(240, Math.round(el.clientWidth || 360));
      if (!forcar && W === ultima && el.firstChild) return; ultima = W; el.replaceChildren();
      if (vazio()) { el.append(h('p', 'dg-vazio', 'Sem dados para mostrar.')); return; }
      const corpo = d.tipo === 'rosca' ? rosca(d, W) : cartesiano(d, W);
      el.append(corpo || h('p', 'dg-vazio', 'Sem dados para mostrar.'));
    }
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => requestAnimationFrame(() => { if (el.isConnected) desenhar(false); })).observe(el);   // adiado para não girar em laço com o próprio redesenho
    desenhar(true);
    return { el, atualizar(novos) { d = novos; desenhar(true); } };
  }
  return { grafico, PALETA };
})();