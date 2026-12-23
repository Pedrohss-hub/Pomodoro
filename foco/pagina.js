/* Definição da página Foco (blocos e layout). O formato está explicado em js/paginas.js. */
const PAGINA_FOCO =
  { id: 'pomodoro', titulo: 'Pomodoro', fixa: 'pg-pomo', entre: 1,
    layouts: [
      { id: 'topo', tipo: 'coluna', largura: 'normal' },                  // o timer e as Sessões, na largura do site
      { id: 'principal', tipo: 'lateral', espaco: 1, largura: 'ampla', pilha: 2, coluna1: 26 }   // coluna estreita (calendário em cima da Agenda) + Gráficos ao lado
    ],
    containers: [
      { id: 'pomodoro-fixo', tipo: 'fixo', layout: 'topo', ordem: 1, titulo: 'Timer e Sessões', alvo: '#pg-pomo > .grade',
        painel: { botaoEm: '.timer .cat', abas: [ { rotulo: 'Tempos', secoes: [ { alvo: '#sh-tempos' } ] }, { rotulo: 'Planilha', secoes: [ { alvo: '#sh-grav' } ] }, { rotulo: 'Categorias', secoes: [ { alvo: '#sh-cats' } ] } ] } },   // ⚙ ao lado das categorias: durações e teste | onde gravar as sessões | categorias do menu
      { id: 'calendario', tipo: 'calendario', layout: 'principal', ordem: 1, titulo: 'Calendário' },   // usa os itens da Agenda (não lê a planilha)
      { id: 'agenda', tipo: 'agenda', layout: 'principal', ordem: 2, titulo: 'Agenda', vermelho: 7, amarelo: 30, concluidas: false, altura: 18 },
      { id: 'graficos', tipo: 'graficos', layout: 'principal', ordem: 3, titulo: 'Gráficos de estudo', graficos: null }   // null = lista padrão (editável no ⚙ do quadro)
    ] };