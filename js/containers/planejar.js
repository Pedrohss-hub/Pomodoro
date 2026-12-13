/* Planejadores (aba Planejar): quatro blocos pequenos, cada um uma calculadora que você pode criar pelo "+ Contêiner". O que você digita fica na configuração do
   bloco (Armazém, chave "containers"), não na planilha. As contas estão em js/core/planejar.js.
   - 'previsao'  "Gasto previsto" (ex.: transporte): período, itens com tarifa, desconto (meia) e quantas vezes usa em cada dia da semana; folgas (datas sem uso); cartões com
                 saldo → quanto falta recarregar. Botão "Lançar como gasto previsto" cria UM lançamento previsto (fonte Automática dos lançamentos).
   - 'compras'   "Lista de compras": o que pretende comprar (nome, preço, prioridade, grupo, link, comprado), com total pendente, por prioridade e por grupo.
   - 'salario'   "Dividir o salário": o salário e para onde vai cada parte (em % ou em valor), com a sobra e uma rosca.
   - 'simulador' "À vista × parcelado": juros embutidos, valor presente das parcelas pelo rendimento do seu dinheiro e quem sai mais barato.
   Valores no formato de js/core/moeda.js (.valor: ocultar valores). Estilo: css/planejar.css (pj-*), reaproveitando iv-tabela e lc-chip. Carregue depois de planejar.js. */
(() => {
  const h = Util.h, clone = o => JSON.parse(JSON.stringify(o));
  const novoId = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const p2 = n => String(n).padStart(2, '0'), isoDe = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const fPct = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 }), fPct2 = new Intl.NumberFormat(undefined, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fData = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const dataDeIso = iso => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
  const entrada = (valor, aoMudar, o = {}) => {                       // campo de texto que só avisa ao terminar (change); não refaz a tela
    const i = h('input'); i.type = o.tipo || 'text'; if (o.tipo !== 'date') i.inputMode = o.num ? 'decimal' : 'text'; i.value = valor == null ? '' : String(valor).replace(o.num ? '.' : '\u0000', ',');
    if (o.ph) i.placeholder = o.ph; if (o.rotulo) i.setAttribute('aria-label', o.rotulo); if (o.max) i.maxLength = o.max; if (o.cls) i.className = o.cls;
    i.onchange = () => aoMudar(i.value.trim()); if (o.vivo) i.oninput = () => aoMudar(i.value.trim(), true); return i;
  };
  const campo = (rot, el, cls) => { const l = h('label', 'lc-campo' + (cls ? ' ' + cls : '')); l.append(h('span', null, rot), el); return l; };
  const chip = (rot, v, cls, extra) => { const e = h('div', 'lc-chip ' + (cls || '')); e.append(h('span', 'lc-chip-rot', rot), typeof v === 'string' ? h('strong', null, v) : v); if (extra) e.append(h('span', 'lc-chip-extra', extra)); return e; };
  const botao = (txt, fn, cls, titulo) => { const b = h('button', cls || 'mini', txt); b.type = 'button'; if (titulo) b.title = b.ariaLabel = titulo; b.onclick = fn; return b; };
  const num = v => { const n = Planejar.paraNumero(v); return Number.isFinite(n) ? n : null; };
  // campos com afixo: dinheiro ganha o símbolo da moeda escolhida antes do número e mostra 1.234,50 ao sair do campo; % ganha o "%" depois
  const fNum = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const simbolo = () => { const cod = Moeda.codigo(); if (!cod) return ''; try { const p = new Intl.NumberFormat(undefined, { style: 'currency', currency: cod }).formatToParts(0).find(x => x.type === 'currency'); return p ? p.value : cod; } catch (e) { return cod; } };
  const afixo = (el, txt, fim, moeda) => { const w = h('span', 'pj-din' + (fim ? ' fim' : '')), a = h('span', 'pj-pre', txt); if (moeda) { a.dataset.moeda = '1'; a.textContent = simbolo(); a.hidden = !a.textContent; } w.append(...(fim ? [el, a] : [a, el])); return w; };
  const din = (valor, aoMudar, o = {}) => { const i = entrada('', aoMudar, Object.assign({}, o, { num: true })), n = num(valor); i.value = n == null ? '' : fNum.format(n); i.addEventListener('change', () => { const m = num(i.value); if (m != null) i.value = fNum.format(m); }); return afixo(i, '', false, true); };
  const pctEnt = (valor, aoMudar, o = {}) => afixo(entrada(valor, aoMudar, Object.assign({}, o, { num: true })), '%', true, false);
  const aplicarMoeda = () => { const s = simbolo(); document.querySelectorAll('.pj-pre[data-moeda]').forEach(e => { e.textContent = s; e.hidden = !s; }); document.querySelectorAll('.pj-semmoeda').forEach(e => { e.hidden = !!Moeda.codigo(); }); };
  document.addEventListener('moeda-mudou', aplicarMoeda);
  const molde = (ctx, classe, titulo) => {
    const raiz = h('section', 'box pj-box ' + classe);
    raiz.innerHTML = `<div class="box-topo"><h2 class="pj-titulo"></h2><div class="acoes-topo"><button type="button" class="mini pj-engrenagem" title="Configurar" aria-label="Configurar ${titulo}">⚙</button></div></div><p class="pj-semmoeda" hidden>Moeda não escolhida: os valores aparecem só como número. Escolha em Configurações (⚙ do topo) → Esta página → Moeda e valores.</p><div class="pj-corpo"></div>`;
    raiz.querySelector('.pj-semmoeda').hidden = !!Moeda.codigo();
    return raiz;
  };
  const abrirCfg = (ctx, raiz, c, subtitulo, extraCampos = []) => raiz.querySelector('.pj-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo, alvo: raiz,
    campos: [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' }].concat(extraCampos), valores: c, aoMudar: (k, v) => { ctx.ajustar({ [k]: v }); raiz.querySelector('.pj-titulo').textContent = c().titulo; Painel.titulo(c().titulo); } });
  const aoMudarMoeda = (raiz, fn) => ['moeda-mudou', 'valores-ocultos'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) fn(); }));

  /* ========================= gasto previsto ========================= */
  Containers.registrar('previsao', ctx => {
    const PADRAO = { titulo: 'Gasto previsto', de: '', ate: '', itens: [], cartoes: [], folgas: [], categoria: '', fonte: '' };
    const c = () => Object.assign({}, PADRAO, ctx.def());
    const hoje = new Date();
    let itens = clone(c().itens), cartoes = clone(c().cartoes), folgas = (c().folgas || []).slice(), de = c().de || isoDe(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), ate = c().ate || isoDe(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0));
    let msg = '', pedindo = false, timer = 0, ocupado = false, vivos = null;
    const raiz = molde(ctx, 'pj-previsao', 'o gasto previsto'), corpo = raiz.querySelector('.pj-corpo');
    const persistir = () => ctx.ajustar({ itens, cartoes, folgas, de, ate });
    const nomes = Planejar.nomesDosDias(), fonteLanc = () => { const id = c().fonte || (Fontes.obter('transacoes') ? 'transacoes' : ''); return id && Fontes.obter(id) && Fontes.obter(id).modo === 'auto' ? id : ''; };

    function atualizar() {                                              // só os números; não mexe nos campos que você está digitando
      if (!vivos) return;
      const r = Planejar.previsao({ itens, de, ate, folgas });
      r.linhas.forEach((l, i) => { const v = vivos.linhas[i]; if (v) { v.viagens.textContent = String(l.viagens); v.custo.replaceChildren(Moeda.valor(l.custo)); } });
      vivos.dias.forEach((e, k) => { e.textContent = String(r.dias[nomes[k].i]); });
      let falta = 0, saldo = 0;
      cartoes.forEach((k, i) => { const gasto = r.porCartao[k.nome] || 0, s = num(k.saldo) || 0, v = vivos.cartoes[i]; saldo += s; falta += Math.max(0, gasto - s);
        if (v) { v.gasto.replaceChildren(Moeda.valor(gasto)); v.sit.replaceChildren(); v.sit.className = 'num ' + (gasto > s ? 'desce' : 'sobe'); v.sit.append(gasto > s ? '▼ falta ' : '▲ sobra ', Moeda.valor(Math.abs(s - gasto))); } });
      vivos.chips.replaceChildren(chip('Gasto previsto', Moeda.valor(r.total)), chip('Saldo nos cartões', Moeda.valor(saldo)), chip('Falta recarregar', Moeda.valor(falta), falta > 0 ? 'negativo' : 'entrada'));
      const sem = r.porCartao[''] || 0; vivos.sem.textContent = sem > 0 && cartoes.length ? 'Há gasto sem cartão escolhido: ' + Moeda.formatar(sem) + '.' : '';
    }
    function render() {
      raiz.querySelector('.pj-titulo').textContent = c().titulo; corpo.replaceChildren(); vivos = { linhas: [], cartoes: [], dias: [] };
      const topo = h('div', 'lc-linha'), fde = entrada(de, v => { if (v) { de = v; persistir(); atualizar(); } }, { tipo: 'date', rotulo: 'Início do período' }), fate = entrada(ate, v => { if (v) { ate = v; persistir(); atualizar(); } }, { tipo: 'date', rotulo: 'Fim do período' });
      topo.append(campo('De', fde), campo('Até', fate)); vivos.chips = h('div', 'lc-totais'); corpo.append(topo, vivos.chips);
      // itens
      const tb = h('table', 'iv-tabela pj-tabela'), cab = h('tr'); ['Item', 'Cartão', 'Tarifa', 'Desc. %'].concat(nomes.map(n => n.nome), ['Viagens', 'Gasto', '']).forEach((x, i) => { const th = h('th', i > 1 ? 'num' : '', x); th.scope = 'col'; cab.append(th); }); const th0 = h('thead'); th0.append(cab); tb.append(th0);
      const tbody = h('tbody');
      itens.forEach((it, i) => {
        const tr = h('tr'), td = el => { const t = h('td'); t.append(el); return t; };
        const sel = h('select'); sel.setAttribute('aria-label', 'Cartão do item'); sel.append(new Option('—', '')); cartoes.forEach(k => sel.append(new Option(k.nome, k.nome))); sel.value = it.cartao || ''; sel.onchange = () => { it.cartao = sel.value; persistir(); atualizar(); };
        tr.append(td(entrada(it.nome, v => { it.nome = v; persistir(); }, { rotulo: 'Nome do item', ph: 'Ex.: ônibus', max: 40 })), td(sel), td(din(it.tarifa, v => { it.tarifa = num(v) == null ? '' : num(v); persistir(); atualizar(); }, { num: true, rotulo: 'Tarifa por uso', ph: '0,00', cls: 'pj-n' })), td(pctEnt(it.desconto, v => { it.desconto = num(v) == null ? '' : num(v); persistir(); atualizar(); }, { num: true, rotulo: 'Desconto em % (50 = meia)', ph: '0', cls: 'pj-n' })));
        it.usos = (it.usos && it.usos.length === 7 ? it.usos : [0, 0, 0, 0, 0, 0, 0]);
        nomes.forEach(n => tr.append(td(entrada(it.usos[n.i] || '', v => { it.usos[n.i] = num(v) || 0; persistir(); atualizar(); }, { num: true, rotulo: 'Usos na ' + n.nome, ph: '0', cls: 'pj-n pj-dia' }))));
        const viagens = h('td', 'num'), custo = h('td', 'num'); tr.append(viagens, custo, td(botao('✕', () => { itens.splice(i, 1); persistir(); render(); atualizar(); }, 'mini', 'Remover ' + (it.nome || 'item')))); vivos.linhas.push({ viagens, custo }); tbody.append(tr);
      });
      const rd = h('tr', 'pj-dias'); rd.append(h('th', null, 'Dias no período')); for (let k = 0; k < 3; k++) rd.append(h('td')); nomes.forEach(() => { const t = h('td', 'num'); vivos.dias.push(t); rd.append(t); }); rd.append(h('td'), h('td'), h('td')); tbody.append(rd);
      tb.append(tbody); const rol = h('div', 'iv-rolagem'); rol.append(tb); corpo.append(rol);
      const acoes = h('div', 'lc-acoes'); acoes.append(botao('+ Item', () => { itens.push({ id: novoId(), nome: '', tarifa: '', desconto: '', cartao: '', usos: [0, 0, 0, 0, 0, 0, 0] }); persistir(); render(); atualizar(); }, 'gx-btn')); corpo.append(acoes);
      // folgas
      const fl = h('div', 'pj-folgas'); fl.append(h('span', 'pj-sub', 'Dias sem uso (feriados, folgas):'));
      folgas.slice().sort().forEach(f => { const ch = h('span', 'pj-ficha', fData.format(dataDeIso(f))); ch.append(botao('✕', () => { folgas = folgas.filter(x => x !== f); persistir(); render(); atualizar(); }, 'mini', 'Remover folga de ' + f)); fl.append(ch); });
      const fnova = entrada('', v => { if (v && !folgas.includes(v)) { folgas.push(v); persistir(); render(); atualizar(); } }, { tipo: 'date', rotulo: 'Adicionar dia sem uso' }); fl.append(fnova); corpo.append(fl);
      // cartões
      corpo.append(h('h3', 'pj-sub2', 'Saldo dos cartões'));
      const tc = h('table', 'iv-tabela pj-tabela'), c0 = h('tr'); ['Cartão', 'Saldo atual', 'Gasto previsto', 'Situação', ''].forEach((x, i) => { const th = h('th', i > 0 && i < 4 ? 'num' : '', x); th.scope = 'col'; c0.append(th); }); const t0 = h('thead'); t0.append(c0); tc.append(t0); const cb = h('tbody');
      cartoes.forEach((k, i) => { const tr = h('tr'), td = el => { const t = h('td'); t.append(el); return t; };
        const gasto = h('td', 'num'), sit = h('td', 'num'); tr.append(td(entrada(k.nome, v => { if (!v) return; const velho = k.nome; k.nome = v; itens.forEach(it => { if (it.cartao === velho) it.cartao = v; }); persistir(); render(); atualizar(); }, { rotulo: 'Nome do cartão', ph: 'Ex.: bilhete único', max: 40 })), td(din(k.saldo, v => { k.saldo = num(v) == null ? '' : num(v); persistir(); atualizar(); }, { num: true, rotulo: 'Saldo atual', ph: '0,00', cls: 'pj-n' })), gasto, sit, td(botao('✕', () => { itens.forEach(it => { if (it.cartao === k.nome) it.cartao = ''; }); cartoes.splice(i, 1); persistir(); render(); atualizar(); }, 'mini', 'Remover ' + k.nome)));
        vivos.cartoes.push({ gasto, sit }); cb.append(tr); });
      tc.append(cb); const rc = h('div', 'iv-rolagem'); rc.append(tc); corpo.append(rc);
      const ac2 = h('div', 'lc-acoes'); ac2.append(botao('+ Cartão', () => { let n = 1; while (cartoes.some(k => k.nome === 'Cartão ' + n)) n++; cartoes.push({ nome: 'Cartão ' + n, saldo: '' }); persistir(); render(); atualizar(); }, 'gx-btn')); corpo.append(ac2);
      vivos.sem = h('p', 'pj-aviso'); corpo.append(vivos.sem);
      // lançar como previsto
      const fid = fonteLanc();
      if (fid) { const l = h('div', 'lc-linha'), cat = entrada(c().categoria, v => ctx.ajustar({ categoria: v }), { rotulo: 'Categoria do lançamento', ph: 'Categoria (opcional)', max: 40 });
        l.append(campo('Categoria', cat), botao(pedindo ? 'Lançar agora?' : '↗ Lançar como gasto previsto', lancar, 'mini' + (pedindo ? ' perigo' : ''), 'Cria um lançamento previsto com o gasto total, na data final do período')); corpo.append(l); }
      const m = h('p', 'pj-aviso'); m.textContent = msg; m.setAttribute('aria-live', 'polite'); corpo.append(m);
    }
    function lancar() {
      if (ocupado) return;
      if (!pedindo) { pedindo = true; clearTimeout(timer); timer = setTimeout(() => { pedindo = false; render(); atualizar(); }, 4000); render(); return atualizar(); }
      pedindo = false; clearTimeout(timer);
      const total = Planejar.previsao({ itens, de, ate, folgas }).total; if (!(total > 0)) { msg = 'Não há gasto previsto para lançar.'; render(); return atualizar(); }
      ocupado = true; msg = 'Lançando…'; render(); atualizar();
      (async () => { try { const reg = { data: ate, valor: Math.round(total * 100) / 100, tipo: 'Saída', descricao: c().titulo + ' (' + fData.format(dataDeIso(de)) + ' a ' + fData.format(dataDeIso(ate)) + ')', previsto: true }; if (c().categoria) reg.categoria = c().categoria; await Fontes.gravar(fonteLanc(), reg); msg = 'Lançamento previsto criado em ' + fData.format(dataDeIso(ate)) + '.'; }
        catch (err) { msg = /internet|conexão/i.test(err.message) ? 'Sem conexão: nada foi lançado.' : err.message; } ocupado = false; render(); atualizar(); })();
    }
    abrirCfg(ctx, raiz, c, 'Gasto previsto · as mudanças valem na hora'); aoMudarMoeda(raiz, atualizar);
    return { raiz, iniciar() { render(); atualizar(); }, aparecer() { atualizar(); } };
  });

  /* ========================= lista de compras ========================= */
  Containers.registrar('compras', ctx => {
    const PADRAO = { titulo: 'Lista de compras', itens: [] }, c = () => Object.assign({}, PADRAO, ctx.def());
    let itens = clone(c().itens), filtro = 'pendentes', editando = null, apagando = null, timer = 0;
    const PRIO = [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']], ordemP = { alta: 0, media: 1, baixa: 2 };
    const raiz = molde(ctx, 'pj-compras', 'a lista de compras'), corpo = raiz.querySelector('.pj-corpo'), persistir = () => ctx.ajustar({ itens });
    const fNome = entrada('', () => {}, { rotulo: 'O que comprar', ph: 'Ex.: placa de vídeo', max: 60 }), fPrecoW = din('', () => {}, { rotulo: 'Preço', ph: '0,00' }), fPreco = fPrecoW.querySelector('input'), fGrupo = entrada('', () => {}, { rotulo: 'Grupo', ph: 'Ex.: PC (opcional)', max: 30 }), fLink = entrada('', () => {}, { rotulo: 'Link', ph: 'https://… (opcional)', max: 300 });
    const fPrio = h('select'); fPrio.setAttribute('aria-label', 'Prioridade'); PRIO.forEach(([k, t]) => fPrio.append(new Option(t, k))); fPrio.value = 'media';
    const bSalvar = botao('Adicionar', salvar, 'lc-salvar'), bCancelar = botao('Cancelar', () => { editando = null; limpar(); render(); }); bCancelar.hidden = true;
    const form = h('div', 'pj-form'), l1 = h('div', 'lc-linha'), l2 = h('div', 'lc-linha'), ac = h('div', 'lc-acoes');
    l1.append(campo('O que', fNome, 'lc-desc-c'), campo('Preço', fPrecoW, 'lc-valor-c'), campo('Prioridade', fPrio)); l2.append(campo('Grupo', fGrupo), campo('Link', fLink, 'lc-desc-c')); ac.append(bSalvar, bCancelar); form.append(l1, l2, ac);
    corpo.append(form); const topo = h('div', 'lc-totais'), barra = h('div', 'iv-barra'), lista = h('div', 'iv-rolagem'); corpo.append(topo, barra, lista);
    function limpar() { fNome.value = fPreco.value = fGrupo.value = fLink.value = ''; fPrio.value = 'media'; bSalvar.textContent = 'Adicionar'; bCancelar.hidden = true; }
    function salvar() {
      const nome = fNome.value.trim(); if (!nome) return; const preco = num(fPreco.value); let link = fLink.value.trim();
      if (link) { try { const u = new URL(link); if (!/^https?:$/.test(u.protocol)) link = ''; } catch (e) { link = ''; } }                      // só links http(s)
      const reg = { nome, preco: preco == null ? '' : preco, prioridade: fPrio.value, grupo: fGrupo.value.trim(), link };
      if (editando) Object.assign(editando, reg); else itens.push(Object.assign({ id: novoId(), comprado: false }, reg));
      editando = null; persistir(); limpar(); render();
    }
    function render() {
      raiz.querySelector('.pj-titulo').textContent = c().titulo;
      const t = Planejar.totaisCompras(itens); topo.replaceChildren(chip('Falta comprar', Moeda.valor(t.pendente)), chip('Já comprado', Moeda.valor(t.comprado), 'entrada'));
      PRIO.forEach(([k, n]) => { if (t.prioridade[k]) topo.append(chip('Prioridade ' + n.toLowerCase(), Moeda.valor(t.prioridade[k]))); }); Object.entries(t.grupos).forEach(([g, v]) => topo.append(chip(g, Moeda.valor(v))));
      barra.replaceChildren(); const pills = h('div', 'iv-pills'); [['pendentes', 'Falta comprar'], ['comprados', 'Comprados'], ['todos', 'Todos']].forEach(([k, tx]) => { const b = h('button', 'iv-pill' + (filtro === k ? ' ativa' : ''), tx); b.type = 'button'; b.setAttribute('aria-pressed', String(filtro === k)); b.onclick = () => { filtro = k; render(); }; pills.append(b); }); barra.append(pills);
      const vis = itens.filter(i => filtro === 'todos' || (filtro === 'comprados') === !!i.comprado).sort((a, b) => (ordemP[a.prioridade] ?? 1) - (ordemP[b.prioridade] ?? 1) || String(a.nome).localeCompare(b.nome));
      lista.replaceChildren(); const tb = h('table', 'iv-tabela pj-tabela'), th = h('thead'), tr0 = h('tr');
      ['', 'Item', 'Grupo', 'Prioridade', 'Preço', ''].forEach((x, i) => { const e = h('th', i === 4 ? 'num' : '', x); e.scope = 'col'; tr0.append(e); }); th.append(tr0); tb.append(th); const tbody = h('tbody');
      vis.forEach(i => {
        const tr = h('tr', i.comprado ? 'zerado' : ''), ck = h('input'); ck.type = 'checkbox'; ck.checked = !!i.comprado; ck.setAttribute('aria-label', 'Comprado: ' + i.nome); ck.onchange = () => { i.comprado = ck.checked; persistir(); render(); };
        const nm = h('td', 'ativo'); nm.append(h('strong', null, i.nome)); if (i.link) { const a = h('a', 'pj-link', 'abrir link'); a.href = i.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; nm.append(a); }
        const pr = h('td'); pr.append(h('span', 'pj-prio ' + i.prioridade, (PRIO.find(p => p[0] === i.prioridade) || PRIO[1])[1])); const pc = h('td', 'num'); if (i.preco === '' || i.preco == null) pc.textContent = '–'; else pc.append(Moeda.valor(Number(i.preco)));
        const tdc = h('td'); tdc.append(ck); const ac = h('td', 'acoes'), pede = apagando === i.id;
        ac.append(botao('✎', () => { editando = i; fNome.value = i.nome; fPreco.value = num(i.preco) == null ? '' : fNum.format(num(i.preco)); fGrupo.value = i.grupo || ''; fLink.value = i.link || ''; fPrio.value = i.prioridade || 'media'; bSalvar.textContent = 'Salvar alterações'; bCancelar.hidden = false; fNome.focus(); }, 'mini', 'Editar ' + i.nome),
          botao(pede ? 'Apagar?' : '✕', () => { if (!pede) { apagando = i.id; clearTimeout(timer); timer = setTimeout(() => { apagando = null; render(); }, 4000); return render(); } apagando = null; itens = itens.filter(x => x !== i); persistir(); render(); }, 'mini' + (pede ? ' perigo' : ''), pede ? 'Confirmar: apagar ' + i.nome : 'Apagar ' + i.nome));
        tr.append(tdc, nm, h('td', null, i.grupo || ''), pr, pc, ac); tbody.append(tr);
      });
      if (!vis.length) { const tr = h('tr'), td = h('td', 'nada', itens.length ? 'Nada nesta lista.' : 'Nada por aqui ainda. Adicione o primeiro item acima.'); td.colSpan = 6; tr.append(td); tbody.append(tr); }
      tb.append(tbody); lista.append(tb);
    }
    [fNome, fPreco, fGrupo, fLink].forEach(e => e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); salvar(); } }));
    abrirCfg(ctx, raiz, c, 'Lista de compras · as mudanças valem na hora'); aoMudarMoeda(raiz, render);
    return { raiz, iniciar() { render(); }, aparecer() { render(); } };
  });

  /* ========================= dividir o salário ========================= */
  Containers.registrar('salario', ctx => {
    const PADRAO = { titulo: 'Dividir o salário', salario: '', destinos: [] }, c = () => Object.assign({}, PADRAO, ctx.def());
    let salario = c().salario, destinos = clone(c().destinos), vivos = null, grafico = null;
    const raiz = molde(ctx, 'pj-salario', 'a divisão do salário'), corpo = raiz.querySelector('.pj-corpo'), persistir = () => ctx.ajustar({ salario, destinos });
    function atualizar() {
      if (!vivos) return; const r = Planejar.dividir(salario, destinos), s = num(salario) || 0;
      r.linhas.forEach((l, i) => { const v = vivos.linhas[i]; if (v) { v.valor.replaceChildren(Moeda.valor(l.valor)); v.pct.textContent = l.pct == null ? '–' : fPct.format(l.pct); } });
      vivos.chips.replaceChildren(chip('Salário', Moeda.valor(s)), chip('Distribuído', Moeda.valor(r.usado), '', s > 0 ? fPct.format(r.usado / s) + ' do salário' : ''), chip(r.sobra < 0 ? 'Passou do salário' : 'Sobra', Moeda.valor(Math.abs(r.sobra)), r.sobra < 0 ? 'negativo' : 'entrada', r.sobra < 0 ? '▼ falta cobrir' : '▲ sem destino'));
      vivos.aviso.textContent = r.passou ? 'Atenção: as partes somam mais que o salário.' : '';
      const fatias = r.linhas.filter(l => l.valor > 0), rot = fatias.map(l => l.nome || 'Sem nome'), val = fatias.map(l => l.valor); if (r.sobra > 0.005) { rot.push('Sobra'); val.push(r.sobra); }
      const d = { tipo: 'rosca', rotulos: rot, series: [{ nome: 'Divisão', valores: val, cores: rot.map((x, i) => x === 'Sobra' ? '#9aa0aa' : undefined) }], formato: 'moeda', titulo: 'Divisão do salário' };
      if (!grafico) { grafico = Desenho.grafico(d); vivos.area.replaceChildren(grafico.el); } else { grafico.atualizar(d); if (!vivos.area.contains(grafico.el)) vivos.area.replaceChildren(grafico.el); }
    }
    function render() {
      raiz.querySelector('.pj-titulo').textContent = c().titulo; corpo.replaceChildren(); vivos = { linhas: [] };
      const l = h('div', 'lc-linha'); l.append(campo('Salário do mês', din(salario, v => { salario = num(v) == null ? '' : num(v); persistir(); atualizar(); }, { num: true, rotulo: 'Salário', ph: '0,00' }), 'lc-valor-c')); vivos.chips = h('div', 'lc-totais'); corpo.append(l, vivos.chips);
      const tb = h('table', 'iv-tabela pj-tabela'), th = h('thead'), t0 = h('tr'); ['Destino', 'Tipo', 'Quantia', 'Valor', '% do salário', ''].forEach((x, i) => { const e = h('th', i > 1 && i < 5 ? 'num' : '', x); e.scope = 'col'; t0.append(e); }); th.append(t0); tb.append(th); const tbody = h('tbody');
      destinos.forEach((d, i) => { const tr = h('tr'), td = el => { const t = h('td'); t.append(el); return t; }, sel = h('select'); sel.setAttribute('aria-label', 'Tipo da quantia'); sel.append(new Option('% do salário', 'pct'), new Option('valor fixo', 'valor')); sel.value = d.tipo === 'valor' ? 'valor' : 'pct'; sel.onchange = () => { d.tipo = sel.value; persistir(); render(); atualizar(); };
        const valor = h('td', 'num'), pct = h('td', 'num'); tr.append(td(entrada(d.nome, v => { d.nome = v; persistir(); atualizar(); }, { rotulo: 'Nome do destino', ph: 'Ex.: reserva de emergência', max: 40 })), td(sel), td((d.tipo === 'valor' ? din : pctEnt)(d.quantia, v => { d.quantia = num(v) == null ? '' : num(v); persistir(); atualizar(); }, { num: true, rotulo: 'Quantia', ph: '0', cls: 'pj-n' })), valor, pct, td(botao('✕', () => { destinos.splice(i, 1); persistir(); render(); atualizar(); }, 'mini', 'Remover ' + (d.nome || 'destino')))); vivos.linhas.push({ valor, pct }); tbody.append(tr); });
      tb.append(tbody); const rol = h('div', 'iv-rolagem'); rol.append(tb); const ac = h('div', 'lc-acoes'); ac.append(botao('+ Destino', () => { destinos.push({ id: novoId(), nome: '', tipo: 'pct', quantia: '' }); persistir(); render(); atualizar(); }, 'gx-btn'));
      vivos.aviso = h('p', 'pj-aviso'); vivos.area = h('div', 'pj-rosca'); corpo.append(rol, ac, vivos.aviso, vivos.area); grafico = null;
    }
    abrirCfg(ctx, raiz, c, 'Divisão do salário · as mudanças valem na hora'); aoMudarMoeda(raiz, atualizar);
    return { raiz, iniciar() { render(); atualizar(); }, aparecer() { atualizar(); } };
  });

  /* ========================= à vista × parcelado ========================= */
  Containers.registrar('simulador', ctx => {
    const PADRAO = { titulo: 'À vista × parcelado', vista: '', total: '', parcelas: 1, entrada: false, rendimento: '' }, c = () => Object.assign({}, PADRAO, ctx.def());
    let e = { vista: c().vista, total: c().total, parcelas: c().parcelas, entrada: !!c().entrada, rendimento: c().rendimento };
    const raiz = molde(ctx, 'pj-simulador', 'o simulador'), corpo = raiz.querySelector('.pj-corpo'), persistir = () => ctx.ajustar(e);
    const mensal = () => { const a = typeof Invest !== 'undefined' ? Invest.config().taxa : 0; return a > 0 ? (Math.pow(1 + a / 100, 1 / 12) - 1) * 100 : 0; };
    const campos = h('div', 'lc-linha'), res = h('div', 'pj-res'), dica = h('p', 'dica');
    const mk = (chave, rot, ph, extra) => campo(rot, (chave === 'parcelas' ? entrada : chave === 'rendimento' ? pctEnt : din)(e[chave], v => { e[chave] = chave === 'parcelas' ? Math.max(1, Math.floor(num(v) || 1)) : (num(v) == null ? '' : num(v)); persistir(); calcular(); }, Object.assign({ num: true, rotulo: rot, ph, vivo: true }, extra || {})));
    const ck = h('input'); ck.type = 'checkbox'; ck.checked = e.entrada; ck.onchange = () => { e.entrada = ck.checked; persistir(); calcular(); }; const lck = h('label', 'lc-prev'); lck.append(ck, h('span', null, 'A 1ª parcela é paga hoje (entrada)'));
    campos.append(mk('vista', 'Preço à vista', '0,00'), mk('total', 'Total no parcelado', '0,00'), mk('parcelas', 'Nº de parcelas', '1', { num: false }), mk('rendimento', 'Rendimento do seu dinheiro (% ao mês)', String(mensal().toFixed(2)).replace('.', ',')));
    corpo.append(campos, lck, res, dica);
    function calcular() {
      res.replaceChildren(); const rend = e.rendimento === '' ? mensal() : e.rendimento;
      dica.textContent = e.rendimento === '' && mensal() > 0 ? 'Rendimento em branco: usando ' + mensal().toFixed(2).replace('.', ',') + '% ao mês (a taxa de referência de Configurações → Investimentos, convertida).' : 'A 1ª parcela vence em 30 dias (ou hoje, se for entrada). O valor presente desconta cada parcela pelo rendimento do seu dinheiro.';
      const r = Planejar.simular({ vista: e.vista, total: e.total, parcelas: e.parcelas, entrada: e.entrada, rendimento: rend });
      if (!r) { res.append(h('p', 'pj-aviso', 'Informe o preço à vista, o total no parcelado e o número de parcelas.')); return; }
      const g = h('div', 'lc-totais'); g.append(chip('Parcela', Moeda.valor(r.parcela), '', e.parcelas + 'x'), chip('Diferença para o à vista', Moeda.valor(Math.abs(r.diferenca)), r.diferenca > 0 ? 'negativo' : 'entrada', r.diferenca > 0 ? '▼ parcelado custa ' + fPct2.format(r.diferencaPct) + ' do total a mais' : r.diferenca < 0 ? '▲ parcelado custa menos' : 'preços iguais'),
        chip('Juros embutidos', r.taxaMes == null ? '–' : fPct2.format(r.taxaMes) + ' ao mês', '', r.taxaAno == null ? '' : fPct2.format(r.taxaAno) + ' ao ano'), chip('Parcelas em valor de hoje', Moeda.valor(r.vp), '', 'rendendo ' + String(rend).replace('.', ',') + '% ao mês'));
      const v = h('div', 'pj-veredito ' + r.melhor); const txt = r.melhor === 'vista' ? ['✓ Pagar à vista sai mais barato', ' (economiza '] : r.melhor === 'parcelado' ? ['✓ Parcelar sai mais barato, com o dinheiro rendendo', ' (economiza '] : ['= Empate entre as duas formas', ''];
      v.append(txt[0]); if (r.melhor !== 'igual') { v.append(txt[1], Moeda.valor(r.economia), ' em valor de hoje)'); } res.append(g, v);
    }
    abrirCfg(ctx, raiz, c, 'Simulador · as mudanças valem na hora'); aoMudarMoeda(raiz, calcular); document.addEventListener('invest-mudou', () => { if (raiz.isConnected) calcular(); });
    return { raiz, iniciar() { raiz.querySelector('.pj-titulo').textContent = c().titulo; calcular(); }, aparecer() { calcular(); } };
  });
})();