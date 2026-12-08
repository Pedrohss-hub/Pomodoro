/* Novo contêiner: criar, duplicar e apagar contêineres pela tela, sem mexer em js/paginas.js.
   Onde aparece: no modo "Editar layout" (js/core/editor-layout.js), no Painel de layouts: botão "+ Contêiner" no rodapé e, quando já existe
   algum criado por você, o grupo "Contêineres criados por você" com Duplicar e Apagar. Fora do modo de edição nada muda na tela.
   Criar: escolha o tipo, o nome, a fonte de dados (pode ficar sem, e escolher depois no ⚙ do bloco) e o layout (a área) da página.
          O bloco entra no primeiro espaço livre do layout (na grade livre) ou no fim da fila; arraste para onde quiser.
   Tipos: agenda, calendário, gráficos, "Resumo com números" (js/containers/numeros.js), "Lançamentos" e "Cartão e pessoas" (js/containers/lancamentos.js, cartao.js). Só aparecem os tipos que estão carregados.
   Guardado: Containers.criar (chave "containers" do Armazém: navegador + Sheets, como qualquer ajuste). Duplicar e apagar só valem para os criados
   por você: os de js/paginas.js nunca são apagados aqui, e NADA é apagado da planilha (a fonte e os dados continuam lá).
   Como usar (quem chama é o painel-layout.js):
     NovoConteiner.abrir(idDaPagina)                 abre o painel "Novo contêiner"
     NovoConteiner.lista(idDaPagina, aoMudar)        devolve o elemento com os criados dessa página e os botões Duplicar/Apagar
   Carregue depois de painel.js, fontes-ui.js, roteador.js e antes de js/paginas.js. */
const NovoConteiner = (() => {
  const h = Util.h;
  // tipo, nome na lista, explicação curta, título inicial, campos iniciais extras
  const TIPOS = [
    ['numeros', 'Resumo com números', 'Números calculados de uma fonte (ex.: horas de estudo na semana).', 'Resumo', {}],
    ['agenda', 'Agenda', 'Lista de compromissos lida de uma fonte.', 'Agenda', {}],
    ['calendario', 'Calendário', 'O mês com os itens de uma Agenda ou fonte.', 'Calendário', {}],
    ['graficos', 'Gráficos', 'Um quadro de gráficos (monte os gráficos no ⚙).', 'Gráficos', {}],
    ['lancamentos', 'Lançamentos (dinheiro)', 'Entradas e saídas: adicionar, editar e ver o período.', 'Lançamentos', {}],
    ['cartao', 'Cartão e pessoas', 'Faturas do cartão de crédito e quem te deve.', 'Cartão e pessoas', {}],
    ['carteira', 'Carteira de ativos', 'Suas posições (ações, fundos, renda fixa) com o resultado de cada uma.', 'Carteira de ativos', {}],
    ['alocacao', 'Alocação e meta', 'Patrimônio por classe, ideal, quanto aportar e a meta.', 'Alocação e meta', {}],
    ['evolucao', 'Evolução da carteira', 'Patrimônio ao longo do tempo: fechamentos ou reconstruído das operações.', 'Evolução da carteira', {}],
    ['anual', 'Resumo anual', 'Receita, gasto, aporte, patrimônio e rendimentos por ano.', 'Desempenho anual', {}],
    ['previsao', 'Gasto previsto (recorrente)', 'Quanto vai gastar de transporte (ou outro uso recorrente) até uma data, e quanto recarregar.', 'Gasto previsto', {}],
    ['compras', 'Lista de compras', 'O que pretende comprar, com preço, prioridade e total.', 'Lista de compras', {}],
    ['salario', 'Dividir o salário', 'Para onde vai cada parte do salário, com a sobra.', 'Dividir o salário', {}],
    ['simulador', 'À vista × parcelado', 'Juros embutidos e o que sai mais barato.', 'À vista × parcelado', {}],
    ['resumofin', 'Resumo financeiro', 'Entradas, saídas, saldo e a receber do período, com a variação.', 'Resumo do período', {}],
    ['graficosfin', 'Gráficos financeiros', 'Barras, linhas e rosca em dinheiro: de uma tabela da planilha ou dos lançamentos.', 'Gráficos financeiros', {}]
  ];
  const disponiveis = () => { const ok = new Set(Containers.tiposRegistrados()); return TIPOS.filter(t => ok.has(t[0])); };
  const rotuloDoTipo = tipo => (TIPOS.find(t => t[0] === tipo) || [])[1] || tipo;
  const proximaOrdem = (pid, layout) => {
    const m = Roteador.modelo(pid, layout);
    return Math.max(0, ...((m && m.blocos) || []).map(b => Number(Containers.def(b.id).ordem) || 0)) + 1;
  };

  function criar(pid, est) {
    const t = disponiveis().find(x => x[0] === est.tipo); if (!t) return avisar('Escolha o tipo do contêiner.');
    const layouts = Roteador.layouts(pid), layout = (layouts && layouts.layouts.some(l => l.id === est.layout)) ? est.layout : (layouts ? layouts.layouts[0].id : 'principal');
    const def = Containers.criar(Object.assign({}, t[4], { tipo: t[0], pagina: pid, layout, ordem: proximaOrdem(pid, layout), titulo: (est.titulo || '').trim() || t[3], fonte: est.fonte || '' }));
    const inst = Roteador.adicionar(pid, def);
    if (!inst) { Containers.remover(def.id); return avisar('Não consegui criar o contêiner (veja o console).'); }
    Painel.fechar();
    avisar('Contêiner criado. Arraste pela alça para mudar de lugar.');
    try { inst.raiz.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch { }
  }

  function abrir(pid) {
    const tipos = disponiveis(); if (!tipos.length) return avisar('Nenhum tipo de contêiner está disponível.');
    const L = Roteador.layouts(pid); if (!L) return;
    const est = { tipo: tipos[0][0], titulo: '', fonte: '', layout: L.layouts[0].id };
    const explica = () => (tipos.find(t => t[0] === est.tipo) || [])[2] || '';
    Painel.abrir({
      id: 'novo:' + pid, titulo: 'Novo contêiner', subtitulo: 'Página ' + pid + ' · escolha e clique em Criar', classe: 'pn-translucido',
      campos: [
        { chave: 'tipo', rotulo: 'Tipo', tipo: 'selecao', opcoes: tipos.map(t => [t[0], t[1]]), recarrega: true },
        { tipo: 'custom', montar: () => h('p', 'pn-dica', explica()) },
        { chave: 'titulo', rotulo: 'Nome do bloco', tipo: 'texto', dica: 'Vazio = o nome do tipo.' },
        FontesUI.campo({ valor: () => est.fonte, eu: 'novo contêiner', nenhuma: 'Nenhuma (escolho depois, no ⚙ do bloco)', aoEscolher: id => { est.fonte = id; Painel.atualizar(); } }),
        { chave: 'layout', rotulo: 'Em qual layout', tipo: 'selecao', opcoes: L.layouts.map(l => [l.id, l.nome || l.id]) }
      ],
      valores: () => est, aoMudar: (chave, valor) => { est[chave] = valor; if (chave === 'tipo') Painel.atualizar(); },
      botoes: [{ rotulo: 'Criar', acao: () => criar(pid, est) }]
    });
  }

  // os criados por você nesta página, com Duplicar e Apagar
  function lista(pid, aoMudar) {
    const raiz = h('div', 'nc-lista');
    const itens = Containers.criadosDa(pid);
    if (!itens.length) { raiz.append(h('p', 'pn-dica', 'Nenhum contêiner criado por você nesta página.')); return raiz; }
    raiz.append(h('p', 'pn-dica', 'Apagar tira o bloco da página; os dados da planilha e a fonte continuam como estão.'));
    itens.forEach(d => {
      const lin = h('div', 'nc-linha'), nome = h('span', 'nc-nome', (Containers.def(d.id).titulo || d.id) + ' · ' + rotuloDoTipo(d.tipo));
      const dup = h('button', 'mini', 'Duplicar'); dup.type = 'button';
      dup.onclick = () => {
        const copia = Containers.duplicar(d.id); if (!copia) return;
        Containers.ajustar(copia.id, { ordem: proximaOrdem(pid, copia.layout) });
        if (!Roteador.adicionar(pid, Object.assign({}, copia, { ordem: proximaOrdem(pid, copia.layout) }))) { Containers.remover(copia.id); return avisar('Não consegui duplicar (veja o console).'); }
        avisar('Duplicado.'); if (aoMudar) aoMudar();
      };
      const apg = h('button', 'mini nc-apagar', 'Apagar'); apg.type = 'button';
      apg.onclick = () => {
        if (!confirm('Apagar o contêiner “' + (Containers.def(d.id).titulo || d.id) + '”? Os dados da planilha não são apagados.')) return;
        Painel.fechar(); Roteador.remover(d.id); Containers.remover(d.id);
        avisar('Contêiner apagado.'); if (aoMudar) aoMudar();
      };
      lin.append(nome, dup, apg); raiz.append(lin);
    });
    return raiz;
  }

  return { abrir, lista };
})();