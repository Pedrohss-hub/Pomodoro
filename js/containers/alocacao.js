/* Contêiner "Alocação e meta": como o patrimônio se divide por CLASSE (rosca), quanto você quer ter em cada uma (Ideal), a diferença e quanto aportar para chegar lá,
   e a barra da META de patrimônio ("Falta"). Calcula a partir das Posições (js/core/invest.js); o Ideal por classe é digitado na própria tabela e fica na fonte "Metas".
   A meta total e a taxa de referência ficam em Configurações → Esta página → "Investimentos". Cores sempre com texto: ▲ acima do ideal, ▼ abaixo.
   Configuração: { titulo, fonte: 'posicoes', metas: 'metas' }. Grava só em fonte Automática. Criado pela tela com "+ Contêiner". Estilo: css/invest.css (iv-*). */
Containers.registrar('alocacao', ctx => {
  const h = Util.h, PADRAO = { titulo: 'Alocação e meta', fonte: '', metas: '' };
  const c = () => Object.assign({}, PADRAO, ctx.def()), fonteId = () => c().fonte || (Fontes.obter('posicoes') ? 'posicoes' : ''), metasId = () => c().metas || (Fontes.obter('metas') ? 'metas' : '');
  let msg = '', ocupado = false, grafico = null;
  const fPct = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
  const raiz = h('section', 'box iv-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="iv-titulo"></h2><div class="acoes-topo"><button type="button" class="mini iv-engrenagem" title="Configurar a alocação" aria-label="Configurar a alocação">⚙</button></div></div>
    <p class="iv-aviso" hidden></p>
    <div class="iv-meta" hidden></div>
    <div class="iv-aloc"><div class="iv-rosca"></div><div class="iv-rolagem"><table class="iv-tabela iv-classes"></table></div></div>
    <p class="iv-msg" aria-live="polite"></p>`;
  const q = s => raiz.querySelector(s);
  const aviso = t => { const a = q('.iv-aviso'); a.hidden = !t; a.textContent = t || ''; };

  function dados() {
    const r = Fontes.registrosEmCache(fonteId()); if (!r) return null;
    const m = metasId() ? Fontes.registrosEmCache(metasId()) : null, lan = Fontes.registrosEmCache('transacoes');
    const cart = Invest.carteira(r.registros, lan ? Financeiro.normalizar(lan.registros) : [], { taxa: Invest.config().taxa });
    return Invest.alocacao(cart.itens, m ? m.registros : [], { meta: Invest.config().meta });
  }
  function render() {
    q('.iv-titulo').textContent = c().titulo; q('.iv-msg').textContent = msg; aviso('');
    const meta = q('.iv-meta'), tab = q('.iv-classes'), rosca = q('.iv-rosca'); meta.replaceChildren(); meta.hidden = true; tab.replaceChildren();
    if (!fonteId()) { rosca.replaceChildren(); grafico = null; return aviso('Escolha no ⚙ a fonte das posições (a mesma da Carteira).'); }
    if (!Fontes.obter(fonteId())) { rosca.replaceChildren(); grafico = null; return aviso('A fonte escolhida não existe mais. Escolha outra no ⚙.'); }
    const a = dados(); if (!a) { rosca.replaceChildren(); grafico = null; return aviso(msg ? '' : 'Carregando…'); }
    // meta de patrimônio
    meta.hidden = false;
    if (a.meta == null) meta.append(h('p', 'dica', 'Defina a meta de patrimônio em Configurações → Esta página → “Investimentos” para ver o quanto falta.'));
    else {
      const k = h('div', 'iv-kpis'), kpi = (rot, v) => { const e = h('div', 'lc-chip'); e.append(h('span', 'lc-chip-rot', rot), Moeda.valor(v)); k.append(e); };
      kpi('Patrimônio', a.patrimonio); kpi('Meta', a.meta); kpi('Falta', a.faltaMeta);
      const barra = h('div', 'iv-progresso'); barra.setAttribute('role', 'progressbar'); barra.setAttribute('aria-valuemin', '0'); barra.setAttribute('aria-valuemax', '100'); barra.setAttribute('aria-valuenow', String(Math.round(a.pctMeta * 100)));
      const i = h('i'); i.style.width = (a.pctMeta * 100) + '%'; barra.append(i, h('span', null, a.faltaMeta === 0 ? 'Meta alcançada 🎯' : fPct.format(a.pctMeta) + ' da meta'));
      meta.append(k, barra);
    }
    // rosca por classe
    const dg = { tipo: 'rosca', rotulos: a.classes.filter(x => x.atual > 0).map(x => x.classe), series: [{ nome: 'Patrimônio', valores: a.classes.filter(x => x.atual > 0).map(x => x.atual) }], formato: 'moeda', titulo: 'Patrimônio por classe' };
    if (!grafico) { grafico = Desenho.grafico(dg); rosca.replaceChildren(grafico.el); } else { grafico.atualizar(dg); if (!rosca.contains(grafico.el)) rosca.replaceChildren(grafico.el); }
    // tabela Classe | Atual | % | Ideal | Diferença | Falta aportar
    const grava = Fontes.obter(fonteId()).modo === 'auto' && metasId() && Fontes.obter(metasId()) && Fontes.obter(metasId()).modo === 'auto';
    const thead = h('thead'), tr0 = h('tr'); ['Classe', 'Atual', '%', 'Ideal', 'Diferença', 'Falta aportar'].forEach((x, i) => { const th = h('th', i ? 'num' : '', x); th.scope = 'col'; tr0.append(th); }); thead.append(tr0); tab.append(thead);
    const corpo = h('tbody'), mo = v => { const e = h('td', 'num'); if (v == null) e.textContent = '–'; else e.append(Moeda.valor(v)); return e; };
    a.classes.forEach(x => {
      const tr = h('tr'); tr.append(h('th', 'ativo', x.classe), mo(x.atual), h('td', 'num', fPct.format(x.pct)));
      const td = h('td', 'num');
      if (grava && x.classe !== 'Sem classe') { const i = h('input'); i.type = 'text'; i.inputMode = 'decimal'; i.className = 'iv-ideal'; i.value = x.ideal == null ? '' : String(x.ideal).replace('.', ','); i.placeholder = '–'; i.setAttribute('aria-label', 'Ideal de ' + x.classe); i.onchange = () => definirIdeal(x.classe, i.value); td.append(i); }
      else if (x.ideal == null) td.textContent = '–'; else td.append(Moeda.valor(x.ideal));
      const dif = h('td', 'num ' + (x.diferenca == null || x.diferenca === 0 ? '' : x.diferenca > 0 ? 'sobe' : 'desce'));
      if (x.diferenca == null) dif.textContent = '–'; else dif.append(x.diferenca > 0 ? '▲ ' : x.diferenca < 0 ? '▼ ' : '', Moeda.valor(Math.abs(x.diferenca)));
      tr.append(td, dif, mo(x.falta)); corpo.append(tr);
    });
    if (!a.classes.length) { const tr = h('tr'), t = h('td'); t.colSpan = 6; t.className = 'nada'; t.textContent = 'Sem ativos com valor ainda. Cadastre-os na Carteira.'; tr.append(t); corpo.append(tr); }
    tab.append(corpo);
  }
  const erroTxt = e => /internet|conexão/i.test((e && e.message) || '') ? 'Sem conexão: nada foi alterado.' : (e && e.message) || 'erro desconhecido';
  async function definirIdeal(classe, texto) {
    if (ocupado) return; const t = String(texto).trim(), n = t === '' ? '' : Invest.paraNumero(t);
    if (n !== '' && (!Number.isFinite(n) || n < 0)) { msg = 'Confira o valor do ideal.'; return render(); }
    ocupado = true; msg = 'Salvando…'; render();
    try {
      const reg = Fontes.registrosEmCache(metasId()), ja = reg && reg.registros.find(r => String(r.classe || '').trim() === classe);
      if (ja && ja.linha != null) await Fontes.atualizar(metasId(), ja.linha, { ideal: n }); else if (n !== '') await Fontes.gravar(metasId(), { classe, ideal: n });
      msg = '';
    } catch (err) { msg = erroTxt(err); }
    ocupado = false; render(); try { await Fontes.ler(metasId(), { forcar: true }); } catch (e) { /* relê na próxima */ } render();
  }
  async function carregar(forcar) {
    if (!fonteId()) return render();
    try { await Fontes.ler(fonteId(), { forcar: !!forcar }); if (metasId()) await Fontes.ler(metasId(), { forcar: !!forcar }); if (Fontes.obter('transacoes')) await Fontes.ler('transacoes', {}); msg = ''; } catch (err) { msg = 'Não consegui ler: ' + erroTxt(err); }
    render();
  }
  const mudar = (k, v) => { ctx.ajustar({ [k]: v }); render(); Painel.titulo(c().titulo); };
  const CAMPOS = [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    FontesUI.campo({ valor: () => fonteId(), get eu() { return c().titulo; }, nenhuma: 'Nenhuma (escolha uma)', aoEscolher: id => { ctx.ajustar({ fonte: id }); Painel.atualizar(); carregar(); } })];
  q('.iv-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Alocação · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: c, aoMudar: mudar });
  ['moeda-mudou', 'valores-ocultos', 'invest-mudou'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && ev.detail && [fonteId(), metasId(), 'transacoes'].includes(ev.detail.id)) render(); });
  document.addEventListener('fontes-mudou', () => { if (!raiz.isConnected) return; render(); if (fonteId() && !Fontes.registrosEmCache(fonteId())) carregar(); });
  return { raiz, iniciar() { render(); if (fonteId() && ctx.visivel()) carregar(); }, aparecer() { if (fonteId()) carregar(); else render(); } };
});