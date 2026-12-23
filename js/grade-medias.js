/* Desempenho acadêmico (aba Grade): médias ponderadas da USP, por créditos (aula + trabalho).
   Suja = tudo que foi cursado, com reprovações. Limpa = só aprovações. Normalizada = (suja − média do curso) / desvio + 5 (Res. CoG 5237/05).
   Dados: d.nota, d.rf (reprovada por frequência) e d.reprov [{p,n,rf}] em cada disciplina da grade. */
(() => {
  const G = window.Grade, pl = document.getElementById('pl-resumo');
  if (!G || !pl) return;
  const h = Util.h, raiz = h('section', 'md');
  pl.before(raiz);
  let aberto = null;
  const f = (v, c = 1) => v == null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
  const num = s => { const v = Number(String(s).trim().replace(',', '.')); return String(s).trim() !== '' && v >= 0 ? v : null; };
  const conf = () => Armazem.obter('medias', {});
  const cr = d => d.aula + d.trab;
  const passou = x => !x.rf && x.n >= 5;
  const media = l => { const c = l.reduce((s, x) => s + x.c, 0); return c ? l.reduce((s, x) => s + x.n * x.c, 0) / c : null; };
  const soma = l => l.reduce((s, x) => s + x.c, 0);
  const tentativas = () => G.lista().flatMap(d => (d.reprov || []).map((r, i) => ({ d, i, p: r.p, n: r.n, rf: r.rf, c: cr(d) }))
    .concat(atualDe(d)));
  // a nota final lançada vale; sem ela, entra a parcial calculada pelas avaliações
  function atualDe(d) {
    if (d.periodo == null) return [];
    if (d.nota != null) return [{ d, p: d.periodo, n: d.nota, rf: d.rf, c: cr(d) }];
    const x = Vinculo.parcial(d);
    return x ? [{ d, p: d.periodo, n: x.n, rf: x.rf, c: cr(d), parcial: true }] : [];
  }
  const campo = (k, v, rotulo, salva, max) => {
    const i = h('input', 'md-in'); i.type = 'text'; i.inputMode = 'decimal'; i.dataset.k = k; i.value = v == null ? '' : String(v).replace('.', ','); i.placeholder = '—'; i.setAttribute('aria-label', rotulo);
    i.onchange = () => { const n = num(i.value); if (i.value.trim() && (n == null || n > max)) return avisar('Use um número entre 0 e ' + max + '.'); salva(n); };
    return i;
  };
  const guarda = (k, v) => { Armazem.guardar('medias', Object.assign({}, conf(), { [k]: v })); depois(); };
  const bt = (t, fn) => { const b = h('button', 'mini', t); b.type = 'button'; b.onclick = fn; return b; };
  const depois = () => setTimeout(desenhar);

  function grafico(sems, todas) {
    const NS = 'http://www.w3.org/2000/svg', W = Math.max(320, sems.length * 64), H = 150;
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Média suja por semestre e acumulada');
    const el = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt) e.textContent = txt; s.append(e); };
    const y = v => 125 - v * 11, passo = W / sems.length, x = i => passo * (i + .5);
    el('line', { x1: 0, x2: W, y1: y(5), y2: y(5), class: 'corte' });
    const pts = sems.map((p, i) => {
      const m = media(todas.filter(t => t.p === p));
      el('rect', { x: x(i) - 14, y: y(m), width: 28, height: Math.max(1, m * 11), rx: 6, class: 'barra' });
      el('text', { x: x(i), y: y(m) - 5 }, f(m));
      el('text', { x: x(i), y: 143 }, p + 'º');
      return [x(i), y(media(todas.filter(t => t.p <= p)))];
    });
    el('polyline', { points: pts.join(' '), class: 'linha' }); pts.forEach(([cx, cy]) => el('circle', { cx, cy, r: 3.5 }));
    return s;
  }

  function linha(t) {
    const l = h('div', 'md-disc'), d = t.d, antiga = t.i != null;
    const nome = h('span'); nome.append(h('b', null, d.codigo || d.nome), h('small', null, (antiga ? 'reprovação anterior · ' : '') + (d.nome && d.codigo ? d.nome + ' · ' : '') + (cr(d) ? cr(d) + ' cr' : 'sem créditos: toque no cartão para preencher')));
    l.append(nome);
    if (antiga) l.append(h('span', 'md-num', f(t.n)), bt('✕', () => { d.reprov.splice(t.i, 1); G.salvar(); }));
    else {
      const rf = h('label', 'md-rf'), c = h('input'); c.type = 'checkbox'; c.checked = !!d.rf; c.dataset.k = 'rf' + d.id;
      c.onchange = () => { d.rf = c.checked; d.feita = d.nota != null && !d.rf && d.nota >= 5; G.salvar(); };
      rf.append(c, 'RF'); rf.title = 'Reprovada por frequência';
      l.append(rf, campo('n' + d.id, d.nota, 'Nota final de ' + (d.codigo || d.nome), n => { d.nota = n; d.feita = n != null && !d.rf && n >= 5; G.salvar(); }, 10));
      if (d.nota != null && (d.rf || d.nota < 5)) l.append(bt('Cursar de novo', () => {
        (d.reprov = d.reprov || []).push({ p: d.periodo, n: d.nota, rf: !!d.rf }); d.nota = null; d.rf = false; d.periodo = null; G.salvar();
        avisar('Reprovação guardada. A disciplina voltou para “Sem período”.');
      }));
    }
    return l;
  }

  // Liga o semestre de "Notas e média" à grade (pelo código ou nome): média parcial, projeção e lançamento no histórico
  function andamento(todas) {
    const lista = Semestre.doSemestre(Semestre.vigente()).filter(s => s.avaliacoes.length || !s.gid);
    if (!lista.length) return null;
    const limpo = s => String(s || '').trim().toUpperCase(), box = h('div', 'md-agora');
    box.append(h('h3', null, 'Semestre em andamento'));
    lista.forEach(s => {
      const k = Semestre.calcular(s), m = k.rec.depois != null ? k.rec.depois : k.media;
      const d = G.lista().find(x => x.id === s.gid);
      const l = h('div', 'md-disc'), nome = h('span'); nome.append(h('b', null, s.nome || s.codigo || '(sem nome)'), h('small', null, d ? (d.codigo || d.nome) + ' · ' + cr(d) + ' cr' : 'não vinculada à grade'));
      l.append(nome, h('span', 'md-media', f(m)));
      if (!d) {
        const sel = h('select'); sel.setAttribute('aria-label', 'Vincular à grade'); sel.append(new Option('Vincular…', ''));
        G.lista().filter(x => x.codigo && !x.feita).forEach(x => sel.append(new Option(x.codigo + (x.nome ? ' · ' + x.nome : ''), x.codigo)));
        sel.onchange = () => { s.codigo = sel.value; Semestre.salvar(); }; l.append(sel);
      } else if (d.nota != null) l.append(h('small', null, 'lançada: ' + f(d.nota)));
      else if (m != null) {
        const n = Math.round(m * 10) / 10, rf = k.presenca.controla && !k.presenca.ok;
        l.append(bt('Lançar como final', () => { d.periodo = d.periodo == null ? G.atual() : d.periodo; d.nota = n; d.rf = rf; d.feita = n >= 5 && !rf; G.salvar(); }));
      }
      box.append(l);
    });
    return box;
  }

  function desenhar() {
    const foco = raiz.contains(document.activeElement) && document.activeElement.dataset.k;
    const todas = tentativas().filter(t => t.c > 0), ok = todas.filter(passou), c = conf();
    const fechadas = todas.filter(t => !t.parcial), nParc = todas.length - fechadas.length;
    const suja = media(todas), limpa = media(ok), norm = suja != null && c.media != null && c.desvio > 0 ? (suja - c.media) / c.desvio + 5 : null;
    raiz.replaceChildren(h('h2', null, 'Desempenho acadêmico'));
    const topo = h('div', 'md-topo');
    [['Média suja', suja, 1, nParc ? 'inclui ' + nParc + ' parcial(is)' : 'com reprovações', 'principal'], ['Média limpa', limpa, 1, 'só aprovações'], ['Normalizada', norm, 2, norm == null ? 'preencha os dados do curso' : '5,00 = média do curso']].forEach(([t, v, casas, s, cls]) => {
      const e = h('div', 'md-kpi ' + (cls || '')); e.append(h('span', null, t), h('b', null, f(v, casas)), h('small', null, s)); topo.append(e);
    });
    raiz.append(topo);
    const fatos = h('p', 'md-fatos'), tot = soma(fechadas);
    fatos.textContent = tot ? `${soma(fechadas.filter(passou))} de ${tot} créditos aprovados (${f(soma(fechadas.filter(passou)) / tot * 100, 0)}%) · ${fechadas.length - fechadas.filter(passou).length} reprovação(ões)` : 'Lance notas nas avaliações ou nos semestres abaixo para calcular as médias.';
    raiz.append(fatos);
    const curso = h('div', 'md-linha');
    [['media', 'Média do curso', 10], ['desvio', 'Desvio padrão do curso', 10]].forEach(([k, t, max]) => { const l = h('label'); l.append(t, campo(k, c[k], t, v => guarda(k, v), max)); curso.append(l); });
    raiz.append(curso);

    const sems = [...new Set(todas.map(t => t.p))].sort((a, b) => a - b);
    if (sems.length) { const g = h('div', 'md-graf'); g.append(grafico(sems, todas), h('small', null, 'Barras: média suja do semestre · Linha: acumulada · Tracejado: nota 5')); raiz.append(g); }

    const agora = andamento(todas); if (agora) raiz.append(agora);
    const atual = G.atual(), lista = h('div', 'md-sems');
    const pers = [...new Set(G.lista().filter(d => d.periodo != null && d.periodo <= atual).map(d => d.periodo).concat(todas.map(t => t.p)))].sort((a, b) => b - a);
    if (aberto == null) aberto = pers[0] || 0;
    pers.forEach(p => {
      const doSem = todas.filter(t => t.p === p), det = h('details', 'md-sem'); det.open = aberto === p;
      const s = h('summary'); s.append(h('strong', null, p + 'º período'), h('span', null, 'suja ' + f(media(doSem))), h('span', null, 'limpa ' + f(media(doSem.filter(passou)))), h('small', null, soma(doSem) + ' cr'));
      s.onclick = e => { e.preventDefault(); aberto = aberto === p ? 0 : p; desenhar(); };
      det.append(s);
      G.lista().filter(d => d.periodo === p).forEach(d => det.append(linha({ d })));
      todas.filter(t => t.p === p && t.i != null).forEach(t => det.append(linha(t)));
      lista.append(det);
    });
    raiz.append(lista);

    // simulador: quanto preciso nos créditos do período atual para chegar à média desejada
    const faltam = G.lista().filter(d => d.periodo === atual && d.nota == null).reduce((s, d) => s + cr(d), 0);
    const sim = h('div', 'md-sim'), l = h('label'); l.append('Quero média suja ', campo('alvo', c.alvo, 'Média desejada', v => guarda('alvo', v), 10)); sim.append(l);
    if (c.alvo != null) {
      const x = faltam ? (c.alvo * (tot + faltam) - (media(fechadas) || 0) * tot) / faltam : null;
      sim.append(h('p', null, x == null ? `Sem créditos pendentes no ${atual}º período.` : x > 10 ? `Não dá só neste semestre: seria preciso ${f(x)}.` : x <= 0 ? 'Já está garantida neste semestre.' : `Tire em média ${f(x)} nos ${faltam} créditos do ${atual}º período.`));
    }
    raiz.append(sim);
    if (foco) { const e = raiz.querySelector(`[data-k="${CSS.escape(foco)}"]`); if (e) e.focus(); }
  }
  document.addEventListener('grade-mudou', depois);
  document.addEventListener('semestre-mudou', depois);
  desenhar();
})();