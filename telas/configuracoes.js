/* Configurações: seções que UMA PÁGINA registra dentro do diálogo de Configurações (#btn-config).
   A seção só aparece quando essa página está aberta e leva a marca "da página X" no título, para ficar claro a quem ela vale.

   Uso mais simples: no telas/paginas.js, na página, a lista "configuracoes":
     { id: 'grade', titulo: 'Grade', ..., configuracoes: [
         { id: 'dados', titulo: 'Dados e backup', alvo: '#pg-grade .pl-dados' },       // leva um bloco que já está no index.html (ids e botões continuam iguais)
         { id: 'extra', titulo: 'Outra seção', montar: corpo => { corpo.append(Util.h('p', 'dica', 'texto')); } }   // ou monta na hora
     ] }
   Campos de cada seção:
     id       identificador (único na página)
     titulo   o que aparece na tela
     alvo     (opcional) seletor do bloco que vai para dentro da seção; se for um <details>, entra só o conteúdo dele (.cx-corpo)
     montar   (opcional) função(corpo) que preenche a seção
     aberta   (opcional) true = a seção começa aberta
     aba      (opcional) em qual ABA do diálogo a seção aparece: 'geral' | 'dados' (o padrão) | 'sync' | 'pagina' | 'avancado'. Seção de uma página vai para 'pagina' ("Esta página") se não disser outra.
   As abas do diálogo (Geral, Dados, Sincronização, Esta página, Avançado) são desenhadas aqui; os blocos escritos no index.html dizem a aba no atributo data-aba.
   Uma aba sem nenhuma seção visível some (ex.: "Esta página" numa página sem seções).
   Também dá para chamar direto: Configuracoes.secao({ pagina: 'id-da-pagina', paginaTitulo: 'Nome', id, titulo, alvo | montar, aba }).
   Carregue antes de paginas.js (depois de util.js). A seção aparece/some sozinha ao trocar de página (evento 'pagina-mudou' do Roteador). */
const Configuracoes = (() => {
  const h = Util.h, secoes = [];

  const lugar = () => document.querySelector('#dlg-config .config');

  const ABAS = [['geral', 'Geral'], ['dados', 'Dados'], ['sync', 'Sincronização'], ['pagina', 'Esta página'], ['avancado', 'Avançado']];
  let abaAtual = 'geral', barra = null;

  // mostra só as seções da página aberta e só as da aba aberta (seção sem página aparece sempre); aba sem seção visível some da barra
  function atualizar() {
    const raiz = lugar(); if (!raiz) return;
    const pg = typeof Roteador !== 'undefined' ? Roteador.atual() : null;
    const itens = [...raiz.children].filter(e => e.dataset && e.dataset.aba);
    const daPagina = e => { const s = secoes.find(x => x.el === e); return !!(s && s.pagina && s.pagina !== pg); };
    const abasComConteudo = new Set(itens.filter(e => !daPagina(e)).map(e => e.dataset.aba));
    if (!abasComConteudo.has(abaAtual)) abaAtual = ABAS.map(a => a[0]).find(k => abasComConteudo.has(k)) || 'geral';
    itens.forEach(e => { e.hidden = daPagina(e) || e.dataset.aba !== abaAtual; });
    if (!barra) return;
    [...barra.children].forEach(b => { const k = b.dataset.aba; b.hidden = !abasComConteudo.has(k); b.classList.toggle('atual', k === abaAtual); b.setAttribute('aria-selected', String(k === abaAtual)); });
  }
  // a barra de abas, no topo da área de configurações (uma vez só)
  function montarBarra() {
    const raiz = lugar(); if (!raiz || barra) return;
    barra = h('div', 'pn-abas cfg-abas'); barra.setAttribute('role', 'tablist');
    ABAS.forEach(([k, rot]) => { const b = h('button', 'pn-aba', rot); b.type = 'button'; b.dataset.aba = k; b.setAttribute('role', 'tab'); b.onclick = () => { abaAtual = k; atualizar(); raiz.scrollTop = 0; }; barra.append(b); });
    raiz.classList.add('com-abas'); raiz.prepend(barra);
    [...raiz.children].forEach(e => { if (e !== barra && !e.dataset.aba && e.tagName !== 'DATALIST') e.dataset.aba = 'geral'; });   // o que não disser a aba fica em Geral
    atualizar();
  }

  // leva o conteúdo de um bloco do index.html para a seção (os elementos são MOVIDOS, não copiados: ids e botões continuam funcionando)
  function levar(alvo, corpo) {
    const el = typeof alvo === 'string' ? document.querySelector(alvo) : alvo;
    if (!el) throw new Error('não achei ' + alvo + ' no index.html');
    const fonte = el.querySelector(':scope > .cx-corpo') || el;
    [...fonte.childNodes].forEach(n => corpo.append(n));
    el.remove();
  }

  function secao(def) {
    const raiz = lugar();
    if (!raiz) throw new Error('não achei as Configurações (#dlg-config .config)');
    const sid = (def.pagina ? def.pagina + ':' : '') + def.id;
    if (secoes.some(s => s.sid === sid)) return;                     // já registrada
    montarBarra();
    const el = h('details', 'sh cfg-secao'); el.dataset.secao = sid; el.dataset.aba = def.aba || (def.pagina ? 'pagina' : 'dados');
    el.open = true;                                                  // dentro das abas a seção fica sempre aberta (o título só separa)
    const resumo = h('summary'); resumo.append(def.titulo || def.id);
    if (def.pagina) resumo.append(h('small', 'cfg-pag', ' · da página ' + (def.paginaTitulo || def.pagina)));
    const corpo = h('div', 'cx-corpo');
    el.append(resumo, corpo);
    if (def.alvo) levar(def.alvo, corpo);
    if (typeof def.montar === 'function') def.montar(corpo);
    const antes = raiz.querySelector('#av-det');                      // fica antes de "Avançado"
    if (antes) raiz.insertBefore(el, antes); else raiz.append(el);
    secoes.push({ sid, pagina: def.pagina || null, el });
    atualizar();
  }

  document.addEventListener('pagina-mudou', atualizar);
  document.addEventListener('DOMContentLoaded', montarBarra);
  return { secao, atualizar };
})();