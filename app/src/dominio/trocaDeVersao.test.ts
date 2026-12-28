import {
  avaliarTroca, CALMA_MS, comGatilho, lerTentativaDeTroca, pacotesDoHtml, proximaTentativa, SEM_TOQUE_MS, tentativasEsgotadas,
  TROCA_AO_ABRIR, versaoDoHtml, type EstadoDaTroca,
} from './trocaDeVersao';

/** Passos seguidos: cada um é `[agora, toqueEm, ocupado]`; devolve em quais trocaria. */
function passos(inicial: EstadoDaTroca, lista: [number, number, boolean][]) {
  let estado = inicial;
  return lista.map(([agora, toqueEm, ocupado]) => {
    const r = avaliarTroca(estado, { agora, toqueEm, ocupado });
    estado = r.estado;
    return r.trocar;
  });
}

describe('troca automática de versão', () => {
  it('na abertura troca depois de um instante livre; com um toque antes, não', () => {
    expect(passos(TROCA_AO_ABRIR, [[1000, -1, false], [1000 + CALMA_MS, -1, false]])).toEqual([false, true]);
    expect(passos(TROCA_AO_ABRIR, [[1000, 500, false], [9000, 500, false]])).toEqual([false, false]);
  });

  it('gatilho (volta ao app, próxima tela) vale só até o próximo toque', () => {
    const tocado: EstadoDaTroca = { ...TROCA_AO_ABRIR, vista: true };
    const comTela = comGatilho(tocado, 5000);
    expect(passos(comTela, [[5000, 4000, false], [5000 + CALMA_MS, 4000, false]])).toEqual([false, true]);
    expect(passos(comTela, [[5000, 4000, false], [5000 + CALMA_MS, 5100, false]])).toEqual([false, false]);
  });

  it('ocupado nunca troca; quem estava ocupado troca assim que termina e para de tocar', () => {
    const resultado = passos(TROCA_AO_ABRIR, [
      [1000, 900, true], // descoberta com a pessoa ocupada: fica adiada
      [60_000, 59_000, true],
      [61_000, 60_900, false], // terminou, mas acabou de tocar
      [60_900 + SEM_TOQUE_MS, 60_900, false],
    ]);
    expect(resultado).toEqual([false, false, false, true]);
  });

  it('versão descoberta com a tela livre e já tocada espera o próximo gatilho, mesmo que se abra uma janela depois', () => {
    expect(passos(TROCA_AO_ABRIR, [[1000, 900, false], [2000, 900, true], [20_000, 900, false], [30_000, 900, false]]))
      .toEqual([false, false, false, false]);
  });

  it('a marca da troca conta por versão e para na segunda tentativa', () => {
    const agora = new Date('2026-12-28T12:00:00Z');
    const primeira = proximaTentativa(null, 'aaaaaaaaaaaa', agora);
    const segunda = proximaTentativa(lerTentativaDeTroca(JSON.stringify(primeira)), 'aaaaaaaaaaaa', agora);
    expect([primeira.tentativas, segunda.tentativas]).toEqual([1, 2]);
    expect(tentativasEsgotadas(primeira, 'aaaaaaaaaaaa')).toBe(false);
    expect(tentativasEsgotadas(segunda, 'aaaaaaaaaaaa')).toBe(true);
    expect(tentativasEsgotadas(segunda, 'bbbbbbbbbbbb')).toBe(false);
    expect(proximaTentativa(segunda, 'bbbbbbbbbbbb', agora).tentativas).toBe(1);
    expect(lerTentativaDeTroca('lixo')).toBeNull();
    expect(lerTentativaDeTroca('{"versao":1}')).toBeNull();
  });

  it('lê do index.html novo a versão e os pacotes a baixar antes', () => {
    const html = '<head><meta name="overtraining-version" content="0123456789ab" /><link href="/_expo/static/css/a.css" rel="stylesheet"></head><script src="/_expo/static/js/web/b.js" defer></script><img src="/icon.png">';
    expect(versaoDoHtml(html)).toBe('0123456789ab');
    expect(pacotesDoHtml(html)).toEqual(['/_expo/static/css/a.css', '/_expo/static/js/web/b.js']);
    expect(versaoDoHtml('<html></html>')).toBeNull();
  });
});
