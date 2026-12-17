/* Financeiro (modelo): o que é um LANÇAMENTO e as contas simples sobre eles. Usado pelos contêineres "lancamentos" e "cartao".
   Um lançamento é uma linha da fonte (aba) das transações. Os campos (papéis de coluna) do modelo pronto:
     data (quando o dinheiro entra ou sai; no cartão, o VENCIMENTO da fatura), descricao, valor (sempre positivo; quem diz se entra ou sai é o tipo),
     tipo (Entrada | Saída | Aporte | Transferência | Empréstimo | Recebimento), categoria, conta (de onde sai: conta, dinheiro ou cartão), pessoa (de QUEM é o gasto,
     vazio = meu; outra pessoa que usou meu cartão ou pediu dinheiro), destino (para onde foi um aporte: um fundo, um investimento),
     compra (a data da compra original, no cartão), parcela ('2/6'), previsto (sim/não), recebido (sim/não: a pessoa já me pagou), obs.
   Recebimento = uma pessoa me pagou (Pessoa + Data + Valor; pode ser em partes; Destino = "Cartão" ou "Empréstimo": o que ela pagou). NÃO é receita nem gasto:
   só abate o que ela deve do tipo escolhido (do mais antigo para o mais novo; sem Destino, abate o mais antigo de qualquer tipo) e volta para o dinheiro em carteira.
   Assumir: quando a pessoa não paga tudo, eu cubro a diferença. (a) AJUDEI, não quero receber: Recebimento com Destino "Assumido Cartão"/"Assumido Empréstimo" e Categoria Inadimplência;
   tira o valor da dívida dela e conta como GASTO MEU (sem mexer no dinheiro em carteira, que já tinha saído). (b) VIRA EMPRÉSTIMO: um Recebimento (Destino Cartão, Categoria Inadimplência)
   que tira o valor da parte do cartão + um Empréstimo (Categoria Inadimplência) que passa o mesmo valor para a parte do empréstimo; não é gasto.
   A dívida da pessoa tem duas partes: CARTÃO (gasto dela numa conta que é cartão de crédito) e EMPRÉSTIMO (dinheiro que dei: o resto com Pessoa).
   Contam como gasto MEU só as saídas sem pessoa; aportes, transferências e empréstimos NÃO contam como gasto; o que é de outra pessoa
   fica "a receber" até marcar como recebido. Previsto = ainda não aconteceu (vale só se a data for futura).

   Como usar:
     Financeiro.criarFonte('Lançamentos')    cria a fonte Automática com estes campos (a aba só nasce pelo botão "Criar aba no Google Sheets")
     Financeiro.CAMPOS / TIPOS               o modelo
     Financeiro.normalizar(registrosDaFonte) [{ linha, iso, descricao, valor, tipo ('entrada'|'saida'|…|''), categoria, conta, pessoa, destino, compra, parcela, previsto, recebido, obs }]
     Financeiro.somas(lancamentos, todos)    { entradas, saidas, saldo, previstas, aReceber, pessoas: { nome: pendente } } (aReceber vem de devidos(todos || lancamentos))
     Financeiro.devidos(lancamentos, ateIso) { pessoas: [{ nome, saldo, cartao: { saldo, itens }, emprestimo: { saldo, itens }, itens: [{ l, origem, restante, parcial }], pagamentos }], total, liquido } o que cada pessoa ainda deve
     Financeiro.previstoAgora(l)             true se é previsto e a data ainda não chegou
     Financeiro.paraNumero('1.234,50')       12345.0 → número (aceita vírgula ou ponto); NaN se não der
     Financeiro.hojeIso()                    'aaaa-mm-dd' de hoje (horário local)
     Financeiro.lerTabela({ exibidos, valores }, { cabecalho: true })   { rotulos, series: [{ nome, valores }] } de uma TABELA PRONTA da planilha (1ª coluna = rótulos, demais = números;
                                             lê "R$ 1.234,56", "-R$ 28,81", "41,4%" (vira 0,414) e "-"; colunas sem nenhum número são ignoradas)
     Financeiro.PRESETS                      os gráficos prontos feitos dos lançamentos: [{ id, nome, tipo, formato }]
     Financeiro.agregar(lancamentos, preset, periodo, { previstos, ehCartao })   { rotulos, series, categorias? } para o preset ('gasto-categoria' | 'gasto-mes' | 'entrada-saida' | 'saldo-mes' | 'faturas');
                                             `periodo` é o de Periodo.atual() (de/ate/inicio/tipo). Só gastos MEUS (sem pessoa); previstos de data futura ficam de fora, menos em 'faturas'.
   Carregue depois de fontes.js, antes dos contêineres. */
const Financeiro = (() => {
  const TIPOS = [['entrada', 'Entrada'], ['saida', 'Saída'], ['aporte', 'Aporte'], ['transferencia', 'Transferência'], ['emprestimo', 'Empréstimo'], ['recebimento', 'Recebimento']];
  const CAMPOS = [
    { chave: 'data', cabecalho: 'Data', tipo: 'data', obrigatorio: true },
    { chave: 'descricao', cabecalho: 'Descrição', tipo: 'texto' },
    { chave: 'valor', cabecalho: 'Valor', tipo: 'numero', obrigatorio: true },
    { chave: 'tipo', cabecalho: 'Tipo', tipo: 'categoria' },
    { chave: 'categoria', cabecalho: 'Categoria', tipo: 'categoria' },
    { chave: 'conta', cabecalho: 'Conta', tipo: 'categoria' },
    { chave: 'pessoa', cabecalho: 'Pessoa', tipo: 'texto' },
    { chave: 'destino', cabecalho: 'Destino', tipo: 'texto' },
    { chave: 'compra', cabecalho: 'Compra', tipo: 'data' },
    { chave: 'parcela', cabecalho: 'Parcela', tipo: 'texto' },
    { chave: 'previsto', cabecalho: 'Previsto', tipo: 'simnao' },
    { chave: 'recebido', cabecalho: 'Recebido', tipo: 'simnao' },
    { chave: 'obs', cabecalho: 'Observação', tipo: 'texto' },
    { chave: 'guardado', cabecalho: 'Guardado em', tipo: 'data', opcional: true }      // quando separei o dinheiro: o gasto conta nesta data
  ];
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const p2 = n => String(n).padStart(2, '0');
  const hojeIso = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const tipoChave = t => { const n = norm(t); const x = TIPOS.find(k => k[0] === n || norm(k[1]) === n); return x ? x[0] : ''; };
  const rotuloTipo = k => (TIPOS.find(x => x[0] === k) || [])[1] || '';

  function criarFonte(nome = 'Lançamentos') {                       // o id 'transacoes' fica (as telas já guardadas o usam); o nome da aba é o que aparece na planilha
    return Fontes.criar({ id: 'transacoes', nome, modo: 'auto', aba: nome, campos: CAMPOS.map(c => Object.assign({}, c)) });
  }
  // fonte criada antes da coluna "Guardado em": acrescenta o campo (a coluna na aba é você quem cria)
  function garantirCampos(id) {
    const f = Fontes.obter(id); if (!f || f.modo !== 'auto') return;
    const tem = k => f.campos.some(c => c.chave === k);
    if (tem('data') && tem('valor') && tem('tipo') && !tem('guardado')) Fontes.ajustar(id, { campos: f.campos.concat(Object.assign({}, CAMPOS.find(c => c.chave === 'guardado'))) });
  }
  // para contar GASTO: a saída minha com "Guardado em" vale nessa data. A fatura do cartão continua usando a data original.
  const porGasto = lanc => lanc.map(l => l.guardado && l.tipo === 'saida' && !l.pessoa ? Object.assign({}, l, { iso: l.guardado, previsto: l.guardado > hojeIso() }) : l);
  function paraNumero(v) {
    let s = String(v == null ? '' : v).replace(/[^\d.,-]/g, '');
    if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');   // 1.234,50 ou 1,234.50
    else if (s.includes(',')) s = s.replace(',', '.');                                           // 12,5
    return s === '' || s === '-' ? NaN : Number(s);
  }
  const simnao = v => v === true || /^(sim|s|true|1|x)$/i.test(String(v == null ? '' : v).trim());

  function normalizar(registros) {
    return (registros || []).map(r => ({
      linha: r.linha == null ? null : r.linha,
      iso: r.data && r.data.iso ? r.data.iso : '',
      descricao: String(r.descricao == null ? '' : r.descricao).trim(),
      valor: Number(r.valor),
      tipo: tipoChave(r.tipo),
      categoria: String(r.categoria == null ? '' : r.categoria).trim(),
      conta: String(r.conta == null ? '' : r.conta).trim(),
      pessoa: String(r.pessoa == null ? '' : r.pessoa).trim(),
      destino: String(r.destino == null ? '' : r.destino).trim(),
      compra: r.compra && r.compra.iso ? r.compra.iso : '',
      parcela: String(r.parcela == null ? '' : r.parcela).trim(),
      previsto: simnao(r.previsto), recebido: simnao(r.recebido),
      obs: String(r.obs == null ? '' : r.obs).trim(),
      assumido: tipoChave(r.tipo) === 'recebimento' && /^assum/.test(norm(r.destino == null ? '' : String(r.destino))),     // recebimento que eu assumi: vira gasto meu
      guardado: r.guardado && r.guardado.iso ? r.guardado.iso : ''
    })).filter(l => l.iso && Number.isFinite(l.valor));
  }
  const previstoAgora = l => l.previsto && l.iso > hojeIso();

  /* o que cada pessoa ainda me deve, em duas partes: CARTÃO (gasto dela numa conta que é cartão de crédito) e EMPRÉSTIMO (dinheiro que dei: saída ou empréstimo
     com pessoa fora do cartão). Cada recebimento abate a parte que o Destino dele diz ("Cartão" ou "Empréstimo"), das compras mais antigas para as mais novas;
     sem Destino, abate o mais antigo de qualquer parte. Pagou a mais de uma parte: o excesso não aparece (só entra em "liquido", o dinheiro de verdade).
     "liquido" e compras com Recebido = TRUE: o pagamento quita primeiro as abertas; o que sobrar é tratado como o pagamento das TRUE (que já não
     contam como dívida), e só o que passar disso é dinheiro a mais. "Assumido" e "virou empréstimo" não são dinheiro e não entram nessa sobra.
     ateIso (opcional): ignora o que for depois dessa data. Recebimento de data futura não vale ainda. */
  const cent = v => Math.round(v * 100);
  const origemDe = l => typeof Contas !== 'undefined' && Contas.ehCartao(l.conta) ? 'cartao' : 'emprestimo';
  const destinoDe = l => { const n = norm(l.destino).replace(/^assum\w*\s*/, ''); return n.startsWith('cart') ? 'cartao' : n.startsWith('empr') ? 'emprestimo' : ''; };
  function devidos(lancamentos, ateIso) {
    const grupos = new Map(), jaRecebido = new Map();               // jaRecebido: por pessoa, a soma das compras com Recebido = TRUE
    const de = nome => { const k = norm(nome); if (!grupos.has(k)) grupos.set(k, { nome, itens: [], pagamentos: [], deve: 0, pago: 0 }); return grupos.get(k); };
    (lancamentos || []).forEach(l => {
      if (!l.pessoa || (ateIso && l.iso > ateIso)) return;
      if (l.tipo === 'recebimento') { if (previstoAgora(l)) return; const g = de(l.pessoa); g.pagamentos.push(l); g.pago += cent(l.valor); }
      else if ((l.tipo === 'saida' || l.tipo === 'emprestimo') && !l.recebido) { const g = de(l.pessoa); g.itens.push(l); g.deve += cent(l.valor); }
      else if ((l.tipo === 'saida' || l.tipo === 'emprestimo') && l.recebido) { const k = norm(l.pessoa); jaRecebido.set(k, (jaRecebido.get(k) || 0) + cent(l.valor)); }
    });
    const pessoas = []; let total = 0, liquido = 0;
    grupos.forEach((g, chave) => {
      const dinheiro = g.pagamentos.filter(l => tipoRecebimento(l) === 'pagamento').reduce((s, l) => s + cent(l.valor), 0);
      const abertas = Math.max(0, g.deve - (g.pago - dinheiro)), sobra = Math.max(0, dinheiro - abertas);
      liquido += g.deve - g.pago + Math.min(sobra, jaRecebido.get(chave) || 0);
      const todos = g.itens.slice().sort((a, b) => a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : (a.linha || 0) - (b.linha || 0)).map(l => ({ l, origem: origemDe(l), orig: cent(l.valor), rest: cent(l.valor) })).filter(x => x.orig > 0);
      const abater = (lista, valor) => { let sobra = valor; lista.forEach(x => { const a = Math.min(sobra, x.rest); x.rest -= a; sobra -= a; }); };
      const pagoEm = (d, filtro) => g.pagamentos.filter(l => destinoDe(l) === d && filtro(l)).reduce((s, l) => s + cent(l.valor), 0);
      // assumir por fatura: o Destino traz o mês ("Assumido Cartão 2026-03") e o valor abate só as compras daquele mês
      const mesDe = l => (String(l.destino || '').match(/\d{4}-\d{2}/) || [''])[0], daFatura = g.pagamentos.filter(l => mesDe(l) && destinoDe(l) === 'cartao'), soltos = l => !(mesDe(l) && destinoDe(l) === 'cartao');
      daFatura.forEach(l => abater(todos.filter(x => x.origem === 'cartao' && x.l.iso.slice(0, 7) === mesDe(l)), cent(l.valor)));
      ['cartao', 'emprestimo'].forEach(o => abater(todos.filter(x => x.origem === o && x.rest > 0), pagoEm(o, soltos)));
      abater(todos.filter(x => x.rest > 0), pagoEm('', soltos));
      const abertos = todos.filter(x => x.rest > 0), mapa = x => ({ l: x.l, origem: x.origem, restante: x.rest / 100, parcial: x.rest < x.orig });
      const parte = o => { const itens = abertos.filter(x => x.origem === o); return { saldo: itens.reduce((s, x) => s + x.rest, 0) / 100, itens: itens.map(mapa) }; };
      const saldo = abertos.reduce((s, x) => s + x.rest, 0); if (!(saldo > 0)) return;
      pessoas.push({ nome: g.nome, saldo: saldo / 100, cartao: parte('cartao'), emprestimo: parte('emprestimo'), itens: abertos.map(mapa), pagamentos: g.pagamentos.slice().sort((a, b) => a.iso < b.iso ? 1 : a.iso > b.iso ? -1 : 0) });
      total += saldo;
    });
    pessoas.sort((a, b) => a.nome.localeCompare(b.nome));
    return { pessoas, total: total / 100, liquido: liquido / 100 };
  }

  // que tipo de recebimento é: 'pagamento' (ela me pagou), 'assumido' (eu cobri, vira gasto meu) ou 'convertido' (a parcela dela virou empréstimo)
  const tipoRecebimento = l => l.assumido ? 'assumido' : norm(l.categoria).includes('inadimpl') ? 'convertido' : 'pagamento';

  function somas(lancamentos, todos) {
    const s = { entradas: 0, saidas: 0, saldo: 0, previstas: 0, aReceber: 0, pessoas: {} };
    lancamentos.forEach(l => {
      if (l.assumido) { if (previstoAgora(l)) s.previstas += l.valor; else s.saidas += l.valor; return; }   // o que assumi conta como gasto meu
      if (l.pessoa) return;                                                    // gasto de outra pessoa: nunca é meu (o que ela deve vem de devidos)
      if (l.tipo === 'entrada' && !previstoAgora(l)) s.entradas += l.valor;
      else if (l.tipo === 'saida') { if (previstoAgora(l)) s.previstas += l.valor; else s.saidas += l.valor; }
    });
    s.saldo = s.entradas - s.saidas;
    // aporte líquido: aportes − retiradas (retirada = aporte negativo); não mexe no saldo. Previstos de data futura ficam à parte
    s.aportes = 0; s.aportesPrevistos = 0;
    lancamentos.forEach(l => { if (l.pessoa || l.tipo !== 'aporte') return; if (previstoAgora(l)) s.aportesPrevistos += l.valor; else s.aportes += l.valor; });
    const d = devidos(todos || lancamentos); s.aReceber = d.total; d.pessoas.forEach(p => { s.pessoas[p.nome] = p.saldo; });
    return s;
  }

  // "Em carteira": o dinheiro que sobrou fora dos investimentos = entradas − saídas minhas − o que foi investido (aportes), de todos os meses, até a data
  // dada (padrão: hoje). Retirada de investimento (aporte negativo) volta para a carteira. Sem previstos futuros; transferência, empréstimo e o que é de
  // outras pessoas não entram, como em somas().
  // O dinheiro que saiu para outras pessoas e ainda não voltou (o que elas devem, já descontados os recebimentos) sai da carteira; quando elas pagam, volta.
  function carteira(lancamentos, ateIso) {
    const ate = ateIso || hojeIso(), dentro = porGasto(lancamentos).filter(l => l.iso <= ate), s = somas(dentro), meses = new Set();
    let investido = 0;
    dentro.forEach(l => {
      if (l.pessoa || previstoAgora(l)) return;
      if (l.tipo === 'aporte') investido += l.valor;
      if (l.tipo === 'entrada' || l.tipo === 'saida' || l.tipo === 'aporte') meses.add(l.iso.slice(0, 7));
    });
    const aReceber = devidos(dentro.filter(l => !previstoAgora(l))).liquido;     // só o que já saiu de verdade
    return { total: s.saldo - investido - aReceber, entradas: s.entradas, saidas: s.saidas, investido, aReceber, meses: meses.size, ate };
  }

  /* ---------- tabela pronta da planilha (o caso de quem calcula na própria planilha) ---------- */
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

  /* ---------- gráficos prontos feitos dos lançamentos (o caso de quem usa a fonte Automática) ---------- */
  const PRESETS = [
    { id: 'gasto-categoria', nome: 'Gasto por categoria (no período)', tipo: 'barras', formato: 'moeda' },
    { id: 'gasto-mes', nome: 'Gasto por mês (no ano)', tipo: 'barras', formato: 'moeda' },
    { id: 'entrada-saida', nome: 'Entrada × saída por mês (no ano)', tipo: 'agrupadas', formato: 'moeda' },
    { id: 'saldo-mes', nome: 'Saldo por mês (no ano)', tipo: 'barras', formato: 'moeda' },
    { id: 'faturas', nome: 'Valor das faturas do cartão', tipo: 'empilhadas', formato: 'moeda' }
  ];
  function agregar(lanc, preset, per, op = {}) {
    if (preset !== 'faturas') lanc = porGasto(lanc);
    const incluirPrev = op.previstos != null ? op.previstos : preset === 'faturas';
    const ok = l => incluirPrev || !previstoAgora(l), meus = l => !l.pessoa, gastoMeu = l => (l.tipo === 'saida' && !l.pessoa) || l.assumido;
    const ehCartao = op.ehCartao || (typeof Contas !== 'undefined' ? Contas.ehCartao : () => false);
    const ano = per.inicio.getFullYear(), fMes = new Intl.DateTimeFormat(undefined, { month: 'short' }), fMesAno = new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit' });
    const p2 = n => String(n).padStart(2, '0'), chaveMes = (a, m) => a + '-' + p2(m + 1);
    const porMes = (filtro, valor) => { const v = new Array(12).fill(0); lanc.forEach(l => { if (l.iso.slice(0, 4) === String(ano) && filtro(l)) v[Number(l.iso.slice(5, 7)) - 1] += valor(l); }); return v; };
    const meses = Array.from({ length: 12 }, (_, m) => fMes.format(new Date(ano, m, 1)));
    if (preset === 'gasto-categoria') {
      const grupos = new Map();
      lanc.filter(l => gastoMeu(l) && ok(l) && l.iso >= per.de && l.iso <= per.ate).forEach(l => { const k = l.categoria || ''; grupos.set(k, (grupos.get(k) || 0) + l.valor); });
      let lista = [...grupos.entries()].sort((a, b) => b[1] - a[1]);
      if (lista.length > 12) { const resto = lista.slice(11).reduce((s, x) => s + x[1], 0); lista = lista.slice(0, 11).concat([['__outras', resto]]); }
      return { rotulos: lista.map(x => x[0] === '' ? 'Sem categoria' : x[0] === '__outras' ? 'Outras' : x[0]), categorias: lista.map(x => x[0] === '' || x[0] === '__outras' ? '' : x[0]), series: [{ nome: 'Gasto', valores: lista.map(x => x[1]) }] };
    }
    if (preset === 'gasto-mes') return { rotulos: meses, series: [{ nome: 'Gasto', valores: porMes(l => gastoMeu(l) && ok(l), l => l.valor) }] };
    if (preset === 'entrada-saida') return { rotulos: meses, series: [
      { nome: 'Entrada', papel: 'entrada', valores: porMes(l => l.tipo === 'entrada' && meus(l) && ok(l), l => l.valor) },
      { nome: 'Saída', papel: 'saida', valores: porMes(l => gastoMeu(l) && ok(l), l => l.valor) }] };
    if (preset === 'saldo-mes') { const e = porMes(l => l.tipo === 'entrada' && meus(l) && ok(l), l => l.valor), s = porMes(l => gastoMeu(l) && ok(l), l => l.valor); return { rotulos: meses, series: [{ nome: 'Saldo', valores: e.map((v, i) => v - s[i]) }] }; }
    if (preset === 'faturas') {
      const n = per.tipo === 'ano' ? 12 : 6, ms = [], minha = [], outras = [];
      for (let i = 0; i < n; i++) { const d = new Date(per.inicio.getFullYear(), per.inicio.getMonth() + i, 1); ms.push(d); minha.push(0); outras.push(0); }
      lanc.filter(l => l.tipo === 'saida' && ehCartao(l.conta)).forEach(l => { const i = ms.findIndex(d => chaveMes(d.getFullYear(), d.getMonth()) === l.iso.slice(0, 7)); if (i >= 0) (l.pessoa ? outras : minha)[i] += l.valor; });
      return { rotulos: ms.map(d => fMesAno.format(d)), series: [{ nome: 'Minha parte', papel: 'minha', valores: minha }, { nome: 'Outras pessoas', papel: 'outras', valores: outras }] };
    }
    return { rotulos: [], series: [] };
  }

  return { lerTabela, PRESETS, agregar, CAMPOS, TIPOS, criarFonte, normalizar, somas, devidos, tipoRecebimento, carteira, porGasto, garantirCampos, previstoAgora, paraNumero, hojeIso, tipoChave, rotuloTipo };
})();