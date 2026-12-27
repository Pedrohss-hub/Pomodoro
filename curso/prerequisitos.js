/* Pré-requisitos e horas especiais (estágio e AEX, a extensão) das disciplinas.
   Fonte: JúpiterWeb, currículo 2027 da Licenciatura em Matemática diurna (45024, habilitação 2):
   https://uspdigital.usp.br/jupiterweb/listarGradeCurricular?codcg=45&codcur=45024&codhab=2&tipo=N
   Um item com "|" quer dizer "uma ou outra". Se o currículo mudar, é só atualizar as duas listas. */
window.PreReq = (() => {
  const PEDE = {"MAE1512": ["MAE1511"], "MAT0134": ["MAT0105"], "MAT1352": ["MAT1351"], "MAT2351": ["MAT1352"], "MAT0230": ["MAT0105"], "MAT0315": ["MAT1352", "MAT0154"], "MAT2352": ["MAT2351"], "MAP0151": ["MAT1352", "MAC0110"], "MAT0231": ["MAT0120"], "MAT0240": ["MAT0230"], "MAT1500": ["MAT0315", "MAT0120", "MAT0230", "EDM0402"], "4310232": ["MAT2351"], "MAT0341": ["MAT0230", "MAT0315", "MAT0120"], "4800400": ["EDA0463"], "EDM0427": ["MAT0120", "EDM0402", "MAT0315", "MAT0230"], "MAT0310": ["MAT0230"], "EDM0428": ["EDM0427"], "MAT0331": ["MAT0120", "MAT0315"], "4300159": ["MAT1352"], "AGA0215": ["4300156", "MAT1351"], "4300254": ["4300152"], "4300270": ["4300152"], "MAE0228": ["MAE1512"], "MAT0130": ["MAT1352"], "MAT0222": ["MAT0134"], "MAT0223": ["MAT0120"], "MAT0320": ["MAT0315"], "MAC0122": ["MAC0110"], "MAE0302": ["MAE0228"], "MAP2210": ["MAT0105", "MAT0134"], "MAT0225": ["MAT0315", "MAT2352"], "MAT0226": ["MAT0315", "MAT0134"], "MAT0233": ["MAT0120"], "MAT0326": ["MAT2352", "MAT0222"], "MAT0418": ["MAT2352"], "MAT0419": ["MAT0105"], "MAT0421": ["MAT0230"], "MAT0430": ["MAT0120", "MAT0315", "MAT0230"], "4300255": ["4310232"], "4300259": ["4300159", "MAT2352"], "4300351": ["4300159"], "4300356": ["4300270"], "4300373": ["4300270"], "4300374": ["4310232", "4300156"], "AGA0317": ["AGA0215"], "MAE0301": ["MAT0134", "MAE0228", "MAT2352", "MAE1512"], "MAE1514": ["MAE1512"], "MAP2220": ["MAT2351", "MAP0151|MAP2210"], "MAT0311": ["MAT0315", "MAT0134"], "MAT0317": ["MAT0315", "MAT0134"], "MAT0451": ["MAT0315", "EDM0402"], "MAT0465": ["MAT0230", "MAT0120", "EDM0402", "MAT0315"], "MAT0466": ["MAT0230", "MAT0120", "EDM0402", "MAT0315"], "MAT0467": ["MAT0230", "MAT0120", "EDM0402", "MAT0315"], "MAT0468": ["MAT0230", "MAT0120", "EDM0402", "MAT0315"], "MAT0412": ["EDM0402", "MAT0120", "MAT0230"], "4300266": ["4300255"], "4300271": ["4300270"], "4300358": ["4300356"], "4300357": ["4300255"], "ACA0221": ["ACA0115"], "ACA0226": ["ACA0223"], "ACA0324": ["ACA0115", "MAT2351", "4300156"], "ACA0330": ["4300270"], "ACA0336": ["ACA0324"], "ACA0522": ["MAT0105", "MAC0110", "ACA0223"], "ACA0537": ["MAT0105", "MAT2352"]};
  const HORAS = {"MAE1512": [0, 30, 0], "4300160": [0, 30, 0], "MAT0120": [0, 30, 0], "MAT0230": [0, 30, 0], "MAT0315": [0, 30, 0], "MAP0151": [0, 30, 0], "MAT0240": [0, 30, 0], "PSA5100": [0, 30, 0], "4300255": [0, 30, 0], "4300259": [0, 30, 0], "4300271": [0, 30, 0], "4300356": [0, 30, 0], "4300358": [0, 30, 0], "4300374": [0, 30, 0], "EDF0285": [0, 20, 0], "EDF0287": [0, 20, 0], "EDF0289": [0, 20, 0], "4800400": [0, 20, 0], "EDM0402": [30, 20, 0], "EDF0290": [30, 20, 0], "EDF0292": [30, 20, 0], "EDF0294": [30, 20, 0], "EDF0296": [30, 20, 0], "EDF0298": [30, 20, 0], "EDA0463": [60, 20, 0], "EDM0427": [60, 20, 30], "EDM0428": [60, 20, 30], "MAT1500": [100, 20, 50], "MAT0202": [0, 0, 90], "MAT0203": [0, 0, 180], "4705291": [30, 55, 0], "EDM0425": [90, 30, 0], "EDM0426": [90, 30, 0], "EDM0685": [60, 0, 30], "MAC0118": [0, 60, 0], "MAE1514": [0, 60, 0], "MAT0450": [0, 60, 0], "MAT0465": [0, 60, 0], "MAT0466": [0, 60, 0], "MAT0467": [0, 60, 0], "MAT0468": [0, 60, 0], "MAT0412": [0, 60, 0], "MAT0451": [0, 120, 0]};                        // [estágio, (não usado), extensão]
  const cod = c => String(c || '').trim().toUpperCase();
  const pede = c => PEDE[cod(c)] || [];
  const horas = c => { const [estagio = 0, praticas = 0, extensao = 0] = HORAS[cod(c)] || []; return { estagio, praticas, extensao }; };

  // o que falta em cada disciplina com período: pré-requisito (que existe no planejador) num período ANTERIOR
  function faltas(lista) {
    const porCodigo = new Map(lista.map(d => [cod(d.codigo), d])), fora = new Map();
    const reprovada = y => y.nota != null && (y.rf || y.nota < 5);
    const vale = (y, p) => (y.periodo != null ? y.periodo < p && !reprovada(y) : y.feita);
    lista.forEach(d => {
      if (d.periodo == null) return;
      const f = pede(d.codigo).filter(r => {
        const existem = r.split('|').map(k => porCodigo.get(k)).filter(Boolean);
        return existem.length && !existem.some(y => vale(y, d.periodo));
      });
      if (f.length) fora.set(d.id, f.map(r => r.replace('|', ' ou ')));
    });
    return fora;
  }
  // a mudança criaria uma disciplina antes do pré-requisito? devolve o aviso, ou '' se pode
  function trava(lista, id, mudancas) {
    const antes = faltas(lista);
    const nova = lista.some(d => d.id === id) ? lista.map(d => (d.id === id ? Object.assign({}, d, mudancas) : d)) : lista.concat(Object.assign({ id }, mudancas));
    for (const [alvo, f] of faltas(nova)) {
      const novas = f.filter(r => !(antes.get(alvo) || []).includes(r));
      const d = nova.find(x => x.id === alvo);
      if (novas.length) return 'Não dá: ' + d.codigo + ' (' + d.periodo + 'º) precisa de ' + novas.join(' e ') + ' em um período anterior.';
    }
    return '';
  }
  return { pede, horas, faltas, trava };
})();