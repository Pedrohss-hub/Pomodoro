/* Legado: leva o "caso antigo" (os padrões que ficavam escritos no código) para a configuração GUARDADA do aparelho.
   Antes, o código vinha com nomes do dono do projeto (aba Banco, Config, Agenda, os gráficos padrão...). Agora o código não traz nada disso:
   quem é novo começa sem fonte e o site mostra "escolha uma fonte de dados".
   Este arquivo roda UMA vez por aparelho, antes do pomodoro.js, e SÓ faz algo se o aparelho já tinha sido usado (tem configuração antiga guardada):
     - pomo-cfg      -> cfg.planilha completa (aba, colunas, tipo, categorias da planilha), sem trocar o que você já tinha mudado
     - pomo-cats     -> lista de categorias do cronômetro
     - arm-containers -> Agenda (aba e células) e a lista de gráficos, só no que ainda não estava guardado
   Nada é apagado nem sobrescrito: só entra o que faltava. Num aparelho novo (nunca usado) não faz nada.
   Quando todos os seus aparelhos já tiverem aberto o site uma vez com esta versão, este arquivo pode ser apagado
   (tire também a linha dele do index.html e do sw.js). Não depende de nenhum outro arquivo. */
(() => {
  const FLAG = 'legado-caso-v1';
  const ler = k => { try { const v = localStorage.getItem(k); return v === null ? null : JSON.parse(v); } catch { return null; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento: nada a migrar */ } };
  let usado;
  try {
    if (localStorage.getItem(FLAG)) return;                                       // já feito neste aparelho
    usado = ['pomo-cfg', 'arm-containers', 'arm-paginas', 'ct-cache-agenda', 'ct-defs-v1', 'pomo-log', 'pomo-cats'].some(k => localStorage.getItem(k) !== null);
    localStorage.setItem(FLAG, '1');                                              // marca já: um aparelho novo nunca migra, nem depois de usado
  } catch { return; }
  if (!usado) return;

  const PLANILHA = { aba: 'Banco', linhaInicial: 2, tipo: 'Estudo', formatoTempo: 'dia', apagarTeste: 'linha', abaConfig: 'Config', intervalo: 'A23:A31',
    campos: { data: 'A', inicio: 'B', fim: 'C', perdido: 'D', categoria: 'E', tipo: 'F', liquido: 'G' } };
  const AGENDA = { aba: 'Agenda', intervalo: 'A3:G' };

  // cronômetro: só entra o que faltava em cfg.planilha
  const cfg = ler('pomo-cfg') || {}, antigaP = cfg.planilha || {};
  cfg.planilha = Object.assign({}, PLANILHA, antigaP, { campos: Object.assign({}, PLANILHA.campos, antigaP.campos) });
  gravar('pomo-cfg', cfg);
  if (ler('pomo-cats') === null) gravar('pomo-cats', ['Estudo']);

  // contêineres: Agenda (aba e células) e a lista de gráficos
  const col = ler('arm-containers'), dados = (col && col.dados) || {};
  const ag = dados.agenda = Object.assign({}, dados.agenda);
  Object.keys(cfg.agenda || {}).forEach(k => { if (ag[k] === undefined) ag[k] = cfg.agenda[k]; });   // configuração de antes dos contêineres existirem
  Object.keys(AGENDA).forEach(k => { if (ag[k] === undefined) ag[k] = AGENDA[k]; });
  const gf = dados.graficos = Object.assign({}, dados.graficos);
  if (!Array.isArray(gf.graficos)) {
    const p = cfg.planilha, c = String(p.campos.inicio || 'B').toUpperCase();
    gf.graficos = Array.isArray(cfg.graficos) ? cfg.graficos : [
      { id: 'g4', titulo: 'Desenvolvimento semanal', tipo: 'linhas', aba: 'Banco', intervalo: 'Q18:S25', ativo: true, imp: true },
      { id: 'g3', titulo: 'Estudo mensal anual', tipo: 'barras', aba: 'Banco', intervalo: 'Q3:S14', ativo: true },
      { id: 'g1', titulo: 'Estudo mensal', tipo: 'barras', aba: 'Banco', intervalo: 'I3:K', ativo: true },
      { id: 'g2', titulo: 'Estudo anual', tipo: 'barras', aba: 'Banco', intervalo: 'M3:O', ativo: true },
      { id: 'g5', titulo: 'Horários de início', tipo: 'histograma', aba: p.aba, intervalo: c + p.linhaInicial + ':' + c, passo: 60, ativo: true }
    ];
  }
  gravar('arm-containers', { dados, em: col ? col.em : 0 });                     // em: 0 = "nunca foi para o Sheets" (a versão de lá, se existir, vence)
})();