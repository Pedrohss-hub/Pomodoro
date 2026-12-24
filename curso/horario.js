/* Tipo de container "horario": as disciplinas do semestre e a tabela de horários da semana.
   O que faz:
     - "+ Disciplina" cadastra nome, código, cor e os horários (dia, início, fim, local); uma disciplina pode ter vários horários
     - a tabela mostra a semana, um bloco por aula, na cor da disciplina; clicar num bloco (ou no nome na lista) edita
     - Segunda a sexta aparecem sempre; sábado e domingo só se tiverem aula; as horas da tabela se ajustam às suas aulas
     - SEMESTRES: abas no alto. "+ Planejar outro semestre" cria um plano futuro (só horários), para montar a grade do próximo semestre antes de o atual acabar;
       "Tornar este o semestre atual" passa as notas para ele quando o novo semestre começar (o anterior fica guardado)
     - se duas aulas se sobrepõem, elas ficam lado a lado e o quadro avisa o conflito
   Os dados ficam em Semestre (js/core/semestre.js), os mesmos do container "notas": a disciplina é cadastrada uma vez só,
   e vai para o Sheets junto com as outras configurações quando a sincronização estiver ligada.
   Configuração (js/paginas.js ou ⚙ do quadro): { titulo, inicio, compactar }
     compactar   true (padrão) = horas seguidas SEM aula (2 ou mais) viram uma faixa estreita "⋮", para a tabela não ficar enorme (ex.: aulas de manhã e à noite)   inicio = 0 domingo, 1 segunda... (vazio = o do idioma do navegador)
   Dias da semana pelo navegador (Intl): nenhum nome fixo no código. Estilos em css/semestre.css. */
Containers.registrar('horario', ctx => {
  const h = Util.h;
  const PADRAO = { titulo: 'Horário das disciplinas', inicio: null, compactar: true, altura: 30 };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  const NOME_DIA = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  const nomeDia = dia => NOME_DIA.format(new Date(2024, 0, 7 + dia));            // 7/jan/2024 foi um domingo
  const maiuscula = s => s.charAt(0).toUpperCase() + s.slice(1);
  const primeiroDia = () => {
    if (c().inicio != null && c().inicio !== '') return Number(c().inicio) % 7;
    try { const l = new Intl.Locale(navigator.language), w = l.weekInfo || (l.getWeekInfo && l.getWeekInfo()); if (w && w.firstDay) return w.firstDay % 7; } catch { /* sem Intl.Locale: usa segunda */ }
    return 1;
  };
  let sel = null;                                                                // semestre que está sendo mostrado (padrão: o atual)
  const semSel = () => (Semestre.semestres().some(x => x.id === sel) ? sel : Semestre.vigente());
  const discs = () => Semestre.doSemestre(semSel());
  const ALT_HORA = 2.6, SEP = 1.1;                                               // rem por hora na tabela; altura da faixa que esconde horas sem aula

  /* ---------- HTML fixo ---------- */
  const raiz = h('section', 'box hor-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="hor-titulo"></h2>
      <div class="acoes-topo">
        <button type="button" class="mini hor-nova">+ Disciplina</button>
        <button type="button" class="mini hor-engrenagem" title="Configurar" aria-label="Configurar">⚙</button></div></div>
    <div class="hor-abas" role="tablist" aria-label="Semestres"></div>
    <div class="hor-corpo">
    <div class="hor-abas-acoes"></div>
    <p class="dica hor-vazio" hidden>Nenhuma disciplina neste semestre. Clique em “+ Disciplina” e coloque os dias e horários das aulas.</p>
    <div class="hor-rolagem"><div class="hor-tabela" role="table" aria-label="Horário da semana"></div></div>
    <p class="hor-aviso" role="status" hidden></p>
    <div class="hor-lista" aria-label="Disciplinas do semestre"></div>
    </div>`;
  const q = s => raiz.querySelector(s);

  /* ---------- tabela ---------- */
  function aulasDoDia(dia) {
    const out = [];
    discs().forEach(d => d.horarios.forEach(x => {
      const ini = Semestre.minutos(x.ini), fim = Semestre.minutos(x.fim);
      if (Number(x.dia) === dia && ini != null && fim != null && fim > ini) out.push({ d, x, ini, fim });
    }));
    return out.sort((a, b) => a.ini - b.ini || a.fim - b.fim);
  }
  // coloca as aulas que se sobrepõem lado a lado: devolve [{ ..., faixa, faixas }] e a lista de conflitos
  function faixas(lista) {
    let grupo = [], fimGrupo = -1; const conflitos = [];
    const fechar = () => { const n = grupo.reduce((m, a) => Math.max(m, a.faixa + 1), 1); grupo.forEach(a => { a.faixas = n; }); grupo = []; };
    lista.forEach(a => {
      if (a.ini >= fimGrupo) { fechar(); fimGrupo = -1; }
      const usadas = grupo.filter(b => b.fim > a.ini).map(b => b.faixa);
      let f = 0; while (usadas.includes(f)) f++;
      grupo.filter(b => b.fim > a.ini).forEach(b => conflitos.push([b, a]));
      a.faixa = f; grupo.push(a); fimGrupo = Math.max(fimGrupo, a.fim);
    });
    fechar();
    return conflitos;
  }

  /* ---------- semestres (atual e planos futuros) ---------- */
  function desenharAbas() {
    const abas = q('.hor-abas'), acoes = q('.hor-abas-acoes'), atual = semSel(), vig = Semestre.vigente();
    abas.replaceChildren(); acoes.replaceChildren();
    Semestre.semestres().forEach(sm => {
      const b = h('button', 'hor-aba' + (sm.id === atual ? ' ativa' : ''), Vinculo.rotulo(sm));
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(sm.id === atual)); b.dataset.sem = sm.id; abas.append(b);
    });
    const mais = h('button', 'hor-aba nova', '+ Planejar outro semestre'); mais.type = 'button'; mais.dataset.acao = 'novo'; mais.title = 'Monte a grade de horários do próximo semestre antes de o atual terminar'; abas.append(mais);
    if (atual !== vig) {
      [['renomear', 'Renomear'], ['atual', 'Tornar este o semestre atual'], ['excluir', 'Excluir semestre']].forEach(([a, t]) => {
        const b = h('button', 'hor-link' + (a === 'excluir' ? ' perigo' : ''), t); b.type = 'button'; b.dataset.acao = a; acoes.append(b);
      });
    }
    if (atual !== vig) {                                               // qual período do planejador este semestre mostra
      const sm = Semestre.semestres().find(x => x.id === atual), rot = h('label', 'hor-per', 'Mostra o '), s = h('select');
      const usados = new Set(Semestre.semestres().filter(x => x.id !== atual).map(x => x.periodo));
      for (let p = 1; p <= 16; p++) if (!usados.has(p)) s.append(new Option(p + 'º período', p));
      s.value = sm.periodo; s.onchange = () => Vinculo.definirPeriodo(atual, Number(s.value));
      rot.append(s); acoes.append(rot);
    }
    acoes.hidden = atual === vig;
  }
  function acaoSemestre(a) {
    const atual = semSel(), sm = Semestre.semestres().find(x => x.id === atual);
    if (a === 'novo') { const n = Semestre.novoSemestre('Próximo semestre'); sel = n.id; Semestre.salvar(); return; }
    if (a === 'renomear') { const nome = (prompt('Nome do semestre:', sm.nome) || '').trim(); if (nome) { sm.nome = nome; Semestre.salvar(); } return; }
    if (a === 'atual') {
      if (!confirm('Tornar “' + sm.nome + '” o semestre atual? O container de notas passa a mostrar as disciplinas dele. O semestre anterior continua guardado aqui.')) return;
      Semestre.tornarVigente(atual); Grade.definirAtual(sm.periodo); Semestre.salvar(); return;
    }
    if (a === 'excluir') {
      if (!confirm('Excluir “' + sm.nome + '” e as ' + Semestre.doSemestre(atual).length + ' disciplina(s) dele? (nada muda no Sheets)')) return;
      if (Semestre.apagarSemestre(atual)) { sel = null; Semestre.salvar(); }
    }
  }

  function desenhar() {
    q('.hor-titulo').textContent = c().titulo;
    const alt = Number(c().altura);
    q('.hor-corpo').style.height = alt > 0 ? alt + 'rem' : '';
    const S = { disciplinas: discs() }, tabela = q('.hor-tabela'), aviso = q('.hor-aviso');
    desenharAbas();
    const usados = new Set();
    S.disciplinas.forEach(d => d.horarios.forEach(x => { if (Semestre.minutos(x.ini) != null) usados.add(Number(x.dia)); }));
    const ini0 = primeiroDia(), dias = [];
    for (let k = 0; k < 7; k++) { const dia = (ini0 + k) % 7; if ((dia >= 1 && dia <= 5) || usados.has(dia)) dias.push(dia); }
    const todas = dias.flatMap(aulasDoDia);
    q('.hor-vazio').hidden = S.disciplinas.length > 0;
    q('.hor-rolagem').hidden = !S.disciplinas.length;
    tabela.replaceChildren();
    const conflitos = [];
    if (S.disciplinas.length) {
      // faixas de horas com aula; buracos de 2 horas ou mais sem aula viram uma faixa estreita (se "compactar" estiver ligado)
      const ocupadas = new Set();
      todas.forEach(a => { for (let m = Math.floor(a.ini / 60); m < Math.ceil(a.fim / 60); m++) ocupadas.add(m); });
      const hMin = todas.length ? Math.min(...ocupadas) : 8, hMax = todas.length ? Math.max(...ocupadas) + 1 : 12;
      const segs = [];                                                               // { h0, h1, topo } (topo em rem)
      for (let m = hMin; m < hMax; m++) {
        if (c().compactar && !ocupadas.has(m)) {
          let k = m; while (k < hMax && !ocupadas.has(k)) k++;
          if (k - m >= 2) { m = k - 1; continue; }                                   // 2 horas ou mais sem aula: fica de fora (vira a faixa estreita)
        }
        const ult = segs[segs.length - 1];
        if (ult && ult.h1 === m) ult.h1 = m + 1; else segs.push({ h0: m, h1: m + 1 });
      }
      if (!segs.length) segs.push({ h0: hMin, h1: hMax });
      let alt = 0; segs.forEach((sg, i) => { sg.topo = alt; alt += (sg.h1 - sg.h0) * ALT_HORA + (i < segs.length - 1 ? SEP : 0); });
      const y = min => { const sg = segs.find(k => min >= k.h0 * 60 && min <= k.h1 * 60) || segs[min < segs[0].h0 * 60 ? 0 : segs.length - 1]; return sg.topo + (Math.min(Math.max(min, sg.h0 * 60), sg.h1 * 60) - sg.h0 * 60) / 60 * ALT_HORA; };
      tabela.style.setProperty('--hor-cols', dias.length);
      tabela.append(h('div', 'hor-canto'));
      const hoje = new Date().getDay();
      dias.forEach(dia => tabela.append(h('div', 'hor-dia-cab' + (dia === hoje ? ' hoje' : ''), maiuscula(nomeDia(dia)))));
      const eixo = h('div', 'hor-eixo'); eixo.style.height = alt + 'rem';
      segs.forEach((sg, i) => {
        for (let m = sg.h0; m < sg.h1; m++) { const t = h('span', null, Semestre.hora(m * 60)); t.style.top = sg.topo + (m - sg.h0) * ALT_HORA + 'rem'; eixo.append(t); }
        if (i < segs.length - 1) { const t = h('span', 'hor-pausa', '⋮'); t.title = 'Sem aulas entre ' + Semestre.hora(sg.h1 * 60) + ' e ' + Semestre.hora(segs[i + 1].h0 * 60); t.style.top = sg.topo + (sg.h1 - sg.h0) * ALT_HORA + 'rem'; eixo.append(t); }
      });
      tabela.append(eixo);
      dias.forEach(dia => {
        const col = h('div', 'hor-col' + (dia === hoje ? ' hoje' : '')); col.style.height = alt + 'rem';
        segs.forEach(sg => { const f = h('div', 'hor-faixa'); f.style.top = sg.topo + 'rem'; f.style.height = (sg.h1 - sg.h0) * ALT_HORA + 'rem'; col.append(f); });
        const lista = aulasDoDia(dia);
        faixas(lista).forEach(([a, b]) => conflitos.push({ dia, a, b }));
        lista.forEach(a => {
          const b = h('button', 'hor-bloco'); b.type = 'button';
          b.style.top = y(a.ini) + 'rem'; b.style.height = Math.max(1.3, y(a.fim) - y(a.ini)) + 'rem';
          b.style.left = a.faixa / a.faixas * 100 + '%'; b.style.width = 100 / a.faixas + '%';
          b.style.setProperty('--cor', Semestre.cor(a.d)); b.dataset.id = a.d.id;
          const nome = a.d.codigo || a.d.nome || '(sem nome)';
          b.title = [a.d.nome || a.d.codigo, Semestre.hora(a.ini) + '–' + Semestre.hora(a.fim), a.x.local].filter(Boolean).join(' · ') + ' — clique para editar';
          b.append(h('b', null, nome), h('small', 'hor-hora', Semestre.hora(a.ini) + '–' + Semestre.hora(a.fim)));
          if (a.x.local) b.append(h('small', 'hor-sala', a.x.local));
          col.append(b);
        });
        tabela.append(col);
      });
    }
    aviso.hidden = !conflitos.length;
    aviso.textContent = conflitos.length ? 'Conflito de horário: ' + conflitos.map(k => (k.a.d.codigo || k.a.d.nome || '?') + ' e ' + (k.b.d.codigo || k.b.d.nome || '?') + ' (' + maiuscula(nomeDia(k.dia)) + ' ' + Semestre.hora(Math.max(k.a.ini, k.b.ini)) + ')').join('; ') + '.' : '';
    const lista = q('.hor-lista'); lista.replaceChildren();
    S.disciplinas.forEach(d => {
      const b = h('button', 'hor-chip'); b.type = 'button'; b.dataset.id = d.id; b.style.setProperty('--cor', Semestre.cor(d));
      b.title = 'Editar ' + (d.nome || d.codigo || 'disciplina');
      b.append(h('i'), h('span', null, (d.codigo ? d.codigo + ' · ' : '') + (d.nome || (d.codigo ? '' : '(sem nome)'))));
      lista.append(b);
    });
  }

  /* ---------- editar uma disciplina (pop-up) ---------- */
  const dlg = Util.dialogo('dlg-hor', `
    <div class="dlg-corpo">
      <div class="dlg-topo"><h2 class="hd-tit"></h2><button type="button" class="fechar">Fechar</button></div>
      <div class="pl-form hor-form">
        <label><span>Nome</span><input type="text" class="hd-nome" autocomplete="off"></label>
        <div class="pl-2">
          <label><span>Código (opcional)</span><input type="text" class="hd-cod" autocomplete="off"></label>
          <label><span>Cor</span><input type="color" class="hd-cor"></label>
        </div>
        <div><span class="hd-rot">Horários</span><div class="hd-horarios"></div>
          <button type="button" class="pl-btn hd-add">+ Horário</button></div>
        <p class="pl-erro hd-erro" hidden></p>
        <div class="pl-btns"><button type="button" class="pl-btn perigo hd-del">Excluir</button><span class="grow"></span>
          <button type="button" class="pl-btn hd-cancel">Cancelar</button><button type="button" class="pl-btn pri hd-ok">Salvar</button></div>
      </div>
    </div>`);
  const qd = s => dlg.querySelector(s);
  let editId = null, rascunho = null;

  function linhaHorario(x) {
    const l = h('div', 'hd-linha');
    const dia = h('select'); dia.setAttribute('aria-label', 'Dia da semana');
    for (let k = 0; k < 7; k++) { const dd = (primeiroDia() + k) % 7; dia.append(new Option(maiuscula(nomeDia(dd)), String(dd))); }
    dia.value = String(x.dia);
    const ini = h('input'); ini.type = 'time'; ini.value = x.ini; ini.setAttribute('aria-label', 'Início');
    const fim = h('input'); fim.type = 'time'; fim.value = x.fim; fim.setAttribute('aria-label', 'Fim');
    const loc = h('input'); loc.type = 'text'; loc.placeholder = 'Local (opcional)'; loc.value = x.local || ''; loc.setAttribute('aria-label', 'Local');
    const del = h('button', 'pl-btn perigo', '✕'); del.type = 'button'; del.title = 'Tirar este horário'; del.setAttribute('aria-label', del.title);
    dia.onchange = () => { x.dia = Number(dia.value); }; ini.onchange = () => { x.ini = ini.value; }; fim.onchange = () => { x.fim = fim.value; }; loc.oninput = () => { x.local = loc.value; };
    del.onclick = () => { rascunho.horarios = rascunho.horarios.filter(k => k !== x); desenharHorarios(); };
    l.append(dia, ini, fim, loc, del);
    return l;
  }
  const desenharHorarios = () => qd('.hd-horarios').replaceChildren(...rascunho.horarios.map(linhaHorario));

  function abrir(id) {
    editId = id;
    const d = id ? Semestre.achar(id) : null;
    rascunho = { nome: d ? d.nome : '', codigo: d ? d.codigo : '', cor: d ? d.cor : '', horarios: d ? d.horarios.map(x => Object.assign({}, x)) : [] };
    qd('.hd-tit').textContent = d ? 'Editar disciplina' : 'Nova disciplina';
    qd('.hd-nome').value = rascunho.nome; qd('.hd-cod').value = rascunho.codigo;
    qd('.hd-nome').disabled = qd('.hd-cod').disabled = !!(d && d.gid);   // nome e código vêm do planejador
    qd('.hd-del').textContent = d && d.gid ? 'Tirar do período' : 'Excluir';
    qd('.hd-cor').value = /^#[0-9a-f]{6}$/i.test(rascunho.cor) ? rascunho.cor : '#3b82c4';
    qd('.hd-cor').dataset.mudou = rascunho.cor ? '1' : '';
    qd('.hd-del').hidden = !d; qd('.hd-erro').hidden = true;
    if (!rascunho.horarios.length) rascunho.horarios.push({ dia: 1, ini: '', fim: '', local: '' });
    desenharHorarios();
    dlg.showModal(); qd('.hd-nome').focus();
  }
  qd('.hd-cor').addEventListener('input', e => { e.target.dataset.mudou = '1'; });     // só guarda a cor se você mexeu nela (senão fica a automática)
  qd('.hd-add').onclick = () => { rascunho.horarios.push({ dia: 1, ini: '', fim: '', local: '' }); desenharHorarios(); };
  qd('.hd-cancel').onclick = () => dlg.close();
  qd('.hd-del').onclick = () => {
    const d = Semestre.achar(editId);
    const g = d && Grade.lista().find(x => x.id === d.gid);
    if (g) {
      if (!confirm('Tirar ' + (g.nome || g.codigo) + ' deste período? Volta para “Sem período”; horários e notas ficam guardados.')) return;
      g.periodo = null; dlg.close(); Grade.salvar(); return;
    }
    if (!d || !confirm('Excluir ' + (d.nome || d.codigo || 'esta disciplina') + '? As notas e horários dela também saem daqui (nada muda no Sheets).')) return;
    Semestre.apagar(editId); Semestre.salvar(); dlg.close();
  };
  qd('.hd-ok').onclick = () => {
    const erro = m => { qd('.hd-erro').textContent = m; qd('.hd-erro').hidden = false; };
    const nome = qd('.hd-nome').value.trim(), codigo = qd('.hd-cod').value.trim();
    if (!nome && !codigo) return erro('Informe o nome ou o código.');
    const hs = rascunho.horarios.filter(x => x.ini || x.fim || (x.local || '').trim());       // linha totalmente vazia é ignorada
    for (const x of hs) {
      const a = Semestre.minutos(x.ini), b = Semestre.minutos(x.fim);
      if (a == null || b == null) return erro('Preencha o início e o fim de cada horário.');
      if (b <= a) return erro('O fim precisa ser depois do início (' + x.ini + '–' + x.fim + ').');
    }
    const d = editId ? Semestre.achar(editId) : Semestre.nova('', semSel());
    Object.assign(d, { nome, codigo, cor: qd('.hd-cor').dataset.mudou ? qd('.hd-cor').value : '', horarios: hs.map(x => ({ dia: Number(x.dia), ini: x.ini, fim: x.fim, local: (x.local || '').trim() })) });
    Semestre.salvar(); dlg.close();
  };

  raiz.addEventListener('click', ev => {
    const alvo = ev.target.closest('[data-id]'), aba = ev.target.closest('[data-sem]'), ac = ev.target.closest('[data-acao]');
    if (aba) { sel = aba.dataset.sem; desenhar(); }
    else if (ac) acaoSemestre(ac.dataset.acao);
    else if (ev.target.closest('.hor-nova')) Vinculo.escolher(semSel());
    else if (alvo) abrir(alvo.dataset.id);
  });

  /* ---------- ⚙ ---------- */
  const CAMPOS = [
    { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    { chave: 'altura', rotulo: 'Altura do quadro (rem)', tipo: 'numero', min: 0, max: 200, dica: 'O quadro fica sempre deste tamanho e rola por dentro. 0 = cresce com o conteúdo.' },
    { chave: 'compactar', rotulo: 'Esconder horas seguidas sem aula', tipo: 'caixa', dica: 'Manhã e noite sem nada no meio? O vazio vira uma faixa estreita.' },
    { chave: 'inicio', rotulo: 'A semana começa no(a)', tipo: 'selecao', numero: true,
      opcoes: [[0, maiuscula(nomeDia(0))], [1, maiuscula(nomeDia(1))], [6, maiuscula(nomeDia(6))]], dica: 'Segunda a sexta aparecem sempre; sábado e domingo só se tiverem aula.' }
  ];
  const mudar = (k, v) => { ctx.ajustar({ [k]: k === 'altura' ? Math.max(0, Number(v) || 0) : v }); desenhar(); Painel.titulo(c().titulo); };
  q('.hor-engrenagem').onclick = () => Painel.abrir({
    id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Horário · as mudanças valem na hora', alvo: raiz,
    campos: CAMPOS, valores: () => Object.assign({}, c(), { inicio: primeiroDia() }), aoMudar: mudar
  });

  document.addEventListener('semestre-mudou', desenhar);
  desenhar();
  return { raiz };
});