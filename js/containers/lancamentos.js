/* Contêiner "Lançamentos": o que entra e sai do seu dinheiro. LÊ e GRAVA (atualiza a lista na hora, grava na aba da fonte).
   - Adicionar rápido: valor, descrição, tipo, categoria, conta, pessoa, data. No cartão de crédito a compra cai na fatura certa (data = vencimento da
     fatura, "compra" = o dia da compra) e dá para parcelar: uma linha por parcela, cada uma na sua fatura. Pessoa preenchida = gasto de outra pessoa
     (fica "a receber"). Previsto = ainda não aconteceu.
   - Lista do período da página (js/core/periodo.js), com busca e filtros (tipo, conta); cada linha tem ✓ (confirmar previsto), ✎ (editar no próprio
     formulário) e ✕ (apagar: aperte duas vezes). Apagar confere a linha antes e NUNCA mexe em outra coisa.
   - Recebimento: a pessoa me pagou (pessoa + data + valor, pode ser em partes). Não é entrada nem gasto: abate o "a receber" dela. O botão R$ da linha abre o formulário já preenchido.
   - Totais do período: entradas, saídas (minhas), saldo e a receber (este é o total de agora, de todos os meses). Aporte, transferência e empréstimo não contam como gasto (js/core/financeiro.js).
   Configuração: { titulo, fonte: 'id da fonte' }. Sem fonte: botão "Criar a fonte de lançamentos" (fonte Automática com as colunas prontas; a aba só nasce
   pelo botão "Criar aba no Google Sheets" do ⚙ → Fonte de dados). Fonte "Minha aba": só leitura. Valores no formato de js/core/moeda.js.
   Criado pela tela com "+ Contêiner". Estilo: css/lancamentos.css. Carregue depois de containers.js, fontes.js, fontes-ui.js, periodo.js, moeda.js, contas.js e financeiro.js. */
Containers.registrar('lancamentos', ctx => {
  const h = Util.h, PADRAO = { titulo: 'Lançamentos', fonte: '' }, MAX_LINHAS = 150;
  const c = () => Object.assign({}, PADRAO, ctx.def());
  const fonteId = () => c().fonte || '';
  let msg = '', ocupado = false, carregando = false, editando = null, apagando = null, timerApagar = 0;
  const COM = { manterCache: true };                                  // gravar sem esvaziar a lista (ela só fica velha até a releitura)
  let devidosAgora = null;                                            // o que cada pessoa deve agora (de js/core/financeiro.js), atualizado a cada desenho
  let pendentes = [];                                                 // lançamentos novos que ainda não voltaram da planilha (aparecem na hora)
  const edicoes = new Map(), apagadas = new Map();                    // linha -> { campos, gravadoEm } / { gravadoEm }: mudanças ainda não relidas
  const filtro = { q: '', tipo: '', conta: '', quem: '' };
  let reservadasAberto = false;                                         // a seção "Já reservado em outro período" lembra se estava aberta
  const p2 = n => String(n).padStart(2, '0');
  const isoDe = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const dataDeIso = iso => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
  const fData = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit' });
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const sufixo = ctx.id.replace(/[^a-z0-9]/gi, '');

  const raiz = h('section', 'box lc-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="lc-titulo"></h2>
      <div class="acoes-topo"><button type="button" class="mini lc-engrenagem" title="Configurar os lançamentos" aria-label="Configurar os lançamentos">⚙</button></div>
    </div>
    <div class="lc-totais"></div>
    <div class="lc-vazio" hidden></div>
    <div class="lc-form" hidden></div>
    <div class="lc-filtros" hidden></div>
    <p class="lc-msg" aria-live="polite"></p>
    <div class="lc-lista"></div>`;
  const q = s => raiz.querySelector(s);

  /* ---------- o formulário ---------- */
  const mk = (tag, cls, attrs) => { const e = h(tag, cls); Object.entries(attrs || {}).forEach(([k, v]) => { if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); }); return e; };
  const rotulado = (texto, el, cls) => { const l = h('label', 'lc-campo' + (cls ? ' ' + cls : '')); l.append(h('span', null, texto), el); return l; };
  const fData_ = mk('input', null, { type: 'date', 'aria-label': 'Data' });
  const fValor = mk('input', null, { type: 'text', inputMode: 'decimal', placeholder: '0,00', autocomplete: 'off', 'aria-label': 'Valor' });
  // o Valor mostra o símbolo da moeda escolhida antes do número e vira 1.234,50 ao sair do campo
  const fNum = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const simbolo = () => { const cod = Moeda.codigo(); if (!cod) return ''; try { const p = new Intl.NumberFormat(undefined, { style: 'currency', currency: cod }).formatToParts(0).find(x => x.type === 'currency'); return p ? p.value : cod; } catch (e) { return cod; } };
  const fValorW = h('span', 'lc-din'), preMoeda = h('span', 'lc-pre');
  const atualizarPre = () => { const s = simbolo(); preMoeda.textContent = s; preMoeda.hidden = !s; };
  fValorW.append(preMoeda, fValor); atualizarPre();
  fValor.addEventListener('change', () => { const n = Financeiro.paraNumero(fValor.value); if (Number.isFinite(n) && n >= 0) fValor.value = fNum.format(n); });
  const fDesc = mk('input', null, { type: 'text', placeholder: 'O que foi', maxLength: 120, autocomplete: 'off', 'aria-label': 'Descrição' });
  const fTipo = mk('select', null, { 'aria-label': 'Tipo' }); Financeiro.TIPOS.forEach(([k, r]) => fTipo.append(new Option(r, k)));
  const fCat = mk('input', null, { type: 'text', placeholder: 'Categoria', maxLength: 40, autocomplete: 'off', 'aria-label': 'Categoria', list: 'lc-cat-' + sufixo }); fCat.setAttribute('list', 'lc-cat-' + sufixo);
  const fConta = mk('select', null, { 'aria-label': 'Conta' });
  const fPessoa = mk('input', null, { type: 'text', placeholder: 'Só se não for seu', maxLength: 40, autocomplete: 'off', 'aria-label': 'Pessoa' }); fPessoa.setAttribute('list', 'lc-pes-' + sufixo);
  const fDestino = mk('input', null, { type: 'text', placeholder: 'Ex.: um fundo', maxLength: 40, autocomplete: 'off', 'aria-label': 'Destino' }); fDestino.setAttribute('list', 'lc-des-' + sufixo);
  const fParc = mk('input', null, { type: 'text', inputMode: 'numeric', maxLength: 2, value: '1', 'aria-label': 'Número de parcelas' });
  const fPrev = mk('input', null, { type: 'checkbox', 'aria-label': 'Previsto' });
  const fGuard = mk('input', null, { type: 'date', 'aria-label': 'Guardado em' });
  const dlCat = h('datalist'), dlPes = h('datalist'), dlDes = h('datalist'); dlCat.id = 'lc-cat-' + sufixo; dlPes.id = 'lc-pes-' + sufixo; dlDes.id = 'lc-des-' + sufixo;
  const btnSalvar = h('button', 'lc-salvar', 'Adicionar'), btnCancelar = h('button', 'mini', 'Cancelar edição'); btnSalvar.type = btnCancelar.type = 'button'; btnCancelar.hidden = true;
  const wDestino = rotulado('Destino', fDestino), wParc = rotulado('Parcelas', fParc, 'lc-parc'), wPrev = h('label', 'lc-prev'); wPrev.append(fPrev, h('span', null, 'Ainda vai acontecer (previsto)'));
  const form = q('.lc-form');
  const wValor = rotulado('Valor', fValorW, 'lc-valor-c lc-grande obrig'), wData = rotulado('Data', fData_, 'obrig');          // * = obrigatório
  // o tipo vem primeiro, em botões: é ele que decide quais campos aparecem (o <select> fica só guardando o valor)
  const tipos = h('div', 'lc-tipos'); tipos.setAttribute('role', 'group'); tipos.setAttribute('aria-label', 'Tipo');
  Financeiro.TIPOS.slice().sort((a, b) => (b[0] === 'saida') - (a[0] === 'saida')).forEach(([k, r]) => { const b = h('button', null, r); b.type = 'button'; b.dataset.tipo = k; b.onclick = () => { fTipo.value = k; ajustarVisiveis(); }; tipos.append(b); });
  fTipo.value = 'saida';
  const fatura = h('p', 'lc-fatura');
  const linhaA = h('div', 'lc-linha'); linhaA.append(wValor, rotulado('Descrição', fDesc, 'lc-desc-c'));
  const linhaB = h('div', 'lc-linha'); linhaB.append(rotulado('Conta', fConta), wData, wParc, rotulado('Categoria', fCat));
  // erro de preenchimento: borda vermelha, mensagem embaixo do campo e foco no primeiro (nada do que foi digitado é apagado)
  const tirarErro = (w, el) => { w.classList.remove('erro'); el.removeAttribute('aria-invalid'); const m = w.querySelector('.lc-erro-msg'); if (m) m.remove(); };
  const limparErros = () => { tirarErro(wValor, fValor); tirarErro(wData, fData_); tirarErro(wPessoa, fPessoa); };
  const erroEm = (w, el, texto) => { w.classList.add('erro'); el.setAttribute('aria-invalid', 'true'); const m = h('small', 'lc-erro-msg', texto); m.setAttribute('role', 'alert'); w.append(m); };
  fValor.addEventListener('input', () => tirarErro(wValor, fValor)); fData_.addEventListener('input', () => tirarErro(wData, fData_));
  const wGuard = h('div', 'lc-guard'), lGuard = h('label', 'lc-prev'), fGuardSim = mk('input', null, { type: 'checkbox' }), tGuard = h('span'), dGuard = h('small');
  fGuard.setAttribute('aria-label', 'Guardado em'); lGuard.append(fGuardSim, tGuard); wGuard.append(lGuard, fGuard, dGuard);
  fGuardSim.onchange = () => { fGuard.value = fGuardSim.checked ? Financeiro.hojeIso() : ''; ajustarVisiveis(); };
  // o texto diz o que a caixa marca: a compra inteira (lançamento novo) ou só a parcela que está sendo editada
  const dicaGuard = () => {
    const v = Financeiro.paraNumero(fValor.value), quanto = v > 0 ? ' (' + Moeda.formatar(v) + ')' : '', parcelada = !editando && Number(fParc.value) > 1;
    fGuardSim.checked = !!fGuard.value; fGuard.style.visibility = fGuard.value ? '' : 'hidden';
    tGuard.textContent = editando && editando.parcela ? 'Já guardei o dinheiro desta parcela' : 'Já guardei o valor inteiro' + quanto;
    dGuard.textContent = parcelada ? 'Vale para todas as parcelas. Guardou só algumas? Deixe desmarcado e use “Guardei” em Cartão e pessoas.' : '';
  };
  const fPaga = mk('select', null, { 'aria-label': 'O que a pessoa pagou' }); fPaga.append(new Option('Cartão', 'cartao'), new Option('Empréstimo', 'emprestimo'));
  const rotPaga = v => v === 'emprestimo' ? 'Empréstimo' : 'Cartão', valPaga = d => /^empr/i.test(String(d || '').trim()) ? 'emprestimo' : 'cartao', wPaga = rotulado('Pagou', fPaga);
  const wPessoa = rotulado('Pessoa', fPessoa); fPessoa.addEventListener('input', () => tirarErro(wPessoa, fPessoa));
  const linhaC = h('div', 'lc-linha'); linhaC.append(wPessoa, wPaga, wDestino, wGuard, wPrev);
  const acoes = h('div', 'lc-acoes'); acoes.append(btnSalvar, btnCancelar);
  // os botões ficam na primeira linha, ao lado do Tipo: os campos de baixo aparecem e somem, e o botão não muda mais de lugar
  const topo = h('div', 'lc-topo'); topo.append(tipos, acoes);
  form.append(topo, linhaA, linhaB, fatura, linhaC, dlCat, dlPes, dlDes);

  const filtros = q('.lc-filtros');
  const fBusca = mk('input', null, { type: 'search', placeholder: 'Buscar…', 'aria-label': 'Buscar lançamentos' });
  const fFTipo = mk('select', null, { 'aria-label': 'Filtrar por tipo' }), fFConta = mk('select', null, { 'aria-label': 'Filtrar por conta' });
  const fFQuem = mk('select', null, { 'aria-label': 'Filtrar por pessoa' });
  [['', 'De todos'], ['meus', 'Só meus'], ['outras', 'De outras pessoas']].forEach(([v, r]) => fFQuem.append(new Option(r, v)));
  filtros.append(fBusca, fFTipo, fFQuem, fFConta);

  const hoje = () => { fData_.value = Financeiro.hojeIso(); };
  const preencherContas = () => {
    const a = fConta.value, b = fFConta.value;
    fConta.replaceChildren(new Option('Sem conta', '')); fFConta.replaceChildren(new Option('Todas as contas', ''));
    Contas.lista().forEach(k => { fConta.append(new Option(k.nome + (k.tipo === 'cartao' ? ' (cartão)' : ''), k.nome)); fFConta.append(new Option(k.nome, k.nome)); });
    fConta.value = Contas.achar(a) ? Contas.achar(a).nome : ''; fFConta.value = Contas.achar(b) ? Contas.achar(b).nome : '';
    ajustarVisiveis();
  };
  fFTipo.append(new Option('Todos os tipos', '')); Financeiro.TIPOS.forEach(([k, r]) => fFTipo.append(new Option(r, k)));
  // cada campo só aparece quando faz sentido; se já tem algo escrito, continua visível (para nada ser apagado sem você ver)
  function mostrar(t, cartao, futuro) {
    const saida = t === 'saida', receb = t === 'recebimento';
    tipos.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tipo === t)));
    wPessoa.hidden = !(saida || t === 'emprestimo' || receb || fPessoa.value.trim());
    wPessoa.querySelector('span').textContent = receb ? 'Quem pagou' : 'Pessoa'; fPessoa.placeholder = receb ? 'Quem te pagou' : 'Só se não for seu';
    wDestino.hidden = !(t === 'aporte' || t === 'transferencia' || fDestino.value.trim());
    // o campo "Pagou" só aparece se a pessoa deve as duas coisas (cartão e empréstimo); com uma só, ela já fica escolhida
    const pp = receb && devidosAgora && fPessoa.value.trim() ? devidosAgora.pessoas.find(x => norm(x.nome) === norm(fPessoa.value)) : null, dois = !!pp && pp.cartao.saldo > 0 && pp.emprestimo.saldo > 0;
    if (pp && !dois && !editando) fPaga.value = pp.cartao.saldo > 0 ? 'cartao' : 'emprestimo';
    wPaga.hidden = !(receb && (dois || (editando && editando.tipo === 'recebimento' && Financeiro.tipoRecebimento(editando) === 'pagamento')));
    wParc.hidden = !(cartao && saida && !editando);
    wGuard.hidden = !(saida && !fPessoa.value.trim() && (cartao || fGuard.value));
    wPrev.hidden = !(futuro && (!cartao || editando));
    wData.querySelector('span').textContent = !cartao || !saida ? 'Data' : editando ? 'Vencimento da fatura' : 'Data da compra';
    let aviso = '';
    if (cartao && saida && !editando && fData_.value) { const v = Contas.parcelas(fConta.value, dataDeIso(fData_.value), 1)[0]; if (v) aviso = 'Cai na fatura que vence em ' + fData.format(v) + '.'; }
    if (receb && devidosAgora && fPessoa.value.trim()) { const p = devidosAgora.pessoas.find(x => norm(x.nome) === norm(fPessoa.value)); aviso = p ? p.nome + ' deve ' + Moeda.formatar(p.saldo) + ' agora' + (p.cartao.saldo > 0 && p.emprestimo.saldo > 0 ? ' (cartão ' + Moeda.formatar(p.cartao.saldo) + ' · empréstimo ' + Moeda.formatar(p.emprestimo.saldo) + ')' : p.emprestimo.saldo > 0 ? ' (empréstimo)' : ' (cartão)') + '.' : 'Ninguém com esse nome te deve nada agora.'; }
    fatura.textContent = aviso; fatura.hidden = !aviso;
    dicaGuard();
  }
  // o formulário fica sempre com a altura do MAIOR caso, para os blocos de baixo não mudarem de lugar ao trocar o tipo ou a conta
  let largura = 0;
  function reservarAltura() {
    if (!form.offsetWidth) return;
    let maior = 0; form.style.minHeight = '';
    const marcado = fGuard.value; fGuard.value = '';                  // mede sempre do mesmo jeito, marcado ou não
    Financeiro.TIPOS.forEach(([t]) => [true, false].forEach(cartao => { mostrar(t, cartao, true); if (cartao && t === 'saida' && !editando) { fatura.textContent = 'Cai na fatura que vence em 00/00.'; fatura.hidden = false; } if (cartao && t === 'saida' && !editando) dGuard.textContent = 'Vale para todas as parcelas. Guardou só algumas? Deixe desmarcado e use “Guardei” em Cartão e pessoas.'; maior = Math.max(maior, form.offsetHeight); }));
    fGuard.value = marcado; form.style.minHeight = maior + 'px';
  }
  // cartão de crédito só serve para Saída: nos outros tipos ele some da lista (menos na edição de uma linha que já usa esse cartão)
  function filtrarContas() {
    const ok = fTipo.value === 'saida';
    [...fConta.options].forEach(o => { o.hidden = o.disabled = !!o.value && Contas.ehCartao(o.value) && !ok && !(editando && norm(editando.conta) === norm(o.value)); });
    const sel = fConta.selectedOptions[0]; if (sel && sel.disabled) fConta.value = '';
  }
  function ajustarVisiveis() {
    fValor.inputMode = fTipo.value === 'aporte' ? 'text' : 'decimal';   // o teclado numérico do celular pode não ter o sinal de menos
    filtrarContas(); reservarAltura();
    mostrar(fTipo.value, Contas.ehCartao(fConta.value), fData_.value > Financeiro.hojeIso());
  }
  // o reajuste espera o próximo quadro da tela: assim não muda o tamanho dentro do aviso e o navegador não reclama ("ResizeObserver loop")
  if (window.ResizeObserver) new ResizeObserver(() => requestAnimationFrame(() => { if (form.offsetWidth !== largura) { largura = form.offsetWidth; ajustarVisiveis(); } })).observe(form);
  fConta.onchange = fPessoa.oninput = fData_.onchange = fGuard.onchange = ajustarVisiveis;
  fValor.addEventListener('input', dicaGuard); fParc.addEventListener('input', dicaGuard);
  const sugestoes = lanc => {
    const un = f => [...new Set(lanc.map(f).filter(Boolean))].slice(0, 60);
    let cats = []; try { cats = (Categorias.financeiro.itens() || []).map(i => i.nome); } catch (e) { /* sem categorias financeiras */ }
    const preenche = (dl, lista) => dl.replaceChildren(...lista.map(v => { const o = h('option'); o.value = v; return o; }));
    preenche(dlCat, [...new Set([...cats, ...un(l => l.categoria)])]); preenche(dlPes, un(l => l.pessoa)); preenche(dlDes, un(l => l.destino));
  };

  /* ---------- dados ---------- */
  const lancamentos = () => { const r = Fontes.registrosEmCache(fonteId()); return r ? Financeiro.normalizar(r.registros) : null; };
  const doPeriodo = lanc => lanc.filter(l => Periodo.contem(l.iso));
  // O gasto conta na data em que reservei o dinheiro (se reservei). A lista segue a mesma regra, para bater com os totais:
  // a linha aparece no período em que conta e, se vence em outro período, ganha o aviso "vence dd/mm";
  // no período em que a compra vence, mas já foi reservada antes, ela fica numa seção à parte, recolhida.
  const reservado = l => !!(l.guardado && !l.pessoa && l.tipo === 'saida');
  const dataGasto = l => reservado(l) ? l.guardado : l.iso;
  const daLista = lanc => lanc.filter(l => Periodo.contem(dataGasto(l)));
  const reservadasFora = lanc => lanc.filter(l => reservado(l) && Periodo.contem(l.iso) && !Periodo.contem(l.guardado));
  const passaFiltro = l => {
    if (filtro.tipo && l.tipo !== filtro.tipo) return false;
    if (filtro.conta && norm(l.conta) !== norm(filtro.conta)) return false;
    if (filtro.quem === 'meus' && l.pessoa && !l.assumido) return false;        // pessoa vazia = é meu (o que assumi também é meu)
    if (filtro.quem === 'outras' && (!l.pessoa || l.assumido)) return false;
    if (filtro.q) { const t = norm([l.descricao, l.categoria, l.conta, l.pessoa, l.destino, l.obs].join(' ')); if (!t.includes(norm(filtro.q))) return false; }
    return true;
  };

  /* ---------- desenho ---------- */
  function totais(lista, todos) {
    const s = Financeiro.somas(lista, todos), alvo = q('.lc-totais'); alvo.replaceChildren();
    const chip = (rot, v, cls, extra) => { const e = h('div', 'lc-chip ' + (cls || '')); e.append(h('span', 'lc-chip-rot', rot), Moeda.valor(v)); if (extra) e.append(h('span', 'lc-chip-extra', extra)); alvo.append(e); };
    chip('Entradas', s.entradas, 'entrada'); chip('Saídas', s.saidas, 'saida', s.previstas ? 'previsto: ' + Moeda.formatar(s.previstas) : '');
    chip('Aporte líquido', s.aportes, 'aporte', [s.aportes < -0.005 && 'retirou mais do que aportou', s.aportesPrevistos && 'previsto: ' + Moeda.formatar(s.aportesPrevistos)].filter(Boolean).join(' · '));
    chip('Saldo', s.saldo, s.saldo < 0 ? 'negativo' : 'entrada'); chip('A receber', s.aReceber, 'receber');
  }
  function linhaDe(l, modo) {                                          // modo 'gasto': na lista do período em que conta; 'fora': na seção das já reservadas
    const prev = Financeiro.previstoAgora(l), el = h('div', 'lc-item' + (prev ? ' previsto' : '') + (l.pessoa && !l.assumido ? ' de-pessoa' : '') + (l.pendente ? ' pendente' : ''));
    const cat = h('span', 'lc-cat'); let ic = '', cor = '';
    try { ic = Categorias.financeiro.icone(l.categoria); cor = Categorias.financeiro.cor(l.categoria) || ''; } catch (e) { /* sem categorias */ }
    const ponto = h('i', 'lc-ponto'); if (cor) ponto.style.background = cor;
    cat.append(ponto, h('span', null, (ic ? ic + ' ' : '') + (l.categoria || Financeiro.rotuloTipo(l.tipo) || '—')));
    const detalhes = [l.conta, l.pessoa && 'de ' + l.pessoa, l.tipo === 'recebimento' ? (l.assumido ? 'assumi ' + l.destino.replace(/^assum\w*\s*/i, '').toLowerCase() : Financeiro.tipoRecebimento(l) === 'convertido' ? 'passou a empréstimo' : l.destino && 'pagou ' + l.destino.toLowerCase()) : l.destino && '→ ' + l.destino, l.pessoa && (l.tipo === 'saida' || l.tipo === 'emprestimo') && !Contas.ehCartao(l.conta) && 'empréstimo', l.parcela && 'parcela ' + l.parcela, reservado(l) && (modo === 'gasto' ? 'vence ' + fData.format(dataDeIso(l.iso)) : 'reservado em ' + fData.format(dataDeIso(l.guardado))), prev && 'previsto', l.recebido && 'recebido', l.pendente === 'enviando' && 'enviando…'].filter(Boolean).join(' · ');
    const desc = h('span', 'lc-desc'); desc.append(h('span', 'lc-desc-t', l.descricao || '(sem descrição)'), h('small', null, detalhes));
    const sinal = l.assumido ? '−' : l.tipo === 'recebimento' ? '+' : l.pessoa ? '' : l.tipo === 'entrada' ? '+' : l.tipo === 'saida' ? '−' : '';
    const val = h('span', 'lc-val ' + (l.assumido ? 'saida' : l.tipo || '')); const v = Moeda.valor(l.valor); if (sinal) v.prepend(sinal + ' '); val.append(v);
    const bt = (txt, titulo, fn, cls) => { const b = h('button', 'mini lc-bt' + (cls ? ' ' + cls : ''), txt); b.type = 'button'; b.title = titulo; b.setAttribute('aria-label', titulo); b.disabled = ocupado || carregando; b.onclick = fn; return b; };
    const ac = h('span', 'lc-ac'); const f = Fontes.obter(fonteId()), grava = f && f.modo === 'auto';
    if (l.pendente === 'enviando') ac.append(h('i', 'lc-gira'));
    if (grava && !l.pendente) {
      if (prev) ac.append(bt('✓', 'Confirmar: já aconteceu', () => mudarRegistro(l, { previsto: false }, 'Confirmando…')));
      if (l.pessoa && !l.recebido && (l.tipo === 'saida' || l.tipo === 'emprestimo') && devidosAgora && devidosAgora.pessoas.some(p => norm(p.nome) === norm(l.pessoa))) ac.append(bt('R$', 'Registrar um recebimento de ' + l.pessoa, () => receberDe(l.pessoa, Contas.ehCartao(l.conta) ? 'cartao' : 'emprestimo')));
      ac.append(bt('✎', 'Editar', () => editar(l)));
      const pedindo = apagando === l.linha;
      ac.append(bt(pedindo ? 'Apagar?' : '✕', pedindo ? 'Confirmar: apagar este lançamento' : 'Apagar', () => apagar(l), pedindo ? 'perigo' : ''));
    }
    el.append(h('span', 'lc-data', fData.format(dataDeIso(modo === 'gasto' && reservado(l) ? l.guardado : l.iso))), cat, desc, val, ac);
    return el;
  }
  function render() {
    q('.lc-titulo').textContent = c().titulo;
    const vazio = q('.lc-vazio'), lista = q('.lc-lista'), id = fonteId(), f = id ? Fontes.obter(id) : null;
    lista.replaceChildren(); lista.classList.remove('fixa'); vazio.replaceChildren(); vazio.hidden = true; form.hidden = true; filtros.hidden = true; q('.lc-totais').replaceChildren();
    q('.lc-msg').textContent = msg || (carregando ? 'Sincronizando com a planilha…' : '');
    if (!id || !f) {
      vazio.hidden = false;
      vazio.append(h('p', null, id ? 'A fonte escolhida não existe mais. Escolha outra no ⚙ ou crie uma nova.' : 'Para começar, crie a fonte dos lançamentos: uma tabela pronta (data, valor, tipo, categoria, conta, pessoa…).'));
      const b = h('button', 'lc-salvar', 'Criar a fonte de lançamentos'); b.type = 'button';
      b.onclick = () => { const ja = Fontes.obter('transacoes'); const nova = ja || Financeiro.criarFonte(); ctx.ajustar({ fonte: nova.id }); msg = ja ? '' : 'Fonte criada. No ⚙ → Fonte de dados, use “Criar aba no Google Sheets” e depois lance o primeiro registro.'; render(); carregar(); };
      vazio.append(b); return;
    }
    const reg = Fontes.registrosEmCache(id);
    if (!reg) { if (!msg) q('.lc-msg').textContent = carregando ? 'Carregando…' : 'Ainda sem dados. Abra a página de novo ou use o ⚙.'; if (f.modo === 'auto') form.hidden = false; return; }
    const faltando = (reg.meta && reg.meta.faltando) || [];
    const lanc = comPendencias(Financeiro.normalizar(reg.registros), reg.em || 0); sugestoes(lanc); devidosAgora = Financeiro.devidos(lanc); mostrar(fTipo.value, Contas.ehCartao(fConta.value), fData_.value > Financeiro.hojeIso());
    if (f.modo === 'auto') form.hidden = false;
    else vazio.hidden = false, vazio.append(h('p', null, 'Esta fonte é “Minha aba”: o site só mostra os lançamentos (para lançar pelo site, use uma fonte Automática).'));
    if (faltando.some(k => k === 'data' || k === 'valor')) { vazio.hidden = false; vazio.append(h('p', null, 'Faltam colunas na aba: ' + faltando.join(', ') + '. Confira os campos no ⚙ → Fonte de dados.')); }
    filtros.hidden = false; lista.classList.add('fixa');
    const doP = daLista(lanc); totais(doPeriodo(Financeiro.porGasto(lanc)), lanc);
    const ord = (a, b, data) => data(a) < data(b) ? 1 : data(a) > data(b) ? -1 : (b.linha == null ? 1e9 : b.linha) - (a.linha == null ? 1e9 : a.linha);
    const vis = doP.filter(passaFiltro).sort((a, b) => ord(a, b, dataGasto)), fora = reservadasFora(lanc).filter(passaFiltro).sort((a, b) => ord(a, b, x => x.iso));
    if (!vis.length) lista.append(h('p', 'lc-nada', doP.length ? 'Nenhum lançamento com esses filtros.' : 'Nenhum lançamento em ' + Periodo.atual().rotulo + '.'));
    vis.slice(0, MAX_LINHAS).forEach(l => lista.append(linhaDe(l, 'gasto')));
    if (vis.length > MAX_LINHAS) lista.append(h('p', 'lc-nada', 'Mostrando ' + MAX_LINHAS + ' de ' + vis.length + ' (use a busca ou o período para ver os outros).'));
    if (fora.length) {
      const det = h('details', 'lc-reservadas'), total = fora.reduce((t, l) => t + l.valor, 0);
      det.append(h('summary', null, 'Já reservado em outro período · ' + fora.length + (fora.length === 1 ? ' item' : ' itens') + ' · ' + Moeda.formatar(total)));
      fora.slice(0, MAX_LINHAS).forEach(l => det.append(linhaDe(l, 'fora')));
      det.open = reservadasAberto; det.addEventListener('toggle', () => { reservadasAberto = det.open; }); lista.append(det);
    }
    btnSalvar.disabled = ocupado; btnSalvar.classList.toggle('enviando', ocupado);
    btnSalvar.textContent = ocupado ? 'Enviando…' : editando ? 'Salvar alterações' : 'Adicionar';
  }

  /* ---------- ler e gravar ---------- */
  async function carregar(forcar, manterMsg) {                      // manterMsg: depois de um erro de gravação, a mensagem do erro não some; devolve se leu
    const id = fonteId(); if (!id) { render(); return false; }
    Financeiro.garantirCampos(id); const antes = msg; carregando = true; render(); let leu = true;
    try { await Fontes.ler(id, { forcar: !!forcar }); msg = manterMsg ? antes : ''; } catch (err) { leu = false; msg = manterMsg ? antes : 'Não consegui ler a fonte: ' + err.message; }
    carregando = false; render(); return leu;
  }
  /* o que ainda não voltou da planilha aparece na hora (novo, editado, apagado) e some quando a leitura posterior à gravação chega */
  function comPendencias(lanc, lidoEm) {
    const fresco = p => p.gravadoEm && lidoEm >= p.gravadoEm;
    pendentes = pendentes.filter(p => !fresco(p));
    [...edicoes].forEach(([k, p]) => { if (fresco(p)) edicoes.delete(k); }); [...apagadas].forEach(([k, p]) => { if (fresco(p)) apagadas.delete(k); });
    return lanc.filter(l => !apagadas.has(l.linha)).map(l => { const e = edicoes.get(l.linha); return e ? Object.assign({}, l, e.campos, { pendente: e.gravadoEm ? 'ok' : 'enviando' }) : l; }).concat(pendentes);
  }
  function mudarRegistro(l, campos, texto) {
    const ent = { campos, gravadoEm: 0 }; edicoes.set(l.linha, ent);
    executar(texto, async () => { await Fontes.atualizar(fonteId(), l.linha, campos, COM); ent.gravadoEm = Date.now(); }, () => edicoes.delete(l.linha));
  }
  const erroTxt = err => err && err.tipo === 'rede' || /internet|conexão/i.test((err && err.message) || '') ? 'Sem conexão: nada foi gravado. Tente de novo quando voltar.' : (err && err.message) || 'erro desconhecido';
  async function executar(texto, trabalho, aoErro) {                // aoErro(err): desfaz o que foi mostrado antes da hora (linha nova, edição, campos limpos)
    if (ocupado) return;
    ocupado = true; msg = texto; render(); let ok = true;
    try { await trabalho(); msg = ''; } catch (err) { ok = false; if (aoErro) aoErro(err); msg = erroTxt(err); }
    ocupado = false; render();
    const leu = await carregar(true, !ok);                           // sempre relê (com erro, parte pode ter sido gravada) sem apagar o aviso
    if (leu) { pendentes = pendentes.filter(p => !p.gravadoEm); [...edicoes].forEach(([k, p]) => { if (p.gravadoEm) edicoes.delete(k); }); [...apagadas].forEach(([k, p]) => { if (p.gravadoEm) apagadas.delete(k); }); render(); }
  }
  const lerForm = () => {
    const valor = Financeiro.paraNumero(fValor.value), erros = [];
    const retirada = fTipo.value === 'aporte' && valor < 0;            // retirada de investimento: aporte com valor negativo
    if (!(valor > 0) && !retirada) erros.push([wValor, fValor, !fValor.value.trim() ? 'Informe o valor' : fTipo.value === 'aporte' ? 'O valor não pode ser zero' : 'O valor precisa ser maior que zero']);
    if (!fData_.value) erros.push([wData, fData_, 'Informe a data']);
    if (fTipo.value === 'recebimento' && !fPessoa.value.trim()) erros.push([wPessoa, fPessoa, 'Informe quem pagou']);
    limparErros();
    if (erros.length) { erros.forEach(([w, el, t]) => erroEm(w, el, t)); erros[0][1].focus(); throw new Error('Preencha o que está em vermelho para continuar.'); }
    return { valor, iso: fData_.value, descricao: fDesc.value.trim(), tipo: fTipo.value, categoria: fCat.value.trim(), conta: fConta.value, pessoa: wPessoa.hidden ? '' : fPessoa.value.trim(), destino: fTipo.value === 'recebimento' ? (editando && editando.tipo === 'recebimento' && Financeiro.tipoRecebimento(editando) !== 'pagamento' ? editando.destino : rotPaga(fPaga.value)) : wDestino.hidden ? '' : fDestino.value.trim(), previsto: !wPrev.hidden && fPrev.checked, parcelas: fParc.value, guardado: wGuard.hidden ? '' : fGuard.value };
  };
  // depois de enviar, TODOS os campos voltam ao começo; se der erro, o que foi digitado volta para a tela
  function limparForm() {
    fGuard.value = ''; fValor.value = ''; fDesc.value = ''; fCat.value = ''; fPessoa.value = ''; fDestino.value = ''; fPaga.value = 'cartao'; fParc.value = '1'; fPrev.checked = false; fTipo.value = 'saida'; fConta.value = '';
    hoje(); limparErros(); ajustarVisiveis();
  }
  function restaurarForm(f) {
    fGuard.value = f.guardado; fValor.value = fNum.format(f.valor); fDesc.value = f.descricao; fCat.value = f.categoria; fPessoa.value = f.pessoa; fDestino.value = f.tipo === 'recebimento' ? '' : f.destino; fPaga.value = valPaga(f.destino); fTipo.value = f.tipo; fData_.value = f.iso;
    fConta.value = Contas.achar(f.conta) ? Contas.achar(f.conta).nome : ''; fPrev.checked = f.previsto; fParc.value = String(f.parcelas || 1); ajustarVisiveis();
  }
  const limpar = o => { const r = {}; Object.entries(o).forEach(([k, v]) => { if (v !== '' && v !== false && v != null) r[k] = v; }); return r; };

  function salvar() {
    if (ocupado) return;
    let f; try { f = lerForm(); } catch (err) { msg = err.message; return render(); }
    if (editando) {                                                  // a linha mostra a mudança na hora; se der erro, volta a edição com o que foi digitado
      const l = editando, ent = { campos: { iso: f.iso, descricao: f.descricao, valor: f.valor, tipo: f.tipo, categoria: f.categoria, conta: f.conta, pessoa: f.pessoa, destino: f.destino, previsto: f.previsto, guardado: f.guardado }, gravadoEm: 0 };
      edicoes.set(l.linha, ent); cancelar();
      return executar('Salvando…', async () => {
        await Fontes.atualizar(fonteId(), l.linha, { data: f.iso, descricao: f.descricao, valor: f.valor, tipo: Financeiro.rotuloTipo(f.tipo), categoria: f.categoria, conta: f.conta, pessoa: f.pessoa, destino: f.destino, previsto: f.previsto, guardado: f.guardado }, COM);
        ent.gravadoEm = Date.now();
      }, () => { edicoes.delete(l.linha); editar(l); restaurarForm(f); });
    }
    const n = Math.max(1, Math.min(60, Math.floor(Number(f.parcelas)) || 1)), cartao = f.tipo === 'saida' && Contas.ehCartao(f.conta);
    const datas = cartao ? Contas.parcelas(f.conta, dataDeIso(f.iso), n) : [dataDeIso(f.iso)], total = datas.length;
    const centavos = Math.round(f.valor * 100), parte = Math.floor(centavos / total);
    const itens = datas.map((d, i) => {
      const venc = isoDe(d), valor = (i === total - 1 ? centavos - parte * (total - 1) : parte) / 100, parcela = total > 1 ? (i + 1) + '/' + total : '', previsto = f.previsto || (cartao && venc > Financeiro.hojeIso());
      const reg = limpar({ data: venc, descricao: f.descricao, valor, tipo: Financeiro.rotuloTipo(f.tipo), categoria: f.categoria, conta: f.conta, pessoa: f.pessoa, destino: f.destino, compra: cartao ? f.iso : '', parcela, previsto, guardado: f.guardado });
      const nova = { linha: null, iso: venc, descricao: f.descricao, valor, tipo: f.tipo, categoria: f.categoria, conta: f.conta, pessoa: f.pessoa, destino: f.destino, compra: cartao ? f.iso : '', parcela, previsto, recebido: false, obs: '', guardado: f.guardado, pendente: 'enviando', gravadoEm: 0 };
      return { reg, nova };
    });
    itens.forEach(x => pendentes.push(x.nova));                       // aparece na lista na hora, com "enviando…"
    limparForm(); fValor.focus();                                    // e os campos já ficam livres para o próximo
    executar(total > 1 ? 'Enviando parcela 1 de ' + total + '…' : 'Enviando…', async () => {
      for (let i = 0; i < total; i++) {
        if (total > 1) { msg = 'Enviando parcela ' + (i + 1) + ' de ' + total + '…'; render(); }
        try { await Fontes.gravar(fonteId(), itens[i].reg, COM); }
        catch (err) {
          const falhas = itens.slice(i).map(x => x.nova); pendentes = pendentes.filter(p => !falhas.includes(p));
          const e = new Error((i ? 'Gravei ' + i + ' de ' + total + ' parcelas; parou na ' + (i + 1) + ': ' : '') + erroTxt(err)); e.parcial = i > 0; throw e;
        }
        itens[i].nova.pendente = 'ok'; itens[i].nova.gravadoEm = Date.now(); render();
      }
    }, err => { if (!err.parcial) restaurarForm(f); });
  }
  function editar(l) {
    editando = l; apagando = null;
    fGuard.value = l.guardado || ''; fData_.value = l.iso; fValor.value = fNum.format(l.valor); fDesc.value = l.descricao; fTipo.value = l.tipo || 'saida'; fCat.value = l.categoria;
    preencherContas(); fConta.value = Contas.achar(l.conta) ? Contas.achar(l.conta).nome : ''; fPessoa.value = l.pessoa; fDestino.value = l.tipo === 'recebimento' ? '' : l.destino; fPaga.value = valPaga(l.destino); fPrev.checked = l.previsto;
    btnSalvar.textContent = 'Salvar alterações'; btnCancelar.hidden = false; ajustarVisiveis(); msg = ''; render();
    form.hidden = false; try { form.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* sem rolagem suave */ } fValor.focus();
  }
  // abre o formulário como Recebimento, com a pessoa e o que ela deve (dá para trocar o valor se ela pagar só uma parte)
  function receberDe(pessoa, origem) {
    if (editando) cancelar();
    const p = devidosAgora && devidosAgora.pessoas.find(x => norm(x.nome) === norm(pessoa));
    fTipo.value = 'recebimento'; fPessoa.value = p ? p.nome : pessoa; const parte = p && (origem === 'emprestimo' ? p.emprestimo : p.cartao); fPaga.value = origem || (p && !(p.cartao.saldo > 0) ? 'emprestimo' : 'cartao');
    fValor.value = parte && parte.saldo > 0 ? fNum.format(parte.saldo) : p ? fNum.format(p.saldo) : ''; hoje(); limparErros(); ajustarVisiveis();
    form.hidden = false; try { form.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* sem rolagem suave */ } fValor.focus(); fValor.select();
  }
  function cancelar() {
    editando = null; btnCancelar.hidden = true; limparForm(); render();
  }
  function apagar(l) {
    if (apagando !== l.linha) { apagando = l.linha; clearTimeout(timerApagar); timerApagar = setTimeout(() => { apagando = null; render(); }, 4000); return render(); }
    apagando = null; clearTimeout(timerApagar);
    const conferir = {}; if (l.tipo) conferir.tipo = Financeiro.rotuloTipo(l.tipo); if (l.descricao) conferir.descricao = l.descricao;     // o script só apaga se a linha ainda mostrar isto
    const ent = { gravadoEm: 0 }; apagadas.set(l.linha, ent);                                      // a linha some na hora; se der erro, volta
    executar('Apagando…', async () => { await Fontes.excluirRegistro(fonteId(), l.linha, conferir, COM); ent.gravadoEm = Date.now(); }, () => apagadas.delete(l.linha));
  }

  btnSalvar.onclick = salvar; btnCancelar.onclick = cancelar;
  [fValor, fDesc, fCat, fPessoa, fDestino, fParc].forEach(e => e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); salvar(); } }));
  fBusca.oninput = () => { filtro.q = fBusca.value; render(); };
  fFTipo.onchange = () => { filtro.tipo = fFTipo.value; render(); }; fFQuem.onchange = () => { filtro.quem = fFQuem.value; render(); }; fFConta.onchange = () => { filtro.conta = fFConta.value; render(); };

  /* ---------- ⚙ ---------- */
  const mudar = (chave, valor) => { ctx.ajustar({ [chave]: valor }); render(); Painel.titulo(c().titulo); };
  const CAMPOS = [
    { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    FontesUI.campo({ valor: () => fonteId(), get eu() { return c().titulo; }, nenhuma: 'Nenhuma (escolha uma)', aoEscolher: id => { ctx.ajustar({ fonte: id }); msg = ''; Painel.atualizar(); carregar(); } })
  ];
  q('.lc-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Lançamentos · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: c, aoMudar: mudar });

  document.addEventListener('periodo-mudou', () => { if (raiz.isConnected) render(); });
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && fonteId() && ev.detail && ev.detail.id === fonteId()) render(); });
  document.addEventListener('fontes-mudou', () => { if (!raiz.isConnected) return; render(); if (fonteId() && !Fontes.registrosEmCache(fonteId()) && !carregando) carregar(); });
  document.addEventListener('contas-mudou', () => { if (raiz.isConnected) preencherContas(); });
  document.addEventListener('moeda-mudou', atualizarPre);
  ['moeda-mudou', 'valores-ocultos', 'categorias-mudou'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));

  hoje(); preencherContas();
  return {
    raiz,
    iniciar() { render(); if (fonteId() && ctx.visivel()) carregar(); },
    aparecer() { if (fonteId()) carregar(); else render(); }
  };
});