import { readFileSync } from 'node:fs';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { gerar, DESTINO } = require('../../scripts/icones-lucide.cjs') as { gerar: () => { texto: string; desconhecidos: string[] }; DESTINO: string };

describe('lucideUsados (o barrel que o Metro usa no lugar do pacote inteiro)', () => {
  it('está em dia com os ícones importados: se falhar, rode `node scripts/icones-lucide.cjs`', () => {
    const { texto, desconhecidos } = gerar();
    expect(desconhecidos).toEqual([]);
    expect(readFileSync(DESTINO, 'utf8')).toBe(texto);
  });
});
