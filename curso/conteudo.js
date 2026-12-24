/* Tipo de container "conteudo": o que cada disciplina vai ensinar, em tópicos e subtópicos (níveis livres), com caixa de marcar nos tópicos principais.
   O que faz:
     - ABAS DE SEMESTRE no alto: o atual e os planejados. Abre no semestre planejado (se houver), para você montar o próximo antes de o atual acabar
     - cada disciplina é um cartão: nome, "Agora: <primeiro tópico sem marcar>", anel com o progresso ("3 de 8") e seta para abrir
     - dentro do cartão a lista é editada na própria linha: digite o texto; Enter cria o próximo item; Backspace num item vazio apaga
       Alt + ← / → muda o nível (recuar/avançar), Alt + ↑ / ↓ troca de posição; o botão ⋯ de cada linha mostra as mesmas ações com botões
     - só os tópicos principais têm caixa de marcar; o progresso conta só eles. Subtópicos são só texto
     - GERAR PELA EMENTA: copie o pedido pronto, cole no Claude junto com a ementa, cole a resposta de volta e confira a prévia antes de adicionar.
       Aceita qualquer lista com recuo, "-", "1.", "1.1" ou "#" (ver js/core/topicos.js)
   Os dados ficam em Semestre (js/core/semestre.js), em disciplina.topicos: vão para o Sheets junto com o resto, quando a sincronização estiver ligada.
   A lista tem altura FIXA e rola por dentro, para o quadro não mudar de tamanho (⚙, em rem; 0 = cresce com o conteúdo).
   Configuração (js/paginas.js ou ⚙ do quadro): { titulo, altura }. Estilos em css/conteudo.css (prefixo "cn-"). Regras da lista em js/core/topicos.js. */
Containers.registrar('conteudo', ctx => {
  const h = Util.h;
  const PADRAO = { titulo: 'Conteúdo das disciplinas', altura: 36 };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  let sel = null;                                                  // semestre mostrado (padrão: um planejado, senão o atual)
  const abertos = new Set();                                       // disciplinas abertas (só nesta tela)
  const fechados = new Set();                                      // tópicos com os subtópicos escondidos (só nesta tela)
  let acoesDe = null;                                              // id do tópico com a barra de ações aberta
  let foco = null;                                                 // id do tópico que deve receber o cursor depois de redesenhar
  let silencio = false;                                            // true enquanto SOU eu que estou salvando (não redesenha por cima do que você digita)
  let adicionando = false;                                         // linha de "nova disciplina" aberta

  const semSel = () => {
    if (Semestre.semestres().some(x => x.id === sel)) return sel;
    const plan = Semestre.semestres().filter(x => x.id !== Semestre.vigente());
    return plan.length ? plan[plan.length - 1].id : Semestre.vigente();
  };
  const discs = () => Semestre.doSemestre(semSel());

  const raiz = h('section', 'box cn-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="cn-titulo"></h2>
      <div class="acoes-topo">
        <button type="button" class="mini cn-nova">+ Disciplina</button>
        <button type="button" class="mini cn-engrenagem" title="Configurar" aria-label="Configurar">⚙</button></div></div>
    <div class="cn-abas" role="tablist" aria-label="Semestres"></div>
    <div class="cn-nova-linha" hidden>
      <input type="text" class="cn-nova-nome" placeholder="Nome da disciplina (Enter para criar)" aria-label="Nome da nova disciplina" autocomplete="off" maxlength="120">
      <button type="button" class="mini cn-nova-ok">Criar</button><button type="button" class="mini cn-nova-cancel">Cancelar</button>
    </div>
    <p class="dica cn-vazio" hidden>Nenhuma disciplina neste semestre. Use “+ Disciplina” aqui (ou o quadro de horários) e depois monte os tópicos dela.</p>
    <div class="cn-lista"></div>`;
  const q = s => raiz.querySelector(s);

  const svg = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.keys(attrs).forEach(k => e.setAttribute(k, attrs[k])); return e; };
  function anel(pct) {                                              // círculo de progresso (o número fica ao lado, em texto)
    const R = 11, C = 2 * Math.PI * R;
    const s = svg('svg', { viewBox: '0 0 28 28', width: '28', height: '28', 'aria-hidden': 'true' });
    s.append(svg('circle', { cx: 14, cy: 14, r: R, fill: 'none', 'stroke-width': 3, class: 'cn-anel-fundo' }));
    s.append(svg('circle', { cx: 14, cy: 14, r: R, fill: 'none', 'stroke-width': 3, 'stroke-linecap': 'round', class: 'cn-anel-valor',
      'stroke-dasharray': (C * pct / 100).toFixed(2) + ' ' + C.toFixed(2), transform: 'rotate(-90 14 14)', visibility: pct > 0 ? 'visible' : 'hidden' }));   // 0%: sem a bolinha do traço
    return s;
  }

  // salva sem redesenhar tudo por cima de quem está digitando; estruturais pedem redesenho próprio
  function salvar(redesenhar) {
    silencio = true; try { Semestre.salvar(); } finally { silencio = false; }
    if (redesenhar) desenhar();
  }

  /* ---------- abas de semestre ---------- */
  function desenharAbas() {
    const abas = q('.cn-abas'), atual = semSel(), vig = Semestre.vigente(), varios = Semestre.semestres().length > 1;
    abas.replaceChildren();
    Semestre.semestres().forEach(sm => {
      const b = h('button', 'cn-aba' + (sm.id === atual ? ' ativa' : ''), sm.nome + (sm.id === vig && varios ? ' · atual' : ''));
      b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(sm.id === atual)); b.dataset.sem = sm.id; abas.append(b);
    });
    abas.hidden = !varios;
  }

  /* ---------- a lista de tópicos de uma disciplina ---------- */
  function linha(d, t, nivel) {
    const li = h('li', 'cn-item nivel' + Math.min(nivel, 3)); li.dataset.id = t.id;
    const tem = t.subs.length > 0, fechado = fechados.has(t.id);
    const l = h('div', 'cn-linha' + (t.feito ? ' feito' : ''));
    const seta = h('button', 'cn-seta' + (tem ? '' : ' vazia'), fechado ? '▸' : '▾'); seta.type = 'button'; seta.dataset.a = 'dobrar';
    seta.setAttribute('aria-label', fechado ? 'Mostrar subtópicos' : 'Esconder subtópicos'); seta.setAttribute('aria-expanded', String(!fechado)); if (!tem) { seta.tabIndex = -1; seta.setAttribute('aria-hidden', 'true'); }
    l.append(seta);
    if (nivel === 0) {
      const cx = h('input', 'cn-check'); cx.type = 'checkbox'; cx.checked = t.feito; cx.dataset.a = 'marcar'; cx.setAttribute('aria-label', 'Concluído: ' + (t.nome || 'tópico sem nome'));
      l.append(cx);
    } else l.append(h('span', 'cn-ponto'));
    const tx = h('input', 'cn-texto'); tx.type = 'text'; tx.value = t.nome; tx.maxLength = 200; tx.autocomplete = 'off'; tx.dataset.id = t.id;
    tx.placeholder = nivel === 0 ? 'Novo tópico' : 'Novo subtópico'; tx.setAttribute('aria-label', (nivel === 0 ? 'Tópico' : 'Subtópico') + ' (nível ' + (nivel + 1) + ')');
    l.append(tx);
    const mais = h('button', 'cn-mais', '⋯'); mais.type = 'button'; mais.dataset.a = 'mais'; mais.title = 'Ações deste item'; mais.setAttribute('aria-label', 'Ações deste item'); mais.setAttribute('aria-expanded', String(acoesDe === t.id));
    l.append(mais);
    li.append(l);
    if (acoesDe === t.id) {
      const barra = h('div', 'cn-acoes');
      [['sub', '+ Subtópico'], ['cima', '↑ Subir'], ['baixo', '↓ Descer'], ['recuar', '→ Recuar'], ['avancar', '← Avançar'], ['apagar', 'Apagar']].forEach(([a, r]) => {
        const b = h('button', 'cn-bt' + (a === 'apagar' ? ' perigo' : ''), r); b.type = 'button'; b.dataset.a = a; barra.append(b);
      });
      li.append(barra);
    }
    if (tem && !fechado) li.append(lista(d, t.subs, nivel + 1));
    return li;
  }
  function lista(d, ts, nivel) {
    const ul = h('ul', 'cn-ul'); ul.dataset.disc = d.id;
    ts.forEach(t => ul.append(linha(d, t, nivel)));
    return ul;
  }

  /* ---------- cartão da disciplina ---------- */
  function cartao(d) {
    const aberto = abertos.has(d.id), p = Topicos.progresso(d.topicos), prox = Topicos.proximo(d.topicos);
    const card = h('div', 'cn-card' + (aberto ? '' : ' fechado')); card.style.setProperty('--cor', Semestre.cor(d)); card.dataset.disc = d.id;
    const cab = h('button', 'cn-cab'); cab.type = 'button'; cab.dataset.a = 'abrir'; cab.setAttribute('aria-expanded', String(aberto));
    cab.append(h('i'));
    const meio = h('span', 'cn-cab-meio');
    meio.append(h('span', 'cn-nome', (d.codigo ? d.codigo + ' · ' : '') + (d.nome || (d.codigo ? '' : '(sem nome)'))));
    let sub;
    if (!p.total) sub = 'Sem tópicos ainda';
    else if (!prox) sub = 'Todos os tópicos concluídos ✓';
    else sub = 'Agora: ' + (prox.nome || '(sem nome)');
    meio.append(h('span', 'cn-agora', sub));
    cab.append(meio);
    const prog = h('span', 'cn-prog'); if (p.total) prog.append(anel(p.pct), h('span', 'cn-prog-txt', p.feitos + ' de ' + p.total));   // sem tópicos: sem anel (o texto abaixo do nome já diz)
    prog.title = p.total ? p.pct + '% dos tópicos principais concluídos' : '';
    cab.append(prog, h('span', 'cn-chev', aberto ? '▾' : '▸'));
    card.append(cab);
    if (aberto) {
      const corpo = h('div', 'cn-corpo');
      if (!d.topicos.length) corpo.append(h('p', 'dica cn-sem', 'Comece com “+ Tópico” ou use “Gerar pela ementa”.'));
      else corpo.append(lista(d, d.topicos, 0));
      const rodape = h('div', 'cn-rodape');
      const add = h('button', 'mini', '+ Tópico'); add.type = 'button'; add.dataset.a = 'novo-topico';
      const ger = h('button', 'mini', 'Gerar pela ementa'); ger.type = 'button'; ger.dataset.a = 'gerar'; ger.title = 'Copie o pedido para o Claude e cole a resposta aqui';
      rodape.append(add, ger);
      if (d.topicos.length) {
        const cop = h('button', 'mini', 'Copiar como texto'); cop.type = 'button'; cop.dataset.a = 'copiar'; cop.title = 'Copia a lista (com recuo) para guardar ou colar em outro lugar';
        rodape.append(cop);
      }
      corpo.append(rodape);
      card.append(corpo);
    }
    return card;
  }

  function desenhar() {
    // sobras: itens sem texto (um Enter a mais) saem, menos o que você está digitando agora
    const digitando = document.activeElement && document.activeElement.classList.contains('cn-texto') ? document.activeElement.dataset.id : null;
    const mantem = foco || digitando;
    if (discs().reduce((n, d) => n + Topicos.limpar(d.topicos, mantem), 0)) { silencio = true; try { Semestre.salvar(); } finally { silencio = false; } }
    q('.cn-titulo').textContent = c().titulo;
    desenharAbas();
    const ds = discs(), lst = q('.cn-lista'), alt = Number(c().altura);
    lst.style.height = alt > 0 ? alt + 'rem' : '';
    q('.cn-vazio').hidden = ds.length > 0;
    lst.replaceChildren(...ds.map(cartao));
    q('.cn-nova-linha').hidden = !adicionando;
    if (foco) {                                                   // devolve o cursor ao item certo
      const el = lst.querySelector('.cn-texto[data-id="' + foco + '"]'); foco = null;
      if (el) { el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch { /* campo sem seleção */ } }
    }
  }

  /* ---------- ações ---------- */
  const disc = el => { const x = el.closest('[data-disc]'); return x ? Semestre.achar(x.dataset.disc) : null; };
  const idDe = el => { const x = el.closest('.cn-item'); return x ? x.dataset.id : null; };

  function novoIrmaoDepois(d, id) {                               // Enter: cria um item logo depois deste (no mesmo nível)
    const r = Topicos.achar(d.topicos, id); if (!r) return;
    const t = Topicos.criar(''); r.irmaos.splice(r.i + 1, 0, t); foco = t.id; salvar(true);
  }
  function apagar(d, id, focarAnterior) {
    const r = Topicos.achar(d.topicos, id); if (!r) return;
    if (r.no.subs.length && !confirm('Apagar “' + (r.no.nome || 'este item') + '” e os ' + Topicos.contar(r.no.subs) + ' subitem(ns) dentro dele?')) return;
    const ant = r.i > 0 ? r.irmaos[r.i - 1] : null;
    Topicos.remover(d.topicos, id); acoesDe = null;
    if (focarAnterior && ant) { let u = ant; while (u.subs.length && !fechados.has(u.id)) u = u.subs[u.subs.length - 1]; foco = u.id; }
    salvar(true);
  }
  function mexer(d, id, op) {
    if (op === 'recuar') { const r = Topicos.achar(d.topicos, id); if (r && r.i > 0) fechados.delete(r.irmaos[r.i - 1].id); }   // o item de cima abre, para você ver onde ele entrou
    const ok = op === 'cima' ? Topicos.mover(d.topicos, id, -1) : op === 'baixo' ? Topicos.mover(d.topicos, id, 1)
      : op === 'recuar' ? Topicos.recuar(d.topicos, id) : Topicos.avancar(d.topicos, id);
    if (!ok) { aviso(op === 'recuar' ? 'Não dá para recuar: precisa de um item acima, e o limite é de ' + Topicos.MAX_NIVEL + ' níveis.' : 'Esse item já está no limite.'); return; }
    foco = id; salvar(true);
  }
  function aviso(t) { const el = h('p', 'cn-aviso', t); el.setAttribute('role', 'status'); const alvo = q('.cn-lista'); alvo.parentNode.insertBefore(el, alvo); setTimeout(() => el.remove(), 3500); }

  raiz.addEventListener('click', ev => {
    const a = ev.target.closest('[data-a]'), aba = ev.target.closest('[data-sem]');
    if (aba) { sel = aba.dataset.sem; desenhar(); return; }
    if (!a) return;
    const d = disc(a); if (!d) return;
    const id = idDe(a), op = a.dataset.a;
    if (op === 'abrir') { if (abertos.has(d.id)) abertos.delete(d.id); else abertos.add(d.id); desenhar(); }
    else if (op === 'dobrar') { if (fechados.has(id)) fechados.delete(id); else fechados.add(id); desenhar(); }
    else if (op === 'mais') { acoesDe = acoesDe === id ? null : id; desenhar(); }
    else if (op === 'novo-topico') { const t = Topicos.criar(''); d.topicos.push(t); foco = t.id; salvar(true); }
    else if (op === 'sub') { const r = Topicos.achar(d.topicos, id); if (!r) return; if (r.nivel + 1 >= Topicos.MAX_NIVEL) { aviso('Limite de ' + Topicos.MAX_NIVEL + ' níveis.'); return; } const t = Topicos.criar(''); r.no.subs.push(t); fechados.delete(id); foco = t.id; salvar(true); }
    else if (op === 'apagar') apagar(d, id, false);
    else if (['cima', 'baixo', 'recuar', 'avancar'].includes(op)) mexer(d, id, op);
    else if (op === 'gerar') abrirGerar(d);
    else if (op === 'copiar') copiar(Topicos.paraTexto(d.topicos), a);
  });
  raiz.addEventListener('change', ev => {
    const el = ev.target, d = disc(el), id = idDe(el); if (!d || !id) return;
    const r = Topicos.achar(d.topicos, id); if (!r) return;
    if (el.dataset.a === 'marcar') { r.no.feito = el.checked; salvar(true); }                // redesenha: muda o "Agora" e o progresso
    else if (el.classList.contains('cn-texto')) { r.no.nome = el.value.trim(); salvar(false); }
  });
  raiz.addEventListener('keydown', ev => {
    const el = ev.target; if (!el.classList.contains('cn-texto')) return;
    const d = disc(el), id = el.dataset.id; if (!d) return;
    const r = Topicos.achar(d.topicos, id); if (!r) return;
    if (ev.key === 'Enter' && !ev.isComposing) {
      ev.preventDefault(); r.no.nome = el.value.trim();
      if (!r.no.nome && r.nivel > 0) { mexer(d, id, 'avancar'); return; }                     // Enter num subitem vazio: sobe um nível (como no Notion)
      if (!r.no.nome) return;
      novoIrmaoDepois(d, id);
    } else if (ev.key === 'Backspace' && !el.value) { ev.preventDefault(); apagar(d, id, true); }
    else if (ev.altKey && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(ev.key)) {
      ev.preventDefault(); r.no.nome = el.value.trim();
      mexer(d, id, { ArrowUp: 'cima', ArrowDown: 'baixo', ArrowRight: 'recuar', ArrowLeft: 'avancar' }[ev.key]);
    } else if (ev.key === 'Escape') el.blur();
  });

  async function copiar(txt, botao) {
    const antes = botao ? botao.textContent : '';
    try { await navigator.clipboard.writeText(txt); if (botao) { botao.textContent = 'Copiado ✓'; setTimeout(() => { botao.textContent = antes; }, 1800); } return true; }
    catch { if (botao) { botao.textContent = 'Não consegui copiar'; setTimeout(() => { botao.textContent = antes; }, 2200); } return false; }
  }

  /* ---------- nova disciplina (neste semestre) ---------- */
  const abrirNova = () => { adicionando = true; desenhar(); q('.cn-nova-nome').focus(); };
  const fecharNova = () => { adicionando = false; q('.cn-nova-nome').value = ''; desenhar(); };
  function criarDisc() {
    const nome = q('.cn-nova-nome').value.trim(); if (!nome) { q('.cn-nova-nome').focus(); return; }
    const d = Semestre.nova(nome, semSel()); abertos.add(d.id); adicionando = false; q('.cn-nova-nome').value = '';
    salvar(true);
  }
  q('.cn-nova').onclick = () => Vinculo.escolher(semSel());
  q('.cn-nova-ok').onclick = criarDisc;
  q('.cn-nova-cancel').onclick = fecharNova;
  q('.cn-nova-nome').addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); criarDisc(); } else if (ev.key === 'Escape') fecharNova(); });

  /* ---------- gerar pela ementa (pop-up) ---------- */
  const dlg = Util.dialogo('dlg-cn', `
    <div class="dlg-corpo">
      <div class="dlg-topo"><h2 class="cg-tit">Gerar pela ementa</h2><button type="button" class="fechar">Fechar</button></div>
      <div class="pl-form cg-form">
        <p class="cg-passo"><b>1.</b> Cole aqui o programa (ementa) da disciplina. Ele entra sozinho no pedido.</p>
        <textarea class="cg-ementa" rows="5" spellcheck="false" aria-label="Programa da disciplina" placeholder="Cole o programa do curso aqui"></textarea>
        <p class="cg-passo"><b>2.</b> Copie o pedido e cole na IA.</p>
        <textarea class="cg-pedido" rows="6" readonly spellcheck="false" aria-label="Pedido para o Claude"></textarea>
        <div><button type="button" class="pl-btn cg-copiar">Copiar pedido</button></div>
        <p class="cg-passo"><b>3.</b> Cole aqui a resposta (ou qualquer lista com recuo).</p>
        <textarea class="cg-resposta" rows="8" spellcheck="false" aria-label="Resposta do Claude" placeholder="- Tópico principal&#10;  - Subtópico"></textarea>
        <p class="cg-passo"><b>4.</b> Confira a prévia.</p>
        <div class="cg-previa" aria-live="polite"></div>
        <fieldset class="cg-modo"><legend class="cg-leg">O que fazer com a lista</legend>
          <label class="teste"><input type="radio" name="cg-modo" value="juntar" checked> Adicionar ao que já existe</label>
          <label class="teste"><input type="radio" name="cg-modo" value="trocar"> Substituir os tópicos atuais</label>
        </fieldset>
        <p class="pl-erro cg-erro" role="alert" hidden></p>
        <div class="pl-btns"><span class="grow"></span><button type="button" class="pl-btn cg-cancel">Cancelar</button><button type="button" class="pl-btn pri cg-ok">Adicionar</button></div>
      </div>
    </div>`);
  const qg = s => dlg.querySelector(s);
  let discGerar = null, lido = { lista: [], total: 0 };
  function previa(lista, ul) { lista.forEach(t => { const li = h('li', null, t.nome); if (t.subs.length) { const u = h('ul'); previa(t.subs, u); li.append(u); } ul.append(li); }); }
  function atualizarPrevia() {
    lido = Topicos.parsear(qg('.cg-resposta').value);
    const box = qg('.cg-previa'); box.replaceChildren();
    if (!lido.total) { box.append(h('p', 'dica', 'Nada para mostrar ainda.')); return; }
    box.append(h('p', 'cg-conta', lido.lista.length + ' tópico(s) principal(is) · ' + lido.total + ' item(ns) no total'));
    const ul = h('ul', 'cg-arvore'); previa(lido.lista, ul); box.append(ul);
  }
  /* refaz o pedido com o nome da disciplina e o programa digitado */
  function atualizarPedido() { const d = Semestre.achar(discGerar); qg('.cg-pedido').value = Topicos.pedido(d ? (d.nome || d.codigo || '') : '', qg('.cg-ementa').value); }
  function abrirGerar(d) {
    discGerar = d.id;
    qg('.cg-tit').textContent = 'Gerar pela ementa · ' + (d.nome || d.codigo || 'disciplina');
    qg('.cg-ementa').value = ''; atualizarPedido();
    qg('.cg-resposta').value = ''; qg('.cg-erro').hidden = true;
    dlg.querySelector('input[value="juntar"]').checked = true;
    atualizarPrevia(); dlg.showModal();
  }
  qg('.cg-copiar').onclick = async e => { const ok = await copiar(qg('.cg-pedido').value, e.currentTarget); if (!ok) { qg('.cg-pedido').focus(); qg('.cg-pedido').select(); } };
  qg('.cg-ementa').addEventListener('input', atualizarPedido);
  qg('.cg-resposta').addEventListener('input', atualizarPrevia);
  qg('.cg-cancel').onclick = () => dlg.close();
  qg('.cg-ok').onclick = () => {
    const d = Semestre.achar(discGerar), erro = qg('.cg-erro');
    if (!d) { dlg.close(); return; }
    if (!lido.total) { erro.textContent = 'Cole a lista de tópicos primeiro.'; erro.hidden = false; return; }
    const trocar = dlg.querySelector('input[name="cg-modo"]:checked').value === 'trocar';
    if (trocar && d.topicos.length && !confirm('Substituir os ' + Topicos.contar(d.topicos) + ' item(ns) atuais pela lista nova?')) return;
    d.topicos = trocar ? lido.lista : d.topicos.concat(lido.lista);
    abertos.add(d.id); salvar(true); dlg.close();
  };

  /* ---------- ⚙ ---------- */
  const CAMPOS = [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    { chave: 'altura', rotulo: 'Altura da lista (rem)', tipo: 'numero', min: 0, max: 200, dica: 'O quadro fica sempre deste tamanho e a lista rola por dentro. 0 = cresce com o conteúdo. 1 rem ≈ 16 px.' }];
  q('.cn-engrenagem').onclick = () => Painel.abrir({
    id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Conteúdo · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: () => Object.assign({}, c()),
    aoMudar: (k, v) => { ctx.ajustar({ [k]: v }); desenhar(); Painel.titulo(c().titulo); }
  });

  document.addEventListener('semestre-mudou', () => { if (!silencio) desenhar(); });
  if (discs().length === 1) abertos.add(discs()[0].id);
  desenhar();
  return { raiz };
});