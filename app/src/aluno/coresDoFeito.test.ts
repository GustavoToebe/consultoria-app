import { coresComContraste } from '../dominio/preferencias';
import { contraste, PALETAS } from '../tema/tokens';
import { coresDoFeito } from './coresDoFeito';

describe.each(Object.entries(PALETAS))('cartão do que foi feito na paleta %s', (_, { cores: base, modo }) => {
  it.each(['PADRAO', 'ALTO'] as const)('texto 4,5:1 e borda 3:1 (contraste %s)', (nivel) => {
    const cores = coresComContraste(base, nivel, modo !== 'CLARO');
    const tudo = coresDoFeito(cores, 'tudo');
    // Nome, detalhe, carga e o selo "Concluído" sobre o fundo tingido (WCAG 1.4.3).
    for (const texto of [cores.texto, cores.textoSuave, tudo.sinal]) expect(contraste(texto, tudo.fundo)).toBeGreaterThanOrEqual(4.5);
    // A borda e o visto separam o cartão da tela e do cartão vizinho (WCAG 1.4.11).
    for (const vizinho of [cores.fundo, cores.superficie, tudo.fundo]) expect(contraste(tudo.borda, vizinho)).toBeGreaterThanOrEqual(3);
    const parte = coresDoFeito(cores, 'parte');
    for (const vizinho of [cores.fundo, cores.superficie]) expect(contraste(parte.borda, vizinho)).toBeGreaterThanOrEqual(3);
  });
});
