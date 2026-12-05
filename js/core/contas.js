/* Contas e cartões: de onde sai o dinheiro (conta, dinheiro ou cartão de crédito) e, no cartão, o dia que a fatura fecha e o dia que vence.
   Com isso uma compra no cartão sabe em que fatura cai e uma compra parcelada vira uma parcela por fatura.
   Guardado no Armazém (chave "contas": navegador + Sheets, se ligado). Edita-se em Configurações → Esta página → "Contas e cartões".
   Nada do seu caso fixo no código: a lista começa vazia.

   Como usar:
     Contas.lista()                       [{ nome, tipo: 'conta'|'cartao'|'dinheiro', fechamento, vencimento }]  (dia do mês; 0 = não informado)
     Contas.achar('Nubank')               a conta pelo nome (sem diferença de maiúscula/acento) ou null
     Contas.ehCartao('Nubank')            true se é cartão de crédito
     Contas.vencimento('Nubank', data)    Date do vencimento da fatura em que uma compra feita em `data` cai (cartão sem dias informados: a própria data)
     Contas.parcelas('Nubank', data, 6)   [Date × 6]: o vencimento de cada fatura, a partir da primeira em que a compra cai
     Contas.montarSecao(corpo)            a seção das Configurações (a página a usa em "configuracoes")
   Aviso: 'contas-mudou'. Estilo: css/lancamentos.css (classes co-*). Carregue depois de armazem.js, antes de paginas.js. */
const Contas = (() => {
  const h = Util.h, CHAVE = 'contas';
  const TIPOS = [['conta', 'Conta'], ['dinheiro', 'Dinheiro'], ['cartao', 'Cartão de crédito']];
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const dia = v => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 1 && n <= 31 ? n : 0; };
  function limpar(v) {
    const vistos = new Set(), itens = [];
    ((v && Array.isArray(v.itens)) ? v.itens : []).forEach(c => {
      const nome = String(c && c.nome != null ? c.nome : '').trim().slice(0, 40);
      if (!nome || vistos.has(norm(nome))) return; vistos.add(norm(nome));
      itens.push({ nome, tipo: TIPOS.some(t => t[0] === (c && c.tipo)) ? c.tipo : 'conta', fechamento: dia(c && c.fechamento), vencimento: dia(c && c.vencimento) });
    });
    return { itens: itens.slice(0, 30) };
  }
  let dados = limpar(Armazem.obter(CHAVE, null));
  const salvar = () => { Armazem.guardar(CHAVE, dados); Util.avisar('contas-mudou'); };
  Armazem.usar(CHAVE, () => { dados = limpar(Armazem.obter(CHAVE, null)); Util.avisar('contas-mudou'); });   // chegou de outro aparelho

  const lista = () => dados.itens.map(c => Object.assign({}, c));
  const achar = nome => { const n = norm(nome); const c = n && dados.itens.find(x => norm(x.nome) === n); return c ? Object.assign({}, c) : null; };
  const ehCartao = nome => { const c = achar(nome); return !!c && c.tipo === 'cartao'; };

  // o dia no mês (preso ao último dia: dia 31 em fevereiro vira 28/29)
  const noMes = (ano, mes, d) => { const base = new Date(ano, mes, 1); return new Date(base.getFullYear(), base.getMonth(), Math.min(d, new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate())); };
  function vencimento(nome, data) {
    const c = achar(nome), d = data instanceof Date ? data : new Date(data);
    if (!c || c.tipo !== 'cartao' || !c.fechamento || !c.vencimento) return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const fecha = d.getDate() <= c.fechamento ? 0 : 1;                       // comprou depois do fechamento: entra na fatura seguinte
    const venceDepois = c.vencimento > c.fechamento ? 0 : 1;                  // vence antes do fechamento no calendário: é no mês seguinte ao do fechamento
    return noMes(d.getFullYear(), d.getMonth() + fecha + venceDepois, c.vencimento);
  }
  function parcelas(nome, data, n) {
    const primeira = vencimento(nome, data), total = Math.max(1, Math.min(60, Math.floor(Number(n)) || 1)), c = achar(nome);
    const dv = c && c.vencimento ? c.vencimento : primeira.getDate();
    return Array.from({ length: total }, (_, i) => i === 0 ? primeira : noMes(primeira.getFullYear(), primeira.getMonth() + i, dv));
  }

  function montarSecao(corpo) {
    const caixa = h('div', 'co-lista'); corpo.append(h('p', 'dica', 'De onde sai o dinheiro. No cartão de crédito, informe o dia em que a fatura fecha e o dia em que vence: assim cada compra cai na fatura certa e as parcelas vão cada uma para a sua.'), caixa);
    const desenhar = () => {
      caixa.replaceChildren();
      dados.itens.forEach((c, i) => {
        const linha = h('div', 'co-linha');
        const nome = h('input'); nome.type = 'text'; nome.value = c.nome; nome.maxLength = 40; nome.setAttribute('aria-label', 'Nome da conta');
        nome.onchange = () => { const v = nome.value.trim(); if (v && !dados.itens.some((x, j) => j !== i && norm(x.nome) === norm(v))) { c.nome = v; salvar(); } else nome.value = c.nome; };
        const tipo = h('select'); tipo.setAttribute('aria-label', 'Tipo'); TIPOS.forEach(([k, r]) => tipo.append(new Option(r, k))); tipo.value = c.tipo;
        tipo.onchange = () => { c.tipo = tipo.value; salvar(); desenhar(); };
        const x = h('button', 'mini', '✕'); x.type = 'button'; x.title = 'Remover da lista (os lançamentos já feitos não mudam)'; x.setAttribute('aria-label', 'Remover ' + c.nome);
        x.onclick = () => { dados.itens.splice(i, 1); salvar(); desenhar(); };
        linha.append(nome, tipo, x);
        if (c.tipo === 'cartao') {
          const campoDia = (rot, chave) => { const l = h('label', 'co-dia'); const e = h('input'); e.type = 'text'; e.inputMode = 'numeric'; e.maxLength = 2; e.value = c[chave] || ''; e.placeholder = '—'; e.setAttribute('aria-label', rot + ' (dia do mês)'); e.onchange = () => { c[chave] = dia(e.value); e.value = c[chave] || ''; salvar(); }; l.append(h('span', null, rot), e); return l; };
          const d2 = h('div', 'co-dias'); d2.append(campoDia('Fatura fecha dia', 'fechamento'), campoDia('Vence dia', 'vencimento')); linha.append(d2);
        }
        caixa.append(linha);
      });
      const mais = h('button', 'mini', '+ Conta ou cartão'); mais.type = 'button';
      mais.onclick = () => { let n = 1; while (dados.itens.some(x => norm(x.nome) === norm('Conta ' + n))) n++; dados.itens.push({ nome: 'Conta ' + n, tipo: 'conta', fechamento: 0, vencimento: 0 }); salvar(); desenhar(); };
      caixa.append(mais);
    };
    desenhar();
  }

  return { lista, achar, ehCartao, vencimento, parcelas, montarSecao };
})();