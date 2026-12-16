/* Contêiner "Cartão e pessoas": as FATURAS do cartão de crédito e o que as outras pessoas me devem.
   Só mostra o que já foi lançado em "Lançamentos" (mesma fonte): lançamentos na conta que é Cartão de crédito (js/core/contas.js), agrupados pela data
   (= vencimento da fatura).
   Tela: (1) uma faixa de meses (cada mês = uma fatura, com total e estado: Fechada, Aberta, Futura, Passada); (2) a fatura escolhida em destaque
   (total, quando fecha e vence, minha parte × de outras pessoas) e os itens dela, com filtro Tudo / Minhas / De outras pessoas;
   (2b) "Quem usou a fatura": um card meu ("Eu", com "Reservei") e um por pessoa; o card da pessoa traz o "A receber":
   ao tocar, o que ela deve, agrupado por fatura. "Recebi" grava um lançamento do tipo Recebimento
   (valor + data, pode ser só uma parte; precisa de fonte Automática) que abate do total da pessoa (js/core/financeiro.js → devidos).
   O estado da fatura vem dos dias de fechamento e vencimento cadastrados em Contas; sem os dias, vale o mês (atual = Aberta).
   Configuração: { titulo, fonte, cartao: 'nome do cartão' | '' (todos) }. Esta tela NÃO depende da barra de período da página: o mês é escolhido na faixa.
   Criado pela tela com "+ Contêiner". Estilo: css/lancamentos.css (classes ca-*). Carregue depois de lancamentos.js. */
Containers.registrar('cartao', ctx => {
  const h = Util.h, PADRAO = { titulo: 'Cartão e pessoas', fonte: '', cartao: '' };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  const fonteId = () => c().fonte || '';
  let assumirEm = null;                                               // pessoa com o painel "Assumir" aberto
  let novos = [], editadas = new Map();                               // o que acabei de gravar e ainda não voltou da planilha: aparece na hora, sem apagar a tela
  let msg = '', ocupado = false, mesSel = null, vista = 'tudo', quemSel = null, rolagem = 0, centrar = true, guardando = null, manterPainel = true, revelarReserva = false;
  const ESTADOS = { fechada: 'Fechada', aberta: 'Aberta', futura: 'Futura', passada: 'Passada', vencida: 'Vencida', paga: 'Paga ✓' };
  // faturas que já marquei como pagas: { 'cartão|2026-12': true }. Vai junto com as configurações (Armazém), então vale em todos os aparelhos
  const CHAVE_PAGAS = 'cartao-pagas';
  Armazem.usar(CHAVE_PAGAS, () => { if (raiz.isConnected) render(); });
  const chavePaga = (filtro, mes) => (filtro || '*') + '|' + mes;
  const estaPaga = (filtro, mes) => !!(Armazem.obter(CHAVE_PAGAS, {}) || {})[chavePaga(filtro, mes)];
  function marcarPaga(filtro, mes, sim) { const t = Object.assign({}, Armazem.obter(CHAVE_PAGAS, {}) || {}); if (sim) t[chavePaga(filtro, mes)] = true; else delete t[chavePaga(filtro, mes)]; Armazem.guardar(CHAVE_PAGAS, t); render(); }
  // estado que aparece na tela: fatura com valor, já fechada e não paga → 'fechada' (a pagar) ou 'vencida'; paga → 'paga'
  const estadoVisivel = (estado, total, paga) => !total || (estado !== 'fechada' && estado !== 'passada') ? estado : paga ? 'paga' : estado === 'passada' ? 'vencida' : 'fechada';
  const p2 = n => String(n).padStart(2, '0');
  const fMes = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }), fCurto = new Intl.DateTimeFormat(undefined, { month: 'short' }), fData = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit' });
  const dataDeIso = iso => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
  const paraIso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const noMes = (a, mes, d) => { const b = new Date(a, mes, 1); return new Date(b.getFullYear(), b.getMonth(), Math.min(d, new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate())); };
  const addMes = (chave, n) => { const [a, m] = chave.split('-').map(Number), d = new Date(a, m - 1 + n, 1); return d.getFullYear() + '-' + p2(d.getMonth() + 1); };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const rotLongo = chave => cap(fMes.format(dataDeIso(chave + '-01')));
  const rotCurto = (chave, anoAtual) => { const a = Number(chave.slice(0, 4)); return cap(fCurto.format(dataDeIso(chave + '-01')).replace('.', '')) + (a !== anoAtual ? ' ' + String(a).slice(2) : ''); };
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const mk = (tag, cls, ...filhos) => { const e = h(tag, cls); e.append(...filhos); return e; };
  const matiz = nome => { let s = 0; for (const ch of String(nome)) s = (s * 31 + ch.charCodeAt(0)) % 360; return s; };

  const raiz = h('section', 'box ca-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="ca-titulo"></h2>
      <div class="acoes-topo"><button type="button" class="mini ca-engrenagem" title="Configurar o cartão" aria-label="Configurar o cartão">⚙</button></div>
    </div>
    <p class="ca-aviso" hidden></p>
    <div class="ca-faturas"></div>
    <p class="ca-msg" aria-live="polite"></p>`;
  const q = s => raiz.querySelector(s);
  const aviso = t => { const a = q('.ca-aviso'); a.hidden = !t; a.textContent = t || ''; };

  // o ciclo de UMA fatura de UM cartão (chave = mês do vencimento): datas e estado. null se o cartão não tem os dias cadastrados
  function ciclo(k, chave, hoje) {
    if (!k.vencimento || !k.fechamento) return null;
    const [a, m] = chave.split('-').map(Number), mf = k.vencimento > k.fechamento ? m - 1 : m - 2;
    const venc = noMes(a, m - 1, k.vencimento), fecha = noMes(a, mf, k.fechamento), antes = noMes(a, mf - 1, k.fechamento);
    const estado = hoje > paraIso(venc) ? 'passada' : hoje > paraIso(fecha) ? 'fechada' : hoje > paraIso(antes) ? 'aberta' : 'futura';
    return { venc, fecha, estado };
  }
  function estadoMes(chave, cartoes, hoje) {
    const cs = cartoes.map(k => ciclo(k, chave, hoje)).filter(Boolean), mesAtual = hoje.slice(0, 7);
    if (!cs.length) return { estado: chave < mesAtual ? 'passada' : chave === mesAtual ? 'aberta' : 'futura', fecha: null, venc: null };
    const estado = ['fechada', 'aberta', 'futura'].find(e => cs.some(x => x.estado === e)) || 'passada';
    const igual = cs.every(x => paraIso(x.venc) === paraIso(cs[0].venc) && paraIso(x.fecha) === paraIso(cs[0].fecha));   // cartões com datas diferentes: não mostra datas
    return { estado, fecha: igual ? cs[0].fecha : null, venc: igual ? cs[0].venc : null };
  }

  // redesenhar troca o conteúdo e a tela "pula": guarda e devolve a rolagem da página, dos painéis que a contêm e da lista de itens
  function render() {
    const salvos = []; for (let e = raiz.parentElement; e; e = e.parentElement) if (e.scrollTop) salvos.push([e, e.scrollTop]);
    const wy = window.scrollY, wx = window.scrollX, lista = q('.ca-lista'), ly = lista ? lista.scrollTop : 0, pc = q('.ca-painel-corpo'), py = pc && manterPainel ? pc.scrollTop : 0;
    manterPainel = true;                                                 // trocar de card/mês começa o painel do topo; o resto mantém onde estava
    desenhar();
    const volta = () => { salvos.forEach(([e, t]) => { e.scrollTop = t; }); if (window.scrollY !== wy) window.scrollTo(wx, wy); const l = q('.ca-lista'); if (l) l.scrollTop = ly; const n = q('.ca-painel-corpo'); if (n) n.scrollTop = py; };
    const revelar = () => { if (!revelarReserva) return; revelarReserva = false; const g = q('.ca-guardar-painel'); if (g) g.scrollIntoView({ block: 'nearest' }); };   // o painel Reservei abre já à vista
    volta(); requestAnimationFrame(() => { volta(); revelar(); });
  }
  function desenhar() {
    q('.ca-titulo').textContent = c().titulo; q('.ca-msg').textContent = msg;
    const fat = q('.ca-faturas'); fat.replaceChildren(); aviso('');
    const id = fonteId();
    if (!id) {
      aviso('Escolha no ⚙ a fonte dos lançamentos (a mesma da aba Transações).');
      const t = Fontes.obter('transacoes');
      if (t) { const b = h('button', 'mini', 'Usar a fonte “' + t.nome + '”'); b.type = 'button'; b.onclick = () => { ctx.ajustar({ fonte: t.id }); carregar(); }; fat.append(b); }
      return;
    }
    const f = Fontes.obter(id); if (!f) return aviso('A fonte escolhida não existe mais. Escolha outra no ⚙.');
    const reg = Fontes.registrosEmCache(id); if (!reg) return aviso(msg ? '' : 'Carregando…');
    const lanc = Financeiro.normalizar(reg.registros).map(l => editadas.has(l.linha) ? Object.assign({}, l, editadas.get(l.linha)) : l).concat(novos), hoje = Financeiro.hojeIso(), mesAtual = hoje.slice(0, 7), anoAtual = Number(hoje.slice(0, 4));
    catInad = (lanc.find(l => /inadimpl/.test(semAcento(l.categoria))) || {}).categoria || catInad;
    const grava = f.modo === 'auto';

    const cartoes = Contas.lista().filter(k => k.tipo === 'cartao');
    if (!cartoes.length) { fat.append(h('p', 'ca-nada', 'Nenhum cartão de crédito cadastrado. Em Configurações → Esta página → “Contas e cartões”, adicione o cartão com os dias de fechamento e vencimento.')); quemUsou(fat, { itens: [], semFatura: true }, [], lanc, grava, hoje); }
    else faturas(fat, lanc, cartoes, hoje, mesAtual, anoAtual);

    const tira = q('.ca-tira');
    if (tira) {
      if (centrar && tira.clientWidth) { const ch = tira.querySelector('[aria-pressed="true"]'); if (ch) { tira.scrollLeft = ch.offsetLeft - (tira.clientWidth - ch.offsetWidth) / 2; rolagem = tira.scrollLeft; centrar = false; } }
      else tira.scrollLeft = rolagem;
      tira.onscroll = () => { rolagem = tira.scrollLeft; };
    }
  }

  // ---------- faturas: faixa de meses + fatura escolhida + itens ----------
  function faturas(fat, lanc, cartoes, hoje, mesAtual, anoAtual) {
    const filtro = c().cartao && Contas.achar(c().cartao) ? Contas.achar(c().cartao).nome : '';
    const considerados = filtro ? cartoes.filter(k => norm(k.nome) === norm(filtro)) : cartoes;
    const doCartao = lanc.filter(l => l.tipo === 'saida' && Contas.ehCartao(l.conta) && (!filtro || norm(l.conta) === norm(filtro)));
    const porMes = new Map();
    doCartao.forEach(l => { const k = l.iso.slice(0, 7); if (!porMes.has(k)) porMes.set(k, { minha: 0, outras: 0, itens: [] }); const m = porMes.get(k); if (l.pessoa) m.outras += l.valor; else m.minha += l.valor; m.itens.push(l); });

    // meses mostrados: do primeiro lançamento (ou 2 meses atrás) até o último (ou 3 meses à frente), no máximo 36
    const chaves = [...porMes.keys()].sort();
    let ini = chaves.length && chaves[0] < addMes(mesAtual, -2) ? chaves[0] : addMes(mesAtual, -2);
    const fim = chaves.length && chaves[chaves.length - 1] > addMes(mesAtual, 3) ? chaves[chaves.length - 1] : addMes(mesAtual, 3);
    const meses = []; for (let k = ini; k <= fim && meses.length < 120; k = addMes(k, 1)) meses.push(k);
    const lista = meses.slice(-36), info = new Map(lista.map(k => [k, estadoMes(k, considerados, hoje)]));
    if (!mesSel || !info.has(mesSel)) { mesSel = lista.find(k => info.get(k).estado === 'fechada') || lista.find(k => info.get(k).estado === 'aberta') || (info.has(mesAtual) ? mesAtual : lista[0]); centrar = true; }

    const cab = mk('div', 'ca-cab', mk('h3', 'ca-sub', 'Faturas'));
    if (cartoes.length > 1) cab.append(filtroCartao(cartoes, filtro));
    fat.append(cab);

    const tira = mk('div', 'ca-tira'); tira.setAttribute('role', 'group'); tira.setAttribute('aria-label', 'Fatura do mês');
    lista.forEach(k => {
      const d = porMes.get(k), tot = d ? d.minha + d.outras : 0, ev = estadoVisivel(info.get(k).estado, tot, estaPaga(filtro, k)), b = mk('button', 'ca-chip-mes ' + ev); b.type = 'button'; b.setAttribute('aria-pressed', String(k === mesSel));
      b.append(mk('span', 'm', rotCurto(k, anoAtual)), mk('span', 't', tot ? Moeda.valor(tot) : '—'), mk('span', 'e', ESTADOS[ev]));
      b.onclick = () => { mesSel = k; centrar = false; manterPainel = false; render(); }; tira.append(b);
    });
    fat.append(tira);

    const d = porMes.get(mesSel) || { minha: 0, outras: 0, itens: [] }, inf = info.get(mesSel), tot = d.minha + d.outras;
    const paga = estaPaga(filtro, mesSel), ev = estadoVisivel(inf.estado, tot, paga);
    const hero = mk('div', 'ca-hero ' + ev);
    hero.append(mk('div', 'ca-hero-topo', mk('h3', 'ca-hero-mes', rotLongo(mesSel)), mk('span', 'ca-pill', ESTADOS[ev])));
    hero.append(mk('p', 'ca-hero-total', Moeda.valor(tot)));
    const datas = [];
    if (inf.fecha) datas.push((paraIso(inf.fecha) < hoje ? 'Fechou ' : 'Fecha ') + fData.format(inf.fecha));
    if (inf.venc) {
      const dias = Math.round((inf.venc - dataDeIso(hoje)) / 86400000);
      datas.push((dias < 0 ? 'venceu ' : 'vence ') + fData.format(inf.venc) + (dias >= 0 && dias <= 31 ? (dias === 0 ? ' (hoje)' : ' (em ' + dias + (dias === 1 ? ' dia)' : ' dias)')) : ''));
    }
    hero.append(mk('p', 'ca-hero-datas', datas.join(' · ')));
    // só faturas já fechadas (ou vencidas) com valor podem ser marcadas como pagas; a marca também pode ser desfeita
    // (a linha existe em todos os estados, vazia quando não há o que mostrar, para o resumo não mudar de altura ao trocar de mês)
    const acao = mk('div', 'ca-hero-acao');
    if (tot && (inf.estado === 'fechada' || inf.estado === 'passada' || paga)) {
      const pg = h('button', 'mini ca-paga', paga ? 'Desmarcar como paga' : 'Marcar como paga'); pg.type = 'button'; pg.onclick = () => marcarPaga(filtro, mesSel, !paga);
      if (!paga) acao.append(mk('p', 'ca-hero-alerta', ev === 'vencida' ? 'Venceu e não está paga.' : 'Já fechou e não está paga.'));
      acao.append(pg);
    }
    hero.append(acao);
    {
      const barra = mk('div', 'ca-barra'), b1 = h('i', 'minha'), b2 = h('i', 'outras'); b1.style.width = (tot ? d.minha / tot * 100 : 0) + '%'; b2.style.width = (tot ? d.outras / tot * 100 : 0) + '%'; barra.append(b1, b2);
      hero.append(barra, mk('div', 'ca-leg', mk('span', 'minha', 'Eu ', Moeda.valor(d.minha)), mk('span', 'outras', 'De outras pessoas ', Moeda.valor(d.outras))));
    }
    fat.append(hero);
    const grava = (Fontes.obter(fonteId()) || {}).modo === 'auto';
    quemUsou(fat, d, doCartao, lanc, grava, hoje);

    const seg = mk('div', 'ca-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Mostrar');
    [['tudo', 'Tudo'], ['meus', 'Minhas'], ['outros', 'De outras pessoas']].forEach(([k, r]) => { const b = h('button', null, r); b.type = 'button'; b.setAttribute('aria-pressed', String(vista === k)); b.onclick = () => { vista = k; render(); }; seg.append(b); });
    fat.append(seg);
    const itens = d.itens.filter(l => vista === 'tudo' || (vista === 'meus' ? !l.pessoa : !!l.pessoa)).sort((a, b) => (a.compra || a.iso) < (b.compra || b.iso) ? -1 : 1);
    const ul = mk('div', 'ca-lista');
    itens.forEach(l => {
      const sub = mk('span', 'ca-sub2');
      if (l.pessoa) sub.append(mk('span', 'ca-chip', l.pessoa));
      if (l.parcela) sub.append('parcela ' + l.parcela);
      if (l.previsto && l.iso > hoje) sub.append(mk('span', 'ca-tag', 'previsto'));
      const li = mk('div', 'ca-item' + (l.pessoa ? ' outra' : ''), mk('span', 'ca-data', fData.format(dataDeIso(l.compra || l.iso))), mk('span', 'ca-desc', mk('span', 'ca-d', l.descricao || '(sem descrição)'), sub), Moeda.valor(l.valor));
      ul.append(li);
      if (!l.pessoa) guardarDe(l, sub, ul, doCartao, hoje, false);
    });
    if (!itens.length) ul.append(h('p', 'ca-nada', d.itens.length ? 'Nada neste filtro.' : 'Nenhum lançamento nesta fatura.'));
    fat.append(ul);
  }

  // ---------- "Quem usou a fatura": um card para mim ("Eu") e um para cada pessoa; junta o que antes era "A receber" ----------
  // Card = o valor daquela pessoa NESTA fatura (e, nas pessoas, quanto ainda devem no total). Tocar abre o detalhe:
  //   Eu → por categoria, parcelas e os meus itens com "Reservei" (sem Recebi/Assumir: não devo a mim mesmo);
  //   Pessoa → o que ela deve (por fatura e empréstimo), "Recebi", "Recebi tudo" e "Assumir".
  // d.semFatura: sem cartão cadastrado só há o que as pessoas devem (empréstimos), então não há "Eu".
  function quemUsou(fat, d, doCartao, lanc, grava, hoje) {
    const dev = Financeiro.devidos(lanc), devPor = new Map(dev.pessoas.map(p => [norm(p.nome), p]));
    if (!d.itens.length && !dev.pessoas.length) return;
    const soma = a => a.reduce((s, l) => s + l.valor, 0), somaR = a => a.reduce((s, x) => s + x.restante, 0), total = soma(d.itens), meus = d.itens.filter(l => !l.pessoa), outras = new Map();
    d.itens.filter(l => l.pessoa).forEach(l => { const k = norm(l.pessoa); if (!outras.has(k)) outras.set(k, { chave: k, nome: l.pessoa, itens: [] }); outras.get(k).itens.push(l); });
    dev.pessoas.forEach(p => { const k = norm(p.nome); if (!outras.has(k)) outras.set(k, { chave: k, nome: p.nome, itens: [] }); });
    const quem = [...(d.semFatura ? [] : [{ chave: 'eu', nome: 'Eu', itens: meus }]), ...[...outras.values()].sort((a, b) => (devPor.has(a.chave) ? 0 : 1) - (devPor.has(b.chave) ? 0 : 1) || a.nome.localeCompare(b.nome))];   // quem já quitou vai para o fim
    if (!quem.some(x => x.chave === quemSel)) quemSel = null;
    fat.append(mk('div', 'ca-cab', mk('h3', 'ca-sub', d.semFatura ? 'A receber' : 'Quem usou a fatura'), dev.total > 0 ? mk('span', 'ca-sub-tot', 'A receber ', Moeda.valor(dev.total)) : ''));
    const grade = mk('div', 'ca-pgrid');
    quem.forEach(x => {
      const eu = x.chave === 'eu', p = devPor.get(x.chave), t = soma(x.itens), av = mk('span', 'ca-av', eu ? 'Eu' : x.nome.trim().charAt(0).toUpperCase()); av.style.setProperty('--hue', matiz(x.nome));
      const valor = d.semFatura ? Moeda.valor(p.saldo) : t ? Moeda.valor(t) : mk('span', null, '—');
      const sub = eu ? mk('span', 'ca-ps', (total ? Math.round(t / total * 100) : 0) + '% da fatura · ' + x.itens.length + (x.itens.length === 1 ? ' item' : ' itens')) : mk('span', 'ca-ps', ...(p ? [d.semFatura ? 'a receber' : 'deve ', ...(d.semFatura ? [] : [Moeda.valor(p.saldo)])] : ['Quitado']));
      const b = mk('button', 'ca-pcard' + (!eu && !p ? ' quitada' : ''), av, mk('span', 'ca-pn', eu ? 'Eu' : x.nome), mk('span', 'ca-pt', valor), sub);
      b.type = 'button'; b.setAttribute('aria-pressed', String(quemSel === x.chave)); b.onclick = () => { quemSel = quemSel === x.chave ? null : x.chave; assumirEm = null; guardando = null; manterPainel = false; render(); }; grade.append(b);
    });
    fat.append(grade);
    const x = quem.find(y => y.chave === quemSel); if (!x) return;
    const painel = mk('div', 'ca-painel'), corpo = mk('div', 'ca-painel-corpo');

    // ----- eu: categorias, parcelas e os itens (com "Reservei")
    if (x.chave === 'eu') {
      const t = soma(x.itens);
      painel.append(mk('div', 'ca-painel-topo', mk('strong', 'ca-painel-nome', 'Eu'), mk('span', 'ca-painel-tot', rotLongo(mesSel) + ' · ', Moeda.valor(t))), corpo);
      if (x.itens.length) {
        const cats = new Map(); x.itens.forEach(l => { const k = (l.categoria || '').trim() || 'Sem categoria'; cats.set(k, (cats.get(k) || 0) + l.valor); });
        corpo.append(mk('div', 'ca-grupo-cab', mk('span', null, 'Por categoria')));
        [...cats].sort((a, b) => b[1] - a[1]).forEach(([nome, v]) => { const i = h('i'); i.style.width = (t ? v / t * 100 : 0) + '%'; corpo.append(mk('div', 'ca-cat', mk('span', 'ca-cat-n', nome), mk('span', 'ca-cat-b', i), Moeda.valor(v))); });
        const nestas = x.itens.filter(l => l.parcela), depois = doCartao.filter(l => !l.pessoa && l.parcela && l.iso.slice(0, 7) > mesSel);
        if (nestas.length || depois.length) {
          corpo.append(mk('div', 'ca-grupo-cab', mk('span', null, 'Parcelas')));
          if (nestas.length) corpo.append(mk('p', 'ca-dica', 'Nesta fatura: ' + nestas.length + (nestas.length === 1 ? ' parcela, ' : ' parcelas, '), Moeda.valor(soma(nestas)), '.'));
          if (depois.length) corpo.append(mk('p', 'ca-dica', 'Ainda vêm depois: ' + depois.length + (depois.length === 1 ? ' parcela, ' : ' parcelas, '), Moeda.valor(soma(depois)), '.'));
        }
      }
      corpo.append(mk('div', 'ca-grupo-cab', mk('span', null, 'Itens')));
      const ul = mk('div'); corpo.append(ul);
      x.itens.slice().sort((a, b) => (a.compra || a.iso) < (b.compra || b.iso) ? -1 : 1).forEach(l => {
        const sub = mk('span', 'ca-sub2');
        if (l.parcela) sub.append('parcela ' + l.parcela);
        if (l.previsto && l.iso > hoje) sub.append(mk('span', 'ca-tag', 'previsto'));
        ul.append(mk('div', 'ca-item', mk('span', 'ca-data', fData.format(dataDeIso(l.compra || l.iso))), mk('span', 'ca-desc', mk('span', 'ca-d', l.descricao || '(sem descrição)'), sub), Moeda.valor(l.valor)));
        guardarDe(l, sub, ul, doCartao, hoje, grava);
      });
      if (!x.itens.length) ul.append(h('p', 'ca-nada', 'Nada meu nesta fatura.'));
      return fat.append(painel);
    }

    // ----- pessoa: o que ela deve + Recebi / Recebi tudo / Assumir
    const p = devPor.get(x.chave);
    const topo = mk('div', 'ca-painel-topo', mk('strong', 'ca-painel-nome', x.nome), p ? mk('span', 'ca-painel-tot', 'deve ', Moeda.valor(p.saldo)) : mk('span', 'ca-painel-tot', 'quitado ✓'));
    if (grava && p) {
      const todos = h('button', 'mini', 'Recebi tudo'); todos.type = 'button'; todos.disabled = ocupado;
      todos.onclick = () => registrar(p.nome, [['cartao', p.cartao.saldo], ['emprestimo', p.emprestimo.saldo]].filter(y => y[1] > 0).map(y => ({ destino: y[0], valor: y[1] })), hoje); topo.append(todos);
      const as = h('button', 'mini', assumirEm ? 'Fechar' : 'Assumir'); as.type = 'button'; as.title = 'Ela não pagou e eu cobri'; as.onclick = () => { assumirEm = assumirEm ? null : x.chave; render(); }; topo.append(as);
    }
    painel.append(topo);
    if (grava && p) painel.append(formRecebi(p, hoje));
    if (grava && p && assumirEm) painel.append(formAssumir(p, hoje));
    painel.append(corpo);
    const tabela = lista => {
      const tab = h('table', 'ca-tab'), tb = h('tbody');
      lista.forEach(({ l, restante, parcial }) => tb.append(mk('tr', null, mk('td', 'dt', fData.format(dataDeIso(l.compra || l.iso))), mk('td', 'd', (l.descricao || '(sem descrição)') + (l.parcela ? ' · ' + l.parcela : '') + (parcial ? ' · pago em parte' : '')), mk('td', 'v', Moeda.valor(restante)))));
      tab.append(tb); return tab;
    };
    if (!p) {                                                                 // quitado: mostra o que ela usou nesta fatura
      corpo.append(mk('div', 'ca-grupo-cab', mk('span', null, 'Nesta fatura · ' + rotLongo(mesSel)), mk('span', 'ca-grupo-tot', Moeda.valor(soma(x.itens)))), tabela(x.itens.map(l => ({ l, restante: l.valor, parcial: false }))));
      return fat.append(painel);
    }
    const porMes = new Map(); p.cartao.itens.forEach(y => { const k = y.l.iso.slice(0, 7); if (!porMes.has(k)) porMes.set(k, []); porMes.get(k).push(y); });
    [...porMes.keys()].sort().forEach(k => {
      const g = porMes.get(k).sort((a, b) => a.l.iso < b.l.iso ? -1 : 1), cab = mk('div', 'ca-grupo-cab', mk('span', null, 'Cartão · ' + rotLongo(k)));
      if (k === mesSel) cab.append(mk('span', 'ca-tag esta', 'fatura escolhida'));
      if (g[g.length - 1].l.iso < hoje) cab.append(mk('span', 'ca-tag venceu', 'já venceu'));
      cab.append(mk('span', 'ca-grupo-tot', Moeda.valor(somaR(g))));
      corpo.append(cab, tabela(g));
    });
    if (p.emprestimo.itens.length) {
      const g = p.emprestimo.itens.slice().sort((a, b) => a.l.iso < b.l.iso ? -1 : 1);
      corpo.append(mk('div', 'ca-grupo-cab', mk('span', null, 'Empréstimo'), mk('span', 'ca-tag emp', 'dinheiro que dei'), mk('span', 'ca-grupo-tot', Moeda.valor(somaR(g)))), tabela(g));
    }
    const secao = (titulo, lista) => {
      if (!lista.length) return;
      const tot = lista.reduce((s, l) => s + l.valor, 0), tab = h('table', 'ca-tab'), tb = h('tbody');
      lista.slice(0, 6).forEach(l => tb.append(mk('tr', null, mk('td', 'dt', fData.format(dataDeIso(l.iso))), mk('td', 'd', (l.descricao || 'Recebimento') + (l.destino ? ' · ' + l.destino.replace(/^assum\w*\s*/i, '') : '')), mk('td', 'v', Moeda.valor(l.valor)))));
      tab.append(tb); corpo.append(mk('div', 'ca-grupo-cab', mk('span', null, titulo), mk('span', 'ca-grupo-tot', Moeda.valor(tot))), tab);
      if (lista.length > 6) corpo.append(h('p', 'ca-dica', 'Mostrando os 6 últimos de ' + lista.length + ' (a lista completa está em Transações).'));
    };
    secao('Já pagou', p.pagamentos.filter(l => Financeiro.tipoRecebimento(l) === 'pagamento'));
    secao('Eu assumi (inadimplência)', p.pagamentos.filter(l => Financeiro.tipoRecebimento(l) !== 'pagamento'));
    fat.append(painel);
  }

  // ---------- "Reservei": separei o dinheiro antes da fatura, então o gasto conta nessa data (a coluna continua "Guardado") ----------
  function guardarDe(l, sub, ul, doCartao, hoje, grava) {
    const botao = (txt, fn) => { const b = h('button', 'mini ca-guardar', txt); b.type = 'button'; b.onclick = fn; return b; };
    if (l.guardado) sub.append(mk('span', 'ca-tag', 'reservado em ' + fData.format(dataDeIso(l.guardado))));
    if (!grava) return;
    if (l.guardado) return sub.append(botao('Desfazer', () => guardar([l], '')));
    sub.append(botao('Reservei', () => { guardando = guardando === l.linha ? null : l.linha; revelarReserva = guardando !== null; render(); }));
    if (guardando !== l.linha) return;
    // esta parcela e as seguintes da mesma compra, ainda não guardadas
    const total = x => (x.parcela.split('/')[1] || '');
    const fila = !total(l) ? [l] : doCartao.filter(x => !x.pessoa && !x.guardado && x.iso >= l.iso && total(x) === total(l) && x.compra === l.compra && norm(x.descricao) === norm(l.descricao) && norm(x.conta) === norm(l.conta)).sort((a, b) => a.iso < b.iso ? -1 : 1);
    const n = h('input'), d = h('input'), resumo = h('small', 'ca-dica');
    n.type = 'number'; n.min = 1; n.max = fila.length; n.value = fila.length; n.inputMode = 'numeric'; n.setAttribute('aria-label', 'Quantas parcelas');
    d.type = 'date'; d.value = hoje; d.max = hoje; d.setAttribute('aria-label', 'Data em que reservei');
    const temCompra = !!l.compra && l.compra <= hoje;                    // a data da compra é a escolha mais comum, então já vem marcada
    let opcao = temCompra ? 'compra' : 'hoje';
    const campoData = mk('label', 'ca-gp-campo', mk('span', 'ca-gp-rot', 'Data em que reservei'), d); campoData.hidden = true;
    const opcoes = mk('div', 'ca-gp-opcoes'); opcoes.setAttribute('role', 'group'); opcoes.setAttribute('aria-label', 'Quando reservei');
    [...(temCompra ? [['compra', 'Data da compra · ' + fData.format(dataDeIso(l.compra))]] : []), ['hoje', 'Hoje'], ['outra', 'Outra data']].forEach(([k, txt]) => {
      const b = h('button', null, txt); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-pressed', String(k === opcao));
      b.onclick = () => { opcao = k; opcoes.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.k === k))); campoData.hidden = k !== 'outra'; if (k === 'outra') d.focus(); };
      opcoes.append(b);
    });
    const qtd = () => Math.max(1, Math.min(fila.length, Math.floor(Number(n.value)) || 1));
    const atualizar = () => { const k = qtd(); resumo.textContent = (fila.length > 1 ? k + ' de ' + fila.length + ' parcelas (da ' + l.parcela + ' em diante) · ' : '') + Moeda.formatar(fila.slice(0, k).reduce((t, x) => t + x.valor, 0)); };
    const passo = (txt, delta, rot) => { const b = h('button', 'ca-passo-b', txt); b.type = 'button'; b.setAttribute('aria-label', rot); b.onclick = () => { n.value = Math.max(1, Math.min(fila.length, qtd() + delta)); atualizar(); }; return b; };
    n.oninput = atualizar; atualizar();
    const ok = h('button', 'mini ca-gp-ok', 'Confirmar'), cancelar = h('button', 'mini', 'Cancelar');
    ok.type = cancelar.type = 'button';
    const dataEscolhida = () => opcao === 'compra' ? l.compra : opcao === 'hoje' ? hoje : d.value;
    ok.onclick = () => { const dt = dataEscolhida(); if (dt) guardar(fila.slice(0, qtd()), dt); };
    cancelar.onclick = () => { guardando = null; render(); };
    const painel = mk('div', 'ca-guardar-painel', mk('strong', 'ca-gp-tit', 'Reservei o dinheiro desta compra'));
    if (fila.length > 1) painel.append(mk('div', 'ca-gp-campo', mk('span', 'ca-gp-rot', 'Quantas parcelas'), mk('div', 'ca-passo', passo('−', -1, 'Uma parcela a menos'), n, passo('+', 1, 'Uma parcela a mais'))));
    painel.append(mk('div', 'ca-gp-campo', mk('span', 'ca-gp-rot', 'Quando reservei'), opcoes), campoData, resumo, mk('div', 'ca-gp-acoes', ok, cancelar));
    ul.append(painel);
  }
  // Fila de gravação do "Reservei": o item muda na tela na hora e a planilha é atualizada uma linha por vez, em segundo plano.
  // Dá para continuar reservando enquanto grava; só depois de esvaziar a fila a tela relê a planilha.
  let filaGuardar = [], gravandoGuardar = false, erroGuardar = '';
  function guardar(itens, data) {
    itens.forEach(l => editadas.set(l.linha, { guardado: data }));
    filaGuardar.push({ itens, data }); guardando = null; render();
    if (!gravandoGuardar) processarGuardar();
  }
  async function processarGuardar() {
    gravandoGuardar = true;
    while (filaGuardar.length) {
      const job = filaGuardar.shift(), falta = filaGuardar.length;
      msg = 'Gravando' + (falta ? ' (mais ' + falta + ' na fila)' : '') + '…'; const el = q('.ca-msg'); if (el) el.textContent = msg;
      try { for (const l of job.itens) await Fontes.atualizar(fonteId(), l.linha, { guardado: job.data }, { manterCache: true }); }
      catch (err) { erroGuardar = /internet|conexão/i.test(err.message) ? 'Sem conexão: tente de novo.' : err.message; job.itens.forEach(l => editadas.delete(l.linha)); render(); }
    }
    try { await Fontes.ler(fonteId(), { forcar: true }); } catch (e) { /* a próxima leitura tenta de novo */ }
    if (filaGuardar.length) return processarGuardar();                 // chegou mais coisa enquanto relia
    editadas.clear(); gravandoGuardar = false; msg = erroGuardar; erroGuardar = ''; render();
  }

  // "Recebi": o que ela pagou (cartão ou empréstimo) + valor (pode ser só uma parte) + data → um lançamento Recebimento
  function formRecebi(p, hoje) {
    const f = h('div', 'ca-recebi'), s = h('select'), v = h('input'), d = h('input'), b = h('button', 'mini', 'Registrar');
    s.setAttribute('aria-label', 'O que ' + p.nome + ' pagou'); s.append(new Option('Pagou o cartão', 'cartao'), new Option('Pagou o empréstimo', 'emprestimo')); s.value = p.cartao.saldo > 0 ? 'cartao' : 'emprestimo';
    const dois = p.cartao.saldo > 0 && p.emprestimo.saldo > 0;                 // com uma dívida só, não há o que escolher
    v.type = 'text'; v.inputMode = 'decimal'; v.placeholder = 'Quanto recebeu'; v.autocomplete = 'off'; v.setAttribute('aria-label', 'Valor recebido de ' + p.nome);
    d.type = 'date'; d.value = hoje; d.setAttribute('aria-label', 'Data do recebimento'); b.type = 'button'; b.disabled = ocupado;
    const ok = () => {
      const n = Financeiro.paraNumero(v.value);
      if (!(n > 0)) { q('.ca-msg').textContent = 'Informe o valor recebido.'; return v.focus(); }
      if (!d.value) { q('.ca-msg').textContent = 'Informe a data do recebimento.'; return d.focus(); }
      registrar(p.nome, [{ destino: s.value, valor: n }], d.value);          // (s.value já é a única dívida quando não há escolha)
    };
    b.onclick = ok; v.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ok(); } });
    if (dois) f.append(s); f.append(v, d, b); return f;
  }

  // "Assumir": ela não pagou e eu cobri. Escolho de onde (cartão ou empréstimo), o que fazer e QUANTO (pode ser só uma parte).
  // Ajudei = some da dívida e vira gasto meu (Inadimplência); Vira empréstimo = sai do cartão e passa para o empréstimo.
  // O valor não passa do que ela ainda deve naquela parte (cartão ou empréstimo): abate das compras mais antigas para as mais novas.
  function formAssumir(p, hoje) {
    const f = h('div', 'ca-recebi ca-assumir'), m = h('select'), v = h('input'), d = h('input'), b = h('button', 'mini', 'Assumir');
    const saldos = { cartao: p.cartao.saldo, emprestimo: p.emprestimo.saldo };
    m.setAttribute('aria-label', 'O que fazer com o valor assumido');
    if (saldos.cartao > 0) { m.append(new Option('Cartão: ajudei, não quero receber', 'cartao:perdoar'), new Option('Cartão: vira empréstimo', 'cartao:emprestimo')); }
    if (saldos.emprestimo > 0) m.append(new Option('Empréstimo: ajudei, não quero receber', 'emprestimo:perdoar'));
    m.hidden = m.options.length < 2;
    v.type = 'text'; v.inputMode = 'decimal'; v.placeholder = 'Quanto assumiu'; v.autocomplete = 'off'; v.setAttribute('aria-label', 'Valor assumido');
    d.type = 'date'; d.value = hoje; d.setAttribute('aria-label', 'Data'); b.type = 'button'; b.disabled = ocupado;
    const dica = h('small', 'ca-dica'), atualizar = () => { const o = m.value.split(':')[0]; dica.textContent = 'Pode ser só uma parte (ela deve ' + Moeda.formatar(saldos[o]) + ' no ' + (o === 'cartao' ? 'cartão' : 'empréstimo') + '). Ajudei: vira gasto seu e some da dívida. Vira empréstimo: não é gasto, e ela continua devendo.'; };
    m.onchange = atualizar; atualizar();
    const ok = () => {
      const [origem, acao] = m.value.split(':'), saldo = saldos[origem], n = Financeiro.paraNumero(v.value);
      if (!(n > 0)) { q('.ca-msg').textContent = 'Informe o valor assumido.'; return v.focus(); }
      if (n > saldo + 0.004) { q('.ca-msg').textContent = 'Passa do que ela deve aqui (' + Moeda.formatar(saldo) + ').'; return v.focus(); }
      if (!d.value) { q('.ca-msg').textContent = 'Informe a data.'; return d.focus(); }
      assumirEm = null;
      if (acao === 'emprestimo') registrar(p.nome, [{ destino: 'cartao', valor: n, descricao: 'Parcela de ' + p.nome + ' passou a empréstimo', categoria: catInad }, { tipo: 'emprestimo', valor: n, descricao: 'Parcela assumida de ' + p.nome, categoria: catInad }], d.value);
      else registrar(p.nome, [{ destino: origem, valor: n, assumido: true, descricao: 'Assumi a parte de ' + p.nome, categoria: catInad }], d.value);
    };
    b.onclick = ok; v.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); ok(); } });
    f.append(m, v, d, b, dica); return f;
  }

  function filtroCartao(cartoes, atual) {
    const sel = h('select', 'ca-filtro'); sel.setAttribute('aria-label', 'Cartão'); sel.append(new Option('Todos os cartões', ''));
    cartoes.forEach(k => sel.append(new Option(k.nome, k.nome))); sel.value = atual; sel.onchange = () => { ctx.ajustar({ cartao: sel.value }); render(); }; return sel;
  }
  // partes: [{ destino: 'cartao' | 'emprestimo', valor, tipo?, assumido?, descricao?, categoria? }], uma linha para cada (padrão: Recebimento)
  // nome da categoria como está na planilha (ex.: "💸 Inadimplência"): pega o que já existe nos lançamentos; se não houver, usa este
  let catInad = '💸 Inadimplência';
  const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  async function registrar(nome, partes, iso) {
    if (ocupado || !partes.length) return; ocupado = true; msg = 'Registrando…';
    const rot = d => d === 'emprestimo' ? 'Empréstimo' : 'Cartão';
    const mkNova = x => { const tipo = x.tipo || 'recebimento'; return { linha: null, iso, descricao: x.descricao || 'Pagamento de ' + nome, valor: x.valor, tipo, categoria: x.categoria || '', conta: '', pessoa: nome, destino: tipo === 'recebimento' ? (x.assumido ? 'Assumido ' : '') + rot(x.destino) + (x.mes ? ' ' + x.mes : '') : '', compra: '', parcela: '', previsto: false, recebido: false, obs: '', assumido: !!x.assumido, guardado: '' }; };
    const itens = partes.map(x => ({ nova: mkNova(x) })); itens.forEach(x => novos.push(x.nova)); render();   // aparece na hora; a tela não é apagada
    try {
      for (const x of itens) {
        const n = x.nova, reg = { data: iso, descricao: n.descricao, valor: n.valor, tipo: Financeiro.rotuloTipo(n.tipo), pessoa: nome };
        if (n.categoria) reg.categoria = n.categoria; if (n.destino) reg.destino = n.destino;
        await Fontes.gravar(fonteId(), reg, { manterCache: true }); x.gravada = true;
      }
      msg = '';
    } catch (err) { novos = novos.filter(n => itens.some(x => x.gravada && x.nova === n)); msg = /internet|conexão/i.test(err.message) ? 'Sem conexão: nem tudo foi gravado.' : err.message; }
    render(); try { await Fontes.ler(fonteId(), { forcar: true }); } catch (e) { /* a próxima leitura tenta de novo */ }
    novos = []; ocupado = false; render();
  }
  async function carregar(forcar) {
    const id = fonteId(); if (!id) return render();
    Financeiro.garantirCampos(id);
    try { await Fontes.ler(id, { forcar: !!forcar }); msg = ''; } catch (err) { msg = 'Não consegui ler a fonte: ' + err.message; }
    render();
  }

  const mudar = (chave, valor) => { ctx.ajustar({ [chave]: valor }); render(); Painel.titulo(c().titulo); };
  const CAMPOS = [
    { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    FontesUI.campo({ valor: () => fonteId(), get eu() { return c().titulo; }, nenhuma: 'Nenhuma (escolha uma)', aoEscolher: id => { ctx.ajustar({ fonte: id }); msg = ''; Painel.atualizar(); carregar(); } })
  ];
  q('.ca-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Cartão e pessoas · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: c, aoMudar: mudar });

  document.addEventListener('periodo-mudou', () => { /* a faixa de meses não depende da barra de período */ });
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && fonteId() && ev.detail && ev.detail.id === fonteId()) render(); });
  ['contas-mudou', 'moeda-mudou', 'valores-ocultos'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fontes-mudou', () => { if (!raiz.isConnected) return; render(); if (fonteId() && !Fontes.registrosEmCache(fonteId())) carregar(); });

  return {
    raiz,
    iniciar() { render(); if (fonteId() && ctx.visivel()) carregar(); },
    aparecer() { centrar = true; if (fonteId()) carregar(); else render(); }
  };
});