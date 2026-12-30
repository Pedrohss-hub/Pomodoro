/* Contábil: partidas dobradas. Cada lançamento tira um valor da conta "de" e põe na conta "para".
   Só calcula (não lê nem grava nada). Saldos nunca são digitados.
   Conta: { nome, tipo, grupo, fechamento, vencimento, ativa }
   Lançamento: { id, data: 'aaaa-mm-dd', descricao, valor, de, para, parcelas, previsto, estorna, referencia, obs }
   Grupo "Reservado": dinheiro separado para a fatura (não conta como "em carteira"). */
const Contabil = (() => {
  const TIPOS = ['Ativo', 'Passivo', 'Receita', 'Despesa', 'Patrimônio'];
  const GRUPOS = ['Dinheiro', 'Investimento', 'A receber', 'Reservado', 'Transitória'];   // só para contas de Ativo
  const COLUNAS = {
    Contas: ['Nome', 'Tipo', 'Grupo', 'Fechamento', 'Vencimento', 'Ativa'],
    'Diário': ['ID', 'Data', 'Descrição', 'Valor', 'De', 'Para', 'Parcelas', 'Previsto', 'Estorna', 'Referência', 'Observação'],
    'Conferências': ['Data', 'Conta', 'Saldo no extrato']
  };
  const conta = (nome, tipo, grupo = '', fechamento = 0, vencimento = 0) => ({ nome, tipo, grupo, fechamento, vencimento, ativa: true });
  const planoInicial = () => [
    conta('Banco', 'Ativo', 'Dinheiro'), conta('Dinheiro', 'Ativo', 'Dinheiro'),
    conta('Reservado fatura', 'Ativo', 'Reservado'), conta('Dívida convertida', 'Ativo', 'Transitória'),
    conta('Corretora', 'Ativo', 'Investimento'), conta('CDB', 'Ativo', 'Investimento'),
    conta('Meu cartão', 'Passivo'), conta('Cartão outros', 'Passivo'),
    ...['Faculdade', 'Floricultura', 'Delivery', 'Rendimentos'].map(n => conta(n, 'Receita')),
    ...['Alimentação', 'Transporte', 'Assumidos', 'Juros', 'Perdas'].map(n => conta(n, 'Despesa')),
    conta('Saldo inicial', 'Patrimônio')
  ];

  const cent = v => Math.round(Number(v) * 100);
  const devedora = tipo => tipo === 'Ativo' || tipo === 'Despesa';   // saldo = entrou − saiu
  const validos = (lanc, ate) => lanc.filter(l => !l.previsto && (!ate || l.data <= ate));

  // saldo de cada conta em centavos; `de` e `ate` limitam o período
  function emCentavos(contas, lanc, { de, ate } = {}) {
    const mapa = new Map(contas.map(c => [c.nome, 0]));
    const tipo = new Map(contas.map(c => [c.nome, c.tipo]));
    validos(lanc, ate).filter(l => !de || l.data >= de).forEach(l => {
      [[l.para, 1], [l.de, -1]].forEach(([nome, sinal]) => {
        if (!mapa.has(nome)) throw new Error('Conta inexistente: ' + nome);
        mapa.set(nome, mapa.get(nome) + cent(l.valor) * sinal * (devedora(tipo.get(nome)) ? 1 : -1));
      });
    });
    return mapa;
  }
  const saldos = (contas, lanc, periodo) =>
    Object.fromEntries([...emCentavos(contas, lanc, periodo)].map(([n, v]) => [n, v / 100]));

  // balanço até `ate`; "a receber" negativo (pagaram a mais) vira dívida a devolver
  function balanco(contas, lanc, ate) {
    const s = emCentavos(contas, lanc, { ate });
    const t = { ativo: 0, passivo: 0, receitas: 0, despesas: 0, inicial: 0, carteira: 0, investido: 0, aReceber: 0, aDevolver: 0, reservado: 0, adiantado: 0 };
    contas.forEach(c => {
      const v = s.get(c.nome);
      if (c.tipo === 'Ativo') {
        if (c.grupo === 'A receber' && v < 0) { t.aDevolver -= v; t.passivo -= v; return; }
        t.ativo += v;
        if (c.grupo === 'Dinheiro') t.carteira += v;
        if (c.grupo === 'Investimento') t.investido += v;
        if (c.grupo === 'A receber') t.aReceber += v;
        if (c.grupo === 'Reservado') t[c.nome === CONTA_RECEBIDO ? 'adiantado' : 'reservado'] += v;   // o que outros já pagaram não é a MINHA reserva
      } else t[{ Passivo: 'passivo', Receita: 'receitas', Despesa: 'despesas', 'Patrimônio': 'inicial' }[c.tipo]] += v;
    });
    Object.keys(t).forEach(k => { t[k] /= 100; });
    return t;
  }

  function resultado(contas, lanc, de, ate) {
    const s = emCentavos(contas, lanc, { de, ate });
    const soma = tipo => contas.filter(c => c.tipo === tipo).reduce((a, c) => a + s.get(c.nome), 0);
    const r = soma('Receita'), d = soma('Despesa');
    return { receitas: r / 100, despesas: d / 100, resultado: (r - d) / 100 };
  }

  // dia do mês, preso ao último dia (31 em fevereiro vira 28 ou 29)
  function noMes(ano, mes, dia) {
    const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
    return new Date(Date.UTC(ano, mes, Math.min(dia, ultimo))).toISOString().slice(0, 10);
  }
  function vencimentos(cartao, data, n) {
    const [a, m, d] = data.split('-').map(Number);
    const temDias = cartao.fechamento && cartao.vencimento;
    let salto = 0;
    if (temDias) salto = (d > cartao.fechamento ? 1 : 0) + (cartao.vencimento > cartao.fechamento ? 0 : 1);
    return Array.from({ length: n }, (_, i) => noMes(a, m - 1 + salto + i, temDias ? cartao.vencimento : d));
  }

  // parcelas de uma compra no cartão: [{ vencimento, valor }] (centavos que sobram vão para a primeira)
  function parcelar(cartao, l) {
    const n = Math.max(1, Math.floor(l.parcelas) || 1), total = cent(l.valor), base = Math.floor(total / n);
    return vencimentos(cartao, l.data, n).map((v, i) => ({ vencimento: v, valor: (base + (i === 0 ? total - base * n : 0)) / 100 }));
  }

  /* Pagamento com referência "fatura:AAAA-MM" (mês do vencimento) abate primeiro aquela fatura; a sobra e os pagamentos sem referência quitam as mais antigas. */
  const REF_FATURA = 'fatura:';
  /* dinheiro que outra pessoa já pagou do que usou no meu cartão: não é "em carteira" (é da fatura) e também não conta como reserva para as MINHAS compras */
  const CONTA_RECEBIDO = 'Recebido para a fatura';
  // pagamento estornado e o seu estorno se anulam: os dois ficam fora das faturas
  function anulados(lanc, nome) {
    const porId = new Map(lanc.map(l => [l.id, l])), fora = new Set();
    lanc.forEach(l => {
      const p = l.estorna && porId.get(l.estorna);
      if (p && !l.previsto && !p.previsto && l.de === nome && p.para === nome && !fora.has(p.id) && cent(p.valor) === cent(l.valor)) { fora.add(p.id); fora.add(l.id); }
    });
    return fora;
  }

  // parcelas de um cartão com o que já foi pago (estorno de compra vai primeiro na própria compra):
  // [{ id (da compra), i (0, 1, 2…), n (quantas parcelas), v (vencimento), total, pago }] em centavos
  function abatidos(contas, lanc, nome, ate) {
    const cartao = contas.find(c => c.nome === nome);
    if (!cartao || cartao.tipo !== 'Passivo') throw new Error('Não é cartão: ' + nome);
    const fora = anulados(validos(lanc, ate), nome), usados = validos(lanc, ate).filter(l => !fora.has(l.id)), itens = [], creditos = [];
    usados.forEach(l => {
      if (l.de === nome) {
        const ps = parcelar(cartao, l);
        ps.forEach((p, i) => itens.push({ id: l.id, i, n: ps.length, v: p.vencimento, total: cent(p.valor), pago: 0 }));
      }
      if (l.para === nome) creditos.push(l);
    });
    itens.sort((x, y) => x.v.localeCompare(y.v));
    const abater = (lista, valor) => lista.reduce((resto, i) => {
      const a = Math.min(resto, i.total - i.pago);
      i.pago += a;
      return resto - a;
    }, valor);
    const soltos = [];
    creditos.filter(l => l.estorna).forEach(l => soltos.push(abater(itens.filter(i => i.id === l.estorna), cent(l.valor))));
    creditos.filter(l => !l.estorna).forEach(l => {
      const r = l.referencia || '', daFatura = r.startsWith(REF_FATURA) ? itens.filter(i => i.v.slice(0, 7) === r.slice(REF_FATURA.length)) : [];
      soltos.push(abater(daFatura, cent(l.valor)));
    });
    soltos.forEach(v => abater(itens, v));
    return itens;
  }

  // faturas do cartão: [{ vencimento, total, pago, aberto }]
  function faturas(contas, lanc, nome, ate) {
    const mapa = new Map();
    abatidos(contas, lanc, nome, ate).forEach(i => {
      const f = mapa.get(i.v) || { vencimento: i.v, total: 0, pago: 0 };
      f.total += i.total; f.pago += i.pago; mapa.set(i.v, f);
    });
    return [...mapa.values()].map(f => ({ vencimento: f.vencimento, total: f.total / 100, pago: f.pago / 100, aberto: (f.total - f.pago) / 100 }));
  }

  /* "Reservei": dinheiro separado em contas do grupo Reservado. Duas formas, as duas valem juntas:
       - da fatura: sem referência; entra no saldo geral e cobre as parcelas em aberto da mais antiga para a mais nova;
       - por compra: referência "reserva:<ID da compra>"; cobre primeiro as parcelas daquela compra (da mais antiga para a mais nova).
     O que foi reservado para uma compra e depois usado para pagar fatura some sozinho (nunca passa do saldo reservado nem do que falta pagar). */
  const REF_RESERVA = 'reserva:';
  const reservada = (mapa, nome) => { const c = mapa.get(nome); return !!c && c.tipo === 'Ativo' && c.grupo === 'Reservado'; };
  // reservas por compra que ainda valem (não foram estornadas), da mais antiga para a mais nova
  function reservasDaCompra(contas, lanc, id) {
    const mapa = new Map(contas.map(c => [c.nome, c])), ref = REF_RESERVA + id;
    const desfeitas = new Set(lanc.filter(l => l.estorna && l.referencia === ref).map(l => l.estorna));
    return lanc.filter(l => !l.previsto && l.referencia === ref && !l.estorna && reservada(mapa, l.para) && !desfeitas.has(l.id)).sort((a, b) => a.data < b.data ? -1 : a.data > b.data ? 1 : 0);
  }
  // quanto do reservado cobre cada parcela em aberto das MINHAS compras, em todos os cartões ativos. Valores em reais.
  // { reservado, aberto, coberto, cobreAte (vencimento da última fatura inteira coberta, ou null), cobreTudo,
  //   itens: Map('ID#i' → { aberto, coberto }), faturas: Map(vencimento → { aberto, coberto }),
  //   compras: Map(ID → { aberto, coberto, abertas (parcelas), cobertas (parcelas inteiras), n }) }
  function cobertura(contas, lanc, ate) {
    const mapa = new Map(contas.map(c => [c.nome, c])), abertos = [];
    // só as minhas compras: o que é de outra pessoa (vai para "A receber") não entra na cobertura
    const deOutros = new Set(lanc.filter(l => (mapa.get(l.para) || {}).grupo === 'A receber').map(l => l.id));
    contas.filter(c => c.tipo === 'Passivo' && c.ativa).forEach(k => abatidos(contas, lanc, k.nome, ate).forEach(i => {
      if (i.total > i.pago && !deOutros.has(i.id)) abertos.push(Object.assign({ rest: i.total - i.pago, coberto: 0 }, i));
    }));
    abertos.sort((a, b) => a.v < b.v ? -1 : a.v > b.v ? 1 : 0);
    const s = emCentavos(contas, lanc, { ate });
    let sobra = Math.max(0, contas.filter(c => reservada(mapa, c.nome) && c.nome !== CONTA_RECEBIDO).reduce((t, c) => t + s.get(c.nome), 0));
    const reservado = sobra, etiq = new Map();
    validos(lanc, ate).forEach(l => {
      if (!(l.referencia || '').startsWith(REF_RESERVA)) return;
      const id = l.referencia.slice(REF_RESERVA.length);
      if (!l.estorna && reservada(mapa, l.para)) etiq.set(id, (etiq.get(id) || 0) + cent(l.valor));
      else if (l.estorna && reservada(mapa, l.de)) etiq.set(id, (etiq.get(id) || 0) - cent(l.valor));
    });
    const porCompra = new Map();
    abertos.forEach(i => { if (!porCompra.has(i.id)) porCompra.set(i.id, []); porCompra.get(i.id).push(i); });
    const dar = (i, quanto) => { const a = Math.min(quanto, i.rest - i.coberto, sobra); i.coberto += a; sobra -= a; return a; };
    // 1) o que foi reservado para uma compra cobre aquela compra; 2) o resto do saldo cobre da mais antiga para a mais nova
    [...porCompra.entries()].filter(([id]) => (etiq.get(id) || 0) > 0).sort((a, b) => a[1][0].v < b[1][0].v ? -1 : a[1][0].v > b[1][0].v ? 1 : 0)
      .forEach(([id, its]) => { let t = etiq.get(id); its.forEach(i => { t -= dar(i, t); }); });
    abertos.forEach(i => dar(i, i.rest));
    const itens = new Map(), fats = new Map(), compras = new Map();
    let aberto = 0, coberto = 0;
    abertos.forEach(i => {
      itens.set(i.id + '#' + i.i, { aberto: i.rest / 100, coberto: i.coberto / 100 });
      const f = fats.get(i.v) || { aberto: 0, coberto: 0 }; f.aberto += i.rest; f.coberto += i.coberto; fats.set(i.v, f);
      const c = compras.get(i.id) || { aberto: 0, coberto: 0, abertas: 0, cobertas: 0, n: i.n };
      c.aberto += i.rest; c.coberto += i.coberto; c.abertas++; if (i.coberto >= i.rest) c.cobertas++; compras.set(i.id, c);
      aberto += i.rest; coberto += i.coberto;
    });
    let cobreAte = null, cobreTudo = fats.size > 0;
    for (const [v, f] of [...fats.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1)) { if (f.coberto >= f.aberto) cobreAte = v; else { cobreTudo = false; break; } }
    const reais = o => ({ aberto: o.aberto / 100, coberto: o.coberto / 100 });
    compras.forEach((c, id) => compras.set(id, Object.assign(c, reais(c))));
    fats.forEach((f, v) => fats.set(v, reais(f)));
    return { reservado: reservado / 100, aberto: aberto / 100, coberto: coberto / 100, cobreAte, cobreTudo, itens, faturas: fats, compras };
  }

  // lançamento contrário (para corrigir sem apagar)
  const estorno = (l, id, data) => ({ id, data, descricao: 'Estorno: ' + (l.descricao || l.id), valor: l.valor, de: l.para, para: l.de, estorna: l.id });

  // lista de problemas (vazia = tudo certo)
  function validar(contas, lanc) {
    const nomes = new Set(contas.map(c => c.nome)), ids = new Set(lanc.map(l => l.id)), vistos = new Set(), erros = [];
    contas.filter(c => !TIPOS.includes(c.tipo)).forEach(c => erros.push({ id: c.nome, erro: 'tipo de conta inválido' }));
    lanc.forEach(l => {
      const erro = e => erros.push({ id: l.id, erro: e });
      if (!l.id || vistos.has(l.id)) erro('ID vazio ou repetido');
      vistos.add(l.id);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(l.data || '')) erro('data inválida');
      if (!(cent(l.valor) > 0)) erro('valor não é positivo');
      if (!nomes.has(l.de)) erro('conta "De" inexistente');
      if (!nomes.has(l.para)) erro('conta "Para" inexistente');
      if (l.de === l.para) erro('"De" e "Para" iguais');
      if (l.estorna && !ids.has(l.estorna)) erro('estorna um ID que não existe');
    });
    return erros;
  }

  return { TIPOS, GRUPOS, COLUNAS, conta, planoInicial, saldos, balanco, resultado, vencimentos, parcelar, faturas, cobertura, reservasDaCompra, REF_RESERVA, REF_FATURA, CONTA_RECEBIDO, anulados, estorno, validar };
})();
if (typeof module !== 'undefined') module.exports = Contabil;