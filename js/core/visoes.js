/* Visões: regras na tela (sem fórmulas) que transformam os registros de uma FONTE (Fontes) em linhas prontas para um gráfico.
   Aqui só existe a conta, no navegador, na hora: nada é lido nem gravado na planilha, e não depende de nenhum outro arquivo.

   Uma visão é um objeto simples (guardado dentro do gráfico, no Armazém):
     { campoData: 'data' | '' ('' = o campo de papel "data" ou o 1º do tipo data),
       agrupar: 'dia' | 'semana' | 'mes' | 'trimestre' | 'ano' | 'categoria' | 'total',   // total = um número só (o Resumo usa)
       campoCategoria: '' (igual: papel "categoria" ou o 1º do tipo categoria),
       separar: false          // true = uma série por categoria (para colorir com as cores das categorias)
       calculos: [ { campo: 'liquido', como: 'somar' | 'contar' | 'media' | 'minimo' | 'maximo', nome?: 'Tempo líquido' } ],   // até 6, podem ser vários ao mesmo tempo
       filtros: [ { campo: 'tipo', valores: ['Estudo'] } ],          // campos de texto ou categoria; sem diferença de maiúscula e acento; sem valores = não filtra
       periodo: 'tudo' | 'atual:dia|semana|mes|trimestre|ano' | 'anterior:dia|semana|mes|trimestre|ano',   // por CALENDÁRIO, não "últimos 7 dias"
       anterior: false,        // true (com período "atual:…") devolve também o período anterior, alinhado posição a posição
       primeiroDia: null,      // 0 = domingo … 6 = sábado; null = o do idioma do navegador
       preencher: true }       // um ponto por dia/semana/mês…, mesmo sem registro (zero)

   Como usar:
     const v = Visoes.limpar(visaoGuardada);                              // valida (veio do navegador ou do Sheets); nunca lança erro
     const p = Visoes.problemas(v, fonte);                                // textos do que falta/está errado (campo que não existe...); [] = ok
     const r = Visoes.calcular(registros, v, fonte, { hoje, idioma });    // registros = Fontes.ler(id).registros; hoje e idioma são opcionais
     r.rotulos[i]   texto do eixo (dia: dd/mm; semana: dd/mm do 1º dia; mês: mês abreviado; trimestre: jan–mar; ano; categoria: o nome)
     r.diasSemana[i] dia da semana abreviado (só quando agrupar = dia)      r.dicas[i] texto longo para a dica      r.chaves[i] dia inicial (nº) do grupo
     r.series[k]    { chave, nome, campo, como, unidade: 'duracao' (minutos) | 'numero' | 'n' (contagem), categoria?, valores: [número | null] }
     r.anterior     null ou lista de { chave, valores } com a MESMA chave da série atual (período anterior, apagado ao fundo)
     r.periodo      null ou { de: [a,m,d], ate: [a,m,d] }      r.avisos  lista de textos      r.semData  registros sem data ignorados
     Visoes.primeiroDiaPadrao(idioma)                                       0-6 do idioma (Intl.Locale); sem suporte no navegador = 1 (segunda, padrão ISO)
     Visoes.padrao(fonte)                                                   uma visão inicial sensata para a fonte (ou null se ela não tem campo de data)
     Visoes.COMO / AGRUPAR / PERIODOS                                       listas [valor, rótulo] para montar a tela
   Datas dos registros são { t: [ano, mês 0-11, dia] } (ver Fontes). A conta usa "números de dia" em UTC (sem fuso nem horário de verão).
   Nomes de dias e meses vêm do Intl (idioma do navegador), sem listas fixas. Carregue depois de fontes.js. */
const Visoes = (() => {
  const UNIDADES = ['dia', 'semana', 'mes', 'trimestre', 'ano'];
  const COMO_LISTA = ['somar', 'contar', 'media', 'minimo', 'maximo'];
  const MAX_CALCULOS = 6, MAX_CATEGORIAS = 12, MAX_GRUPOS = 1000;
  const COMO = [['somar', 'Somar'], ['contar', 'Contar'], ['media', 'Média'], ['minimo', 'Mínimo'], ['maximo', 'Máximo']];
  const AGRUPAR = [['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês'], ['trimestre', 'Trimestre'], ['ano', 'Ano'], ['categoria', 'Categoria']];
  const PERIODOS = [['tudo', 'Tudo'], ['atual:dia', 'Hoje'], ['atual:semana', 'Semana atual'], ['anterior:semana', 'Semana anterior'], ['atual:mes', 'Mês atual'], ['anterior:mes', 'Mês anterior'],
    ['atual:trimestre', 'Trimestre atual'], ['anterior:trimestre', 'Trimestre anterior'], ['atual:ano', 'Ano atual'], ['anterior:ano', 'Ano anterior']];
  const NUMERICOS = ['numero', 'duracao', 'hora', 'simnao'];                  // tipos de campo que dá para somar, tirar média, mínimo e máximo
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

  /* ---------- dias como números (UTC): sem fuso, sem horário de verão ---------- */
  const numDia = (a, m, d) => Math.round(Date.UTC(a, m, d) / 864e5);
  const dataDe = n => { const x = new Date(n * 864e5); return [x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()]; };
  const diaDaSemana = n => new Date(n * 864e5).getUTCDay();                    // 0 = domingo
  const inicioSemana = (n, primeiro) => n - ((diaDaSemana(n) - primeiro + 7) % 7);
  const hojeNum = hoje => {
    if (hoje && Array.isArray(hoje.t)) return numDia(...hoje.t);
    if (Array.isArray(hoje) && hoje.length === 3) return numDia(...hoje);
    const d = hoje instanceof Date ? hoje : new Date(); return numDia(d.getFullYear(), d.getMonth(), d.getDate());   // data local de hoje
  };
  function inicioGrupo(unid, n, primeiro) {
    if (unid === 'dia') return n;
    if (unid === 'semana') return inicioSemana(n, primeiro);
    const [a, m] = dataDe(n);
    return unid === 'mes' ? numDia(a, m, 1) : unid === 'trimestre' ? numDia(a, Math.floor(m / 3) * 3, 1) : numDia(a, 0, 1);
  }
  function proximoGrupo(unid, ini) {
    if (unid === 'dia') return ini + 1;
    if (unid === 'semana') return ini + 7;
    const [a, m] = dataDe(ini);
    return unid === 'mes' ? numDia(a, m + 1, 1) : unid === 'trimestre' ? numDia(a, m + 3, 1) : numDia(a + 1, 0, 1);
  }
  // [primeiro dia, último dia] (números de dia) do período do calendário; null se for "tudo"
  function limitesPeriodo(periodo, h, primeiro) {
    const r = /^(atual|anterior):(dia|semana|mes|trimestre|ano)$/.exec(periodo); if (!r) return null;
    const unid = r[2], desloca = r[1] === 'anterior' ? -1 : 0;
    let ini = inicioGrupo(unid, h, primeiro);
    for (let k = 0; k < -desloca; k++) ini = unid === 'dia' ? ini - 1 : unid === 'semana' ? ini - 7 : inicioGrupo(unid, ini - 1, primeiro);   // anterior: o grupo que termina na véspera
    return [ini, proximoGrupo(unid, ini) - 1];
  }

  /* ---------- idioma: primeiro dia da semana e nomes de dias e meses (Intl, nada fixo) ---------- */
  function primeiroDiaPadrao(idioma) {
    try {
      const l = new Intl.Locale(idioma || navigator.language || 'en');
      const w = typeof l.getWeekInfo === 'function' ? l.getWeekInfo() : l.weekInfo;       // método novo; Chrome antigo tinha a propriedade
      if (w && Number.isInteger(w.firstDay)) return w.firstDay % 7;                       // Intl: 1 = segunda … 7 = domingo; aqui 0 = domingo
    } catch { }
    return 1;                                                                              // navegador sem suporte: segunda (padrão ISO)
  }
  function formatadores(idioma) {
    const mk = op => { try { return new Intl.DateTimeFormat(idioma, Object.assign({ timeZone: 'UTC' }, op)); } catch { return new Intl.DateTimeFormat(undefined, Object.assign({ timeZone: 'UTC' }, op)); } };
    return { diaMes: mk({ day: '2-digit', month: '2-digit' }), mes: mk({ month: 'short' }), mesLongo: mk({ month: 'long', year: 'numeric' }), semana: mk({ weekday: 'short' }), completa: mk({ dateStyle: 'medium' }), ano: mk({ year: 'numeric' }), anoCurto: mk({ year: '2-digit' }) };
  }
  const limpaNome = (t, idioma) => { const s = String(t).replace(/\./g, '').trim(); return s.charAt(0).toLocaleUpperCase(idioma) + s.slice(1); };

  /* ---------- validar (vem do navegador, do Sheets ou da tela: nada fora do formato entra) ---------- */
  const chaveOk = c => /^[a-z][a-z0-9_]{0,29}$/i.test(String(c || ''));
  function limpar(v) {
    v = v && typeof v === 'object' ? v : {};
    const o = {
      campoData: chaveOk(v.campoData) ? String(v.campoData) : '',
      agrupar: UNIDADES.concat('categoria', 'total').includes(v.agrupar) ? v.agrupar : 'dia',
      campoCategoria: chaveOk(v.campoCategoria) ? String(v.campoCategoria) : '',
      separar: !!v.separar && v.agrupar !== 'total',
      calculos: [], filtros: [],
      periodo: v.periodo === 'tudo' || /^(atual|anterior):(dia|semana|mes|trimestre|ano)$/.test(v.periodo || '') ? v.periodo : 'tudo',
      anterior: !!v.anterior,
      primeiroDia: Number.isInteger(v.primeiroDia) && v.primeiroDia >= 0 && v.primeiroDia <= 6 ? v.primeiroDia : null,
      preencher: v.preencher !== false
    };
    (Array.isArray(v.calculos) ? v.calculos : []).slice(0, MAX_CALCULOS).forEach(c => {
      const como = COMO_LISTA.includes(c && c.como) ? c.como : null; if (!como) return;
      const campo = chaveOk(c.campo) ? String(c.campo) : '';
      if (!campo && como !== 'contar') return;                                           // só "contar" dispensa o campo
      const k = { campo, como }; if (typeof c.nome === 'string' && c.nome.trim()) k.nome = c.nome.trim().slice(0, 60);
      o.calculos.push(k);
    });
    (Array.isArray(v.filtros) ? v.filtros : []).slice(0, 8).forEach(f => {
      if (!f || !chaveOk(f.campo)) return;
      const valores = (Array.isArray(f.valores) ? f.valores : []).map(x => String(x).trim().slice(0, 80)).filter(Boolean).slice(0, 50);
      o.filtros.push({ campo: String(f.campo), valores });                           // filtro ainda sem valores fica na lista (a tela o mostra) mas não filtra nada
    });
    return o;
  }

  /* ---------- campos da fonte ---------- */
  const campoDe = (fonte, chave) => ((fonte && fonte.campos) || []).find(c => c.chave === chave) || null;
  function campoData(v, fonte) {
    const cs = (fonte && fonte.campos) || [];
    return v.campoData ? campoDe(fonte, v.campoData) : cs.find(c => c.chave === 'data' && c.tipo === 'data') || cs.find(c => c.tipo === 'data') || null;
  }
  function campoCategoria(v, fonte) {
    const cs = (fonte && fonte.campos) || [];
    return v.campoCategoria ? campoDe(fonte, v.campoCategoria) : cs.find(c => c.chave === 'categoria') || cs.find(c => c.tipo === 'categoria') || null;
  }
  const unidadeDe = (c, campo) => c.como === 'contar' ? 'n' : campo && (campo.tipo === 'duracao' || campo.tipo === 'hora') ? 'duracao' : 'numero';

  // textos do que está errado ou falta (a tela mostra); [] = a visão pode ser calculada
  function problemas(visao, fonte) {
    const v = limpar(visao), out = [];
    if (!fonte) return ['escolha uma fonte de dados'];
    if (!v.calculos.length) out.push('adicione pelo menos um cálculo');
    v.calculos.forEach(c => {
      const campo = c.campo ? campoDe(fonte, c.campo) : null;
      if (c.campo && !campo) out.push('o campo “' + c.campo + '” não existe na fonte');
      else if (c.como === 'somar' && campo && campo.tipo === 'hora') out.push('somar horas do dia (“' + (campo.cabecalho || campo.chave) + '”) não faz sentido: use média, mínimo ou máximo');
      else if (c.como !== 'contar' && campo && !NUMERICOS.includes(campo.tipo)) out.push('“' + (campo.cabecalho || campo.chave) + '” não é número, tempo nem sim/não: não dá para ' + c.como);
    });
    const temTempo = (v.agrupar !== 'categoria' && v.agrupar !== 'total') || v.periodo !== 'tudo';
    if (temTempo && !campoData(v, fonte)) out.push('a fonte precisa de um campo do tipo data');
    if ((v.agrupar === 'categoria' || v.separar) && !campoCategoria(v, fonte)) out.push('a fonte precisa de um campo de categoria');
    v.filtros.forEach(f => { if (!campoDe(fonte, f.campo)) out.push('o campo do filtro “' + f.campo + '” não existe na fonte'); });
    if (v.anterior && !/^atual:/.test(v.periodo)) out.push('“período anterior” só vale com um período “atual”');
    return out;
  }
  // visão inicial: um cálculo (somar o 1º campo de duração ou número), por dia, na semana atual; null se a fonte não tem campo de data
  function padrao(fonte) {
    if (!fonte || !(fonte.campos || []).some(c => c.tipo === 'data')) return null;
    const alvo = fonte.campos.find(c => c.tipo === 'duracao') || fonte.campos.find(c => c.tipo === 'numero');
    return limpar({ agrupar: 'dia', periodo: 'atual:semana', calculos: alvo ? [{ campo: alvo.chave, como: 'somar' }] : [{ campo: '', como: 'contar' }] });
  }

  /* ---------- a conta ---------- */
  function agregar(como, regs, campo) {
    if (como === 'contar') return campo ? regs.filter(r => r[campo.chave] != null && r[campo.chave] !== '' && r[campo.chave] !== false).length : regs.length;
    const nums = regs.map(r => { const x = r[campo.chave]; return typeof x === 'number' ? x : x === true ? 1 : x === false ? 0 : null; }).filter(x => x != null && Number.isFinite(x));
    if (como === 'somar') return nums.reduce((s, x) => s + x, 0);
    if (!nums.length) return null;                                                       // média, mínimo e máximo sem dado = vazio (não é zero)
    return como === 'media' ? nums.reduce((s, x) => s + x, 0) / nums.length : como === 'minimo' ? Math.min(...nums) : Math.max(...nums);
  }
  const nomeCalculo = (c, campo) => c.nome || (campo ? (COMO.find(x => x[0] === c.como) || [])[1] + ' de ' + (campo.cabecalho || campo.chave) : 'Registros');

  // um período só (o "anterior" chama de novo com outro período): { grupos: [{ chave, regs }], categorias, semData }
  function agrupar(registros, v, fonte, periodo, h, primeiro, categoriasFixas) {
    const cd = campoData(v, fonte), cc = campoCategoria(v, fonte), lim = limitesPeriodo(periodo, h, primeiro);
    const filtros = v.filtros.filter(f => f.valores.length).map(f => ({ campo: f.campo, set: new Set(f.valores.map(norm)) }));
    let semData = 0;
    const nd = new Map();                                                                  // registro -> número do dia (não mexe nos registros da fonte)
    let regs = registros.filter(r => filtros.every(f => f.set.has(norm(r[f.campo]))));
    if (cd) {
      regs = regs.filter(r => { const d = r[cd.chave]; if (!d || !Array.isArray(d.t)) { semData++; return false; } nd.set(r, numDia(...d.t)); return true; });
      if (lim) regs = regs.filter(r => nd.get(r) >= lim[0] && nd.get(r) <= lim[1]);
    }
    // categorias que aparecem (para "separar" e para agrupar por categoria): nome canônico = a 1ª grafia vista
    const nomeCat = r => { const x = cc ? String(r[cc.chave] == null ? '' : r[cc.chave]).trim() : ''; return x; };
    let categorias = categoriasFixas;
    if (!categorias && cc && (v.separar || v.agrupar === 'categoria')) {
      const vistos = new Map(); regs.forEach(r => { const n = nomeCat(r), k = norm(n); if (!vistos.has(k)) vistos.set(k, n); });
      categorias = [...vistos.values()];
    }
    const ehTempo = v.agrupar !== 'categoria' && v.agrupar !== 'total';
    let grupos = [];
    if (ehTempo) {
      let d0, d1;
      if (lim) { d0 = lim[0]; d1 = lim[1]; }
      else if (regs.length) { const ns = regs.map(r => nd.get(r)); d0 = Math.min(...ns); d1 = Math.max(...ns); }
      if (d0 != null) {
        const por = new Map(); regs.forEach(r => { const k = inicioGrupo(v.agrupar, nd.get(r), primeiro); if (!por.has(k)) por.set(k, []); por.get(k).push(r); });
        if (v.preencher) for (let k = inicioGrupo(v.agrupar, d0, primeiro); k <= d1 && grupos.length < MAX_GRUPOS; k = proximoGrupo(v.agrupar, k)) grupos.push({ chave: k, regs: por.get(k) || [] });
        else grupos = [...por.keys()].sort((x, y) => x - y).slice(0, MAX_GRUPOS).map(k => ({ chave: k, regs: por.get(k) }));
      }
    } else if (v.agrupar === 'total') {
      grupos = [{ chave: 0, regs }];                                                      // tudo junto: um grupo só
    } else {
      grupos = (categorias || []).map((n, i) => ({ chave: i, nome: n, regs: regs.filter(r => norm(nomeCat(r)) === norm(n)) }));
    }
    return { grupos, categorias: categorias || [], semData, lim };
  }

  function montarSeries(grupos, v, fonte, categorias) {
    const series = [];
    v.calculos.forEach((c, i) => {
      const campo = c.campo ? campoDe(fonte, c.campo) : null, base = { campo: c.campo, como: c.como, unidade: unidadeDe(c, campo) }, nome = nomeCalculo(c, campo);
      const cc = campoCategoria(v, fonte);
      if (v.separar && v.agrupar !== 'categoria' && v.agrupar !== 'total' && cc) {
        categorias.slice(0, MAX_CATEGORIAS).forEach((cat, k) => series.push(Object.assign({ chave: 'c' + i + ':' + k, nome: v.calculos.length > 1 ? nome + ' · ' + cat : cat, categoria: cat }, base, {
          valores: grupos.map(g => agregar(c.como, g.regs.filter(r => norm(r[cc.chave]) === norm(cat)), campo)) })));
      } else {
        series.push(Object.assign({ chave: 'c' + i, nome }, base, { valores: grupos.map(g => agregar(c.como, g.regs, campo)) }));
      }
    });
    return series;
  }

  function calcular(registros, visao, fonte, opcoes = {}) {
    const v = limpar(visao), avisos = [], erros = problemas(v, fonte);
    const vazio = { ok: false, rotulos: [], diasSemana: [], dicas: [], chaves: [], series: [], anterior: null, periodo: null, avisos: erros, semData: 0 };
    if (erros.length) return vazio;
    const idioma = opcoes.idioma || (typeof navigator !== 'undefined' ? navigator.language : undefined) || 'en', fm = formatadores(idioma);
    const h = hojeNum(opcoes.hoje), primeiro = v.primeiroDia != null ? v.primeiroDia : primeiroDiaPadrao(idioma);
    const lista = Array.isArray(registros) ? registros : [];
    const a = agrupar(lista, v, fonte, v.periodo, h, primeiro, null);
    let grupos = a.grupos, categorias = a.categorias;
    if (v.agrupar === 'categoria') {                                                      // barras por categoria: as maiores primeiro
      const c0 = v.calculos[0], campo0 = c0.campo ? campoDe(fonte, c0.campo) : null;
      grupos = grupos.map(g => Object.assign(g, { valor: agregar(c0.como, g.regs, campo0) })).sort((x, y) => (y.valor == null ? -Infinity : y.valor) - (x.valor == null ? -Infinity : x.valor));
      if (grupos.length > MAX_CATEGORIAS) { avisos.push('mostrando as ' + MAX_CATEGORIAS + ' maiores categorias de ' + grupos.length); grupos = grupos.slice(0, MAX_CATEGORIAS); }
      categorias = grupos.map(g => g.nome);
    } else if (v.separar && categorias.length > MAX_CATEGORIAS) avisos.push('mostrando as ' + MAX_CATEGORIAS + ' primeiras categorias de ' + categorias.length);
    if (grupos.length >= MAX_GRUPOS) avisos.push('muitos pontos: mostrando os primeiros ' + MAX_GRUPOS);
    const series = montarSeries(grupos, v, fonte, categorias);
    if (a.semData) avisos.push(a.semData + ' registro(s) sem data foram ignorados');

    // rótulos: tudo pelo Intl (idioma do navegador)
    const semTempo = v.agrupar === 'categoria' || v.agrupar === 'total';
    const varios = new Set(grupos.map(g => semTempo ? 0 : dataDe(g.chave)[0])).size > 1;
    const yy = n => '/' + fm.anoCurto.format(new Date(n * 864e5));
    const rotulos = [], dicas = [], diasSemana = [];
    grupos.forEach(g => {
      if (v.agrupar === 'categoria') { rotulos.push(g.nome); dicas.push(g.nome); diasSemana.push(''); return; }
      if (v.agrupar === 'total') { rotulos.push(''); dicas.push(''); diasSemana.push(''); return; }
      const d = new Date(g.chave * 864e5), fim = new Date((proximoGrupo(v.agrupar, g.chave) - 1) * 864e5);
      if (v.agrupar === 'dia') { rotulos.push(fm.diaMes.format(d)); dicas.push(fm.completa.format(d)); diasSemana.push(limpaNome(fm.semana.format(d), idioma)); return; }
      diasSemana.push('');
      if (v.agrupar === 'semana') { rotulos.push(fm.diaMes.format(d)); dicas.push(fm.completa.format(d) + ' – ' + fm.completa.format(fim)); }
      else if (v.agrupar === 'mes') { rotulos.push(limpaNome(fm.mes.format(d), idioma) + (varios ? yy(g.chave) : '')); dicas.push(limpaNome(fm.mesLongo.format(d), idioma)); }
      else if (v.agrupar === 'trimestre') { rotulos.push(limpaNome(fm.mes.format(d), idioma) + '–' + limpaNome(fm.mes.format(fim), idioma) + (varios ? yy(g.chave) : '')); dicas.push(limpaNome(fm.mesLongo.format(d), idioma) + ' – ' + limpaNome(fm.mesLongo.format(fim), idioma)); }
      else { rotulos.push(fm.ano.format(d)); dicas.push(fm.ano.format(d)); }
    });

    // período anterior: o mesmo cálculo no período de antes, posição a posição (dia 1 com dia 1…); sobra ou falta vira vazio
    let anterior = null;
    if (v.anterior && /^atual:/.test(v.periodo) && v.agrupar !== 'categoria') {   // (vale também para 'total': um valor só, comparado com o do período anterior)
      const b = agrupar(lista, v, fonte, v.periodo.replace('atual:', 'anterior:'), h, primeiro, a.categorias);
      anterior = montarSeries(b.grupos, v, fonte, a.categorias).map(s => ({ chave: s.chave, valores: grupos.map((_, i) => (i < s.valores.length ? s.valores[i] : null)) }));
    }
    return { ok: true, rotulos, diasSemana, dicas, chaves: grupos.map(g => g.chave), series, anterior, periodo: a.lim ? { de: dataDe(a.lim[0]), ate: dataDe(a.lim[1]) } : null, avisos, semData: a.semData };
  }

  return { limpar, problemas, padrao, calcular, primeiroDiaPadrao, COMO, AGRUPAR, PERIODOS };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Visoes;   // só para os testes em Node; no navegador "module" não existe