/* Contêiner "Cartão e pessoas": as FATURAS do cartão de crédito (uma por mês de vencimento, inclusive as futuras) e o que as outras pessoas me devem.
   Só mostra o que já foi lançado em "Lançamentos" (mesma fonte): lançamentos na conta que é Cartão de crédito (js/core/contas.js), agrupados pela data
   (= vencimento da fatura). Cada fatura separa "minha parte" do que é de outras pessoas. "A receber": por pessoa, o total ainda não recebido, com os
   itens e o botão "Marcar recebido" (grava Recebido = sim na linha; precisa de fonte Automática).
   Configuração: { titulo, fonte, cartao: 'nome do cartão' | '' (todos) }. Meses mostrados: a partir do começo do período da página (6 meses; 12 se o período for o ano).
   Criado pela tela com "+ Contêiner". Estilo: css/lancamentos.css (classes ca-*). Carregue depois de lancamentos.js. */
Containers.registrar('cartao', ctx => {
  const h = Util.h, PADRAO = { titulo: 'Cartão e pessoas', fonte: '', cartao: '' };
  const c = () => Object.assign({}, PADRAO, ctx.def());
  const fonteId = () => c().fonte || '';
  let msg = '', ocupado = false, aberta = null;
  const p2 = n => String(n).padStart(2, '0');
  const fMes = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }), fData = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: '2-digit' });
  const dataDeIso = iso => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const raiz = h('section', 'box ca-box');
  raiz.innerHTML = `
    <div class="box-topo"><h2 class="ca-titulo"></h2>
      <div class="acoes-topo"><button type="button" class="mini ca-engrenagem" title="Configurar o cartão" aria-label="Configurar o cartão">⚙</button></div>
    </div>
    <p class="ca-aviso" hidden></p>
    <h3 class="ca-sub">Faturas</h3><div class="ca-faturas"></div>
    <h3 class="ca-sub">A receber</h3><div class="ca-pessoas"></div>
    <p class="ca-msg" aria-live="polite"></p>`;
  const q = s => raiz.querySelector(s);
  const aviso = t => { const a = q('.ca-aviso'); a.hidden = !t; a.textContent = t || ''; };

  function render() {
    q('.ca-titulo').textContent = c().titulo; q('.ca-msg').textContent = msg;
    const fat = q('.ca-faturas'), pes = q('.ca-pessoas'); fat.replaceChildren(); pes.replaceChildren(); aviso('');
    fat.classList.remove('fixa'); pes.classList.remove('fixa');
    const id = fonteId();
    if (!id) {
      aviso('Escolha no ⚙ a fonte dos lançamentos (a mesma da aba Transações).');
      const t = Fontes.obter('transacoes');
      if (t) { const b = h('button', 'mini', 'Usar a fonte “' + t.nome + '”'); b.type = 'button'; b.onclick = () => { ctx.ajustar({ fonte: t.id }); carregar(); }; fat.append(b); }
      return;
    }
    const f = Fontes.obter(id); if (!f) return aviso('A fonte escolhida não existe mais. Escolha outra no ⚙.');
    const reg = Fontes.registrosEmCache(id); if (!reg) return aviso(msg ? '' : 'Carregando…');
    const lanc = Financeiro.normalizar(reg.registros);
    pes.classList.add('fixa');                                     // abrir uma pessoa não muda o tamanho do quadro

    // faturas por mês de vencimento, só das contas que são cartão
    const cartoes = Contas.lista().filter(k => k.tipo === 'cartao');
    if (!cartoes.length) fat.append(h('p', 'ca-nada', 'Nenhum cartão de crédito cadastrado. Em Configurações → Esta página → “Contas e cartões”, adicione o cartão com os dias de fechamento e vencimento.'));
    else {
      fat.classList.add('fixa');                                   // mês ou ano: mesmo tamanho
      const filtro = c().cartao && Contas.achar(c().cartao) ? Contas.achar(c().cartao).nome : '';
      const doCartao = lanc.filter(l => l.tipo === 'saida' && Contas.ehCartao(l.conta) && (!filtro || norm(l.conta) === norm(filtro)));
      const ini = Periodo.atual().inicio, n = Periodo.atual().tipo === 'ano' ? 12 : 6, meses = [];
      for (let i = 0; i < n; i++) { const d = new Date(ini.getFullYear(), ini.getMonth() + i, 1); meses.push({ chave: d.getFullYear() + '-' + p2(d.getMonth() + 1), rotulo: fMes.format(d), minha: 0, outras: 0, itens: 0 }); }
      doCartao.forEach(l => { const m = meses.find(x => x.chave === l.iso.slice(0, 7)); if (!m) return; if (l.pessoa) m.outras += l.valor; else m.minha += l.valor; m.itens++; });
      const maior = Math.max(1, ...meses.map(m => m.minha + m.outras));
      meses.forEach(m => {
        const linha = h('div', 'ca-fatura'), barra = h('div', 'ca-barra'), tot = m.minha + m.outras;
        const b1 = h('i', 'minha'), b2 = h('i', 'outras'); b1.style.width = (m.minha / maior * 100) + '%'; b2.style.width = (m.outras / maior * 100) + '%'; barra.append(b1, b2);
        const det = h('span', 'ca-det');
        if (!m.itens) det.append('sem lançamentos');
        else { det.append('minha parte ', Moeda.valor(m.minha)); if (m.outras) det.append(' · de outras pessoas ', Moeda.valor(m.outras)); }
        linha.append(h('span', 'ca-mes', m.rotulo), Moeda.valor(tot), barra, det); fat.append(linha);
      });
      if (cartoes.length > 1) fat.prepend(filtroCartao(cartoes, filtro));
    }

    // a receber, por pessoa
    const grupos = new Map();
    lanc.forEach(l => { if (l.pessoa && !l.recebido && (l.tipo === 'saida' || l.tipo === 'emprestimo')) { if (!grupos.has(l.pessoa)) grupos.set(l.pessoa, []); grupos.get(l.pessoa).push(l); } });
    if (!grupos.size) pes.append(h('p', 'ca-nada', 'Ninguém te deve nada agora.'));
    const grava = f.modo === 'auto';
    [...grupos.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([nome, itens]) => {
      const total = itens.reduce((s, l) => s + l.valor, 0), bloco = h('div', 'ca-pessoa'), topo = h('div', 'ca-pessoa-topo');
      const ver = h('button', 'ca-ver', nome); ver.type = 'button'; ver.setAttribute('aria-expanded', String(aberta === nome)); ver.onclick = () => { aberta = aberta === nome ? null : nome; render(); };
      topo.append(ver, Moeda.valor(total));
      if (grava) { const todos = h('button', 'mini', 'Recebi tudo'); todos.type = 'button'; todos.disabled = ocupado; todos.onclick = () => receber(itens); topo.append(todos); }
      bloco.append(topo);
      if (aberta === nome) {
        const ul = h('div', 'ca-itens');
        itens.sort((a, b) => a.iso < b.iso ? -1 : 1).forEach(l => {
          const li = h('div', 'ca-item'); li.append(h('span', 'ca-data', fData.format(dataDeIso(l.iso))), h('span', 'ca-d', (l.descricao || '(sem descrição)') + (l.parcela ? ' · ' + l.parcela : '')), Moeda.valor(l.valor));
          if (grava) { const b = h('button', 'mini', 'Recebi'); b.type = 'button'; b.disabled = ocupado; b.onclick = () => receber([l]); li.append(b); }
          ul.append(li);
        });
        bloco.append(ul);
      }
      pes.append(bloco);
    });
  }
  function filtroCartao(cartoes, atual) {
    const sel = h('select', 'ca-filtro'); sel.setAttribute('aria-label', 'Cartão'); sel.append(new Option('Todos os cartões', ''));
    cartoes.forEach(k => sel.append(new Option(k.nome, k.nome))); sel.value = atual; sel.onchange = () => { ctx.ajustar({ cartao: sel.value }); render(); }; return sel;
  }
  async function receber(itens) {
    if (ocupado) return; ocupado = true; msg = 'Marcando…'; render();
    try { for (const l of itens) await Fontes.atualizar(fonteId(), l.linha, { recebido: true }); msg = ''; }
    catch (err) { msg = /internet|conexão/i.test(err.message) ? 'Sem conexão: nada foi alterado.' : err.message; }
    ocupado = false; render(); try { await Fontes.ler(fonteId(), { forcar: true }); } catch (e) { /* a próxima leitura tenta de novo */ } render();
  }
  async function carregar(forcar) {
    const id = fonteId(); if (!id) return render();
    try { await Fontes.ler(id, { forcar: !!forcar }); msg = ''; } catch (err) { msg = 'Não consegui ler a fonte: ' + err.message; }
    render();
  }

  const mudar = (chave, valor) => { ctx.ajustar({ [chave]: valor }); render(); Painel.titulo(c().titulo); };
  const CAMPOS = [
    { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
    FontesUI.campo({ valor: () => fonteId(), get eu() { return c().titulo; }, nenhuma: 'Nenhuma (escolha uma)', aoEscolher: id => { ctx.ajustar({ fonte: id }); msg = ''; Painel.atualizar(); carregar(); } })
  ];
  q('.ca-engrenagem').onclick = () => Painel.abrir({ id: 'cfg:' + ctx.id, titulo: c().titulo, subtitulo: 'Cartão e pessoas · as mudanças valem na hora', alvo: raiz, campos: CAMPOS, valores: c, aoMudar: mudar });

  document.addEventListener('periodo-mudou', () => { if (raiz.isConnected) render(); });
  document.addEventListener('fonte-atualizada', ev => { if (raiz.isConnected && fonteId() && ev.detail && ev.detail.id === fonteId()) render(); });
  ['contas-mudou', 'moeda-mudou', 'valores-ocultos'].forEach(n => document.addEventListener(n, () => { if (raiz.isConnected) render(); }));
  document.addEventListener('fontes-mudou', () => { if (!raiz.isConnected) return; render(); if (fonteId() && !Fontes.registrosEmCache(fonteId())) carregar(); });

  return {
    raiz,
    iniciar() { render(); if (fonteId() && ctx.visivel()) carregar(); },
    aparecer() { if (fonteId()) carregar(); else render(); }
  };
});