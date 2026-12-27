/* Contêiner "Carteira de ativos": suas posições (ações, fundos, renda fixa…) com o resultado de cada uma.
   Partes: o topo (patrimônio, resultado, cotações e as abas Carteira/Alocação/Evolução), a lista de ativos por classe, a barra de compra e o painel do ativo
   escolhido (editar, apagar, comprar mais). Em tela larga a lista vira tabela, as abas somem e Alocação e Evolução aparecem junto (ver invest.css).
   Linha Total no fim; ativos zerados ficam apagados (ou escondidos).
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
  let msg = '', ocupado = false, editando = null, apagando = null, timer = 0, carregando = false, abrirForm = false, abrirCompra = false, jaCotou = false, vista = 'carteira', escolhido = '';
  const fQtd = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 }), fPct = new Intl.NumberFormat(undefined, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fPct1 = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
  const fData = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const dataDe = iso => { const [a, m, d] = iso.split('-').map(Number); return fData.format(new Date(a, m - 1, d)); };
  const larga = window.matchMedia('(min-width: 72rem)');   // em tela larga os botões ficam no topo; no celular, fixos embaixo
  const raiz = h('div', 'iv-carteira');
  raiz.innerHTML = `
    <section class="box iv-box iv-topo">
      <div class="iv-resumo"></div>
      <p class="iv-msg" aria-live="polite"></p>
      <div class="iv-nav" role="group" aria-label="O que ver"></div>
    </section>
    <section class="box iv-box iv-lista">
      <div class="box-topo"><h2 class="iv-titulo"></h2><div class="acoes-topo"><span class="iv-novo"></span><button type="button" class="mini iv-engrenagem" title="Configurar a carteira" aria-label="Configurar a carteira">⚙</button></div></div>
      <p class="iv-aviso iv-msg-lista" aria-live="polite"></p>
      <div class="iv-vazio" hidden></div>
      <div class="iv-barra" hidden></div>
      <div class="iv-form" hidden></div>
      <div class="iv-form iv-compra" hidden></div>
      <div class="iv-rolagem"><table class="iv-ativos"></table></div>
    </section>
    <div class="iv-acoes" hidden></div>
    <div class="iv-detalhe" hidden></div>`;
  const q = s => raiz.querySelector(s), topo = q('.iv-topo'), detalhe = q('.iv-detalhe');

  /* formulário do ativo */
  const campo = (rot, el) => { const l = h('label', 'lc-campo'); l.append(h('span', null, rot), el); return l; };
  const inp = (rot, ph, extra) => { const i = h('input'); i.type = 'text'; i.placeholder = ph || ''; i.setAttribute('aria-label', rot); if (extra) Object.assign(i, extra); return i; };
  const fAtivo = inp('Ativo', 'Ex.: ITUB4'), fClasse = inp('Classe', 'Ex.: Ações'), fQtdI = inp('Quantidade', '0', { inputMode: 'decimal' }), fPm = inp('Preço médio', '0,00', { inputMode: 'decimal' }), fPreco = inp('Preço atual', '0,00', { inputMode: 'decimal' }), fSaldo = inp('Saldo atual', 'Só renda fixa', { inputMode: 'decimal' });
  const fCdi = inp('% do CDI', 'Ex.: 100', { inputMode: 'decimal' });
  const dlClasse = h('datalist'); dlClasse.id = 'iv-cl-' + ctx.id.replace(/[^a-z0-9]/gi, ''); fClasse.setAttribute('list', dlClasse.id);
  const bSalvar = h('button', 'lc-salvar', 'Adicionar ativo'), bCancelar = h('button', 'mini', 'Cancelar'); bSalvar.type = bCancelar.type = 'button'; bCancelar.hidden = true;
  const form = q('.iv-form'), l1 = h('div', 'lc-linha'), l2 = h('div', 'lc-linha'), ac = h('div', 'lc-acoes');
  l1.append(campo('Ativo', fAtivo), campo('Classe', fClasse), campo('Quantidade', fQtdI)); l2.append(campo('Preço médio', fPm), campo('Preço atual', fPreco), campo('Saldo atual (renda fixa)', fSaldo), campo('% do CDI (renda fixa)', fCdi)); ac.append(bSalvar, bCancelar);
  const titulo = (cls, t, dica, dcls) => [h('h3', cls, t), h('p', 'iv-aviso ' + dcls, dica)];
  form.append(...titulo('iv-titulo-form', '', 'Só anota na carteira: nenhum dinheiro sai das suas contas.', 'iv-dica-form'), l1, l2, ac, dlClasse);

  /* formulário de compra */
  const cAtivo = inp('Ativo comprado', 'Ex.: ITUB4'), cClasse = inp('Classe da compra', 'Ex.: Ações'), cQtd = inp('Quantidade comprada', '0', { inputMode: 'decimal' }), cPreco = inp('Preço pago por unidade', '0,00', { inputMode: 'decimal' });
  const cData = inp('Data da compra'); cData.type = 'date';
  const escolha = rot => { const s = h('select'); s.setAttribute('aria-label', rot); return s; };
  const cDe = escolha('Saiu da conta'), cPara = escolha('Entrou na conta');
  const dlAtivo = h('datalist'); dlAtivo.id = dlClasse.id + 'a'; cAtivo.setAttribute('list', dlAtivo.id); cClasse.setAttribute('list', dlClasse.id);
  const bComprar = h('button', 'lc-salvar', 'Registrar compra'), bFechar = h('button', 'mini', 'Cancelar'); bComprar.type = bFechar.type = 'button';
  const compra = q('.iv-compra'), m1 = h('div', 'lc-linha'), m2 = h('div', 'lc-linha'), mac = h('div', 'lc-acoes');
  m1.append(campo('Ativo', cAtivo), campo('Classe', cClasse), campo('Quantidade', cQtd), campo('Preço por unidade', cPreco)); m2.append(campo('Data', cData), campo('Saiu de', cDe), campo('Para', cPara)); mac.append(bComprar, bFechar);
  compra.append(...titulo('', 'Registrar uma compra nova', 'Soma à posição, recalcula o preço médio e lança no Diário o dinheiro que saiu.', ''), m1, m2, mac, dlAtivo);
  // as contas vêm do seu Diário (grupos "Dinheiro" e "Investimento"): nenhum nome é fixo
  function encherContas(sel, grupo, guardada) {
    const m = Financeiro.emCache(), nomes = ((m && m.contas) || []).filter(k => k.tipo === 'Ativo' && k.grupo === grupo && k.ativa).map(k => k.nome);
    const antes = sel.value || guardada || nomes[0] || '';
    sel.replaceChildren(...nomes.concat('').map(n => { const o = h('option', null, n || 'Não lançar no Diário'); o.value = n; return o; })); sel.value = nomes.includes(antes) ? antes : '';
  }
  function abrirCompraForm() {
    abrirCompra = true; abrirForm = false; editando = null; escolhido = ''; vista = 'carteira';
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
        await Fontes.atualizar(fonteId(), atual.linha, { quantidade: Math.round((q0 + n) * 1e6) / 1e6, precoMedio: Math.round((q0 * pm0 + n * p) / (q0 + n) * 1e6) / 1e6 }, { manterCache: true });
      } else {
        const reg = { ativo, quantidade: n, precoMedio: p }; if (cClasse.value.trim()) reg.classe = cClasse.value.trim();
        await Fontes.gravar(fonteId(), reg, { manterCache: true });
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

  // diz à área da página qual aba está aberta e se há um ativo escolhido (o invest.css decide o que aparece)
  function marcarArea(temCarteira) {
    const area = raiz.parentElement; if (!area || !area.classList.contains('ct-area')) return;
    if (temCarteira) area.dataset.vista = vista; else delete area.dataset.vista;
    area.toggleAttribute('data-detalhe', !detalhe.hidden);
  }
  const botaoDe = (cls, txt, fn, rotulo) => { const b = h('button', cls, txt); b.type = 'button'; b.onclick = fn; if (rotulo) b.title = b.ariaLabel = rotulo; return b; };
  function fechar() {
    const antes = escolhido; escolhido = ''; apagando = null; render();
    const b = [...raiz.querySelectorAll('.iv-abrir')].find(x => x.dataset.ativo === antes); if (b) b.focus();
  }
  function abrirAtivo(ativo) { escolhido = ativo; apagando = null; render(); const b = detalhe.querySelector('.iv-fechar'); if (b) b.focus(); }
  function novoAtivo() { editando = null; escolhido = ''; vista = 'carteira'; limparForm(); abrirForm = true; abrirCompra = false; render(); fAtivo.focus(); }
  function comprarMais(i) { abrirCompraForm(); cAtivo.value = i.ativo; cClasse.value = i.classe; cQtd.focus(); }

  function render() {
    q('.iv-titulo').textContent = c().titulo;
    const vazio = q('.iv-vazio'), resumo = q('.iv-resumo'), nav = q('.iv-nav'), tab = q('.iv-ativos'), barra = q('.iv-barra'), acoesBarra = q('.iv-acoes');
    [vazio, resumo, nav, tab, barra, acoesBarra, detalhe].forEach(e => e.replaceChildren());
    vazio.hidden = barra.hidden = form.hidden = compra.hidden = acoesBarra.hidden = detalhe.hidden = true;
    // o aviso da coluna que falta na planilha é sobre a lista: não fica no topo
    const semColuna = /% do CDI/.test(msg), lugarNovo = q('.iv-novo');
    q('.iv-msg').textContent = q('.iv-msg').title = semColuna ? '' : msg;
    q('.iv-msg-lista').textContent = semColuna ? 'Para usar o “% do CDI”, escreva esse nome no cabeçalho de uma coluna vazia da aba “' + ((Fontes.obter(fonteId()) || {}).aba || 'Posições') + '” da planilha.' : '';
    lugarNovo.replaceChildren(); topo.hidden = true;
    const id = fonteId(), f = id ? Fontes.obter(id) : null;
    if (!id || !f) {
      vazio.hidden = false; vazio.append(h('p', null, id ? 'A fonte escolhida não existe mais. Escolha outra no ⚙.' : 'Para começar, crie as fontes dos investimentos (posições e metas). Depois, no ⚙ → Fonte de dados, use “Criar aba no Google Sheets”.'));
      const b = botaoDe('lc-salvar', 'Criar as fontes dos investimentos', () => { const fs = Invest.criarFontes(); ctx.ajustar({ fonte: fs.posicoes.id }); msg = 'Fontes criadas. No ⚙ → Fonte de dados, crie as abas no Google Sheets.'; render(); carregar(); });
      vazio.append(b); return marcarArea(false);
    }
    const auto = f.modo === 'auto';
    if (auto) { form.hidden = !abrirForm; compra.hidden = !abrirCompra; } else { vazio.hidden = false; vazio.append(h('p', null, 'Fonte “Minha aba”: só leitura. Para lançar pelo site, use uma fonte Automática.')); }
    const d = dados(); if (!d) { topo.hidden = false; q('.iv-msg').textContent = msg || (carregando ? 'Carregando…' : 'Ainda sem dados.'); return marcarArea(false); }
    const t = d.total, cores = Invest.cores(d.itens), corDe = i => cores[i.classe || 'Sem classe'];
    const din = v => v == null ? '–' : Moeda.valor(v);
    const res = v => { const e = h('span'); if (v == null) e.textContent = '–'; else e.append(v > 0 ? '▲ ' : v < 0 ? '▼ ' : '', Moeda.valor(Math.abs(v))); return e; };
    const linha = (cls, ...x) => { const e = h('p', cls); e.append(...x); return e; };

    // topo: patrimônio, resultado, referência e cotações
    const total = h('div', 'iv-total'); total.append(Moeda.valor(t.atual));
    topo.hidden = false;
    const num = h('div', 'iv-num'); num.append(linha('iv-rotulo', 'Patrimônio na carteira'), total); resumo.append(num);
    const ult = d.itens.map(i => i.atualizado).filter(Boolean).sort().pop();
    const sub = linha('iv-resultado');
    if (t.resultadoPct != null) { const e = h('span', corVar(t.resultado)); e.append(res(t.resultado), ' (' + fPct.format(Math.abs(t.resultadoPct)) + ') desde a compra'); sub.append(e); }
    if (ult) sub.append(h('small', null, 'atualizado em ' + dataDe(ult)));
    num.append(sub);
    const bCot = botaoDe('mini iv-cot', '↻ Atualizar cotações', cotacoes); bCot.disabled = ocupado || !auto;
    const botoes = h('div', 'iv-botoes'); botoes.append(bCot); resumo.append(botoes);
    [['carteira', 'Carteira'], ['alocacao', 'Alocação'], ['evolucao', 'Evolução']].forEach(([k, rot]) => {
      const b = botaoDe('iv-aba' + (vista === k ? ' ativa' : ''), rot, () => { vista = k; escolhido = ''; render(); }); b.setAttribute('aria-pressed', String(vista === k)); nav.append(b);
    });

    // barra de compra
    const bNovo = botaoDe('mini', '+ Cadastrar ativo', novoAtivo), bCompra = botaoDe('lc-salvar', '+ Registrar compra', abrirCompraForm);
    bNovo.disabled = bCompra.disabled = ocupado || !auto;
    const livre = auto && !abrirForm && !abrirCompra;
    if (livre) lugarNovo.append(bNovo);
    if (larga.matches) { if (livre) botoes.append(bCompra); } else { acoesBarra.append(bCompra); acoesBarra.hidden = !livre; }
    q('.iv-titulo-form').textContent = editando ? 'Editar ' + editando.ativo : 'Cadastrar um ativo que você já tem';
    q('.iv-dica-form').hidden = !!editando;

    // filtros
    barra.hidden = false;
    const classes = [...new Set(d.itens.map(i => i.classe).filter(Boolean))].sort();
    dlClasse.replaceChildren(...classes.map(x => { const o = h('option'); o.value = x; return o; }));
    const pill = (txt, valor) => { const b = botaoDe('iv-pill' + (c().classe === valor ? ' ativa' : ''), txt, () => { ctx.ajustar({ classe: valor }); render(); }); b.setAttribute('aria-pressed', String(c().classe === valor)); return b; };
    const pills = h('div', 'iv-pills'); pills.append(pill('Todas', '')); classes.forEach(x => pills.append(pill(x, x)));
    const zer = h('label', 'iv-zer'), zc = h('input'); zc.type = 'checkbox'; zc.checked = !!c().zerados; zc.onchange = () => { ctx.ajustar({ zerados: zc.checked }); render(); }; zer.append(zc, h('span', null, 'Mostrar zerados'));
    barra.append(pills, zer);
    dlAtivo.replaceChildren(...d.itens.filter(i => i.quantidade != null).map(i => { const o = h('option'); o.value = i.ativo; return o; }));
    encherContas(cDe, 'Dinheiro', c().contaDe); encherContas(cPara, 'Investimento', c().contaPara);

    // lista por classe (tabela em tela larga)
    const vis = d.itens.filter(i => (c().zerados || !i.zerado) && (!c().classe || i.classe === c().classe));
    const thead = h('thead'), trh = h('tr'); ['Ativo', 'Quantidade', 'Preço médio', 'Preço atual', 'Valor atual', 'Resultado'].forEach((x, i) => { const th = h('th', i === 0 ? '' : i < 4 ? 'num extra' : 'num', x); th.scope = 'col'; trh.append(th); }); thead.append(trh); tab.append(thead);
    const grupos = new Map(); vis.forEach(i => { const k = i.classe || 'Sem classe'; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(i); });
    const somaDe = l => l.reduce((s, i) => s + (i.zerado ? 0 : i.atual || 0), 0);
    const cel = (cls, ...x) => { const e = h('td', cls); e.append(...x); return e; };
    [...grupos.entries()].sort((a, b) => somaDe(b[1]) - somaDe(a[1])).forEach(([classe, lista]) => {
      const corpo = h('tbody'); corpo.style.setProperty('--iv-cor', cores[classe]);
      const cab = h('tr', 'iv-grupo'), th = h('th'); th.colSpan = 6; th.scope = 'rowgroup';
      const info = h('span'); info.append(Moeda.valor(somaDe(lista)), t.atual ? ' · ' + fPct1.format(somaDe(lista) / t.atual) : ''); th.append(h('span', null, classe), info); cab.append(th); corpo.append(cab);
      lista.forEach(i => {
        const tr = h('tr', 'iv-item' + (i.zerado ? ' zerado' : '') + (escolhido === i.ativo ? ' escolhido' : ''));
        const b = botaoDe('iv-abrir', null, () => abrirAtivo(i.ativo)); b.dataset.ativo = i.ativo; b.append(h('strong', null, i.ativo));
        const sub = h('small'); if (i.quantidade != null) { sub.append(fQtd.format(i.quantidade)); if (i.precoMedio != null) sub.append(' × médio ', Moeda.valor(i.precoMedio)); else sub.append(' un.'); } else sub.append(i.cdi > 0 ? i.cdi + '% do CDI' : 'Saldo'); b.append(sub);
        const r = cel('num res ' + corVar(i.resultado), res(i.resultado)); if (i.resultadoPct != null) r.append(h('small', null, sinal(i.resultadoPct, v => fPct.format(v))));
        tr.append(cel('nome', b), cel('num extra', i.quantidade == null ? '–' : fQtd.format(i.quantidade)), cel('num extra', din(i.precoMedio)), cel('num extra', din(i.preco)), cel('num atual', din(i.atual)), r);
        tr.onclick = ev => { if (!ev.target.closest('button')) abrirAtivo(i.ativo); };
        corpo.append(tr);
      });
      tab.append(corpo);
    });
    if (!vis.length) { const corpo = h('tbody'), tr = h('tr'), td = h('td', 'nada'); td.colSpan = 6; td.textContent = d.itens.length ? 'Nenhum ativo com esse filtro.' : 'Nenhum ativo ainda. Use “+ Cadastrar ativo”.'; tr.append(td); corpo.append(tr); tab.append(corpo); }
    else {
      const vv = vis.filter(i => !i.zerado), comInv = vv.filter(i => i.investido != null && i.atual != null), tInv = comInv.reduce((s, i) => s + i.investido, 0), tRes = comInv.reduce((s, i) => s + i.resultado, 0);
      const rod = h('tfoot'), tr = h('tr'), rotulo = h('th', 'nome', c().classe ? 'Total de ' + c().classe : 'Total'); rotulo.scope = 'row';
      const r = cel('num res ' + corVar(tInv ? tRes : null), res(tInv ? tRes : null)); if (tInv) r.append(h('small', null, sinal(tRes / tInv, v => fPct.format(v))));
      tr.append(rotulo, cel('num extra'), cel('num extra'), cel('num extra'), cel('num atual', din(somaDe(vv))), r); rod.append(tr); tab.append(rod);
    }

    // painel do ativo escolhido
    const i = escolhido && d.itens.find(x => x.ativo === escolhido);
    if (i) {
      detalhe.hidden = false;
      const fundo = h('div', 'iv-sombra'); fundo.onclick = fechar;
      const caixa = h('section', 'box iv-box iv-folha'); caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-label', 'Detalhes de ' + i.ativo); caixa.style.setProperty('--iv-cor', corDe(i));
      const cab = h('div', 'box-topo'), nome = h('div'); nome.append(h('h2', null, i.ativo), h('small', null, (i.classe || 'Sem classe') + (t.atual && i.atual > 0 ? ' · ' + fPct1.format(i.atual / t.atual) + ' da carteira' : '')));
      cab.append(nome, botaoDe('mini iv-fechar', '✕', fechar, 'Fechar')); caixa.append(cab);
      const lista = h('dl');
      const item = (rot, v, cls) => { const dd = h('dd', cls); dd.append(v); lista.append(h('dt', null, rot), dd); };
      item('Valor atual', din(i.atual));
      if (i.resultado != null) { const e = res(i.resultado); if (i.resultadoPct != null) e.append(' (' + fPct.format(Math.abs(i.resultadoPct)) + ')'); item('Resultado', e, corVar(i.resultado)); }
      if (i.quantidade != null) { item('Quantidade', fQtd.format(i.quantidade)); item('Preço médio', din(i.precoMedio)); item('Preço atual', din(i.preco)); }
      if (i.cdi > 0 && i.quantidade == null) item('Rende', i.cdi + '% do CDI');
      if (i.fixa != null) item('Na renda fixa renderia', din(i.fixa));
      if (i.atualizado) item('Atualizado em', dataDe(i.atualizado));
      caixa.append(lista);
      if (auto) {
        const ac = h('div', 'iv-folha-acoes');
        if (!(i.quantidade == null && i.saldo != null)) { const b = botaoDe('lc-salvar', 'Comprar mais ' + i.ativo, () => comprarMais(i)); b.disabled = ocupado; ac.append(b); }
        const pede = apagando === i.linha, ed = botaoDe('mini', 'Editar', () => editar(i)), ap = botaoDe('mini iv-apagar' + (pede ? ' perigo' : ''), pede ? 'Apagar mesmo?' : 'Apagar', () => apagar(i));
        ed.disabled = ap.disabled = ocupado; const par = h('div', 'iv-par'); par.append(ed, ap); ac.append(par); caixa.append(ac);
      }
      detalhe.append(fundo, caixa);
    } else escolhido = '';
    bSalvar.disabled = ocupado;
    marcarArea(true);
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
  function limparForm() { [fAtivo, fClasse, fQtdI, fPm, fPreco, fSaldo, fCdi].forEach(e => { e.value = ''; }); bSalvar.textContent = 'Adicionar ativo'; bCancelar.hidden = false; }
  function editar(i) { editando = i; fAtivo.value = i.ativo; fClasse.value = i.classe; fQtdI.value = i.quantidade == null ? '' : String(i.quantidade).replace('.', ','); fPm.value = i.precoMedio == null ? '' : String(i.precoMedio).replace('.', ','); fPreco.value = i.preco == null ? '' : String(i.preco).replace('.', ','); fSaldo.value = i.saldo == null ? '' : String(i.saldo).replace('.', ','); fCdi.value = i.cdi == null ? '' : String(i.cdi).replace('.', ','); abrirCompra = false; escolhido = ''; vista = 'carteira'; bSalvar.textContent = 'Salvar alterações'; bCancelar.hidden = false; abrirForm = true; render(); fAtivo.focus(); }
  function salvar() {
    const ativo = fAtivo.value.trim(); if (!ativo) { msg = 'Informe o ativo.'; return render(); }
    const v = { ativo, classe: fClasse.value.trim(), quantidade: numOu(fQtdI.value), precoMedio: numOu(fPm.value), preco: numOu(fPreco.value), saldo: numOu(fSaldo.value), cdi: numOu(fCdi.value) };
    if (Object.values(v).some(x => typeof x === 'number' && Number.isNaN(x))) { msg = 'Confira os números: use só dígitos, vírgula ou ponto.'; return render(); }
    const hoje = Financeiro.hojeIso(), tocouPreco = v.preco !== '' && (!editando || Number(editando.preco) !== v.preco); const tocouSaldo = v.saldo !== '' && (!editando || Number(editando.saldo) !== v.saldo || (v.cdi !== '' && !editando.cdi)); if (tocouPreco || tocouSaldo) v.atualizado = hoje;
    const e = editando;
    executar('Salvando…', async () => { if (e) await Fontes.atualizar(fonteId(), e.linha, v, { manterCache: true }); else { const reg = {}; Object.entries(v).forEach(([k, x]) => { if (x !== '') reg[k] = x; }); await Fontes.gravar(fonteId(), reg, { manterCache: true }); } editando = null; abrirForm = false; limparForm(); });
  }
  function apagar(i) {
    if (apagando !== i.linha) { apagando = i.linha; clearTimeout(timer); timer = setTimeout(() => { apagando = null; render(); }, 4000); render(); const b = detalhe.querySelector('.iv-apagar'); if (b) b.focus(); return; }
    apagando = null; escolhido = ''; clearTimeout(timer); executar('Apagando…', () => Fontes.excluirRegistro(fonteId(), i.linha, { ativo: i.ativo }));
  }
  async function cotacoes() {
    const d = dados(); if (!d) return;
    const alvo = d.itens.filter(i => i.quantidade > 0 && i.linha != null); if (!alvo.length) { msg = 'Nenhum ativo com quantidade para consultar.'; return render(); }
    executar('Consultando cotações…', async () => {
      Util.exigirInternet();
      const r = await Sheets.chamar('cotacoes', { provedor: 'brapi', tickers: alvo.map(i => i.ativo), chave: Invest.chave() });
      if (!r || !r.ok) throw new Error(/desconhecida/i.test((r && r.erro) || '') ? 'O script da planilha é antigo: cole o apps-script.gs novo (v-generico-4) e publique uma nova versão da implantação.' : (r && r.erro) || 'a planilha não respondeu');
      let n = 0; const hoje = Financeiro.hojeIso();
      for (const i of alvo) { const p = r.precos && r.precos[String(i.ativo).toUpperCase()]; if (typeof p === 'number') { await Fontes.atualizar(fonteId(), i.linha, { preco: p, atualizado: hoje }, { manterCache: true }); n++; } }
      // sem chave o provedor só cota alguns ativos: os outros ficam com o preço que a planilha tiver (ex.: fórmula GOOGLEFINANCE), relido ao final
      const daPlanilha = [], falhas = [];
      Object.entries(r.erros || {}).forEach(([k, m]) => { const i = alvo.find(x => String(x.ativo).toUpperCase() === k.toUpperCase()); if (i && i.preco != null && /chave|permiss/i.test(m)) daPlanilha.push(k); else falhas.push(k + ' (' + m + ')'); });
      if (!n && falhas.length && !daPlanilha.length) throw new Error('Não consegui nenhuma cotação: ' + falhas.join('; '));
      return n + (n === 1 ? ' atualizada.' : ' atualizadas.') + (daPlanilha.length ? ' ' + daPlanilha.join(', ') + ': preço da planilha.' : '') + (falhas.length ? ' Falhou: ' + falhas.join('; ') : '');
    });
  }
  bSalvar.onclick = salvar; bCancelar.onclick = () => { editando = null; abrirForm = false; limparForm(); render(); };
  [fAtivo, fClasse, fQtdI, fPm, fPreco, fSaldo, fCdi].forEach(e => e.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); salvar(); } }));

  larga.addEventListener('change', () => { if (raiz.isConnected) render(); });
  raiz.addEventListener('keydown', ev => { if (ev.key === 'Escape' && escolhido) fechar(); });
  const mudar = (k, v) => { ctx.ajustar({ [k]: v }); render(); Painel.titulo(c().titulo); };
  const CAMPOS = [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    FontesUI.campo({ valor: () => fonteId(), get eu() { return c().titulo; }, nenhuma: 'Nenhuma (escolha uma)', aoEscolher: id => { ctx.ajustar({ fonte: id }); msg = ''; Painel.atualizar(); carregar(); } }),
    { chave: 'zerados', rotulo: 'Mostrar ativos zerados', tipo: 'caixa' }];
  q('.iv-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Carteira · as mudanças valem na hora', alvo: topo, campos: CAMPOS, valores: c, aoMudar: mudar });
  ['moeda-mudou', 'valores-ocultos', 'invest-mudou'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && ev.detail && (ev.detail.id === fonteId() || ['pd-diario', 'pd-contas'].includes(ev.detail.id))) render(); });
  document.addEventListener('fontes-mudou', () => { if (!raiz.isConnected) return; render(); if (fonteId() && !Fontes.registrosEmCache(fonteId())) carregar(); });
  return { raiz, iniciar() { render(); if (fonteId() && ctx.visivel()) carregar(); }, aparecer() { if (fonteId()) carregar(); else render(); } };
});