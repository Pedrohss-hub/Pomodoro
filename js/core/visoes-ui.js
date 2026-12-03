/* Tela das visões (js/core/visoes.js): a seção "Visão" que entra no ⚙ de um contêiner (hoje, o gráfico).
   Tudo vale na hora: cada campo que você muda já é guardado e a visão é recalculada. Nada aqui lê ou grava na planilha.

   Como usar (campo do Painel, tipo 'custom'):
     VisoesUI.campo({ visao: () => objetoGuardado | null, fonte: () => Fontes.obter(id), aoMudar(visaoNova), resumo: false })
   resumo: true = para um número só (Resumo): esconde "Agrupar por" e "Separar por categoria" e guarda agrupar: 'total'.
   A seção mostra: agrupar por, período (por calendário), primeiro dia da semana (só quando a semana importa), "mostrar o período anterior",
   "separar por categoria", os cálculos (pode haver vários) e os filtros. Campos e categorias vêm da FONTE escolhida: nada fixo no código.
   Nomes dos dias da semana vêm do Intl (idioma do navegador). Texto entra sempre como texto, nunca como HTML.
   Estilo: css/visoes.css (classes vo-*), mais as de css/fontes.css (.fo). Carregue depois de visoes.js, fontes.js e util.js. */
const VisoesUI = (() => {
  const h = Util.h;
  const NUM = ['numero', 'duracao', 'hora', 'simnao'], PARA_FILTRO = ['texto', 'categoria'];
  const cap = t => { const s = String(t).replace(/\./g, '').trim(); return s.charAt(0).toLocaleUpperCase() + s.slice(1); };
  function nomesDias() {                                                  // domingo…sábado no idioma do navegador (2021-01-03 foi um domingo)
    let f; try { f = new Intl.DateTimeFormat(navigator.language, { weekday: 'long', timeZone: 'UTC' }); } catch { f = new Intl.DateTimeFormat(undefined, { weekday: 'long', timeZone: 'UTC' }); }
    return [0, 1, 2, 3, 4, 5, 6].map(i => cap(f.format(new Date(Date.UTC(2021, 0, 3 + i)))));
  }
  const nomeCampo = c => c.cabecalho || c.chave;

  function seletor(o) {
    const raiz = h('div', 'fo vo');
    const sel = (opcoes, valor, aoMudar, foco, rotulo) => {
      const s = h('select'); s.dataset.foco = foco; s.ariaLabel = rotulo;
      opcoes.forEach(([v, t]) => { const op = h('option', null, t); op.value = v; s.append(op); });
      s.value = String(valor); if (s.value !== String(valor)) s.value = opcoes.length ? opcoes[0][0] : '';
      s.onchange = () => aoMudar(s.value); return s;
    };
    const campo = (rotulo, el, dica) => { const c = h('div', 'fo-campo'); c.append(h('label', null, rotulo), el); if (dica) c.append(h('p', 'pn-dica', dica)); return c; };
    const caixa = (rotulo, marcado, aoMudar, foco) => {
      const l = h('label', 'vo-caixa'), i = h('input'); i.type = 'checkbox'; i.checked = !!marcado; i.dataset.foco = foco; i.onchange = () => aoMudar(i.checked);
      l.append(i, h('span', null, rotulo)); return l;
    };
    // pega a visão guardada, deixa a função mexer, valida de novo, guarda e redesenha
    const mudar = fn => { const v = Visoes.limpar(o.visao()); fn(v); if (o.resumo) { v.agrupar = 'total'; v.separar = false; } o.aoMudar(Visoes.limpar(v)); desenhar(); };

    function desenhar() {
      const a = document.activeElement, foco = a && raiz.contains(a) && a.dataset ? a.dataset.foco : null;
      const f = o.fonte(), v = Visoes.limpar(o.visao()); if (o.resumo) { v.agrupar = 'total'; v.separar = false; }
      raiz.replaceChildren();
      if (!f) { raiz.append(h('p', 'pn-dica', 'Escolha uma fonte de dados acima para montar a visão.')); return; }
      const cs = f.campos || [], numericos = cs.filter(c => NUM.includes(c.tipo)), textuais = cs.filter(c => PARA_FILTRO.includes(c.tipo));
      const paraCalculo = como => como === 'somar' ? numericos.filter(n => n.tipo !== 'hora') : numericos;   // somar horas do dia não faz sentido
      const temCategoria = cs.some(c => c.tipo === 'categoria' || c.chave === 'categoria');

      if (!o.resumo) raiz.append(campo('Agrupar por', sel(Visoes.AGRUPAR.filter(([k]) => k !== 'categoria' || temCategoria), v.agrupar, k => mudar(x => { x.agrupar = k; if (k === 'categoria') x.separar = false; }), 'vo-agrupar', 'Agrupar por')));
      raiz.append(campo('Período', sel(Visoes.PERIODOS, v.periodo, k => mudar(x => { x.periodo = k; if (!/^atual:/.test(k)) x.anterior = false; }), 'vo-periodo', 'Período'), 'Pelo calendário: “semana atual” vai do primeiro dia da semana até o último, não “os últimos 7 dias”.'));
      if (v.agrupar === 'semana' || /semana/.test(v.periodo)) {
        const padrao = nomesDias()[Visoes.primeiroDiaPadrao()];
        raiz.append(campo('A semana começa no(a)', sel([['', 'Padrão do idioma (' + padrao + ')']].concat(nomesDias().map((n, i) => [String(i), n])), v.primeiroDia == null ? '' : String(v.primeiroDia),
          k => mudar(x => { x.primeiroDia = k === '' ? null : Number(k); }), 'vo-primeiro', 'Primeiro dia da semana')));
      }
      if (/^atual:/.test(v.periodo) && v.agrupar !== 'categoria' && !v.separar) raiz.append(caixa(o.resumo ? 'Mostrar também o valor do período anterior' : 'Mostrar também o período anterior do 1º cálculo (apagado ao fundo)', v.anterior, k => mudar(x => { x.anterior = k; }), 'vo-ant'));
      if (!o.resumo && v.agrupar !== 'categoria' && temCategoria) raiz.append(caixa('Separar por categoria (uma cor para cada)', v.separar, k => mudar(x => { x.separar = k; if (k) x.anterior = false; }), 'vo-sep'));

      // cálculos: pode haver mais de um ao mesmo tempo
      raiz.append(h('h4', 'vo-tit', 'Cálculos'));
      v.calculos.forEach((c, i) => {
        const lin = h('div', 'vo-linha');
        const como = sel(Visoes.COMO, c.como, k => mudar(x => {
          const cc = x.calculos[i]; cc.como = k;
          const ok = paraCalculo(k);
          if (k !== 'contar' && !ok.some(n => n.chave === cc.campo)) cc.campo = ok[0] ? ok[0].chave : '';
          if (k !== 'contar' && !cc.campo) cc.como = 'contar';
        }), 'vo-como' + i, 'Cálculo ' + (i + 1));
        const lista = c.como === 'contar' ? [['', 'registros']].concat(cs.map(n => [n.chave, 'preenchidos em ' + nomeCampo(n)])) : paraCalculo(c.como).map(n => [n.chave, nomeCampo(n)]);
        const alvo = sel(lista, c.campo, k => mudar(x => { x.calculos[i].campo = k; }), 'vo-campo' + i, 'Campo do cálculo ' + (i + 1));
        const rm = h('button', 'mini vo-x', '✕'); rm.type = 'button'; rm.title = rm.ariaLabel = 'Remover o cálculo ' + (i + 1); rm.disabled = v.calculos.length < 2; rm.onclick = () => mudar(x => { x.calculos.splice(i, 1); });
        lin.append(como, alvo, rm); raiz.append(lin);
      });
      if (v.calculos.length < 6) {
        const mais = h('button', 'mini', '+ Cálculo'); mais.type = 'button';
        mais.onclick = () => mudar(x => { const p = paraCalculo('somar')[0]; x.calculos.push(p ? { campo: p.chave, como: 'somar' } : { campo: '', como: 'contar' }); });
        raiz.append(mais);
      }

      // filtros: só campos de texto ou categoria; vários valores separados por vírgula
      raiz.append(h('h4', 'vo-tit', 'Filtros'));
      v.filtros.forEach((fi, i) => {
        const lin = h('div', 'vo-linha');
        const campoSel = sel(textuais.map(n => [n.chave, nomeCampo(n)]), fi.campo, k => mudar(x => { x.filtros[i].campo = k; }), 'vo-fcampo' + i, 'Campo do filtro ' + (i + 1));
        const txt = h('input'); txt.type = 'text'; txt.value = fi.valores.join(', '); txt.placeholder = 'valores, separados por vírgula'; txt.dataset.foco = 'vo-fval' + i; txt.ariaLabel = 'Valores do filtro ' + (i + 1);
        txt.onchange = () => mudar(x => { x.filtros[i].valores = txt.value.split(',').map(t => t.trim()).filter(Boolean); });
        const rm = h('button', 'mini vo-x', '✕'); rm.type = 'button'; rm.title = rm.ariaLabel = 'Remover o filtro ' + (i + 1); rm.onclick = () => mudar(x => { x.filtros.splice(i, 1); });
        lin.append(campoSel, txt, rm); raiz.append(lin);
      });
      if (!textuais.length) raiz.append(h('p', 'pn-dica', 'Esta fonte não tem campos de texto ou categoria para filtrar.'));
      else if (v.filtros.length < 8) {
        const mais = h('button', 'mini', '+ Filtro'); mais.type = 'button'; mais.onclick = () => mudar(x => { x.filtros.push({ campo: textuais[0].chave, valores: [] }); });
        raiz.append(mais);
      }

      Visoes.problemas(v, f).forEach(t => raiz.append(h('p', 'pn-erro', 'Atenção: ' + t)));
      if (foco) { const n = [...raiz.querySelectorAll('[data-foco]')].find(x => x.dataset.foco === foco); if (n && !n.disabled) n.focus({ preventScroll: true }); }
    }
    desenhar();
    return raiz;
  }

  const campo = o => ({ tipo: 'custom', montar: () => seletor(o) });
  return { seletor, campo };
})();