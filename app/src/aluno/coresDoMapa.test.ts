import { coresComContraste } from '../dominio/preferencias';
import { contraste, PALETAS } from '../tema/tokens';
import { coresDoMapa } from './coresDoMapa';

describe.each(Object.entries(PALETAS))('calendário de dias de treino na paleta %s', (_, { cores: base, modo }) => {
  it.each(['PADRAO', 'ALTO'] as const)('o verde e o número sobre ele se leem (contraste %s)', (nivel) => {
    const cores = coresComContraste(base, nivel, modo !== 'CLARO');
    const { tudo, sobreTudo } = coresDoMapa(cores);
    // O "Fiz tudo" e o contorno do "Fiz em parte" contra o cartão e contra o fundo do dia tocado: 3:1 (WCAG 1.4.11).
    expect(contraste(tudo, cores.superficie)).toBeGreaterThanOrEqual(3);
    expect(contraste(tudo, cores.sobre)).toBeGreaterThanOrEqual(3);
    // O número do dia em cima do verde: 4,5:1 (WCAG 1.4.3).
    expect(contraste(sobreTudo, tudo)).toBeGreaterThanOrEqual(4.5);
    // O número do dia futuro (apagado) e o dos outros dias continuam legíveis no cartão.
    expect(contraste(cores.textoSuave, cores.superficie)).toBeGreaterThanOrEqual(4.5);
  });
});
