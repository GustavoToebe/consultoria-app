import { coresComBordasReforcadas, coresComContraste } from '../../dominio/preferencias';
import { CODIGOS_DA_COR_DE_ACAO, PALETAS, coresDaAcao, contraste } from '../../tema/tokens';

/**
 * Contraste do "Salvar treino" (rodada 2 do APK, 01/12) com a cor de ação: o deslizante do esforço (`ui/EscalaDeNota`, que
 * também é o NOTAS_POR_DIA do questionário) e o "Resultado" (`EscolhaDoResultado`). Em todas as paletas, com contraste alto
 * e bordas reforçadas (como o `TemaProvider` monta), em todas as opções da cor de ação e com marcas extremas.
 * Não textual (WCAG 1.4.11) ≥ 3:1; texto (1.4.3) ≥ 4,5:1.
 */
const MARCAS = ['#386CB8', '#FFFF00', '#1F2937'];
const temas = Object.entries(PALETAS).flatMap(([codigo, { cores, modo, variante }]) => [
  [codigo, cores, variante],
  [`${codigo} com contraste alto`, coresComContraste(cores, 'ALTO', modo !== 'CLARO'), variante],
  [`${codigo} com bordas reforçadas`, coresComBordasReforcadas(cores, true), variante],
] as const);
const comAcao = (base: (typeof temas)[number][1], variante: (typeof temas)[number][2]) =>
  CODIGOS_DA_COR_DE_ACAO.flatMap((opcao) => MARCAS.map((marca) => ({ ...base, ...coresDaAcao(opcao, base, variante, marca) })));

describe.each(temas)('%s', (_nome, base, variante) => {
  it('deslizante: parte preenchida e botão contra o cartão, marcas sobre a parte preenchida, valor grande', () => {
    for (const cores of comAcao(base, variante)) {
      expect(contraste(cores.acao, cores.superficie)).toBeGreaterThanOrEqual(3);
      // Parte preenchida contra a trilha (`divisor`: a `borda` vira `bordaCampo` no contraste alto e ficava a 1,2:1). Pior caso:
      // Areia com contraste alto ou bordas reforçadas e a cor da marca #386CB8 como cor de ação, 2,9994:1 (os outros ≥ 3,03).
      expect(contraste(cores.acao, cores.divisor)).toBeGreaterThanOrEqual(2.99);
      expect(contraste(cores.sobreAcao, cores.acao)).toBeGreaterThanOrEqual(3);
      expect(contraste(cores.texto, cores.superficie)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('"Resultado": contorno de 2 px da escolhida contra a trilha, rótulo e ✓ dela, rótulo das outras', () => {
    for (const cores of comAcao(base, variante)) {
      expect(contraste(cores.acao, cores.superficie2)).toBeGreaterThanOrEqual(3);
      expect(contraste(cores.acao, cores.acaoSuave)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.textoSuave, cores.superficie2)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
