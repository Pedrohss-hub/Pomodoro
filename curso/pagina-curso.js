/* Definição da página Curso (blocos e layout). O formato está explicado em js/paginas.js. */
const PAGINA_CURSO =
  { id: 'grade', titulo: 'Grade', fixa: 'pg-grade', larga: true,
    layouts: [ { id: 'principal', colunas: [1, 1], linhas: ['auto', 'auto', 'auto', 'auto'], largura: 'normal' } ],   // de cima para baixo: médias; horário e notas; planejador; conteúdo
    containers: [
      { id: 'medias', tipo: 'fixo', layout: 'principal', ordem: 1, col: 1, lin: 1, ocupa: 2, titulo: 'Desempenho acadêmico', alvo: '#pg-grade .md' },
      { id: 'horario', tipo: 'horario', layout: 'principal', ordem: 2, col: 1, lin: 2, titulo: 'Horário das disciplinas' },
      { id: 'notas', tipo: 'notas', layout: 'principal', ordem: 3, col: 2, lin: 2, titulo: 'Notas e média' },
      { id: 'conteudo', tipo: 'conteudo', layout: 'principal', ordem: 5, col: 1, lin: 4, ocupa: 2, titulo: 'Conteúdo das disciplinas' },   // tópicos e subtópicos de cada disciplina (também dos semestres planejados); sem col/lin: entra no 1º espaço livre
      { id: 'grade-fixo', tipo: 'fixo', layout: 'principal', ordem: 4, col: 1, lin: 3, ocupa: 2, titulo: 'Planejador de grade', alvo: '#pg-grade', envolver: true, exceto: '.pl-dados',
        painel: { botaoEm: '.pl-titulo', secoes: [ { alvo: '#pg-grade .pl-dados' } ] } }   // ⚙ do planejador: Dados e backup
    ] };