import { PALETA_DE_IDENTIFICACAO, tingido, type VarianteDoTema } from '../tema/tokens';
import { categoriaDoTipo } from './coresDoTipo';

/** O tipo da novidade tem cor fixa por categoria nos três temas: Novidade azul, Melhoria roxa (violeta) e Correção verde (sucesso). */
describe('cor dos selos do tipo', () => {
  const temas: VarianteDoTema[] = ['claro', 'escuro', 'areia'];
  for (const tema of temas) {
    it(`no tema ${tema}: azul, violeta e o verde de sucesso`, () => {
      const paleta = PALETA_DE_IDENTIFICACAO[tema];
      const identificacao = { AZUL: { cor: paleta.AZUL, fundo: tingido(paleta.AZUL, '#000000') }, VIOLETA: { cor: paleta.VIOLETA, fundo: tingido(paleta.VIOLETA, '#000000') } };
      const cores = { sucesso: '#1F8F55', sucessoSuave: '#DDF3E6' };
      expect(categoriaDoTipo('novidade', cores, identificacao)).toBe(identificacao.AZUL);
      expect(categoriaDoTipo('melhoria', cores, identificacao)).toBe(identificacao.VIOLETA);
      expect(categoriaDoTipo('correcao', cores, identificacao)).toEqual({ cor: cores.sucesso, fundo: cores.sucessoSuave });
    });
  }
});
