/* Investimentos (modelo e contas): o que é uma POSIÇÃO e como sair dela para valor atual, resultado, "Fixa" e alocação por classe.
   Duas fontes Automáticas (abas criadas só pelo botão "Criar aba no Google Sheets"; você nunca precisa abrir a planilha):
     "Posições"  (id 'posicoes'): ativo, classe, quantidade, preço médio, preço atual (a última cotação), saldo atual, atualizado em.
                 Ações/fundos negociados: quantidade + preço médio + preço atual. Renda fixa e afins: só o SALDO atual (você digita de vez em quando).
     "Metas"     (id 'metas'): classe, ideal (valor-alvo em dinheiro por classe).
   Os APORTES não ficam aqui: são lançamentos do tipo Aporte, com o ativo em "Destino" (js/core/financeiro.js). Servem para saber quanto foi investido
   em ativos sem quantidade (renda fixa) e para a coluna "Fixa".
   "Fixa" = quanto esse mesmo dinheiro estaria rendendo se tivesse ido para a renda fixa: cada aporte rende a TAXA DE REFERÊNCIA (% ao ano, que você digita
   em Configurações) com juros compostos pelos dias corridos: valor × ((1 + taxa)^(dias/365) − 1). É só uma comparação, nada é gravado na planilha.
   Configuração (Armazém, chave "invest"): { taxa: % a.a., meta: valor-alvo do patrimônio }. A chave do provedor de cotações fica SÓ neste aparelho (localStorage 'inv-chave').

   Como usar:
     Invest.CAMPOS_POSICOES / CAMPOS_METAS          o modelo das duas fontes
     Invest.criarFontes()                           cria as duas fontes (se ainda não existirem) e devolve { posicoes, metas }
     Invest.config()  Invest.definirConfig({ taxa, meta })      Invest.chave()  Invest.definirChave('…')
     Invest.carteira(registrosPosicoes, lancamentos, { taxa, hoje })   → { itens: [{ ativo, classe, linha, quantidade, precoMedio, preco, saldo, atualizado, atual, investido, resultado, resultadoPct, fixa, zerado }],
                                                          total: { atual, investido, resultado, resultadoPct, fixa } }
     Invest.alocacao(itens, registrosMetas, { meta })  → { classes: [{ classe, atual, pct, ideal, diferenca, falta }], patrimonio, meta, faltaMeta, pctMeta }
     Invest.rendimentoFixa(aportes, taxa, hoje)     soma do rendimento hipotético de [{ iso, valor }]
     Invest.paraNumero(texto)
   Carregue depois de financeiro.js. */
const Invest = (() => {
  const CAMPOS_POSICOES = [
    { chave: 'ativo', cabecalho: 'Ativo', tipo: 'texto', obrigatorio: true },
    { chave: 'classe', cabecalho: 'Classe', tipo: 'categoria' },
    { chave: 'quantidade', cabecalho: 'Quantidade', tipo: 'numero' },
    { chave: 'precoMedio', cabecalho: 'Preço médio', tipo: 'numero' },
    { chave: 'preco', cabecalho: 'Preço atual', tipo: 'numero' },
    { chave: 'saldo', cabecalho: 'Saldo atual', tipo: 'numero' },
    { chave: 'atualizado', cabecalho: 'Atualizado em', tipo: 'data' }
  ];
  const CAMPOS_METAS = [
    { chave: 'classe', cabecalho: 'Classe', tipo: 'categoria', obrigatorio: true },
    { chave: 'ideal', cabecalho: 'Ideal', tipo: 'numero' }
  ];
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const num = v => { const n = typeof v === 'number' ? v : (v == null || v === '' ? NaN : Number(v)); return Number.isFinite(n) ? n : null; };
  const paraNumero = t => (typeof Financeiro !== 'undefined' ? Financeiro.paraNumero(t) : Number(String(t).replace(',', '.')));
  const dias = (de, ate) => { const a = new Date(de + 'T12:00:00'), b = new Date(ate + 'T12:00:00'); return Math.max(0, Math.round((b - a) / 86400000)); };

  /* ---------- as contas ---------- */
  function rendimentoFixa(aportes, taxa, hoje) {
    const r = num(taxa); if (r == null || r < 0) return 0;
    return aportes.reduce((s, a) => s + a.valor * (Math.pow(1 + r / 100, dias(a.iso, hoje) / 365) - 1), 0);
  }
  function carteira(registros, lancamentos, op = {}) {
    const hoje = op.hoje || (typeof Financeiro !== 'undefined' ? Financeiro.hojeIso() : new Date().toISOString().slice(0, 10));
    const aportes = (lancamentos || []).filter(l => l.tipo === 'aporte' && l.destino);
    const itens = (registros || []).map(r => {
      const ativo = String(r.ativo == null ? '' : r.ativo).trim(); if (!ativo) return null;
      const qtd = num(r.quantidade), pm = num(r.precoMedio), preco = num(r.preco), saldo = num(r.saldo);
      const meus = aportes.filter(a => norm(a.destino) === norm(ativo));
      const somaAportes = meus.reduce((s, a) => s + a.valor, 0);
      let atual = null, investido = null;
      if (qtd != null && qtd > 0 && preco != null) { atual = qtd * preco; investido = pm != null ? qtd * pm : (meus.length ? somaAportes : null); }
      else if (qtd != null && qtd > 0 && saldo != null) { atual = saldo; investido = pm != null ? qtd * pm : (meus.length ? somaAportes : null); }
      else if (saldo != null) { atual = saldo; investido = meus.length ? somaAportes : null; }
      else if (qtd != null && qtd > 0 && pm != null) { atual = qtd * pm; investido = atual; }                         // sem cotação ainda: vale o que pagou
      const resultado = atual != null && investido != null ? atual - investido : null;
      const it = { ativo, classe: String(r.classe == null ? '' : r.classe).trim(), linha: r.linha == null ? null : r.linha, quantidade: qtd, precoMedio: pm, preco, saldo,
        atualizado: r.atualizado && r.atualizado.iso ? r.atualizado.iso : '', atual, investido, resultado, resultadoPct: resultado != null && investido ? resultado / investido : null,
        fixa: meus.length ? rendimentoFixa(meus, op.taxa, hoje) : null, zerado: !(atual > 0) };
      return it;
    }).filter(Boolean);
    const soma = (f) => itens.reduce((s, i) => s + (f(i) || 0), 0), vivos = itens.filter(i => !i.zerado);
    const comInv = vivos.filter(i => i.investido != null && i.atual != null);
    const inv = comInv.reduce((s, i) => s + i.investido, 0), res = comInv.reduce((s, i) => s + i.resultado, 0);
    return { itens, total: { atual: soma(i => i.atual), investido: inv, resultado: res, resultadoPct: inv ? res / inv : null, fixa: itens.some(i => i.fixa != null) ? soma(i => i.fixa) : null } };
  }
  function alocacao(itens, metas, op = {}) {
    const grupos = new Map(), ideais = new Map();
    (metas || []).forEach(m => { const c = String(m.classe == null ? '' : m.classe).trim(); if (c) ideais.set(c, (ideais.get(c) || 0) + (num(m.ideal) || 0)); });
    itens.forEach(i => { if (!(i.atual > 0)) return; const c = i.classe || 'Sem classe'; grupos.set(c, (grupos.get(c) || 0) + i.atual); });
    ideais.forEach((_, c) => { if (!grupos.has(c)) grupos.set(c, 0); });
    const patrimonio = [...grupos.values()].reduce((a, b) => a + b, 0);
    const classes = [...grupos.entries()].sort((a, b) => b[1] - a[1]).map(([classe, atual]) => {
      const ideal = ideais.has(classe) ? ideais.get(classe) : null;
      return { classe, atual, pct: patrimonio ? atual / patrimonio : 0, ideal, diferenca: ideal != null ? atual - ideal : null, falta: ideal != null ? Math.max(0, ideal - atual) : null };
    });
    const meta = num(op.meta) > 0 ? num(op.meta) : null;
    return { classes, patrimonio, meta, faltaMeta: meta != null ? Math.max(0, meta - patrimonio) : null, pctMeta: meta != null ? Math.min(1, patrimonio / meta) : null };
  }

  /* ---------- configuração e fontes ---------- */
  const limpar = v => ({ taxa: num(v && v.taxa) != null && num(v.taxa) >= 0 ? num(v.taxa) : 0, meta: num(v && v.meta) != null && num(v.meta) > 0 ? num(v.meta) : 0 });
  let cfg = limpar(typeof Armazem !== 'undefined' ? Armazem.obter('invest', null) : null);
  if (typeof Armazem !== 'undefined') Armazem.usar('invest', () => { cfg = limpar(Armazem.obter('invest', null)); Util.avisar('invest-mudou'); });
  const config = () => Object.assign({}, cfg);
  function definirConfig(p) { cfg = limpar(Object.assign({}, cfg, p)); Armazem.guardar('invest', cfg); Util.avisar('invest-mudou'); }
  const chave = () => { try { return localStorage.getItem('inv-chave') || ''; } catch (e) { return ''; } };
  const definirChave = v => { try { localStorage.setItem('inv-chave', String(v || '').trim()); } catch (e) { /* sem localStorage */ } };
  function criarFontes() {
    const f = { posicoes: Fontes.obter('posicoes') || Fontes.criar({ id: 'posicoes', nome: 'Posições', modo: 'auto', aba: 'Posições', campos: CAMPOS_POSICOES.map(c => Object.assign({}, c)) }),
      metas: Fontes.obter('metas') || Fontes.criar({ id: 'metas', nome: 'Metas', modo: 'auto', aba: 'Metas', campos: CAMPOS_METAS.map(c => Object.assign({}, c)) }) };
    return f;
  }
  function montarSecao(corpo) {
    const h = Util.h, c = config();
    const linha = (rot, valor, ph, aoMudar, dica) => { const l = h('label', 'fin-campo'), i = h('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = valor || ''; i.placeholder = ph; i.setAttribute('aria-label', rot); i.onchange = () => aoMudar(i.value); l.append(h('span', null, rot), i); if (dica) l.append(h('small', null, dica)); return l; };
    corpo.append(
      linha('Taxa de referência da renda fixa (% ao ano)', c.taxa ? String(c.taxa).replace('.', ',') : '', 'Ex.: 10,5', v => definirConfig({ taxa: paraNumero(v) }), 'Usada na coluna “Fixa”: quanto o mesmo dinheiro renderia na renda fixa.'),
      linha('Meta de patrimônio', c.meta ? String(c.meta).replace('.', ',') : '', 'Ex.: 10000', v => definirConfig({ meta: paraNumero(v) }), 'Aparece como “Falta” e como barra de progresso.'));
    const k = h('label', 'fin-campo'), i = h('input'); i.type = 'password'; i.autocomplete = 'off'; i.value = chave(); i.placeholder = 'Opcional'; i.setAttribute('aria-label', 'Chave do provedor de cotações'); i.onchange = () => definirChave(i.value);
    k.append(h('span', null, 'Chave do provedor de cotações (só neste aparelho)'), i, h('small', null, 'Sem chave, funcionam só alguns ativos de teste do provedor. A chave nunca vai para a planilha.')); corpo.append(k);
  }
  return { CAMPOS_POSICOES, CAMPOS_METAS, criarFontes, config, definirConfig, chave, definirChave, carteira, alocacao, rendimentoFixa, paraNumero, montarSecao };
})();