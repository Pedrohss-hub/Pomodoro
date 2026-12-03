/* Semestre: as disciplinas que você cursa AGORA, com horários, notas e presença. É a base dos containers "horario" e "notas"
   (js/containers/horario.js e notas.js): os dois leem e gravam aqui, então a disciplina é cadastrada uma vez só.
   Nada do seu curso fica escrito no código: nomes, horários, pesos e regras vêm do que você digita.

   Guardado no Armazém (js/core/armazem.js), chave "semestre": no navegador e, se a sincronização estiver ligada, no Sheets.
   Formato:
     { regras: { media: 5, presenca: 70, max: 10 },        // média mínima, presença mínima (%) e nota máxima
       semestres: [ { id, nome } ], vigente: id,            // semestre atual e planos futuros (o container "horario" alterna entre eles)
       disciplinas: [ { id, sem, nome, codigo, cor,         // sem: id do semestre; cor: '' = automática
           horarios:   [ { dia: 0-6 (0 = domingo), ini: 'HH:mm', fim: 'HH:mm', local } ],
           avaliacoes: [ { id, nome, peso, nota } ],       // nota: '' = ainda não saiu; peso: número (> 0)
           medias:     [ { id, nome, op, entradas, se, senao } ],   // médias calculadas (opcional; ver "a conta da média" abaixo)
           final: '',                                       // id da média que vale como final ('' = a última)
           requisitos: [ { id, nome, feito } ],            // coisas que precisam ser cumpridas (entregar trabalho, etc.), sem nota
           aulas, faltas } ] }                             // aulas previstas no semestre e faltas até agora (0 = não controlar)

   Como usar:
     Semestre.dados()                      os dados de agora (objeto vivo; depois de mudar, chame Semestre.salvar())
     Semestre.salvar()                     grava e avisa a página toda (evento 'semestre-mudou')
     Semestre.nova(nome) / achar(id) / apagar(id)
     Semestre.cor(d)                       a cor da disciplina (a escolhida ou uma automática)
     Semestre.calcular(d)                  { media, valores, completa, precisa, situacao, presenca: {...}, pendentes }
     Semestre.minutos('08:30') / hora(510) conversões
     Semestre.formatar(6.5)                número no idioma do navegador
   Carregue depois de armazem.js e util.js, antes dos arquivos de js/containers/. */
const Semestre = (() => {
  const CHAVE = 'semestre';
  const PALETA = [210, 150, 25, 285, 345, 175, 50, 250];            // matizes (HSL) das cores automáticas
  const novoId = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const numero = v => { const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };

  // completa o que faltar (dados de versões antigas ou digitados à mão no Sheets)
  function normalizar(s) {
    const o = (s && typeof s === 'object') ? s : {};
    o.regras = Object.assign({ media: 5, presenca: 70, max: 10 }, o.regras);
    if (!Array.isArray(o.semestres) || !o.semestres.length) o.semestres = [{ id: 'atual', nome: 'Semestre atual' }];
    if (!o.semestres.some(x => x.id === o.vigente)) o.vigente = o.semestres[0].id;
    o.disciplinas = (Array.isArray(o.disciplinas) ? o.disciplinas : []).map(d => Object.assign({
      id: novoId(), nome: '', codigo: '', cor: '', horarios: [], avaliacoes: [], medias: [], final: '', requisitos: [], aulas: 0, faltas: 0
    }, d));
    o.disciplinas.forEach(d => { if (!o.semestres.some(x => x.id === d.sem)) d.sem = o.vigente; });   // sem semestre = o atual
    return o;
  }
  let D = normalizar(Armazem.obter(CHAVE, null));
  // chegou uma versão mais nova de outro aparelho: troca aqui dentro e avisa os containers
  Armazem.usar(CHAVE, () => { D = normalizar(Armazem.obter(CHAVE, null)); Util.avisar('semestre-mudou'); });

  const dados = () => D;
  const salvar = () => { Armazem.guardar(CHAVE, D); Util.avisar('semestre-mudou'); };
  const achar = id => D.disciplinas.find(d => d.id === id);
  const nova = (nome, sem) => {
    const d = normalizar({ disciplinas: [{ nome: nome || '' }] }).disciplinas[0];
    d.sem = D.semestres.some(x => x.id === sem) ? sem : D.vigente;
    D.disciplinas.push(d); return d;
  };
  /* Semestres: um é o VIGENTE (o que você está cursando: é o que o container "notas" mostra); os outros são planos futuros
     (ou passados), só com horários. "Tornar atual" troca o vigente quando o novo semestre começar. */
  const semestres = () => D.semestres;
  const vigente = () => D.vigente;
  const doSemestre = id => D.disciplinas.filter(d => d.sem === id);
  const novoSemestre = nome => { const s = { id: novoId(), nome: nome || 'Próximo semestre' }; D.semestres.push(s); return s; };
  const tornarVigente = id => { if (D.semestres.some(x => x.id === id)) D.vigente = id; };
  const apagarSemestre = id => {                                  // nunca apaga o vigente nem o último que sobra
    if (id === D.vigente || D.semestres.length < 2) return false;
    D.semestres = D.semestres.filter(x => x.id !== id); D.disciplinas = D.disciplinas.filter(d => d.sem !== id); return true;
  };
  const apagar = id => { D.disciplinas = D.disciplinas.filter(d => d.id !== id); };
  const novoItem = () => novoId();

  const cor = d => {
    if (d.cor) return d.cor;
    const i = Math.max(0, D.disciplinas.indexOf(d));
    return 'hsl(' + PALETA[i % PALETA.length] + ' 55% 45%)';
  };

  const minutos = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '')); return m ? +m[1] * 60 + +m[2] : null; };
  const p2 = n => String(n).padStart(2, '0');
  const hora = m => p2(Math.floor(m / 60)) + ':' + p2(m % 60);
  const formatar = n => (n == null ? '—' : n.toLocaleString(undefined, { maximumFractionDigits: 2 }));

  /* ---------- a conta da média ----------
     Sem "medias": a média final é a média ponderada das avaliações (peso de cada uma).
     Com "medias": cada média calculada junta avaliações e médias ANTERIORES da lista (nunca as seguintes, então não há ciclo):
       { id, nome, op: 'media' | 'min' | 'max' | 'soma', entradas: [{ ref, peso }],
         se: { refs: [ids], min }  (opcional) só vale se TODAS as refs forem >= min (min vazio = média mínima das regras),
         senao: { op, entradas }    o que usar quando a condição não vale }
     A média final é a escolhida em d.final (vazio = a última da lista).
     Notas que ainda não saíram são ignoradas (média parcial); uma condição sem todas as notas conhecidas conta como "não vale". */
  const pesoDe = p => { const n = numero(p); return n != null && n > 0 ? n : 1; };
  const notaDe = a => (a.nota === '' || a.nota == null ? null : numero(a.nota));
  function aplicar(op, entradas, v) {
    const xs = (entradas || []).map(e => ({ x: v[e.ref], p: pesoDe(e.peso) })).filter(e => e.x != null);
    if (!xs.length) return null;
    if (op === 'min') return Math.min(...xs.map(e => e.x));
    if (op === 'max') return Math.max(...xs.map(e => e.x));
    if (op === 'soma') return xs.reduce((s, e) => s + e.x * e.p, 0);
    return xs.reduce((s, e) => s + e.x * e.p, 0) / xs.reduce((s, e) => s + e.p, 0);
  }
  // valores de todos os itens; "falta" = valor a usar nas notas que ainda não saíram (null = ignorar)
  function valores(d, falta) {
    const v = {}, lim = D.regras.media;
    d.avaliacoes.forEach(a => { const n = notaDe(a); v[a.id] = n != null ? n : falta; });
    if (!d.medias.length) { v.__final = aplicar('media', d.avaliacoes.map(a => ({ ref: a.id, peso: a.peso })), v); return v; }
    d.medias.forEach(m => {
      const refs = (m.se && m.se.refs) || [], minimo = m.se && numero(m.se.min) != null ? numero(m.se.min) : lim;
      const vale = !refs.length || refs.every(r => v[r] != null && v[r] >= minimo);
      v[m.id] = vale ? aplicar(m.op, m.entradas, v) : aplicar((m.senao && m.senao.op) || 'min', m.senao && m.senao.entradas, v);
    });
    const fin = d.medias.find(m => m.id === d.final) || d.medias[d.medias.length - 1];
    v.__final = v[fin.id];
    return v;
  }
  function calcular(d) {
    const r = D.regras, parcial = valores(d, null), media = parcial.__final;
    const pend = d.requisitos.filter(x => !x.feito).length;
    const faltam = d.avaliacoes.filter(a => notaDe(a) == null).length, completa = d.avaliacoes.length > 0 && !faltam;
    const f = x => valores(d, x).__final;
    let precisa = null, situacao = d.avaliacoes.length ? (faltam < d.avaliacoes.length ? 'andamento' : 'sem-notas') : 'vazio';
    if (d.avaliacoes.length) {
      if (f(r.max) == null) situacao = 'sem-formula';                           // a média não usa nenhuma avaliação
      else if (completa) situacao = media >= r.media ? 'garantida' : 'impossivel';
      else if (f(0) >= r.media) situacao = 'garantida';
      else if (f(r.max) < r.media) situacao = 'impossivel';
      else { let a = 0, b = r.max; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (f(m) >= r.media) b = m; else a = m; } precisa = Math.ceil(b * 100 - 1e-6) / 100; }
      if (situacao === 'impossivel' && !completa) precisa = null;
    }
    const aulas = Math.max(0, parseInt(d.aulas) || 0), faltas = Math.max(0, parseInt(d.faltas) || 0);
    const permitidas = aulas ? Math.floor(aulas * (100 - r.presenca) / 100) : null;
    return { media, valores: parcial, completa, precisa, situacao, pendentes: pend,
      presenca: { controla: aulas > 0, aulas, faltas, permitidas, restam: permitidas == null ? null : permitidas - faltas, ok: permitidas == null ? true : faltas <= permitidas } };
  }

  return { dados, salvar, achar, nova, apagar, semestres, vigente, doSemestre, novoSemestre, tornarVigente, apagarSemestre, novoItem, cor, calcular, minutos, hora, formatar, numero };
})();