/* Financeiro: lançamentos em partidas dobradas (De → Para) e as contas sobre eles. Cada linha da aba "Diário" tira um valor da conta De e põe na conta Para.
   Nada é digitado como saldo: despesa, receita, carteira, dívidas e faturas saem das contas (js/core/contabil.js). Tipo da conta decide o que cada coisa é:
   entrada = Receita → conta, gasto = conta → Despesa, "a receber" = conta de Ativo do grupo "A receber: Nome". Aba "Contas": Nome, Tipo, Grupo, Fechamento, Vencimento, Ativa.
   Aba "Diário": ID, Data, Descrição, Valor, De, Para, Parcelas, Previsto, Estorna, Referência, Observação. A data é a da COMPRA (competência); o cartão distribui as parcelas nas faturas.
   Como usar:
     Financeiro.criarFontes()                   cria as fontes "Contas" e "Diário" (a aba nasce pelo botão do ⚙ → Fonte de dados)
     await Financeiro.ler(forcar)               { ok, erro, contas, lanc } já normalizados (lanc: { linha, id, data, descricao, valor, de, para, parcelas, previsto, estorna, referencia, obs })
     Financeiro.emCache()                       { contas, lanc } do que já foi lido, ou null (para telas que não esperam)
     Financeiro.aportes(m, ate)                 [{ iso, valor (− na retirada), destino }] entre dinheiro e investimento
     Financeiro.somas(m, de, ate)               { entradas, saidas, saldo, previstas, aReceber } do período (m = { contas, lanc })
     Financeiro.carteira(m, ate)                { total (só Banco e Dinheiro), investido, reservado, aReceber, aDevolver, patrimonio }
     Financeiro.devidos(m, ate)                 { pessoas: [{ nome, conta, contaEmp, saldo, cartao: { saldo, itens }, emprestimo: { saldo, itens }, itens, pagamentos }], total }
                                                o que cada pessoa deve, em duas dívidas (cartão = conta "A receber: Nome", empréstimo = "Empréstimo: Nome"); pagamentos abatem o mais antigo de cada uma
     Financeiro.pessoaDe(nomeDaConta)           o nome da pessoa de uma conta "A receber: …" ou "Empréstimo: …" (vazio se não for)
     Financeiro.faturas(m, cartao, ate)         [{ vencimento, total, pago, aberto }]
     Financeiro.cobertura(m, ate)               o quanto do "Reservado fatura" cobre cada parcela em aberto: { reservado, aberto, coberto, cobreAte, cobreTudo, itens, faturas, compras }
     Financeiro.reservasDaCompra(m, id)         as reservas por compra que ainda valem (para o Desfazer)
     Financeiro.enviar(linhas, contasNovas)     põe na fila de gravação (aparece na hora); statusFila() = { pendentes, gravando, erro }; evento "fin-fila" no document
     Financeiro.agregar(m, preset, periodo, { previstos })   { rotulos, series, categorias? } para o preset
   Carregue depois de fontes.js e contabil.js, antes dos contêineres. */
const Financeiro = (() => {
  const C = typeof Contabil !== 'undefined' ? Contabil : require('./contabil.js');
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const p2 = n => String(n).padStart(2, '0');
  const hojeIso = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const simnao = v => v === true || /^(sim|s|true|1|x)$/i.test(String(v == null ? '' : v).trim());
  const cent = v => Math.round(v * 100);

  /* ---------- as duas fontes ---------- */
  const def = (chave, cabecalho, tipo, obrigatorio) => ({ chave, cabecalho, tipo, obrigatorio });
  const FONTES = {
    'pd-contas': { nome: 'Contas', campos: [def('nome', 'Nome', 'texto', true), def('tipo', 'Tipo', 'texto'), def('grupo', 'Grupo', 'texto'),
      def('fechamento', 'Fechamento', 'numero'), def('vencimento', 'Vencimento', 'numero'), def('ativa', 'Ativa', 'simnao')] },
    'pd-diario': { nome: 'Diário', campos: [def('id', 'ID', 'texto', true), def('data', 'Data', 'data', true), def('descricao', 'Descrição', 'texto'),
      def('valor', 'Valor', 'numero', true), def('de', 'De', 'texto'), def('para', 'Para', 'texto'), def('parcelas', 'Parcelas', 'numero'),
      def('previsto', 'Previsto', 'simnao'), def('estorna', 'Estorna', 'texto'), def('referencia', 'Referência', 'texto'), def('obs', 'Observação', 'texto')] }
  };
  function criarFontes() {
    Object.entries(FONTES).forEach(([id, f]) => {
      const campos = f.campos.map(c => Object.assign({}, c)), atual = Fontes.obter(id), forma = lista => JSON.stringify((lista || []).map(c => [c.chave, c.cabecalho, c.tipo]));
      if (!atual) Fontes.criar({ id, nome: f.nome, modo: 'auto', aba: f.nome, campos });
      else if (forma(atual.campos) !== forma(campos)) Fontes.ajustar(id, { campos });   // fonte criada por uma versão antiga: acerta as colunas (a aba não é tocada)
    });
  }
  const texto = v => String(v == null ? '' : v).trim();
  const normalizarContas = reg => (reg || []).filter(r => texto(r.nome)).map(r => ({ linha: r.linha == null ? null : r.linha, nome: texto(r.nome), tipo: texto(r.tipo),
    grupo: texto(r.grupo), fechamento: Number(r.fechamento) || 0, vencimento: Number(r.vencimento) || 0, ativa: !/^(não|nao|false|0)$/i.test(texto(r.ativa)) }));
  const normalizar = reg => (reg || []).filter(r => texto(r.id)).map(r => ({ linha: r.linha == null ? null : r.linha, id: texto(r.id), data: r.data && r.data.iso ? r.data.iso : '',
    descricao: texto(r.descricao), valor: Number(r.valor), de: texto(r.de), para: texto(r.para), parcelas: Math.max(1, Math.floor(Number(r.parcelas)) || 1),
    previsto: simnao(r.previsto), estorna: texto(r.estorna), referencia: texto(r.referencia), obs: texto(r.obs) }));
  // ler() dá erro se a aba ainda não existe: devolve ok = false em vez de travar a tela
  async function lerPlanilha(forcar) {
    const una = id => Fontes.ler(id, { forcar }).catch(e => ({ ok: false, erro: e.message }));
    const [c, d] = [await una('pd-contas'), await una('pd-diario')];
    if (!c.ok || !d.ok) return { ok: false, erro: c.erro || d.erro, contas: [], lanc: [] };
    return { ok: true, contas: normalizarContas(c.registros), lanc: normalizar(d.registros) };
  }
  async function ler(forcar) { const r = await lerPlanilha(forcar); return r.ok ? Object.assign(r, comPendentes(r)) : r; }
  // o que já está lido (sem ir à planilha): { contas, lanc } ou null
  function emCache() {
    const c = Fontes.registrosEmCache('pd-contas'), d = Fontes.registrosEmCache('pd-diario');
    return c && d ? comPendentes({ contas: normalizarContas(c.registros), lanc: normalizar(d.registros) }) : null;
  }

  /* ---------- fila de gravação ----------
     Financeiro.enviar(linhas, contasNovas) põe as linhas do Diário (e contas que ainda não existem) na fila: elas aparecem NA HORA em ler() e emCache()
     (com pendente: true) e são gravadas uma por vez, em segundo plano. Quando a fila esvazia, relê a planilha. Se uma gravação falhar, as linhas
     dela somem e statusFila().erro diz o motivo. Quem mostra telas escuta o evento "fin-fila" no document. */
  const COM = { manterCache: true };
  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const campos = l => ({ id: l.id, data: l.data, descricao: l.descricao, valor: l.valor, de: l.de, para: l.para, parcelas: l.parcelas > 1 ? l.parcelas : '', previsto: l.previsto || '', estorna: l.estorna, referencia: l.referencia, obs: l.obs });
  const limpar = o => { const r = {}; Object.entries(o).forEach(([k, v]) => { if (v !== '' && v !== false && v != null) r[k] = v; }); return r; };
  const fila = [], feitos = [];                                    // feitos: já gravadas, mas a planilha ainda não foi relida
  let gravandoFila = false, erroFila = '';
  const avisarFila = () => document.dispatchEvent(new CustomEvent('fin-fila'));
  const todos = () => feitos.concat(fila);
  function comPendentes(m) {
    const ids = new Set(m.lanc.map(l => l.id)), nomes = new Set(m.contas.map(k => k.nome)), j = todos();
    const lanc = j.flatMap(x => x.linhas).filter(l => !ids.has(l.id)), contas = j.flatMap(x => x.contas).filter(k => !nomes.has(k.nome));
    return lanc.length || contas.length ? { contas: m.contas.concat(contas), lanc: m.lanc.concat(lanc) } : m;
  }
  const erroTxt = err => err && err.tipo === 'rede' || /internet|conexão/i.test((err && err.message) || '') ? 'Sem conexão: não gravei. Tente de novo quando voltar.' : (err && err.message) || 'erro desconhecido';
  function enviar(linhas, contas) {
    fila.push({ linhas: linhas.map(l => Object.assign({ linha: null, parcelas: 1, previsto: false, estorna: '', referencia: '', obs: '', pendente: true }, l)), contas: (contas || []).map(k => Object.assign({ linha: null }, k)) });
    erroFila = ''; avisarFila(); if (!gravandoFila) processarFila();
  }
  async function processarFila() {
    gravandoFila = true;
    try {
      do {
        while (fila.length) {
          const job = fila[0];
          try {
            for (const k of job.contas) await Fontes.gravar('pd-contas', k, COM);
            for (const l of job.linhas) await Fontes.gravar('pd-diario', limpar(campos(l)), COM);
            feitos.push(fila.shift());
          } catch (err) { fila.shift(); erroFila = erroTxt(err); }
          avisarFila();
        }
        try { await lerPlanilha(true); feitos.length = 0; } catch (e) { /* a próxima leitura tenta de novo */ }
      } while (fila.length);
    } finally { gravandoFila = false; avisarFila(); }
  }
  const statusFila = () => ({ pendentes: fila.length, gravando: gravandoFila, erro: erroFila });
  const limparErroFila = () => { erroFila = ''; };
  const previstoAgora = l => l.previsto && l.data > hojeIso();

  function paraNumero(v) {
    let s = String(v == null ? '' : v).replace(/[^\d.,-]/g, '');
    if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');   // 1.234,50 ou 1,234.50
    else if (s.includes(',')) s = s.replace(',', '.');                                           // 12,5
    return s === '' || s === '-' ? NaN : Number(s);
  }
  function numeroDe(valor, exibido) {
    if (typeof valor === 'number' && Number.isFinite(valor)) return valor;
    const s = String(exibido == null ? '' : exibido).trim();
    if (!s || /^[-–—\s]+$/.test(s)) return null;
    const n = paraNumero(s); if (!Number.isFinite(n)) return null;
    return /%/.test(s) ? n / 100 : n;
  }
  function lerTabela(d, opcoes = {}) {
    const ex = (d && d.exibidos) || [], va = (d && d.valores) || [];
    const temCab = opcoes.cabecalho !== false, corpo = temCab ? ex.slice(1) : ex, corpoV = temCab ? va.slice(1) : va;
    const larg = Math.max(0, ...ex.map(r => r.length)), linhas = [];
    corpo.forEach((r, i) => {
      const rot = String(r[0] == null ? '' : r[0]).trim(), nums = [];
      for (let j = 1; j < larg; j++) nums.push(numeroDe((corpoV[i] || [])[j], r[j]));
      if (!rot && nums.every(v => v == null)) return;
      linhas.push({ rot, nums });
    });
    const series = [];
    for (let j = 1; j < larg; j++) {
      const valores = linhas.map(l => l.nums[j - 1]); if (valores.every(v => v == null)) continue;
      series.push({ nome: temCab && ex[0] && String(ex[0][j] == null ? '' : ex[0][j]).trim() || 'Série ' + (series.length + 1), valores });
    }
    return { rotulos: linhas.map(l => l.rot), series };
  }

  /* ---------- contas sobre os lançamentos ---------- */
  const mapaDe = m => new Map(m.contas.map(c => [c.nome, c]));
  const doPeriodo = (l, de, ate) => (!de || l.data >= de) && (!ate || l.data <= ate);

  function somas(m, de, ate) {
    const r = C.resultado(m.contas, m.lanc, de, ate), mapa = mapaDe(m);
    const previstas = m.lanc.filter(l => l.previsto && doPeriodo(l, de, ate) && (mapa.get(l.para) || {}).tipo === 'Despesa').reduce((s, l) => s + l.valor, 0);
    return { entradas: r.receitas, saidas: r.despesas, saldo: r.resultado, previstas, aReceber: C.balanco(m.contas, m.lanc, ate).aReceber };
  }
  function carteira(m, ate) {
    const b = C.balanco(m.contas, m.lanc, ate || hojeIso());
    return { total: b.carteira, investido: b.investido, reservado: b.reservado, adiantado: b.adiantado, aReceber: b.aReceber, aDevolver: b.aDevolver, patrimonio: b.ativo - b.passivo };
  }
  // aportes (dinheiro → investimento, valor +) e retiradas (investimento → dinheiro, valor −), cada um com o ativo (a conta de investimento) em `destino`
  function aportes(m, ate) {
    const mapa = mapaDe(m);
    return m.lanc.filter(l => !l.previsto && (!ate || l.data <= ate)).flatMap(l => {
      const de = mapa.get(l.de) || {}, para = mapa.get(l.para) || {};
      if (de.grupo === 'Dinheiro' && para.grupo === 'Investimento') return [{ iso: l.data, valor: l.valor, destino: l.para }];
      if (de.grupo === 'Investimento' && para.grupo === 'Dinheiro') return [{ iso: l.data, valor: -l.valor, destino: l.de }];
      return [];
    });
  }
  const faturas = (m, cartao, ate) => C.faturas(m.contas, m.lanc, cartao, ate);
  const cobertura = (m, ate) => C.cobertura(m.contas, m.lanc, ate || hojeIso());                  // quanto do reservado cobre cada parcela em aberto (ver contabil.js)
  const reservasDaCompra = (m, id) => C.reservasDaCompra(m.contas, m.lanc, id);

  /* o que cada pessoa deve: DUAS dívidas separadas, cada uma numa conta de Ativo do grupo "A receber":
       "A receber: Nome"  = o que ela usou no meu cartão (compra no cartão que é dela);
       "Empréstimo: Nome" = dinheiro que eu dei a ela.
     Em cada conta, o que saiu dela (ela pagou, eu assumi ou passou para empréstimo) abate sempre o item mais antigo.
     Pagou a mais: aparece em carteira().aDevolver. */
  const PREF_CARTAO = 'A receber: ', PREF_EMP = 'Empréstimo: ';
  const pessoaDe = nome => { const n = String(nome == null ? '' : nome); return n.startsWith(PREF_EMP) ? n.slice(PREF_EMP.length) : n.startsWith(PREF_CARTAO) ? n.slice(PREF_CARTAO.length) : ''; };
  function devidos(m, ate) {
    // itens ainda em aberto de UMA conta de pessoa (o mais antigo é abatido primeiro) e o que saiu dela
    const dividas = c => {
      const mov = m.lanc.filter(l => !l.previsto && (!ate || l.data <= ate) && (l.de === c.nome || l.para === c.nome)).sort((a, b) => a.data < b.data ? -1 : a.data > b.data ? 1 : (a.linha || 0) - (b.linha || 0));
      const itens = mov.filter(l => l.para === c.nome).map(l => ({ l, orig: cent(l.valor), rest: cent(l.valor) })), pagamentos = mov.filter(l => l.de === c.nome);
      let sobra = pagamentos.reduce((s, l) => s + cent(l.valor), 0);
      itens.forEach(x => { const a = Math.min(sobra, x.rest); x.rest -= a; sobra -= a; });
      return { abertos: itens.filter(x => x.rest > 0), pagamentos };
    };
    const quem = new Map();
    m.contas.filter(c => c.grupo === 'A receber').forEach(c => {
      const nome = pessoaDe(c.nome) || c.nome, chave = norm(nome), emp = c.nome.startsWith(PREF_EMP);
      if (!quem.has(chave)) quem.set(chave, { nome });
      Object.assign(quem.get(chave), emp ? { contaEmp: c.nome, dEmp: dividas(c) } : { conta: c.nome, dCartao: dividas(c) });
    });
    const pessoas = []; let total = 0;
    const parte = (d, origem) => { const it = d ? d.abertos : []; return { saldo: it.reduce((s, x) => s + x.rest, 0) / 100, itens: it.map(x => ({ l: x.l, origem, restante: x.rest / 100, parcial: x.rest < x.orig })) }; };
    const porData = (a, b) => a.l.data < b.l.data ? -1 : a.l.data > b.l.data ? 1 : 0;
    quem.forEach(q => {
      const cartao = parte(q.dCartao, 'cartao'), emprestimo = parte(q.dEmp, 'emprestimo'), saldo = cent(cartao.saldo) + cent(emprestimo.saldo); if (!(saldo > 0)) return;
      const pagamentos = (q.dCartao ? q.dCartao.pagamentos : []).concat(q.dEmp ? q.dEmp.pagamentos : []).sort((a, b) => a.data < b.data ? 1 : a.data > b.data ? -1 : 0);
      pessoas.push({ nome: q.nome, conta: q.conta || PREF_CARTAO + q.nome, contaEmp: q.contaEmp || PREF_EMP + q.nome, saldo: saldo / 100, cartao, emprestimo,
        itens: cartao.itens.concat(emprestimo.itens).sort(porData), pagamentos });
      total += saldo;
    });
    pessoas.sort((a, b) => a.nome.localeCompare(b.nome));
    return { pessoas, total: total / 100 };
  }

  const PRESETS = [
    { id: 'gasto-categoria', nome: 'Gasto por categoria (no período)', tipo: 'barras', formato: 'moeda' },
    { id: 'gasto-mes', nome: 'Gasto por mês (no ano)', tipo: 'barras', formato: 'moeda' },
    { id: 'entrada-saida', nome: 'Entrada × saída por mês (no ano)', tipo: 'agrupadas', formato: 'moeda' },
    { id: 'saldo-mes', nome: 'Saldo por mês (no ano)', tipo: 'barras', formato: 'moeda' },
    { id: 'faturas', nome: 'Valor das faturas do cartão', tipo: 'empilhadas', formato: 'moeda' }
  ];
  // gráficos prontos. `periodo` é o de Periodo.atual() (de/ate/inicio/tipo, datas em texto). Gasto e entrada contam na data da compra.
  function agregar(m, preset, per, op = {}) {
    const mapa = mapaDe(m), vale = l => !l.previsto || op.previstos;
    // [{ data, conta, v }] de uma classe de conta, já com o sinal certo (gasto menos reembolso, receita menos estorno)
    const movs = tipo => { const k = tipo === 'Despesa' ? 1 : -1;   // despesa cresce quando entra; receita, quando sai
      return m.lanc.filter(vale).flatMap(l => [(mapa.get(l.para) || {}).tipo === tipo ? { data: l.data, conta: l.para, v: k * l.valor } : null,
        (mapa.get(l.de) || {}).tipo === tipo ? { data: l.data, conta: l.de, v: -k * l.valor } : null].filter(Boolean)); };
    const ano = per.inicio.getFullYear(), fMes = new Intl.DateTimeFormat(undefined, { month: 'short' }), fMesAno = new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit' });
    const porMes = lista => { const v = new Array(12).fill(0); lista.forEach(x => { if (x.data.slice(0, 4) === String(ano)) v[Number(x.data.slice(5, 7)) - 1] += x.v; }); return v; };
    const meses = Array.from({ length: 12 }, (_, i) => fMes.format(new Date(ano, i, 1)));
    if (preset === 'gasto-categoria') {
      const grupos = new Map();
      movs('Despesa').filter(x => x.data >= per.de && x.data <= per.ate).forEach(x => grupos.set(x.conta, (grupos.get(x.conta) || 0) + x.v));
      let lista = [...grupos.entries()].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
      if (lista.length > 12) { const resto = lista.slice(11).reduce((s, x) => s + x[1], 0); lista = lista.slice(0, 11).concat([['__outras', resto]]); }
      return { rotulos: lista.map(x => x[0] === '__outras' ? 'Outras' : x[0]), categorias: lista.map(x => x[0] === '__outras' ? '' : x[0]), series: [{ nome: 'Gasto', valores: lista.map(x => x[1]) }] };
    }
    const gasto = porMes(movs('Despesa')), entrada = porMes(movs('Receita'));
    if (preset === 'gasto-mes') return { rotulos: meses, series: [{ nome: 'Gasto', valores: gasto }] };
    if (preset === 'entrada-saida') return { rotulos: meses, series: [{ nome: 'Entrada', papel: 'entrada', valores: entrada }, { nome: 'Saída', papel: 'saida', valores: gasto }] };
    if (preset === 'saldo-mes') return { rotulos: meses, series: [{ nome: 'Saldo', valores: entrada.map((v, i) => v - gasto[i]) }] };
    if (preset === 'faturas') {   // cada parcela cai no mês do vencimento da fatura; "minha parte" = foi para despesa, "outras" = foi para "a receber"
      const n = per.tipo === 'ano' ? 12 : 6, ms = Array.from({ length: n }, (_, i) => new Date(per.inicio.getFullYear(), per.inicio.getMonth() + i, 1)), minha = new Array(n).fill(0), outras = new Array(n).fill(0);
      const fora = new Set(m.contas.filter(k => k.tipo === 'Passivo').flatMap(k => [...C.anulados(m.lanc, k.nome)]));   // pagamento estornado não é compra
      m.lanc.filter(vale).forEach(l => {
        const cartao = mapa.get(l.de), dest = mapa.get(l.para); if (!cartao || cartao.tipo !== 'Passivo' || !dest || fora.has(l.id)) return;
        C.parcelar(cartao, l).forEach(p => { const i = ms.findIndex(d => d.getFullYear() + '-' + p2(d.getMonth() + 1) === p.vencimento.slice(0, 7)); if (i >= 0) (dest.grupo === 'A receber' ? outras : minha)[i] += p.valor; });
      });
      return { rotulos: ms.map(d => fMesAno.format(d)), series: [{ nome: 'Minha parte', papel: 'minha', valores: minha }, { nome: 'Outras pessoas', papel: 'outras', valores: outras }] };
    }
    return { rotulos: [], series: [] };
  }

  return { lerTabela, PRESETS, agregar, criarFontes, ler, emCache, aportes, normalizar, normalizarContas, somas, devidos, carteira, faturas, cobertura, reservasDaCompra, REF_RESERVA: C.REF_RESERVA, enviar, statusFila, limparErroFila, novoId, campos, limpar, previstoAgora, paraNumero, hojeIso, pessoaDe, PREF_CARTAO, PREF_EMP };
})();
if (typeof module !== 'undefined') module.exports = Financeiro;