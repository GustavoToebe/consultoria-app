import { AREIA, CLARO, contraste, ESCURO } from '../../tema/tokens';

// Item sem valor (14/12): "sem valor", o ⚠ e o chip em `atencao` sobre o fundo âmbar suave da linha (`atencaoSuave`) e o
// bloco das saídas sobre a `superficie`: texto AA (4,5:1) nos temas claro, escuro e areia.
describe('contraste do item sem valor', () => {
  for (const [nome, cores] of [['claro', CLARO], ['escuro', ESCURO], ['areia', AREIA]] as const) {
    it(`${nome}: âmbar sobre o fundo da linha e sobre o bloco das saídas`, () => {
      expect(contraste(cores.atencao, cores.atencaoSuave)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.atencao, cores.superficie)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(cores.texto, cores.atencaoSuave)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
