/* Contêiner "Cartão e pessoas": as FATURAS do cartão de crédito e o que as outras pessoas me devem. Tudo calculado das contas (js/core/financeiro.js e contabil.js).
   Tela: (1) faixa de meses (cada mês = uma fatura, com total e estado: Aberta, Fechada, Futura, Vencida ou Paga ✓; "Paga" é calculado: os pagamentos quitam as faturas
   mais antigas primeiro); (2) a fatura escolhida (total, pago, em aberto, quando fecha e vence, minha parte × de outras pessoas) e os itens dela (Tudo / Minhas / De outras pessoas);
   (3) "Reservei" (separa dinheiro para a fatura, no todo ou em parte, sem sair da sua conta: vai para "Reservado fatura") e "Paguei" (quita no todo ou em parte, do reservado ou do banco);
   (4) "Quem usou": cada pessoa com o que deve agora; "Recebi" (ela me pagou) e "Assumi" (eu cubro: vira despesa minha). Compra parcelada aparece uma parcela por fatura.
   Configuração: { titulo }. Esta tela NÃO depende da barra de período: o mês é escolhido na faixa. Estilo: css/lancamentos.css (classes ca-*). Carregue depois de lancamentos.js. */
Containers.registrar('cartao', ctx => {
  const h = Util.h, C = Contabil, PREFIXO = 'A receber: ', COM = { manterCache: true };
  const c = () => Object.assign({ titulo: 'Cartão e pessoas' }, ctx.def());
  let m = null, mesSel = null, cartaoSel = '', vista = 'tudo', painel = null, msg = '', ocupado = false, centrar = true;
  const ESTADOS = { fechada: 'Fechada', aberta: 'Aberta', futura: 'Futura', vencida: 'Vencida', paga: 'Paga ✓' };
  const p2 = n => String(n).padStart(2, '0'), norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const fMes = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }), fCurto = new Intl.DateTimeFormat(undefined, { month: 'short' }), fData = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit' });
  const dataDeIso = iso => { const [a, mes, d] = iso.split('-').map(Number); return new Date(a, mes - 1, d); };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1), rotLongo = ch => cap(fMes.format(dataDeIso(ch + '-01')));
  const fNum = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const noMes = (a, mes, d) => { const b = new Date(a, mes, 1); return new Date(b.getFullYear(), b.getMonth(), Math.min(d, new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate())); };
  const paraIso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());

  const raiz = h('section', 'box ca-box'), topo = h('div', 'box-topo'), titulo = h('h2', 'ca-titulo'), acoesTopo = h('div', 'acoes-topo');
  const engrenagem = h('button', 'mini ca-engrenagem', '⚙'); engrenagem.type = 'button'; engrenagem.title = engrenagem.ariaLabel = 'Configurar o cartão';
  acoesTopo.append(engrenagem); topo.append(titulo, acoesTopo);
  const msgEl = h('p', 'ca-msg'), avisoEl = h('p', 'ca-aviso'), corpo = h('div', 'ca-faturas'); msgEl.setAttribute('aria-live', 'polite');
  raiz.append(topo, msgEl, avisoEl, corpo);
  const botao = (txt, fn, cls) => { const b = h('button', cls || 'mini', txt); b.type = 'button'; b.disabled = ocupado; b.onclick = fn; return b; };
  const entrada = (t, v) => { const e = h('input'); e.type = t; e.value = v == null ? '' : v; return e; };
  const campo = (rot, el) => { el.setAttribute('aria-label', rot); const l = h('label', 'ca-gp-campo'); l.append(h('span', 'ca-gp-rot', rot), el); return l; };
  const escolha = nomes => { const s = h('select'); nomes.forEach(n => s.append(new Option(n, n))); return s; };

  // dia que a fatura fecha e vence; estado pelo calendário (sem os dias: vale o mês)
  function ciclo(k, chave, hoje) {
    if (!k.vencimento || !k.fechamento) { const atual = hoje.slice(0, 7); return { estado: chave < atual ? 'vencida' : chave === atual ? 'aberta' : 'futura' }; }
    const [a, mes] = chave.split('-').map(Number), mf = k.vencimento > k.fechamento ? mes - 1 : mes - 2;
    const venc = noMes(a, mes - 1, k.vencimento), fecha = noMes(a, mf, k.fechamento), antes = noMes(a, mf - 1, k.fechamento);
    return { venc, fecha, estado: hoje > paraIso(venc) ? 'vencida' : hoje > paraIso(fecha) ? 'fechada' : hoje > paraIso(antes) ? 'aberta' : 'futura' };
  }
  const cartoes = () => m.contas.filter(k => k.tipo === 'Passivo' && k.ativa && (!cartaoSel || k.nome === cartaoSel));
  // faturas por mês de vencimento + os itens (uma parcela de cada compra)
  function porMes() {
    const meses = new Map(), mapa = new Map(m.contas.map(k => [k.nome, k])), reg = ch => { if (!meses.has(ch)) meses.set(ch, { chave: ch, total: 0, pago: 0, itens: [] }); return meses.get(ch); };
    cartoes().forEach(k => {
      C.faturas(m.contas, m.lanc, k.nome).forEach(f => { const x = reg(f.vencimento.slice(0, 7)); x.total += f.total; x.pago += f.pago; });
      m.lanc.filter(l => !l.previsto && l.de === k.nome).forEach(l => {
        const dest = mapa.get(l.para) || {}, pessoa = dest.grupo === 'A receber' ? dest.nome.replace(PREFIXO, '') : '', ps = C.parcelar(k, l);
        ps.forEach((p, i) => reg(p.vencimento.slice(0, 7)).itens.push({ l, k, pessoa, valor: p.valor, parcela: ps.length > 1 ? (i + 1) + '/' + ps.length : '', venc: p.vencimento }));
      });
    });
    return [...meses.values()].sort((a, b) => a.chave < b.chave ? -1 : 1);
  }
  const estadoDe = (f, hoje) => {
    if (f.total > 0 && f.total - f.pago < 0.005) return 'paga';
    const cs = cartoes().map(k => ciclo(k, f.chave, hoje)), ordem = ['fechada', 'aberta', 'futura', 'vencida'];
    return ordem.find(e => cs.some(x => x.estado === e)) || 'aberta';
  };

  function desenhar() {
    titulo.textContent = c().titulo; msgEl.textContent = msg; corpo.replaceChildren(); avisoEl.hidden = true;
    if (!m) { avisoEl.hidden = false; avisoEl.textContent = msg ? '' : 'Carregando…'; return; }
    const hoje = Financeiro.hojeIso(), ks = cartoes(), todos = m.contas.filter(k => k.tipo === 'Passivo' && k.ativa);
    if (!todos.length) { corpo.append(h('p', 'ca-nada', 'Nenhum cartão cadastrado. Em Transações → “Contas e cartões”, crie uma conta do tipo Passivo com os dias de fechamento e vencimento.')); return; }
    if (todos.length > 1) { const s = escolha(['Todos os cartões'].concat(todos.map(k => k.nome))); s.value = cartaoSel || 'Todos os cartões'; s.setAttribute('aria-label', 'Cartão'); s.onchange = () => { cartaoSel = s.value === 'Todos os cartões' ? '' : s.value; mesSel = null; centrar = true; desenhar(); }; corpo.append(s); }
    const meses = porMes(); if (!meses.length) { corpo.append(h('p', 'ca-nada', 'Ainda não há compras no cartão.')); }
    else {
      const atual = hoje.slice(0, 7); if (!mesSel || !meses.some(x => x.chave === mesSel)) mesSel = (meses.find(x => x.chave >= atual) || meses[meses.length - 1]).chave;
      const tira = h('div', 'ca-tira');
      meses.forEach(f => {
        const e = estadoDe(f, hoje), b = h('button', 'ca-chip-mes ' + e); b.type = 'button'; b.setAttribute('aria-pressed', String(f.chave === mesSel));
        b.append(h('span', 'ca-pn', cap(fCurto.format(dataDeIso(f.chave + '-01')).replace('.', '')) + ' ' + f.chave.slice(2, 4)), Moeda.valor(f.total), h('span', 'ca-ps', ESTADOS[e]));
        b.onclick = () => { mesSel = f.chave; painel = null; desenhar(); }; tira.append(b);
      });
      corpo.append(tira); fatura(corpo, meses.find(x => x.chave === mesSel), hoje, ks);
      if (centrar) { const ch = tira.querySelector('[aria-pressed="true"]'); if (ch && tira.clientWidth) { tira.scrollLeft = ch.offsetLeft - (tira.clientWidth - ch.offsetWidth) / 2; centrar = false; } }
    }
    pessoas(corpo, meses.find(x => x.chave === mesSel));
  }
  function fatura(alvo, f, hoje, ks) {
    const e = estadoDe(f, hoje), aberto = Math.max(0, f.total - f.pago), minha = f.itens.filter(i => !i.pessoa).reduce((s, i) => s + i.valor, 0), outras = f.itens.filter(i => i.pessoa).reduce((s, i) => s + i.valor, 0);
    const hero = h('div', 'ca-hero'), topoH = h('div', 'ca-hero-topo'), datas = [];
    topoH.append(h('span', 'ca-hero-mes', rotLongo(f.chave)), h('span', 'ca-pill ' + e, ESTADOS[e]));
    const cs = ks.map(k => ciclo(k, f.chave, hoje)).filter(x => x.fecha);
    if (cs.length && cs.every(x => paraIso(x.fecha) === paraIso(cs[0].fecha) && paraIso(x.venc) === paraIso(cs[0].venc))) datas.push('Fecha ' + fData.format(cs[0].fecha) + ' · vence ' + fData.format(cs[0].venc));
    const reservado = Financeiro.carteira(m).reservado;
    hero.append(topoH, h('div', 'ca-hero-total').appendChild(Moeda.valor(f.total)).parentNode, h('p', 'ca-hero-datas', datas.concat(['pago ' + Moeda.formatar(f.pago) + ' · em aberto ' + Moeda.formatar(aberto)]).join(' · ')),
      h('p', 'ca-sub', 'Minha parte ' + Moeda.formatar(minha) + ' · de outras pessoas ' + Moeda.formatar(outras) + (reservado ? ' · reservado ' + Moeda.formatar(reservado) : '')));
    const acs = h('div', 'ca-hero-acao'); acs.append(botao('Reservei', () => { painel = { tipo: 'reservei', f }; desenhar(); }), botao('Paguei', () => { painel = { tipo: 'paguei', f }; desenhar(); }));
    hero.append(acs); alvo.append(hero);
    if (painel && painel.f && painel.f.chave === f.chave) alvo.append(formFatura(painel.tipo, f, aberto, hoje, ks));
    const seg = h('div', 'ca-seg'); [['tudo', 'Tudo'], ['minhas', 'Minhas'], ['outras', 'De outras pessoas']].forEach(([v, r]) => { const b = h('button', null, r); b.type = 'button'; b.setAttribute('aria-pressed', String(vista === v)); b.onclick = () => { vista = v; desenhar(); }; seg.append(b); });
    const lista = h('div', 'ca-lista');
    f.itens.filter(i => vista === 'tudo' || (vista === 'minhas') === !i.pessoa).sort((a, b) => a.l.data < b.l.data ? 1 : -1).forEach(i => {
      const el = h('div', 'ca-item'); el.append(h('span', 'ca-data', fData.format(dataDeIso(i.l.data))), h('span', 'ca-desc', (i.l.descricao || '(sem descrição)') + (i.parcela ? ' · parcela ' + i.parcela : '') + (i.pessoa ? ' · de ' + i.pessoa : '') + (ks.length > 1 ? ' · ' + i.k.nome : '')), Moeda.valor(i.valor)); lista.append(el);
    });
    if (!lista.firstChild) lista.append(h('p', 'ca-nada', 'Nenhum item nesta fatura.'));
    alvo.append(seg, lista);
  }
  // Reservei / Paguei: valor (no todo ou em parte), data e de onde sai
  function formFatura(tipo, f, aberto, hoje, ks) {
    const el = h('div', 'ca-painel ca-guardar-painel'), reservado = Financeiro.carteira(m).reservado, dinheiro = m.contas.filter(k => k.tipo === 'Ativo' && k.grupo === 'Dinheiro' && k.ativa).map(k => k.nome);
    const valor = entrada('text', fNum.format(tipo === 'paguei' ? aberto : Math.max(0, aberto - reservado))), data = entrada('date', hoje), cartao = escolha(ks.map(k => k.nome));
    const de = escolha(tipo === 'paguei' && reservado > 0 ? ['Reservado fatura'].concat(dinheiro) : dinheiro);
    el.append(h('p', 'ca-gp-tit', tipo === 'reservei' ? 'Reservei dinheiro para esta fatura' : 'Paguei esta fatura'), campo('Valor', valor), campo('Data', data), campo(tipo === 'reservei' ? 'Separei de' : 'Saiu de', de));
    if (ks.length > 1) el.append(campo('Cartão', cartao));
    el.append(botao('Salvar', () => {
      const v = Financeiro.paraNumero(valor.value); if (!(v > 0) || !data.value) { msg = 'Informe o valor e a data.'; return desenhar(); }
      const rot = rotLongo(f.chave), alvoNome = tipo === 'reservei' ? 'Reservado fatura' : cartao.value;
      gravar([{ de: de.value, para: alvoNome, valor: v, data: data.value, descricao: (tipo === 'reservei' ? 'Reservei para a fatura de ' : 'Fatura de ') + rot }]);
    }, 'ca-gp-ok mini'), botao('Cancelar', () => { painel = null; desenhar(); }));
    return el;
  }
  function pessoas(alvo, f) {
    const sec = h('div', 'ca-pgrid'), dev = Financeiro.devidos(m), deste = nome => f ? f.itens.filter(i => i.pessoa === nome).reduce((s, i) => s + i.valor, 0) : 0;
    const eu = h('div', 'ca-pcard'); eu.append(h('span', 'ca-pn', 'Eu'), Moeda.valor(f ? f.itens.filter(i => !i.pessoa).reduce((s, i) => s + i.valor, 0) : 0)); sec.append(eu);
    dev.pessoas.forEach(p => {
      const card = h('div', 'ca-pcard'); card.append(h('span', 'ca-pn', p.nome), h('span', 'ca-ps', 'deve ' + Moeda.formatar(p.saldo) + (deste(p.nome) ? ' · nesta fatura ' + Moeda.formatar(deste(p.nome)) : '')),
        botao('Recebi', () => { painel = { tipo: 'recebi', p }; desenhar(); }, 'mini ca-recebi'), botao('Assumi', () => { painel = { tipo: 'assumi', p }; desenhar(); }, 'mini'));
      sec.append(card);
      if (painel && painel.p && painel.p.conta === p.conta) sec.append(formPessoa(painel.tipo, p));
    });
    alvo.append(h('h3', 'ca-sub2', 'Quem usou a fatura'), sec);
    if (!dev.pessoas.length) alvo.append(h('p', 'ca-nada', 'Ninguém te deve nada agora.'));
  }
  function formPessoa(tipo, p) {
    const el = h('div', 'ca-painel'), dinheiro = m.contas.filter(k => k.tipo === 'Ativo' && k.grupo === 'Dinheiro' && k.ativa).map(k => k.nome);
    const valor = entrada('text', fNum.format(p.saldo)), data = entrada('date', Financeiro.hojeIso()), conta = escolha(dinheiro);
    el.append(h('p', 'ca-gp-tit', tipo === 'recebi' ? p.nome + ' me pagou' : 'Assumi a dívida de ' + p.nome + ' (vira despesa minha)'), campo('Valor', valor), campo('Data', data));
    if (tipo === 'recebi') el.append(campo('Entrou em', conta));
    el.append(botao('Salvar', () => {
      const v = Financeiro.paraNumero(valor.value); if (!(v > 0) || !data.value) { msg = 'Informe o valor e a data.'; return desenhar(); }
      gravar([{ de: p.conta, para: tipo === 'recebi' ? conta.value : 'Assumidos', valor: v, data: data.value, descricao: tipo === 'recebi' ? 'Pagamento de ' + p.nome : 'Assumi a dívida de ' + p.nome }]);
    }, 'ca-gp-ok mini'), botao('Cancelar', () => { painel = null; desenhar(); }));
    return el;
  }

  /* ---------- ler e gravar ---------- */
  async function carregar(forcar) {
    const r = await Financeiro.ler(!!forcar);
    if (r.ok) { m = { contas: r.contas, lanc: r.lanc }; msg = ''; } else if (!m) msg = 'Ainda não li as abas (' + r.erro + '). Abra Transações e toque em “Criar abas e contas iniciais”.'; else msg = 'Não consegui ler: ' + r.erro;
    desenhar();
  }
  // grava uma ou mais linhas no Diário; cria a conta "Reservado fatura" ou "Assumidos" se ainda não existir
  async function gravar(linhas) {
    if (ocupado) return; ocupado = true; msg = 'Gravando…'; desenhar();
    try {
      const faltam = [];
      linhas.forEach(l => [[l.para, l.para === 'Assumidos' ? C.conta('Assumidos', 'Despesa') : C.conta('Reservado fatura', 'Ativo', 'Reservado')]].forEach(([n, k]) => { if (!m.contas.some(x => x.nome === n) && ['Assumidos', 'Reservado fatura'].includes(n)) faltam.push(k); }));
      for (const k of faltam) await Fontes.gravar('pd-contas', k, COM);
      for (const l of linhas) await Fontes.gravar('pd-diario', Object.assign({ id: novoId() }, l), COM);
      msg = ''; painel = null;
    } catch (err) { msg = (err && err.message) || 'erro ao gravar'; }
    ocupado = false; await carregar(true);
  }

  engrenagem.onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Cartão e pessoas · as mudanças valem na hora', alvo: raiz, campos: [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' }], valores: c, aoMudar: (k, v) => { ctx.ajustar({ [k]: v }); desenhar(); Painel.titulo(c().titulo); } });
  ['moeda-mudou', 'valores-ocultos'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) desenhar(); }));
  Financeiro.criarFontes(); desenhar();
  return { raiz, iniciar() { if (ctx.visivel()) carregar(false); }, aparecer() { centrar = true; carregar(false); } };
});