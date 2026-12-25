/* Contêiner "Alocação e meta": como o patrimônio se divide por CLASSE (rosca), quanto você quer ter em cada uma (Ideal), a diferença e quanto aportar para chegar lá,
   e a barra da META de patrimônio ("Falta"). Calcula a partir das Posições (js/core/invest.js); o Ideal por classe é digitado na própria tabela e fica na fonte "Metas".
   A meta total e a taxa de referência ficam em Configurações → Esta página → "Investimentos". Cores sempre com texto: ▲ acima do ideal, ▼ abaixo.
   Configuração: { titulo, fonte: 'posicoes', metas: 'metas' }. Grava só em fonte Automática. Criado pela tela com "+ Contêiner". Estilo: css/invest.css (iv-*). */
Containers.registrar('alocacao', ctx => {
  const h = Util.h, PADRAO = { titulo: 'Alocação e meta', fonte: '', metas: '' };
  const c = () => Object.assign({}, PADRAO, ctx.def()), fonteId = () => c().fonte || (Fontes.obter('posicoes') ? 'posicoes' : ''), metasId = () => c().metas || (Fontes.obter('metas') ? 'metas' : '');
  let msg = '', ocupado = false;
  const fPct = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
  const raiz = h('section', 'box iv-box iv-aloc');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="iv-titulo"></h2><div class="acoes-topo"><button type="button" class="mini iv-engrenagem" title="Configurar a alocação" aria-label="Configurar a alocação">⚙</button></div></div>
    <p class="iv-aviso" hidden></p>
    <div class="iv-meta" hidden></div>
    <div class="iv-classes"></div>
    <p class="iv-msg" aria-live="polite"></p>`;
  const q = s => raiz.querySelector(s);
  const aviso = t => { const a = q('.iv-aviso'); a.hidden = !t; a.textContent = t || ''; };

  function dados() {
    const r = Fontes.registrosEmCache(fonteId()); if (!r) return null;
    const m = metasId() ? Fontes.registrosEmCache(metasId()) : null, lan = Financeiro.emCache();
    const cart = Invest.carteira(r.registros, lan, { taxa: Invest.config().taxa });
    return Object.assign(Invest.alocacao(cart.itens, m ? m.registros : [], { meta: Invest.config().meta }), { cores: Invest.cores(cart.itens) });
  }
  function render() {
    q('.iv-titulo').textContent = c().titulo; q('.iv-msg').textContent = msg; aviso('');
    const meta = q('.iv-meta'), lista = q('.iv-classes'); meta.replaceChildren(); meta.hidden = true; lista.replaceChildren();
    if (!fonteId()) return aviso('Escolha no ⚙ a fonte das posições (a mesma da Carteira).');
    if (!Fontes.obter(fonteId())) return aviso('A fonte escolhida não existe mais. Escolha outra no ⚙.');
    const a = dados(); if (!a) return aviso(msg ? '' : 'Carregando…');
    const frase = (cls, ...partes) => { const e = h('p', cls); e.append(...partes); return e; };
    // meta de patrimônio
    meta.hidden = false;
    if (a.meta == null) meta.append(h('p', 'dica', 'Defina a meta de patrimônio em Configurações → Esta página → “Investimentos” para ver o quanto falta.'));
    else {
      const barra = h('div', 'iv-progresso'); barra.setAttribute('role', 'progressbar'); barra.setAttribute('aria-label', 'Meta de patrimônio'); barra.setAttribute('aria-valuemin', '0'); barra.setAttribute('aria-valuemax', '100'); barra.setAttribute('aria-valuenow', String(Math.round(a.pctMeta * 100)));
      const i = h('i'); i.style.width = (a.pctMeta * 100) + '%'; barra.append(i);
      meta.append(frase('iv-meta-topo', h('strong', null, fPct.format(a.pctMeta)), ' da meta de ', Moeda.valor(a.meta)), barra,
        a.faltaMeta === 0 ? frase('iv-sub', 'Meta alcançada 🎯') : frase('iv-sub', 'Faltam ', Moeda.valor(a.faltaMeta)));
    }
    // uma linha por classe: barra = quanto tem; traço = ideal (mesma escala para todas)
    const grava = Fontes.obter(fonteId()).modo === 'auto' && metasId() && Fontes.obter(metasId()) && Fontes.obter(metasId()).modo === 'auto';
    const escala = Math.max(1, ...a.classes.map(x => Math.max(x.atual, x.ideal || 0)));
    a.classes.forEach(x => {
      const item = h('div', 'iv-classe'); if (a.cores[x.classe]) item.style.setProperty('--iv-cor', a.cores[x.classe]);
      const topo = h('div', 'iv-classe-topo'), tem = h('span'); tem.append(Moeda.valor(x.atual), h('small', null, ' ' + fPct.format(x.pct) + ' da carteira')); topo.append(h('strong', null, x.classe), tem);
      const trilho = h('div', 'iv-trilho'); trilho.setAttribute('aria-hidden', 'true');
      const cheio = h('i'); cheio.style.width = (x.atual / escala * 100) + '%'; trilho.append(cheio);
      if (x.ideal != null) { const alvo = h('b'); alvo.style.left = (x.ideal / escala * 100) + '%'; trilho.append(alvo); }
      const pe = h('div', 'iv-classe-pe');
      const estado = x.ideal == null ? frase('iv-sub', 'Sem ideal definido') : x.diferenca < 0 ? frase('iv-acaofalta', '▼ Aportar ', Moeda.valor(x.falta)) : x.diferenca > 0 ? frase('iv-sub', '▲ ', Moeda.valor(x.diferenca), ' acima do ideal') : frase('iv-sub', 'No ideal');
      const ideal = h('label', 'iv-sub iv-alvo'); ideal.append('Ideal ');
      if (grava && x.classe !== 'Sem classe') { const i = h('input'); i.type = 'text'; i.inputMode = 'decimal'; i.className = 'iv-ideal'; i.disabled = ocupado; i.value = x.ideal == null ? '' : String(x.ideal).replace('.', ','); i.placeholder = 'definir'; i.setAttribute('aria-label', 'Ideal de ' + x.classe); i.onchange = () => definirIdeal(x.classe, i.value); ideal.append(i); }
      else ideal.append(x.ideal == null ? '–' : Moeda.valor(x.ideal));
      pe.append(estado, ideal); item.append(topo, trilho, pe); lista.append(item);
    });
    if (!a.classes.length) lista.append(h('p', 'iv-sub', 'Sem ativos com valor ainda. Cadastre-os na Carteira.'));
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
    try { await Fontes.ler(fonteId(), { forcar: !!forcar }); if (metasId()) await Fontes.ler(metasId(), { forcar: !!forcar }); await Financeiro.ler(false); msg = ''; } catch (err) { msg = 'Não consegui ler: ' + erroTxt(err); }
    render();
  }
  const mudar = (k, v) => { ctx.ajustar({ [k]: v }); render(); Painel.titulo(c().titulo); };
  const CAMPOS = [{ chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    FontesUI.campo({ valor: () => fonteId(), get eu() { return c().titulo; }, nenhuma: 'Nenhuma (escolha uma)', aoEscolher: id => { ctx.ajustar({ fonte: id }); Painel.atualizar(); carregar(); } })];
  q('.iv-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Alocação · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: c, aoMudar: mudar });
  ['moeda-mudou', 'valores-ocultos', 'invest-mudou'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && ev.detail && [fonteId(), metasId(), 'pd-diario', 'pd-contas'].includes(ev.detail.id)) render(); });
  document.addEventListener('fontes-mudou', () => { if (!raiz.isConnected) return; render(); if (fonteId() && !Fontes.registrosEmCache(fonteId())) carregar(); });
  return { raiz, iniciar() { render(); if (fonteId() && ctx.visivel()) carregar(); }, aparecer() { if (fonteId()) carregar(); else render(); } };
});