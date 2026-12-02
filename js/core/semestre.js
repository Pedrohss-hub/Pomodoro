/* Semestre: as disciplinas que você cursa AGORA, com horários, notas e presença. É a base dos containers "horario" e "notas"
   (js/containers/horario.js e notas.js): os dois leem e gravam aqui, então a disciplina é cadastrada uma vez só.
   Nada do seu curso fica escrito no código: nomes, horários, pesos e regras vêm do que você digita.

   Guardado no Armazém (js/core/armazem.js), chave "semestre": no navegador e, se a sincronização estiver ligada, no Sheets.
   Formato:
     { regras: { media: 5, presenca: 70, max: 10 },        // média mínima, presença mínima (%) e nota máxima
       disciplinas: [ { id, nome, codigo, cor,             // cor: '' = automática
           horarios:   [ { dia: 0-6 (0 = domingo), ini: 'HH:mm', fim: 'HH:mm', local } ],
           avaliacoes: [ { id, nome, peso, nota } ],       // nota: '' = ainda não saiu; peso: número (> 0)
           requisitos: [ { id, nome, feito } ],            // coisas que precisam ser cumpridas (entregar trabalho, etc.), sem nota
           aulas, faltas } ] }                             // aulas previstas no semestre e faltas até agora (0 = não controlar)

   Como usar:
     Semestre.dados()                      os dados de agora (objeto vivo; depois de mudar, chame Semestre.salvar())
     Semestre.salvar()                     grava e avisa a página toda (evento 'semestre-mudou')
     Semestre.nova(nome) / achar(id) / apagar(id)
     Semestre.cor(d)                       a cor da disciplina (a escolhida ou uma automática)
     Semestre.calcular(d)                  { media, lancado, total, precisa, situacao, presenca: {...}, pendentes }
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
    o.disciplinas = (Array.isArray(o.disciplinas) ? o.disciplinas : []).map(d => Object.assign({
      id: novoId(), nome: '', codigo: '', cor: '', horarios: [], avaliacoes: [], requisitos: [], aulas: 0, faltas: 0
    }, d));
    return o;
  }
  let D = normalizar(Armazem.obter(CHAVE, null));
  // chegou uma versão mais nova de outro aparelho: troca aqui dentro e avisa os containers
  Armazem.usar(CHAVE, () => { D = normalizar(Armazem.obter(CHAVE, null)); Util.avisar('semestre-mudou'); });

  const dados = () => D;
  const salvar = () => { Armazem.guardar(CHAVE, D); Util.avisar('semestre-mudou'); };
  const achar = id => D.disciplinas.find(d => d.id === id);
  const nova = nome => {
    const d = normalizar({ disciplinas: [{ nome: nome || '' }] }).disciplinas[0];
    D.disciplinas.push(d); return d;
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

  /* Média ponderada só com as notas que já saíram; "precisa" = média que falta tirar nas avaliações restantes para chegar à mínima. */
  function calcular(d) {
    const r = D.regras, itens = d.avaliacoes.map(a => ({ peso: numero(a.peso) > 0 ? numero(a.peso) : 1, nota: a.nota === '' || a.nota == null ? null : numero(a.nota) }));
    const lanc = itens.filter(i => i.nota != null);
    const pesoL = lanc.reduce((s, i) => s + i.peso, 0), pesoT = itens.reduce((s, i) => s + i.peso, 0);
    const pontos = lanc.reduce((s, i) => s + i.nota * i.peso, 0);
    const media = pesoL ? pontos / pesoL : null;
    let precisa = null, situacao = itens.length ? (lanc.length ? 'andamento' : 'sem-notas') : 'vazio';
    if (pesoT > pesoL && itens.length) {
      precisa = (r.media * pesoT - pontos) / (pesoT - pesoL);
      if (precisa <= 0) situacao = 'garantida'; else if (precisa > r.max) situacao = 'impossivel'; else if (lanc.length) situacao = 'andamento';
    } else if (pesoL && pesoL >= pesoT && itens.length) situacao = media >= r.media ? 'garantida' : 'impossivel';   // tudo lançado: média final
    const pend = d.requisitos.filter(x => !x.feito).length;
    const aulas = Math.max(0, parseInt(d.aulas) || 0), faltas = Math.max(0, parseInt(d.faltas) || 0);
    const permitidas = aulas ? Math.floor(aulas * (100 - r.presenca) / 100) : null;
    return { media, lancado: pesoL, total: pesoT, precisa, situacao, pendentes: pend,
      presenca: { controla: aulas > 0, aulas, faltas, permitidas, restam: permitidas == null ? null : permitidas - faltas, ok: permitidas == null ? true : faltas <= permitidas } };
  }

  return { dados, salvar, achar, nova, apagar, novoItem, cor, calcular, minutos, hora, formatar, numero };
})();