# Página Financeiro

Para mudar o Financeiro, basta esta pasta.

| Arquivo | O que é |
|---|---|
| pagina-financas.js | abas, blocos e layout |
| contabil, financeiro, invest, planejar-contas (.js) | contas e cálculos |
| os outros .js | os blocos da tela |
| financeiro, lancamentos, invest, planejar (.css) | visual |
| versao-financas.js | versão e lista de arquivos |

## Regras para a conversa
- Mexa só em financas/. Se precisar mexer fora, avise antes e peça o arquivo.
- A cada mudança, aumente `versao` em versao-financas.js. Arquivo novo: coloque na lista e no index.html (este fica fora da pasta).
- Partidas dobradas e competência: cada linha da aba Diário tira de uma conta (De) e põe em outra (Para). A aba antiga de lançamentos é histórico: não mexa.
- financeiro.css tem estilos usados pelo site todo (`.canto-btn`, `.pg-*`, `.dg-*`): não mude nem renomeie sem avisar.
- Usa de fora: `$`, `LS`, `cfg`, `avisar` (foco/pomodoro.js), Sheets, Fontes, Armazem (dados/), Util, Periodo, Moeda (comum/), Containers (blocos/), Desenho (visual/). Não mude a forma de chamá-las.
- Comentário em português no topo, recuo de 2 espaços, nunca innerHTML com dado digitado.