# Página Foco

Para mudar o Foco, basta esta pasta.

| Arquivo | O que é |
|---|---|
| tela.js | HTML do cronômetro, Sessões e Configurações do Foco |
| pagina.js | blocos e layout da página |
| pomodoro.js | cronômetro, sessões, conexão |
| planilha.js | envio para o Google Sheets |
| agenda, calendario, graficos (.js e .css) | os blocos |
| foco.css | visual do cronômetro e das Sessões |
| versao.js | versão e lista de arquivos |

## Regras para a conversa
- Mexa só em foco/. Se precisar mexer fora, avise antes e peça o arquivo.
- A cada mudança, aumente `versao` em versao.js. Arquivo novo: coloque na lista e no index.html (este fica fora da pasta).
- Não renomeie `$`, `LS`, `cfg` e `avisar` (pomodoro.js): o resto do site usa.
- Os estilos gerais (inclusive `li`) estão em visual/base.css. Para mudar só o Foco, sobrescreva em foco.css com `#pg-pomo`.
- Funções de fora usadas aqui: Sheets, Util, Containers, Fontes, Categorias, Painel, Armazem. Não mude a forma de chamá-las.
- Comentário em português no topo, recuo de 2 espaços, nunca innerHTML com dado digitado.