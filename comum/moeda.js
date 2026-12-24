/* Moeda e valores: como o site mostra dinheiro, e o botão "ocultar valores". Nada de moeda fixa no código.
   A moeda é escolhida pela tela (Configurações → Esta página, na página que usa valores) e guardada no Armazém (chave "financeiro":
   navegador + Sheets, se ligado). Sem moeda escolhida os valores aparecem só como número (ex.: 1.234,50), no formato do idioma do navegador (Intl).
   "Ocultar valores" fica só neste aparelho (localStorage 'fin-ocultar'): borra os números marcados com a classe .valor.

   Como usar (quem mostra dinheiro):
     Moeda.formatar(1234.5)                 '1.234,50' ou 'R$ 1.234,50' (com moeda escolhida); null/NaN vira '–'
     Moeda.formatar(v, { compacto: true })  '1,2 mil' (eixos de gráfico); { sinal: true } põe '+' nos positivos
     Moeda.valor(v, opcoes)                 <span class="valor">…</span>: use este para o valor poder ser borrado ao ocultar
     Moeda.codigo()                         'BRL' ou '' (sem moeda)
     Moeda.definir('BRL')                   escolhe a moeda ('' = sem moeda); avisa 'moeda-mudou'
     Moeda.ocultando() / Moeda.alternar()   ocultar valores neste aparelho; avisa 'valores-ocultos'
     Moeda.montarSecao(corpo)               a seção das Configurações (moeda + ocultar); a página a usa em "configuracoes": [{ id, titulo, montar }]
   A página liga o botão do olho (canto do site) com  valores: true  no paginas.js. Estilo: css/financeiro.css.
   Carregue depois de armazem.js e roteador.js (usa Roteador.acaoDePagina), antes de paginas.js. */
const Moeda = (() => {
  const h = Util.h, CHAVE = 'financeiro', LS_OCULTAR = 'fin-ocultar';
  const limpar = v => ({ moeda: v && typeof v.moeda === 'string' && /^[A-Z]{3}$/.test(v.moeda) ? v.moeda : '' });
  let dados = limpar(Armazem.obter(CHAVE, null));
  Armazem.usar(CHAVE, () => { dados = limpar(Armazem.obter(CHAVE, null)); Util.avisar('moeda-mudou'); });   // chegou de outro aparelho

  const formatadores = new Map();
  function fmt(o) {
    const chave = (dados.moeda || '-') + (o.compacto ? 'c' : '');
    if (!formatadores.has(chave)) {
      let f;
      try {
        f = o.compacto ? new Intl.NumberFormat(undefined, Object.assign({ notation: 'compact', maximumFractionDigits: 1 }, dados.moeda ? { style: 'currency', currency: dados.moeda } : {}))
          : new Intl.NumberFormat(undefined, dados.moeda ? { style: 'currency', currency: dados.moeda } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      } catch (e) { f = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }   // código de moeda que o navegador não conhece
      formatadores.set(chave, f);
    }
    return formatadores.get(chave);
  }
  function formatar(v, o = {}) {
    const n = typeof v === 'number' ? v : (v == null || v === '' ? NaN : Number(v));
    if (!Number.isFinite(n)) return '–';
    return (o.sinal && n > 0 ? '+' : '') + fmt(o).format(n);
  }
  const valor = (v, o) => { const e = h('span', 'valor', formatar(v, o)); return e; };

  const codigo = () => dados.moeda;
  function definir(cod) {
    const c = String(cod || '').toUpperCase(); dados = limpar({ moeda: c });
    Armazem.guardar(CHAVE, dados); formatadores.clear(); Util.avisar('moeda-mudou');
  }

  /* ---------- ocultar valores (só neste aparelho) ---------- */
  let oculta = false; try { oculta = localStorage.getItem(LS_OCULTAR) === '1'; } catch (e) { /* sem localStorage: fica visível */ }
  const aplicarOcultar = () => document.body.classList.toggle('ocultar-valores', oculta);
  const ocultando = () => oculta;
  function alternar() {
    oculta = !oculta; try { localStorage.setItem(LS_OCULTAR, oculta ? '1' : '0'); } catch (e) { /* idem */ }
    aplicarOcultar(); Util.avisar('valores-ocultos');
  }
  if (document.body) aplicarOcultar(); else document.addEventListener('DOMContentLoaded', aplicarOcultar);

  // o botão do olho, no canto do site, só nas páginas com  valores: true
  const OLHO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  Roteador.acaoDePagina(info => !(info.pagina && info.pagina.valores) ? null : {
    rotulo: 'Ocultar valores', dica: 'Borrar os valores na tela (só neste aparelho)', canto: true, icone: OLHO, fazer: alternar,
    botao: b => { const marcar = () => { b.setAttribute('aria-pressed', String(oculta)); b.classList.toggle('ativo', oculta); }; marcar(); document.addEventListener('valores-ocultos', marcar); }
  });

  /* ---------- a seção das Configurações ---------- */
  function lista() {
    let cods = []; try { cods = Intl.supportedValuesOf('currency'); } catch (e) { /* navegador antigo */ }
    if (!cods.length) cods = ['BRL', 'USD', 'EUR', 'GBP', 'JPY'];
    let nomes = null; try { nomes = new Intl.DisplayNames(undefined, { type: 'currency' }); } catch (e) { /* sem nomes */ }
    return cods.map(c => [c, nomes ? (nomes.of(c) || c) : c]).sort((a, b) => a[1].localeCompare(b[1]));
  }
  function montarSecao(corpo) {
    const sel = h('select'); sel.id = 'moeda-sel'; sel.setAttribute('aria-label', 'Moeda');
    sel.append(new Option('Sem moeda (só o número)', ''));
    lista().forEach(([c, n]) => sel.append(new Option(c + ' — ' + n, c)));
    sel.value = dados.moeda;
    const ex = h('p', 'dica'), atualizarEx = () => { ex.textContent = 'Exemplo: ' + formatar(1234.5) + ' · ' + formatar(-0.5); };
    sel.onchange = () => { definir(sel.value); atualizarEx(); };
    const lb = h('label', 'fin-campo'); lb.append(h('span', null, 'Moeda dos valores'), sel);
    const chk = h('input'); chk.type = 'checkbox'; chk.checked = oculta; chk.id = 'moeda-ocultar';
    chk.onchange = () => { if (chk.checked !== oculta) alternar(); };
    document.addEventListener('valores-ocultos', () => { chk.checked = oculta; });
    const lo = h('label', 'fin-caixa'); lo.append(chk, h('span', null, 'Ocultar os valores na tela (só neste aparelho)'));
    atualizarEx(); corpo.append(lb, ex, lo);
  }

  return { formatar, valor, codigo, definir, ocultando, alternar, montarSecao };
})();