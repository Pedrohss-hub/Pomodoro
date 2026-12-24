/* Categorias com cor: a lista que VOCÊ cria pela tela (nome + cor), guardada no Armazém (chave "categorias": navegador + Sheets).
   Nada é apagado de lugar nenhum: as categorias lidas da planilha, as da Agenda e as das Sessões continuam funcionando;
   elas aparecem no editor "sem cor" e ganham cor quando você escolhe uma. Sem nenhuma categoria sua, o site fica exatamente como era.

   TRÊS GRUPOS que não se misturam: "estudo" (o que você estuda: cronômetro e sessões; é o que Categorias.cor(...) etc. usam),
   "agenda" (importância dos compromissos: Categorias.agenda.cor(...), .campo(...), .campoCores(...) — Agenda, Calendário e Gráficos)
   e "financeiro" (Categorias.financeiro.*: categorias dos gastos e receitas; começa vazio e cada categoria pode ter um ÍCONE/emoji além da cor).
   Os três têm a mesma API abaixo; só o financeiro mostra o campo do ícone.
     Categorias.financeiro.icone('Lazer')   o ícone (texto curto, ex.: um emoji) ou ''     .rotulo('Lazer')   '🎡 Lazer' (ícone + nome; sem ícone, só o nome)

   Como usar (quem precisa):
     Categorias.cor('Estudo')              cor '#rrggbb' da categoria, ou '' se não tiver (o nome vale sem diferença de maiúscula/acento)
     Categorias.ponto('Estudo')            bolinha <span class="cat-ponto"> com a cor, ou null se não tiver cor
     Categorias.nomes(listaDaPlanilha)     lista do seletor: a da planilha, mais as suas (nenhuma sua = a lista recebida, sem mudar nada)
     Categorias.sugestoes(extra)           para campos de texto com sugestões (Agenda): as suas + extra; se você não criou nenhuma, só o extra
     Categorias.canonico('nome antigo')    o nome de hoje de uma categoria renomeada (as antigas continuam valendo, com a mesma cor)
     Categorias.temPropria()               true se você já criou alguma
     Categorias.fornecer('id', () => [nomes])   um container oferece os nomes que usa, para o editor mostrá-los (ex.: a Agenda)
     Categorias.abrirEditor(aoVoltar)      abre o painel para criar, renomear, escolher a cor e apagar (aoVoltar opcional: mostra "‹ Voltar")
     Categorias.todas()                    [{ nome, cor, propria }]: as suas e as que já aparecem nos dados
     Categorias.campo({ chave, rotulo, vazio, dica, mudar, voltar })   campo do Painel: lista de categorias (bolinha + nome, criar na hora, gerenciar)
     Categorias.campoCores({ voltar, dica })                           campo do Painel: prévia das cores + botão "Escolher as cores"
     Categorias.seletor({ valor, aoEscolher, vazio, aoVoltar })       a mesma lista, como elemento solto
   Aviso (evento): 'categorias-mudou' (você mudou, ou chegou de outro aparelho): quem mostra cores se redesenha.
   Renomear NÃO muda o que já foi gravado na planilha: o nome antigo fica como apelido e continua com a cor. Apagar só tira da sua lista.
   Carregue depois de armazem.js, configuracoes.js e painel.js, e antes de js/containers/. */
const Categorias = (() => {
  const h = Util.h, CHAVE = 'categorias';
  const PALETA = ['#E5484D', '#F76B15', '#F5B800', '#30A46C', '#12A594', '#0091FF', '#3E63DD', '#8E4EC6', '#E93D82', '#6F6F6F'];
  const COR_OK = /^#[0-9a-f]{6}$/i;
  const chave = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();   // igual sem maiúscula/acento

  // limpa o que vem do navegador ou do Sheets: nada fora do formato entra
  function limpar(v) {
    const itens = [], vistos = new Set();
    ((v && Array.isArray(v.itens)) ? v.itens : []).forEach(i => {
      const nome = String(i && i.nome != null ? i.nome : '').trim().slice(0, 40);
      if (!nome || vistos.has(chave(nome))) return;
      vistos.add(chave(nome));
      itens.push({ nome, cor: COR_OK.test(i.cor || '') ? i.cor : '', icone: String(i && i.icone != null ? i.icone : '').trim().slice(0, 8), antes: (Array.isArray(i.antes) ? i.antes : []).map(a => String(a).trim()).filter(Boolean).slice(0, 10) });
    });
    return { itens };
  }
  /* Um GRUPO de categorias: lista própria (nomes + cores), editor próprio. Há dois: 'estudo' (o que você estuda: cronômetro e sessões)
     e 'agenda' (importância dos compromissos). Não se misturam. o: { titulo, sub, origens, inicial } */
  function criarGrupo(id, o) {
    let dados = limpar(o.inicial);
    const fornecedores = new Map();                                   // id -> função que devolve nomes (os containers e o cronômetro)

    const salvar = () => gravarTudo();
    const recarregar = v => { dados = limpar(v); };                  // chegou de outro aparelho (quem chama avisa 'categorias-mudou')

    const achar = nome => { const k = chave(nome); return dados.itens.find(i => chave(i.nome) === k || i.antes.some(a => chave(a) === k)) || null; };
    const cor = nome => { const i = achar(nome); return i ? i.cor : ''; };
    const temPropria = () => dados.itens.length > 0;
    const itens = () => dados.itens.map(i => Object.assign({}, i));
    const canonico = nome => { const i = achar(nome); return i ? i.nome : nome; };
    const icone = nome => { const i = achar(nome); return i && i.icone ? i.icone : ''; };
    const rotulo = nome => (icone(nome) ? icone(nome) + ' ' : '') + nome;

    function ponto(nome) {
      const c = cor(nome); if (!c) return null;
      const e = h('i', 'cat-ponto'); e.style.background = c; e.setAttribute('aria-hidden', 'true'); return e;
    }

    // lista do seletor: a da planilha (na ordem dela; um nome renomeado aparece com o nome novo) + as suas que ainda não estão nela
    function nomes(base) {
      const lista = [], vistos = new Set();
      const por = n => { const k = chave(n); if (k && !vistos.has(k)) { vistos.add(k); lista.push(n); } };
      (base || []).forEach(n => por(canonico(n)));
      dados.itens.forEach(i => por(i.nome));
      return lista;
    }
    function sugestoes(extra) {
      const lista = [], vistos = new Set();
      const por = n => { const k = chave(n); if (k && !vistos.has(k)) { vistos.add(k); lista.push(n); } };
      dados.itens.forEach(i => por(i.nome));
      (extra || []).forEach(n => por(canonico(n)));
      return lista;
    }
    const fornecer = (id, fn) => { fornecedores.set(id, fn); };

    // nomes que já aparecem nos seus dados e ainda NÃO estão na sua lista: [{ nome, de: ['planilha', 'agenda'] }]
    function usadas() {
      const mapa = new Map();
      fornecedores.forEach((fn, id) => {
        let ns = []; try { ns = fn() || []; } catch (e) { ns = []; }
        ns.forEach(n => {
          const t = String(n == null ? '' : n).trim(), k = chave(t); if (!k || achar(t)) return;
          if (!mapa.has(k)) mapa.set(k, { nome: t, de: new Set() });
          mapa.get(k).de.add(id.split(':')[0]);
        });
      });
      return [...mapa.values()].map(x => ({ nome: x.nome, de: [...x.de] }));
    }

    /* ---------- mudanças (cada uma devolve '' se deu certo, ou o texto do problema) ---------- */
    const proximaCor = () => PALETA.find(c => !dados.itens.some(i => i.cor.toLowerCase() === c.toLowerCase())) || PALETA[dados.itens.length % PALETA.length];
    function criar(nome, c) {
      nome = String(nome || '').trim().slice(0, 40);
      if (!nome) return 'Escreva um nome.';
      if (achar(nome)) return 'Já existe uma categoria com esse nome.';
      dados.itens.push({ nome, cor: COR_OK.test(c || '') ? c : proximaCor(), antes: [] }); salvar(); return '';
    }
    function renomear(item, novo) {
      novo = String(novo || '').trim().slice(0, 40);
      if (!novo) return 'O nome não pode ficar vazio.';
      if (chave(novo) === chave(item.nome)) { item.nome = novo; salvar(); return ''; }                 // só mudou maiúscula/acento
      const outro = achar(novo); if (outro && outro !== item) return 'Já existe uma categoria com esse nome.';
      if (!item.antes.some(a => chave(a) === chave(item.nome))) item.antes.push(item.nome);           // o nome antigo vira apelido: dados antigos mantêm a cor
      item.antes = item.antes.filter(a => chave(a) !== chave(novo));
      item.nome = novo; salvar(); return '';
    }
    function colorir(alvo, c) {                                                                         // alvo: item da lista ou um nome que ainda não está nela
      if (c && !COR_OK.test(c)) return 'Cor inválida.';
      if (typeof alvo === 'string') { dados.itens.push({ nome: alvo.trim().slice(0, 40), cor: c || '', antes: [] }); }
      else alvo.cor = c || '';
      salvar(); return '';
    }
    function apagar(item) { dados.itens = dados.itens.filter(i => i !== item); salvar(); }

    /* ---------- peças de tela: bolinha, seletor (lista), prévia e editor ---------- */
    const NOMES_COR = ['Vermelho', 'Laranja', 'Amarelo', 'Verde', 'Verde-água', 'Azul', 'Índigo', 'Roxo', 'Rosa', 'Cinza'];   // na mesma ordem de PALETA
    const nomeDaCor = c => { const i = PALETA.findIndex(p => p.toLowerCase() === String(c || '').toLowerCase()); return i >= 0 ? NOMES_COR[i] : (c ? 'Outra cor' : 'Sem cor'); };
    const ROTULO_ORIGEM = o.origens || {};
    const bolinha = c => { const e = h('i', 'cat-ponto' + (c ? '' : ' sem-cor')); if (c) e.style.background = c; e.setAttribute('aria-hidden', 'true'); return e; };
    // a etiqueta como aparece na Agenda e no calendário (serve de prévia)
    const etiqueta = (nome, c) => { const t = h('span', 'ag-tag' + (c ? ' cat-cor' : ''), nome); if (c) t.style.setProperty('--cat', c); return t; };
    const aoMudar = (raiz, fn) => { const f = () => { if (!raiz.isConnected) { document.removeEventListener('categorias-mudou', f); return; } fn(); }; document.addEventListener('categorias-mudou', f); };

    // todas as categorias que o site conhece: as suas (com ou sem cor) e as que já aparecem nos dados
    function todas() {
      const lista = dados.itens.map(i => ({ nome: i.nome, cor: i.cor, propria: true }));
      usadas().forEach(u => lista.push({ nome: u.nome, cor: '', propria: false }));
      return lista;
    }

    /* Seletor: um botão que abre a lista de categorias (bolinha + nome). Dentro dela: "Nenhuma", criar uma nova ali mesmo e "Gerenciar".
         Categorias.seletor({ valor: 'Imp' | () => 'Imp', aoEscolher(nome), vazio: 'Nenhuma', aoVoltar }) -> elemento */
    function seletor(o) {
      const raiz = h('div', 'cat-sel'), vazio = o.vazio || 'Nenhuma';
      let aberto = false, criando = false, erro = '';
      const valor = () => String(typeof o.valor === 'function' ? o.valor() : (o.valor || ''));
      const escolher = n => { aberto = false; criando = false; erro = ''; o.aoEscolher(n); desenhar(); };
      function desenhar() {
        const v = valor(), filhos = [];
        const btn = h('button', 'cat-sel-btn'); btn.type = 'button'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', String(aberto));
        if (o.id) btn.dataset.foco = o.id;
        btn.append(bolinha(v ? cor(v) : ''), h('span', 'cat-sel-nome' + (v ? '' : ' vazio'), v || vazio), h('span', 'cat-sel-seta', '▾'));
        btn.onclick = () => { aberto = !aberto; criando = false; erro = ''; desenhar(); };
        filhos.push(btn);
        if (aberto) {
          const lista = h('div', 'cat-sel-lista'); lista.setAttribute('role', 'listbox');
          const op = (nome, c, rot) => {
            const b = h('button', 'cat-sel-op' + ((nome === v || (nome && chave(nome) === chave(v))) ? ' atual' : '')); b.type = 'button'; b.setAttribute('role', 'option');
            b.append(bolinha(c), h('span', 'cat-sel-nome', rot || nome)); b.onclick = () => escolher(nome); return b;
          };
          lista.append(op('', '', vazio));
          const itens = todas(); if (v && !itens.some(i => chave(i.nome) === chave(v))) itens.unshift({ nome: v, cor: cor(v) });   // o valor de agora sempre aparece
          itens.forEach(i => lista.append(op(i.nome, i.cor)));
          if (!itens.length) lista.append(h('p', 'pn-dica', 'Nenhuma categoria ainda. Crie a primeira abaixo.'));
          if (criando) {
            const f = h('div', 'cat-sel-nova'), campo = h('input'); campo.type = 'text'; campo.maxLength = 40; campo.placeholder = 'Nome da nova categoria'; campo.autocomplete = 'off'; campo.setAttribute('aria-label', 'Nome da nova categoria');
            const ok = h('button', 'painel-btn', 'Criar'); ok.type = 'button';
            const criar_ = () => { const r = criar(campo.value); if (r) { erro = r; desenhar(); return; } escolher(String(campo.value).trim().slice(0, 40)); };
            ok.onclick = criar_; campo.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); criar_(); } else if (ev.key === 'Escape') { ev.stopPropagation(); criando = false; desenhar(); } };
            f.append(campo, ok); lista.append(f);
            if (erro) lista.append(h('p', 'pn-erro', erro));
            setTimeout(() => campo.focus({ preventScroll: true }), 0);
          } else {
            const novo = h('button', 'cat-sel-acao', '+ Nova categoria…'); novo.type = 'button'; novo.onclick = () => { criando = true; desenhar(); }; lista.append(novo);
          }
          const ger = h('button', 'cat-sel-acao', 'Gerenciar categorias e cores…'); ger.type = 'button'; ger.onclick = () => abrirEditor(o.aoVoltar); lista.append(ger);
          filhos.push(lista);
        }
        raiz.replaceChildren(...filhos);
      }
      aoMudar(raiz, desenhar); desenhar();
      return raiz;
    }

    /* Prévia: as categorias com a cor de cada uma + o botão que abre o editor (vai no ⚙ dos contêineres, junto da caixa "Cor das categorias").
         Categorias.resumo(aoVoltar) -> elemento */
    function resumo(aoVoltar) {
      const raiz = h('div', 'cat-resumo');
      function desenhar() {
        const lista = todas(), ch = h('div', 'cat-chips');
        if (!lista.length) ch.append(h('p', 'pn-dica', 'Nenhuma categoria ainda. Elas aparecem aqui quando existirem nos seus dados, ou quando você criar.'));
        lista.slice(0, 12).forEach(i => ch.append(etiqueta(i.nome, i.cor)));
        if (lista.length > 12) ch.append(h('small', null, '+' + (lista.length - 12)));
        const b = h('button', 'painel-btn', lista.length ? 'Escolher as cores das categorias' : 'Criar categorias'); b.type = 'button'; b.onclick = () => abrirEditor(aoVoltar);
        raiz.replaceChildren(ch, b);
      }
      aoMudar(raiz, desenhar); desenhar();
      return raiz;
    }

    // campos prontos para o Painel (tipo 'custom'): usados no ⚙ de qualquer contêiner
    //   Categorias.campo({ chave, rotulo, vazio, dica, mudar(chave, valor), voltar })   lista de categorias (ex.: "Categoria em destaque")
    //   Categorias.campoCores({ voltar, dica })                                           prévia das cores + botão (vai depois da caixa "Cor das categorias")
    const campo = o => ({ tipo: 'custom', montar: v => {
      const c = h('div', 'cat-campo'); c.append(h('span', 'pn-rotulo', o.rotulo));
      c.append(seletor({ valor: () => v[o.chave], vazio: o.vazio, aoEscolher: n => o.mudar(o.chave, n), aoVoltar: o.voltar }));
      if (o.dica) c.append(h('p', 'pn-dica', o.dica));
      return c;
    } });
    const campoCores = o => ({ tipo: 'custom', montar: () => { const c = h('div', 'cat-campo'); c.append(resumo((o || {}).voltar)); if (o && o.dica) c.append(h('p', 'pn-dica', o.dica)); return c; } });

    /* O editor (um painel flutuante, o mesmo dos outros contêineres): UMA lista com todas as categorias; toque na bolinha para escolher a cor */
    function editor() {
      const raiz = h('div', 'cat-ed');
      let aberta = null, erro = '', foco = null;                                                         // aberta = chave da categoria com a paleta aberta; foco = campo que volta a ter foco

      const paleta = (nome, atualCor) => {
        const p = h('div', 'cat-paleta'), grade = h('div', 'cat-amostras');
        PALETA.forEach((c, i) => {
          const b = h('button', 'cat-amostra' + (atualCor.toLowerCase() === c.toLowerCase() ? ' atual' : '')); b.type = 'button'; b.style.background = c;
          b.title = NOMES_COR[i]; b.setAttribute('aria-label', NOMES_COR[i]); b.setAttribute('aria-pressed', String(atualCor.toLowerCase() === c.toLowerCase()));
          b.onclick = () => { colorir(achar(nome) || nome, c); };
          grade.append(b);
        });
        const extra = h('div', 'cat-extra');
        const livre = h('input', 'cat-livre'); livre.type = 'color'; livre.value = COR_OK.test(atualCor) ? atualCor : PALETA[5]; livre.setAttribute('aria-label', 'Outra cor');
        livre.onchange = () => { colorir(achar(nome) || nome, livre.value); };
        const rl = h('label', 'cat-outra'); rl.append(livre, h('span', null, 'Outra cor…'));
        const sem = h('button', 'mini cat-sem', 'Sem cor'); sem.type = 'button'; sem.onclick = () => { colorir(achar(nome) || nome, ''); };
        extra.append(rl, sem);
        const previa = h('div', 'cat-previa'); previa.append(h('small', null, 'Assim aparece: '), etiqueta(nome, atualCor), h('small', 'cat-cor-nome', nomeDaCor(atualCor)));
        p.append(grade, extra, previa); return p;
      };
      const linhaCor = (nome, c, aoAbrir, aberta_) => {                                                 // o botão da cor: bolinha + seta, bem visível
        const b = h('button', 'cat-corbtn' + (aberta_ ? ' aberto' : '')); b.type = 'button'; b.setAttribute('aria-expanded', String(!!aberta_));
        b.title = b.ariaLabel = 'Escolher a cor de ' + nome; b.append(bolinha(c), h('span', 'cat-seta', '▾')); b.onclick = aoAbrir; return b;
      };

      function desenhar() {
        const filhos = [];
        filhos.push(h('p', 'pn-dica cat-intro', o.sub + '. Toque na bolinha de uma categoria para escolher a cor dela.'));
        const nova = h('div', 'cat-nova'), campo_ = h('input'); campo_.type = 'text'; campo_.maxLength = 40; campo_.placeholder = 'Nova categoria'; campo_.autocomplete = 'off'; campo_.setAttribute('aria-label', 'Nome da nova categoria'); campo_.dataset.foco = 'nova';
        const add = h('button', 'painel-btn', '+ Adicionar'); add.type = 'button';
        const adicionar = () => { foco = 'nova'; erro = criar(campo_.value); if (erro) desenhar(); };
        add.onclick = adicionar; campo_.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); adicionar(); } };
        nova.append(campo_, add); filhos.push(nova);
        const msg = h('p', 'pn-erro', erro); msg.hidden = !erro; filhos.push(msg);

        const lista = h('div', 'cat-lista');
        if (!dados.itens.length) lista.append(h('p', 'pn-dica', 'Você ainda não criou categorias. Escreva um nome acima e toque em Adicionar.'));
        dados.itens.forEach(item => {
          const k = chave(item.nome), linha = h('div', 'cat-linha');
          const nome = h('input'); nome.type = 'text'; nome.value = item.nome; nome.maxLength = 40; nome.autocomplete = 'off'; nome.setAttribute('aria-label', 'Nome da categoria'); nome.dataset.foco = 'n:' + k;
          nome.onchange = () => { erro = renomear(item, nome.value); if (erro) { nome.value = item.nome; desenhar(); } };
          const x = h('button', 'cat-x', '✕'); x.type = 'button'; x.title = x.ariaLabel = 'Apagar a categoria ' + item.nome;
          x.onclick = () => { if (confirm('Apagar a categoria “' + item.nome + '” da sua lista?\nNada muda na planilha.')) apagar(item); };
          if (o.icones) {                                                                                  // só o grupo financeiro: um ícone (emoji) curto antes do nome
            const ic = h('input', 'cat-icone'); ic.type = 'text'; ic.maxLength = 8; ic.value = item.icone || ''; ic.placeholder = '🙂'; ic.autocomplete = 'off'; ic.setAttribute('aria-label', 'Ícone (emoji) de ' + item.nome); ic.dataset.foco = 'i:' + k;
            ic.onchange = () => { item.icone = ic.value.trim().slice(0, 8); salvar(); };
            linha.classList.add('com-icone'); linha.append(linhaCor(item.nome, item.cor, () => { aberta = aberta === k ? null : k; desenhar(); }, aberta === k), ic, nome, x);
          } else linha.append(linhaCor(item.nome, item.cor, () => { aberta = aberta === k ? null : k; desenhar(); }, aberta === k), nome, x);
          lista.append(linha);
          if (aberta === k) lista.append(paleta(item.nome, item.cor));
        });
        filhos.push(lista);

        const ja = usadas();
        if (ja.length) {
          const bloco = h('div', 'cat-usadas');
          bloco.append(h('h3', 'pn-secao', 'Já aparecem nos seus dados'), h('p', 'pn-dica', 'Ainda sem cor. Toque na bolinha para dar uma.'));
          ja.forEach(u => {
            const k = chave(u.nome), linha = h('div', 'cat-linha cat-usada');
            const t = h('span', 'cat-nome', u.nome), de = h('small', null, u.de.map(d => ROTULO_ORIGEM[d] || d).join(', '));
            linha.append(linhaCor(u.nome, '', () => { aberta = aberta === k ? null : k; desenhar(); }, aberta === k), t, de); bloco.append(linha);
            if (aberta === k) bloco.append(paleta(u.nome, ''));
          });
          filhos.push(bloco);
        }
        filhos.push(h('p', 'pn-dica', 'Nada é escrito na planilha: as cores ficam no site (e no Sheets do Armazém, se estiver ligado). Renomear não muda o que já foi gravado: o nome antigo continua com a mesma cor. Apagar só tira da sua lista. Esta lista é só de: ' + o.sub.toLowerCase() + '.'));
        raiz.replaceChildren(...filhos);
        const alvo = foco ? [...raiz.querySelectorAll('[data-foco]')].find(n => n.dataset.foco === foco) : null;
        foco = null; if (alvo) alvo.focus({ preventScroll: true });
      }
      aoMudar(raiz, () => { erro = ''; desenhar(); });
      desenhar();
      return raiz;
    }

    // aoVoltar (opcional): função que reabre o painel de onde você veio; com ela aparece o botão "‹ Voltar"
    function abrirEditor(aoVoltar) {
      const aberto = document.querySelector('dialog[open]'); if (aberto) aberto.close();                // o painel flutua por cima da página: fecha as Configurações antes
      const volta = typeof aoVoltar === 'function' ? aoVoltar : null;
      Painel.abrir({ id: 'cfg:categorias:' + id, titulo: o.titulo, subtitulo: o.sub + ' · as mudanças valem na hora', campos: [{ tipo: 'custom', montar: () => editor() }], valores: () => ({}), aoMudar: () => {},
        botoes: volta ? [{ rotulo: '‹ Voltar', acao: () => { Painel.fechar(); volta(); } }] : [] });
    }
    return { cor, ponto, nomes, sugestoes, canonico, icone, rotulo, temPropria, itens, fornecer, abrirEditor, todas, seletor, resumo, campo, campoCores, recarregar };
  }

  // os dois grupos. Formato guardado: { itens: [...estudo], agenda: { itens: [...] } }. Quem já tinha só "itens" continua igual no estudo,
  // e a agenda começa com uma CÓPIA dessa lista (nada se perde; apague de cada lado o que não serve).
  const bruto = Armazem.obter(CHAVE, null), deAgenda = v => (v && v.agenda && typeof v.agenda === 'object') ? v.agenda : v;
  const estudo = criarGrupo('estudo', { titulo: 'Categorias de estudo', sub: 'O que você está estudando (cronômetro e sessões)', origens: { pomodoro: 'planilha de categorias', sessoes: 'sessões' }, inicial: bruto });
  const agenda = criarGrupo('agenda', { titulo: 'Categorias da agenda', sub: 'Importância dos compromissos (Agenda, calendário e gráficos)', origens: { agenda: 'agenda' }, inicial: deAgenda(bruto) });
  // o grupo financeiro começa VAZIO (não copia nada) e é guardado dentro do mesmo valor, em "financeiro"; quem não usa não vê diferença
  const financeiro = criarGrupo('financeiro', { titulo: 'Categorias financeiras', sub: 'Gastos e receitas (página Financeiro)', origens: {}, icones: true, inicial: bruto && bruto.financeiro });
  function gravarTudo() { Armazem.guardar(CHAVE, { itens: estudo.itens(), agenda: { itens: agenda.itens() }, financeiro: { itens: financeiro.itens() } }); Util.avisar('categorias-mudou'); }
  Armazem.usar(CHAVE, () => { const b = Armazem.obter(CHAVE, null); estudo.recarregar(b); agenda.recarregar(deAgenda(b)); financeiro.recarregar(b && b.financeiro); Util.avisar('categorias-mudou'); });   // chegou de outro aparelho

  // fornecedores do cronômetro (a lista lida da planilha e as sessões já gravadas neste aparelho)
  estudo.fornecer('pomodoro', () => (typeof categorias !== 'undefined' ? categorias : []));
  estudo.fornecer('sessoes', () => (typeof log !== 'undefined' ? log : []).map(e => e.categoria));

  // entrada nas Configurações (vale para o site todo) e a aba "Categorias" do ⚙ do cronômetro
  try {
    Configuracoes.secao({ id: 'categorias', titulo: 'Categorias de estudo', montar: corpo => {
      corpo.append(h('p', 'dica', 'O que você está estudando. Vale para o cronômetro e as sessões.')); corpo.append(estudo.resumo());
    } });
    Configuracoes.secao({ id: 'categorias-agenda', titulo: 'Categorias da agenda', montar: corpo => {
      corpo.append(h('p', 'dica', 'A importância dos compromissos. Vale para a Agenda, o calendário e os gráficos.')); corpo.append(agenda.resumo());
    } });
    Configuracoes.secao({ id: 'categorias-financeiro', titulo: 'Categorias financeiras', montar: corpo => {
      corpo.append(h('p', 'dica', 'Gastos e receitas: nome, cor e um ícone (emoji) opcional. Vale para a página Financeiro.')); corpo.append(financeiro.resumo());
    } });
  } catch (e) { console.error('categorias: não consegui criar a seção nas Configurações:', e); }
  const bt = document.getElementById('cat-editar'); if (bt) bt.onclick = () => estudo.abrirEditor();
  const slot = document.getElementById('sh-cats-cores');
  if (slot) slot.append(estudo.resumo(() => { const g = document.querySelector('#pg-pomo .fixo-engrenagem'); if (g) g.click(); }));

  // Categorias.* = o grupo "estudo" (o cronômetro usa assim); Categorias.agenda.* = o grupo da agenda
  return Object.assign({}, estudo, { estudo, agenda, financeiro });
})();