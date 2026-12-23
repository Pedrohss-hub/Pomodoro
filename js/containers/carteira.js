/* Contêiner "Carteira de ativos": suas posições (ações, fundos, renda fixa…) com o resultado de cada uma.
   Colunas: Ativo, Qnt, Preço médio, Preço (a última cotação), Var % (preço contra o médio), Atual (qnt × preço), Var (em dinheiro) e "Fixa" (quanto esse dinheiro
   renderia na renda fixa, pela taxa de referência de Configurações: ver js/core/invest.js). Linha Total no fim; ativos zerados ficam apagados (ou escondidos).
   Resultado em texto e cor (▲ verde, ▼ vermelho). Renda fixa e afins entram só com o SALDO atual (que você digita) e, se houver, os aportes (lançamentos de dinheiro para uma conta de investimento com o nome do ativo).
   Botão "Atualizar cotações": pede ao Apps Script (ação 'cotacoes', script v-generico-4 ou mais novo) o preço atual de cada ativo com quantidade e grava na linha do ativo.
   Preço manual sempre possível (editar o ativo). Sem internet fica o último preço, com a data.
   Renda fixa com "% do CDI" preenchido rende sozinha a partir de "Atualizado em" (CDI do Banco Central; valor bruto, sem imposto).
   Botão "Comprar": soma ao ativo (ou cria), recalcula o preço médio e, se quiser, lança no Diário (conta de dinheiro → conta de investimento).
   Com a chave do provedor neste aparelho, as cotações são buscadas sozinhas uma vez por dia ao abrir.
   Configuração: { titulo, fonte: 'posicoes', lancamentos: id da fonte dos lançamentos (vazio = a fonte "transacoes", se existir), zerados: false, classe: '' }.
   Grava só em fonte Automática. Criado pela tela com "+ Contêiner". Estilo: css/invest.css (iv-*). Carregue depois de invest.js e lancamentos.js. */
Containers.registrar('carteira', ctx => {
  const h = Util.h, PADRAO = { titulo: 'Carteira de ativos', fonte: '', lancamentos: '', zerados: false, classe: '' };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  const fonteId = () => c().fonte || (Fontes.obter('posicoes') ? 'posicoes' : '');
  let msg = '', ocupado = false, editando = null, apagando = null, timer = 0, carregando = false, abrirForm = false, abrirCompra = false, jaCotou = false;
  const fQtd = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 }), fPct = new Intl.NumberFormat(undefined, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fData = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const dataDe = iso => { const [a, m, d] = iso.split('-').map(Number); return fData.format(new Date(a, m - 1, d)); };
  const raiz = h('section', 'box iv-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="iv-titulo"></h2><div class="acoes-topo"><button type="button" class="mini iv-engrenagem" title="Configurar a carteira" aria-label="Configurar a carteira">⚙</button></div></div>
    <div class="iv-vazio" hidden></div>
    <div class="iv-chips lc-totais"></div>
    <div class="iv-barra" hidden></div>
    <div class="iv-form" hidden></div>
    <div class="iv-form iv-compra" hidden></div>
    <p class="iv-msg" aria-live="polite"></p>
    <div class="iv-rolagem"><table class="iv-tabela"></table></div>`;
  const q = s => raiz.querySelector(s);

  /* formulário do ativo */
  const campo = (rot, el) => { const l = h('label', 'lc-campo'); l.append(h('span', null, rot), el); return l; };
  const inp = (rot, ph, extra) => { const i = h('input'); i.type = 'text'; i.placeholder = ph || ''; i.setAttribute('aria-label', rot); if (extra) Object.assign(i, extra); return i; };
  const fAtivo = inp('Ativo', 'Ex.: ITUB4'), fClasse = inp('Classe', 'Ex.: Ações'), fQtdI = inp('Quantidade', '0', { inputMode: 'decimal' }), fPm = inp('Preço médio', '0,00', { inputMode: 'decimal' }), fPreco = inp('Preço atual', '0,00', { inputMode: 'decimal' }), fSaldo = inp('Saldo atual', 'Só renda fixa', { inputMode: 'decimal' });
  const fCdi = inp('% do CDI', 'Ex.: 100', { inputMode: 'decimal' });
  const dlClasse = h('datalist'); dlClasse.id = 'iv-cl-' + ctx.id.replace(/[^a-z0-9]/gi, ''); fClasse.setAttribute('list', dlClasse.id);
  const bSalvar = h('button', 'lc-salvar', 'Adicionar ativo'), bCancelar = h('button', 'mini', 'Cancelar'); bSalvar.type = bCancelar.type = 'button'; bCancelar.hidden = true;
  const form = q('.iv-form'), l1 = h('div', 'lc-linha'), l2 = h('div', 'lc-linha'), ac = h('div', 'lc-acoes');
  l1.append(campo('Ativo', fAtivo), campo('Classe', fClasse), campo('Quantidade', fQtdI)); l2.append(campo('Preço médio', fPm), campo('Preço atual', fPreco), campo('Saldo atual (renda fixa)', fSaldo), campo('% do CDI (renda fixa)', fCdi)); ac.append(bSalvar, bCancelar);
  form.append(l1, l2, ac, dlClasse);

  /* formulário de compra */
  const cAtivo = inp('Ativo comprado', 'Ex.: ITUB4'), cClasse = inp('Classe da compra', 'Ex.: Ações'), cQtd = inp('Quantidade comprada', '0', { inputMode: 'decimal' }), cPreco = inp('Preço pago por unidade', '0,00', { inputMode: 'decimal' });
  const cData = inp('Data da compra'); cData.type = 'date';
  const escolha = rot => { const s = h('select'); s.setAttribute('aria-label', rot); return s; };
  const cDe = escolha('Saiu da conta'), cPara = escolha('Entrou na conta');
  const dlAtivo = h('datalist'); dlAtivo.id = dlClasse.id + 'a'; cAtivo.setAttribute('list', dlAtivo.id); cClasse.setAttribute('list', dlClasse.id);
  const bComprar = h('button', 'lc-salvar', 'Registrar compra'), bFechar = h('button', 'mini', 'Cancelar'); bComprar.type = bFechar.type = 'button';
  const compra = q('.iv-compra'), m1 = h('div', 'lc-linha'), m2 = h('div', 'lc-linha'), mac = h('div', 'lc-acoes');
  m1.append(campo('Ativo', cAtivo), campo('Classe', cClasse), campo('Quantidade', cQtd), campo('Preço por unidade', cPreco)); m2.append(campo('Data', cData), campo('Saiu de', cDe), campo('Para', cPara)); mac.append(bComprar, bFechar);
  compra.append(m1, m2, mac, dlAtivo);
  // as contas vêm do seu Diário (grupos "Dinheiro" e "Investimento"): nenhum nome é fixo
  function encherContas(sel, grupo, guardada) {
    const m = Financeiro.emCache(), nomes = ((m && m.contas) || []).filter(k => k.tipo === 'Ativo' && k.grupo === grupo && k.ativa).map(k => k.nome);
    const antes = sel.value || guardada || nomes[0] || '';
    sel.replaceChildren(...nomes.concat('').map(n => { const o = h('option', null, n || 'Não lançar no Diário'); o.value = n; return o; })); sel.value = nomes.includes(antes) ? antes : '';
  }
  function abrirCompraForm() {
    abrirCompra = true; abrirForm = false; editando = null;
    [cAtivo, cClasse, cQtd, cPreco].forEach(e => { e.value = ''; }); cData.value = Financeiro.hojeIso(); cDe.value = cPara.value = ''; render(); cAtivo.focus();
  }
  function comprar() {
    const ativo = cAtivo.value.trim().toUpperCase(), n = numOu(cQtd.value), p = numOu(cPreco.value), data = cData.value, de = cDe.value, para = cPara.value;
    if (!ativo || !(n > 0) || !(p > 0) || !data) { msg = 'Informe ativo, quantidade, preço e data.'; return render(); }
    if (!de !== !para) { msg = 'Escolha as duas contas, ou “Não lançar no Diário” nas duas.'; return render(); }
    const d = dados(); if (!d) return;
    const atual = d.itens.find(i => i.ativo.toUpperCase() === ativo);
    if (atual && atual.quantidade == null && atual.saldo != null) { msg = atual.ativo + ' é de saldo (renda fixa): edite o saldo com ✎.'; return render(); }
    ctx.ajustar({ contaDe: de, contaPara: para });
    executar('Registrando compra…', async () => {
      if (atual) {
        const q0 = atual.quantidade || 0, pm0 = atual.precoMedio != null ? atual.precoMedio : p;
        await Fontes.atualizar(fonteId(), atual.linha, { quantidade: Math.round((q0 + n) * 1e6) / 1e6, precoMedio: Math.round((q0 * pm0 + n * p) / (q0 + n) * 1e6) / 1e6 });
      } else {
        const reg = { ativo, quantidade: n, precoMedio: p }; if (cClasse.value.trim()) reg.classe = cClasse.value.trim();
        await Fontes.gravar(fonteId(), reg);
      }
      if (de && para) Financeiro.enviar([{ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), data, descricao: 'Compra ' + ativo, valor: Math.round(n * p * 100) / 100, de, para }]);
      abrirCompra = false; jaCotou = false;
      return 'Compra registrada.';
    });
  }
  bComprar.onclick = comprar; bFechar.onclick = () => { abrirCompra = false; render(); };

  const dados = () => { const r = Fontes.registrosEmCache(fonteId()); if (!r) return null; const l = Financeiro.emCache();
    return Invest.carteira(r.registros, l, { taxa: Invest.config().taxa }); };
  const sinal = (v, fmt) => v == null ? '–' : (v > 0 ? '▲ ' : v < 0 ? '▼ ' : '') + fmt(Math.abs(v));
  const corVar = v => v == null || v === 0 ? '' : v > 0 ? 'sobe' : 'desce';

  function render() {
    q('.iv-titulo').textContent = c().titulo;
    const vazio = q('.iv-vazio'), chips = q('.iv-chips'), tab = q('.iv-tabela'), barra = q('.iv-barra'); vazio.replaceChildren(); chips.replaceChildren(); tab.replaceChildren(); barra.replaceChildren(); vazio.hidden = true; barra.hidden = true; form.hidden = true; compra.hidden = true;
    q('.iv-msg').textContent = msg;
    const id = fonteId(), f = id ? Fontes.obter(id) : null;
    if (!id || !f) {
      vazio.hidden = false; vazio.append(h('p', null, id ? 'A fonte escolhida não existe mais. Escolha outra no ⚙.' : 'Para começar, crie as fontes dos investimentos (posições e metas). Depois, no ⚙ → Fonte de dados, use “Criar aba no Google Sheets”.'));
      const b = h('button', 'lc-salvar', 'Criar as fontes dos investimentos'); b.type = 'button';
      b.onclick = () => { const fs = Invest.criarFontes(); ctx.ajustar({ fonte: fs.posicoes.id }); msg = 'Fontes criadas. No ⚙ → Fonte de dados, crie as abas no Google Sheets.'; render(); carregar(); }; vazio.append(b); return;
    }
    if (f.modo === 'auto') { form.hidden = !abrirForm; compra.hidden = !abrirCompra; } else { vazio.hidden = false; vazio.append(h('p', null, 'Fonte “Minha aba”: só leitura. Para lançar pelo site, use uma fonte Automática.')); }
    const d = dados(); if (!d) { q('.iv-msg').textContent = msg || (carregando ? 'Carregando…' : 'Ainda sem dados.'); return; }
    const chip = (rot, v, cls, extra) => { const e = h('div', 'lc-chip ' + (cls || '')); e.append(h('span', 'lc-chip-rot', rot), v); if (extra) e.append(h('span', 'lc-chip-extra', extra)); chips.append(e); };
    const t = d.total;
    chip('Patrimônio', Moeda.valor(t.atual), ''); chip('Investido', Moeda.valor(t.investido), '');
    chip('Resultado', Moeda.valor(t.resultado, { sinal: true }), t.resultado < 0 ? 'negativo' : 'entrada', t.resultadoPct == null ? '' : (t.resultado >= 0 ? '▲ ' : '▼ ') + fPct.format(Math.abs(t.resultadoPct)));
    if (t.fixa != null) chip('Na renda fixa (referência)', Moeda.valor(t.fixa), '', 'taxa de ' + Invest.config().taxa + '% ao ano');
    barra.hidden = false;
    const classes = [...new Set(d.itens.map(i => i.classe).filter(Boolean))].sort();
    dlClasse.replaceChildren(...classes.map(x => { const o = h('option'); o.value = x; return o; }));
    const pill = (txt, valor) => { const b = h('button', 'iv-pill' + (c().classe === valor ? ' ativa' : ''), txt); b.type = 'button'; b.setAttribute('aria-pressed', String(c().classe === valor)); b.onclick = () => { ctx.ajustar({ classe: valor }); render(); }; return b; };
    const pills = h('div', 'iv-pills'); pills.append(pill('Todas', '')); classes.forEach(x => pills.append(pill(x, x)));
    const zer = h('label', 'iv-zer'), zc = h('input'); zc.type = 'checkbox'; zc.checked = !!c().zerados; zc.onchange = () => { ctx.ajustar({ zerados: zc.checked }); render(); }; zer.append(zc, h('span', null, 'Mostrar zerados'));
    const bCot = h('button', 'mini iv-cot', '↻ Atualizar cotações'); bCot.type = 'button'; bCot.disabled = ocupado || f.modo !== 'auto'; bCot.onclick = cotacoes;
    const bNovo = h('button', 'mini', '+ Ativo'); bNovo.type = 'button'; bNovo.onclick = () => { editando = null; limparForm(); abrirForm = true; abrirCompra = false; render(); fAtivo.focus(); };
    const ult = d.itens.map(i => i.atualizado).filter(Boolean).sort().pop();
    const bCompra = h('button', 'mini', '+ Comprar'); bCompra.type = 'button'; bCompra.disabled = ocupado || f.modo !== 'auto'; bCompra.onclick = abrirCompraForm;
    dlAtivo.replaceChildren(...d.itens.filter(i => i.quantidade != null).map(i => { const o = h('option'); o.value = i.ativo; return o; }));
    encherContas(cDe, 'Dinheiro', c().contaDe); encherContas(cPara, 'Investimento', c().contaPara);
    barra.append(pills, zer, h('span', 'iv-ult', ult ? 'Atualizado em ' + dataDe(ult) : ''), bCot, bCompra, bNovo);
    // tabela
    const cab = ['Ativo', 'Qnt', 'Preço médio', 'Preço', 'Var %', 'Atual', 'Var', 'Fixa', ''];
    const thead = h('thead'), trh = h('tr'); cab.forEach((x, i) => { const th = h('th', i > 0 && i < 8 ? 'num' : '', x); th.scope = 'col'; trh.append(th); }); thead.append(trh); tab.append(thead);
    const corpo = h('tbody'); const vis = d.itens.filter(i => (c().zerados || !i.zerado) && (!c().classe || i.classe === c().classe));
    vis.forEach(i => {
      const tr = h('tr', i.zerado ? 'zerado' : ''), td = (txt, cls) => { const e = h('td', cls || '', txt); return e; }, mo = (v, o) => { const e = h('td', 'num'); if (v == null) e.textContent = '–'; else e.append(Moeda.valor(v, o)); return e; };
      const nome = h('td', 'ativo'); nome.append(h('strong', null, i.ativo)); const det = [i.classe, i.cdi > 0 && i.saldo != null && i.quantidade == null ? i.cdi + '% do CDI' : ''].filter(Boolean).join(' · '); if (det) nome.append(h('small', null, det)); tr.append(nome);
      tr.append(td(i.quantidade == null ? '–' : fQtd.format(i.quantidade), 'num'), mo(i.precoMedio), mo(i.preco));
      tr.append(td(i.resultadoPct == null ? '–' : sinal(i.resultadoPct, v => fPct.format(v)), 'num ' + corVar(i.resultado)), mo(i.atual));
      const rv = h('td', 'num ' + corVar(i.resultado)); if (i.resultado == null) rv.textContent = '–'; else { rv.append(i.resultado > 0 ? '▲ ' : i.resultado < 0 ? '▼ ' : '', Moeda.valor(Math.abs(i.resultado))); } tr.append(rv, mo(i.fixa));
      const acoes = h('td', 'acoes'); if (f.modo === 'auto') {
        const bt = (t, ti, fn, cls) => { const b = h('button', 'mini' + (cls ? ' ' + cls : ''), t); b.type = 'button'; b.title = b.ariaLabel = ti; b.disabled = ocupado; b.onclick = fn; return b; };
        const pede = apagando === i.linha; acoes.append(bt('✎', 'Editar ' + i.ativo, () => editar(i)), bt(pede ? 'Apagar?' : '✕', pede ? 'Confirmar: apagar ' + i.ativo : 'Apagar ' + i.ativo, () => apagar(i), pede ? 'perigo' : ''));
      } tr.append(acoes); corpo.append(tr);
    });
    if (!vis.length) { const tr = h('tr'), td = h('td'); td.colSpan = 9; td.className = 'nada'; td.textContent = d.itens.length ? 'Nenhum ativo com esse filtro.' : 'Nenhum ativo ainda. Use “+ Ativo”.'; tr.append(td); corpo.append(tr); }
    tab.append(corpo);
    const rod = h('tfoot'), tr = h('tr'), mo = (v) => { const e = h('td', 'num'); if (v == null) e.textContent = '–'; else e.append(Moeda.valor(v)); return e; };
    const somaQ = vis.reduce((s, i) => s + (i.quantidade || 0), 0);
    const vv = vis.filter(i => !i.zerado), tAt = vv.reduce((s, i) => s + (i.atual || 0), 0), comInv = vv.filter(i => i.investido != null && i.atual != null), tInv = comInv.reduce((s, i) => s + i.investido, 0), tRes = comInv.reduce((s, i) => s + i.resultado, 0), tFx = vv.some(i => i.fixa != null) ? vv.reduce((s, i) => s + (i.fixa || 0), 0) : null;
    tr.append(h('th', null, 'Total'), h('td', 'num', somaQ ? fQtd.format(somaQ) : '–'), mo(tInv || null), h('td', 'num', ''), h('td', 'num ' + corVar(tRes), tInv ? sinal(tRes / tInv, v => fPct.format(v)) : '–'), mo(tAt));
    const rv = h('td', 'num ' + corVar(tRes)); if (tInv) rv.append(tRes > 0 ? '▲ ' : tRes < 0 ? '▼ ' : '', Moeda.valor(Math.abs(tRes))); else rv.textContent = '–'; tr.append(rv, mo(tFx), h('td')); rod.append(tr); tab.append(rod);
    bSalvar.disabled = ocupado;
  }
  const erroTxt = e => /internet|conexão/i.test((e && e.message) || '') ? 'Sem conexão: nada foi alterado.' : (e && e.message) || 'erro desconhecido';
  async function carregar(forcar) {
    const id = fonteId(); if (!id) return render(); colunaCdi(); carregando = true; render();
    try { await Fontes.ler(id, { forcar: !!forcar }); await Financeiro.ler(false); msg = ''; } catch (err) { msg = 'Não consegui ler: ' + erroTxt(err); }
    carregando = false; render(); await automatico();
  }
  // fonte criada antes da coluna "% do CDI": acrescenta o campo (opcional: a aba sem a coluna continua valendo)
  function colunaCdi() {
    const f = Fontes.obter(fonteId()); if (!f || f.modo !== 'auto' || !f.campos.some(k => k.chave === 'saldo') || f.campos.some(k => k.chave === 'cdi')) return;
    Fontes.ajustar(f.id, { campos: f.campos.concat(Invest.CAMPOS_POSICOES.filter(k => k.chave === 'cdi').map(k => Object.assign({}, k))) });
  }
  async function automatico() {
    const d = dados(); if (!d) return; const hoje = Financeiro.hojeIso();
    const desde = d.itens.filter(i => i.cdi > 0 && i.saldo != null && i.atualizado && i.atualizado < hoje).map(i => i.atualizado).sort()[0];
    if (desde) { try { await Invest.atualizarCdi(desde, hoje); Util.avisar('invest-mudou'); } catch (e) { msg = 'Não consegui buscar o CDI: mostrando o último saldo.'; render(); } }
    const f = Fontes.obter(fonteId());
    if (!jaCotou && f && f.modo === 'auto' && Invest.chave() && d.itens.some(i => i.quantidade > 0 && i.atualizado !== hoje)) { jaCotou = true; await cotacoes(); }
  }
  async function executar(texto, trabalho) {                          // o trabalho pode devolver um texto: ele vira o aviso final
    if (ocupado) return; ocupado = true; msg = texto; render();
    let final = ''; try { const r = await trabalho(); final = typeof r === 'string' ? r : ''; } catch (err) { final = erroTxt(err); }
    msg = final; ocupado = false; render();
    try { await Fontes.ler(fonteId(), { forcar: true }); } catch (e) { /* relê na próxima */ }
    render();
  }
  const numOu = v => { const t = String(v).trim(); if (t === '') return ''; const n = Invest.paraNumero(t); return Number.isFinite(n) ? n : NaN; };
  function limparForm() { [fAtivo, fClasse, fQtdI, fPm, fPreco, fSaldo, fCdi].forEach(e => { e.value = ''; }); bSalvar.textContent = 'Adicionar ativo'; bCancelar.hidden = true; }
  function editar(i) { editando = i; fAtivo.value = i.ativo; fClasse.value = i.classe; fQtdI.value = i.quantidade == null ? '' : String(i.quantidade).replace('.', ','); fPm.value = i.precoMedio == null ? '' : String(i.precoMedio).replace('.', ','); fPreco.value = i.preco == null ? '' : String(i.preco).replace('.', ','); fSaldo.value = i.saldo == null ? '' : String(i.saldo).replace('.', ','); fCdi.value = i.cdi == null ? '' : String(i.cdi).replace('.', ','); abrirCompra = false; bSalvar.textContent = 'Salvar alterações'; bCancelar.hidden = false; abrirForm = true; render(); fAtivo.focus(); }
  function salvar() {
    const ativo = fAtivo.value.trim(); if (!ativo) { msg = 'Informe o ativo.'; return render(); }
    const v = { ativo, classe: fClasse.value.trim(), quantidade: numOu(fQtdI.value), precoMedio: numOu(fPm.value), preco: numOu(fPreco.value), saldo: numOu(fSaldo.value), cdi: numOu(fCdi.value) };
    if (Object.values(v).some(x => typeof x === 'number' && Number.isNaN(x))) { msg = 'Confira os números: use só dígitos, vírgula ou ponto.'; return render(); }
    const hoje = Financeiro.hojeIso(), tocouPreco = v.preco !== '' && (!editando || Number(editando.preco) !== v.preco); const tocouSaldo = v.saldo !== '' && (!editando || Number(editando.saldo) !== v.saldo || (v.cdi !== '' && !editando.cdi)); if (tocouPreco || tocouSaldo) v.atualizado = hoje;
    const e = editando;
    executar('Salvando…', async () => { if (e) await Fontes.atualizar(fonteId(), e.linha, v); else { const reg = {}; Object.entries(v).forEach(([k, x]) => { if (x !== '') reg[k] = x; }); await Fontes.gravar(fonteId(), reg); } editando = null; abrirForm = false; limparForm(); });
  }
  function apagar(i) {
    if (apagando !== i.linha) { apagando = i.linha; clearTimeout(timer); timer = setTimeout(() => { apagando = null; render(); }, 4000); return render(); }
    apagando = null; clearTimeout(timer); executar('Apagando…', () => Fontes.excluirRegistro(fonteId(), i.linha, { ativo: i.ativo }));
  }
  async function cotacoes() {
    const d = dados(); if (!d) return;
    const alvo = d.itens.filter(i => i.quantidade > 0 && i.linha != null); if (!alvo.length) { msg = 'Nenhum ativo com quantidade para consultar.'; return render(); }
    executar('Consultando cotações…', async () => {
      Util.exigirInternet();
      const r = await Sheets.chamar('cotacoes', { provedor: 'brapi', tickers: alvo.map(i => i.ativo), chave: Invest.chave() });
      if (!r || !r.ok) throw new Error(/desconhecida/i.test((r && r.erro) || '') ? 'O script da planilha é antigo: cole o apps-script.gs novo (v-generico-4) e publique uma nova versão da implantação.' : (r && r.erro) || 'a planilha não respondeu');
      let n = 0; const hoje = Financeiro.hojeIso();
      for (const i of alvo) { const p = r.precos && r.precos[String(i.ativo).toUpperCase()]; if (typeof p === 'number') { await Fontes.atualizar(fonteId(), i.linha, { preco: p, atualizado: hoje }); n++; } }
      const falhas = Object.entries(r.erros || {}).map(([k, m]) => k + ' (' + m + ')');
      if (!n && falhas.length) throw new Error('Não consegui nenhuma cotação: ' + falhas.join('; '));
      return n + (n === 1 ? ' cotação atualizada' : ' cotações atualizadas') + (falhas.length ? '. Não consegui: ' + falhas.join('; ') : '.');
    });
  }
  bSalvar.onclick = salvar; bCancelar.onclick = () => { editando = null; abrirForm = false; limparForm(); render(); };
  [fAtivo, fClasse, fQtdI, fPm, fPreco, fSaldo, fCdi].forEach(e => e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); salvar(); } }));

  const mudar = (k, v) => { ctx.ajustar({ [k]: v }); render(); Painel.titulo(c().titulo); };
  const CAMPOS = [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    FontesUI.campo({ valor: () => fonteId(), get eu() { return c().titulo; }, nenhuma: 'Nenhuma (escolha uma)', aoEscolher: id => { ctx.ajustar({ fonte: id }); msg = ''; Painel.atualizar(); carregar(); } }),
    { chave: 'zerados', rotulo: 'Mostrar ativos zerados', tipo: 'caixa' }];
  q('.iv-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Carteira · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: c, aoMudar: mudar });
  ['moeda-mudou', 'valores-ocultos', 'invest-mudou'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && ev.detail && (ev.detail.id === fonteId() || ['pd-diario', 'pd-contas'].includes(ev.detail.id))) render(); });
  document.addEventListener('fontes-mudou', () => { if (!raiz.isConnected) return; render(); if (fonteId() && !Fontes.registrosEmCache(fonteId())) carregar(); });
  return { raiz, iniciar() { render(); if (fonteId() && ctx.visivel()) carregar(); }, aparecer() { if (fonteId()) carregar(); else render(); } };
});