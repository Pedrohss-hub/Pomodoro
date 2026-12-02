/* Tipo de container "notas": notas, pesos, média e presença de cada disciplina do semestre.
   As disciplinas vêm de Semestre (js/core/semestre.js), as mesmas do container "horario": cadastre lá (ou aqui, em "+ Disciplina").
   Em cada disciplina:
     - AVALIAÇÕES: nome, peso e nota (deixe a nota vazia enquanto ela não saiu; peso vazio vale 1). A média é ponderada pelos pesos,
       só com as notas que já saíram, e o quadro diz quanto falta tirar nas avaliações restantes para chegar à média mínima
     - REQUISITOS: coisas sem nota que precisam ser cumpridas (entregar um trabalho, apresentar um seminário, assinar a lista...). Marque quando cumprir
     - PRESENÇA: informe as aulas previstas e some as faltas (botões − e +); o quadro mostra quantas faltas ainda pode ter (conforme a presença mínima)
   Regras do semestre (⚙): média mínima, presença mínima em % e nota máxima. Ficam junto das disciplinas, em Semestre.
   Configuração (js/paginas.js ou ⚙ do quadro): { titulo }. Estilos em css/semestre.css. */
Containers.registrar('notas', ctx => {
  const h = Util.h;
  const PADRAO = { titulo: 'Notas e média' };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  const fmt = Semestre.formatar;
  const fechados = new Set();                                      // disciplinas recolhidas (só nesta tela)
  let silencio = false;                                            // true enquanto SOU eu que estou salvando (não redesenha por cima do que você digita)

  const raiz = h('section', 'box not-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="not-titulo"></h2>
      <div class="acoes-topo">
        <button type="button" class="mini not-nova">+ Disciplina</button>
        <button type="button" class="mini not-engrenagem" title="Configurar" aria-label="Configurar">⚙</button></div></div>
    <p class="dica not-vazio" hidden>Nenhuma disciplina ainda. Cadastre em “+ Disciplina” (ou no quadro de horários) e lance aqui as notas e os pesos.</p>
    <div class="not-lista"></div>`;
  const q = s => raiz.querySelector(s);

  const salvar = () => { silencio = true; try { Semestre.salvar(); } finally { silencio = false; } };
  const campo = (valor, cls, rotulo, ph, modo) => {
    const i = h('input', cls); i.type = 'text'; i.value = valor == null ? '' : valor; i.setAttribute('aria-label', rotulo);
    if (ph) i.placeholder = ph; if (modo) i.inputMode = modo; i.autocomplete = 'off';
    return i;
  };
  const botao = (txt, cls, dica) => { const b = h('button', cls, txt); b.type = 'button'; if (dica) { b.title = dica; b.setAttribute('aria-label', dica); } return b; };

  /* ---------- o resumo de uma disciplina (refeito sem recriar os campos que você está digitando) ---------- */
  function resumo(d, card) {
    const r = Semestre.dados().regras, k = Semestre.calcular(d);
    card.querySelector('.not-media').textContent = k.media == null ? '—' : fmt(k.media);
    const sit = card.querySelector('.not-sit');
    const abaixo = k.media != null && k.situacao === 'impossivel' && k.total <= k.lancado;
    sit.className = 'not-sit' + (k.situacao === 'garantida' ? ' ok' : k.situacao === 'impossivel' ? ' alerta' : '');
    sit.textContent = { vazio: 'sem avaliações', 'sem-notas': 'sem notas ainda', andamento: 'em andamento', garantida: 'média garantida', impossivel: abaixo ? 'abaixo da média' : 'média difícil' }[k.situacao];
    let t;
    if (k.situacao === 'vazio') t = 'Adicione as provas e trabalhos com seus pesos.';
    else if (k.situacao === 'garantida') t = k.precisa == null ? 'Média final ' + fmt(k.media) + ' (mínima ' + fmt(r.media) + ').' : 'Com o que já saiu, a média mínima (' + fmt(r.media) + ') está garantida.';
    else if (k.situacao === 'impossivel') t = k.precisa == null ? 'Média final ' + fmt(k.media) + ', abaixo da mínima (' + fmt(r.media) + ').' : 'Precisaria de ' + fmt(k.precisa) + ' nas avaliações restantes (a nota máxima é ' + fmt(r.max) + ').';
    else if (k.precisa != null) t = 'Precisa de ' + fmt(k.precisa) + ' em média nas avaliações que faltam para chegar a ' + fmt(r.media) + '.';
    else t = '';
    card.querySelector('.not-resumo').textContent = t;
    const p = k.presenca, pe = card.querySelector('.not-pres-info');
    pe.className = 'not-pres-info' + (p.ok ? '' : ' alerta');
    pe.textContent = !p.controla ? 'Informe as aulas previstas para controlar a presença.'
      : p.ok ? 'Pode faltar mais ' + p.restam + ' (limite: ' + p.permitidas + ' de ' + p.aulas + ' aulas, presença mínima ' + r.presenca + '%).'
        : 'Passou do limite de faltas (' + p.faltas + ' de ' + p.permitidas + ' permitidas).';
    card.querySelector('.not-faltas').textContent = String(p.faltas);
    const pend = card.querySelector('.not-pend');
    pend.hidden = !k.pendentes; pend.textContent = k.pendentes + (k.pendentes === 1 ? ' pendência' : ' pendências');
  }

  /* ---------- uma disciplina ---------- */
  function cartao(d) {
    const r = Semestre.dados().regras;
    const card = h('article', 'not-card' + (fechados.has(d.id) ? ' fechado' : '')); card.style.setProperty('--cor', Semestre.cor(d)); card.dataset.id = d.id;
    const topo = h('button', 'not-cab'); topo.type = 'button'; topo.setAttribute('aria-expanded', String(!fechados.has(d.id)));
    topo.append(h('i'), h('b', null, d.nome || d.codigo || '(sem nome)'), h('span', 'not-pend'), h('span', 'not-sit'), h('span', 'not-media'));
    topo.onclick = () => { if (fechados.has(d.id)) fechados.delete(d.id); else fechados.add(d.id); card.classList.toggle('fechado'); topo.setAttribute('aria-expanded', String(!fechados.has(d.id))); };
    const corpo = h('div', 'not-corpo');
    corpo.append(h('p', 'not-resumo'));

    // avaliações
    const av = h('div', 'not-tab');
    const cab = h('div', 'not-linha cabeca'); ['Avaliação', 'Peso', 'Nota (de ' + fmt(r.max) + ')', ''].forEach(t => cab.append(h('span', null, t))); av.append(cab);
    const linhaAv = a => {
      const l = h('div', 'not-linha');
      const nome = campo(a.nome, 'n-nome', 'Nome da avaliação', 'ex.: P1, trabalho…');
      const peso = campo(a.peso, 'n-num', 'Peso', '1', 'decimal');
      const nota = campo(a.nota, 'n-num', 'Nota', '—', 'decimal');
      const x = botao('✕', 'mini', 'Tirar esta avaliação');
      nome.onchange = () => { a.nome = nome.value.trim(); salvar(); };
      peso.onchange = () => { const n = Semestre.numero(peso.value); a.peso = n != null && n > 0 ? n : ''; peso.value = a.peso; salvar(); resumo(d, card); };
      nota.onchange = () => { const n = Semestre.numero(nota.value); a.nota = n != null && n >= 0 ? n : ''; nota.value = a.nota; nota.classList.toggle('erro', a.nota !== '' && a.nota > r.max); salvar(); resumo(d, card); };
      x.onclick = () => { d.avaliacoes = d.avaliacoes.filter(k => k !== a); salvar(); montar(); };
      nota.classList.toggle('erro', a.nota !== '' && a.nota > r.max);
      l.append(nome, peso, nota, x); return l;
    };
    d.avaliacoes.forEach(a => av.append(linhaAv(a)));
    const maisAv = botao('+ Avaliação', 'mini', 'Adicionar prova, trabalho ou outra avaliação com nota');
    maisAv.onclick = () => { d.avaliacoes.push({ id: Semestre.novoItem(), nome: '', peso: '', nota: '' }); salvar(); montar(); const i = raiz.querySelector('[data-id="' + d.id + '"] .not-tab .not-linha:last-of-type .n-nome'); if (i) i.focus(); };

    // requisitos (sem nota)
    const rq = h('div', 'not-reqs');
    rq.append(h('span', 'not-sub', 'Precisa cumprir (sem nota)'));
    d.requisitos.forEach(x => {
      const l = h('div', 'not-req' + (x.feito ? ' feito' : ''));
      const chk = h('input'); chk.type = 'checkbox'; chk.checked = !!x.feito; chk.setAttribute('aria-label', 'Cumprido');
      const nome = campo(x.nome, 'n-nome', 'O que precisa cumprir', 'ex.: entregar o trabalho, presença…');
      const del = botao('✕', 'mini', 'Tirar este requisito');
      chk.onchange = () => { x.feito = chk.checked; l.classList.toggle('feito', x.feito); salvar(); resumo(d, card); };
      nome.onchange = () => { x.nome = nome.value.trim(); salvar(); };
      del.onclick = () => { d.requisitos = d.requisitos.filter(k => k !== x); salvar(); montar(); };
      l.append(chk, nome, del); rq.append(l);
    });
    const maisRq = botao('+ Requisito', 'mini', 'Algo que precisa ser cumprido para ser aprovado (trabalho, presença...)');
    maisRq.onclick = () => { d.requisitos.push({ id: Semestre.novoItem(), nome: '', feito: false }); salvar(); montar(); const i = raiz.querySelector('[data-id="' + d.id + '"] .not-req:last-of-type .n-nome'); if (i) i.focus(); };

    // presença
    const pr = h('div', 'not-pres');
    const aulas = campo(d.aulas || '', 'n-num', 'Aulas previstas no semestre', '0', 'numeric');
    const menos = botao('−', 'mini', 'Tirar uma falta'), mais = botao('+', 'mini', 'Marcar uma falta');
    const nfaltas = h('b', 'not-faltas');
    aulas.onchange = () => { d.aulas = Math.max(0, parseInt(aulas.value) || 0); aulas.value = d.aulas || ''; salvar(); resumo(d, card); };
    menos.onclick = () => { d.faltas = Math.max(0, (parseInt(d.faltas) || 0) - 1); salvar(); resumo(d, card); };
    mais.onclick = () => { d.faltas = (parseInt(d.faltas) || 0) + 1; salvar(); resumo(d, card); };
    const l1 = h('div', 'not-pres-linha');
    const lab1 = h('label', null, 'Aulas previstas '); lab1.append(aulas);
    const lab2 = h('span', 'not-faltas-box'); lab2.append('Faltas ', menos, nfaltas, mais);
    l1.append(lab1, lab2);
    pr.append(l1, h('p', 'not-pres-info'));

    const acoes = h('div', 'not-acoes'); acoes.append(maisAv, maisRq);
    corpo.append(av, acoes, rq, pr);
    card.append(topo, corpo);
    resumo(d, card);
    return card;
  }

  function montar() {
    const S = Semestre.dados();
    q('.not-titulo').textContent = c().titulo;
    q('.not-vazio').hidden = S.disciplinas.length > 0;
    q('.not-lista').replaceChildren(...S.disciplinas.map(cartao));
  }

  q('.not-nova').onclick = () => {
    const nome = (prompt('Nome da disciplina:') || '').trim();
    if (!nome) return;
    Semestre.nova(nome); Semestre.salvar();
  };
  document.addEventListener('semestre-mudou', () => { if (!silencio) montar(); });

  /* ---------- ⚙: título e regras do semestre ---------- */
  const regras = () => Semestre.dados().regras;
  const CAMPOS = [
    { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    { chave: 'media', rotulo: 'Média mínima para passar', tipo: 'texto', dica: 'Pode usar vírgula (ex.: 5 ou 6,5).' },
    { chave: 'presenca', rotulo: 'Presença mínima (%)', tipo: 'numero', min: 0, max: 100 },
    { chave: 'max', rotulo: 'Nota máxima', tipo: 'numero', min: 1, max: 1000 }
  ];
  const valores = () => Object.assign({ titulo: c().titulo }, regras(), { media: fmt(regras().media) });
  const mudar = (k, v) => {
    if (k === 'titulo') { ctx.ajustar({ titulo: v }); q('.not-titulo').textContent = c().titulo; Painel.titulo(c().titulo); return; }
    const n = Semestre.numero(v);
    if (n == null || n < 0 || (k === 'max' && n < 1)) return;                       // valor inválido: mantém o que estava
    regras()[k] = n; Semestre.salvar();
  };
  q('.not-engrenagem').onclick = () => Painel.abrir({
    id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Notas · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores, aoMudar: mudar
  });

  montar();
  return { raiz };
});