/* Vínculo: o Planejador de grade é a ÚNICA lista de disciplinas. Horário, Notas e Conteúdo mostram as que estão no período
   de cada semestre (o atual = "Período atual" do planejador). Os horários, avaliações e tópicos continuam guardados em Semestre,
   ligados à disciplina do planejador por "gid". Nada é apagado: o que sai do período só fica escondido.
   Aqui nunca se grava sozinho (um aparelho novo não pode passar por cima do Sheets): só quando você muda algo.
   Carregue depois de grade.js e semestre.js e antes de grade-medias.js e dos containers. */
const Vinculo = (() => {
  const G = window.Grade, h = Util.h;
  const limpo = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
  const disc = id => G.lista().find(d => d.id === id);
  const semestre = id => Semestre.semestres().find(x => x.id === id);

  function sincronizar() {
    const D = Semestre.dados(), sems = D.semestres;
    // 1) o que você já tinha cadastrado é ligado pelo código ou pelo nome
    D.disciplinas.forEach(s => {
      if (s.gid && disc(s.gid)) return;
      const d = G.lista().find(x => x.codigo && limpo(x.codigo) === limpo(s.codigo))
        || G.lista().find(x => x.nome && limpo(x.nome) === limpo(s.nome));
      if (d) { s.gid = d.id; s.per = d.periodo; }
    });
    // período de cada semestre: o atual segue o planejador; os outros usam o que você escolheu ou o das disciplinas que você cadastrou neles
    sems.forEach(sm => {
      if (sm.id === D.vigente) { sm.periodo = G.atual(); return; }
      if (sm.fixo) return;
      const cont = {};
      D.disciplinas.filter(s => s.sem === sm.id && s.gid && s.per && s.per !== G.atual() && !String(s.id).startsWith('g-'))
        .forEach(s => { cont[s.per] = (cont[s.per] || 0) + 1; });
      const mais = Object.keys(cont).sort((x, y) => cont[y] - cont[x])[0];
      if (mais) sm.periodo = Number(mais);
      else if (!sm.periodo) sm.periodo = Math.max(G.atual(), ...sems.map(x => x.periodo || 0)) + 1;
    });
    // 2) cada disciplina do período ganha a sua ficha (ou reaproveita a que ficou para trás quando mudou de período)
    sems.forEach(sm => G.lista().filter(d => d.periodo === sm.periodo).forEach(d => {
      const minhas = D.disciplinas.filter(s => s.gid === d.id);
      let s = minhas.find(x => x.per === d.periodo)
        || minhas.find(x => !(d.reprov || []).some(r => r.p === x.per));
      if (!s) {
        s = Semestre.nova(d.nome || d.codigo, sm.id);
        Object.assign(s, { id: 'g-' + d.id + '-' + d.periodo, gid: d.id });
      }
      Object.assign(s, { sem: sm.id, per: d.periodo, nome: d.nome || s.nome, codigo: d.codigo || s.codigo });
    }));
  }

  const rotulo = sm => (sm.id === Semestre.vigente() ? 'Semestre atual' : sm.nome) + ' · ' + sm.periodo + 'º período';
  // troca o período que um semestre planejado mostra (as fichas do período antigo ficam guardadas)
  function definirPeriodo(semId, p) {
    Object.assign(semestre(semId), { periodo: p, fixo: true });
    sincronizar(); Semestre.salvar();
  }

  Semestre.filtrar(s => {
    const d = s.gid && disc(s.gid);
    if (!d) return true;                                             // sem par no planejador: continua aparecendo
    const sm = semestre(s.sem);
    return !!sm && d.periodo === sm.periodo && s.per === d.periodo;
  });

  // nota parcial (ou final) calculada pelas avaliações de uma disciplina do planejador
  function parcial(d) {
    const s = Semestre.dados().disciplinas.find(x => x.gid === d.id && x.per === d.periodo);
    if (!s || d.periodo == null) return null;
    const k = Semestre.calcular(s), m = k.rec.depois != null ? k.rec.depois : k.media;
    return m == null ? null : { n: Math.round(m * 10) / 10, rf: k.presenca.controla && !k.presenca.ok, completa: k.completa };
  }

  // grava a média das avaliações como nota final no planejador
  function lancar(s) {
    const d = disc(s.gid), x = d && parcial(d);
    if (!x) return;
    Object.assign(d, { nota: x.n, rf: x.rf, feita: x.n >= 5 && !x.rf }); G.salvar();
  }

  /* ---------- "+ Disciplina": escolher no planejador ---------- */
  const dlg = Util.dialogo('dlg-vin', `
    <div class="dlg-corpo">
      <div class="dlg-topo"><h2>Adicionar disciplina</h2><button type="button" class="fechar">Fechar</button></div>
      <p class="dica vin-onde"></p>
      <input type="text" class="vin-busca" placeholder="Buscar código ou nome" aria-label="Buscar disciplina" autocomplete="off">
      <div class="vin-lista"></div>
    </div>`);
  const q = s => dlg.querySelector(s);
  let periodo = null;
  function listar() {
    const t = q('.vin-busca').value.trim(), alvo = limpo(t);
    const achadas = G.lista().filter(d => !d.feita && d.periodo !== periodo && limpo(d.codigo + ' ' + d.nome).includes(alvo));
    q('.vin-lista').replaceChildren(...achadas.map(d => {
      const b = h('button', 'vin-item'); b.type = 'button';
      b.append(h('b', null, d.codigo), h('span', null, d.nome || '(sem nome)'), h('small', null, d.periodo ? 'no ' + d.periodo + 'º' : ''));
      b.onclick = () => { dlg.close(); d.periodo = periodo; G.salvar(); };
      return b;
    }));
    if (t) {
      const b = h('button', 'vin-item nova', 'Criar “' + t + '” no planejador'); b.type = 'button';
      b.onclick = () => { dlg.close(); G.nova(t, periodo); };
      q('.vin-lista').append(b);
    }
  }
  q('.vin-busca').oninput = listar;
  function escolher(semId) {
    sincronizar();
    periodo = semestre(semId).periodo;
    q('.vin-onde').textContent = 'Ela entra no ' + periodo + 'º período do planejador.';
    q('.vin-busca').value = ''; listar(); dlg.showModal(); q('.vin-busca').focus();
  }

  document.addEventListener('semestre-mudou', () => { sincronizar(); G.quadro(); });
  document.addEventListener('grade-mudou', () => { sincronizar(); Util.avisar('semestre-mudou'); });
  sincronizar();

  return { sincronizar, rotulo, definirPeriodo, parcial, lancar, escolher };
})();
window.Vinculo = Vinculo;
window.Grade.quadro();