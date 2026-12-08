/* Planejar (contas): as contas dos planejadores da aba Planejar. Funções puras (sem tela), para poder conferir à mão.
   Os dados que você digita nos planejadores ficam na configuração de cada bloco (Armazém, chave "containers"), não na planilha.

   Como usar:
     Planejar.diasDaSemana('2026-12-01', '2026-12-31')       [dom, seg, ter, qua, qui, sex, sáb] = quantos de cada dia existem no período (inclui os extremos)
     Planejar.nomesDosDias()                                 nomes curtos na ordem seg…dom (idioma do navegador) com o índice de cada um: [{ i: 1, nome: 'seg' }, …, { i: 0, nome: 'dom' }]
     Planejar.previsao({ itens, de, ate, folgas })           gasto previsto de uso recorrente (ex.: transporte). item = { nome, tarifa, desconto (% , 0 = inteira), cartao, usos: [7 números, índice 0 = domingo] }.
                                                             Folgas (datas sem uso) tiram os usos daquele dia da semana. → { linhas: [{ nome, cartao, viagens, custo }], porCartao: { cartao: custo }, total, dias }
     Planejar.simular({ vista, total, parcelas, entrada, rendimento })   compara pagar à vista com parcelar, como as calculadoras do TradeMap e do iDinheiro:
                                                             a 1ª parcela vence em 30 dias (ou hoje, com entrada); "juros embutidos" = taxa que iguala as parcelas ao preço à vista;
                                                             "valor presente" = parcelas descontadas pelo rendimento do seu dinheiro (% ao mês). → { parcela, total, diferenca, diferencaPct, taxaMes, taxaAno, vp, economia, melhor }
     Planejar.dividir(salario, [{ nome, tipo: 'pct'|'valor', quantia }])   → { linhas: [{ nome, valor, pct }], usado, sobra, passou }
     Planejar.totaisCompras(itens)                           itens = [{ nome, preco, prioridade: 'alta'|'media'|'baixa', grupo, comprado }] → { pendente, comprado, prioridade: { alta, media, baixa }, grupos: { nome: valor } }
     Planejar.paraNumero('1.234,50')                         número (aceita vírgula) ou NaN
   Carregue depois de financeiro.js. */
const Planejar = (() => {
  const num = v => { const n = typeof v === 'number' ? v : (v == null || v === '' ? NaN : (typeof Financeiro !== 'undefined' ? Financeiro.paraNumero(v) : Number(String(v).replace(',', '.')))); return Number.isFinite(n) ? n : null; };
  const paraNumero = t => { const n = num(t); return n == null ? NaN : n; };
  const dataDe = iso => { const [a, m, d] = String(iso).split('-').map(Number); return new Date(a, m - 1, d); };

  function diasDaSemana(de, ate) {
    const r = [0, 0, 0, 0, 0, 0, 0]; if (!de || !ate || de > ate) return r;
    const fim = dataDe(ate); for (let d = dataDe(de), n = 0; d <= fim && n < 4000; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), n++) r[d.getDay()]++;
    return r;
  }
  function nomesDosDias() {
    const f = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
    return [1, 2, 3, 4, 5, 6, 0].map(i => ({ i, nome: f.format(new Date(2024, 0, 7 + i)).replace('.', '') }));         // 7/jan/2024 foi um domingo
  }
  function previsao({ itens = [], de, ate, folgas = [] }) {
    const dias = diasDaSemana(de, ate), fol = [0, 0, 0, 0, 0, 0, 0];
    (folgas || []).forEach(f => { if (f >= de && f <= ate) fol[dataDe(f).getDay()]++; });
    const linhas = itens.map(it => {
      const usos = (it.usos || []).map(u => num(u) || 0); let viagens = 0;
      for (let d = 0; d < 7; d++) viagens += Math.max(0, dias[d] - fol[d]) * (usos[d] || 0);
      const tarifa = num(it.tarifa) || 0, desc = Math.min(100, Math.max(0, num(it.desconto) || 0));
      return { nome: it.nome || '', cartao: it.cartao || '', viagens, custo: viagens * tarifa * (1 - desc / 100) };
    });
    const porCartao = {}; linhas.forEach(l => { const k = l.cartao || ''; porCartao[k] = (porCartao[k] || 0) + l.custo; });
    return { linhas, porCartao, total: linhas.reduce((s, l) => s + l.custo, 0), dias };
  }

  /* ---------- à vista × parcelado ---------- */
  const vpDe = (parcela, n, i, entrada) => { let s = 0; for (let k = 0; k < n; k++) s += parcela / Math.pow(1 + i, k + (entrada ? 0 : 1)); return s; };
  function taxaImplicita(vista, parcela, n, entrada) {
    if (!(vista > 0) || !(parcela > 0) || n < 1) return null;
    if (entrada && n < 2) return null;
    if (parcela * n <= vista + 1e-9) return 0;                          // sem juros (ou parcelado mais barato): taxa 0 é o piso
    let lo = 0, hi = 5; if (vpDe(parcela, n, hi, entrada) > vista) return null;                       // taxa absurda (> 500% ao mês)
    for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (vpDe(parcela, n, m, entrada) > vista) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  function simular({ vista, total, parcelas, entrada = false, rendimento }) {
    const v = num(vista), t = num(total), n = Math.floor(num(parcelas) || 0);
    if (!(v > 0) || !(t > 0) || n < 1) return null;
    const parcela = t / n, taxaMes = taxaImplicita(v, parcela, n, entrada), rend = (num(rendimento) || 0) / 100;
    const vp = vpDe(parcela, n, rend, entrada);
    return { parcela, total: t, diferenca: t - v, diferencaPct: (t - v) / t, taxaMes, taxaAno: taxaMes == null ? null : Math.pow(1 + taxaMes, 12) - 1,
      vp, economia: Math.abs(v - vp), melhor: Math.abs(v - vp) < 0.005 ? 'igual' : vp < v ? 'parcelado' : 'vista' };
  }

  /* ---------- salário ---------- */
  function dividir(salario, destinos) {
    const s = num(salario) || 0;
    const linhas = (destinos || []).map(d => { const q = num(d.quantia) || 0, valor = d.tipo === 'pct' ? s * q / 100 : q; return { nome: d.nome || '', valor, pct: s > 0 ? valor / s : null }; });
    const usado = linhas.reduce((a, l) => a + l.valor, 0);
    return { linhas, usado, sobra: s - usado, passou: usado > s + 0.005 };
  }

  /* ---------- lista de compras ---------- */
  function totaisCompras(itens) {
    const r = { pendente: 0, comprado: 0, prioridade: { alta: 0, media: 0, baixa: 0 }, grupos: {} };
    (itens || []).forEach(i => {
      const p = num(i.preco) || 0; if (i.comprado) { r.comprado += p; return; }
      r.pendente += p; r.prioridade[i.prioridade in r.prioridade ? i.prioridade : 'media'] += p;
      const g = String(i.grupo || '').trim(); if (g) r.grupos[g] = (r.grupos[g] || 0) + p;
    });
    return r;
  }
  return { diasDaSemana, nomesDosDias, previsao, simular, taxaImplicita, dividir, totaisCompras, paraNumero };
})();