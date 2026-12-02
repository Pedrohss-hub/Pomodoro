/* Tipo de container "notas": notas, pesos, média e presença de cada disciplina do semestre.
   As disciplinas vêm de Semestre (js/core/semestre.js), as mesmas do container "horario": cadastre lá (ou aqui, em "+ Disciplina").
   Em cada disciplina:
     - AVALIAÇÕES: nome, peso e nota (deixe a nota vazia enquanto ela não saiu; peso vazio vale 1). A média é ponderada pelos pesos,
       só com as notas que já saíram, e o quadro diz quanto falta tirar nas avaliações restantes para chegar à média mínima
     - REQUISITOS: coisas sem nota que precisam ser cumpridas (entregar um trabalho, apresentar um seminário, assinar a lista...). Marque quando cumprir
     - PRESENÇA: informe as aulas previstas e some as faltas (botões − e +); o quadro mostra quantas faltas ainda pode ter (conforme a presença mínima)
   MÉDIAS CALCULADAS (para quem tem regras complicadas): "+ Média" cria uma média a partir de avaliações e de outras médias já criadas.
     Cada média escolhe como calcular (média ponderada, menor, maior ou soma), quais itens entram (e o peso de cada um) e, se quiser,
     uma CONDIÇÃO: "só vale se estes itens forem >= N; caso contrário, calcule de outro jeito". Ex.: média das provas MP, média dos trabalhos MT e
     MF = (MT + 2×MP)/3 se MP e MT >= 5, senão o menor dos dois. A média final é a escolhida em "Média final" (padrão: a última).
     Quando existe alguma média calculada, o peso da avaliação some: os pesos passam a ficar dentro de cada média.
   Com a disciplina fechada, o cabeçalho já mostra "Precisa de X nas que faltam" (a nota que falta tirar para chegar à média mínima).
   O quadro tem altura máxima (⚙, em rem; 0 = sem limite) e rola por dentro; as disciplinas começam fechadas (só o nome, a situação e a média).
   Regras do semestre (⚙): média mínima, presença mínima em % e nota máxima. Ficam junto das disciplinas, em Semestre.
   Configuração (js/paginas.js ou ⚙ do quadro): { titulo, altura }. Estilos em css/semestre.css. */
Containers.registrar('notas', ctx => {
  const h = Util.h;
  const PADRAO = { titulo: 'Notas e média', altura: 28 };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  const fmt = Semestre.formatar;
  const abertos = new Set();                                       // disciplinas abertas (só nesta tela; começam fechadas)
  const medAbertas = new Set();                                    // médias calculadas com o editor aberto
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
    sit.className = 'not-sit' + (k.situacao === 'garantida' ? ' ok' : k.situacao === 'impossivel' ? ' alerta' : '');
    sit.textContent = { vazio: 'sem avaliações', 'sem-notas': 'sem notas ainda', andamento: 'em andamento', garantida: 'média garantida', impossivel: k.completa ? 'abaixo da média' : 'média difícil', 'sem-formula': 'média sem itens' }[k.situacao];
    let t;
    if (k.situacao === 'vazio') t = 'Adicione as provas e trabalhos' + (d.medias.length ? '.' : ' com seus pesos.');
    else if (k.situacao === 'sem-formula') t = 'A média final não usa nenhuma avaliação: marque os itens dela em “Médias calculadas”.';
    else if (k.situacao === 'garantida') t = k.completa ? 'Média final ' + fmt(k.media) + ' (mínima ' + fmt(r.media) + ').' : 'Com o que já saiu, a média mínima (' + fmt(r.media) + ') está garantida.';
    else if (k.situacao === 'impossivel') t = k.completa ? 'Média final ' + fmt(k.media) + ', abaixo da mínima (' + fmt(r.media) + ').' : 'Mesmo com nota máxima (' + fmt(r.max) + ') nas que faltam, a média mínima (' + fmt(r.media) + ') não é alcançada.';
    else if (k.precisa != null) t = 'Precisa de ' + fmt(k.precisa) + ' em todas as avaliações que faltam para chegar a ' + fmt(r.media) + '.';
    else t = '';
    if (!k.completa && k.media != null && d.medias.length) t += ' (média parcial, com o que já saiu)';
    card.querySelector('.not-resumo').textContent = t;
    const pr = card.querySelector('.not-precisa');                      // a conta resumida, visível mesmo com a disciplina fechada
    pr.textContent = k.precisa != null ? 'Precisa de ' + fmt(k.precisa) + ' nas que faltam' : k.situacao === 'garantida' && !k.completa ? 'Média já garantida' : '';
    pr.hidden = !pr.textContent;
    card.querySelectorAll('[data-vm]').forEach(e => { e.textContent = fmt(k.valores[e.dataset.vm]); });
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
    const card = h('article', 'not-card' + (abertos.has(d.id) ? '' : ' fechado') + (d.medias.length ? ' com-medias' : '')); card.style.setProperty('--cor', Semestre.cor(d)); card.dataset.id = d.id;
    const topo = h('button', 'not-cab'); topo.type = 'button'; topo.setAttribute('aria-expanded', String(abertos.has(d.id)));
    topo.append(h('i'), h('b', null, d.nome || d.codigo || '(sem nome)'), h('span', 'not-pend'), h('span', 'not-sit'), h('span', 'not-media'), h('span', 'not-precisa'));
    topo.onclick = () => { if (abertos.has(d.id)) abertos.delete(d.id); else abertos.add(d.id); card.classList.toggle('fechado'); topo.setAttribute('aria-expanded', String(abertos.has(d.id))); };
    const corpo = h('div', 'not-corpo');
    corpo.append(h('p', 'not-resumo'));

    // avaliações
    const av = h('div', 'not-tab');
    const cab = h('div', 'not-linha cabeca'); ['Avaliação', 'Peso', 'Nota (de ' + fmt(r.max) + ')', ''].forEach((t, i) => cab.append(h('span', i === 1 ? 'c-peso' : null, t))); av.append(cab);
    const linhaAv = a => {
      const l = h('div', 'not-linha');
      const nome = campo(a.nome, 'n-nome', 'Nome da avaliação', 'ex.: P1, trabalho…');
      const peso = campo(a.peso, 'n-num c-peso', 'Peso', '1', 'decimal');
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

    // médias calculadas
    const md = h('div', 'not-meds');
    const refresh = () => { salvar(); resumo(d, card); };
    const disponiveis = ate => d.avaliacoes.concat(d.medias.slice(0, ate)).map(x => ({ id: x.id, nome: x.nome || (x.op ? '(média sem nome)' : '(avaliação sem nome)') }));
    const OPS = [['media', 'Média ponderada'], ['min', 'Menor valor'], ['max', 'Maior valor'], ['soma', 'Soma (com pesos)']];
    // escolhe a conta e os itens de uma média (ou do "caso contrário")
    function editorEntradas(spec, disp, rotulo) {
      const bx = h('div', 'not-ent');
      const sel = h('select'); sel.setAttribute('aria-label', rotulo); OPS.forEach(([v, t]) => sel.append(new Option(t, v))); sel.value = spec.op || 'media';
      const lista = h('div', 'not-ent-lista');
      const pesos = () => (spec.op === 'media' || spec.op === 'soma' || !spec.op);
      const desenhaLista = () => lista.replaceChildren(...disp.map(it => {
        const e = (spec.entradas = spec.entradas || []).find(k => k.ref === it.id);
        const l = h('label', 'not-ent-item'), chk = h('input'); chk.type = 'checkbox'; chk.checked = !!e;
        const pi = campo(e ? e.peso : '', 'n-num', 'Peso de ' + it.nome, '1', 'decimal'); pi.hidden = !e || !pesos();
        chk.onchange = () => { if (chk.checked) spec.entradas.push({ ref: it.id, peso: '' }); else spec.entradas = spec.entradas.filter(k => k.ref !== it.id); pi.hidden = !chk.checked || !pesos(); refresh(); };
        pi.onchange = () => { const x = spec.entradas.find(k => k.ref === it.id); const n = Semestre.numero(pi.value); if (x) x.peso = n != null && n > 0 ? n : ''; pi.value = x ? x.peso : ''; refresh(); };
        l.append(chk, h('span', null, it.nome), pi); return l;
      }));
      sel.onchange = () => { spec.op = sel.value; desenhaLista(); refresh(); };
      desenhaLista();
      bx.append(h('span', 'not-sub', rotulo), sel, lista);
      return bx;
    }
    function blocoMedia(m, i) {
      const bx = h('div', 'not-med');
      const topo = h('div', 'not-med-topo');
      const nome = campo(m.nome, 'n-nome', 'Nome da média', 'ex.: média das provas');
      const val = h('b', 'not-med-val'); val.dataset.vm = m.id;
      const ed = botao(medAbertas.has(m.id) ? 'Fechar' : 'Editar', 'mini', 'Mostrar ou esconder como esta média é calculada');
      const x = botao('✕', 'mini', 'Tirar esta média');
      nome.onchange = () => { m.nome = nome.value.trim(); salvar(); montar(); };
      ed.onclick = () => { if (medAbertas.has(m.id)) medAbertas.delete(m.id); else medAbertas.add(m.id); montar(); };
      x.onclick = () => {
        if (!confirm('Tirar a média “' + (m.nome || 'sem nome') + '”? As médias que a usam deixam de contar com ela.')) return;
        d.medias = d.medias.filter(k => k !== m);
        d.medias.forEach(k => { k.entradas = (k.entradas || []).filter(e => e.ref !== m.id); if (k.senao) k.senao.entradas = (k.senao.entradas || []).filter(e => e.ref !== m.id); if (k.se) k.se.refs = k.se.refs.filter(r => r !== m.id); });
        if (d.final === m.id) d.final = '';
        salvar(); montar();
      };
      topo.append(nome, val, ed, x); bx.append(topo);
      if (medAbertas.has(m.id)) {
        const disp = disponiveis(i), corpo = h('div', 'not-med-corpo');
        corpo.append(editorEntradas(m, disp, 'Como calcular'));
        const cond = h('label', 'not-cond'), cc = h('input'); cc.type = 'checkbox'; cc.checked = !!m.se;
        cond.append(cc, h('span', null, 'Só vale se alguns itens forem ao menos uma nota mínima'));
        cc.onchange = () => { m.se = cc.checked ? { refs: [], min: '' } : null; m.senao = cc.checked ? { op: 'min', entradas: [] } : null; salvar(); montar(); };
        corpo.append(cond);
        if (m.se) {
          const bs = h('div', 'not-se'), minimo = campo(m.se.min, 'n-num', 'Nota mínima da condição', fmt(r.media), 'decimal');
          minimo.onchange = () => { const n = Semestre.numero(minimo.value); m.se.min = n != null && n >= 0 ? n : ''; minimo.value = m.se.min; refresh(); };
          const lm = h('label', 'not-se-min'); lm.append('Cada item abaixo precisa ser ≥ ', minimo);
          bs.append(lm);
          disp.forEach(it => {
            const l = h('label', 'not-ent-item'), chk = h('input'); chk.type = 'checkbox'; chk.checked = m.se.refs.includes(it.id);
            chk.onchange = () => { m.se.refs = chk.checked ? m.se.refs.concat(it.id) : m.se.refs.filter(r => r !== it.id); refresh(); };
            l.append(chk, h('span', null, it.nome)); bs.append(l);
          });
          bs.append(editorEntradas(m.senao, disp, 'Caso contrário, calcular assim'));
          corpo.append(bs);
        }
        bx.append(corpo);
      }
      return bx;
    }
    md.append(h('span', 'not-sub', 'Médias calculadas (opcional)'));
    d.medias.forEach((m, i) => md.append(blocoMedia(m, i)));
    const maisMed = botao('+ Média', 'mini', 'Criar uma média a partir das avaliações e de outras médias');
    maisMed.onclick = () => {
      const m = { id: Semestre.novoItem(), nome: '', op: 'media', entradas: d.medias.length ? [] : d.avaliacoes.map(a => ({ ref: a.id, peso: a.peso })), se: null, senao: null };
      d.medias.push(m); medAbertas.add(m.id); salvar(); montar();
    };
    if (d.medias.length) {
      const fl = h('label', 'not-final'), fs = h('select'); fs.setAttribute('aria-label', 'Média final');
      d.medias.forEach(m => fs.append(new Option(m.nome || '(sem nome)', m.id))); fs.value = (d.medias.find(m => m.id === d.final) || d.medias[d.medias.length - 1]).id;
      fs.onchange = () => { d.final = fs.value; refresh(); };
      fl.append('Média final: ', fs); md.append(fl);
    }
    md.append(maisMed);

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
    corpo.append(av, acoes, md, rq, pr);
    card.append(topo, corpo);
    resumo(d, card);
    return card;
  }

  function montar() {
    const S = Semestre.dados();
    q('.not-titulo').textContent = c().titulo;
    const alt = Number(c().altura);
    q('.not-lista').style.maxHeight = alt > 0 ? alt + 'rem' : '';
    q('.not-vazio').hidden = S.disciplinas.length > 0;
    q('.not-lista').replaceChildren(...S.disciplinas.map(cartao));
  }

  q('.not-nova').onclick = () => {
    const nome = (prompt('Nome da disciplina:') || '').trim();
    if (!nome) return;
    abertos.add(Semestre.nova(nome).id); Semestre.salvar();
  };
  document.addEventListener('semestre-mudou', () => { if (!silencio) montar(); });

  /* ---------- ⚙: título e regras do semestre ---------- */
  const regras = () => Semestre.dados().regras;
  const CAMPOS = [
    { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    { chave: 'altura', rotulo: 'Altura máxima do quadro (rem)', tipo: 'numero', min: 0, max: 200, dica: '0 = sem limite. Passando disso, o quadro rola por dentro. 1 rem ≈ 16 px.' },
    { chave: 'media', rotulo: 'Média mínima para passar', tipo: 'texto', dica: 'Pode usar vírgula (ex.: 5 ou 6,5).' },
    { chave: 'presenca', rotulo: 'Presença mínima (%)', tipo: 'numero', min: 0, max: 100 },
    { chave: 'max', rotulo: 'Nota máxima', tipo: 'numero', min: 1, max: 1000 }
  ];
  const valores = () => Object.assign({ titulo: c().titulo, altura: c().altura }, regras(), { media: fmt(regras().media) });
  const mudar = (k, v) => {
    if (k === 'titulo') { ctx.ajustar({ titulo: v }); q('.not-titulo').textContent = c().titulo; Painel.titulo(c().titulo); return; }
    if (k === 'altura') { ctx.ajustar({ altura: Math.max(0, Number(v) || 0) }); montar(); return; }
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