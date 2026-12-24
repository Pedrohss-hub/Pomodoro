# Página Curso (na tela ainda se chama "Grade")

Para mudar o Curso, basta esta pasta.

| Arquivo | O que é |
|---|---|
| tela-curso.js | HTML do planejador e das janelas |
| pagina-curso.js | blocos e layout da página |
| grade.js | planejador |
| grade-medias.js | médias |
| semestre.js, vinculo.js, topicos.js | ligação entre disciplinas, semestres e tópicos |
| horario, notas, conteudo (.js) | os blocos |
| grade, grade-tema, semestre, conteudo (.css) | visual |
| versao-curso.js | versão e lista de arquivos |

## Regras para a conversa
- Mexa só em curso/. Se precisar mexer fora, avise antes e peça o arquivo.
- A cada mudança, aumente `versao` em versao-curso.js. Arquivo novo: coloque na lista e no index.html (este fica fora da pasta).
- `.pl-btn`, `.pl-btns` e `.pl-erro` (grade.css) são usados fora do Curso: não mude nem renomeie.
- Usa de fora: `$`, `LS`, `cfg`, `avisar` (foco/pomodoro.js), Sheets, Util, Containers, Armazem. Não mude a forma de chamá-las.
- Comentário em português no topo, recuo de 2 espaços, nunca innerHTML com dado digitado.