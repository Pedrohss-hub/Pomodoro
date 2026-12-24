/* HTML da página Curso e das janelas dela. Texto fixo (nada digitado pelo usuário).
   Troca as marcas vazias do index.html; precisa carregar antes de curso/grade.js. */
(() => {
  document.getElementById('pg-grade').outerHTML = `
  <div id="pg-grade" hidden>
    <div class="pl-titulo">
      <h1>Planejador de grade</h1>
    </div>
    <p class="dica" style="margin-bottom:1rem">Arraste um cartão (no celular, pela alça ⋮⋮) para o período. Toque nele para editar ou mudar o período.</p>
    <div class="pl-resumo" id="pl-resumo"></div>

    <details class="pl-reqs-box">
      <summary id="pl-reqs-sum">Optativas necessárias</summary><div class="cx-corpo">
      <div class="pl-reqs" id="pl-reqs"></div>
      <p class="dica" style="margin-top:.6rem">Contam só os créditos-aula, e só de disciplinas com período ou concluídas. Preencha créditos e blocos de cada disciplina para o contador ficar certo. Clique num bloco para ver as disciplinas dele.</p>
    </div></details>

    <div class="pl-layout">
      <aside class="box pl-banco-box" id="pl-banco-box" data-zona="banco">
        <div class="box-topo"><h2 id="pl-banco-tit">Sem período</h2><button type="button" class="mini" id="pl-nova">+ Nova</button></div>
        <input type="text" id="pl-busca" placeholder="Buscar código, nome ou bloco" autocomplete="off" aria-label="Buscar disciplina">
        <div class="pl-filtros" role="group" aria-label="Filtrar por tipo">
          <button type="button" data-f="todas" aria-pressed="true">Todas</button>
          <button type="button" data-f="obr" aria-pressed="false">Obrigatórias</button>
          <button type="button" data-f="ele" aria-pressed="false">Eletivas</button>
          <button type="button" data-f="liv" aria-pressed="false">Livres</button>
        </div>
        <select id="pl-bloco" aria-label="Filtrar por bloco"></select>
        <div class="pl-banco" id="pl-banco"></div>
      </aside>

      <section>
        <div class="pl-board" id="pl-board"></div>
        <div class="pl-legenda">
          <span><i style="background:var(--t-obr)"></i>Obrigatória</span>
          <span><i style="background:var(--t-ele)"></i>Optativa eletiva</span>
          <span><i style="background:var(--t-liv)"></i>Optativa livre</span>
          <span><i style="background:var(--ok-fundo);border:1px solid var(--ok-borda)"></i>Concluída</span>
          <span>Borda vermelha tracejada: pendente em período passado · colunas tracejadas: além do ideal</span>
        </div>
      </section>
    </div>

    <details class="pl-dados">
      <summary>Dados e backup</summary><div class="cx-corpo">
      <div class="pl-ctrl">
        <label>Período atual <select id="pl-atual"></select></label>
        <div class="pl-menu">
          <button type="button" class="pl-menu-btn" id="pl-menu-btn" aria-expanded="false" aria-controls="pl-menu-lista">Mais opções
            <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          <div class="pl-menu-lista" id="pl-menu-lista" hidden>
            <label class="teste"><input type="checkbox" id="pl-recolher"> Recolher períodos passados</label>
            <button type="button" class="pl-btn" id="pl-tabela">Editar em tabela</button>
            <button type="button" class="pl-btn js-padrao" title="Guarda a grade atual como o estado para onde &quot;Voltar ao padrão&quot; retorna">Salvar como padrão</button>
          </div>
        </div>
      </div>
      <p class="dica" style="margin-top:.75rem">A grade fica neste navegador e, com a sincronização ligada, também no seu Google Sheets. Exportar um backup de vez em quando ainda é boa ideia.</p>
      <p class="dica" id="pl-sync-info"></p>
      <p class="dica" id="pl-padrao-info"></p>
      <div class="acoes">
        <button type="button" class="pl-btn pri js-padrao">Salvar grade atual como padrão</button>
        <button type="button" class="pl-btn" id="pl-resetar">Voltar ao padrão</button>
        <button type="button" class="pl-btn" id="pl-desfazer" hidden>Desfazer último reset/importação</button>
        <button type="button" class="pl-btn pri" id="pl-sync">Sincronizar agora</button>
        <button type="button" class="pl-btn" id="pl-exportar">Exportar JSON</button>
        <button type="button" class="pl-btn" id="pl-importar">Importar JSON</button>
        <button type="button" class="pl-btn perigo" id="pl-fabrica">Restaurar padrão de fábrica</button>
        <input type="file" id="pl-arquivo" accept="application/json,.json" hidden>
      </div>
    </div></details>
  </div>`;
  document.getElementById('dlg-tab').outerHTML = `
<dialog id="dlg-tab">
  <div class="dlg-corpo">
    <div class="dlg-topo"><h2>Editar em tabela</h2><button type="button" class="fechar">Fechar</button></div>
    <p class="dica" style="margin-top:.5rem">As alterações são salvas na hora. Use Tab para ir de campo em campo. Blocos separados por vírgula: I, II, III, IV, V, VI, VII, IEE (Intro. à Educação), PSI (Psicologia), EST (Estágio).</p>
    <div class="tab-filtros">
      <input type="text" id="tab-busca" placeholder="Buscar código, nome ou bloco" autocomplete="off" aria-label="Buscar">
      <select id="tab-tipo" aria-label="Tipo"><option value="todos">Todos os tipos</option><option value="obr">Obrigatórias</option><option value="ele">Eletivas</option><option value="liv">Livres</option></select>
      <select id="tab-per" aria-label="Período"></select>
      <button type="button" class="pl-btn" id="tab-nova">+ Nova disciplina</button>
      <span class="dica" id="tab-cont"></span>
    </div>
    <p class="pl-erro" id="tab-erro" role="alert" hidden></p>
    <div class="tab-scroll"><table class="tab-tab">
      <thead><tr><th title="Concluída">✓</th><th>Código</th><th>Nome</th><th>Tipo</th><th>Cr. aula</th><th>Cr. trab.</th><th>Oferecida</th><th>Período</th><th>Blocos</th><th></th></tr></thead>
      <tbody id="tab-corpo"></tbody>
    </table></div>
  </div>
</dialog>`;
  document.getElementById('dlg-dis').outerHTML = `
<dialog id="dlg-dis">
  <div class="dlg-corpo">
    <div class="dlg-topo"><h2 id="dis-titulo">Disciplina</h2><button type="button" class="fechar">Fechar</button></div>
    <form id="f-dis" class="pl-form" autocomplete="off">
      <div class="pl-2">
        <label><span>Código</span><input type="text" id="f-cod" maxlength="20" placeholder="MAT0000"></label>
        <label><span>Tipo</span>
          <select id="f-tipo">
            <option value="obr">Obrigatória</option>
            <option value="ele">Optativa eletiva</option>
            <option value="liv">Optativa livre</option>
          </select>
        </label>
      </div>
      <label><span>Nome</span><input type="text" id="f-nome" maxlength="120"></label>
      <div class="pl-2">
        <label><span>Créditos-aula</span><input type="number" id="f-aula" min="0" max="40" step="1"></label>
        <label><span>Créditos-trabalho</span><input type="number" id="f-trab" min="0" max="40" step="1"></label>
      </div>
      <p class="dica" id="f-horas"></p>
      <label><span>Oferecida em</span>
        <select id="f-par">
          <option value="any">Todo semestre</option>
          <option value="impar">Só semestres I (1º, 3º, 5º…)</option>
          <option value="par">Só semestres P (2º, 4º, 6º…)</option>
        </select>
      </label>
      <label><span>Período</span><select id="f-per"></select></label>
      <div>
        <span style="display:block;font-weight:600;font-size:.85rem;margin-bottom:.3rem">Blocos (marque quantos valerem)</span>
        <div class="pl-blocos" id="f-blocos"></div>
      </div>
      <label><span>Nota final (0 a 10, deixe vazio se ainda não saiu)</span><input type="text" id="f-nota" inputmode="decimal"></label>
      <label><span>Observação (opcional)</span><input type="text" id="f-obs" maxlength="120"></label>
      <label class="teste"><input type="checkbox" id="f-feita"> Já concluí esta disciplina</label>
      <p class="pl-erro" id="dis-erro" role="alert" hidden></p>
      <div class="pl-btns">
        <button type="button" class="pl-btn perigo" id="dis-excluir">Excluir</button>
        <span class="grow"></span>
        <button type="button" class="pl-btn" id="dis-cancelar">Cancelar</button>
        <button type="submit" class="pl-btn pri">Salvar</button>
      </div>
    </form>
  </div>
</dialog>`;
})();