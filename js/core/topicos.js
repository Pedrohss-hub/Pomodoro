/* Tópicos: o conteúdo de uma disciplina (o que ela vai ensinar), em lista com níveis livres (tópico > subtópico > ...).
   Só funções puras (não mexe na tela nem no navegador), por isso dá para testar em Node. Quem desenha é js/containers/conteudo.js;
   quem guarda é Semestre (js/core/semestre.js), no campo "topicos" de cada disciplina.

   Formato de um tópico:  { id, nome, feito, subs: [ ...tópicos ] }
   Só o tópico do 1º nível tem caixa de marcar (feito); os de dentro são só texto. O progresso conta só o 1º nível.

   Como usar:
     Topicos.normalizar(lista)          limpa uma lista vinda do Sheets/backup (ids, textos, limite de níveis)
     Topicos.progresso(lista)           { feitos, total, pct }  (pct de 0 a 100, inteiro; itens sem texto não contam)
     Topicos.limpar(lista, manter)      tira itens vazios sem subitens (menos o de id "manter"); devolve quantos saíram
     Topicos.proximo(lista)             o 1º tópico principal ainda sem marcar (ou null)
     Topicos.contar(lista)              quantos itens há no total (todos os níveis)
     Topicos.criar(nome)                um tópico novo
     Topicos.achar(lista, id)           { no, irmaos, i, nivel } ou null
     Topicos.remover / mover / recuar / avancar (lista, id)   mexem na lista e devolvem true se mudou
                                        mover(lista, id, -1 | +1) sobe/desce entre irmãos; recuar = vira subtópico do irmão de cima;
                                        avancar = sobe um nível (fica logo depois do pai)
     Topicos.parsear(texto)             lê uma lista escrita em texto (recuo, "-", "*", "1.", "1.2", "#", "[ ]") e devolve { lista, total }
     Topicos.paraTexto(lista)           o contrário: texto com "- " e recuo de 2 espaços
     Topicos.pedido(nomeDaDisciplina, ementa)   o texto para colar na IA; se a ementa vier, já entra no pedido
   Nada do seu curso fica escrito aqui. Carregue antes de js/core/semestre.js. */
const Topicos = (() => {
  const MAX_NIVEL = 6;                 // até 6 níveis de profundidade (tópico, sub, sub-sub...)
  const MAX_TEXTO = 200;
  const novoId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const criar = nome => ({ id: novoId(), nome: String(nome == null ? '' : nome).slice(0, MAX_TEXTO), feito: false, subs: [] });

  function normalizar(lista, nivel = 0, usados = new Set()) {
    if (!Array.isArray(lista) || nivel >= MAX_NIVEL) return [];
    return lista.filter(t => t && typeof t === 'object').map(t => {
      let id = typeof t.id === 'string' && /^[a-z0-9_-]+$/i.test(t.id) && !usados.has(t.id) ? t.id : novoId();
      while (usados.has(id)) id = novoId();
      usados.add(id);
      return { id, nome: String(t.nome == null ? '' : t.nome).slice(0, MAX_TEXTO), feito: nivel === 0 && t.feito === true, subs: normalizar(t.subs, nivel + 1, usados) };
    });
  }

  const contar = lista => lista.reduce((n, t) => n + 1 + contar(t.subs), 0);
  const profundidade = t => 1 + t.subs.reduce((m, s) => Math.max(m, profundidade(s)), 0);   // 1 = sem subs
  const vazio = t => !String(t.nome).trim();
  // tira os itens SEM texto e SEM subitens (sobras de um Enter a mais); "manter" é o id de um item que está sendo digitado agora. Devolve quantos saíram
  function limpar(lista, manter) {
    let n = 0;
    for (let i = lista.length - 1; i >= 0; i--) {
      n += limpar(lista[i].subs, manter);
      if (vazio(lista[i]) && !lista[i].subs.length && lista[i].id !== manter) { lista.splice(i, 1); n++; }
    }
    return n;
  }
  function progresso(lista) {                                   // itens sem texto não contam
    const itens = lista.filter(t => !vazio(t)), total = itens.length, feitos = itens.filter(t => t.feito).length;
    return { feitos, total, pct: total ? Math.round(feitos / total * 100) : 0 };
  }
  const proximo = lista => lista.find(t => !t.feito && !vazio(t)) || null;

  function achar(lista, id, nivel = 0) {
    for (let i = 0; i < lista.length; i++) {
      if (lista[i].id === id) return { no: lista[i], irmaos: lista, i, nivel };
      const r = achar(lista[i].subs, id, nivel + 1);
      if (r) return r;
    }
    return null;
  }
  function remover(lista, id) { const r = achar(lista, id); if (!r) return false; r.irmaos.splice(r.i, 1); return true; }
  function mover(lista, id, delta) {
    const r = achar(lista, id); if (!r) return false;
    const j = r.i + (delta < 0 ? -1 : 1);
    if (j < 0 || j >= r.irmaos.length) return false;
    [r.irmaos[r.i], r.irmaos[j]] = [r.irmaos[j], r.irmaos[r.i]]; return true;
  }
  function recuar(lista, id) {
    const r = achar(lista, id); if (!r || r.i === 0) return false;
    const pai = r.irmaos[r.i - 1];
    if (r.nivel + 1 + profundidade(r.no) > MAX_NIVEL) return false;          // não passa do limite de níveis
    r.irmaos.splice(r.i, 1); r.no.feito = false; pai.subs.push(r.no); return true;
  }
  function avancar(lista, id) {
    const r = achar(lista, id); if (!r || r.nivel === 0) return false;
    // o pai é o item cuja lista de subs é r.irmaos
    const buscaPai = (l) => { for (let i = 0; i < l.length; i++) { if (l[i].subs === r.irmaos) return { pais: l, i }; const x = buscaPai(l[i].subs); if (x) return x; } return null; };
    const p = buscaPai(lista); if (!p) return false;
    r.irmaos.splice(r.i, 1); p.pais.splice(p.i + 1, 0, r.no); return true;
  }

  /* ---------- texto -> lista ---------- */
  // tira o que é enfeite do começo da linha e diz o nível dela
  function lerLinha(bruta) {
    let s = bruta.replace(/\t/g, '    ').replace(/\s+$/, '');
    if (!s.trim() || /^\s*(```|~~~)/.test(s) || /^\s*---+\s*$/.test(s)) return null;
    const recuo = /^ */.exec(s)[0].length; s = s.trim();
    let titulo = 0, m;
    if ((m = /^(#{1,6})\s+(.*)$/.exec(s))) { titulo = m[1].length; s = m[2]; }              // # Título, ## Subtítulo
    let marcado = false, dotted = 0;
    s = s.replace(/^[-*+•–·]\s+/, '');                                                       // marcador de lista
    if ((m = /^\[( |x|X)\]\s*(.*)$/.exec(s))) { marcado = m[1] !== ' '; s = m[2]; }          // [ ] e [x]
    if ((m = /^(\d+(?:\.\d+)+)[.):]?\s+(.*)$/.exec(s))) { dotted = m[1].split('.').length; s = m[2]; }   // 2.1.3 -> 3 partes
    else if ((m = /^(\d+|[a-zA-Z])[.)]\s+(.*)$/.exec(s))) { s = m[2]; }                      // 1.  1)  a)
    s = s.replace(/\*\*|__/g, '').replace(/^`+|`+$/g, '').trim();
    if (!s) return null;
    return { texto: s.slice(0, MAX_TEXTO), recuo, titulo, dotted, marcado };
  }
  function parsear(texto) {
    const linhas = String(texto == null ? '' : texto).split(/\r?\n/).map(lerLinha).filter(Boolean);
    let larguras = [], base = 0, anterior = -1;                // larguras: pilha de recuos; base: nível logo abaixo do último título "#"
    const raiz = [], pilha = [];                               // pilha[n] = o último item do nível n
    linhas.forEach(l => {
      let nivel;
      if (l.titulo) { nivel = l.titulo - 1; base = nivel + 1; larguras = []; }
      else if (l.dotted) nivel = l.dotted - 1;                 // numeração 2.1.3 manda no nível
      else {
        while (larguras.length && l.recuo < larguras[larguras.length - 1]) larguras.pop();
        if (!larguras.length || l.recuo > larguras[larguras.length - 1]) larguras.push(l.recuo);
        nivel = base + larguras.length - 1;
      }
      nivel = Math.max(0, Math.min(nivel, anterior + 1, MAX_NIVEL - 1));      // não pula nível e respeita o limite
      const t = criar(l.texto); if (nivel === 0 && l.marcado) t.feito = true;
      if (nivel === 0) raiz.push(t); else pilha[nivel - 1].subs.push(t);
      pilha.length = nivel; pilha[nivel] = t; anterior = nivel;
    });
    return { lista: raiz, total: contar(raiz) };
  }

  function paraTexto(lista, nivel = 0) {
    return lista.map(t => '  '.repeat(nivel) + '- ' + t.nome + (t.subs.length ? '\n' + paraTexto(t.subs, nivel + 1) : '')).join('\n');
  }

  const pedido = (nome, ementa) => [
    'Transforme a ementa abaixo em uma lista de tópicos de estudo' + (nome ? ' da disciplina "' + nome + '"' : '') + '.',
    '',
    'Regras:',
    '- Tópicos principais: as grandes unidades da disciplina, na ordem em que aparecem (normalmente de 5 a 12).',
    '- Dentro de cada tópico principal, coloque os subtópicos que a ementa citar (pode ter subtópico dentro de subtópico).',
    '- Não invente conteúdo que não esteja na ementa. Frases curtas, sem ponto final.',
    '- Formato: uma linha por item, começando com "- ", e 2 espaços de recuo a cada nível. Sem numeração, sem negrito, sem explicações.',
    '- Responda só com a lista, dentro de um bloco de código.',
    '',
    'Exemplo do formato:',
    '- Tópico principal A',
    '  - Subtópico A1',
    '    - Detalhe A1a',
    '  - Subtópico A2',
    '- Tópico principal B',
    '',
    'Ementa:',
    (String(ementa || '').trim() || '(cole aqui a ementa)')
  ].join('\n');

  const api = { MAX_NIVEL, criar, normalizar, contar, limpar, progresso, proximo, achar, remover, mover, recuar, avancar, parsear, paraTexto, pedido };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();