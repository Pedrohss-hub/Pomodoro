/* Definição da página Financeiro (blocos e layout). O formato está explicado em js/paginas.js. */
const PAGINA_FINANCAS =
  { id: 'financeiro', titulo: 'Financeiro', larga: true, abas: true, periodo: true, valores: true,
    // abas internas: um layout por aba (os nomes se mudam no Painel de layouts); a barra de período e o botão "ocultar valores" valem para a página toda
    layouts: [
      { id: 'resumo', nome: 'Resumo', tipo: 'coluna', largura: 'ampla' },
      { id: 'transacoes', nome: 'Transações', tipo: 'coluna', largura: 'ampla' },
      { id: 'cartao', nome: 'Cartão e pessoas', tipo: 'coluna', largura: 'ampla' },
      { id: 'investimentos', nome: 'Investimentos', tipo: 'coluna', largura: 'ampla' },
      { id: 'planejar', nome: 'Planejar', tipo: 'coluna', largura: 'ampla' }
    ],
    // abas que não existem mais (somem também dos layouts salvos) e para onde vão os blocos que estavam nelas
    removidas: { fundos: 'investimentos', anual: 'resumo' },
    configuracoes: [
      { id: 'moeda', titulo: 'Moeda e valores', montar: corpo => Moeda.montarSecao(corpo) },
      { id: 'invest', titulo: 'Investimentos', montar: corpo => Invest.montarSecao(corpo) }
    ],
    containers: [
      { id: 'fin-resumo', tipo: 'resumofin', layout: 'resumo', ordem: 1, titulo: 'Resumo do período' },
      { id: 'fin-graficos', tipo: 'graficosfin', layout: 'resumo', ordem: 2, titulo: 'Gráficos' },
      { id: 'fin-transacoes', tipo: 'lancamentos', layout: 'transacoes', ordem: 1, titulo: 'Lançamentos' },
      { id: 'fin-cartao', tipo: 'cartao', layout: 'cartao', ordem: 1, titulo: 'Cartão e pessoas' },
      { id: 'fin-alocacao', tipo: 'alocacao', layout: 'investimentos', ordem: 1, titulo: 'Alocação e meta' },
      { id: 'fin-carteira', tipo: 'carteira', layout: 'investimentos', ordem: 2, titulo: 'Carteira de ativos' },
      { id: 'fin-evolucao', tipo: 'evolucao', layout: 'investimentos', ordem: 3, titulo: 'Evolução da carteira' },
      { id: 'fin-anual', tipo: 'anual', layout: 'resumo', ordem: 99, titulo: 'Desempenho anual' },
      { id: 'fin-previsao', tipo: 'previsao', layout: 'planejar', ordem: 1, titulo: 'Gasto previsto' },
      { id: 'fin-salario', tipo: 'salario', layout: 'planejar', ordem: 2, titulo: 'Dividir o salário' },
      { id: 'fin-compras', tipo: 'compras', layout: 'planejar', ordem: 3, titulo: 'Lista de compras' },
      { id: 'fin-simulador', tipo: 'simulador', layout: 'planejar', ordem: 4, titulo: 'À vista × parcelado' }   // sem fonte escolhida mostra “escolha uma fonte”; as fontes financeiras vêm nas próximas etapas
    ] };