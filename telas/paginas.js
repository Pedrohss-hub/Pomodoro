/* Páginas e containers do site, como DADOS. Para mudar o que aparece, mexa aqui (ou, no futuro, na planilha).
   Cada container tem um "tipo" (arquivo em js/containers/) e a configuração dele.
   Dica: "ligado: false" desliga um container sem apagar nada. */
const PAGINAS = [
  PAGINA_FOCO,   // em foco/pagina.js
  PAGINA_CURSO,  // em curso/pagina-curso.js
  PAGINA_FINANCAS  // em financas/pagina-financas.js
];
/* Páginas: "fixa" aponta para uma página escrita no index.html (módulo fixo: Pomodoro, Grade). Sem "fixa", a página é criada
   sozinha só com os containers dela. "ligado: false" esconde a página sem apagar nada. "larga: true" usa a tela larga.

   LAYOUTS da página (campo "layouts"): cada página tem uma ou mais ÁREAS, de cima para baixo; cada container fica numa área (campo "layout" dele).
     id       identificador interno da área (não aparece na tela)
     nome     (opcional) o nome que aparece na tela, livre; dá-se pelo Painel de layouts (Editar layout). Sem nome, aparece o id
     tipo     'coluna' (1 coluna, o padrão) | 'duas' | 'tres' | 'quatro' | 'cinco' | 'seis' | 'lateral' (coluna estreita + o resto, como o Pomodoro)
     espaco   espaço entre os blocos DENTRO da área: 1 = normal, 0.5 = metade, 2 = dobro (soma-se ao ajuste geral de Aparência)
     largura  'ampla' (o padrão; largura grande em tela larga) | 'normal' (a largura do site)
     pilha    quantos blocos ficam empilhados na 1ª coluna (só 'lateral' e 'duas', em tela larga); o seguinte fica ao lado, na altura da pilha (padrão 1 = nenhum)
     coluna1  (só 'lateral') largura da 1ª coluna, em rem (padrão 22)
   Na página: "entre" = espaço ENTRE uma área e a outra (1 = normal). Sem "layouts", o antigo  layout: { tipo, espaco }  vale como uma área só ("principal").
   Em cada container:
     layout  o id da área onde ele fica; se faltar, a primeira
     ordem   a posição dele DENTRO da área (1, 2, 3...); se faltar, vale a posição na lista
     ocupa   quantas colunas ele ocupa (1, 2 ou 3, até o limite do tipo da área); se faltar, vale 1
   Na página, "configuracoes": [ { id, titulo, alvo | montar } ] cria seções só dela dentro das Configurações (ver js/core/configuracoes.js).
   Na página também: abas: true (uma aba por layout, só um layout aparece por vez), periodo: true (barra "◀ mês ▶" no topo) e valores: true (botão "ocultar valores"): ver js/core/roteador.js.
   Container de tipo 'fixo' leva um bloco que já está no index.html para dentro de uma área (ver js/containers/fixo.js).
   No celular e em telas estreitas cada área vira uma coluna só, seguindo a ordem.
   GRADE LIVRE (opcional): num layout, "colunas" e "linhas" (listas de tamanhos) no lugar de tipo/pilha/coluna1; e, no container, col, lin, ocupa e ocupaLin.
   Ex.: { id: 'principal', colunas: [1, 1, 1], linhas: ['auto', 'auto'] } com  agenda { col: 1, lin: 1 }, notas { col: 1, lin: 2 }, graficos { col: 3, lin: 1, ocupaLin: 2 }. Detalhes em js/core/roteador.js.

   Exemplo de página nova (cole dentro da lista acima), com duas colunas e o segundo bloco ocupando as duas:
     { id: 'financas', titulo: 'Finanças', layouts: [ { id: 'principal', tipo: 'duas', espaco: 1.5 } ], containers: [
         { id: 'agenda2', tipo: 'agenda', ordem: 1, titulo: 'Contas', aba: 'Contas', intervalo: 'A3:G' },
         { id: 'agenda3', tipo: 'agenda', ordem: 2, ocupa: 2, titulo: 'Metas', aba: 'Metas', intervalo: 'A3:G' } ] } */

// aproveita o que já estava configurado antes dos containers existirem (só vale na 1ª vez)
Roteador.iniciar(PAGINAS, { herdar: {
  agenda: () => cfg.agenda,
  graficos: () => (Array.isArray(cfg.graficos) ? { graficos: cfg.graficos } : undefined)
} });

/* Levar a configuração para outros aparelhos: ela fica salva por navegador. Copie daqui para o PAGINAS acima
   e envie ao GitHub; nos outros aparelhos use "Usar a do projeto". */
(() => {
  const area = $('#ct-saida'), msg = t => { $('#ct-msg').textContent = t; };
  $('#ct-copiar').onclick = async () => {
    const txt = JSON.stringify(Containers.todas(), null, 2);
    area.value = txt; area.hidden = false; area.focus(); area.select();
    try { await navigator.clipboard.writeText(txt); msg('Copiado. Cole no lugar da lista "containers" de js/paginas.js e envie ao GitHub.'); }
    catch { msg('Selecione o texto abaixo, copie e cole no lugar da lista "containers" de js/paginas.js.'); }
  };
  $('#ct-limpar').onclick = () => {
    if (!confirm('Apagar as mudanças feitas neste aparelho e usar a configuração de js/paginas.js? A página será recarregada.')) return;
    Containers.limparAjustes(); Roteador.limparAjustes(); location.reload();
  };
})();