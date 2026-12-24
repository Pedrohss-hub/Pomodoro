/* Fontes de dados: UMA descrição reutilizável de "de onde vêm os registros" (aba, intervalo e colunas), com leitura única e cache.
   Agenda, Calendário, Gráficos e contêineres novos poderão escolher uma fonte em vez de repetir aba e células.
   Aqui só existe o modelo e a leitura (a tela para editar fontes vem depois). Nada é gravado na planilha por este arquivo.

   Uma fonte (guardada no Armazém, chave "fontes": navegador + Sheets):
     { id, nome, modo: 'minha' | 'auto', aba, intervalo ('' = aba inteira, até a coluna Z), linhaCabecalho: 'auto' | 0 | 1, 2…,
       campos: [ { chave, cabecalho, tipo, obrigatorio? } ], limite?, ttlMin?, origem?, editada? }
     modo 'minha' = a aba é sua (fórmulas suas); 'auto' = o site cria e organiza a aba (a criação vem depois, por botão).
     campo.chave      o PAPEL que os contêineres pedem (ex.: 'data', 'valor', 'categoria', 'texto'); sem espaços; 'linha' é reservado
     campo.cabecalho  o nome da coluna na primeira linha da tabela (sem diferença de maiúscula e acento) OU uma letra (C)
     campo.tipo       'texto' | 'categoria' | 'numero' | 'data' | 'hora' | 'duracao' | 'simnao'
     linhaCabecalho   'auto' = procura nas 8 primeiras linhas a que tem os nomes dos campos; 0 = sem cabeçalho (só letras);
                      1, 2… = a linha do cabeçalho dentro do intervalo lido

   Como usar:
     const r = await Fontes.ler('agenda');                 // { ok, registros, meta, em, doCache } (cache de 10 min; Fontes.ler(id, { forcar: true }) ignora o cache)
     r.registros[0]                                         // { linha, data: { t: [ano, mês 0-11, dia], iso: 'aaaa-mm-dd' }, texto: '…', valor: 12.5, … }
     Fontes.paraData(registro.data)                         // Date local (meio-dia) ou null
     r.meta                                                 // { aba, intervalo, primeiraLinha, colunas: { chave: 'C' }, cabecalho, faltando: [chaves], avisos: [], truncado }
     Fontes.comoAgenda(res)                                  // registros -> itens { desc, cat, t, hora, feita } da Agenda/Calendário (papéis: texto, data, status, hora, categoria); null se faltar texto/data
     Fontes.invalidar(id)                                    // descarta o cache (use depois de gravar na aba da fonte por fora de Fontes.gravar)
     Fontes.registrosEmCache(id)                            // o que já está guardado (para desenhar na hora), ou null
     Fontes.estado(id)                                      // { carregando, em, erro }  (use com Util.textoAtualizado)
     Fontes.lista() / obter(id) / criar({...}) / ajustar(id, {campo: valor}) / duplicar(id) / apagar(id)   (apagar NUNCA mexe na planilha)
     Fontes.lerDefinicao(definicao, { limite })             // lê uma definição ainda não salva, sem cache (para a pré-visualização)
     Fontes.sugerir(cabecalho, campos)                      // { chave: 'nome achado' } para preencher a tela de campos
     Fontes.descobrir(definicao)                            // lê as primeiras linhas e sugere { cabecalho, campos: [{ chave, cabecalho, tipo }] } (não salva nada)
     Fontes.usos(id)                                        // nomes dos contêineres que escolheram a fonte (campo "fonte" na configuração deles)
     Fontes.chaveDe('Nome da coluna', [chaves já usadas])   // chave válida e única
     Fontes.planoDeAba(fonte)                               // o que SERIA criado: { aba, cabecalho, formatos, problemas } (não faz nada)
     Fontes.abasExistentes() / Fontes.temAba(lista, nome)    // nomes das abas que já existem na planilha
     await Fontes.criarAba(id)                              // modo Automática: cria a aba no Google Sheets SÓ se não existir (nunca altera uma que existe); { aba, criada, colunas }. Script v-generico-3 ou mais novo
     await Fontes.gravar(id, { data: new Date(), valor: 12.5, … })   // modo Automática: grava um registro novo na 1ª linha livre; achar as colunas pelo cabeçalho; { linha }
     await Fontes.atualizar(id, linha, { valor: 20 })        // modo Automática: muda campos de um registro que já existe (a linha vem de registro.linha); só toca nas colunas pedidas
     await Fontes.excluirRegistro(id, linha, { texto: 'como aparece' })   // modo Automática: apaga a linha SÓ se o campo mostrar esse texto (confere antes; script v-generico-2 ou mais novo)
     Fontes.adotarExistentes()                              // cria fontes "Minha aba" a partir do que já está configurado (Agenda e Sessões); já é chamado por lista()/obter()
   Avisos (eventos): 'fonte-atualizada' (detail.id: uma leitura terminou) e 'fontes-mudou' (a lista mudou aqui ou veio de outro aparelho).
   Datas: igual à Agenda (data ISO do script em horário local; senão dd/mm/aaaa). Mês/dia invertido (mm/dd) não é entendido.
   Limite: a leitura traz até 5000 linhas (as últimas); com corte, os números de linha ficam null.
   Carregue depois de armazem.js, util.js e sheets.js, e antes de containers.js. */
const Fontes = (() => {
  const CHAVE = 'fontes', PREFIXO_CACHE = 'ct-cache-fonte-', TTL_PADRAO = 10, LIMITE_PADRAO = 5000, COLUNA_FINAL = 'Z', VER_CAB = 8;
  const TIPOS = ['texto', 'categoria', 'numero', 'data', 'hora', 'duracao', 'simnao'];
  const MODOS = ['minha', 'auto'];
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const ehLetra = s => /^[A-Za-z]{1,3}$/.test(String(s).trim());
  const INTERVALO_OK = /^[A-Za-z]{1,3}\d+:[A-Za-z]{1,3}\d*$/;

  /* ---------- validação: nada fora do formato entra (vem do navegador, do Sheets ou da tela) ---------- */
  function limparCampo(c) {
    const chave = String(c && c.chave != null ? c.chave : '').trim();
    if (!/^[a-z][a-z0-9_]{0,29}$/i.test(chave) || chave === 'linha') return null;
    const o = { chave, cabecalho: String((c && c.cabecalho) || '').trim().slice(0, 60), tipo: TIPOS.includes(c && c.tipo) ? c.tipo : 'texto' };
    if (c && c.obrigatorio) o.obrigatorio = true;
    if (c && c.opcional) o.opcional = true;                       // a coluna pode não existir na aba
    return o;
  }
  function limparFonte(f) {
    const id = String(f && f.id != null ? f.id : '').trim();
    if (!/^[a-z0-9_-]{1,40}$/i.test(id)) return null;
    const intervalo = String((f && f.intervalo) || '').trim().toUpperCase();
    const lc = f && f.linhaCabecalho, vistos = new Set();
    const o = {
      id, nome: String((f && f.nome) || id).trim().slice(0, 60) || id,
      modo: MODOS.includes(f && f.modo) ? f.modo : 'minha',
      aba: String((f && f.aba) || '').trim().slice(0, 100),
      intervalo: INTERVALO_OK.test(intervalo) ? intervalo : '',
      linhaCabecalho: Number.isInteger(lc) && lc >= 0 && lc <= 50 ? lc : 'auto',
      campos: ((f && Array.isArray(f.campos)) ? f.campos : []).map(limparCampo).filter(c => c && !vistos.has(c.chave.toLowerCase()) && vistos.add(c.chave.toLowerCase())).slice(0, 30)
    };
    const lim = Number(f && f.limite), ttl = Number(f && f.ttlMin);
    if (Number.isFinite(lim) && lim >= 1) o.limite = Math.min(20000, Math.floor(lim));
    if (Number.isFinite(ttl) && ttl >= 0) o.ttlMin = Math.min(1440, ttl);
    if (f && typeof f.origem === 'string' && f.origem) { o.origem = f.origem.slice(0, 60); o.editada = !!f.editada; }
    return o;
  }
  function limparTudo(v) {
    const itens = [], vistos = new Set();
    ((v && Array.isArray(v.itens)) ? v.itens : []).forEach(i => { const f = limparFonte(i); if (f && !vistos.has(f.id)) { vistos.add(f.id); itens.push(f); } });
    return { itens, descartadas: ((v && Array.isArray(v.descartadas)) ? v.descartadas : []).map(x => String(x).slice(0, 60)).filter(Boolean).slice(0, 50) };
  }

  /* ---------- guardar (Armazém) ---------- */
  let dados = limparTudo(Armazem.obter(CHAVE, null));
  const salvar = () => Armazem.guardar(CHAVE, dados);
  const emitir = (nome, detail) => document.dispatchEvent(new CustomEvent(nome, { detail: detail || {} }));
  Armazem.usar(CHAVE, () => {                                         // chegou uma versão mais nova de outro aparelho
    dados = limparTudo(Armazem.obter(CHAVE, null));
    emitir('fontes-mudou'); Util.avisar('configuracao-recebida');
  });
  const copia = f => JSON.parse(JSON.stringify(f));
  const idLivre = base => {
    const b = (norm(base).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'fonte').slice(0, 30);
    let id = b, n = 2; while (dados.itens.some(f => f.id === id)) id = b + '-' + n++;
    return id;
  };

  /* ---------- fontes que já existem na configuração (Agenda e Sessões): viram "Minha aba", sem mexer nos contêineres ---------- */
  const SESSOES = [['data', 'data'], ['inicio', 'hora'], ['fim', 'hora'], ['perdido', 'duracao'], ['categoria', 'categoria'], ['tipo', 'texto'], ['liquido', 'duracao']];
  function doCronometro() {
    if (typeof cfg === 'undefined' || !cfg.planilha || !cfg.planilha.aba) return null;
    const p = cfg.planilha, campos = [], cols = [];
    SESSOES.forEach(([chave, tipo]) => {
      const l = String((p.campos || {})[chave] || '').trim().toUpperCase();
      if (/^[A-Z]{1,3}$/.test(l)) { campos.push({ chave, cabecalho: l, tipo }); cols.push(Util.colunaNumero(l)); }
    });
    if (!campos.length) return null;
    const ini = Math.max(1, Math.floor(Number(p.linhaInicial)) || 2), cab = ini > 1;
    return { id: 'sessoes', nome: 'Sessões do cronômetro', modo: 'minha', aba: p.aba, linhaCabecalho: cab ? 1 : 0, origem: 'sessoes',
      intervalo: Util.colunaLetra(Math.min(...cols)) + (cab ? ini - 1 : 1) + ':' + Util.colunaLetra(Math.max(...cols)), campos };
  }
  function daAgenda(d) {
    return { id: d.id === 'agenda' ? 'agenda' : 'agenda-' + d.id, nome: d.titulo || 'Agenda', modo: 'minha', aba: d.aba || '', intervalo: d.intervalo || '', linhaCabecalho: 'auto', origem: 'agenda:' + d.id,
      campos: [{ chave: 'status', cabecalho: 'Status', tipo: 'simnao' }, { chave: 'texto', cabecalho: 'Descrição', tipo: 'texto', obrigatorio: true },
        { chave: 'hora', cabecalho: 'Horas', tipo: 'hora' }, { chave: 'categoria', cabecalho: 'Categoria', tipo: 'categoria' }, { chave: 'data', cabecalho: 'Data', tipo: 'data' }] };
  }
  function adotarExistentes() {
    const candidatas = [];
    try { Containers.todas().filter(d => d.tipo === 'agenda' && d.ligado !== false && d.aba).forEach(d => candidatas.push(daAgenda(d))); } catch { }
    try { const s = doCronometro(); if (s) candidatas.push(s); } catch { }
    let mudou = false;
    candidatas.forEach(c => {
      const nova = limparFonte(c); if (!nova) return;
      if (dados.descartadas.includes(nova.origem)) return;                       // você apagou: não volta sozinha
      const atual = dados.itens.find(f => f.origem === nova.origem);
      if (!atual) { nova.id = idLivre(nova.id); nova.editada = false; dados.itens.push(nova); mudou = true; return; }
      if (!atual.editada && JSON.stringify([atual.aba, atual.intervalo, atual.linhaCabecalho, atual.campos]) !== JSON.stringify([nova.aba, nova.intervalo, nova.linhaCabecalho, nova.campos])) {
        Object.assign(atual, { aba: nova.aba, intervalo: nova.intervalo, linhaCabecalho: nova.linhaCabecalho, campos: nova.campos }); mudou = true;   // você não editou: acompanha o contêiner
      }
    });
    if (mudou) { salvar(); emitir('fontes-mudou'); }
  }

  /* ---------- criar, ajustar, duplicar, apagar (só a lista; a planilha nunca é tocada) ---------- */
  const lista = () => { adotarExistentes(); return dados.itens.map(copia); };
  const obter = id => { adotarExistentes(); const f = dados.itens.find(x => x.id === id); return f ? copia(f) : null; };
  function criar(def = {}) {
    const f = limparFonte(Object.assign({ nome: 'Nova fonte', modo: 'minha', aba: '', intervalo: '', campos: [] }, def, { id: idLivre(def.id || def.nome || 'fonte') }));
    delete f.origem; delete f.editada;
    dados.itens.push(f); salvar(); emitir('fontes-mudou'); return copia(f);
  }
  function ajustar(id, campos) {
    const i = dados.itens.findIndex(f => f.id === id); if (i < 0) return null;
    const f = limparFonte(Object.assign({}, dados.itens[i], campos, { id }));
    if (f.origem) f.editada = true;
    dados.itens[i] = f; salvar(); tirarCache(id); emitir('fontes-mudou'); return copia(f);
  }
  function duplicar(id) {
    const o = dados.itens.find(f => f.id === id); if (!o) return null;
    return criar(Object.assign(copia(o), { id: o.id + '-copia', nome: o.nome + ' (cópia)' }));
  }
  function apagar(id) {
    const f = dados.itens.find(x => x.id === id); if (!f) return false;
    dados.itens = dados.itens.filter(x => x.id !== id);
    if (f.origem && !dados.descartadas.includes(f.origem)) dados.descartadas.push(f.origem);
    salvar(); tirarCache(id); emitir('fontes-mudou'); return true;
  }

  /* ---------- converter valores de células ---------- */
  const paraData = d => (d && Array.isArray(d.t)) ? new Date(d.t[0], d.t[1], d.t[2], 12) : null;
  const mkData = (a, m, dia) => { const x = new Date(a, m, dia, 12); return x.getFullYear() === a && x.getMonth() === m && x.getDate() === dia ? { t: [a, m, dia], iso: a + '-' + String(m + 1).padStart(2, '0') + '-' + String(dia).padStart(2, '0') } : null; };
  function lerData(ex, va) {
    if (/^\d{4}-\d{2}-\d{2}T/.test(String(va))) { const d = new Date(va); if (!isNaN(d)) return mkData(d.getFullYear(), d.getMonth(), d.getDate()); }
    let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(va)) || /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ex));
    if (m) return mkData(+m[1], +m[2] - 1, +m[3]);
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?!\d)/.exec(String(ex).trim());   // ano de 4 dígitos primeiro (senão 2026 virava 20)
    return m ? mkData(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2] - 1, +m[1]) : null;
  }
  function lerNumero(ex, va) {
    if (typeof va === 'number' && Number.isFinite(va)) return va;
    let s = String(ex).replace(/[^\d,.\-]/g, ''); if (!/\d/.test(s)) return null;
    const v = s.lastIndexOf(','), p = s.lastIndexOf('.');
    s = v > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');          // o último separador é o decimal
    const n = Number(s); return Number.isFinite(n) ? n : null;
  }
  function lerHora(ex) { const m = /(\d{1,2}):(\d{2})/.exec(String(ex)); return m ? (+m[1]) * 60 + +m[2] : null; }       // minutos desde 00:00
  function lerDuracao(ex, va) {                                                         // minutos (pode ter fração: segundos)
    const m = /^\s*(\d+):(\d{2})(?::(\d{2}))?\s*$/.exec(String(ex));
    return m ? (+m[1]) * 60 + +m[2] + (m[3] ? +m[3] / 60 : 0) : lerNumero(ex, typeof va === 'number' ? undefined : va);
  }
  const lerSimNao = (ex, va) => va === true || /^(true|verdadeiro|sim|s|x|1|yes)$/i.test(String(ex).trim());
  function converter(tipo, ex, va) {
    const e = ex == null ? '' : ex;
    if (tipo === 'data') return lerData(e, va);
    if (tipo === 'numero') return lerNumero(e, va);
    if (tipo === 'hora') return lerHora(e);
    if (tipo === 'duracao') return lerDuracao(e, va);
    if (tipo === 'simnao') return lerSimNao(e, va);
    return String(e).trim();
  }
  const vazio = v => v === null || v === '' || v === undefined;

  /* ---------- achar colunas ---------- */
  function sugerir(cabecalho, campos) {
    const h = (cabecalho || []).map(norm), out = {};
    (campos || []).forEach(c => {
      const alvo = norm(c.cabecalho || c.chave); if (!alvo) return;
      let i = h.findIndex(x => x && x === alvo);
      if (i < 0) i = h.findIndex(x => x && (x.startsWith(alvo) || alvo.startsWith(x)) && Math.min(x.length, alvo.length) >= 3);
      if (i >= 0) out[c.chave] = String(cabecalho[i]).trim();
    });
    return out;
  }
  function acharCabecalho(ex, campos, fixa) {
    if (fixa === 0) return -1;
    if (Number.isInteger(fixa) && fixa >= 1) return fixa - 1 < ex.length ? fixa - 1 : -1;
    const nomes = campos.filter(c => c.cabecalho && !ehLetra(c.cabecalho)).map(c => norm(c.cabecalho));
    if (!nomes.length) return -1;
    let melhor = -1, nota = 0;
    for (let i = 0; i < Math.min(ex.length, VER_CAB); i++) {
      const linha = ex[i].map(norm), n = nomes.filter(x => linha.includes(x)).length;
      if (n > nota) { nota = n; melhor = i; }
    }
    return melhor;
  }
  function parteIntervalo(a1) {
    const m = /^([A-Z]+)(\d+)(?::([A-Z]+)(\d*))?/i.exec(String(a1 || ''));
    return m ? { c0: Util.colunaNumero(m[1]), l0: +m[2], c1: m[3] ? Util.colunaNumero(m[3]) : null, l1: m[4] ? +m[4] : null } : null;
  }

  /* ---------- ajudas para a tela: chave a partir de um nome, quem usa a fonte, e descobrir as colunas de uma aba ---------- */
  function chaveDe(texto, usadas = []) {
    let b = norm(texto).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24);
    if (!b || !/^[a-z]/.test(b)) b = 'c' + b;
    if (b === 'linha') b = 'linha_';
    const u = new Set(usadas.map(x => String(x).toLowerCase()));
    let k = b, n = 2; while (u.has(k)) k = b + '_' + n++;
    return k;
  }
  // quem escolheu esta fonte: contêineres (campo "fonte"), gráficos (campo "fonte" de cada gráfico) e as Sessões do cronômetro (cfg.planilha.fonte)
  function usos(id) {
    const nomes = [];
    try {
      Containers.todas().forEach(d => {
        if (d.fonte === id) nomes.push(d.titulo || d.id);
        if (Array.isArray(d.graficos)) d.graficos.forEach(g => { if (g && g.fonte === id) nomes.push((d.titulo || d.id) + ' › ' + (g.titulo || 'gráfico')); });   // gráficos escolhem a fonte um a um
      });
    } catch { }
    try { if (typeof cfg !== 'undefined' && cfg.planilha && cfg.planilha.fonte === id) nomes.push('Sessões do cronômetro'); } catch { }
    return nomes;
  }
  function adivinhar(ex, va) {                                                          // tipo mais provável de uma coluna, pelos valores
    const cel = ex.map((e, i) => ({ e: String(e == null ? '' : e).trim(), v: va[i] })).filter(c => c.e !== '');
    if (!cel.length) return 'texto';
    const quase = fn => cel.filter(fn).length >= Math.ceil(cel.length * 0.8);
    if (quase(c => c.v === true || c.v === false || /^(true|false|verdadeiro|falso)$/i.test(c.e))) return 'simnao';
    if (quase(c => lerData(c.e, c.v))) return 'data';
    if (quase(c => /^\d{1,2}:\d{2}(:\d{2})?$/.test(c.e) && +c.e.split(':')[0] < 24)) return 'hora';
    if (quase(c => /^\d+:\d{2}(:\d{2})?$/.test(c.e))) return 'duracao';
    if (quase(c => /\d/.test(c.e) && lerNumero(c.e, c.v) !== null)) return 'numero';
    return 'texto';
  }
  // lê as primeiras linhas e devolve { cabecalho: [nomes], campos: [{ chave, cabecalho, tipo }], aviso }: nada é salvo
  async function descobrir(def) {
    const f = limparFonte(Object.assign({ id: 'previa' }, def)); if (!f) throw new Error('fonte inválida');
    if (!f.aba) throw new Error('escolha a aba da fonte');
    Util.exigirInternet();
    const q = parteIntervalo(f.intervalo || 'A1:' + COLUNA_FINAL), ultima = q.l0 + 59;
    const a1 = Util.colunaLetra(q.c0) + q.l0 + ':' + Util.colunaLetra(q.c1 || q.c0 + 25) + (q.l1 ? Math.min(q.l1, ultima) : ultima);
    const r = await Sheets.ler(f.aba, a1, { retorno: ['exibidos', 'valores'], limite: 100 });
    if (!r.ok) throw new Error(r.erro || 'resposta inesperada');
    const ex = r.exibidos || [], va = r.valores || [], p = parteIntervalo(r.intervalo) || q;
    const sem = f.linhaCabecalho === 0;
    const ic = sem ? -1 : Number.isInteger(f.linhaCabecalho) ? f.linhaCabecalho - 1 : ex.findIndex(l => l.some(c => String(c).trim() !== ''));
    if (!sem && !ex[ic]) return { cabecalho: [], campos: [], aviso: 'não achei dados nesse intervalo' };
    const ini = ic + 1, largura = Math.max(0, ...ex.map(l => l.length)), usadas = f.campos.map(c => c.chave), campos = [], cabecalho = [];
    for (let i = 0; i < largura; i++) {
      const nome = ic >= 0 ? String(ex[ic][i] == null ? '' : ex[ic][i]).trim() : '';
      const col = ex.slice(ini).map(l => l[i]), vcol = va.slice(ini).map(l => (l || [])[i]);
      if (!nome && !col.some(c => String(c == null ? '' : c).trim() !== '')) continue;
      const rot = nome || Util.colunaLetra(p.c0 + i);
      cabecalho.push(rot);
      campos.push({ chave: chaveDe(rot, usadas.concat(campos.map(c => c.chave))), cabecalho: rot, tipo: adivinhar(col, vcol) });
    }
    return { cabecalho, campos, aviso: campos.length ? '' : 'não achei colunas com dados' };
  }

  /* ---------- modo Automática: criar a aba no Google Sheets (só por botão, nunca em silêncio) e gravar registros ---------- */
  const FORMATOS = { data: 'dd/mm/yyyy', hora: 'HH:mm', duracao: '[h]:mm:ss', texto: '@', categoria: '@' };   // formato de cada coluna na aba nova ('@' = texto puro: nada vira fórmula)
  const PERIGO = /^[=+\-@\t\r]/;                                                                          // texto que o Sheets leria como fórmula
  const mesmaAba = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();           // o Sheets não diferencia maiúscula nos nomes de aba

  // o que SERIA criado: { aba, cabecalho: [nomes], formatos, problemas: [textos] } (não faz nada na planilha)
  function planoDeAba(def) {
    const f = limparFonte(Object.assign({ id: 'plano' }, def)); if (!f) return { aba: '', cabecalho: [], formatos: [], problemas: ['fonte inválida'] };
    const problemas = [], vistos = new Set(), cabecalho = f.campos.map(c => (c.cabecalho || c.chave).trim());
    if (!f.aba) problemas.push('escolha o nome da aba');
    if (!f.campos.length) problemas.push('adicione pelo menos um campo');
    cabecalho.forEach(n => {
      if (PERIGO.test(n)) problemas.push('o nome de coluna “' + n + '” não pode começar com = + - ou @');
      if (vistos.has(norm(n))) problemas.push('nome de coluna repetido: “' + n + '”');
      vistos.add(norm(n));
    });
    return { aba: f.aba, cabecalho, formatos: f.campos.map(c => FORMATOS[c.tipo] || ''), problemas };
  }
  async function abasExistentes() {
    const d = await Sheets.abas();
    if (!d || !d.ok || !Array.isArray(d.abas)) throw new Error((d && d.erro) || 'não consegui listar as abas da planilha');
    return d.abas.map(String);
  }
  const temAba = (lista, nome) => lista.some(x => mesmaAba(x, nome));
  const erroDoScript = d => new Error(/desconhecida/i.test((d && d.erro) || '')
    ? 'o script da planilha é antigo: cole o apps-script.gs novo e publique uma nova versão da implantação'
    : ((d && d.erro) || 'resposta inesperada'));

  // cria a aba no Google Sheets (cabeçalho e formatos já prontos) SÓ se ela não existir; uma aba que já existe nunca é alterada
  async function criarAba(id) {
    const f = dados.itens.find(x => x.id === id); if (!f) throw new Error('fonte não encontrada: ' + id);
    if (f.modo !== 'auto') throw new Error('só fontes no modo Automática criam a aba');
    const plano = planoDeAba(f); if (plano.problemas.length) throw new Error(plano.problemas[0]);
    Util.exigirInternet();
    const d = await Sheets.garantirAba(plano.aba, plano.cabecalho, plano.formatos);
    if (!d || !d.ok) throw erroDoScript(d);
    tirarCache(id);
    return { aba: plano.aba, criada: !!d.criada, colunas: plano.cabecalho.length };
  }

  // acha, pelo cabeçalho da aba, a letra da coluna de cada campo (assim vale mesmo se você mudar as colunas de lugar no Sheets)
  // o mapa colunas da aba é lembrado por 5 min (uma ida à planilha a menos a cada gravação); qualquer erro de gravação esquece
  const COLUNAS_MS = 300000, colCache = {};
  async function colunasParaGravar(f) {
    const lembrado = colCache[f.id], sig = JSON.stringify([f.aba, f.intervalo, f.linhaCabecalho, f.campos]);
    if (lembrado && lembrado.sig === sig && Date.now() - lembrado.em < COLUNAS_MS) return lembrado.valor;
    const valor = await lerColunas(f); colCache[f.id] = { sig, em: Date.now(), valor }; return valor;
  }
  async function lerColunas(f) {
    const q = parteIntervalo(f.intervalo || 'A1:' + COLUNA_FINAL);
    const r = await Sheets.ler(f.aba, Util.colunaLetra(q.c0) + q.l0 + ':' + Util.colunaLetra(q.c1 || q.c0 + 25) + (q.l0 + VER_CAB - 1), { retorno: ['exibidos'], limite: 20 });
    if (!r.ok) throw new Error(r.erro || 'não consegui ler o cabeçalho da aba “' + f.aba + '”');
    const ex = r.exibidos || [], ic = acharCabecalho(ex, f.campos, f.linhaCabecalho);
    if (ic < 0 || !ex[ic]) throw new Error('não achei o cabeçalho da aba “' + f.aba + '”. Use “Criar aba no Google Sheets” ou confira os nomes dos campos.');
    const hn = ex[ic].map(norm), colunas = {}, faltando = [];
    f.campos.forEach(c => { const i = hn.findIndex(x => x && x === norm(c.cabecalho || c.chave)); if (i >= 0) colunas[c.chave] = Util.colunaLetra(q.c0 + i); else if (!c.opcional) faltando.push(c.cabecalho || c.chave); });
    if (faltando.length) throw new Error('não achei na aba as colunas: ' + faltando.join(', '));
    return { colunas, linhaCabecalho: q.l0 + ic };
  }
  // como colunasParaGravar, mas exige a coluna opcional quando há valor para ela (relê o cabeçalho antes de reclamar)
  async function colunasPara(f, celulas) {
    const falta = r => f.campos.filter(c => c.opcional && !vazio(celulas[c.chave]) && !r.colunas[c.chave]).map(c => c.cabecalho || c.chave);
    let r = await colunasParaGravar(f);
    if (falta(r).length) { delete colCache[f.id]; r = await colunasParaGravar(f); }
    if (falta(r).length) throw new Error('crie na aba “' + f.aba + '” a coluna: ' + falta(r).join(', '));
    return r;
  }
  // valor do campo -> o que vai para a célula (datas e durações no formato que a própria leitura entende)
  function paraCelula(c, v) {
    if (vazio(v)) return '';
    if (c.tipo === 'data') {
      const t = v && Array.isArray(v.t) ? v.t : v instanceof Date ? [v.getFullYear(), v.getMonth(), v.getDate()] : (lerData(v, v) || {}).t;
      if (!t) throw new Error('data inválida em “' + c.chave + '”');
      return { iso: new Date(t[0], t[1], t[2], 12).toISOString(), como: 'data' };
    }
    if (c.tipo === 'hora' || c.tipo === 'duracao') { const n = Number(v); if (!Number.isFinite(n) || n < 0) throw new Error('valor inválido em “' + c.chave + '” (minutos)'); return n / 1440; }
    if (c.tipo === 'numero') { const n = Number(v); if (!Number.isFinite(n)) throw new Error('número inválido em “' + c.chave + '”'); return n; }
    if (c.tipo === 'simnao') return !!v;
    const t = String(v); return PERIGO.test(t) ? ' ' + t : t;                       // texto que parece fórmula ganha um espaço na frente (a leitura tira)
  }
  // grava um registro novo na primeira linha livre da aba da fonte (só fontes Automáticas; "Minha aba" nunca é gravada pelo site)
  // valores: { chave: valor }  (data: Date, 'aaaa-mm-dd' ou { t: [a, m, d] }; hora e duração: minutos; número: número)
  // opcoes.manterCache: a lista já lida continua na tela (só fica velha, para reler em seguida) em vez de sumir até a releitura terminar
  function envelhecer(id, opcoes) {
    if (!(opcoes && opcoes.manterCache)) return tirarCache(id);
    const f = dados.itens.find(x => x.id === id), c = f && lerCache(f);
    if (c) LS.set(PREFIXO_CACHE + id, Object.assign({}, c, { em: 0 })); else tirarCache(id);
  }
  async function gravar(id, valores = {}, opcoes = {}) {
    const f = dados.itens.find(x => x.id === id); if (!f) throw new Error('fonte não encontrada: ' + id);
    if (f.modo !== 'auto') throw new Error('a fonte “' + f.nome + '” é “Minha aba”: o site só grava em fontes Automáticas');
    if (!f.aba || !f.campos.length) throw new Error('a fonte “' + f.nome + '” ainda não tem aba e campos');
    const chave = f.campos.find(c => c.obrigatorio) || f.campos[0];                  // a coluna que diz onde está a última linha: precisa vir preenchida
    const faltam = f.campos.filter(c => (c.obrigatorio || c === chave) && vazio(valores[c.chave])).map(c => c.cabecalho || c.chave);
    if (faltam.length) throw new Error('preencha: ' + faltam.join(', '));
    const celulas = {}; f.campos.forEach(c => { if (c.chave in valores) celulas[c.chave] = paraCelula(c, valores[c.chave]); });
    Util.exigirInternet();
    const { colunas, linhaCabecalho } = await colunasPara(f, celulas), porLetra = {};
    f.campos.forEach(c => { if (c.chave in celulas && celulas[c.chave] !== '') porLetra[colunas[c.chave]] = celulas[c.chave]; });
    const d = await Sheets.anexar(f.aba, porLetra, { linhaInicial: linhaCabecalho + 1, colunaChave: colunas[chave.chave] });
    if (!d || !d.ok) { delete colCache[id]; throw erroDoScript(d); }
    envelhecer(id, opcoes); emitir('fonte-atualizada', { id });                      // quem mostra esta fonte relê da planilha
    return { linha: d.linha };
  }

  // muda campos de um registro que já existe (só fontes Automáticas; "Minha aba" nunca é gravada pelo site). Só as colunas dos campos pedidos são tocadas.
  async function atualizar(id, linha, valores = {}, opcoes = {}) {
    const f = dados.itens.find(x => x.id === id); if (!f) throw new Error('fonte não encontrada: ' + id);
    if (f.modo !== 'auto') throw new Error('a fonte “' + f.nome + '” é “Minha aba”: o site só grava em fontes Automáticas');
    if (!Number.isInteger(linha) || linha < 1) throw new Error('não sei qual é a linha deste registro; atualize a lista e tente de novo');
    const chaves = Object.keys(valores).filter(k => f.campos.some(c => c.chave === k)); if (!chaves.length) return { linha };
    const celulas = {}; chaves.forEach(k => { celulas[k] = paraCelula(f.campos.find(c => c.chave === k), valores[k]); });
    Util.exigirInternet();
    const { colunas } = await colunasPara(f, celulas);
    for (const k of chaves) {
      if (!colunas[k]) continue;                                                    // opcional sem coluna e sem valor: nada a limpar
      const d = await Sheets.escrever(f.aba, colunas[k] + linha, [[celulas[k]]]);
      if (!d || !d.ok) { delete colCache[id]; throw erroDoScript(d); }
    }
    envelhecer(id, opcoes); emitir('fonte-atualizada', { id });
    return { linha };
  }
  // apaga a linha de um registro SÓ se as colunas conferidas ainda mostrarem o que você viu (conferir: { chave: 'texto exibido' })
  async function excluirRegistro(id, linha, conferir = {}, opcoes = {}) {
    const f = dados.itens.find(x => x.id === id); if (!f) throw new Error('fonte não encontrada: ' + id);
    if (f.modo !== 'auto') throw new Error('a fonte “' + f.nome + '” é “Minha aba”: o site só apaga registros de fontes Automáticas');
    if (!Number.isInteger(linha) || linha < 1) throw new Error('não sei qual é a linha deste registro; atualize a lista e tente de novo');
    Util.exigirInternet();
    const { colunas } = await colunasParaGravar(f), conf = {};
    Object.keys(conferir).forEach(k => { if (colunas[k]) conf[colunas[k]] = String(conferir[k]); });
    if (!Object.keys(conf).length) throw new Error('sem como conferir a linha antes de apagar; nada foi apagado');
    const d = await Sheets.apagarLinha(f.aba, linha, { conferir: conf, como: 'excluir' });
    if (!d || !d.ok) { delete colCache[id]; throw erroDoScript(d); }
    envelhecer(id, opcoes); emitir('fonte-atualizada', { id });
    return { linha };
  }

  /* ---------- ler uma definição (sem cache) ---------- */
  async function lerDefinicao(def, opcoes = {}) {
    const f = limparFonte(Object.assign({ id: 'previa' }, def)); if (!f) throw new Error('fonte inválida');
    if (!f.aba) throw new Error('escolha a aba da fonte');
    Util.exigirInternet();
    const intervalo = f.intervalo || 'A1:' + COLUNA_FINAL, limite = opcoes.limite || f.limite || LIMITE_PADRAO;
    const r = await Sheets.ler(f.aba, intervalo, { retorno: ['exibidos', 'valores'], limite });
    if (!r.ok) throw new Error(r.erro || 'resposta inesperada');
    let ex = r.exibidos || [], va = r.valores || [];
    const p = parteIntervalo(r.intervalo) || parteIntervalo(intervalo) || { c0: 1, l0: 1 };
    const avisos = [];
    let cabLinhas = ex;
    if (r.truncado && (f.linhaCabecalho === 'auto' || f.linhaCabecalho >= 1)) {         // o corte tirou o início: lê só as primeiras linhas para achar o cabeçalho
      const q = parteIntervalo(intervalo), ate = Util.colunaLetra(q.c1 || p.c0 + 25) + (q.l0 + VER_CAB - 1);
      const c = await Sheets.ler(f.aba, Util.colunaLetra(q.c0) + q.l0 + ':' + ate, { retorno: ['exibidos'] });
      if (c.ok) cabLinhas = c.exibidos || [];
      avisos.push('a aba tem mais de ' + limite + ' linhas: leio só as últimas');
    }
    const ic = acharCabecalho(cabLinhas, f.campos, f.linhaCabecalho);
    const cabecalho = ic >= 0 && cabLinhas[ic] ? cabLinhas[ic].map(x => String(x).trim()) : [];
    const ini = r.truncado ? 0 : ic + 1;                                                  // primeira linha de dados dentro de ex
    const largura = Math.max(0, ...ex.map(l => l.length), cabecalho.length);
    const hn = cabecalho.map(norm), colunas = {}, idx = {}, faltando = [];
    f.campos.forEach(c => {
      let i = c.cabecalho ? hn.findIndex(x => x && x === norm(c.cabecalho)) : -1;
      if (i < 0 && ehLetra(c.cabecalho)) { const k = Util.colunaNumero(c.cabecalho) - p.c0; if (k >= 0 && k < largura) i = k; }
      if (i < 0) faltando.push(c.chave); else { idx[c.chave] = i; colunas[c.chave] = Util.colunaLetra(p.c0 + i); }
    });
    if (f.campos.length && faltando.length === f.campos.length) avisos.push('não achei nenhuma coluna: confira a aba, o intervalo e os nomes do cabeçalho');
    else if (faltando.length) avisos.push('colunas não achadas: ' + faltando.join(', '));
    const registros = [];
    for (let k = Math.max(0, ini); k < ex.length; k++) {
      const e = ex[k], v = va[k] || [];
      if (!e.some(c => String(c).trim() !== '')) continue;
      const reg = { linha: r.truncado ? null : p.l0 + k };
      let alguma = false;
      f.campos.forEach(c => {
        const i = idx[c.chave];
        reg[c.chave] = i === undefined ? (c.tipo === 'simnao' ? false : null) : converter(c.tipo, e[i], v[i]);
        if (i !== undefined && !vazio(reg[c.chave]) && reg[c.chave] !== false) alguma = true;
      });
      if (f.campos.length && !alguma) continue;
      if (f.campos.some(c => c.obrigatorio && vazio(reg[c.chave]))) continue;
      registros.push(reg);
    }
    return { ok: true, registros, meta: { aba: f.aba, intervalo: r.intervalo || intervalo, primeiraLinha: r.truncado ? null : p.l0 + Math.max(0, ini), colunas, cabecalho, faltando, avisos, truncado: !!r.truncado } };
  }

  /* ---------- leitura com cache (uma leitura só por fonte, mesmo se vários contêineres pedirem juntos) ---------- */
  const assinatura = f => JSON.stringify([f.aba, f.intervalo, f.linhaCabecalho, f.campos, f.limite || 0]);
  const estados = {}, andamento = {};
  const lerCache = f => { const c = LS.get(PREFIXO_CACHE + f.id, null); return c && c.sig === assinatura(f) && Array.isArray(c.registros) ? c : null; };
  function tirarCache(id) { try { localStorage.removeItem(PREFIXO_CACHE + id); } catch { } delete estados[id]; }
  const estado = id => Object.assign({ carregando: false, em: 0, erro: '' }, estados[id]);
  // registros -> itens no formato da Agenda e do Calendário: { linha, desc, cat, t: [ano, mês, dia], hora: 'HH:mm' ('' = sem hora), feita }
  // papéis lidos: texto e data (obrigatórios), status, hora e categoria (opcionais); null se a fonte não tiver colunas com texto e data
  function comoAgenda(res) {
    const col = (res && res.meta && res.meta.colunas) || {}; if (!col.texto || !col.data) return null;
    const p2 = n => String(n).padStart(2, '0');
    return res.registros.filter(x => x.texto && x.data).map(x => ({ linha: x.linha, desc: x.texto, cat: String(x.categoria || ''), t: x.data.t,
      hora: x.hora ? p2(Math.floor(x.hora / 60)) + ':' + p2(Math.round(x.hora % 60)) : '', feita: !!x.status }));
  }
  const invalidar = id => tirarCache(id);                          // quem gravou na aba da fonte avisa: a próxima leitura vai à planilha
  function registrosEmCache(id) {
    const f = dados.itens.find(x => x.id === id); if (!f) return null;
    const c = lerCache(f); return c ? { registros: c.registros, meta: c.meta, em: c.em } : null;
  }
  function ler(id, opcoes = {}) {
    adotarExistentes();
    const f = dados.itens.find(x => x.id === id);
    if (!f) return Promise.reject(new Error('fonte não encontrada: ' + id));
    const c = lerCache(f), ttl = (f.ttlMin != null ? f.ttlMin : TTL_PADRAO) * 60000;
    if (!opcoes.forcar && c && Date.now() - c.em < ttl) { estados[id] = Object.assign(estado(id), { em: c.em, erro: '' }); return Promise.resolve({ ok: true, registros: c.registros, meta: c.meta, em: c.em, doCache: true }); }
    if (andamento[id]) return andamento[id];                                               // já está lendo: todo mundo recebe a mesma leitura
    const sig = assinatura(f);
    estados[id] = Object.assign(estado(id), { carregando: true, erro: '' });
    andamento[id] = (async () => {
      try {
        const r = await lerDefinicao(f), em = Date.now();
        if (assinatura(dados.itens.find(x => x.id === id) || {}) === sig) LS.set(PREFIXO_CACHE + id, { sig, em, registros: r.registros, meta: r.meta });   // a fonte mudou durante a leitura: não guarda
        estados[id] = { carregando: false, em, erro: '' };
        emitir('fonte-atualizada', { id });
        return { ok: true, registros: r.registros, meta: r.meta, em, doCache: false };
      } catch (err) {
        estados[id] = Object.assign(estado(id), { carregando: false, erro: err.message });
        emitir('fonte-atualizada', { id });
        throw err;
      } finally { delete andamento[id]; }
    })();
    return andamento[id];
  }

  /* Ao voltar para o site (trocar de aba do navegador, reabrir o app no celular), relê da planilha as fontes já lidas
     cujo cache tem mais de 30 s: o que foi mudado direto na planilha aparece sozinho, sem esperar os 10 min do cache. */
  const REVALIDAR_MS = 30000;
  function revalidar() {
    if (document.hidden) return;
    Object.keys(estados).forEach(id => {
      const f = dados.itens.find(x => x.id === id); if (!f || andamento[id]) return;
      const c = lerCache(f); if (c && Date.now() - c.em < REVALIDAR_MS) return;
      ler(id, { forcar: true }).catch(() => { /* sem conexão: fica o que já está na tela */ });
    });
  }
  document.addEventListener('visibilitychange', revalidar);
  window.addEventListener('focus', revalidar);

  return { lista, obter, criar, ajustar, duplicar, apagar, ler, lerDefinicao, descobrir, usos, chaveDe, planoDeAba, abasExistentes, temAba, criarAba, gravar, atualizar, excluirRegistro, registrosEmCache, estado, invalidar, comoAgenda, sugerir, paraData, adotarExistentes, TIPOS, MODOS };
})();