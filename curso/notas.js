/* Tipo de container "notas": notas, pesos, média e presença de cada disciplina do semestre.
   As disciplinas do SEMESTRE ATUAL vêm de Semestre (js/core/semestre.js), as mesmas do container "horario": cadastre lá (ou aqui, em "+ Disciplina").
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
   RECUPERAÇÃO (REC): com a média final pronta, o cartão mostra o selo Aprovada / Recuperação / Reprovada e uma faixa 0–10 com as zonas.
     Na faixa da REC (padrão: média entre 3 e a média mínima) aparece o bloco "Recuperação": média antes da REC, a nota da REC (campo), a nova média
     e o resultado; sem nota, diz quanto precisa tirar e há um deslizante "E se eu tirar…" que só simula (não grava). Em "Recuperação", no fim do
     cartão, cada disciplina escolhe se tem REC (Padrão do semestre | Sim | Não), como a nova média é calculada (padrão, média simples, outros pesos
     ou Personalizada: a REC vira o item "Prova de recuperação" nas médias calculadas) e a nota final máxima após a REC (opcional). Os limites e os
     pesos padrão ficam nas regras do semestre (⚙). Durante o semestre, "Precisa de X" mostra duas metas: passar direto e pelo menos ir à REC.
   Com a disciplina fechada, o cabeçalho já mostra "Precisa de X nas que faltam" (a nota que falta tirar para chegar à média mínima).
   A lista tem altura FIXA (⚙, em rem; 0 = cresce com o conteúdo) e rola por dentro; as disciplinas começam fechadas (só o nome, a situação e a média).
   Regras do semestre (⚙): média mínima, presença mínima em % e nota máxima. Ficam junto das disciplinas, em Semestre.
   Configuração (js/paginas.js ou ⚙ do quadro): { titulo, altura }. Estilos em css/semestre.css. */
Containers.registrar('notas', ctx => {
  const h = Util.h;
  const PADRAO = { titulo: 'Notas e média', altura: 32 };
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
    <p class="dica not-vazio" hidden>Nenhuma disciplina no semestre atual. Cadastre em “+ Disciplina” (ou no quadro de horários) e lance aqui as notas e os pesos.</p>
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
  const SELOS = { andamento: ['…', 'Em andamento'], aprovada: ['✓', 'Aprovada'], rec: ['!', 'Recuperação'], reprovada: ['✕', 'Reprovada'] };
  const sims = new Map();                                          // \"E se eu tirar…\": o valor do deslizante por disciplina (só nesta tela; não grava)
  function resumo(d, card) {
    const r = Semestre.dados().regras, k = Semestre.calcular(d), rc = k.rec;
    const nb = v => h('b', null, fmt(v));
    const mediaTela = rc.depois != null ? rc.depois : k.media;
    card.querySelector('.not-media').textContent = mediaTela == null ? '—' : fmt(mediaTela);
    const rot = card.querySelector('.not-nota small'); rot.hidden = mediaTela == null; rot.textContent = rc.depois != null ? 'após a REC' : k.completa ? 'média final' : 'média atual';
    const selo = card.querySelector('.not-selo'), S = SELOS[k.resultado];
    selo.hidden = !S; selo.className = 'not-selo ' + k.resultado; selo.textContent = S ? S[0] + ' ' + S[1] : '';

    // texto do cabeçalho
    const meta = card.querySelector('.not-meta'); meta.replaceChildren();
    let tom = '';
    const mn = fmt(r.media), rm = fmt(rc.min);
    if (k.resultado === 'vazio') meta.append('Adicione as avaliações para acompanhar a média.');
    else if (k.resultado === 'sem-formula') { meta.append('A média final não usa nenhuma avaliação.'); tom = 'alerta'; }
    else if (k.resultado === 'andamento') {
      if (k.situacao === 'garantida') { tom = 'ok'; meta.append('Média mínima (' + mn + ') já garantida.'); }
      else if (rc.podeIrRec) { tom = 'aviso'; meta.append('Mesmo com ' + fmt(r.max) + ' no que falta, não chega a ' + mn + '; ainda dá para ir à REC (média ≥ ' + rm + ').'); }
      else if (k.precisa != null) {
        meta.append('Para passar direto (' + mn + '), tire pelo menos ', nb(k.precisa), ' em cada avaliação que falta.');
        const m = rc.metaRec;
        if (m && m.ja) meta.append(' Já garante pelo menos a REC.');
        else if (m && m.valor != null) meta.append(' Para pelo menos ir à REC (' + rm + '): ', nb(m.valor), '.');
      }
    }
    else if (k.resultado === 'aprovada') {
      tom = 'ok';
      if (rc.depois != null) meta.append('Média antes da REC ', nb(k.media), '; nova média ', nb(rc.depois), ', acima do mínimo (' + mn + ').');
      else meta.append('Média final ', nb(k.media), ', acima do mínimo (' + mn + ').');
    }
    else if (k.resultado === 'rec') {
      tom = 'aviso'; meta.append('Média ', nb(k.media), ': vai para a recuperação (entre ' + rm + ' e ' + mn + ').');
      const p = rc.precisa;
      if (p && p.valor != null) meta.append(' Precisa de ', nb(p.valor), ' na REC.');
      else if (p && p.nao) meta.append(' Nem com ' + fmt(r.max) + ' na REC chega a ' + mn + '.');
    }
    else {                                                          // reprovada
      tom = 'alerta';
      if (rc.semDireito) meta.append('Média ', nb(k.media), ' na faixa da REC, mas as faltas passaram do limite: sem direito à REC.');
      else if (rc.depois != null) meta.append('Média antes da REC ', nb(k.media), '; nova média ', nb(rc.depois), ', abaixo do mínimo (' + mn + ').');
      else if (!k.completa) meta.append('Mesmo com ' + fmt(r.max) + ' no que falta, ' + (rc.tem ? 'fica abaixo de ' + rm + ': sem REC.' : 'não chega a ' + mn + '.'));
      else if (rc.tem && k.media < rc.min) meta.append('Média final ', nb(k.media), ', abaixo de ' + rm + ': sem direito à REC.');
      else meta.append('Média final ', nb(k.media), ', abaixo do mínimo (' + mn + ').');
    }
    meta.className = 'not-meta' + (tom ? ' ' + tom : '');

    // faixa 0–máx com as zonas (reprovado | REC | aprovado) e a média
    const fx = card.querySelector('.not-faixa'); fx.hidden = k.media == null && rc.depois == null;
    if (!fx.hidden) {
      const pct = v => Math.max(0, Math.min(100, v / r.max * 100));
      const ini = rc.tem ? Math.min(rc.min, r.media) : r.media;
      const wRep = pct(ini), wRec = rc.tem ? pct(r.media) - pct(ini) : 0, wApr = 100 - pct(r.media);
      const set = (cls, w, txt) => { const e = fx.querySelector(cls); e.style.width = w + '%'; e.hidden = w <= 0; if (txt != null) e.textContent = txt; };
      set('.f-rep', wRep); set('.f-rec', wRec); set('.f-apr', wApr);
      fx.querySelector('.f-rotulos .l-rep').textContent = 'Reprovado < ' + fmt(ini);
      set('.f-rotulos .l-rep', wRep); set('.f-rotulos .l-rec', wRec, 'REC ' + fmt(ini) + '–' + fmt(r.media)); set('.f-rotulos .l-apr', wApr, 'Aprovado ≥ ' + fmt(r.media));
      const ponto = (cls, v) => { const e = fx.querySelector(cls); e.hidden = v == null; if (v != null) e.style.left = pct(v) + '%'; };
      ponto('.f-ponto:not(.dep)', k.media); ponto('.f-ponto.dep', rc.depois);
      fx.setAttribute('aria-label', 'Média ' + fmt(k.media) + (rc.depois != null ? ', depois da REC ' + fmt(rc.depois) : '') + ' numa escala de 0 a ' + fmt(r.max) + ': reprovado abaixo de ' + fmt(ini) + (rc.tem ? ', recuperação de ' + fmt(ini) + ' a ' + fmt(r.media) : '') + ', aprovado a partir de ' + fmt(r.media));
    }

    // bloco da recuperação
    const bx = card.querySelector('.not-rec'); bx.hidden = !rc.emRec;
    if (rc.emRec) {
      bx.querySelector('.not-rec-antes').replaceChildren('Média antes da REC: ', nb(k.media));
      const rs = bx.querySelector('.not-rec-res'); rs.replaceChildren(); rs.className = 'not-rec-res';
      if (rc.depois != null) { const ok = k.resultado === 'aprovada'; rs.classList.add(ok ? 'ok' : 'alerta'); rs.append('Nova média ', nb(rc.depois), ' → ', h('b', null, ok ? 'Aprovada' : 'Reprovada')); }
      else {
        const p = rc.precisa;
        if (p && p.valor != null) rs.append('Precisa de ', nb(p.valor), ' na REC para chegar a ' + mn + '.');
        else if (p && p.ja) rs.append('Qualquer nota na REC já fecha em ' + mn + ' ou mais.');
        else if (p && p.nao) { rs.classList.add('alerta'); rs.append('Nem com ' + fmt(r.max) + ' na REC chega a ' + mn + (rc.teto != null && rc.teto < r.media ? ' (a nota final está limitada a ' + fmt(rc.teto) + ')' : '') + '.'); }
      }
      // E se eu tirar… (só simula)
      const sim = bx.querySelector('.not-rec-sim'), sl = sim.querySelector('input'), saida = sim.querySelector('output');
      sim.hidden = rc.nota != null;
      sl.max = String(r.max);
      if (!sims.has(d.id)) sl.value = String(Math.min(r.max, Math.ceil(((rc.precisa && rc.precisa.valor != null) ? rc.precisa.valor : r.media) * 10 - 1e-6) / 10));
      const x = Math.round(parseFloat(sl.value) * 10) / 10, v = k.simular(x);
      saida.replaceChildren('Com ' + fmt(x) + ' na REC: nova média ', nb(v), ' (' + (v != null && v >= r.media - 1e-9 ? 'aprovada' : 'reprovada') + ')');
    }

    const p = k.presenca, pe = card.querySelector('.not-pres-info');
    pe.className = 'not-pres-info' + (p.ok ? '' : ' alerta');
    pe.textContent = !p.controla ? 'Informe as aulas previstas para controlar a presença.'
      : p.ok ? 'Ainda pode faltar ' + p.restam + ' vez(es) (limite de ' + p.permitidas + ' em ' + p.aulas + ' aulas; presença mínima ' + r.presenca + '%).'
        : 'Passou do limite de faltas (' + p.faltas + ' de ' + p.permitidas + ' permitidas).';
    card.querySelector('.not-faltas').textContent = String(p.faltas);
    const pend = card.querySelector('.not-pend');
    pend.hidden = !k.pendentes; pend.textContent = k.pendentes + (k.pendentes === 1 ? ' pendência' : ' pendências');
    card.querySelectorAll('[data-vm]').forEach(e => { e.textContent = fmt(k.valores[e.dataset.vm]); });
  }

  const regrasAbertas = new Set();                                  // "Recuperação" aberta (só nesta tela)

  /* ---------- uma disciplina ---------- */
  function cartao(d) {
    const r = Semestre.dados().regras;
    const card = h('article', 'not-card' + (abertos.has(d.id) ? '' : ' fechado') + (d.medias.length ? ' com-medias' : '')); card.style.setProperty('--cor', Semestre.cor(d)); card.dataset.id = d.id;
    const topo = h('button', 'not-cab'); topo.type = 'button'; topo.setAttribute('aria-expanded', String(abertos.has(d.id)));
    const nota = h('span', 'not-nota'); nota.append(h('b', 'not-media'), h('small'));
    const l2 = h('span', 'not-l2'); l2.append(h('span', 'not-selo'), h('span', 'not-meta'));
    topo.append(h('i'), h('span', 'not-nome', d.nome || d.codigo || '(sem nome)'), h('span', 'not-pend'), nota, l2);
    topo.onclick = () => { if (abertos.has(d.id)) abertos.delete(d.id); else abertos.add(d.id); card.classList.toggle('fechado'); topo.setAttribute('aria-expanded', String(abertos.has(d.id))); };
    const corpo = h('div', 'not-corpo');

    // avaliações
    const av = h('div', 'not-tab');
    av.append(h('span', 'not-sub', 'Avaliações'));
    const cab = h('div', 'not-linha cabeca'); ['Nome', 'Peso', 'Nota', ''].forEach((t, i) => cab.append(h('span', i === 1 ? 'c-peso' : null, t)));
    av.append(d.avaliacoes.length ? cab : h('p', 'not-nada', 'Nenhuma avaliação ainda. Adicione a P1, um trabalho…'));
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
    const itemRec = () => (Semestre.recConfig(d).tem && Semestre.recConfig(d).modelo === 'pers') ? [{ id: Semestre.REC_ID, nome: 'Prova de recuperação' }] : [];
    const disponiveis = ate => d.avaliacoes.concat(itemRec(), d.medias.slice(0, ate)).map(x => ({ id: x.id, nome: x.nome || (x.op ? '(média sem nome)' : '(avaliação sem nome)') }));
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
    md.append(h('span', 'not-sub', 'Como a média é calculada'));
    d.medias.forEach((m, i) => md.append(blocoMedia(m, i)));
    const maisMed = botao(d.medias.length ? '+ Outra média' : '+ Regra especial de média', 'mini', 'Para regras como média das provas, média dos trabalhos e média final com condição');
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
    if (d.medias.length) md.append(maisMed);

    // requisitos (sem nota)
    const rq = h('div', 'not-reqs');
    if (d.requisitos.length) rq.append(h('span', 'not-sub', 'Precisa cumprir (sem nota)'));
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
    const maisRq = botao('+ Requisito (trabalho, presença…)', 'mini', 'Algo que precisa ser cumprido para ser aprovado (trabalho, presença...)');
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
    pr.append(h('span', 'not-sub', 'Presença'), l1, h('p', 'not-pres-info'));

    // faixa 0–máx com as zonas (preenchida em resumo)
    const faixa = h('div', 'not-faixa'); faixa.setAttribute('role', 'img');
    const fb = h('div', 'f-barra'); fb.append(h('span', 'f-rep'), h('span', 'f-rec'), h('span', 'f-apr'), h('i', 'f-ponto'), h('i', 'f-ponto dep'));
    const fr = h('div', 'f-rotulos'); fr.append(h('span', 'l-rep'), h('span', 'l-rec'), h('span', 'l-apr'));
    faixa.append(fb, fr);

    // bloco da recuperação (só aparece quando a média cai na faixa da REC)
    const recBox = h('div', 'not-rec');
    const recNota = campo(d.rec.nota, 'n-num', 'Nota da recuperação', '—', 'decimal');
    recNota.classList.toggle('erro', d.rec.nota !== '' && Semestre.numero(d.rec.nota) > r.max);
    recNota.onchange = () => {
      const n = Semestre.numero(recNota.value); d.rec.nota = n != null && n >= 0 ? n : ''; recNota.value = d.rec.nota;
      recNota.classList.toggle('erro', d.rec.nota !== '' && d.rec.nota > r.max); salvar(); resumo(d, card);
    };
    const recLinha = h('label', 'not-rec-nota'); recLinha.append('Nota da REC ', recNota);
    const slider = h('input'); slider.type = 'range'; slider.min = '0'; slider.step = '0.1'; slider.setAttribute('aria-label', 'Nota hipotética na recuperação');
    slider.oninput = () => { sims.set(d.id, true); resumo(d, card); };
    const sim = h('div', 'not-rec-sim'); sim.append(h('span', 'not-rec-sim-t', 'E se eu tirar…'), slider, h('output'));
    recBox.append(h('span', 'not-sub', 'Recuperação'), h('p', 'not-rec-antes'), recLinha, h('p', 'not-rec-res'), sim);

    // como esta disciplina trata a recuperação
    const cfg = h('div', 'not-recfg'); cfg.append(h('span', 'not-sub', 'Recuperação'));
    const rcfg = Semestre.recConfig(d);
    const seletor = (rotulo, opcoes, valor, aoMudar) => {
      const l = h('label', 'not-recfg-l'), sel = h('select'); sel.setAttribute('aria-label', rotulo);
      opcoes.forEach(([v, t]) => sel.append(new Option(t, v))); sel.value = valor; sel.onchange = () => aoMudar(sel.value);
      l.append(h('span', null, rotulo), sel); return l;
    };
    cfg.append(seletor('Tem recuperação?', [['', 'Padrão do semestre (' + (r.rec !== false ? 'sim' : 'não') + ')'], ['sim', 'Sim'], ['nao', 'Não']], d.rec.tem || '', v => { d.rec.tem = v; salvar(); montar(); }));
    if (rcfg.tem) {
      const pm = Semestre.numero(r.recPm) || 1, pr = Semestre.numero(r.recPr) || 2;
      const txtPesos = (a, b) => '(média × ' + fmt(a) + ' + REC × ' + fmt(b) + ') ÷ ' + fmt(a + b);
      cfg.append(seletor('Como o professor calcula a nova média', [
        ['padrao', 'Padrão do semestre: ' + txtPesos(pm, pr)], ['11', 'Média simples: (média + REC) ÷ 2'], ['pesos', 'Outros pesos…'], ['pers', 'Personalizada (a REC entra nas médias)']
      ], rcfg.tipo, v => { d.rec.modelo = v; if (v === 'pesos' && d.rec.pm === '' && d.rec.pr === '') { d.rec.pm = rcfg.pm; d.rec.pr = rcfg.pr; } salvar(); montar(); }));
      if (rcfg.tipo === 'pesos') {
        const pa = campo(d.rec.pm, 'n-num', 'Peso da média atual', '1', 'decimal'), pb = campo(d.rec.pr, 'n-num', 'Peso da REC', '2', 'decimal');
        const grava = (e, chave) => { const n = Semestre.numero(e.value); d.rec[chave] = n != null && n > 0 ? n : ''; e.value = d.rec[chave]; salvar(); resumo(d, card); };
        pa.onchange = () => grava(pa, 'pm'); pb.onchange = () => grava(pb, 'pr');
        const l = h('div', 'not-recfg-pesos'); l.append(h('span', null, 'Peso da média atual'), pa, h('span', null, 'Peso da REC'), pb); cfg.append(l);
      }
      if (rcfg.tipo === 'pers') cfg.append(h('p', 'dica', 'Em “Como a média é calculada”, crie uma média que use o item “Prova de recuperação”. Ela passa a valer depois que você lançar a nota da REC.'));
      const teto = campo(d.rec.teto, 'n-num', 'Nota final máxima após a REC', 'sem limite', 'decimal');
      teto.onchange = () => { const n = Semestre.numero(teto.value); d.rec.teto = n != null && n > 0 ? n : ''; teto.value = d.rec.teto; salvar(); resumo(d, card); };
      const igual = botao('= média mínima', 'mini', 'Quem passa na REC fica com a média mínima (ex.: 5,0)');
      igual.onclick = () => { d.rec.teto = r.media; teto.value = d.rec.teto; salvar(); resumo(d, card); };
      const lt = h('label', 'not-recfg-l'); const caixa = h('span', 'not-recfg-teto'); caixa.append(teto, igual);
      lt.append(h('span', null, 'Nota final máxima após a REC'), caixa); cfg.append(lt);
    }

    const acoes = h('div', 'not-acoes'); acoes.append(maisAv, maisRq); if (!d.medias.length) acoes.append(maisMed);
    const bloco = h('div', 'not-bloco not-provas'); bloco.append(av, acoes);
    corpo.append(faixa, recBox, bloco);
    // ligação com o planejador: lançar a nota final ou, se não achou par sozinho, vincular à mão
    const g = Grade.lista().find(x => x.id === d.gid && x.periodo === d.per);
    if (g && g.nota == null && Semestre.calcular(d).media != null) {
      const b = h('button', 'mini not-lancar', 'Lançar como final'); b.type = 'button'; b.onclick = () => Vinculo.lancar(d); acoes.append(b);
    } else if (g && g.nota != null) acoes.append(h('small', null, 'Nota final no planejador: ' + fmt(g.nota)));
    else if (!d.gid) {
      const sel = h('select'); sel.setAttribute('aria-label', 'Vincular ao planejador'); sel.append(new Option('Vincular ao planejador…', ''));
      Grade.lista().filter(x => x.codigo && !x.feita).forEach(x => sel.append(new Option(x.codigo + (x.nome ? ' · ' + x.nome : ''), x.codigo)));
      sel.onchange = () => { d.codigo = sel.value; Semestre.salvar(); }; acoes.append(sel);
    }
    // presença e recuperação: dois quadros pequenos; as regras da REC ficam recolhidas, com o resumo à mostra
    const det = h('details', 'not-bloco not-regras'), sum = h('summary'), rc = Semestre.recConfig(d);
    const conta = !rc.tem ? 'não tem' : rc.tipo === '11' ? '(média + REC) ÷ 2' : rc.tipo === 'pers' ? 'personalizada'
      : '(média × ' + fmt(rc.pm) + ' + REC × ' + fmt(rc.pr) + ') ÷ ' + fmt(Number(rc.pm) + Number(rc.pr));
    sum.append(h('span', 'not-sub', 'Recuperação'), h('span', 'not-resumo', conta));
    cfg.querySelector('.not-sub').remove();
    det.open = regrasAbertas.has(d.id); det.append(sum, cfg);
    det.ontoggle = () => { if (det.open) regrasAbertas.add(d.id); else regrasAbertas.delete(d.id); };
    pr.classList.add('not-bloco');
    if (d.medias.length) { md.classList.add('not-bloco'); corpo.append(md); }
    if (d.requisitos.length) { rq.classList.add('not-bloco'); corpo.append(rq); }
    corpo.append(pr, det);
    card.append(topo, corpo);
    resumo(d, card);
    return card;
  }

  function montar() {
    const S = Semestre.dados();
    q('.not-titulo').textContent = c().titulo;
    const alt = Number(c().altura);
    q('.not-lista').style.height = alt > 0 ? alt + 'rem' : '';
    q('.not-vazio').hidden = Semestre.doSemestre(Semestre.vigente()).length > 0;
    q('.not-lista').replaceChildren(...Semestre.doSemestre(Semestre.vigente()).map(cartao));
  }

  q('.not-nova').onclick = () => Vinculo.escolher(Semestre.vigente());
  document.addEventListener('semestre-mudou', () => { if (!silencio) montar(); });

  /* ---------- ⚙: título e regras do semestre ---------- */
  const regras = () => Semestre.dados().regras;
  const CAMPOS = [
    { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    { chave: 'altura', rotulo: 'Altura da lista (rem)', tipo: 'numero', min: 0, max: 200, dica: 'O quadro fica sempre deste tamanho e a lista rola por dentro. 0 = cresce com o conteúdo. 1 rem ≈ 16 px.' },
    { chave: 'media', rotulo: 'Média mínima para passar', tipo: 'texto', dica: 'Pode usar vírgula (ex.: 5 ou 6,5).' },
    { chave: 'presenca', rotulo: 'Presença mínima (%)', tipo: 'numero', min: 0, max: 100 },
    { chave: 'max', rotulo: 'Nota máxima', tipo: 'numero', min: 1, max: 1000 },
    { chave: 'rec', rotulo: 'As disciplinas têm recuperação (padrão)', tipo: 'caixa', dica: 'Cada disciplina pode mudar isso no próprio cartão.' },
    { chave: 'recMin', rotulo: 'Média mínima para ir à recuperação', tipo: 'texto', mostrarSe: v => v.rec !== false, dica: 'Média entre este valor e a média mínima para passar = recuperação. Abaixo dele, reprovado.' },
    { chave: 'recPm', rotulo: 'Peso da média atual na nova média', tipo: 'texto', mostrarSe: v => v.rec !== false, dica: 'Padrão 1. Com peso 2 na REC: (média + 2 × REC) ÷ 3.' },
    { chave: 'recPr', rotulo: 'Peso da REC na nova média', tipo: 'texto', mostrarSe: v => v.rec !== false }
  ];
  const valores = () => Object.assign({ titulo: c().titulo, altura: c().altura }, regras(), { media: fmt(regras().media), recMin: fmt(regras().recMin), recPm: fmt(regras().recPm), recPr: fmt(regras().recPr) });
  const mudar = (k, v) => {
    if (k === 'titulo') { ctx.ajustar({ titulo: v }); q('.not-titulo').textContent = c().titulo; Painel.titulo(c().titulo); return; }
    if (k === 'altura') { ctx.ajustar({ altura: Math.max(0, Number(v) || 0) }); montar(); return; }
    if (k === 'rec') { regras().rec = !!v; Semestre.salvar(); Painel.atualizar(); return; }
    const n = Semestre.numero(v);
    if (n == null || n < 0 || (k === 'max' && n < 1) || ((k === 'recPm' || k === 'recPr') && n <= 0)) return;                       // valor inválido: mantém o que estava
    regras()[k] = n; Semestre.salvar();
  };
  q('.not-engrenagem').onclick = () => Painel.abrir({
    id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Notas · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores, aoMudar: mudar
  });

  montar();
  return { raiz };
});