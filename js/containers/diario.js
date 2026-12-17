/* Lançar (partidas dobradas): botões simples; o site preenche "De" e "Para".
   Usa as abas novas "Contas" e "Diário", criadas pelo próprio site. Não mexe na aba "Lançamentos".
   Precisa de js/core/contabil.js. */
Containers.registrar('diario', ctx => {
  const h = Util.h, C = Contabil;
  const def = (chave, cabecalho, tipo, obrigatorio) => ({ chave, cabecalho, tipo, obrigatorio });
  const FONTES = {
    'pd-contas': { nome: 'Contas', campos: [def('nome', 'Nome', 'texto', true), def('tipo', 'Tipo', 'texto'), def('grupo', 'Grupo', 'texto'),
      def('fechamento', 'Fechamento', 'numero'), def('vencimento', 'Vencimento', 'numero'), def('ativa', 'Ativa', 'simnao')] },
    'pd-diario': { nome: 'Diário', campos: [def('id', 'ID', 'texto', true), def('data', 'Data', 'data', true), def('descricao', 'Descrição', 'texto'),
      def('valor', 'Valor', 'numero', true), def('de', 'De', 'texto'), def('para', 'Para', 'texto'), def('parcelas', 'Parcelas', 'numero'),
      def('previsto', 'Previsto', 'simnao'), def('estorna', 'Estorna', 'texto'), def('reservado', 'Reservado em', 'data'), def('obs', 'Observação', 'texto')] }
  };
  Object.entries(FONTES).forEach(([id, f]) => {
    if (!Fontes.obter(id)) Fontes.criar({ id, nome: f.nome, modo: 'auto', aba: f.nome, campos: f.campos });
  });

  const dinheiro = c => c.grupo === 'Dinheiro', tipo = (...t) => c => t.includes(c.tipo);
  const cartao = c => c.tipo === 'Passivo', pessoa = c => c.grupo === 'A receber';
  const meu = c => c.tipo === 'Ativo' && !pessoa(c), paga = c => dinheiro(c) || cartao(c);
  // nome do botão: [filtro do "De", filtro do "Para"]; 'pessoa' = digitar o nome
  const OPERACOES = {
    'Gastei': [paga, tipo('Despesa')], 'Recebi': [tipo('Receita'), dinheiro], 'Emprestei': [paga, 'pessoa'],
    'Me pagaram': ['pessoa', dinheiro], 'Investi': [dinheiro, c => c.grupo === 'Investimento'],
    'Paguei a fatura': [dinheiro, cartao], 'Transferi': [meu, meu], 'Outro': [() => true, () => true]
  };

  let contas = [], lanc = [], op = 'Gastei', ocupado = false, pronto = false;
  const raiz = h('section', 'box pd-box'), aviso = h('p', 'dica'), botoes = h('div', 'pd-botoes'), form = h('div', 'pd-form');
  const lista = h('div'), extra = h('details');
  aviso.setAttribute('role', 'status');
  raiz.append(h('h2', null, ctx.def().titulo || 'Lançar'), aviso, botoes, form, lista, extra);

  extra.hidden = true;   // sem título, o navegador mostraria um "Saiba mais" vazio

  const botao = (texto, fazer, classe = 'mini') => { const b = h('button', classe, texto); b.type = 'button'; b.onclick = fazer; return b; };
  const campo = (rotulo, el) => { const l = h('label', 'pd-campo'); el.setAttribute('aria-label', rotulo); l.append(h('span', null, rotulo), el); form.append(l); return el; };
  const entrada = (t, valor = '') => { const e = h('input'); e.type = t; e.value = valor; return e; };
  const escolha = nomes => { const s = h('select'); nomes.forEach(n => s.append(new Option(n, n))); return s; };
  const numero = v => Financeiro.paraNumero(v);
  const iso = d => (d && d.iso) || '';
  const sim = v => v === true || /^(sim|true|1|x)$/i.test(String(v == null ? '' : v).trim());

  async function carregar(forcar) {
    aviso.textContent = 'Carregando…';
    // ler() dá erro quando a aba ainda não existe: sem este try a tela ficava presa em "Carregando…"
    const ler = id => Fontes.ler(id, { forcar }).catch(e => ({ ok: false, erro: e.message }));
    const c = await ler('pd-contas'), d = await ler('pd-diario');
    pronto = c.ok && d.ok;
    if (!pronto) { aviso.textContent = 'Ainda não li as abas (' + (c.erro || d.erro) + '). Na primeira vez, toque em "Criar abas e contas iniciais".'; return desenhar(); }
    contas = c.registros.filter(r => r.nome).map(r => ({ linha: r.linha, nome: String(r.nome), tipo: r.tipo, grupo: r.grupo || '',
      fechamento: Number(r.fechamento) || 0, vencimento: Number(r.vencimento) || 0, ativa: !/^(não|nao|false|0)$/i.test(String(r.ativa)) }));
    lanc = d.registros.filter(r => r.id).map(r => ({ linha: r.linha, id: String(r.id), data: iso(r.data), descricao: String(r.descricao || ''),
      valor: Number(r.valor), de: r.de, para: r.para, parcelas: Number(r.parcelas) || 1, previsto: sim(r.previsto), estorna: String(r.estorna || '') }));
    const erros = C.validar(contas, lanc);
    aviso.textContent = erros.length ? 'Atenção: ' + erros.slice(0, 3).map(e => e.id + ': ' + e.erro).join('; ') : '';
    desenhar();
  }

  // trava os botões enquanto grava, para não lançar duas vezes
  async function gravando(tarefa) {
    if (ocupado) return;
    ocupado = true; raiz.classList.add('pd-ocupado'); aviso.textContent = 'Gravando…';
    try { await tarefa(); await carregar(true); }
    catch (e) { aviso.textContent = e.message || String(e); }
    ocupado = false; raiz.classList.remove('pd-ocupado');
  }

  const gravarConta = c => Fontes.gravar('pd-contas', c);
  const gravarLanc = l => Fontes.gravar('pd-diario', Object.assign({}, l, { data: l.data }));
  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

  function preparar() {
    return gravando(async () => {
      for (const id of Object.keys(FONTES)) await Fontes.criarAba(id);
      const r = await Fontes.ler('pd-contas', { forcar: true });
      if (!r.ok) throw new Error(r.erro);
      const tem = new Set(r.registros.map(x => x.nome));
      const faltam = C.planoInicial().filter(c => !tem.has(c.nome));
      for (const [i, c] of faltam.entries()) {
        aviso.textContent = 'Gravando conta ' + (i + 1) + ' de ' + faltam.length + '…';
        await gravarConta(c);
      }
    });
  }

  function formulario() {
    form.replaceChildren();
    const [fDe, fPara] = OPERACOES[op], ativas = contas.filter(c => c.ativa);
    const data = campo('Data', entrada('date', Financeiro.hojeIso())), valor = campo('Valor', entrada('text'));
    valor.inputMode = 'decimal';
    const desc = campo('Descrição', entrada('text'));
    const lado = (rotulo, filtro) => {
      if (filtro !== 'pessoa') return campo(rotulo, escolha(ativas.filter(filtro).map(c => c.nome)));
      const e = campo('Pessoa', entrada('text')), d = h('datalist');
      d.id = 'pd-pessoas'; e.setAttribute('list', d.id);
      ativas.filter(pessoa).forEach(c => d.append(new Option(c.nome.replace('A receber: ', ''))));
      form.append(d);
      return e;
    };
    const de = lado('De', fDe), para = lado('Para', fPara);
    const parcelas = campo('Parcelas (cartão)', entrada('number', '1'));
    parcelas.min = 1; parcelas.max = 60;
    const verParcelas = () => { parcelas.parentNode.hidden = !ativas.some(c => c.nome === de.value && cartao(c)) || op === 'Paguei a fatura'; };
    de.onchange = verParcelas; verParcelas();
    const previsto = campo('Previsto', entrada('checkbox'));
    form.append(botao('Lançar', () => gravando(async () => {
      const nomeDe = async (el, filtro) => {
        if (filtro !== 'pessoa') return el.value;
        if (!el.value.trim()) throw new Error('Digite o nome da pessoa.');
        const nome = 'A receber: ' + el.value.trim();
        const achada = contas.find(c => c.nome.toLowerCase() === nome.toLowerCase());
        if (achada) return achada.nome;
        const nova = C.conta(nome, 'Ativo', 'A receber');
        await gravarConta(nova); contas.push(nova);
        return nome;
      };
      const l = { id: novoId(), data: data.value, descricao: desc.value.trim() || op, valor: numero(valor.value),
        parcelas: parcelas.parentNode.hidden ? 1 : Math.max(1, Math.floor(Number(parcelas.value)) || 1), previsto: previsto.checked };
      if (!(l.valor > 0) || !l.data) throw new Error('Preencha a data e um valor maior que zero.');
      l.de = await nomeDe(de, fDe); l.para = await nomeDe(para, fPara);
      const erro = C.validar(contas, lanc.concat(l)).find(e => e.id === l.id);
      if (erro) throw new Error(erro.erro);
      await gravarLanc(l);
    }), 'mini pd-lancar'));
  }

  // criar conta nova ou corrigir uma que já existe (mesmo nome)
  function formConta() {
    extra.replaceChildren(h('summary', null, 'Nova conta ou dias do cartão'));
    const caixa = h('div', 'pd-form'); extra.append(caixa);
    const com = (rotulo, el) => { const l = h('label', 'pd-campo'); l.append(h('span', null, rotulo), el); caixa.append(l); return el; };
    const nome = com('Nome', entrada('text')), t = com('Tipo', escolha(C.TIPOS)), g = com('Grupo (só Ativo)', escolha(C.GRUPOS));
    const fecha = com('Fecha dia', entrada('number')), vence = com('Vence dia', entrada('number'));
    caixa.append(botao('Salvar conta', () => gravando(async () => {
      if (!nome.value.trim()) throw new Error('Digite o nome da conta.');
      const c = { nome: nome.value.trim(), tipo: t.value, grupo: t.value === 'Ativo' ? g.value : '',
        fechamento: Number(fecha.value) || 0, vencimento: Number(vence.value) || 0, ativa: true };
      const velha = contas.find(x => x.nome.toLowerCase() === c.nome.toLowerCase());
      if (velha) await Fontes.atualizar('pd-contas', velha.linha, Object.assign(c, { nome: velha.nome }));
      else await gravarConta(c);
    })));
  }

  function desenhar() {
    botoes.replaceChildren(); form.replaceChildren(); lista.replaceChildren(); extra.replaceChildren();
    extra.hidden = !pronto || !contas.length;
    if (!pronto || !contas.length) {
      botoes.append(botao('Criar abas e contas iniciais', preparar), botao('Tentar de novo', () => carregar(true)));
      return;
    }
    Object.keys(OPERACOES).forEach(nome => {
      const b = botao(nome, () => { op = nome; desenhar(); });
      b.setAttribute('aria-pressed', nome === op);
      botoes.append(b);
    });
    formulario(); formConta();
    lanc.slice(-10).reverse().forEach(l => {
      const linha = h('div', 'pd-linha');
      linha.append(h('span', null, l.data.split('-').reverse().join('/') + ' · ' + l.descricao + ' · ' + l.de + ' → ' + l.para + (l.previsto ? ' (previsto)' : '')),
        h('b', null, l.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })));
      if (!l.estorna && !lanc.some(x => x.estorna === l.id)) linha.append(botao('Estornar', () => gravando(() => gravarLanc(C.estorno(l, novoId(), Financeiro.hojeIso())))));
      linha.append(botao('Apagar', ev => {
        const b = ev.target;
        if (b.textContent === 'Apagar') { b.textContent = 'Confirmar'; return; }
        gravando(() => Fontes.excluirRegistro('pd-diario', l.linha, { id: l.id }));
      }));
      lista.append(linha);
    });
  }

  // iniciar: o site abriu já nesta página; aparecer: você veio de outra página
  const abrir = () => { if (!ocupado) carregar(false); };
  return { raiz, iniciar: () => { if (ctx.visivel()) abrir(); }, aparecer: abrir };
});