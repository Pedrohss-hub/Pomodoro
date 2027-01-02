/* Contêiner "Cartão e pessoas": as FATURAS do cartão de crédito e o que as outras pessoas me devem. Tudo calculado das contas (js/core/financeiro.js e contabil.js).
   Tela: (1) faixa de meses (cada mês = uma fatura, com total e estado: Aberta, Fechada, Futura, Vencida ou Paga ✓; "Paga" é calculado: cada pagamento quita a fatura que indica;
   sobras e pagamentos sem indicação quitam as mais antigas); (2) a fatura escolhida (total, pago, em aberto, quando fecha e vence, minha parte × de outras pessoas) e os itens dela (Tudo / Minhas / De outras pessoas);
   (3) "Reservei" (separa dinheiro para a fatura, no todo ou em parte, sem sair da sua conta: vai para "Reservado fatura") e "Paguei" (quita no todo ou em parte, do reservado ou do banco);
   (4) "Quem usou": cada pessoa com o que deve agora, em DUAS dívidas separadas: Cartão (conta "A receber: Nome") e Empréstimo ("Empréstimo: Nome").
   "Recebi" (ela me pagou; já vem o cartão, que abate a fatura mais antiga, ou escolha o empréstimo; "Recebi tudo" quita as duas) e "Assumi" (eu cubro, no todo ou em parte:
   "Ajudei" vira despesa minha; "Vira empréstimo" passa do cartão para o empréstimo e ela continua devendo). Compra parcelada aparece uma parcela por fatura.
   "Você tem X de Y" (na fatura): o que está reservado frente ao que falta pagar das minhas compras (parcelas atuais e futuras); o reservado cobre as parcelas da mais antiga para a mais nova.
   Nos itens: etiqueta "coberta" / "em parte"; "Reservei" por compra (quantas parcelas, data) e "Desfazer". Tudo que se grava entra numa fila e aparece na hora (Financeiro.enviar).
   Card "Eu": categorias, parcelas (desta fatura e das que vêm, mês a mês) e os itens da fatura (com Reservei). Card da pessoa: cartão por fatura (paga, em parte, aberta), empréstimo, "Já pagou" e "Eu assumi";
   "Assumi" pode ser ligado a uma fatura ou compra (Referência fatura:AAAA-MM ou compra:ID); sem ligar, quita a parcela mais antiga.
   Configuração: { titulo }. Esta tela NÃO depende da barra de período: o mês é escolhido na faixa. Estilo: css/lancamentos.css (classes ca-*). Carregue depois de lancamentos.js. */
Containers.registrar('cartao', ctx => {
  const h = Util.h, C = Contabil;
  const c = () => Object.assign({ titulo: 'Cartão e pessoas' }, ctx.def());
  let m = null, mesSel = null, cartaoSel = '', vista = 'tudo', painel = null, msg = '', centrar = true, reservando = null, cob = null;
  const ESTADOS = { fechada: 'Fechada', aberta: 'Aberta', futura: 'Futura', vencida: 'Vencida', paga: 'Paga ✓' }, cap = s2 => s2.charAt(0).toUpperCase() + s2.slice(1);
  const p2 = n => String(n).padStart(2, '0'), norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const fMes = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }), fCurto = new Intl.DateTimeFormat(undefined, { month: 'short' }), fData = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit' });
  const dataDeIso = iso => { const [a, mes, d] = iso.split('-').map(Number); return new Date(a, mes - 1, d); };
  const rotLongo = ch => cap(fMes.format(dataDeIso(ch + '-01')));
  const fNum = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const noMes = (a, mes, d) => { const b = new Date(a, mes, 1); return new Date(b.getFullYear(), b.getMonth(), Math.min(d, new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate())); };
  const paraIso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());

  const mk = (tag, cls, ...filhos) => { const e = h(tag, cls); e.append(...filhos); return e; };
  const matiz = nome => { let x = 0; for (const ch of String(nome)) x = (x * 31 + ch.charCodeAt(0)) % 360; return x; };
  const addMes = (chave, n) => { const [a, mm] = chave.split('-').map(Number), d = new Date(a, mm - 1 + n, 1); return d.getFullYear() + '-' + p2(d.getMonth() + 1); };
  const rotCurto = (chave, anoAtual) => { const a = Number(chave.slice(0, 4)); return cap(fCurto.format(dataDeIso(chave + '-01')).replace('.', '')) + (a !== anoAtual ? ' ' + String(a).slice(2) : ''); };
  const soma = a => a.reduce((x, i) => x + i.valor, 0);
  let quemSel = null;

  const raiz = h('section', 'box ca-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="ca-titulo"></h2>
      <div class="acoes-topo"><button type="button" class="mini ca-engrenagem" title="Configurar o cartão" aria-label="Configurar o cartão">⚙</button></div>
    </div>
    <p class="ca-aviso" hidden></p>
    <div class="ca-faturas"></div>
    <p class="ca-msg" aria-live="polite"></p>`;
  const q = s2 => raiz.querySelector(s2), titulo = q('.ca-titulo'), engrenagem = q('.ca-engrenagem'), avisoEl = q('.ca-aviso'), corpo = q('.ca-faturas'), msgEl = q('.ca-msg');
  const botao = (txt, fn, cls) => { const b = h('button', cls || 'mini', txt); b.type = 'button'; b.onclick = fn; return b; };
  const entrada = (t, v) => { const e = h('input'); e.type = t; e.value = v == null ? '' : v; return e; };
  const campo = (rot, el) => { el.setAttribute('aria-label', rot); const l = h('label', 'ca-gp-campo'); l.append(h('span', 'ca-gp-rot', rot), el); return l; };
  const escolha = nomes => { const s2 = h('select'); nomes.forEach(n => s2.append(new Option(n, n))); return s2; };

  // dia que a fatura fecha e vence; estado pelo calendário (sem os dias: vale o mês)
  function ciclo(k, chave, hoje) {
    if (!k.vencimento || !k.fechamento) { const atual = hoje.slice(0, 7); return { estado: chave < atual ? 'vencida' : chave === atual ? 'aberta' : 'futura' }; }
    const [a, mes] = chave.split('-').map(Number), mf = k.vencimento > k.fechamento ? mes - 1 : mes - 2;
    const venc = noMes(a, mes - 1, k.vencimento), fecha = noMes(a, mf, k.fechamento), antes = noMes(a, mf - 1, k.fechamento);
    return { venc, fecha, estado: hoje > paraIso(venc) ? 'vencida' : hoje > paraIso(fecha) ? 'fechada' : hoje > paraIso(antes) ? 'aberta' : 'futura' };
  }
  const cartoes = () => m.contas.filter(k => k.tipo === 'Passivo' && k.ativa && (!cartaoSel || k.nome === cartaoSel));
  // faturas por mês de vencimento: totais, o que já foi pago e os itens (uma parcela de cada compra)
  function porMes() {
    const meses = new Map(), mapa = new Map(m.contas.map(k => [k.nome, k])), reg = ch => { if (!meses.has(ch)) meses.set(ch, { chave: ch, total: 0, pago: 0, minha: 0, outras: 0, itens: [] }); return meses.get(ch); };
    cartoes().forEach(k => {
      C.faturas(m.contas, m.lanc, k.nome).forEach(f => { const x = reg(f.vencimento.slice(0, 7)); x.total += f.total; x.pago += f.pago; });
      const fora = C.anulados(m.lanc, k.nome);
      m.lanc.filter(l => !l.previsto && l.de === k.nome && !fora.has(l.id)).forEach(l => {
        const dest = mapa.get(l.para) || {}, pessoa = dest.grupo === 'A receber' ? Financeiro.pessoaDe(dest.nome) || dest.nome : '', ps = C.parcelar(k, l);
        ps.forEach((p, i) => { const x = reg(p.vencimento.slice(0, 7)); if (pessoa) x.outras += p.valor; else x.minha += p.valor;
          x.itens.push({ l, k, pessoa, idx: i, categoria: pessoa ? '' : l.para, valor: p.valor, parcela: ps.length > 1 ? (i + 1) + '/' + ps.length : '', venc: p.vencimento, iso: p.vencimento }); });
      });
    });
    return meses;
  }
  const estadoDe = (f, hoje) => {
    const cs = cartoes().map(k => ciclo(k, f.chave, hoje)), ordem = ['fechada', 'aberta', 'futura', 'vencida'], e = ordem.find(x => cs.some(y => y.estado === x)) || 'aberta';
    return f.total > 0 && f.total - f.pago < 0.005 && (e === 'fechada' || e === 'vencida') ? 'paga' : e;
  };

  function desenhar() { guardandoRolagem(desenharInterno); }
  // redesenhar não pode mexer na rolagem: segura a altura e volta para onde você estava (o celular pulava para cima)
  function guardandoRolagem(fazer) {
    const y = window.scrollY, h0 = raiz.offsetHeight; raiz.style.minHeight = h0 + 'px';
    const dentro = ['.ca-lista', '.ca-painel-corpo'], topos = dentro.map(s2 => [...raiz.querySelectorAll(s2)].map(e => e.scrollTop));
    try { fazer(); } finally {
      dentro.forEach((s2, n) => raiz.querySelectorAll(s2).forEach((e, k) => { e.scrollTop = topos[n][k] || 0; }));
      const form = raiz.querySelector('.ca-lista .ca-guardar-painel, .ca-painel-corpo .ca-guardar-painel');
      if (form) {                                 // rola só a lista (não a página) até o formulário aparecer
        const caixa = form.closest('.ca-lista, .ca-painel-corpo'), a = form.getBoundingClientRect(), b = caixa.getBoundingClientRect();
        if (a.bottom > b.bottom) caixa.scrollTop += Math.min(a.bottom - b.bottom, a.top - b.top); else if (a.top < b.top) caixa.scrollTop += a.top - b.top;
      }
      const volta = () => { raiz.style.minHeight = ''; if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y); };
      volta(); requestAnimationFrame(volta); setTimeout(volta, 150);
    }
  }
  function desenharInterno() {
    titulo.textContent = c().titulo; msgEl.textContent = msg; corpo.replaceChildren(); avisoEl.hidden = true;
    if (!m) { avisoEl.hidden = false; avisoEl.textContent = msg ? '' : 'Carregando…'; return; }
    const hoje = Financeiro.hojeIso(), todos = m.contas.filter(k => k.tipo === 'Passivo' && k.ativa);
    if (!todos.length) { avisoEl.hidden = false; avisoEl.textContent = 'Nenhum cartão cadastrado. Em Transações → “Contas e cartões”, crie uma conta do tipo Passivo com os dias de fechamento e vencimento.'; return; }
    cob = Financeiro.cobertura(m, hoje);
    const mapaMes = porMes(), atual = hoje.slice(0, 7), anoAtual = Number(hoje.slice(0, 4)), chaves = [...mapaMes.keys()].sort();
    const ini = chaves.length && chaves[0] < addMes(atual, -2) ? chaves[0] : addMes(atual, -2), fim = chaves.length && chaves[chaves.length - 1] > addMes(atual, 3) ? chaves[chaves.length - 1] : addMes(atual, 3);
    const lista = []; for (let k = ini; k <= fim && lista.length < 120; k = addMes(k, 1)) lista.push(k);
    const meses = lista.slice(-36), vazio = ch => ({ chave: ch, total: 0, pago: 0, minha: 0, outras: 0, itens: [] }), dados = ch => mapaMes.get(ch) || vazio(ch);
    if (!mesSel || !meses.includes(mesSel)) { mesSel = meses.find(k => estadoDe(dados(k), hoje) === 'fechada') || meses.find(k => estadoDe(dados(k), hoje) === 'aberta') || (meses.includes(atual) ? atual : meses[0]); centrar = true; }

    const cab = mk('div', 'ca-cab', mk('h3', 'ca-sub', 'Faturas'));
    if (todos.length > 1) { const s2 = escolha(['Todos os cartões'].concat(todos.map(k => k.nome))); s2.value = cartaoSel || 'Todos os cartões'; s2.setAttribute('aria-label', 'Cartão'); s2.onchange = () => { cartaoSel = s2.value === 'Todos os cartões' ? '' : s2.value; mesSel = null; quemSel = null; desenhar(); }; cab.append(s2); }
    corpo.append(cab);
    const tira = mk('div', 'ca-tira'); tira.setAttribute('role', 'group'); tira.setAttribute('aria-label', 'Fatura do mês');
    meses.forEach(k => {
      const f = dados(k), ev = estadoDe(f, hoje), b = mk('button', 'ca-chip-mes ' + ev); b.type = 'button'; b.setAttribute('aria-pressed', String(k === mesSel));
      b.append(mk('span', 'm', rotCurto(k, anoAtual)), mk('span', 't', f.total ? Moeda.valor(f.total) : '—'), mk('span', 'e', ESTADOS[ev]));
      b.onclick = () => { mesSel = k; centrar = false; painel = null; desenhar(); }; tira.append(b);
    });
    corpo.append(tira);

    const f = dados(mesSel), ev = estadoDe(f, hoje), aberto = Math.max(0, f.total - f.pago), tot = f.minha + f.outras, cs = cartoes().map(k => ciclo(k, mesSel, hoje)).filter(x => x.fecha);
    const hero = mk('div', 'ca-hero ' + ev);
    hero.append(mk('div', 'ca-hero-topo', mk('h3', 'ca-hero-mes', rotLongo(mesSel)), mk('span', 'ca-pill', ESTADOS[ev])), mk('p', 'ca-hero-total', Moeda.valor(f.total)));
    const datas = [];
    if (cs.length) { const x = cs[0]; datas.push((paraIso(x.fecha) < hoje ? 'Fechou ' : 'Fecha ') + fData.format(x.fecha));
      const dias = Math.round((x.venc - dataDeIso(hoje)) / 86400000); datas.push((dias < 0 ? 'venceu ' : 'vence ') + fData.format(x.venc) + (dias >= 0 && dias <= 31 ? (dias === 0 ? ' (hoje)' : ' (em ' + dias + (dias === 1 ? ' dia)' : ' dias)')) : '')); }
    hero.append(mk('p', 'ca-hero-datas', datas.join(' · ')));
    const acao = mk('div', 'ca-hero-acao');
    if (f.total) { acao.append(mk('p', 'ca-hero-alerta', f.pago ? 'Pago ' + Moeda.formatar(f.pago) + ' · em aberto ' + Moeda.formatar(aberto) : 'Em aberto ' + Moeda.formatar(aberto)));
      if (aberto > 0.005) acao.append(botao('Paguei', () => { painel = { tipo: 'paguei' }; reservando = null; desenhar(); })); }
    acao.append(botao('Reservar dinheiro', () => { painel = { tipo: 'reservei' }; reservando = null; desenhar(); }));
    hero.append(acao);
    const cobre = blocoCobre(f); if (cobre) hero.append(cobre);
    const barra = mk('div', 'ca-barra'), b1 = h('i', 'minha'), b2 = h('i', 'outras'); b1.style.width = (tot ? f.minha / tot * 100 : 0) + '%'; b2.style.width = (tot ? f.outras / tot * 100 : 0) + '%'; barra.append(b1, b2);
    hero.append(barra, mk('div', 'ca-leg', mk('span', 'minha', 'Eu ', Moeda.valor(f.minha)), mk('span', 'outras', 'De outras pessoas ', Moeda.valor(f.outras))));
    corpo.append(hero);
    if (painel && (painel.tipo === 'reservei' || painel.tipo === 'paguei')) corpo.append(formFatura(painel.tipo, f, aberto, hoje, cartoes()));
    quemUsou(f);

    const seg = mk('div', 'ca-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Mostrar');
    [['tudo', 'Tudo'], ['minhas', 'Minhas'], ['outras', 'De outras pessoas']].forEach(([k, r]) => { const b = h('button', null, r); b.type = 'button'; b.setAttribute('aria-pressed', String(vista === k)); b.onclick = () => { vista = k; desenhar(); }; seg.append(b); });
    corpo.append(seg);
    const ul = mk('div', 'ca-lista');
    f.itens.filter(i => vista === 'tudo' || (vista === 'minhas') === !i.pessoa).sort((a, b) => a.l.data < b.l.data ? -1 : 1).forEach(i => itemEl(i, ul, hoje));
    if (!ul.firstChild) ul.append(h('p', 'ca-nada', f.itens.length ? 'Nada neste filtro.' : 'Nenhum lançamento nesta fatura.'));
    corpo.append(ul);
    if (centrar) { const ch = tira.querySelector('[aria-pressed="true"]'); if (ch && tira.clientWidth) { tira.scrollLeft = ch.offsetLeft - (tira.clientWidth - ch.offsetWidth) / 2; centrar = false; } }
  }

  /* o que cada parcela de uma pessoa já pagou. Ela (ou eu, ao assumir) pode ligar o valor a uma fatura ("fatura:AAAA-MM") ou a uma compra ("compra:ID") pela
     Referência: isso quita primeiro essas parcelas. O resto quita da parcela mais antiga para a mais nova. É só como aparece: o "deve" total sai de Financeiro.devidos. */
  function situacao(chave) {
    const PE = Financeiro.PREF_EMP, nomeDe = c => norm(Financeiro.pessoaDe(c.nome) || c.nome);
    const cartao = m.contas.find(c => c.grupo === 'A receber' && !c.nome.startsWith(PE) && nomeDe(c) === chave), emp = m.contas.find(c => c.nome.startsWith(PE) && nomeDe(c) === chave);
    const itens = [...porMes().values()].flatMap(g => g.itens).filter(i => i.pessoa && norm(i.pessoa) === chave)
      .sort((a, b) => a.venc < b.venc ? -1 : a.venc > b.venc ? 1 : a.l.data < b.l.data ? -1 : 1).map(i => ({ i, total: Math.round(i.valor * 100), pago: 0 }));
    const desfeitas = new Set(m.lanc.filter(l => l.estorna).map(l => l.estorna));
    const saidas = m.lanc.filter(l => !l.previsto && !l.estorna && !desfeitas.has(l.id) && ((cartao && l.de === cartao.nome) || (emp && l.de === emp.nome))).sort((a, b) => a.data < b.data ? -1 : a.data > b.data ? 1 : 0);
    const dar = (lista, v) => lista.reduce((resto, y) => { const a = Math.min(resto, y.total - y.pago); y.pago += a; return resto - a; }, v);
    let solto = 0;
    saidas.filter(l => cartao && l.de === cartao.nome).forEach(l => {
      const v = Math.round(l.valor * 100), r = l.referencia || '';
      if (r.startsWith('fatura:')) solto += dar(itens.filter(y => y.i.venc.slice(0, 7) === r.slice(7)), v);
      else if (r.startsWith('compra:')) solto += dar(itens.filter(y => y.i.l.id === r.slice(7)), v);
      else solto += v;
    });
    dar(itens, solto);
    const assumiu = l => l.para === 'Assumidos' || (!!cartao && l.de === cartao.nome && l.para.startsWith(PE));
    return { cartao, emp, itens, pagou: saidas.filter(l => !assumiu(l)), assumiu: saidas.filter(assumiu) };
  }
  // folha só com os dados da pessoa, impressa pelo próprio navegador ("Salvar como PDF"): fatura escolhida + atrasados
  function gerarFatura(nome, sit, p) {
    const mes = mesSel, din = c => Moeda.formatar(c / 100), falta = g => g.reduce((t, y) => t + y.total - y.pago, 0), total = g => g.reduce((t, y) => t + y.total, 0);
    const doMes = sit.itens.filter(y => y.i.venc.slice(0, 7) === mes), atras = sit.itens.filter(y => y.i.venc.slice(0, 7) < mes && y.pago < y.total), depois = sit.itens.filter(y => y.i.venc.slice(0, 7) > mes && y.pago < y.total);
    const tabela = (lista, col, valor) => { const tb = h('tbody'); lista.slice().sort((a, b) => a.i.l.data < b.i.l.data ? -1 : 1).forEach(y => tb.append(mk('tr', null, mk('td', null, fData.format(dataDeIso(y.i.l.data))), mk('td', null, (y.i.parcela ? (y.i.l.descricao || '').replace(/\s+\d+\/\d+$/, '') || '(sem descrição)' : y.i.l.descricao || '(sem descrição)') + (y.i.parcela ? ' · parcela ' + y.i.parcela : '')), mk('td', 'v', din(valor(y))))));
      return mk('table', null, mk('thead', null, mk('tr', null, mk('th', null, 'Data'), mk('th', null, 'Compra'), mk('th', 'v', col))), tb); };
    const linha = (rot, c, cls) => mk('div', 'ff-linha' + (cls ? ' ' + cls : ''), mk('span', null, rot), mk('span', null, din(c)));
    const folha = mk('div', 'folha-fatura', mk('h1', null, 'Fatura de ' + nome), mk('p', 'ff-sub', rotLongo(mes) + (doMes.length ? ' · vence em ' + fData.format(dataDeIso(doMes[0].i.venc)) : '') + ' · gerada em ' + fData.format(dataDeIso(Financeiro.hojeIso()))));
    if (doMes.length) folha.append(tabela(doMes, 'Valor', y => y.total), linha('Compras do mês', total(doMes)));
    else folha.append(mk('p', null, 'Sem compras nesta fatura.'));
    if (total(doMes) > falta(doMes)) folha.append(linha('Já abatido', falta(doMes) - total(doMes)));
    if (atras.length) folha.append(mk('h2', null, 'Atrasado de meses anteriores'), tabela(atras, 'Falta', y => y.total - y.pago), linha('Atrasado', falta(atras)));
    folha.append(linha('Total a pagar (R$)', falta(doMes) + falta(atras), 'ff-total'));
    if (depois.length) folha.append(linha('Próximas parcelas (meses seguintes)', falta(depois)));
    if (p && p.emprestimo.saldo > 0) folha.append(linha('Empréstimo em aberto (à parte)', Math.round(p.emprestimo.saldo * 100)));
    // a folha só sai no próximo toque: no celular a impressão lê a página depois que print() volta
    const titulo = document.title, limpar = () => { folha.remove(); document.body.classList.remove('imprimindo-fatura'); document.title = titulo; };
    document.querySelectorAll('.folha-fatura').forEach(e => e.remove());
    document.body.append(folha); document.body.classList.add('imprimindo-fatura'); document.title = 'Fatura ' + nome + ' ' + mes;
    setTimeout(() => document.addEventListener('pointerdown', limpar, { once: true }), 500);
    window.print();
  }
  // o que ainda dá para ligar o "Assumi": faturas e compras com parcela em aberto: [{ valor: 'fatura:AAAA-MM' | 'compra:ID', rot, rest }]
  function alvosDe(sit) {
    const fat = new Map(), comp = new Map();
    sit.itens.filter(y => y.pago < y.total).forEach(y => {
      const k = y.i.venc.slice(0, 7), r = y.total - y.pago;
      fat.set(k, (fat.get(k) || 0) + r); comp.set(y.i.l.id, { rot: y.i.l.descricao || '(sem descrição)', rest: ((comp.get(y.i.l.id) || {}).rest || 0) + r });
    });
    return [...fat].sort().map(([k, r]) => ({ valor: 'fatura:' + k, rot: 'Fatura de ' + rotLongo(k) + ' · falta ' + Moeda.formatar(r / 100), rest: r / 100 }))
      .concat([...comp].map(([id, c]) => ({ valor: 'compra:' + id, rot: 'Compra: ' + c.rot + ' · falta ' + Moeda.formatar(c.rest / 100), rest: c.rest / 100, compra: true })));
  }
  // uma linha de item da fatura (lista geral e card "Eu"): etiquetas de cobertura, Reservei e o painel de reserva logo abaixo
  function itemEl(i, ul, hoje) {
    const sub = mk('span', 'ca-sub2'); if (i.pessoa) sub.append(mk('span', 'ca-chip', i.pessoa)); if (i.parcela) sub.append('parcela ' + i.parcela);
    if (cartoes().length > 1) sub.append(mk('span', 'ca-tag', i.k.nome));
    etiquetas(i, sub);
    ul.append(mk('div', 'ca-item' + (i.pessoa ? ' outra' : ''), mk('span', 'ca-data', fData.format(dataDeIso(i.l.data))), mk('span', 'ca-desc', mk('span', 'ca-d', i.l.descricao || '(sem descrição)'), sub), Moeda.valor(i.valor)));
    if (reservando && reservando.id === i.l.id && reservando.idx === i.idx) ul.append(formReservei(i, hoje));
  }
  // um card para mim ("Eu") e um para cada pessoa: o valor dela NESTA fatura e, nas pessoas, quanto ainda devem no total. Tocar abre o detalhe.
  function quemUsou(f) {
    const dev = Financeiro.devidos(m), devPor = new Map(dev.pessoas.map(p => [norm(p.nome), p])), total = f.minha + f.outras, outras = new Map();
    if (!f.itens.length && !dev.pessoas.length) return;
    f.itens.filter(i => i.pessoa).forEach(i => { const k = norm(i.pessoa); if (!outras.has(k)) outras.set(k, { chave: k, nome: i.pessoa, itens: [] }); outras.get(k).itens.push(i); });
    dev.pessoas.forEach(p => { const k = norm(p.nome); if (!outras.has(k)) outras.set(k, { chave: k, nome: p.nome, itens: [] }); });
    const quem = [{ chave: 'eu', nome: 'Eu', itens: f.itens.filter(i => !i.pessoa) }].concat([...outras.values()].sort((a, b) => (devPor.has(a.chave) ? 0 : 1) - (devPor.has(b.chave) ? 0 : 1) || a.nome.localeCompare(b.nome)));
    if (!quem.some(x => x.chave === quemSel)) quemSel = null;
    corpo.append(mk('div', 'ca-cab', mk('h3', 'ca-sub', 'Quem usou a fatura'), dev.total > 0 ? mk('span', 'ca-sub-tot', 'A receber ', Moeda.valor(dev.total)) : ''));
    const grade = mk('div', 'ca-pgrid');
    quem.forEach(x => {
      const eu = x.chave === 'eu', p = devPor.get(x.chave), t = soma(x.itens), av = mk('span', 'ca-av', eu ? 'Eu' : x.nome.trim().charAt(0).toUpperCase()); av.style.setProperty('--hue', matiz(x.nome));
      const sub = eu ? mk('span', 'ca-ps', (total ? Math.round(t / total * 100) : 0) + '% da fatura · ' + x.itens.length + (x.itens.length === 1 ? ' item' : ' itens')) : mk('span', 'ca-ps', ...(p ? ['deve ', Moeda.valor(p.saldo)] : ['Quitado']));
      const b = mk('button', 'ca-pcard' + (!eu && !p ? ' quitada' : ''), av, mk('span', 'ca-pn', eu ? 'Eu' : x.nome), mk('span', 'ca-pt', t ? Moeda.valor(t) : mk('span', null, '—')), sub);
      b.type = 'button'; b.setAttribute('aria-pressed', String(quemSel === x.chave)); b.onclick = () => { quemSel = quemSel === x.chave ? null : x.chave; painel = null; desenhar(); }; grade.append(b);
    });
    corpo.append(grade);
    const x = quem.find(y => y.chave === quemSel); if (!x) return;
    const pn = mk('div', 'ca-painel'), pc = mk('div', 'ca-painel-corpo');
    if (x.chave === 'eu') {                                         // eu: por categoria, parcelas (desta fatura e das que vêm) e os meus itens
      const t = soma(x.itens), hoje = Financeiro.hojeIso(); pn.append(mk('div', 'ca-painel-topo', mk('strong', 'ca-painel-nome', 'Eu'), mk('span', 'ca-painel-tot', rotLongo(mesSel) + ' · ', Moeda.valor(t))), pc);
      if (x.itens.length) {
        const cats = new Map(); x.itens.forEach(i => cats.set(i.categoria || 'Sem categoria', (cats.get(i.categoria || 'Sem categoria') || 0) + i.valor));
        pc.append(mk('div', 'ca-grupo-cab', mk('span', null, 'Por categoria')));
        [...cats].sort((a, b) => b[1] - a[1]).forEach(([nome, v]) => { const i = h('i'); i.style.width = (t ? v / t * 100 : 0) + '%'; pc.append(mk('div', 'ca-cat', mk('span', 'ca-cat-n', nome), mk('span', 'ca-cat-b', i), Moeda.valor(v))); });
        const nestas = x.itens.filter(i => i.parcela);
        const futuras = [...porMes().values()].filter(g => g.chave > mesSel).map(g => ({ chave: g.chave, itens: g.itens.filter(i => !i.pessoa && i.parcela) })).filter(g => g.itens.length).sort((a, b) => a.chave < b.chave ? -1 : 1);
        if (nestas.length || futuras.length) {
          pc.append(mk('div', 'ca-grupo-cab', mk('span', null, 'Parcelas')));
          if (nestas.length) pc.append(mk('p', 'ca-dica', 'Nesta fatura: ' + nestas.length + (nestas.length === 1 ? ' parcela, ' : ' parcelas, '), Moeda.valor(soma(nestas)), '.'));
          if (futuras.length) {
            const tab = h('table', 'ca-tab'), tb = h('tbody');
            futuras.forEach(g => tb.append(mk('tr', null, mk('td', 'd', rotLongo(g.chave)), mk('td', 'dt', g.itens.length + (g.itens.length === 1 ? ' parcela' : ' parcelas')), mk('td', 'v', Moeda.valor(soma(g.itens))))));
            tab.append(tb); pc.append(tab);
          }
        }
      }
      pc.append(mk('div', 'ca-grupo-cab', mk('span', null, 'Itens')));
      const ul = mk('div'); pc.append(ul);
      x.itens.slice().sort((a, b) => a.l.data < b.l.data ? -1 : 1).forEach(i => itemEl(i, ul, hoje));
      if (!x.itens.length) ul.append(h('p', 'ca-nada', 'Nada meu nesta fatura.'));
      return corpo.append(pn);
    }
    const p = devPor.get(x.chave), topo = mk('div', 'ca-painel-topo', mk('strong', 'ca-painel-nome', x.nome), p ? mk('span', 'ca-painel-tot', 'deve ', Moeda.valor(p.saldo)) : mk('span', 'ca-painel-tot', 'quitado ✓'));
    if (p) { topo.append(botao('Recebi', () => { painel = { tipo: 'recebi', p }; desenhar(); }), botao('Recebi tudo', () => { painel = { tipo: 'recebi', p, tudo: true }; desenhar(); }), botao('Assumi', () => { painel = { tipo: 'assumi', p }; desenhar(); })); }
    topo.append(botao('Gerar fatura', () => gerarFatura(x.nome, situacao(x.chave), p)));
    pn.append(topo); if (p && painel && painel.p && painel.p.conta === p.conta) pn.append(formPessoa(painel.tipo, p, painel.tudo)); pn.append(pc);
    const hoje = Financeiro.hojeIso(), sit = situacao(x.chave);
    const tabela = lista => { const tab = h('table', 'ca-tab'), tb = h('tbody');           // dívida em aberto (empréstimo)
      lista.forEach(({ l, restante, parcial }) => tb.append(mk('tr', null, mk('td', 'dt', fData.format(dataDeIso(l.data))), mk('td', 'd', (l.descricao || '(sem descrição)') + (l.parcelas > 1 ? ' · ' + l.parcelas + 'x' : '') + (parcial ? ' · pago em parte' : '')), mk('td', 'v', Moeda.valor(restante)))));
      tab.append(tb); return tab; };
    const tabelaFat = lista => { const tab = h('table', 'ca-tab'), tb = h('tbody');        // parcelas de uma fatura, pagas ou não (valores em centavos)
      lista.forEach(y => { const paga = y.pago >= y.total, parte = y.pago > 0 && !paga;
        tb.append(mk('tr', paga ? 'paga' : null, mk('td', 'dt', fData.format(dataDeIso(y.i.l.data))), mk('td', 'd', (y.i.l.descricao || '(sem descrição)') + (y.i.parcela ? ' · ' + y.i.parcela : '') + (paga ? ' · pago ✓' : parte ? ' · pago em parte' : '')), mk('td', 'v', Moeda.valor((paga ? y.total : y.total - y.pago) / 100)))); });
      tab.append(tb); return tab; };
    const porFat = new Map(); sit.itens.forEach(y => { const k = y.i.venc.slice(0, 7); if (!porFat.has(k)) porFat.set(k, []); porFat.get(k).push(y); });
    const resto = g => g.reduce((t, y) => t + y.total - y.pago, 0), totalDe = g => g.reduce((t, y) => t + y.total, 0), quitadas = [];
    [...porFat.keys()].sort().forEach(k => {                      // uma fatura por grupo: só as que ainda têm algo a pagar e a fatura escolhida; o resto fica recolhido
      const g = porFat.get(k), r = resto(g);
      if (r <= 0 && k !== mesSel) return quitadas.push(k);
      const cab = mk('div', 'ca-grupo-cab', mk('span', null, 'Cartão · ' + rotLongo(k)));
      if (k === mesSel) cab.append(mk('span', 'ca-tag esta', 'fatura escolhida'));
      if (r > 0 && g[g.length - 1].i.venc < hoje) cab.append(mk('span', 'ca-tag venceu', 'já venceu'));
      if (r <= 0) cab.append(mk('span', 'ca-tag cob', 'Paga ✓')); else if (r < totalDe(g)) cab.append(mk('span', 'ca-tag parte', 'em parte'));
      cab.append(mk('span', 'ca-grupo-tot', Moeda.valor(r / 100)));
      pc.append(cab, tabelaFat(g));
    });
    if (quitadas.length) {
      const tab = h('table', 'ca-tab'), tb = h('tbody'); quitadas.forEach(k => tb.append(mk('tr', null, mk('td', 'd', rotLongo(k)), mk('td', 'v', Moeda.valor(totalDe(porFat.get(k)) / 100))))); tab.append(tb);
      pc.append(mk('details', 'ca-quit', mk('summary', null, 'Faturas já quitadas (' + quitadas.length + ') · ', Moeda.valor(quitadas.reduce((t, k) => t + totalDe(porFat.get(k)), 0) / 100)), tab));
    }
    if (!p && !porFat.size) pc.append(h('p', 'ca-nada', 'Nada dela no cartão.'));
    if (p && p.emprestimo.saldo > 0) pc.append(mk('div', 'ca-grupo-cab', mk('span', null, 'Empréstimo'), mk('span', 'ca-tag emp', 'dinheiro que dei'), mk('span', 'ca-grupo-tot', Moeda.valor(p.emprestimo.saldo))), tabela(p.emprestimo.itens));
    // o que já entrou ou eu assumi: as 6 últimas de cada; a lista completa está em Transações
    const refTxt = l => { const r = l.referencia || ''; if (r.startsWith('fatura:')) return ' · fatura ' + rotCurto(r.slice(7), Number(hoje.slice(0, 4))); if (r.startsWith('compra:')) { const c = m.lanc.find(z => z.id === r.slice(7)); return c ? ' · ' + (c.descricao || 'compra') : ''; } return ''; };
    const secao = (titulo, lista) => {
      if (!lista.length) return;
      const ord = lista.slice().sort((a, b) => a.data < b.data ? 1 : a.data > b.data ? -1 : 0), tab = h('table', 'ca-tab'), tb = h('tbody');
      ord.slice(0, 6).forEach(l => tb.append(mk('tr', null, mk('td', 'dt', fData.format(dataDeIso(l.data))), mk('td', 'd', (l.descricao || 'Recebimento') + refTxt(l)), mk('td', 'v', Moeda.valor(l.valor)))));
      tab.append(tb); pc.append(mk('div', 'ca-grupo-cab', mk('span', null, titulo), mk('span', 'ca-grupo-tot', Moeda.valor(lista.reduce((t, l) => t + l.valor, 0)))), tab);
      if (lista.length > 6) pc.append(h('p', 'ca-dica', 'Mostrando as 6 últimas de ' + lista.length + ' (a lista completa está em Transações).'));
    };
    secao('Já pagou', sit.pagou); secao('Eu assumi', sit.assumiu);
    corpo.append(pn);
  }
  // "Você tem X de Y": o reservado frente ao que falta pagar (parcelas atuais e futuras); mais antiga primeiro
  function blocoCobre(f) {
    if (!(cob.aberto > 0.004 || cob.reservado > 0.004)) return null;
    const pct = cob.aberto > 0 ? Math.min(100, cob.coberto / cob.aberto * 100) : 100, i = h('i'); i.style.width = pct + '%';
    const barra = mk('div', 'ca-cobre-barra'); barra.setAttribute('role', 'img'); barra.setAttribute('aria-label', Math.round(pct) + '% do que falta pagar está coberto'); barra.append(i);
    const dicas = [];
    if (!cob.aberto) dicas.push('Nada em aberto.');
    else if (cob.cobreTudo) dicas.push('Cobre todas as faturas em aberto.');
    else if (cob.cobreAte) dicas.push('Cobre até a fatura de ' + rotLongo(cob.cobreAte.slice(0, 7)) + '.');
    else dicas.push('Ainda não cobre uma fatura inteira.');
    const dela = [...cob.faturas].filter(([v]) => v.slice(0, 7) === f.chave).reduce((t, [, x]) => ({ aberto: t.aberto + x.aberto, coberto: t.coberto + x.coberto }), { aberto: 0, coberto: 0 });
    if (dela.aberto > 0.004) dicas.push(dela.coberto >= dela.aberto - 0.004 ? 'Esta fatura está coberta ✓' : dela.coberto > 0.004 ? 'Esta fatura: coberto ' + Moeda.formatar(dela.coberto) + ' de ' + Moeda.formatar(dela.aberto) : 'Esta fatura: nada coberto ainda');
    return mk('div', 'ca-cobre', mk('p', 'ca-cobre-tit', 'Você tem ', mk('strong', null, Moeda.valor(cob.reservado)), ' de ', Moeda.valor(cob.aberto), mk('span', 'ca-cobre-sub', ' em aberto nas minhas compras')), barra, mk('p', 'ca-cobre-dica', dicas.join(' · ')));
  }
  // etiquetas de um item: coberta / em parte, parcelas cobertas da compra, reservado para a compra, Reservei e Desfazer (só nos meus itens)
  function etiquetas(i, sub) {
    const ci = cob.itens.get(i.l.id + '#' + i.idx), cc = cob.compras.get(i.l.id);
    if (!ci) return;
    if (ci.coberto >= ci.aberto - 0.004) sub.append(mk('span', 'ca-tag cob', 'coberta'));
    else if (ci.coberto > 0.004) sub.append(mk('span', 'ca-tag parte', 'em parte · ' + Moeda.formatar(ci.coberto)));
    if (cc && cc.abertas > 1 && cc.cobertas > 0) sub.append(mk('span', 'ca-dica-i', cc.cobertas + ' de ' + cc.abertas + ' parcelas em aberto cobertas'));
    if (i.pessoa) return;                                           // o que é de outra pessoa ela me paga: reservo só o que é meu
    const rs = Financeiro.reservasDaCompra(m, i.l.id);
    if (rs.length) sub.append(mk('span', 'ca-tag res', 'reservado ' + Moeda.formatar(rs.reduce((t, l) => t + l.valor, 0))), botao('Desfazer', () => desfazerReserva(rs[rs.length - 1]), 'mini ca-guardar'));
    if (cc && cc.aberto - cc.coberto > 0.004) sub.append(botao('Reservei', () => { reservando = reservando && reservando.id === i.l.id && reservando.idx === i.idx ? null : { id: i.l.id, idx: i.idx }; painel = null; desenhar(); }, 'mini ca-guardar'));
  }
  // desfaz a última reserva da compra: lançamento contrário (nada é apagado)
  function desfazerReserva(l) {
    const e = C.estorno(l, Financeiro.novoId(), Financeiro.hojeIso()); e.referencia = l.referencia;
    gravar([e]);
  }
  // "Reservei" de uma compra: quantas parcelas (das que ainda não estão cobertas, da mais antiga), de onde saiu o dinheiro e quando
  function formReservei(i, hoje) {
    const dinheiro = m.contas.filter(k => k.tipo === 'Ativo' && k.grupo === 'Dinheiro' && k.ativa).map(k => k.nome), id = i.l.id;
    const fila = C.parcelar(i.k, i.l).map((p, ix) => { const ci = cob.itens.get(id + '#' + ix); return { ix, falta: ci ? Math.round((ci.aberto - ci.coberto) * 100) / 100 : 0 }; }).filter(x => x.falta > 0.004);
    const el = mk('div', 'ca-guardar-painel'), n = entrada('number', fila.length), d = entrada('date', hoje), resumo = h('small', 'ca-dica'), de = escolha(dinheiro);
    n.min = 1; n.max = fila.length; n.inputMode = 'numeric'; n.setAttribute('aria-label', 'Quantas parcelas'); d.max = hoje; d.setAttribute('aria-label', 'Data em que reservei');
    const temCompra = !!i.l.data && i.l.data <= hoje;                 // a data da compra é a escolha mais comum, então já vem marcada
    let opcao = temCompra ? 'compra' : 'hoje';
    const campoData = mk('label', 'ca-gp-campo', mk('span', 'ca-gp-rot', 'Data em que reservei'), d); campoData.hidden = true;
    const opcoes = mk('div', 'ca-gp-opcoes'); opcoes.setAttribute('role', 'group'); opcoes.setAttribute('aria-label', 'Quando reservei');
    [...(temCompra ? [['compra', 'Data da compra · ' + fData.format(dataDeIso(i.l.data))]] : []), ['hoje', 'Hoje'], ['outra', 'Outra data']].forEach(([k, txt]) => {
      const b = h('button', null, txt); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-pressed', String(k === opcao));
      b.onclick = () => { opcao = k; opcoes.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.k === k))); campoData.hidden = k !== 'outra'; if (k === 'outra') d.focus(); };
      opcoes.append(b);
    });
    const qtd = () => Math.max(1, Math.min(fila.length, Math.floor(Number(n.value)) || 1));
    const valor = () => Math.round(fila.slice(0, qtd()).reduce((t, x) => t + x.falta, 0) * 100) / 100;
    const quanto = entrada('text', ''), maximo = Math.round(fila.reduce((t, x) => t + x.falta, 0) * 100) / 100; quanto.inputMode = 'decimal';
    const atualizar = () => { const k = qtd(); quanto.value = fNum.format(valor()); resumo.textContent = (fila.length > 1 ? k + ' de ' + fila.length + ' parcelas (da ' + (fila[0].ix + 1) + '/' + i.l.parcelas + ' em diante) · ' : '') + 'pode trocar o valor para reservar só uma parte'; };
    const passo = (txt, delta, rot) => { const b = h('button', 'ca-passo-b', txt); b.type = 'button'; b.setAttribute('aria-label', rot); b.onclick = () => { n.value = Math.max(1, Math.min(fila.length, qtd() + delta)); atualizar(); }; return b; };
    n.oninput = atualizar; atualizar();
    el.append(h('strong', 'ca-gp-tit', 'Reservei o dinheiro desta compra'));
    if (fila.length > 1) el.append(mk('div', 'ca-gp-campo', mk('span', 'ca-gp-rot', 'Quantas parcelas'), mk('div', 'ca-passo', passo('−', -1, 'Uma parcela a menos'), n, passo('+', 1, 'Uma parcela a mais'))));
    el.append(campo('Valor reservado', quanto));
    el.append(mk('div', 'ca-gp-campo', mk('span', 'ca-gp-rot', 'Quando reservei'), opcoes), campoData);
    if (dinheiro.length > 1) el.append(campo('Separei de', de));
    el.append(resumo, mk('div', 'ca-gp-acoes', botao('Confirmar', () => {
      const dt = opcao === 'compra' ? i.l.data : opcao === 'hoje' ? hoje : d.value;
      const v = Financeiro.paraNumero(quanto.value), aviso = t => { msg = t; msgEl.textContent = t; };
      if (!dt || !(v > 0)) return aviso('Informe o valor e a data.');
      if (v > maximo + 0.004) return aviso('Passa do que falta nesta compra (' + Moeda.formatar(maximo) + ').');
      const parte = Math.abs(v - valor()) > 0.004;
      gravar([{ de: de.value, para: 'Reservado fatura', valor: v, data: dt, descricao: 'Reservei: ' + (i.l.descricao || 'compra') + (parte ? ' (parte)' : fila.length > 1 ? ' (' + qtd() + ' de ' + fila.length + ' parcelas)' : ''), referencia: Financeiro.REF_RESERVA + id }]);
    }, 'ca-gp-ok mini'), botao('Cancelar', () => { reservando = null; desenhar(); })));
    return el;
  }
  function formFatura(tipo, f, aberto, hoje, ks) {
    const el = h('div', 'ca-painel ca-guardar-painel'), guardados = Financeiro.carteira(m), reservado = guardados.reservado + guardados.adiantado, dinheiro = m.contas.filter(k => k.tipo === 'Ativo' && k.grupo === 'Dinheiro' && k.ativa).map(k => k.nome);
    const valor = entrada('text', fNum.format(tipo === 'paguei' ? aberto : Math.max(0, aberto - reservado))), data = entrada('date', hoje), cartao = escolha(ks.map(k => k.nome));
    const saldos = C.saldos(m.contas, m.lanc, { ate: hoje }), guardado = m.contas.filter(k => k.grupo === 'Reservado' && saldos[k.nome] > 0.004).map(k => k.nome);
    const de = escolha(tipo === 'paguei' && reservado > 0 ? guardado.concat(dinheiro) : dinheiro);
    el.append(h('p', 'ca-gp-tit', tipo === 'reservei' ? 'Reservei dinheiro para esta fatura' : 'Paguei esta fatura'), campo('Valor', valor), campo('Data', data), campo(tipo === 'reservei' ? 'Separei de' : 'Saiu de', de));
    if (ks.length > 1) el.append(campo('Cartão', cartao));
    el.append(botao('Salvar', () => {
      const v = Financeiro.paraNumero(valor.value); if (!(v > 0) || !data.value) { msg = 'Informe o valor e a data.'; return desenhar(); }
      gravar([{ de: de.value, para: tipo === 'reservei' ? 'Reservado fatura' : cartao.value, valor: v, data: data.value, descricao: (tipo === 'reservei' ? 'Reservei para a fatura de ' : 'Fatura de ') + rotLongo(f.chave), referencia: tipo === 'paguei' ? C.REF_FATURA + f.chave : '' }]);
    }, 'ca-gp-ok mini'), botao('Cancelar', () => { painel = null; desenhar(); }));
    return el;
  }
  // Recebi / Assumi de uma pessoa. Duas dívidas (cartão e empréstimo): escolhe qual; o valor pode ser só uma parte. "tudo" = Recebi tudo (uma linha por dívida)
  function formPessoa(tipo, p, tudo) {
    const el = h('div', 'ca-painel'), dinheiro = m.contas.filter(k => k.tipo === 'Ativo' && k.grupo === 'Dinheiro' && k.ativa).map(k => k.nome);
    const devs = [['cartao', 'Cartão'], ['emprestimo', 'Empréstimo']].filter(([k]) => p[k].saldo > 0), rot = Object.fromEntries(devs);
    const origem = h('select'), modo = h('select'), valor = entrada('text', ''), data = entrada('date', Financeiro.hojeIso()), conta = escolha(dinheiro.concat(C.CONTA_RECEBIDO)), dica = h('p', 'ca-dica');
    devs.forEach(([k, r]) => origem.append(new Option(r + ' · deve ' + Moeda.formatar(p[k].saldo), k)));
    const contaDe = k => k === 'cartao' ? p.conta : p.contaEmp;
    const alvos = tipo === 'assumi' ? alvosDe(situacao(norm(p.nome))) : [], quale = h('select'), wQuale = campo('De qual', quale);   // liga o que assumi a uma fatura ou compra
    quale.append(new Option('A mais antiga em aberto', ''));
    [['Faturas', a => !a.compra], ['Compras', a => a.compra]].forEach(([t, f]) => { const gr = h('optgroup'); gr.label = t; alvos.filter(f).forEach(a => gr.append(new Option(a.rot, a.valor))); if (gr.children.length) quale.append(gr); });
    quale.onchange = () => { const a = alvos.find(y => y.valor === quale.value); valor.value = fNum.format(a ? a.rest : p[origem.value].saldo); };
    const dicar = () => { dica.textContent = tudo ? 'Quita as duas dívidas de uma vez.' : tipo === 'recebi' ? 'Pode ser só uma parte. Cartão: abate a fatura mais antiga primeiro.' : modo.value === 'emprestimo' ? 'Não é gasto: sai do cartão e vira empréstimo, ela continua devendo.' : 'Pode ser só uma parte. Vira gasto meu (Assumidos).'; };
    const atualizar = () => {                                       // valor e jeitos de assumir seguem a dívida escolhida
      const k = origem.value; quale.value = ''; wQuale.hidden = !(tipo === 'assumi' && k === 'cartao' && alvos.length); valor.value = tudo ? fNum.format(p.saldo) : fNum.format(p[k].saldo); valor.readOnly = !!tudo;
      modo.replaceChildren(new Option('Ajudei: vira despesa minha e some da dívida', 'ajudei'));
      if (k === 'cartao') modo.append(new Option('Vira empréstimo: ela continua devendo', 'emprestimo'));
      if (tipo === 'recebi') conta.value = k === 'cartao' && !tudo ? C.CONTA_RECEBIDO : p.cartao.saldo > 0 ? C.CONTA_RECEBIDO : dinheiro[0];
      dicar();
    };
    origem.onchange = atualizar; modo.onchange = dicar; origem.setAttribute('aria-label', 'Qual dívida'); modo.setAttribute('aria-label', 'O que fazer com o valor assumido');
    el.append(h('p', 'ca-gp-tit', tipo === 'recebi' ? p.nome + (tudo ? ' me pagou tudo' : ' me pagou') : 'Assumi uma parte da dívida de ' + p.nome));
    el.append(dica);
    if (!tudo && devs.length > 1) el.append(campo('Qual dívida', origem));
    if (tipo === 'assumi') el.append(campo('O que fazer', modo), wQuale);
    el.append(campo('Valor', valor), campo('Data', data));
    if (tipo === 'recebi') el.append(campo('Entrou em', conta));
    atualizar();
    el.append(botao('Salvar', () => {
      const v = Financeiro.paraNumero(valor.value), k = origem.value, aviso = t => { msg = t; msgEl.textContent = t; };
      if (!(v > 0) || !data.value) return aviso('Informe o valor e a data.');
      if (!tudo && v > p[k].saldo + 0.004) return aviso('Passa do que ela deve aqui (' + Moeda.formatar(p[k].saldo) + ').');
      const alvo = tipo === 'assumi' && k === 'cartao' ? alvos.find(y => y.valor === quale.value) : null, ref = alvo ? alvo.valor : '';
      if (alvo && v > alvo.rest + 0.004) return aviso('Passa do que falta ' + (alvo.compra ? 'nesta compra' : 'nesta fatura') + ' (' + Moeda.formatar(alvo.rest) + ').');
      if (tipo === 'recebi') return gravar(devs.filter(([x]) => tudo || x === k).map(([x, r]) => ({ de: contaDe(x), para: conta.value, valor: tudo ? p[x].saldo : v, data: data.value,
        descricao: 'Pagamento de ' + p.nome + (devs.length > 1 ? ' (' + r.toLowerCase() + ')' : '') })));
      if (modo.value === 'emprestimo') return gravar([{ de: p.conta, para: p.contaEmp, valor: v, data: data.value, descricao: 'Parte de ' + p.nome + ' passou a empréstimo', referencia: ref }]);
      gravar([{ de: contaDe(k), para: 'Assumidos', valor: v, data: data.value, descricao: 'Assumi a parte de ' + p.nome + (devs.length > 1 ? ' (' + rot[k].toLowerCase() + ')' : ''), referencia: ref }]);
    }, 'ca-gp-ok mini'), botao('Cancelar', () => { painel = null; msg = ''; desenhar(); }));
    return el;
  }

  /* ---------- ler e gravar ---------- */
  async function carregar(forcar) {
    const r = await Financeiro.ler(!!forcar);
    if (r.ok) { m = { contas: r.contas, lanc: r.lanc }; msg = statusFila(); } else if (!m) msg = 'Ainda não li as abas (' + r.erro + '). Abra Transações e toque em “Criar abas e contas iniciais”.'; else msg = 'Não consegui ler: ' + r.erro;
    desenhar();
  }
  // grava uma ou mais linhas no Diário; cria as contas que ainda não existem: "Reservado fatura", "Assumidos" e "Empréstimo: Nome"
  const contaNova = nome => nome === C.CONTA_RECEBIDO ? C.conta(nome, 'Ativo', 'Reservado') : nome === 'Assumidos' ? C.conta(nome, 'Despesa') : nome === 'Reservado fatura' ? C.conta(nome, 'Ativo', 'Reservado') : nome.startsWith(Financeiro.PREF_EMP) ? C.conta(nome, 'Ativo', 'A receber') : null;
  // as linhas entram na fila: aparecem na hora e são gravadas uma por vez, em segundo plano (Financeiro.enviar)
  function gravar(linhas) {
    const faltam = new Map();
    linhas.forEach(l => [l.de, l.para].forEach(n => { const k = contaNova(n); if (k && !m.contas.some(x => x.nome === n)) faltam.set(n, k); }));
    Financeiro.enviar(linhas.map(l => Object.assign({ id: Financeiro.novoId() }, l)), [...faltam.values()]);
    painel = null; reservando = null; m = Financeiro.emCache() || m; msg = statusFila(); desenhar();
  }
  const statusFila = () => { const e = Financeiro.statusFila(); return e.erro || (e.pendentes ? 'Gravando' + (e.pendentes > 1 ? ' (mais ' + (e.pendentes - 1) + ' na fila)' : '') + '…' : ''); };
  // a fila andou: atualiza o que está na tela. Com um formulário aberto só troca os dados e o aviso, para não apagar o que se está digitando
  document.addEventListener('fin-fila', () => {
    if (!raiz.isConnected) return;
    const c = Financeiro.emCache(); if (c) m = c;
    msg = statusFila();
    if (painel || reservando) { msgEl.textContent = msg; return; }
    desenhar();
  });
  // quando uma leitura termina (↻ Atualizar, outro aparelho), mostra o que chegou; durante a nossa própria gravação não mexe
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && ev.detail && ['pd-diario', 'pd-contas'].includes(ev.detail.id) && !Financeiro.statusFila().gravando) carregar(false); });
  engrenagem.onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Cartão e pessoas · as mudanças valem na hora', alvo: raiz, campos: [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' }], valores: c, aoMudar: (k, v) => { ctx.ajustar({ [k]: v }); desenhar(); Painel.titulo(c().titulo); } });
  ['moeda-mudou', 'valores-ocultos'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) desenhar(); }));
  Financeiro.criarFontes(); desenhar();
  return { raiz, iniciar() { if (ctx.visivel()) carregar(false); }, aparecer() { centrar = true; carregar(false); } };
});
