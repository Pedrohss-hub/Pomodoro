/* Contêiner "Lançamentos" (partidas dobradas): cada linha tira um valor da conta "De" e põe na conta "Para" (aba "Diário"; contas na aba "Contas").
   - Botões de operação (Gastei, Recebi, Emprestei, Me pagaram, Assumi, Investi, Reservei p/ fatura, Paguei a fatura, Transferi, Outro): o site escolhe as contas certas.
     Gastei/Recebi aceitam uma categoria nova (vira conta de Despesa/Receita); Emprestei/Me pagaram aceitam um nome novo. Cada pessoa tem DUAS dívidas: "A receber: Nome" (cartão) e "Empréstimo: Nome" (dinheiro que dei);
     Emprestei usa a de empréstimo; Me pagaram e Assumi pedem "Qual dívida" (já vem a do cartão, que é a mais antiga). Passar do cartão para o empréstimo: operação Outro.
   - Compra no cartão vale na data da compra, em uma linha só; as parcelas servem para montar as faturas. Previsto = ainda não aconteceu (fora dos saldos até confirmar).
   - Reservei p/ fatura: o dinheiro continua seu, separado em "Reservado fatura" (fora da carteira); Paguei a fatura pode sair dele.
     Em "Paguei a fatura", o campo "Qual fatura" já vem na mais antiga em aberto e dá para trocar ao editar.
   - Lista do período (js/core/periodo.js) com busca e filtros; cada linha tem ✓ (confirmar previsto), R$ (receber da pessoa), ✎ (editar), ⇄ (estornar: lançamento contrário) e ✕ (apagar: aperte duas vezes).
   - Totais do período: entradas, saídas, saldo; a receber e reservado são os de agora. Tudo é calculado por js/core/financeiro.js e contabil.js.
   Configuração: { titulo }. A primeira vez: botão "Criar abas e contas iniciais". Estilo: css/lancamentos.css. Carregue depois de containers.js, fontes.js, periodo.js, moeda.js, contabil.js e financeiro.js. */
Containers.registrar('lancamentos', ctx => {
  const h = Util.h, C = Contabil, PC = Financeiro.PREF_CARTAO, PE = Financeiro.PREF_EMP, MAX_LINHAS = 150, COM = { manterCache: true };
  const ePessoa = nome => !!Financeiro.pessoaDe(nome);
  const c = () => Object.assign({ titulo: 'Lançamentos' }, ctx.def());
  let m = null, op = 'Gastei', msg = '', ocupado = false, carregando = false, editando = null, apagando = null, timerApagar = 0;
  const filtro = { q: '', op: '', conta: '', quem: '' };
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const fData = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit' });
  const dataDeIso = iso => { const [a, mes, d] = iso.split('-').map(Number); return new Date(a, mes - 1, d); };
  const novoId = Financeiro.novoId;
  const fNum = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const achar = nome => m && m.contas.find(k => norm(k.nome) === norm(nome));
  const mapa = () => new Map(((m && m.contas) || []).map(k => [k.nome, k]));

  // operação = filtro das contas de cada lado: função (lista de escolha), 'pessoa' (nome digitado), 'Despesa'/'Receita' (categoria digitada)
  const grupo = g => k => k.tipo === 'Ativo' && k.grupo === g, tipo = t => k => k.tipo === t;
  const dinheiro = grupo('Dinheiro'), paga = k => dinheiro(k) || k.tipo === 'Passivo', meu = k => k.tipo === 'Ativo' && !['A receber', 'Transitória'].includes(k.grupo);
  const OPS = {
    'Gastei': { de: paga, para: 'Despesa', rotPara: 'Categoria' }, 'Recebi': { de: 'Receita', para: dinheiro, rotDe: 'Categoria' },
    'Emprestei': { de: paga, para: 'pessoa' }, 'Me pagaram': { de: 'pessoa', para: dinheiro }, 'Assumi': { de: 'pessoa', para: tipo('Despesa') },
    'Investi': { de: dinheiro, para: grupo('Investimento') }, 'Reservei p/ fatura': { de: dinheiro, para: grupo('Reservado') },
    'Paguei a fatura': { de: k => dinheiro(k) || k.grupo === 'Reservado', para: tipo('Passivo') }, 'Transferi': { de: meu, para: meu },
    'Outro': { de: () => true, para: () => true }
  };

  /* ---------- o que cada linha é (calculado das contas, nunca gravado) ---------- */
  function descrever(l) {
    const mp = mapa(), de = mp.get(l.de) || {}, para = mp.get(l.para) || {}, pessoa = k => k.grupo === 'A receber';
    const r = (o, cat, sinal, cls) => ({ o, cat: cat || '', sinal: sinal || '', cls });
    if (de.tipo === 'Receita') return r('Recebi', l.de, '+', 'entrada');
    if (para.tipo === 'Despesa') return pessoa(de) ? r('Assumi', l.para, '−', 'saida') : r('Gastei', l.para, '−', 'saida');
    if (de.tipo === 'Despesa') return r('Reembolso', l.de, '+', 'entrada');
    if (pessoa(de) && pessoa(para)) return r('Virou empréstimo', '', '', 'transferencia');
    if (pessoa(para)) return r('Emprestei', '', '', 'emprestimo');
    if (pessoa(de)) return r('Me pagaram', '', '', 'recebimento');
    if (para.tipo === 'Passivo') return r('Paguei a fatura', '', '', 'transferencia');
    if (para.grupo === 'Investimento' && dinheiro(de)) return r('Investi', '', '', 'aporte');
    if (para.grupo === 'Reservado') return r('Reservei p/ fatura', '', '', 'transferencia');
    return meu(de) && meu(para) ? r('Transferi', '', '', 'transferencia') : r('Outro', '', '', 'transferencia');
  }

  const raiz = h('section', 'box lc-box'), topo0 = h('div', 'box-topo'), titulo = h('h2', 'lc-titulo'), acoesTopo = h('div', 'acoes-topo');
  const engrenagem = h('button', 'mini lc-engrenagem', '⚙'); engrenagem.type = 'button'; engrenagem.title = engrenagem.ariaLabel = 'Configurar os lançamentos';
  acoesTopo.append(engrenagem); topo0.append(titulo, acoesTopo);
  const contasEl = h('details', 'lc-contas'), totaisEl = h('div', 'lc-totais'), vazio = h('div', 'lc-vazio'), form = h('div', 'lc-form'), filtros = h('div', 'lc-filtros'), msgEl = h('p', 'lc-msg'), listaEl = h('div', 'lc-lista');
  msgEl.setAttribute('aria-live', 'polite'); vazio.hidden = form.hidden = filtros.hidden = contasEl.hidden = true;
  raiz.append(topo0, totaisEl, vazio, form, filtros, msgEl, listaEl, contasEl);

  /* ---------- formulário ---------- */
  const mk = (tag, cls, attrs) => { const e = h(tag, cls); Object.entries(attrs || {}).forEach(([k, v]) => { if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }); return e; };
  const rotulado = (texto, el, cls) => { const l = h('label', 'lc-campo' + (cls ? ' ' + cls : '')); l.append(h('span', null, texto), el); return l; };
  const fData_ = mk('input', null, { type: 'date', 'aria-label': 'Data' }), fValor = mk('input', null, { type: 'text', inputMode: 'decimal', placeholder: '0,00', autocomplete: 'off', 'aria-label': 'Valor' });
  const fDesc = mk('input', null, { type: 'text', placeholder: 'O que foi', maxLength: 120, autocomplete: 'off', 'aria-label': 'Descrição' });
  const fParc = mk('input', null, { type: 'text', inputMode: 'numeric', maxLength: 2, value: '1', 'aria-label': 'Número de parcelas' }), fPrev = mk('input', null, { type: 'checkbox', 'aria-label': 'Previsto' });
  fValor.addEventListener('change', () => { const n = Financeiro.paraNumero(fValor.value); if (Number.isFinite(n) && n >= 0) fValor.value = fNum.format(n); });
  const wValor = rotulado('Valor', fValor, 'lc-valor-c lc-grande obrig'), wData = rotulado('Data', fData_, 'obrig'), wParc = rotulado('Parcelas', fParc, 'lc-parc');
  const wPrev = h('label', 'lc-prev'); wPrev.append(fPrev, h('span', null, 'Ainda vai acontecer (previsto)'));
  const fOrig = mk('select', null, { 'aria-label': 'Qual dívida' }); fOrig.append(new Option('Cartão', 'cartao'), new Option('Empréstimo', 'emprestimo'));
  const wOrig = rotulado('Qual dívida', fOrig); wOrig.hidden = true;
  const tipos = h('div', 'lc-tipos'); tipos.setAttribute('role', 'group'); tipos.setAttribute('aria-label', 'Operação');
  Object.keys(OPS).forEach(nome => { const b = h('button', null, nome); b.type = 'button'; b.dataset.op = nome; b.onclick = () => { if (!editando) { op = nome; fOrig.value = 'cartao'; montarLados(); } }; tipos.append(b); });
  const btnSalvar = h('button', 'lc-salvar', 'Adicionar'), btnCancelar = h('button', 'mini', 'Cancelar edição'); btnSalvar.type = btnCancelar.type = 'button'; btnCancelar.hidden = true;
  const acoes = h('div', 'lc-acoes'); acoes.append(btnSalvar, btnCancelar);
  const topo = h('div', 'lc-topo'); topo.append(tipos, acoes);
  const linhaA = h('div', 'lc-linha'), linhaB = h('div', 'lc-linha'), linhaC = h('div', 'lc-linha'), aviso = h('p', 'lc-fatura'), listas = h('div');
  linhaA.append(wValor, rotulado('Descrição', fDesc, 'lc-desc-c')); linhaC.append(wOrig, wParc, wPrev);
  // "Qual fatura": só em "Paguei a fatura"; grava "fatura:AAAA-MM" na Referência
  const fFat = h('select'), wFat = rotulado('Qual fatura', fFat), fMes = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
  fFat.setAttribute('aria-label', 'Qual fatura'); linhaC.prepend(wFat);
  function atualizarFaturas(cartao) {
    wFat.hidden = op !== 'Paguei a fatura' || !ehCartao(cartao);
    if (wFat.hidden || fFat.dataset.cartao === cartao) return;
    const lista = C.faturas(m.contas, m.lanc, achar(cartao).nome), atual = editando ? editando.referencia || '' : null;
    const item = (ch, txt) => new Option(fMes.format(dataDeIso(ch + '-01')) + txt, C.REF_FATURA + ch);
    fFat.replaceChildren(new Option('Sem indicar (a mais antiga em aberto)', ''), ...lista.map(f => item(f.vencimento.slice(0, 7), f.aberto > 0 ? ' · falta ' + Moeda.formatar(f.aberto) : ' · paga')));
    if (atual && ![...fFat.options].some(x => x.value === atual)) fFat.append(item(atual.slice(C.REF_FATURA.length), ''));
    const velha = lista.find(f => f.aberto > 0);
    fFat.value = atual !== null ? atual : velha ? C.REF_FATURA + velha.vencimento.slice(0, 7) : '';
    fFat.dataset.cartao = cartao;
  }
  // referência a gravar: a fatura escolhida; se deixou de ser pagamento de fatura, a indicação sai
  const referenciaDoForm = () => op === 'Paguei a fatura' ? (wFat.hidden ? '' : fFat.value) : editando && descrever(editando).o !== 'Paguei a fatura' ? editando.referencia : '';
  form.append(topo, linhaA, linhaB, linhaC, aviso, listas);
  let lados = null;     // { de, para }: cada um { el, ler() }

  const erroEm = (w, el, texto) => { w.classList.add('erro'); el.setAttribute('aria-invalid', 'true'); const e = h('small', 'lc-erro-msg', texto); e.setAttribute('role', 'alert'); w.append(e); };
  const limparErros = () => [[wValor, fValor], [wData, fData_]].concat(lados ? [lados.de.w, lados.para.w].map(w => [w, w.querySelector('input,select')]) : []).forEach(([w, el]) => {
    w.classList.remove('erro'); if (el) el.removeAttribute('aria-invalid'); const e = w.querySelector('.lc-erro-msg'); if (e) e.remove(); });

  // monta os dois lados da operação escolhida; `ini` ({ de, para }) preenche na edição
  function montarLados(ini = {}) {
    limparErros(); delete fFat.dataset.cartao; linhaB.replaceChildren(wData); listas.replaceChildren();
    tipos.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.op === op)));
    const o = OPS[op], ativas = m.contas.filter(k => k.ativa), lado = (rotulo, spec, inicial) => {
      let el, ler;
      if (typeof spec === 'function') {
        el = mk('select'); ativas.filter(spec).forEach(k => el.append(new Option(k.nome, k.nome))); if (inicial) el.value = inicial;
        const recebe = op === 'Me pagaram' && rotulo !== 'De' && spec === dinheiro;        // pode guardar direto para a fatura
        if (recebe && ![...el.options].some(x => x.value === C.CONTA_RECEBIDO)) el.append(new Option(C.CONTA_RECEBIDO, C.CONTA_RECEBIDO));
        if (recebe && inicial) el.value = inicial;
        ler = () => (el.value === C.CONTA_RECEBIDO && !achar(el.value) ? { nome: el.value, criar: C.conta(el.value, 'Ativo', 'Reservado') } : { nome: el.value });
      } else {
        const dl = h('datalist'); dl.id = 'lc-dl-' + ctx.id + rotulo; el = mk('input', null, { type: 'text', maxLength: 40, autocomplete: 'off', placeholder: spec === 'pessoa' ? 'Nome da pessoa' : 'Categoria' }); el.setAttribute('list', dl.id);
        const nomes = spec === 'pessoa' ? [...new Set(ativas.filter(k => k.grupo === 'A receber').map(k => Financeiro.pessoaDe(k.nome) || k.nome))] : ativas.filter(k => k.tipo === spec).map(k => k.nome);
        nomes.forEach(n => { const op_ = h('option'); op_.value = n; dl.append(op_); }); listas.append(dl);
        if (inicial) el.value = spec === 'pessoa' ? Financeiro.pessoaDe(inicial) || inicial : inicial;
        if (spec === 'pessoa' && usaDivida()) el.addEventListener('input', escolherDivida);
        ler = () => {
          const n = el.value.trim(); if (!n && spec === 'pessoa') throw new Error('Informe a pessoa.');
          const nome = spec === 'pessoa' ? contaDe(n) : n || (spec === 'Despesa' ? 'Sem categoria' : 'Outras receitas'), ja = achar(nome);
          if (ja) { if (spec !== 'pessoa' && ja.tipo !== spec) throw new Error('“' + nome + '” já é uma conta de outro tipo.'); return { nome: ja.nome }; }
          return { nome, criar: spec === 'pessoa' ? C.conta(nome, 'Ativo', 'A receber') : C.conta(nome, spec) };
        };
      }
      el.setAttribute('aria-label', rotulo); const w = rotulado(rotulo, el); el.addEventListener('change', atualizarAvisos); el.addEventListener('input', atualizarAvisos); linhaB.append(w); return { el, ler, w };
    };
    lados = { de: lado(o.rotDe || 'De', o.de, ini.de), para: lado(o.rotPara || 'Para', o.para, ini.para) };
    destinoPadrao(); atualizarAvisos();
  }
  // pagamento de dívida de cartão já vai separado para a fatura; empréstimo volta para o Banco
  function destinoPadrao() {
    if (op !== 'Me pagaram' || editando || !lados) return;
    const primeiro = [...lados.para.el.options].find(x => x.value !== C.CONTA_RECEBIDO);
    lados.para.el.value = fOrig.value === 'cartao' ? C.CONTA_RECEBIDO : primeiro ? primeiro.value : C.CONTA_RECEBIDO;
  }
  const ehCartao = nome => { const k = achar(nome); return !!k && k.tipo === 'Passivo'; };
  // conta da pessoa: Emprestei vai para a dívida de empréstimo; Me pagaram e Assumi usam a dívida escolhida em "Qual dívida"
  const usaDivida = () => op === 'Me pagaram' || op === 'Assumi';
  const contaDe = n => ((op === 'Emprestei' && !ehCartao(lados.de.el.value)) || (usaDivida() && fOrig.value === 'emprestimo') ? PE : PC) + n;
  const dividaDe = nome => Financeiro.devidos(m).pessoas.find(x => norm(x.nome) === norm(nome));
  // já escolhe a dívida: a do cartão (a fatura mais antiga) e, se ela só deve empréstimo, a de empréstimo
  function escolherDivida() {
    const p = dividaDe(lados.de.el.value);
    if (p && !editando) fOrig.value = p.cartao.saldo > 0 || p.emprestimo.saldo <= 0 ? 'cartao' : 'emprestimo';
    destinoPadrao(); atualizarAvisos();
  }
  function atualizarAvisos() {
    if (!lados) return;
    const de = lados.de.el.value, comParcelas = ['Gastei', 'Emprestei', 'Outro'].includes(op) && ehCartao(de);
    wParc.hidden = !comParcelas; atualizarFaturas(lados.para.el.value); wPrev.hidden = !(fData_.value > Financeiro.hojeIso() || fPrev.checked);
    let txt = '';
    if (comParcelas && fData_.value) { const v = C.vencimentos(achar(de), fData_.value, 1)[0]; if (v) txt = 'Cai na fatura que vence em ' + fData.format(dataDeIso(v)) + '.'; }
    const p = usaDivida() && lados.de.el.value.trim() ? dividaDe(lados.de.el.value) : null, dois = !!p && p.cartao.saldo > 0 && p.emprestimo.saldo > 0;
    wOrig.hidden = !usaDivida() || !!(!dois && !editando);
    if (usaDivida() && lados.de.el.value.trim()) {
      const so = p ? (fOrig.value === 'emprestimo' ? p.emprestimo.saldo : p.cartao.saldo) : 0;
      txt = p ? p.nome + ' deve ' + Moeda.formatar(p.saldo) + ' agora' + (dois ? ' (cartão ' + Moeda.formatar(p.cartao.saldo) + ' · empréstimo ' + Moeda.formatar(p.emprestimo.saldo) + ')' : '') + (dois || editando ? '. Esta linha mexe só na dívida do ' + (fOrig.value === 'emprestimo' ? 'empréstimo' : 'cartão') + ': ' + Moeda.formatar(so) + '.' : '.') : 'Ninguém com esse nome te deve nada agora.';
    }
    if (op === 'Emprestei' && ehCartao(de)) txt = 'Usou o seu cartão: entra em “A receber”, não em empréstimo. ' + txt;
    aviso.textContent = txt; aviso.hidden = !txt;
  }
  fData_.onchange = atualizarAvisos; fPrev.onchange = atualizarAvisos; fOrig.onchange = () => { destinoPadrao(); atualizarAvisos(); };
  const hoje = () => { fData_.value = Financeiro.hojeIso(); };

  /* ---------- desenho ---------- */
  function totais() {
    const per = Periodo.atual(), s = Financeiro.somas(m, per.de, per.ate), cart = Financeiro.carteira(m), alvo = totaisEl; alvo.replaceChildren();
    const chip = (rot, v, cls, extra) => { const e = h('div', 'lc-chip ' + (cls || '')); e.append(h('span', 'lc-chip-rot', rot), Moeda.valor(v)); if (extra) e.append(h('span', 'lc-chip-extra', extra)); alvo.append(e); };
    chip('Entradas', s.entradas, 'entrada'); chip('Saídas', s.saidas, 'saida', s.previstas ? 'previsto: ' + Moeda.formatar(s.previstas) : '');
    chip('Saldo', s.saldo, s.saldo < 0 ? 'negativo' : 'entrada'); chip('A receber', cart.aReceber, 'receber');
    if (cart.reservado) chip('Reservado p/ fatura', cart.reservado, 'aporte');
    if (cart.adiantado > 0) chip('Pago adiantado', cart.adiantado, 'aporte');
  }
  function linhaDe(l) {
    const d = descrever(l), prev = Financeiro.previstoAgora(l) || l.previsto, el = h('div', 'lc-item' + (prev ? ' previsto' : '') + (l.pendente ? ' pendente' : ''));
    const cat = h('span', 'lc-cat'); let ic = '', cor = '';
    try { ic = Categorias.financeiro.icone(d.cat); cor = Categorias.financeiro.cor(d.cat) || ''; } catch (e) { /* sem categorias */ }
    const ponto = h('i', 'lc-ponto'); if (cor) ponto.style.background = cor; cat.append(ponto, h('span', null, (ic ? ic + ' ' : '') + (d.cat || (d.o === 'Emprestei' && ehCartao(l.de) ? 'Usou meu cartão' : d.o))));
    const detalhes = [l.de + ' → ' + l.para, l.parcelas > 1 && l.parcelas + 'x', l.previsto && 'previsto', l.estorna && 'estorno'].filter(Boolean).join(' · ');
    const desc = h('span', 'lc-desc'); desc.append(h('span', 'lc-desc-t', l.descricao || '(sem descrição)'), h('small', null, detalhes));
    const val = h('span', 'lc-val ' + d.cls), v = Moeda.valor(l.valor); if (d.sinal) v.prepend(d.sinal + ' '); val.append(v);
    const bt = (txt, titulo, fn, cls) => { const b = h('button', 'mini lc-bt' + (cls ? ' ' + cls : ''), txt); b.type = 'button'; b.title = titulo; b.setAttribute('aria-label', titulo); b.disabled = ocupado || carregando; b.onclick = fn; return b; };
    const ac = h('span', 'lc-ac');
    if (l.pendente) ac.append(h('i', 'lc-gira'));
    else {
      if (l.previsto) ac.append(bt('✓', 'Confirmar: já aconteceu', () => mudar(l, { previsto: false }, 'Confirmando…')));
      if (d.o === 'Emprestei' && dividaEm(l.para)) ac.append(bt('R$', 'Registrar um recebimento', () => receberDe(l.para)));
      ac.append(bt('✎', 'Editar', () => editar(l)));
      if (!l.estorna && !m.lanc.some(x => x.estorna === l.id)) ac.append(bt('⇄', 'Estornar: criar o lançamento contrário', () => estornar(l)));
      const pedindo = apagando === l.id; ac.append(bt(pedindo ? 'Apagar?' : '✕', pedindo ? 'Confirmar: apagar este lançamento' : 'Apagar', () => apagar(l), pedindo ? 'perigo' : ''));
    }
    el.append(h('span', 'lc-data', fData.format(dataDeIso(l.data))), cat, desc, val, ac);
    return el;
  }
  const passaFiltro = l => {
    const d = descrever(l);
    if (filtro.op && d.o !== filtro.op) return false;
    if (filtro.conta && l.de !== filtro.conta && l.para !== filtro.conta) return false;
    if (filtro.quem === 'meus' && (ePessoa(l.de) && d.o !== 'Assumi' || ePessoa(l.para))) return false;
    if (filtro.quem === 'outras' && !(ePessoa(l.de) || ePessoa(l.para))) return false;
    return !filtro.q || norm([l.descricao, l.de, l.para, l.obs, d.o].join(' ')).includes(norm(filtro.q));
  };
  function render() { guardandoRolagem(renderInterno); }
  // redesenhar não pode mexer na rolagem: segura a altura e volta para onde você estava (o celular pulava para cima)
  function guardandoRolagem(fazer) {
    const y = window.scrollY, h0 = raiz.offsetHeight; raiz.style.minHeight = h0 + 'px';
    try { fazer(); } finally {
      const volta = () => { raiz.style.minHeight = ''; if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y); };
      volta(); requestAnimationFrame(volta); setTimeout(volta, 150);
    }
  }
  function renderInterno() {
    titulo.textContent = c().titulo; listaEl.replaceChildren(); vazio.replaceChildren(); vazio.hidden = form.hidden = filtros.hidden = contasEl.hidden = true; totaisEl.replaceChildren();
    msgEl.textContent = msg || (carregando ? 'Sincronizando com a planilha…' : '');
    if (!m) { vazio.hidden = false; vazio.append(botao('Criar abas e contas iniciais', preparar, 'lc-salvar'), botao('Tentar de novo', () => carregar(true), 'mini')); return; }
    form.hidden = filtros.hidden = contasEl.hidden = false; totais();
    if (!lados) { hoje(); montarLados(); }
    if (!contasEl.firstChild) formConta();
    const doP = m.lanc.filter(l => Periodo.contem(l.data)), vis = doP.filter(passaFiltro).sort((a, b) => a.data < b.data ? 1 : a.data > b.data ? -1 : (b.linha == null ? 1e9 : b.linha) - (a.linha == null ? 1e9 : a.linha));
    if (!vis.length) listaEl.append(h('p', 'lc-nada', doP.length ? 'Nenhum lançamento com esses filtros.' : 'Nenhum lançamento em ' + Periodo.atual().rotulo + '.'));
    vis.slice(0, MAX_LINHAS).forEach(l => listaEl.append(linhaDe(l)));
    if (vis.length > MAX_LINHAS) listaEl.append(h('p', 'lc-nada', 'Mostrando ' + MAX_LINHAS + ' de ' + vis.length + ' (use a busca ou o período para ver os outros).'));
    const sel = fFConta.value; fFConta.replaceChildren(new Option('Todas as contas', '')); m.contas.forEach(k => fFConta.append(new Option(k.nome, k.nome))); fFConta.value = sel;
    btnSalvar.disabled = ocupado; btnSalvar.classList.toggle('enviando', ocupado); btnSalvar.textContent = ocupado ? 'Enviando…' : editando ? 'Salvar alterações' : 'Adicionar';
  }
  const botao = (txt, fn, cls) => { const b = h('button', cls || 'mini', txt); b.type = 'button'; b.onclick = fn; return b; };
  const fBusca = mk('input', null, { type: 'search', placeholder: 'Buscar…', 'aria-label': 'Buscar lançamentos' }), fFOp = mk('select', null, { 'aria-label': 'Filtrar por operação' });
  const fFQuem = mk('select', null, { 'aria-label': 'Filtrar por pessoa' }), fFConta = mk('select', null, { 'aria-label': 'Filtrar por conta' });
  fFOp.append(new Option('Todas as operações', '')); Object.keys(OPS).concat('Reembolso', 'Virou empréstimo').forEach(n => fFOp.append(new Option(n, n)));
  [['', 'De todos'], ['meus', 'Só meus'], ['outras', 'De outras pessoas']].forEach(([v, r]) => fFQuem.append(new Option(r, v)));
  filtros.append(fBusca, fFOp, fFQuem, fFConta);
  fBusca.oninput = () => { filtro.q = fBusca.value; render(); }; fFOp.onchange = () => { filtro.op = fFOp.value; render(); };
  fFQuem.onchange = () => { filtro.quem = fFQuem.value; render(); }; fFConta.onchange = () => { filtro.conta = fFConta.value; render(); };

  // criar conta nova ou corrigir uma que já existe (mesmo nome): é aqui que se informa o dia que a fatura fecha e o dia que vence
  function formConta() {
    contasEl.replaceChildren(h('summary', null, 'Contas e cartões: nova conta ou dias da fatura'));
    const caixa = h('div', 'lc-linha'); contasEl.append(caixa);
    const campo = (rot, el) => { el.setAttribute('aria-label', rot); caixa.append(rotulado(rot, el)); return el; };
    const nome = campo('Nome da conta', mk('input', null, { type: 'text', maxLength: 40 })), t = mk('select'), g = mk('select');
    C.TIPOS.forEach(x => t.append(new Option(x, x))); C.GRUPOS.forEach(x => g.append(new Option(x, x)));
    campo('Tipo da conta', t); campo('Grupo (só Ativo)', g);
    const fecha = campo('Fecha no dia', mk('input', null, { type: 'number', min: 1, max: 31 })), vence = campo('Vence no dia', mk('input', null, { type: 'number', min: 1, max: 31 }));
    caixa.append(botao('Salvar conta', () => {
      const n = nome.value.trim(); if (!n) { msg = 'Digite o nome da conta.'; return render(); }
      const velha = achar(n), k = Object.assign(C.conta(velha ? velha.nome : n, t.value, t.value === 'Ativo' ? g.value : '', Number(fecha.value) || 0, Number(vence.value) || 0), { linha: velha && velha.linha });
      executar('Salvando a conta…', x => ({ contas: velha ? x.contas.map(y => y === velha ? k : y) : x.contas.concat(k), lanc: x.lanc }),
        () => velha ? Fontes.atualizar('pd-contas', velha.linha, { tipo: k.tipo, grupo: k.grupo, fechamento: k.fechamento, vencimento: k.vencimento }, COM) : gravarConta(k));
    }, 'mini'));
  }

  /* ---------- ler e gravar ---------- */
  async function carregar(forcar, manterMsg) {                      // devolve se leu
    const antes = msg; carregando = true; render(); const r = await Financeiro.ler(!!forcar); carregando = false;
    if (r.ok) { m = { contas: r.contas, lanc: r.lanc }; msg = manterMsg ? antes : statusFila(); if (lados && !editando) montarLados({ de: lados.de.el.value, para: lados.para.el.value }); }
    else if (!m) msg = 'Ainda não li as abas (' + r.erro + '). Na primeira vez, toque em “Criar abas e contas iniciais”.';
    else msg = manterMsg ? antes : 'Não consegui ler: ' + r.erro;
    render(); return r.ok;
  }
  const erroTxt = err => err && err.tipo === 'rede' || /internet|conexão/i.test((err && err.message) || '') ? 'Sem conexão: nada foi gravado. Tente de novo quando voltar.' : (err && err.message) || 'erro desconhecido';
  // mostra a mudança na hora (`aplicar` devolve o novo m); se a gravação falhar, volta ao que estava
  async function executar(texto, aplicar, trabalho) {
    if (ocupado) return;
    const antes = m; if (aplicar) m = aplicar(m);
    ocupado = true; msg = texto; render(); let ok = true;
    try { await trabalho(); msg = ''; } catch (err) { ok = false; m = antes; msg = erroTxt(err); }
    ocupado = false; render(); await carregar(true, !ok);
  }
  const comLanc = (x, fn) => ({ contas: x.contas, lanc: fn(x.lanc.slice()) });
  const gravarConta = k => Fontes.gravar('pd-contas', k, COM);
  const campos = Financeiro.campos, limpar = Financeiro.limpar;

  function preparar() {
    return executar('Criando abas e contas…', null, async () => {
      Financeiro.criarFontes();
      for (const id of ['pd-contas', 'pd-diario']) await Fontes.criarAba(id);
      const r = await Financeiro.ler(true), tem = new Set(r.ok ? r.contas.map(k => k.nome) : []), faltam = C.planoInicial().filter(k => !tem.has(k.nome));
      for (const [i, k] of faltam.entries()) { msg = 'Gravando conta ' + (i + 1) + ' de ' + faltam.length + '…'; render(); await gravarConta(k); }
    });
  }
  function lerForm() {
    const valor = Financeiro.paraNumero(fValor.value), erros = []; limparErros();
    if (!(valor > 0)) erros.push([wValor, fValor, !fValor.value.trim() ? 'Informe o valor' : 'O valor precisa ser maior que zero']);
    if (!fData_.value) erros.push([wData, fData_, 'Informe a data']);
    const de = lados.de.ler(), para = lados.para.ler();
    if (erros.length) { erros.forEach(([w, el, t]) => erroEm(w, el, t)); erros[0][1].focus(); throw new Error('Preencha o que está em vermelho para continuar.'); }
    return { valor, data: fData_.value, descricao: fDesc.value.trim(), de, para, parcelas: wParc.hidden ? 1 : Math.max(1, Math.min(60, Math.floor(Number(fParc.value)) || 1)), previsto: !wPrev.hidden && fPrev.checked };
  }
  function limparForm() {
    fValor.value = fDesc.value = ''; fParc.value = '1'; fPrev.checked = false; hoje(); op = 'Gastei'; lados = null; limparErros(); render();
  }
  function salvar() {
    if (!m || (ocupado && editando)) return;                         // lançamento novo vai para a fila de gravação e não espera o anterior
    let f; try { f = lerForm(); } catch (err) { msg = err.message; return render(); }
    const novas = [f.de.criar, f.para.criar].filter(Boolean).filter((k, i, a) => a.findIndex(x => x.nome === k.nome) === i);
    const l = { id: editando ? editando.id : novoId(), linha: editando ? editando.linha : null, data: f.data, descricao: f.descricao || (editando ? '' : op), valor: f.valor, de: f.de.nome || f.de.criar.nome, para: f.para.nome || f.para.criar.nome,
      parcelas: f.parcelas, previsto: f.previsto, estorna: editando ? editando.estorna : '', referencia: referenciaDoForm(), obs: editando ? editando.obs : '', pendente: true };
    const erro = C.validar(m.contas.concat(novas), m.lanc.filter(x => !editando || x.id !== l.id).concat(l)).find(e => e.id === l.id);
    if (erro) { msg = 'Não deu: ' + erro.erro + '.'; return render(); }
    const antes = editando; editando = null; btnCancelar.hidden = true; limparForm(); fValor.focus();
    if (!antes) { Financeiro.enviar([l], novas); m = Financeiro.emCache() || m; msg = statusFila(); return render(); }
    executar('Salvando…', x => ({ contas: x.contas.concat(novas), lanc: antes ? x.lanc.map(y => y.id === l.id ? l : y) : x.lanc.concat(l) }), async () => {
      for (const k of novas) await gravarConta(k);
      if (antes) await Fontes.atualizar('pd-diario', l.linha, campos(l), COM); else await Fontes.gravar('pd-diario', limpar(campos(l)), COM);
    });
  }
  const statusFila = () => { const e = Financeiro.statusFila(); return e.erro || (e.pendentes ? 'Gravando' + (e.pendentes > 1 ? ' (mais ' + (e.pendentes - 1) + ' na fila)' : '') + '…' : ''); };
  document.addEventListener('fin-fila', () => { if (!raiz.isConnected || !m) return; const c = Financeiro.emCache(); if (c && !ocupado) m = c; msg = statusFila(); render(); });
  function mudar(l, mud, texto) {
    executar(texto, x => comLanc(x, ls => ls.map(y => y.id === l.id ? Object.assign({}, y, mud) : y)), () => Fontes.atualizar('pd-diario', l.linha, mud, COM));
  }
  function estornar(l) {
    const e = C.estorno(l, novoId(), Financeiro.hojeIso()); e.parcelas = 1; e.previsto = false; e.referencia = ''; e.obs = '';
    Financeiro.enviar([e], []); m = Financeiro.emCache() || m; msg = statusFila(); render();
  }
  function editar(l) {
    editando = l; apagando = null; op = ['Reembolso'].includes(descrever(l).o) ? 'Outro' : descrever(l).o;
    fData_.value = l.data; fValor.value = fNum.format(l.valor); fDesc.value = l.descricao; fParc.value = String(l.parcelas || 1); fPrev.checked = l.previsto;
    fOrig.value = l.de.startsWith(PE) ? 'emprestimo' : 'cartao'; montarLados({ de: l.de, para: l.para }); btnCancelar.hidden = false; msg = ''; render();
    form.scrollIntoView && form.scrollIntoView({ behavior: 'smooth', block: 'center' }); fValor.focus();
  }
  // a dívida em aberto que está nesta conta de pessoa: { p, origem, saldo } ou null
  function dividaEm(conta) {
    for (const p of Financeiro.devidos(m).pessoas) {
      if (p.contaEmp === conta && p.emprestimo.saldo > 0) return { p, origem: 'emprestimo', saldo: p.emprestimo.saldo };
      if (p.conta === conta && p.cartao.saldo > 0) return { p, origem: 'cartao', saldo: p.cartao.saldo };
    }
    return null;
  }
  function receberDe(conta) {
    if (editando) cancelar();
    const d = dividaEm(conta);
    op = 'Me pagaram'; hoje(); fOrig.value = d && d.origem === 'emprestimo' ? 'emprestimo' : 'cartao'; fValor.value = d ? fNum.format(d.saldo) : ''; montarLados({ de: conta });
    form.scrollIntoView && form.scrollIntoView({ behavior: 'smooth', block: 'center' }); fValor.focus(); fValor.select();
  }
  function cancelar() { editando = null; btnCancelar.hidden = true; limparForm(); }
  function apagar(l) {
    if (apagando !== l.id) { apagando = l.id; clearTimeout(timerApagar); timerApagar = setTimeout(() => { apagando = null; render(); }, 4000); return render(); }
    apagando = null; clearTimeout(timerApagar);
    executar('Apagando…', x => comLanc(x, ls => ls.filter(y => y.id !== l.id)), () => Fontes.excluirRegistro('pd-diario', l.linha, { id: l.id }, COM));   // o script só apaga se a linha ainda tiver este ID
  }
  btnSalvar.onclick = salvar; btnCancelar.onclick = cancelar;
  [fValor, fDesc, fParc].forEach(e => e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); salvar(); } }));

  /* ---------- ⚙ ---------- */
  const CAMPOS = [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' }];
  // quando uma leitura termina (↻ Atualizar, outro aparelho), mostra o que chegou; durante a nossa própria gravação não mexe
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && ev.detail && ['pd-diario', 'pd-contas'].includes(ev.detail.id) && !Financeiro.statusFila().gravando) { if (!ocupado) carregar(false, true); }; });
  engrenagem.onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Lançamentos · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: c, aoMudar: (k, v) => { ctx.ajustar({ [k]: v }); render(); Painel.titulo(c().titulo); } });

  document.addEventListener('periodo-mudou', () => { if (raiz.isConnected && m) render(); });
  ['moeda-mudou', 'valores-ocultos', 'categorias-mudou'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected && m) render(); }));

  Financeiro.criarFontes(); render();
  return { raiz, iniciar() { if (ctx.visivel()) carregar(false); }, aparecer() { carregar(false); } };
});