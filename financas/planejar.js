/* Aba Planejar: quatro blocos de altura fixa (a lista rola por dentro). Cada um responde uma pergunta no topo. O que você digita fica na configuração do bloco
   (Armazém, chave "containers"), não na planilha. As contas estão em planejar-contas.js. Estilo: planejar.css (pj-*).
   - 'previsao'  transporte: período, trajetos (usos por dia da semana), férias e feriados, saldo dos cartões → quanto recarregar; pode lançar como gasto previsto.
   - 'salario'   divisão do salário por categoria (Investimento, Fundos, Contas) e a sobra.
   - 'compras'   lista por categorias de prioridade (arraste para mudar a ordem) + projetos (ex.: um computador): peças na ordem de compra, ligados a uma conta do Diário; o saldo dela mostra o progresso.
   - 'simulador' à vista × parcelado. */
(() => {
  const h = Util.h, clone = o => JSON.parse(JSON.stringify(o));
  const novoId = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const p2 = n => String(n).padStart(2, '0'), isoDe = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const dataDe = iso => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
  const fData = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit' }), fPct = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 0 }), fPct2 = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });
  const num = v => { const n = Planejar.paraNumero(v); return Number.isFinite(n) ? n : null; };
  const numOu = v => (num(v) == null ? '' : num(v)), txtNum = v => (v === '' || v == null ? '' : String(v).replace('.', ','));
  const soma = (l, f) => l.reduce((s, x) => s + (f(x) || 0), 0);
  const dinheiro = v => Moeda.valor(v);

  const el = (tag, cls, ...filhos) => { const e = h(tag, cls); e.append(...filhos.filter(x => x != null && x !== '')); return e; };
  const botao = (cls, txt, fn, rotulo) => { const b = h('button', cls, txt); b.type = 'button'; if (rotulo) b.title = b.ariaLabel = rotulo; b.onclick = fn; return b; };
  const entrada = (valor, o = {}) => { const i = h('input'); i.type = o.tipo || 'text'; if (o.num) i.inputMode = 'decimal'; i.value = o.num ? txtNum(valor) : (valor == null ? '' : valor); if (o.ph) i.placeholder = o.ph; if (o.rotulo) i.setAttribute('aria-label', o.rotulo); i.maxLength = o.max || 300; return i; };
  const escolha = (opcoes, valor, rotulo) => { const s = h('select'); if (rotulo) s.setAttribute('aria-label', rotulo); opcoes.forEach(([k, t]) => s.append(new Option(t, k))); s.value = valor || opcoes[0][0]; return s; };
  const campo = (rot, e, cls) => el('label', 'pj-campo' + (cls ? ' ' + cls : ''), h('span', null, rot), e);
  const destaque = (rot, valor, sub, cls) => { const v = el('strong', cls || '', valor); return el('div', 'pj-destaque', h('span', 'pj-rot', rot), v, el('span', 'pj-sub', ...[].concat(sub || []))); };
  const segmentos = (opcoes, atual, fn, rotulo) => { const g = h('div', 'pj-seg'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', rotulo); opcoes.forEach(([k, t]) => { const b = botao(k === atual ? 'ativa' : '', t, () => fn(k)); b.setAttribute('aria-pressed', String(k === atual)); g.append(b); }); return g; };
  const barra = (partes, rotulo) => { const b = h('div', 'pj-barra'); b.setAttribute('role', 'img'); b.setAttribute('aria-label', rotulo); partes.forEach(([pct, cor]) => { if (pct > 0) { const i = h('i'); i.style.width = Math.min(100, pct * 100) + '%'; i.style.background = cor; b.append(i); } }); return b; };
  const acoesEditor = (salvar, cancelar, apagar, extra) => {       // Salvar, Cancelar e Excluir (dois toques)
    const bs = botao('lc-salvar', 'Salvar', salvar), bc = botao('mini', 'Cancelar', cancelar), l = el('div', 'pj-acoes', bs, bc, extra);
    if (apagar) { let pedindo = false; const b = botao('mini pj-excluir', 'Excluir', () => { if (pedindo) return apagar(); pedindo = true; b.textContent = 'Excluir mesmo?'; setTimeout(() => { pedindo = false; b.textContent = 'Excluir'; }, 4000); }); l.append(b); }
    return l;
  };

  /* ---------- molde comum: abas (só em tela estreita), título, destaque, faixa, lista com rolagem e rodapé ---------- */
  const ABAS = [['previsao', 'Transporte'], ['salario', 'Salário'], ['compras', 'Compras'], ['simulador', 'Parcelar?']];
  function molde(ctx, tipo, c, subtitulo) {
    const raiz = h('section', 'box pj-box pj-' + tipo);
    raiz.innerHTML = `<div class="pj-nav"></div><div class="box-topo"><h2 class="pj-titulo"></h2><div class="acoes-topo"><button type="button" class="mini pj-engrenagem" title="Configurar" aria-label="Configurar">⚙</button></div></div><div class="pj-topo"></div><div class="pj-faixa"></div><div class="pj-miolo"></div><div class="pj-pe"></div>`;
    const q = s => raiz.querySelector(s);
    q('.pj-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo, alvo: raiz, campos: [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' }], valores: c, aoMudar: (k, v) => { ctx.ajustar({ [k]: v }); q('.pj-titulo').textContent = c().titulo; Painel.titulo(c().titulo); } });
    const marcar = () => {
      const area = raiz.parentElement, nav = q('.pj-nav'); nav.replaceChildren();
      if (!area || !area.classList.contains('ct-area') || area.dataset.layout !== 'planejar') return;
      const tem = ABAS.filter(([k]) => area.querySelector(':scope > .pj-' + k)); if (!tem.some(([k]) => k === area.dataset.pj)) area.dataset.pj = tem[0][0];
      nav.append(segmentos(tem, tipo, k => { area.dataset.pj = k; area.querySelectorAll(':scope > .pj-box').forEach(b => b.dispatchEvent(new Event('pj-aba'))); }, 'Ferramenta'));
    };
    raiz.addEventListener('pj-aba', marcar);
    return { raiz, topo: q('.pj-topo'), faixa: q('.pj-faixa'), miolo: q('.pj-miolo'), pe: q('.pj-pe'), titulo: () => { q('.pj-titulo').textContent = c().titulo; marcar(); } };
  }
  const aoMudar = (raiz, nomes, fn) => nomes.forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) fn(); }));
  // lê contas e lançamentos só quando o bloco aparece e ainda não há nada lido (ler durante a montagem da página trava a criação das fontes)
  const lerContas = depois => { if (!Financeiro.emCache()) setTimeout(() => Financeiro.ler(false).then(depois).catch(() => {}), 0); };
  const contas = () => { const m = Financeiro.emCache(); return m ? m.contas.filter(k => k.tipo === 'Ativo' && k.ativa !== false).map(k => k.nome) : []; };

  /* ========================= transporte (gasto previsto) ========================= */
  Containers.registrar('previsao', ctx => {
    const PADRAO = { titulo: 'Gasto previsto', de: '', ate: '', itens: [], cartoes: [], folgas: [], categoria: '', fonte: '' };
    const c = () => Object.assign({}, PADRAO, ctx.def()), hoje = new Date();
    let itens = clone(c().itens), cartoes = clone(c().cartoes), folgas = (c().folgas || []).slice(), de = c().de || isoDe(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), ate = c().ate || isoDe(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0));
    let editando = null, ferias = false, msg = '', pedindo = false, ocupado = false, timer = 0, vivos = {};
    const m = molde(ctx, 'previsao', c, 'Gasto previsto · as mudanças valem na hora'), nomes = Planejar.nomesDosDias();
    const persistir = () => ctx.ajustar({ itens, cartoes, folgas, de, ate });
    const fonteLanc = () => { const id = c().fonte || (Fontes.obter('transacoes') ? 'transacoes' : ''); return id && Fontes.obter(id) && Fontes.obter(id).modo === 'auto' ? id : ''; };
    const calc = () => Planejar.previsao({ itens, de, ate, folgas });
    function diasDeUso() {
      let n = 0; for (let d = dataDe(de), fim = dataDe(ate), k = 0; d <= fim && k < 1500; d.setDate(d.getDate() + 1), k++) if (!folgas.includes(isoDe(d)) && itens.some(i => (i.usos || [])[d.getDay()] > 0)) n++;
      return n;
    }
    function atualizar() {                        // só os números: não mexe no que está sendo digitado
      const r = calc(), dias = diasDeUso(); let falta = 0;
      cartoes.forEach((k, i) => { const gasto = r.porCartao[k.nome] || 0, s = num(k.saldo) || 0, v = (vivos.cartoes || [])[i]; falta += Math.max(0, gasto - s);
        if (v) { v.sit.replaceChildren(gasto > s ? 'falta ' : 'sobra ', dinheiro(Math.abs(s - gasto))); v.sit.className = gasto > s ? 'desce' : 'sobe'; v.prec.replaceChildren('precisa ', dinheiro(gasto)); } });
      const sub = [dias + (dias === 1 ? ' dia de uso' : ' dias de uso')]; if (cartoes.length) sub.push(' · falta recarregar ', dinheiro(falta));
      if (cartoes.length && r.porCartao[''] > 0) sub.push(' · há trajeto sem cartão');
      m.topo.replaceChildren(destaque('Gasto de transporte no período', dinheiro(r.total), sub));
    }
    // usos das folgas agrupados em intervalos de dias seguidos
    function intervalos() {
      const out = []; folgas.slice().sort().forEach(f => { const u = out[out.length - 1]; if (u) { const d = dataDe(u[1]); d.setDate(d.getDate() + 1); if (isoDe(d) === f) { u[1] = f; return; } } out.push([f, f]); });
      return out;
    }
    function editor(it, novo) {
      const fN = entrada(it.nome, { rotulo: 'Nome do trajeto', ph: 'Ex.: ônibus', max: 40 }), fT = entrada(it.tarifa, { num: true, ph: '0,00' }), fD = entrada(it.desconto, { num: true, ph: '0' });
      const fC = escolha([['', 'Sem cartão']].concat(cartoes.map(k => [k.nome, k.nome])), it.cartao);
      const usos = nomes.map(n => entrada((it.usos || [])[n.i] || '', { num: true, rotulo: 'Usos na ' + n.nome, ph: '0', max: 2 }));
      const semana = el('div', 'pj-usos', ...nomes.map((n, k) => campo(n.nome, usos[k])));
      const fechar = () => { editando = null; render(); };
      return el('div', 'pj-editor', el('div', 'pj-linha', campo('Trajeto', fN, 'largo'), campo('Tarifa', fT)), el('div', 'pj-linha', campo('Desconto %', fD), campo('Cartão', fC, 'largo')), h('span', 'pj-sub', 'Quantas vezes usa em cada dia'), semana,
        acoesEditor(() => { const u = [0, 0, 0, 0, 0, 0, 0]; nomes.forEach((n, k) => { u[n.i] = num(usos[k].value) || 0; });
          Object.assign(it, { nome: fN.value.trim() || 'Trajeto', tarifa: numOu(fT.value), desconto: numOu(fD.value), cartao: fC.value, usos: u }); if (novo) itens.push(it); persistir(); fechar(); }, fechar, novo ? null : () => { itens = itens.filter(x => x !== it); persistir(); fechar(); }));
    }
    function render() {
      m.titulo(); vivos = { cartoes: [] };
      const fde = entrada(de, { tipo: 'date' }), fate = entrada(ate, { tipo: 'date' });
      fde.onchange = () => { if (fde.value) { de = fde.value; persistir(); atualizar(); } }; fate.onchange = () => { if (fate.value) { ate = fate.value; persistir(); atualizar(); } };
      m.faixa.replaceChildren(el('div', 'pj-linha', campo('De', fde), campo('Até', fate)));
      m.miolo.replaceChildren();
      if (cartoes.length) {
        const g = h('div', 'pj-cartoes');
        cartoes.forEach((k, i) => {
          const nome = entrada(k.nome, { rotulo: 'Nome do cartão', max: 40 }), saldo = entrada(k.saldo, { num: true, ph: '0,00', rotulo: 'Saldo de ' + k.nome }), sit = h('strong'), prec = h('small');
          nome.onchange = () => { const v = nome.value.trim(); if (!v) { nome.value = k.nome; return; } const velho = k.nome; k.nome = v; itens.forEach(x => { if (x.cartao === velho) x.cartao = v; }); persistir(); atualizar(); };
          saldo.onchange = () => { k.saldo = numOu(saldo.value); persistir(); atualizar(); };
          let conf = false; const x = botao('pj-x', '✕', () => { if (!conf) { conf = true; x.textContent = 'Apagar?'; setTimeout(() => { conf = false; x.textContent = '✕'; }, 4000); return; } itens.forEach(y => { if (y.cartao === k.nome) y.cartao = ''; }); cartoes.splice(i, 1); persistir(); render(); }, 'Remover ' + k.nome);
          g.append(el('div', 'pj-cartao', el('div', 'pj-cartao-topo', nome, x), sit, el('label', null, h('span', null, 'saldo '), saldo), prec)); vivos.cartoes.push({ sit, prec });
        });
        m.miolo.append(g);
      }
      if (ferias) {
        const a = entrada(de, { tipo: 'date' }), b = entrada('', { tipo: 'date' });
        m.miolo.append(el('div', 'pj-editor', el('div', 'pj-linha', campo('Sem uso de', a), campo('até (vazio = um dia)', b)), acoesEditor(() => {
          if (!a.value) return; const fim = b.value && b.value >= a.value ? b.value : a.value;
          for (let d = dataDe(a.value), k = 0; isoDe(d) <= fim && k < 400; d.setDate(d.getDate() + 1), k++) if (!folgas.includes(isoDe(d))) folgas.push(isoDe(d));
          ferias = false; persistir(); render(); }, () => { ferias = false; render(); })));
      }
      if (folgas.length) m.miolo.append(el('div', 'pj-fichas', h('span', 'pj-sub', 'Sem uso:'), ...intervalos().map(([a, b]) => { const t = fData.format(dataDe(a)) + (a === b ? '' : ' a ' + fData.format(dataDe(b))); return botao('pj-ficha', t + ' ✕', () => { folgas = folgas.filter(f => f < a || f > b); persistir(); render(); }, 'Remover ' + t); })));
      const r = calc();
      itens.forEach((it, i) => {
        if (editando === it) return void m.miolo.append(editor(it));
        const dias = el('span', 'pj-semana', ...nomes.map(n => { const u = (it.usos || [])[n.i] || 0, d = h('i', u > 0 ? 'on' : '', n.nome.charAt(0).toUpperCase()); d.title = n.nome + ': ' + u; return d; }));
        const info = el('small', null, dinheiro(num(it.tarifa) || 0), num(it.desconto) ? ' · −' + txtNum(it.desconto) + '%' : '', it.cartao ? ' · ' + it.cartao : '');
        m.miolo.append(botao('pj-item', null, () => { editando = it; render(); }, 'Editar ' + it.nome));
        m.miolo.lastChild.append(el('span', 'pj-item-txt', h('b', null, it.nome || 'Trajeto'), info), dias, el('b', 'pj-item-valor', dinheiro(r.linhas[i] ? r.linhas[i].custo : 0)));
      });
      if (editando && !itens.includes(editando)) m.miolo.append(editor(editando, true));
      if (!itens.length && !editando) m.miolo.append(h('p', 'pj-aviso', 'Adicione um trajeto para calcular.'));
      if (fonteLanc() && itens.length) {
        const cat = entrada(c().categoria, { rotulo: 'Categoria do lançamento', ph: 'Categoria (opcional)', max: 40 }); cat.onchange = () => ctx.ajustar({ categoria: cat.value.trim() });
        m.miolo.append(el('div', 'pj-linha pj-lancar', cat, botao('mini' + (pedindo ? ' perigo' : ''), pedindo ? 'Lançar agora?' : '↗ Lançar como previsto', lancar)));
      }
      if (msg) m.miolo.append(h('p', 'pj-aviso', msg));
      m.pe.replaceChildren(botao('mini', '+ Trajeto', () => { editando = { id: novoId(), nome: '', tarifa: '', desconto: '', cartao: '', usos: [0, 0, 0, 0, 0, 0, 0] }; render(); const i = m.miolo.querySelector('.pj-editor input'); if (i) i.focus(); }),
        botao('mini', '+ Férias ou feriado', () => { ferias = true; render(); m.miolo.scrollTop = 0; }),
        botao('mini', '+ Cartão', () => { let n = 1; while (cartoes.some(k => k.nome === 'Cartão ' + n)) n++; cartoes.push({ nome: 'Cartão ' + n, saldo: '' }); persistir(); render(); m.miolo.scrollTop = 0; }));
      atualizar();
    }
    function lancar() {
      if (ocupado) return;
      if (!pedindo) { pedindo = true; clearTimeout(timer); timer = setTimeout(() => { pedindo = false; render(); }, 4000); return render(); }
      pedindo = false; clearTimeout(timer);
      const total = calc().total; if (!(total > 0)) { msg = 'Não há gasto previsto para lançar.'; return render(); }
      ocupado = true; msg = 'Lançando…'; render();
      (async () => { try { const reg = { data: ate, valor: Math.round(total * 100) / 100, tipo: 'Saída', descricao: c().titulo + ' (' + fData.format(dataDe(de)) + ' a ' + fData.format(dataDe(ate)) + ')', previsto: true }; if (c().categoria) reg.categoria = c().categoria; await Fontes.gravar(fonteLanc(), reg); msg = 'Lançamento previsto criado em ' + fData.format(dataDe(ate)) + '.'; }
        catch (err) { msg = /internet|conexão/i.test(err.message) ? 'Sem conexão: nada foi lançado.' : err.message; } ocupado = false; render(); })();
    }
    aoMudar(m.raiz, ['moeda-mudou', 'valores-ocultos'], render);
    return { raiz: m.raiz, iniciar: render, aparecer() { if (!editando && !ferias) render(); else m.titulo(); } };
  });

  /* ========================= dividir o salário ========================= */
  const CATS = [['investimento', 'Investimento', '#0F8A6D'], ['fundos', 'Fundos (para gastar depois)', '#C98A12'], ['contas', 'Contas', '#4C82E8']];
  const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const categoriaDe = d => d.cat || (/fundo/.test(semAcento(d.nome)) ? 'fundos' : /invest|fixa|variavel|reserva|\bre\b|acoes/.test(semAcento(d.nome)) ? 'investimento' : 'contas');
  Containers.registrar('salario', ctx => {
    const PADRAO = { titulo: 'Dividir o salário', salario: '', destinos: [] }, c = () => Object.assign({}, PADRAO, ctx.def());
    let salario = c().salario, destinos = clone(c().destinos), editando = null;
    const m = molde(ctx, 'salario', c, 'Divisão do salário · as mudanças valem na hora'), persistir = () => ctx.ajustar({ salario, destinos });
    function editor(d, novo) {
      const fN = entrada(d.nome, { ph: 'Ex.: reserva de emergência', max: 40 }), fT = escolha([['valor', 'Valor fixo'], ['pct', '% do salário']], d.tipo === 'pct' ? 'pct' : 'valor'), fQ = entrada(d.quantia, { num: true, ph: '0' });
      const fC = escolha([['', 'Nenhuma']].concat(contas().map(n => [n, n])), d.conta);
      let cat = categoriaDe(d); const chips = h('div', 'pj-fichas');
      const pintar = () => { chips.replaceChildren(...CATS.map(([k, t, cor]) => { const b = botao('pj-ficha cat' + (cat === k ? ' ativa' : ''), t.split(' (')[0], () => { cat = k; pintar(); }); b.style.setProperty('--pj-cor', cor); b.setAttribute('aria-pressed', String(cat === k)); return b; })); }; pintar();
      const fechar = () => { editando = null; render(); };
      return el('div', 'pj-editor', el('div', 'pj-linha', campo('Nome', fN, 'largo'), campo('Quantia', fQ)), el('div', 'pj-linha', campo('Tipo', fT), campo('Vai para a conta', fC, 'largo')), h('span', 'pj-sub', 'Categoria'), chips,
        acoesEditor(() => { Object.assign(d, { nome: fN.value.trim() || 'Destino', tipo: fT.value, quantia: numOu(fQ.value), conta: fC.value, cat }); if (novo) destinos.push(d); persistir(); fechar(); }, fechar, novo ? null : () => { destinos = destinos.filter(x => x !== d); persistir(); fechar(); }));
    }
    function render() {
      m.titulo();
      const r = Planejar.dividir(salario, destinos), s = num(salario) || 0, valorDe = d => (r.linhas[destinos.indexOf(d)] || {}).valor || 0;
      const total = k => soma(destinos.filter(d => categoriaDe(d) === k), valorDe), inv = total('investimento');
      m.topo.replaceChildren(el('div', 'pj-duo', destaque('Para investimento', dinheiro(inv), s ? fPct.format(inv / s) + ' do salário' : '', 'sobe'),
        destaque(r.sobra < 0 ? 'Passou do salário' : 'Sobra do salário', dinheiro(Math.abs(r.sobra)), s ? (r.sobra < 0 ? 'falta cobrir' : fPct.format(r.sobra / s) + ' sem destino') : '', r.sobra < 0 ? 'desce' : '')));
      const fS = entrada(salario, { num: true, ph: '0,00' }); fS.onchange = () => { salario = numOu(fS.value); persistir(); render(); };
      m.faixa.replaceChildren(campo('Salário do mês', fS), barra(CATS.map(([k, , cor]) => [s ? total(k) / s : 0, cor]), 'Divisão do salário por categoria'));
      m.miolo.replaceChildren();
      CATS.forEach(([k, nome, cor]) => {
        const lista = destinos.filter(d => categoriaDe(d) === k); if (!lista.length) return;
        const cab = el('div', 'pj-grupo', h('span', null, nome), el('b', null, dinheiro(total(k)), s ? ' · ' + fPct.format(total(k) / s) : '')); cab.style.setProperty('--pj-cor', cor); m.miolo.append(cab);
        lista.forEach(d => { if (editando === d) return void m.miolo.append(editor(d)); const b = botao('pj-item', null, () => { editando = d; render(); }, 'Editar ' + d.nome); b.append(el('span', 'pj-item-txt', h('span', null, d.nome || 'Sem nome'), d.conta ? h('small', null, d.conta) : null), el('b', 'pj-item-valor', dinheiro(valorDe(d))), h('span', 'pj-seta', '›')); m.miolo.append(b); });
      });
      if (editando && !destinos.includes(editando)) m.miolo.append(editor(editando, true));
      if (!destinos.length && !editando) m.miolo.append(h('p', 'pj-aviso', 'Adicione para onde vai cada parte do salário.'));
      m.pe.replaceChildren(botao('mini', '+ Destino', () => { editando = { id: novoId(), nome: '', tipo: 'valor', quantia: '' }; render(); m.miolo.lastChild.scrollIntoView({ block: 'nearest' }); m.miolo.querySelector('.pj-editor input').focus(); }));
    }
    aoMudar(m.raiz, ['moeda-mudou', 'valores-ocultos'], render);
    return { raiz: m.raiz, iniciar: render, aparecer() { if (!editando) render(); else m.titulo(); lerContas(() => { if (!editando) render(); }); } };
  });

  /* ========================= lista de compras e projetos ========================= */
  Containers.registrar('compras', ctx => {
    const PADRAO = { titulo: 'Lista de compras', itens: [], projetos: [], prioridades: [{ id: 'alta', nome: 'Alta' }, { id: 'media', nome: 'Média' }, { id: 'baixa', nome: 'Baixa' }] }, c = () => Object.assign({}, PADRAO, ctx.def());
    let itens = clone(c().itens), projetos = clone(c().projetos || []), aba = 'lista', editando = null, editProj = null, editCat = null, arrastando = false;
    let prios = clone(c().prioridades);            // a ordem da lista é a ordem de prioridade: a de cima vale mais
    const m = molde(ctx, 'compras', c, 'Lista de compras · as mudanças valem na hora'), persistir = () => ctx.ajustar({ itens, projetos, prioridades: prios });
    const catDe = i => (prios.find(p => p.id === (i.prioridade || 'media')) || prios[prios.length - 1]).id;
    const fechar = () => { editando = null; editProj = null; editCat = null; render(); };
    function editor(i, lista, novo, peca) {
      const fN = entrada(i.nome, { ph: peca ? 'Ex.: placa de vídeo' : 'O que comprar', max: 60 }), fP = entrada(i.preco, { num: true, ph: '0,00' }), fL = entrada(i.link, { ph: 'https://… (opcional)' });
      const fG = entrada(i.grupo, { ph: 'Opcional', max: 30 }), fPr = escolha(prios.map(p => [p.id, p.nome]), catDe(i));
      const fM = h('textarea'); fM.rows = 2; fM.maxLength = 300; fM.value = i.motivo || ''; fM.placeholder = 'Para que vai usar? O que acontece se não comprar agora?';
      const subir = peca && !novo && lista.indexOf(i) > 0 ? botao('mini', '↑ Comprar antes', () => { const n = lista.indexOf(i); lista.splice(n - 1, 0, lista.splice(n, 1)[0]); persistir(); fechar(); }) : null;
      return el('div', 'pj-editor', el('div', 'pj-linha', campo(peca ? 'Peça' : 'O que', fN, 'largo'), campo('Preço', fP)), el('div', 'pj-linha', campo('Por que preciso', fM, 'largo')), peca ? null : el('div', 'pj-linha', campo('Prioridade', fPr), campo('Grupo', fG, 'largo')), el('div', 'pj-linha', campo('Link', fL, 'largo')),
        acoesEditor(() => { const nome = fN.value.trim(); if (!nome) return fN.focus(); let link = fL.value.trim();
          if (link) { try { if (!/^https?:$/.test(new URL(link).protocol)) link = ''; } catch (e) { link = ''; } }          // só links http(s)
          Object.assign(i, { nome, preco: numOu(fP.value), link, motivo: fM.value.trim() }, peca ? {} : { prioridade: fPr.value, grupo: fG.value.trim() }); if (novo) lista.push(i); persistir(); fechar(); },
          fechar, novo ? null : () => { lista.splice(lista.indexOf(i), 1); persistir(); fechar(); }, subir));
    }
    function linha(i, lista, nota, peca) {
      if (editando === i) return editor(i, lista, false, peca);
      const ck = h('input'); ck.type = 'checkbox'; ck.checked = !!i.comprado; ck.setAttribute('aria-label', 'Comprado: ' + i.nome); ck.onchange = () => { i.comprado = ck.checked; persistir(); render(); };
      const b = botao('pj-item-abrir', null, () => { editando = i; render(); }, 'Editar ' + i.nome);
      const det = peca ? [] : [i.grupo].filter(Boolean);
      b.append(el('span', 'pj-item-txt', h('b', null, i.nome), det.length ? h('small', null, det.join(' · ')) : null, i.motivo ? h('small', 'pj-motivo', i.motivo) : null));
      if (nota) b.append(h('small', 'pj-quando', nota));
      b.append(el('b', 'pj-item-valor', num(i.preco) == null ? '–' : dinheiro(num(i.preco))));
      const a = i.link ? h('a', 'pj-link', '↗') : null; if (a) { a.href = i.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.setAttribute('aria-label', 'Abrir link de ' + i.nome); }
      return el('div', 'pj-item' + (i.comprado ? ' comprado' : ''), ck, b, a);
    }
    function formCategoria(p, novo) {
      const fN = entrada(p.nome, { ph: 'Ex.: urgente', max: 30, rotulo: 'Nome da categoria' });
      return el('div', 'pj-editor', campo('Categoria de prioridade', fN), acoesEditor(() => { const nome = fN.value.trim(); if (!nome) return fN.focus(); p.nome = nome; if (novo) prios.push(p); persistir(); fechar(); }, fechar,
        novo || prios.length < 2 ? null : () => { prios = prios.filter(x => x !== p); const destino = prios[prios.length - 1].id; itens.forEach(i => { if ((i.prioridade || 'media') === p.id) i.prioridade = destino; }); persistir(); fechar(); }));
    }
    function reordenar(ids) { prios = ids.map(id => prios.find(p => p.id === id)); persistir(); render(); }
    // arrastar o bloco inteiro pela alça (mouse ou dedo); no teclado, setas para cima e para baixo
    function alcaDe(bloco, p) {
      const alca = botao('pj-alca', '⠿', null, 'Arrastar ' + p.nome + ' (ou use as setas)');
      alca.onkeydown = ev => { const n = prios.indexOf(p), d = ev.key === 'ArrowUp' ? -1 : ev.key === 'ArrowDown' ? 1 : 0; if (!d || !prios[n + d]) return; ev.preventDefault(); const ids = prios.map(x => x.id); ids.splice(n + d, 0, ids.splice(n, 1)[0]); reordenar(ids); const a = m.miolo.querySelector('[data-cat="' + p.id + '"] .pj-alca'); if (a) a.focus(); };
      alca.onpointerdown = ev => {
        ev.preventDefault(); arrastando = true; bloco.classList.add('arrastando');
        const mover = e => {
          const r = m.miolo.getBoundingClientRect(); if (e.clientY < r.top + 30) m.miolo.scrollTop -= 12; else if (e.clientY > r.bottom - 30) m.miolo.scrollTop += 12;
          const outros = [...m.miolo.querySelectorAll(':scope > .pj-cat')].filter(x => x !== bloco);
          const antes = outros.find(x => { const b = x.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
          if (antes) m.miolo.insertBefore(bloco, antes); else if (outros.length) outros[outros.length - 1].after(bloco);
        };
        const soltar = () => { window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', soltar); window.removeEventListener('pointercancel', soltar); arrastando = false; reordenar([...m.miolo.querySelectorAll(':scope > .pj-cat')].map(x => x.dataset.cat)); };
        window.addEventListener('pointermove', mover); window.addEventListener('pointerup', soltar); window.addEventListener('pointercancel', soltar);
      };
      return alca;
    }
    function formProjeto(p, novo) {
      const fN = entrada(p.nome, { ph: 'Ex.: Meu computador', max: 30 }), fC = escolha([['', 'Escolher conta']].concat(contas().map(n => [n, n])), p.conta), fM = entrada(p.porMes, { num: true, ph: '0,00' });
      return el('div', 'pj-editor', el('div', 'pj-linha', campo('Nome do projeto', fN, 'largo')), el('div', 'pj-plano', campo('Conta que guarda', fC), campo('Por mês', fM)),
        acoesEditor(() => { const nome = fN.value.trim(); if (!nome) return fN.focus(); Object.assign(p, { nome, conta: fC.value, porMes: numOu(fM.value) }); if (novo) { projetos.push(p); aba = p.id; } persistir(); fechar(); },
          fechar, novo ? null : () => { projetos = projetos.filter(x => x !== p); aba = 'lista'; persistir(); fechar(); }));
    }
    function saldoDe(conta) { const fin = Financeiro.emCache(); return fin && conta ? (Contabil.saldos(fin.contas, fin.lanc, { ate: Financeiro.hojeIso() })[conta] || 0) : 0; }
    function render() {
      m.titulo();
      const p = projetos.find(x => x.id === aba); if (!p) aba = 'lista';
      const abas = segmentos([['lista', 'Lista']].concat(projetos.map(x => [x.id, x.nome]), [['novo', '+ Projeto']]), editProj && !projetos.includes(editProj) ? 'novo' : aba,
        k => { editando = null; editCat = null; if (k === 'novo') editProj = { id: novoId(), nome: '', conta: '', porMes: '', itens: [] }; else { aba = k; editProj = null; } render(); }, 'Lista ou projeto');
      m.faixa.replaceChildren(abas); m.miolo.replaceChildren(); m.pe.replaceChildren();
      const novoItem = peca => { editando = { id: novoId(), comprado: false, nome: '', preco: '', link: '' }; editProj = null; render(); const i = m.miolo.querySelector('.pj-editor input'); if (i) { i.closest('.pj-editor').scrollIntoView({ block: 'nearest' }); i.focus(); } };
      // item que ainda não está na lista: o editor vai no fim dela
      const editorNovo = (lista, peca) => { if (editando && !lista.includes(editando)) m.miolo.append(editor(editando, lista, true, peca)); };
      if (editProj) m.miolo.append(formProjeto(editProj, !projetos.includes(editProj)));
      if (!p) {
        const t = Planejar.totaisCompras(itens), pend = itens.filter(i => !i.comprado).length;
        m.topo.replaceChildren(destaque('Falta comprar', dinheiro(t.pendente), pend + (pend === 1 ? ' item' : ' itens')));
        prios.forEach(pr => {
          const lista = itens.filter(i => catDe(i) === pr.id).sort((x, y) => !!x.comprado - !!y.comprado || String(x.nome).localeCompare(y.nome));
          const bloco = el('div', 'pj-cat'); bloco.dataset.cat = pr.id;
          bloco.append(el('div', 'pj-cat-topo', alcaDe(bloco, pr), botao('pj-cat-nome', pr.nome, () => { editCat = pr; editando = null; render(); }, 'Editar categoria ' + pr.nome), el('b', null, dinheiro(soma(lista.filter(i => !i.comprado), i => num(i.preco))))));
          if (editCat === pr) bloco.append(formCategoria(pr));
          lista.forEach(i => bloco.append(linha(i, itens)));
          m.miolo.append(bloco);
        });
        editorNovo(itens, false);
        if (editCat && !prios.includes(editCat)) m.miolo.append(formCategoria(editCat, true));
        m.pe.append(botao('lc-salvar', '+ Adicionar item', () => novoItem(false)), botao('mini', '+ Categoria', () => { editCat = { id: novoId(), nome: '' }; editando = null; render(); const i = m.miolo.querySelector('.pj-editor input'); if (i) { i.closest('.pj-editor').scrollIntoView({ block: 'nearest' }); i.focus(); } }));
        return;
      }
      const meta = soma(p.itens, i => num(i.preco)), comprado = soma(p.itens.filter(i => i.comprado), i => num(i.preco)), saldo = saldoDe(p.conta), porMes = num(p.porMes) || 0;
      const falta = Math.max(0, meta - comprado - saldo), andado = meta > 0 ? Math.min(1, (comprado + Math.max(0, saldo)) / meta) : 0;
      const meses = v => (v <= saldo + 0.005 ? 0 : porMes > 0 ? Math.ceil((v - saldo) / porMes) : null);
      m.topo.replaceChildren(destaque('Falta para ' + p.nome, dinheiro(falta), [dinheiro(saldo), ' guardados' + (comprado ? ' · ' : ''), comprado ? dinheiro(comprado) : '', comprado ? ' já comprado' : '']));
      const fC = escolha([['', 'Escolher conta']].concat(contas().map(n => [n, n])), p.conta), fM = entrada(p.porMes, { num: true, ph: '0,00' });
      fC.onchange = () => { p.conta = fC.value; persistir(); render(); }; fM.onchange = () => { p.porMes = numOu(fM.value); persistir(); render(); };
      const n = meses(meta - comprado);
      m.faixa.append(el('div', 'pj-plano', campo('Conta que guarda', fC), campo('Por mês', fM), campo('Fica pronto em', h('output', null, !p.itens.length ? '–' : n === 0 ? 'já dá' : n == null ? '–' : n + (n === 1 ? ' mês' : ' meses')))),
        barra([[andado, '#C98A12']], 'Progresso do projeto'), el('div', 'pj-meta', h('b', null, fPct.format(andado) + ' guardado'), el('span', null, 'meta ', dinheiro(meta))));
      let acumulado = 0;
      p.itens.forEach(i => { let nota = 'comprada'; if (!i.comprado) { acumulado += num(i.preco) || 0; const k = meses(acumulado); nota = k === 0 ? 'já dá' : k == null ? '' : 'em ' + k + (k === 1 ? ' mês' : ' meses'); } m.miolo.append(linha(i, p.itens, nota, true)); });
      editorNovo(p.itens, true);
      if (!p.itens.length && !editando) m.miolo.append(h('p', 'pj-aviso', 'Adicione as peças na ordem em que pretende comprar.'));
      else m.miolo.append(h('p', 'pj-aviso', 'Marcar uma peça não lança nada: registre a compra na aba Transações.'));
      m.pe.append(botao('lc-salvar', '+ Peça', () => novoItem(true)), botao('mini', 'Editar projeto', () => { editProj = p; editando = null; render(); m.miolo.scrollTop = 0; }));
    }
    aoMudar(m.raiz, ['moeda-mudou', 'valores-ocultos'], render);
    const ocupado = () => editando || editProj || editCat || arrastando;
    aoMudar(m.raiz, ['fonte-atualizada'], () => { if (!ocupado()) render(); });
    return { raiz: m.raiz, iniciar: render, aparecer() { if (!ocupado()) render(); else m.titulo(); lerContas(() => { if (!ocupado()) render(); }); } };
  });

  /* ========================= à vista × parcelado ========================= */
  Containers.registrar('simulador', ctx => {
    const PADRAO = { titulo: 'À vista × parcelado', vista: '', total: '', parcelas: 1, entrada: false, rendimento: '' }, c = () => Object.assign({}, PADRAO, ctx.def());
    const e = { vista: c().vista, total: c().total, parcelas: c().parcelas, entrada: !!c().entrada, rendimento: c().rendimento };
    const m = molde(ctx, 'simulador', c, 'Simulador · as mudanças valem na hora');
    const mensal = () => { const a = typeof Invest !== 'undefined' ? Invest.config().taxa : 0; return a > 0 ? (Math.pow(1 + a / 100, 1 / 12) - 1) * 100 : 0; };
    function calcular() {
      const rend = e.rendimento === '' ? mensal() : e.rendimento, r = Planejar.simular({ vista: e.vista, total: e.total, parcelas: e.parcelas, entrada: e.entrada, rendimento: rend });
      if (!r) { m.topo.replaceChildren(destaque('Melhor opção', '–', 'Preencha os valores abaixo')); m.faixa.replaceChildren(); m.pe.replaceChildren(); return; }
      m.topo.replaceChildren(destaque('Melhor opção', r.melhor === 'vista' ? 'À vista' : r.melhor === 'parcelado' ? 'Parcelar' : 'Tanto faz', r.melhor === 'igual' ? 'As duas formas empatam' : ['Você economiza o equivalente a ', dinheiro(r.economia)]));
      const op = (rot, v, sub, ganha) => el('div', 'pj-opcao' + (ganha ? ' ganha' : ''), h('span', null, rot), el('strong', null, dinheiro(v)), h('small', null, sub));
      m.faixa.replaceChildren(el('div', 'pj-linha', op('À vista', num(e.vista) || 0, 'paga hoje', r.melhor === 'vista'), op(e.parcelas + 'x', r.vp, 'valor de hoje das parcelas', r.melhor === 'parcelado')));
      m.pe.replaceChildren(el('p', 'pj-aviso', 'Parcela de ', dinheiro(r.parcela), r.taxaMes == null ? '' : ' · juros embutidos de ' + fPct2.format(r.taxaMes) + ' ao mês'));
    }
    function render() {
      m.titulo();
      const mk = (chave, ph) => { const i = entrada(e[chave], { num: true, ph }); i.oninput = () => { e[chave] = chave === 'parcelas' ? Math.max(1, Math.floor(num(i.value) || 1)) : numOu(i.value); ctx.ajustar(e); calcular(); }; return i; };
      const ck = h('input'); ck.type = 'checkbox'; ck.checked = e.entrada; ck.onchange = () => { e.entrada = ck.checked; ctx.ajustar(e); calcular(); };
      m.miolo.replaceChildren(el('div', 'pj-linha', campo('Preço à vista', mk('vista', '0,00')), campo('Total no parcelado', mk('total', '0,00'))),
        el('div', 'pj-linha', campo('Parcelas', mk('parcelas', '1')), campo('Seu dinheiro rende ao mês (%)', mk('rendimento', mensal().toFixed(2).replace('.', ',')))), el('label', 'pj-marca', ck, h('span', null, 'A primeira parcela é paga hoje')));
      calcular();
    }
    aoMudar(m.raiz, ['moeda-mudou', 'valores-ocultos', 'invest-mudou'], calcular);
    return { raiz: m.raiz, iniciar: render, aparecer() { m.titulo(); calcular(); } };
  });
})();