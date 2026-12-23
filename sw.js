/* Service worker do Painel de Estudos
   Para forçar a atualização do app em todos os aparelhos, mude o número da VERSAO. */
const VERSAO = '134';
const CACHE = 'painel-estudos-' + VERSAO;

const ARQUIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './css/base.css?v=8',
  './css/grade.css?v=10',
  './css/grade-tema.css?v=2',
  './css/planilha.css?v=16',
  './css/graficos.css?v=9',
  './css/layout.css?v=15',
  './css/financeiro.css?v=5',
  './css/agenda.css?v=10',
  './css/calendario.css?v=4',
  './css/aparencia.css?v=5',
  './css/categorias.css?v=4',
  './css/fontes.css?v=4',
  './css/visoes.css?v=1',
  './css/numeros.css?v=1',
  './css/lancamentos.css?v=26',
  './css/invest.css?v=4',
  './css/planejar.css?v=2',
  './css/novo-conteiner.css?v=1',
  './css/semestre.css?v=9',
  './css/conteudo.css?v=2',
  './js/tema.js?v=2',
  './js/core/sheets.js?v=5',
  './js/core/util.js?v=2',
  './js/core/campos.js?v=2',
  './js/core/painel.js?v=7',
  './js/core/legado.js?v=1',
  './js/pomodoro.js?v=11',
  './js/planilha.js?v=5',
  './js/grade.js?v=10',
  './js/core/vinculo.js?v=2',
  './js/grade-medias.js?v=4',
  './js/containers/graficos.js?v=22',
  './js/core/armazem.js?v=1',
  './js/core/fontes.js?v=9',
  './js/core/contabil.js?v=5',
  './js/core/financeiro.js?v=19',
  './js/core/invest.js?v=6',
  './js/core/planejar.js?v=1',
  './js/core/visoes.js?v=4',
  './js/core/containers.js?v=7',
  './js/core/configuracoes.js?v=3',
  './js/core/categorias.js?v=4',
  './js/core/roteador.js?v=15',
  './js/core/periodo.js?v=5',
  './js/core/moeda.js?v=1',
  './js/core/desenho.js?v=1',
  './js/core/controles.js?v=1',
  './js/core/fontes-ui.js?v=5',
  './js/core/visoes-ui.js?v=3',
  './js/core/painel-layout.js?v=10',
  './js/core/novo-conteiner.js?v=7',
  './js/core/editor-grade.js?v=6',
  './js/core/editor-layout.js?v=16',
  './js/core/topicos.js?v=1',
  './js/core/semestre.js?v=6',
  './js/containers/fixo.js?v=5',
  './js/containers/agenda.js?v=13',
  './js/containers/calendario.js?v=11',
  './js/containers/horario.js?v=5',
  './js/containers/notas.js?v=8',
  './js/containers/conteudo.js?v=4',
  './js/containers/numeros.js?v=3',
  './js/containers/lancamentos.js?v=21',
  './js/containers/cartao.js?v=28',
  './js/containers/graficosfin.js?v=2',
  './js/containers/resumofin.js?v=7',
  './js/containers/carteira.js?v=4',
  './js/containers/alocacao.js?v=3',
  './js/containers/evolucao.js?v=2',
  './js/containers/anual.js?v=2',
  './js/containers/planejar.js?v=2',
  './js/paginas.js?v=28',
  './js/sincronia.js?v=1',
  './js/aparencia.js?v=2'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      // um arquivo que falhe não impede a instalação dos outros
      .then((c) => Promise.all(ARQUIVOS.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('painel-estudos-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return; // envios (POST) para a planilha passam direto

  const url = new URL(req.url);
  const mesmaOrigem = url.origin === location.origin;
  const fonte = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!mesmaOrigem && !fonte) return; // Apps Script / Google Sheets: nunca em cache

  // Páginas: tenta a rede primeiro (pega atualizações), cai no cache se estiver offline
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => { const c = r.clone(); caches.open(CACHE).then((k) => k.put('./index.html', c)); return r; })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // Demais arquivos: responde do cache e atualiza em segundo plano
  e.respondWith(
    caches.match(req).then((emCache) => {
      const rede = fetch(req).then((r) => {
        if (r && (r.ok || r.type === 'opaque')) { const c = r.clone(); caches.open(CACHE).then((k) => k.put(req, c)); }
        return r;
      }).catch(() => emCache);
      return emCache || rede;
    })
  );
});