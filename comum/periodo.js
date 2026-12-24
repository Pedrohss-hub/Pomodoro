/* Período da página: "◀ março de 2026 ▶" com Mês | Trimestre | Ano, por CALENDÁRIO (nunca "últimos 30 dias").
   Uma só escolha para a página toda: quem mostra dados por período (os contêineres financeiros) pergunta aqui e se refaz no aviso 'periodo-mudou'.
   A escolha fica só neste aparelho (localStorage 'periodo-v1'); o idioma dos nomes vem do navegador (Intl).
   A página liga a barra com  periodo: true  no paginas.js (o roteador coloca a barra no topo da página, ao lado das abas).

   Como usar:
     Periodo.atual()          { tipo: 'mes'|'trimestre'|'ano', inicio: Date, fim: Date (o dia SEGUINTE ao último), de: 'aaaa-mm-dd', ate: 'aaaa-mm-dd' (último dia, incluído), rotulo, chave }
     Periodo.contem(data)     true se a data (Date ou 'aaaa-mm-dd') cai dentro do período
     Periodo.deslocado(-1)    o período anterior (mesmo formato de atual(); não muda a escolha)
     Periodo.mover(1 | -1)    vai para o período seguinte/anterior (do mesmo tipo)
     Periodo.tipo('mes')      muda o tipo, mantendo o ponto de referência
     Periodo.hoje()           volta para o período de hoje
     Periodo.barra()          cria a barra (elemento) — o roteador usa; não precisa chamar
   Aviso (evento): 'periodo-mudou'. Estilo: css/financeiro.css. */
const Periodo = (() => {
  const h = Util.h, KEY = 'periodo-v1';
  const TIPOS = [['mes', 'Mês'], ['trimestre', 'Trimestre'], ['ano', 'Ano']];
  const norm = e => ({ tipo: e.tipo, ano: e.ano, mes: e.tipo === 'ano' ? 0 : e.tipo === 'trimestre' ? Math.floor(e.mes / 3) * 3 : e.mes });
  const deHoje = tipo => { const d = new Date(); return norm({ tipo, ano: d.getFullYear(), mes: d.getMonth() }); };
  function ler() {
    try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && TIPOS.some(t => t[0] === v.tipo) && Number.isInteger(v.ano) && Number.isInteger(v.mes) && v.mes >= 0 && v.mes < 12) return norm(v); } catch (e) { /* sem valor guardado */ }
    return deHoje('mes');
  }
  let est = ler();
  const salvar = () => { try { localStorage.setItem(KEY, JSON.stringify(est)); } catch (e) { /* sem localStorage: vale só até recarregar */ } Util.avisar('periodo-mudou'); };

  const p2 = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const fMes = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }), fMesCurto = new Intl.DateTimeFormat(undefined, { month: 'short' });
  const passo = t => (t === 'ano' ? 12 : t === 'trimestre' ? 3 : 1);

  function intervalo(e) {
    const inicio = new Date(e.ano, e.mes, 1), fim = new Date(e.ano, e.mes + passo(e.tipo), 1);
    const ultimo = new Date(fim.getFullYear(), fim.getMonth(), fim.getDate() - 1);
    const rotulo = e.tipo === 'mes' ? fMes.format(inicio)
      : e.tipo === 'trimestre' ? fMesCurto.format(inicio) + '–' + fMesCurto.format(new Date(e.ano, e.mes + 2, 1)) + ' ' + e.ano : String(e.ano);
    return { tipo: e.tipo, inicio, fim, de: iso(inicio), ate: iso(ultimo), rotulo, chave: e.tipo + ':' + iso(inicio) };
  }
  const atual = () => intervalo(est);
  // o período n posições à frente (n > 0) ou atrás (n < 0) do atual, do mesmo tipo, SEM mudar a escolha (ex.: Periodo.deslocado(-1) = o período anterior)
  function deslocado(n) { const d = new Date(est.ano, est.mes + n * passo(est.tipo), 1); return intervalo(norm({ tipo: est.tipo, ano: d.getFullYear(), mes: d.getMonth() })); }
  const contem = data => { const s = typeof data === 'string' ? data.slice(0, 10) : iso(data), p = atual(); return s >= p.de && s <= p.ate; };
  function mover(n) { const d = new Date(est.ano, est.mes + n * passo(est.tipo), 1); est = norm({ tipo: est.tipo, ano: d.getFullYear(), mes: d.getMonth() }); salvar(); }
  function tipo(t) { if (!TIPOS.some(x => x[0] === t) || t === est.tipo) return; est = norm({ tipo: t, ano: est.ano, mes: est.mes }); salvar(); }
  function hoje() { est = deHoje(est.tipo); salvar(); }
  const ehHoje = () => { const a = deHoje(est.tipo); return a.ano === est.ano && a.mes === est.mes; };

  function barra() {
    const raiz = h('div', 'pg-periodo'); raiz.setAttribute('role', 'group'); raiz.setAttribute('aria-label', 'Período');
    const seg = h('div', 'pg-seg');
    const botoes = TIPOS.map(([k, rot]) => { const b = h('button', 'pg-seg-btn', rot); b.type = 'button'; b.dataset.tipo = k; b.onclick = () => tipo(k); seg.append(b); return b; });
    const ant = h('button', 'pg-seta', '◀'), prox = h('button', 'pg-seta', '▶'), rot = h('span', 'pg-rotulo'), hojeB = h('button', 'pg-hoje', 'Hoje');
    ant.type = prox.type = hojeB.type = 'button'; ant.setAttribute('aria-label', 'Período anterior'); prox.setAttribute('aria-label', 'Próximo período');
    rot.setAttribute('aria-live', 'polite');
    ant.onclick = () => mover(-1); prox.onclick = () => mover(1); hojeB.onclick = hoje;
    const nav = h('div', 'pg-nav'); nav.append(ant, rot, prox, hojeB);
    // ↻ relê da planilha, na hora, as fontes já usadas (ignora o cache de 10 min)
    const atu = h('button', 'pg-hoje', '↻ Atualizar'); atu.type = 'button'; atu.title = 'Ler a planilha de novo';
    atu.style.whiteSpace = 'normal'; atu.style.maxWidth = '100%';   // o aviso com o nome da aba não pode sair da tela
    atu.onclick = async () => {
      atu.disabled = true; atu.textContent = 'Lendo…';
      const ids = Fontes.lista().map(f => f.id).filter(id => ['pd-contas', 'pd-diario'].includes(id) || Fontes.registrosEmCache(id));
      const res = await Promise.allSettled(ids.map(id => Fontes.ler(id, { forcar: true })));
      // se alguma leitura falhar, diz qual aba da planilha e o motivo
      const falhas = res.map((r, i) => r.status === 'rejected' ? { aba: (Fontes.obter(ids[i]) || {}).aba || ids[i], motivo: (r.reason && r.reason.message) || String(r.reason) } : null).filter(Boolean);
      atu.disabled = false; atu.textContent = falhas.length ? '⚠ Falhou: ' + falhas.map(f => f.aba).join(', ') : '✓ Atualizado';
      atu.title = falhas.length ? falhas.map(f => f.aba + ': ' + f.motivo).join('\n') : 'Ler a planilha de novo';
      setTimeout(() => { atu.textContent = '↻ Atualizar'; }, falhas.length ? 10000 : 2500);
    };
    raiz.style.flexWrap = 'wrap'; raiz.style.maxWidth = '100%'; raiz.append(seg, nav, atu);
    const desenhar = () => { rot.textContent = atual().rotulo; hojeB.hidden = ehHoje(); botoes.forEach(b => { const on = b.dataset.tipo === est.tipo; b.classList.toggle('ativo', on); b.setAttribute('aria-pressed', String(on)); }); };
    document.addEventListener('periodo-mudou', desenhar); desenhar();
    return raiz;
  }

  return { atual, deslocado, contem, mover, tipo, hoje, barra };
})();