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

   EVOLUÇÃO (Etapa 6): mais duas fontes Automáticas.
     "Operações" (id 'operacoes'): data, ativo, tipo (Compra | Venda), quantidade, preço. É o seu histórico de negociações: com ele e os preços do passado
                 dá para RECONSTRUIR quanto a carteira valia em datas antigas (só dos ativos que têm operações).
     "Histórico" (id 'historico'): data, ativo, classe, quantidade, preço, valor. Uma linha por ativo por FECHAMENTO (o botão "Registrar fechamento" do bloco
                 Evolução grava o valor de hoje). É o que mostra a evolução real e alimenta o resumo anual.
   Os preços do passado vêm do Apps Script (ação 'historico', v-generico-5 ou mais novo; plano gratuito do brapi: só ~3 meses). O que o plano não alcança fica
   como LACUNA (nunca se inventa número).
   Como usar:
     Invest.CAMPOS_OPERACOES / CAMPOS_HISTORICO     o modelo das duas fontes novas
     Invest.operacoes(registros)                    [{ iso, ativo, tipo: 'compra'|'venda', quantidade, preco }]
     Invest.quantidadeEm(ops, ativo, iso)           quantidade que você tinha do ativo naquele dia (compras − vendas até lá)
     Invest.precoEm(serie, iso)                     último fechamento de [{ d, c }] até a data (ou null se a série ainda não começava)
     Invest.fimsDeMes(deIso, ateIso)                os últimos dias de cada mês entre as datas (e a data final)
     Invest.reconstruir(ops, series, classes, datas)  { datas, ativos: [{ ativo, classe, valores }], total, incompleto: [bool] }  (valores null = sem preço = lacuna)
     Invest.fechamentos(registrosHistorico)         [{ iso, total, porClasse: { classe: valor }, itens }] em ordem de data
     Invest.anual(lancamentos, fechamentos, { classeDe, variaveis })   linhas por ano: { ano, receita, gasto, aporte, patrimonio, variacao, rendFixa, rendVariavel }
     Invest.classes(registrosPosicoes)              { ativo: classe }
     Invest.criarFontes()                           cria também 'operacoes' e 'historico' (as que ainda não existirem)
     Invest.CAMPOS_POSICOES / CAMPOS_METAS          o modelo das duas fontes
     Invest.criarFontes()                           cria as duas fontes (se ainda não existirem) e devolve { posicoes, metas }
     Invest.config()  Invest.definirConfig({ taxa, meta })      Invest.chave()  Invest.definirChave('…')
     Invest.carteira(registrosPosicoes, lancamentos, { taxa, hoje })   → { itens: [{ ativo, classe, linha, quantidade, precoMedio, preco, saldo, atualizado, atual, investido, resultado, resultadoPct, fixa, zerado }],
                                                          total: { atual, investido, resultado, resultadoPct, fixa } }
     Invest.atualizarCdi(desde, hoje)               busca o CDI diário; a carteira usa nos saldos que têm "% do CDI"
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
    { chave: 'atualizado', cabecalho: 'Atualizado em', tipo: 'data' },
    { chave: 'cdi', cabecalho: '% do CDI', tipo: 'numero', opcional: true }
  ];
  const CAMPOS_METAS = [
    { chave: 'classe', cabecalho: 'Classe', tipo: 'categoria', obrigatorio: true },
    { chave: 'ideal', cabecalho: 'Ideal', tipo: 'numero' }
  ];
  const CAMPOS_OPERACOES = [
    { chave: 'data', cabecalho: 'Data', tipo: 'data', obrigatorio: true },
    { chave: 'ativo', cabecalho: 'Ativo', tipo: 'texto', obrigatorio: true },
    { chave: 'tipo', cabecalho: 'Tipo', tipo: 'categoria' },
    { chave: 'quantidade', cabecalho: 'Quantidade', tipo: 'numero', obrigatorio: true },
    { chave: 'preco', cabecalho: 'Preço', tipo: 'numero' }
  ];
  const CAMPOS_HISTORICO = [
    { chave: 'data', cabecalho: 'Data', tipo: 'data', obrigatorio: true },
    { chave: 'ativo', cabecalho: 'Ativo', tipo: 'texto', obrigatorio: true },
    { chave: 'classe', cabecalho: 'Classe', tipo: 'categoria' },
    { chave: 'quantidade', cabecalho: 'Quantidade', tipo: 'numero' },
    { chave: 'preco', cabecalho: 'Preço', tipo: 'numero' },
    { chave: 'valor', cabecalho: 'Valor', tipo: 'numero', obrigatorio: true }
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
  /* CDI diário do Banco Central (série 12, sem chave). Guardado neste aparelho e buscado no máximo uma vez por dia. */
  const lerCdi = () => { try { return JSON.parse(localStorage.getItem('inv-cdi')) || null; } catch (e) { return null; } };
  const br = iso => iso.split('-').reverse().join('/');
  async function atualizarCdi(desde, hoje) {
    const c = lerCdi(); if (c && c.em === hoje && c.de <= desde) return;
    const r = await fetch('https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?formato=json&dataInicial=' + br(desde) + '&dataFinal=' + br(hoje));
    if (!r.ok && r.status !== 404) throw new Error('o Banco Central respondeu ' + r.status);     // 404 = sem dia útil no período
    const v = r.ok ? (await r.json()).map(x => [String(x.data).split('/').reverse().join('-'), Number(x.valor)]).filter(x => Number.isFinite(x[1])) : [];
    try { localStorage.setItem('inv-cdi', JSON.stringify({ em: hoje, de: desde, v })); } catch (e) { /* sem localStorage */ }
  }
  // quanto 1 real virou de `desde` (saldo conferido nesse dia) até `hoje`, rendendo `pct` % do CDI
  const fatorCdi = (serie, pct, desde, hoje) => (serie || []).reduce((f, [d, v]) => (d >= desde && d < hoje ? f * (1 + v / 100 * pct / 100) : f), 1);
  function carteira(registros, lancamentos, op = {}) {
    const hoje = op.hoje || (typeof Financeiro !== 'undefined' ? Financeiro.hojeIso() : new Date().toISOString().slice(0, 10));
    const aportes = lancamentos ? Financeiro.aportes(lancamentos, hoje) : [];   // lancamentos = { contas, lanc } de Financeiro.ler
    const serie = op.cdi || (lerCdi() || {}).v;
    const itens = (registros || []).map(r => {
      const ativo = String(r.ativo == null ? '' : r.ativo).trim(); if (!ativo) return null;
      const qtd = num(r.quantidade), pm = num(r.precoMedio), preco = num(r.preco), saldo = num(r.saldo);
      const meus = aportes.filter(a => norm(a.destino) === norm(ativo));
      const somaAportes = meus.reduce((s, a) => s + a.valor, 0);
      let atual = null, investido = null;
      if (qtd != null && qtd > 0 && preco != null) { atual = qtd * preco; investido = pm != null ? qtd * pm : (meus.length ? somaAportes : null); }
      else if (qtd != null && qtd > 0 && saldo != null) { atual = saldo; investido = pm != null ? qtd * pm : (meus.length ? somaAportes : null); }
      else if (saldo != null) { const pct = num(r.cdi), de = r.atualizado && r.atualizado.iso;
        atual = pct > 0 && de ? Math.round(saldo * fatorCdi(serie, pct, de, hoje) * 100) / 100 : saldo; investido = meus.length ? somaAportes : null; }
      else if (qtd != null && qtd > 0 && pm != null) { atual = qtd * pm; investido = atual; }                         // sem cotação ainda: vale o que pagou
      const resultado = atual != null && investido != null ? atual - investido : null;
      const it = { ativo, classe: String(r.classe == null ? '' : r.classe).trim(), linha: r.linha == null ? null : r.linha, quantidade: qtd, precoMedio: pm, preco, saldo, cdi: num(r.cdi),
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

  /* ---------- investido × fundos ----------
     "Fundo" é o que você guarda para gastar depois: a posição cuja classe ou nome tem uma das palavras de `termos` (palavra inteira; "imobiliário" só conta
     se o próprio termo disser). Conta de investimento do Diário com esse nome, sem posição correspondente, também entra em fundos.
     `investido` é o valor ATUAL das posições que não são fundo; sem nenhuma posição com valor, volta para aportes − retiradas. */
  function separarFundos(itens, m, termos, ate) {
    const lista = String(termos || '').split(',').map(norm).filter(Boolean);
    const tem = (texto, t) => (' ' + norm(texto).replace(/[^a-z0-9]+/g, ' ') + ' ').includes(' ' + t.replace(/[^a-z0-9]+/g, ' ') + ' ');
    const ehFundo = (...textos) => lista.some(t => textos.some(x => tem(x, t)) && (t.includes('imobili') || !textos.some(x => norm(x).includes('imobili'))));
    const vivos = (itens || []).filter(i => i.atual > 0), deFundo = vivos.filter(i => ehFundo(i.ativo, i.classe)), outros = vivos.filter(i => !ehFundo(i.ativo, i.classe));
    let fundos = deFundo.reduce((s, i) => s + i.atual, 0), qtdFundos = deFundo.length, investido = outros.reduce((s, i) => s + i.atual, 0);
    const comCusto = outros.filter(i => i.investido != null), custo = comCusto.reduce((s, i) => s + i.investido, 0), resultado = comCusto.reduce((s, i) => s + i.resultado, 0);
    if (m) {
      const jaContados = new Set((itens || []).map(i => norm(i.ativo)).concat(deFundo.map(i => norm(i.classe))));
      const saldos = Contabil.saldos(m.contas, m.lanc, { ate });
      m.contas.filter(k => k.tipo === 'Ativo' && k.grupo === 'Investimento' && ehFundo(k.nome) && !jaContados.has(norm(k.nome))).forEach(k => { fundos += saldos[k.nome]; qtdFundos++; });
    }
    const porAportes = !vivos.length;
    if (porAportes && m) investido = Financeiro.aportes(m, ate).filter(a => !ehFundo(a.destino)).reduce((s, a) => s + a.valor, 0);
    return { investido, fundos, qtdFundos, porAportes, resultado: comCusto.length ? resultado : null, resultadoPct: custo ? resultado / custo : null,
      atualizado: outros.map(i => i.atualizado).filter(Boolean).sort().pop() || '' };
  }

  // uma cor por classe, igual na Carteira e na Alocação
  function cores(itens) {
    const paleta = ['#D99A1E', '#4C82E8', '#C45FAE', '#2A9D8F', '#D9623B', '#7C6FD6'];
    return Object.fromEntries([...new Set((itens || []).map(x => x.classe || 'Sem classe'))].sort().map((c, n) => [c, paleta[n % paleta.length]]));
  }

  /* ---------- evolução: operações, preços do passado, fechamentos ---------- */
  const p2 = n => String(n).padStart(2, '0');
  const isoDe = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  function operacoes(registros) {
    return (registros || []).map(r => {
      const iso = r.data && r.data.iso ? r.data.iso : '', ativo = String(r.ativo == null ? '' : r.ativo).trim(), q = num(r.quantidade), t = norm(r.tipo);
      if (!iso || !ativo || q == null) return null;
      return { iso, ativo, tipo: /^v/.test(t) ? 'venda' : 'compra', quantidade: Math.abs(q), preco: num(r.preco) };
    }).filter(Boolean).sort((a, b) => a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0);
  }
  const quantidadeEm = (ops, ativo, iso) => ops.filter(o => norm(o.ativo) === norm(ativo) && o.iso <= iso).reduce((s, o) => s + (o.tipo === 'venda' ? -o.quantidade : o.quantidade), 0);
  function precoEm(serie, iso) {
    let r = null; for (const p of serie || []) { if (p.d <= iso) r = p.c; else break; } return r;
  }
  function fimsDeMes(deIso, ateIso) {
    if (!deIso || !ateIso || deIso > ateIso) return [];
    const [a, m] = deIso.split('-').map(Number), out = []; let d = new Date(a, m - 1, 0);                    // último dia do mês anterior ao de início
    for (let i = 0; i < 600; i++) { d = new Date(d.getFullYear(), d.getMonth() + 2, 0); const iso = isoDe(d); if (iso >= ateIso) break; out.push(iso); }
    out.push(ateIso); return out;
  }
  function reconstruir(ops, series, classes, datas) {
    const ativos = [...new Set(ops.map(o => o.ativo))];
    const linhas = ativos.map(ativo => ({ ativo, classe: (classes && classes[ativo]) || '', valores: datas.map(iso => {
      const q = quantidadeEm(ops, ativo, iso); if (!(q > 0)) return 0;
      const p = precoEm((series || {})[ativo.toUpperCase()] || (series || {})[ativo], iso); return p == null ? null : q * p; }) }));
    const total = datas.map((_, i) => linhas.reduce((s, l) => s + (l.valores[i] || 0), 0));
    const incompleto = datas.map((_, i) => linhas.some(l => l.valores[i] === null));
    return { datas, ativos: linhas, total, incompleto };
  }
  function fechamentos(registros) {
    const m = new Map();
    (registros || []).forEach(r => {
      const iso = r.data && r.data.iso ? r.data.iso : '', valor = num(r.valor); if (!iso || valor == null) return;
      if (!m.has(iso)) m.set(iso, { iso, total: 0, porClasse: {}, itens: [] });
      const f = m.get(iso), classe = String(r.classe == null ? '' : r.classe).trim() || 'Sem classe';
      f.total += valor; f.porClasse[classe] = (f.porClasse[classe] || 0) + valor; f.itens.push({ ativo: String(r.ativo || '').trim(), classe, valor, quantidade: num(r.quantidade) });
    });
    return [...m.values()].sort((a, b) => a.iso < b.iso ? -1 : 1);
  }
  const classes = registros => { const o = {}; (registros || []).forEach(r => { const a = String(r.ativo == null ? '' : r.ativo).trim(); if (a) o[a] = String(r.classe == null ? '' : r.classe).trim(); }); return o; };
  function anual(lanc, fechs, op = {}) {
    const variaveis = new Set((op.variaveis || []).map(norm)), ehVar = c => variaveis.has(norm(c));
    const classeDe = op.classeDe || (() => '');
    const anos = new Set(); ((lanc && lanc.lanc) || []).forEach(l => anos.add(Number(l.data.slice(0, 4)))); (fechs || []).forEach(f => anos.add(Number(f.iso.slice(0, 4))));
    const ultimoAte = iso => { let r = null; (fechs || []).forEach(f => { if (f.iso <= iso) r = f; }); return r; };
    const hoje = (typeof Financeiro !== 'undefined' ? Financeiro.hojeIso() : isoDe(new Date()));
    return [...anos].filter(a => a > 1900).sort((a, b) => a - b).map(ano => {
      const s = lanc ? Financeiro.somas(lanc, ano + '-01-01', ano + '-12-31') : { entradas: 0, saidas: 0 };   // receita e gasto na data da compra
      const fimAno = ultimoAte(ano + '-12-31'), fimAnt = ultimoAte((ano - 1) + '-12-31');
      const pat = fimAno && fimAno.iso.startsWith(String(ano)) ? fimAno.total : null, patAnt = fimAnt && fimAnt.iso.startsWith(String(ano - 1)) ? fimAnt.total : null;
      const aportes = lanc ? Financeiro.aportes(lanc, hoje).filter(a => a.iso.startsWith(String(ano))) : [];
      let rendFixa = null, rendVar = null;
      if (pat != null && patAnt != null) {                      // rendimento = quanto a classe cresceu além do que você aportou nela
        const cres = (grupo) => Object.keys(Object.assign({}, fimAno.porClasse, fimAnt.porClasse)).filter(c => grupo(c)).reduce((s, c) => s + (fimAno.porClasse[c] || 0) - (fimAnt.porClasse[c] || 0), 0);
        const ap = grupo => aportes.filter(l => grupo(classeDe(l.destino))).reduce((s, l) => s + l.valor, 0);
        rendFixa = cres(c => !ehVar(c)) - ap(c => !ehVar(c)); rendVar = cres(ehVar) - ap(ehVar);
      }
      return { ano, receita: s.entradas, gasto: s.saidas, aporte: aportes.reduce((s, l) => s + l.valor, 0), patrimonio: pat,
        variacao: pat != null && patAnt ? (pat - patAnt) / patAnt : null, rendFixa, rendVariavel: rendVar };
    });
  }

  /* ---------- desempenho num período: o que você pôs × o que rendeu ----------
     Começo = último fechamento até `de` (se não houver, o primeiro dentro do período).
     TOTAL: rendimento = valor de hoje − valor do começo − (aportes − retiradas do Diário). Retirada nunca vira prejuízo.
     Por ativo: só quem tem quantidade (compras e vendas aparecem na mudança de quantidade entre fechamentos). Saldos (renda fixa e guardados) ficam JUNTOS numa
     linha, porque o Diário costuma usar uma conta só e não diz de qual saiu o dinheiro; com "% do CDI" há também uma estimativa por ativo (`cdiDe`).
     pct = Dietz simples (começando do zero: sobre o que foi aportado). */
  function desempenho({ itens, fechs, aportes, serie, de, hoje }) {
    const antes = (fechs || []).filter(f => f.iso <= de).pop(), base = antes || (fechs || []).find(f => f.iso > de && f.iso < hoje) || null;
    const inicio = base ? base.iso : de, temCdi = (serie || []).some(([d]) => d >= inicio && d < hoje);
    const soma = (l, f) => l.reduce((s, x) => s + f(x), 0), pct = (r, v0, ap) => { const d = v0 > 0 ? v0 + Math.max(0, ap) / 2 : ap; return d > 0 ? r / d : null; };
    const vivos = (itens || []).filter(x => !x.zerado);
    const passos = base ? [base].concat(fechs.filter(f => f.iso > base.iso && f.iso < hoje), [{ iso: hoje, itens: vivos.map(x => ({ ativo: x.ativo, valor: x.atual, quantidade: x.quantidade })) }]) : [];
    const de1 = (f, k) => f.itens.find(x => norm(x.ativo) === k), nomes = new Map();
    passos.forEach(f => f.itens.forEach(x => nomes.set(norm(x.ativo), x.ativo)));
    const linhas = [], saldos = [];
    nomes.forEach((ativo, k) => {
      const pontos = passos.map(f => de1(f, k)), v0 = pontos[0] ? pontos[0].valor : 0, fim = pontos[pontos.length - 1] ? pontos[pontos.length - 1].valor : 0;
      if (!pontos.some(p => p && p.quantidade > 0)) { saldos.push({ ativo, v0, fim, pontos }); return; }
      let ap = 0, q = (pontos[0] && pontos[0].quantidade) || 0, preco = q ? v0 / q : 0;
      pontos.slice(1).forEach(p => { const q1 = (p && p.quantidade) || 0, p1 = q1 ? p.valor / q1 : preco; ap += (q1 - q) * p1; q = q1; preco = p1; });
      // comprado todo dentro do período e sem venda: o custo exato é quantidade × preço médio
      const atual = vivos.find(x => norm(x.ativo) === k), qs = pontos.map(p => (p && p.quantidade) || 0);
      if (!qs[0] && atual && atual.precoMedio != null && atual.quantidade > 0 && qs.every((x, n) => !n || x >= qs[n - 1])) ap = atual.quantidade * atual.precoMedio;
      if (!v0 && !fim && Math.abs(ap) < 0.005) return;                        // comprado e vendido pelo mesmo valor dentro do período: nada a mostrar
      linhas.push({ ativo, inicio: v0, fim, aportes: ap, rendimento: fim - v0 - ap, pct: pct(fim - v0 - ap, v0, ap) });
    });
    const t = { inicio: soma(base ? base.itens : [], x => x.valor), fim: base ? soma(vivos, x => x.atual) : 0 };
    t.aportes = soma((aportes || []).filter(a => a.iso > inicio && a.iso <= hoje), a => a.valor);
    t.rendimento = t.fim - t.inicio - t.aportes; t.pct = pct(t.rendimento, t.inicio, t.aportes);
    let guardados = null;
    if (saldos.length) {
      const v0 = soma(saldos, x => x.v0), fim = soma(saldos, x => x.fim), rend = t.rendimento - soma(linhas, l => l.rendimento), ap = fim - v0 - rend;
      const cdiDe = [];
      if (temCdi) saldos.forEach(x => {
        const i = vivos.find(y => norm(y.ativo) === norm(x.ativo)); if (!i || !(i.cdi > 0)) return;
        // rende sobre o saldo que havia em cada trecho entre fechamentos
        cdiDe.push({ ativo: x.ativo, rendimento: soma(x.pontos.slice(0, -1).map((p, n) => (p ? p.valor : 0) * (fatorCdi(serie, i.cdi, passos[n].iso, passos[n + 1].iso) - 1)), v => v) });
      });
      guardados = { nomes: saldos.map(x => x.ativo), inicio: v0, fim, rendimento: rend, pct: pct(rend, v0, ap), cdiDe };
    }
    return { inicio, comFechamento: !!base, linhas: linhas.sort((a, b) => b.rendimento - a.rendimento), guardados, total: t, cdi: temCdi ? fatorCdi(serie, 100, inicio, hoje) - 1 : null };
  }
  // um ponto por mês (o último fechamento do mês; o mês atual usa o valor de hoje), com o que entrou e o que rendeu desde o ponto anterior
  function mensal({ fechs, atual, aportes, hoje }) {
    const meses = new Map(); (fechs || []).forEach(f => meses.set(f.iso.slice(0, 7), { iso: f.iso, porClasse: f.porClasse }));
    if (atual && atual.length) { const porClasse = {}; atual.filter(i => !i.zerado).forEach(i => { const k = i.classe || 'Sem classe'; porClasse[k] = (porClasse[k] || 0) + i.atual; }); meses.set(hoje.slice(0, 7), { iso: hoje, porClasse, hoje: true }); }
    const lista = [...meses.values()].sort((a, b) => (a.iso < b.iso ? -1 : 1));
    lista.forEach((p, n) => {
      p.total = Object.values(p.porClasse).reduce((s, v) => s + v, 0); if (!n) return;
      p.aportes = (aportes || []).filter(a => a.iso > lista[n - 1].iso && a.iso <= p.iso).reduce((s, a) => s + a.valor, 0);
      p.rendimento = p.total - lista[n - 1].total - p.aportes;
    });
    return lista;
  }
  const serieCdi = () => (lerCdi() || {}).v || [];

  /* ---------- configuração e fontes ---------- */
  const limpar = v => ({ taxa: num(v && v.taxa) != null && num(v.taxa) >= 0 ? num(v.taxa) : 0, meta: num(v && v.meta) != null && num(v.meta) > 0 ? num(v.meta) : 0, variaveis: Array.isArray(v && v.variaveis) ? v.variaveis.map(x => String(x).trim()).filter(Boolean).slice(0, 20) : [] });
  let cfg = limpar(typeof Armazem !== 'undefined' ? Armazem.obter('invest', null) : null);
  if (typeof Armazem !== 'undefined') Armazem.usar('invest', () => { cfg = limpar(Armazem.obter('invest', null)); Util.avisar('invest-mudou'); });
  const config = () => Object.assign({}, cfg);
  function definirConfig(p) { cfg = limpar(Object.assign({}, cfg, p)); Armazem.guardar('invest', cfg); Util.avisar('invest-mudou'); }
  const chave = () => { try { return localStorage.getItem('inv-chave') || ''; } catch (e) { return ''; } };
  const definirChave = v => { try { localStorage.setItem('inv-chave', String(v || '').trim()); } catch (e) { /* sem localStorage */ } };
  function criarFontes() {
    const f = { posicoes: Fontes.obter('posicoes') || Fontes.criar({ id: 'posicoes', nome: 'Posições', modo: 'auto', aba: 'Posições', campos: CAMPOS_POSICOES.map(c => Object.assign({}, c)) }),
      operacoes: Fontes.obter('operacoes') || Fontes.criar({ id: 'operacoes', nome: 'Operações', modo: 'auto', aba: 'Operações', campos: CAMPOS_OPERACOES.map(c => Object.assign({}, c)) }),
      historico: Fontes.obter('historico') || Fontes.criar({ id: 'historico', nome: 'Histórico', modo: 'auto', aba: 'Histórico', campos: CAMPOS_HISTORICO.map(c => Object.assign({}, c)) }),
      metas: Fontes.obter('metas') || Fontes.criar({ id: 'metas', nome: 'Metas', modo: 'auto', aba: 'Metas', campos: CAMPOS_METAS.map(c => Object.assign({}, c)) }) };
    return f;
  }
  function montarSecao(corpo) {
    const h = Util.h, c = config();
    const linha = (rot, valor, ph, aoMudar, dica) => { const l = h('label', 'fin-campo'), i = h('input'); i.type = 'text'; i.inputMode = 'decimal'; i.value = valor || ''; i.placeholder = ph; i.setAttribute('aria-label', rot); i.onchange = () => aoMudar(i.value); l.append(h('span', null, rot), i); if (dica) l.append(h('small', null, dica)); return l; };
    corpo.append(
      linha('Taxa de referência da renda fixa (% ao ano)', c.taxa ? String(c.taxa).replace('.', ',') : '', 'Ex.: 10,5', v => definirConfig({ taxa: paraNumero(v) }), 'Usada na coluna “Fixa”: quanto o mesmo dinheiro renderia na renda fixa.'),
      linha('Classes de renda variável (separadas por vírgula)', c.variaveis.join(', '), 'Ex.: Ações, Fundos imobiliários', v => definirConfig({ variaveis: String(v).split(',') }), 'Usado no resumo anual: o que cresce nessas classes é “rendimento variável”; o resto, “fixa”.'),
      linha('Meta de patrimônio', c.meta ? String(c.meta).replace('.', ',') : '', 'Ex.: 10000', v => definirConfig({ meta: paraNumero(v) }), 'Aparece como “Falta” e como barra de progresso.'));
  }
  return { CAMPOS_POSICOES, CAMPOS_METAS, CAMPOS_OPERACOES, CAMPOS_HISTORICO, operacoes, quantidadeEm, precoEm, fimsDeMes, reconstruir, fechamentos, classes, anual, criarFontes, config, definirConfig, chave, definirChave, carteira, alocacao, rendimentoFixa, separarFundos, desempenho, mensal, serieCdi, cores, atualizarCdi, fatorCdi, paraNumero, montarSecao };
})();