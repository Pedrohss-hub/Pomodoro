/* HTML da página Foco e das seções dela nas Configurações. Texto fixo (nada digitado pelo usuário).
   Troca as duas marcas vazias do index.html; precisa carregar antes de foco/pomodoro.js. */
(() => {
  document.getElementById('pg-pomo').outerHTML = `
  <div id="pg-pomo">
  <div class="grade">
    <section class="timer">
      <div class="modos" role="group" aria-label="Tipo de sessão">
        <button data-modo="foco" aria-pressed="true">Foco</button>
        <button data-modo="curta" aria-pressed="false">Pausa curta</button>
        <button data-modo="longa" aria-pressed="false">Pausa longa</button>
        <button data-modo="livre" aria-pressed="false" title="Conta para cima, sem tempo definido: você encerra quando quiser">Livre</button>
      </div>
      <div class="tempo" id="tempo" role="timer" aria-live="off">25:00</div>
      <p class="ciclo" id="ciclo"></p>
      <div class="cat">
        <label for="cat-btn">Categoria</label>
        <div class="dd" id="dd">
          <button type="button" class="dd-btn" id="cat-btn" aria-haspopup="listbox" aria-expanded="false"><span id="cat-txt">Estudo</span></button>
          <ul class="dd-lista" id="cat-lista" role="listbox" hidden></ul>
        </div>
        <select id="categoria" hidden></select>
        <button class="mini" id="atualizar-cats" title="Recarregar as categorias da planilha">↻</button>
      </div>
      <div class="acoes">
        <button class="principal" id="iniciar">Iniciar</button>
        <button id="encerrar" hidden>Encerrar e enviar</button>
        <button id="reiniciar">Zerar</button>
        <button class="principal" id="fim-extra" hidden>Finalizar extra</button>
        <button id="no-horario" hidden>Terminei no horário</button>
      </div>
    </section>

    <section class="box">
      <div class="box-topo"><h2>Sessões</h2><button class="mini" id="limpar-enviadas">Limpar enviadas</button></div>
      <ul id="lista"></ul>
    </section>
  </div>

  <div class="painel-estudo">
  </div>
  </div>`;
  document.getElementById('sh-tempos').outerHTML = `
      <div id="sh-tempos" class="sh-bloco">
        <h3>Duração de cada modo (minutos)</h3>
      <div class="tres">
        <div><span>Foco</span><input type="number" id="d-foco" min="1" max="180"></div>
        <div><span>Pausa curta</span><input type="number" id="d-curta" min="1" max="60"></div>
        <div><span>Pausa longa</span><input type="number" id="d-longa" min="1" max="90"></div>
      </div>
        <p class="dica">O modo Livre não tem duração: conta para cima até você encerrar.</p>
        <h3>Teste</h3>
      <label class="teste" id="selo-teste" title="Permite enviar sessões com menos de 1 minuto"><input type="checkbox" id="teste"> <span>Modo teste: permite enviar sessões com menos de 1 minuto</span></label>
        <p class="dica">Ligado, o site envia sessões de 1 segundo para a planilha, confere e apaga a linha, para você testar a conexão. O que apagar depois está na aba “Planilha”.</p>
      </div>
      <div id="sh-grav" class="sh-bloco">
        <p class="dica">Cada sessão terminada vai para uma aba da sua planilha. Escolha uma fonte de dados ou preencha a aba e as colunas (versão <b>v-generico-2</b> ou mais nova do script).</p>
        <h3>Enviar cada sessão para</h3>
        <div class="sh-2">
          <div><label class="campo" for="sh-aba">Aba de destino</label><input type="text" id="sh-aba" list="sh-abas" autocomplete="off"></div>
          <div><label class="campo" for="sh-linha">Primeira linha de dados</label><input type="number" id="sh-linha" min="1"></div>
        </div>
        <table class="sh-tab" aria-label="Colunas de destino">
          <thead><tr><td></td><td><small>Coluna (vazio = não enviar)</small></td></tr></thead>
          <tbody id="sh-campos"></tbody>
        </table>
        <div class="sh-2" style="margin-top:.6rem">
          <div><label class="campo" for="sh-tipo">Texto da coluna “Tipo”</label><input type="text" id="sh-tipo" autocomplete="off"></div>
          <div><label class="campo" for="sh-formato">Perdido e tempo líquido como</label>
            <select id="sh-formato"><option value="dia">Duração do Sheets (fração de dia)</option><option value="min">Minutos (número)</option></select></div>
        </div>
        <div style="margin-top:.6rem"><label class="campo" for="sh-apagar">Depois de enviar uma sessão de teste</label>
          <select id="sh-apagar"><option value="linha">Excluir a linha da planilha</option><option value="limpar">Só limpar as células enviadas</option><option value="nao">Não apagar</option></select>
          <p class="dica">O site confere que a linha chegou e é a da sessão antes de apagar. Precisa do script v-generico-2 ou mais novo.</p></div>
        <p class="dica" id="sh-resumo"></p>
        <p class="dica" id="sh-msg" role="status"></p>
        <div class="sh-btns"><button type="button" id="sh-buscar-abas">Buscar abas da planilha</button><button type="button" id="sh-restaurar">Limpar opções da planilha</button></div>
      </div>
      <div id="sh-cats" class="sh-bloco">
        <p class="dica">A lista do menu “Categoria” do cronômetro vem destas células da planilha.</p>
        <h3>Ler as categorias de</h3>
        <div class="sh-2">
          <div><label class="campo" for="sh-abacfg">Aba</label><input type="text" id="sh-abacfg" list="sh-abas" autocomplete="off"></div>
          <div><label class="campo" for="sh-intervalo">Células (ex.: A23:A31)</label><input type="text" id="sh-intervalo" autocomplete="off"></div>
        </div>
        <div class="sh-btns"><button type="button" id="sh-testar">Testar leitura das categorias</button></div>
        <p class="dica" id="sh-msg-cats" role="status"></p>
        <h3>Cores das categorias</h3>
        <div id="sh-cats-cores"></div>
      </div>`;
})();