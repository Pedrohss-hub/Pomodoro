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
    const t = { ativo: 0, passivo: 0, receitas: 0, despesas: 0, inicial: 0, carteira: 0, investido: 0, aReceber: 0, aDevolver: 0, reservado: 0 };
    contas.forEach(c => {
      const v = s.get(c.nome);
      if (c.tipo === 'Ativo') {
        if (c.grupo === 'A receber' && v < 0) { t.aDevolver -= v; t.passivo -= v; return; }
        t.ativo += v;
        if (c.grupo === 'Dinheiro') t.carteira += v;
        if (c.grupo === 'Investimento') t.investido += v;
        if (c.grupo === 'A receber') t.aReceber += v;
        if (c.grupo === 'Reservado') t.reservado += v;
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

  // faturas do cartão: [{ vencimento, total, pago, aberto }]
  function faturas(contas, lanc, nome, ate) {
    const cartao = contas.find(c => c.nome === nome);
    if (!cartao || cartao.tipo !== 'Passivo') throw new Error('Não é cartão: ' + nome);
    const usados = validos(lanc, ate), itens = [], creditos = [];
    usados.forEach(l => {
      if (l.de === nome) {
        parcelar(cartao, l).forEach(p => itens.push({ id: l.id, v: p.vencimento, total: cent(p.valor), pago: 0 }));
      }
      if (l.para === nome) creditos.push(l);
    });
    itens.sort((x, y) => x.v.localeCompare(y.v));
    const abater = (lista, valor) => lista.reduce((resto, i) => {
      const a = Math.min(resto, i.total - i.pago);
      i.pago += a;
      return resto - a;
    }, valor);
    // primeiro os estornos (na própria compra), depois o resto (nas faturas mais antigas)
    const soltos = creditos.filter(l => !l.estorna).map(l => cent(l.valor));
    creditos.filter(l => l.estorna).forEach(l => soltos.push(abater(itens.filter(i => i.id === l.estorna), cent(l.valor))));
    soltos.forEach(v => abater(itens, v));
    const mapa = new Map();
    itens.forEach(i => {
      const f = mapa.get(i.v) || { vencimento: i.v, total: 0, pago: 0 };
      f.total += i.total; f.pago += i.pago; mapa.set(i.v, f);
    });
    return [...mapa.values()].map(f => ({ vencimento: f.vencimento, total: f.total / 100, pago: f.pago / 100, aberto: (f.total - f.pago) / 100 }));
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

  return { TIPOS, GRUPOS, COLUNAS, conta, planoInicial, saldos, balanco, resultado, vencimentos, parcelar, faturas, estorno, validar };
})();
if (typeof module !== 'undefined') module.exports = Contabil;