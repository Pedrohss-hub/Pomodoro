/* Financeiro (modelo): o que é um LANÇAMENTO e as contas simples sobre eles. Usado pelos contêineres "lancamentos" e "cartao".
   Um lançamento é uma linha da fonte (aba) das transações. Os campos (papéis de coluna) do modelo pronto:
     data (quando o dinheiro entra ou sai; no cartão, o VENCIMENTO da fatura), descricao, valor (sempre positivo; quem diz se entra ou sai é o tipo),
     tipo (Entrada | Saída | Aporte | Transferência | Empréstimo), categoria, conta (de onde sai: conta, dinheiro ou cartão), pessoa (de QUEM é o gasto,
     vazio = meu; outra pessoa que usou meu cartão ou pediu dinheiro), destino (para onde foi um aporte: um fundo, um investimento),
     compra (a data da compra original, no cartão), parcela ('2/6'), previsto (sim/não), recebido (sim/não: a pessoa já me pagou), obs.
   Contam como gasto MEU só as saídas sem pessoa; aportes, transferências e empréstimos NÃO contam como gasto; o que é de outra pessoa
   fica "a receber" até marcar como recebido. Previsto = ainda não aconteceu (vale só se a data for futura).

   Como usar:
     Financeiro.criarFonte('Transações')     cria a fonte Automática com estes campos (a aba só nasce pelo botão "Criar aba no Google Sheets")
     Financeiro.CAMPOS / TIPOS               o modelo
     Financeiro.normalizar(registrosDaFonte) [{ linha, iso, descricao, valor, tipo ('entrada'|'saida'|…|''), categoria, conta, pessoa, destino, compra, parcela, previsto, recebido, obs }]
     Financeiro.somas(lancamentos)           { entradas, saidas, saldo, previstas, aReceber, pessoas: { nome: pendente } }
     Financeiro.previstoAgora(l)             true se é previsto e a data ainda não chegou
     Financeiro.paraNumero('1.234,50')       12345.0 → número (aceita vírgula ou ponto); NaN se não der
     Financeiro.hojeIso()                    'aaaa-mm-dd' de hoje (horário local)
   Carregue depois de fontes.js, antes dos contêineres. */
const Financeiro = (() => {
  const TIPOS = [['entrada', 'Entrada'], ['saida', 'Saída'], ['aporte', 'Aporte'], ['transferencia', 'Transferência'], ['emprestimo', 'Empréstimo']];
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
    { chave: 'obs', cabecalho: 'Observação', tipo: 'texto' }
  ];
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const p2 = n => String(n).padStart(2, '0');
  const hojeIso = () => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const tipoChave = t => { const n = norm(t); const x = TIPOS.find(k => k[0] === n || norm(k[1]) === n); return x ? x[0] : ''; };
  const rotuloTipo = k => (TIPOS.find(x => x[0] === k) || [])[1] || '';

  function criarFonte(nome = 'Transações') {
    return Fontes.criar({ id: 'transacoes', nome, modo: 'auto', aba: nome, campos: CAMPOS.map(c => Object.assign({}, c)) });
  }
  function paraNumero(v) {
    let s = String(v == null ? '' : v).replace(/[^\d.,-]/g, '');
    if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');          // 1.234,50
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
      obs: String(r.obs == null ? '' : r.obs).trim()
    })).filter(l => l.iso && Number.isFinite(l.valor));
  }
  const previstoAgora = l => l.previsto && l.iso > hojeIso();

  function somas(lancamentos) {
    const s = { entradas: 0, saidas: 0, saldo: 0, previstas: 0, aReceber: 0, pessoas: {} };
    lancamentos.forEach(l => {
      if (l.pessoa) {                                                          // gasto de outra pessoa: nunca é meu; fica a receber até marcar recebido
        if ((l.tipo === 'saida' || l.tipo === 'emprestimo') && !l.recebido) { s.aReceber += l.valor; s.pessoas[l.pessoa] = (s.pessoas[l.pessoa] || 0) + l.valor; }
        return;
      }
      if (l.tipo === 'entrada' && !previstoAgora(l)) s.entradas += l.valor;
      else if (l.tipo === 'saida') { if (previstoAgora(l)) s.previstas += l.valor; else s.saidas += l.valor; }
    });
    s.saldo = s.entradas - s.saidas;
    return s;
  }

  return { CAMPOS, TIPOS, criarFonte, normalizar, somas, previstoAgora, paraNumero, hojeIso, tipoChave, rotuloTipo };
})();