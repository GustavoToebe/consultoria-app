import type { ChaveDaCorDaAgenda } from '../../api/agendaTipos';
import { fundoDoBloco } from '../../dominio/agendaItem';
import { COR_DA_INTENSIDADE, fundoDaIntensidade } from '../../dominio/agendaPorDia';
import { CONTRASTE_DO_GRAFICO, CONTRASTE_DO_TEXTO } from '../../dominio/agendaLegivel';
import { coresComBordasReforcadas, coresComContraste } from '../../dominio/preferencias';
import { CHAVES_DA_AGENDA, contraste, marcaParaPeca, PALETA_DA_AGENDA, PALETAS, type Cores, type VarianteDoTema } from '../../tema/tokens';

/**
 * Bloco da agenda com o fundo tonal na cor da agenda (30/11, pedido do Gustavo: o evento e o compromisso com o mesmo bloco,
 * barra à esquerda e fundo na cor da agenda). Em todos os temas, com e sem contraste alto e bordas reforçadas, em repouso e
 * aceso: título e horário (`texto`) ≥ 4,5:1, a faixa da agenda ≥ 3:1 sobre o próprio fundo, os ícones de status ≥ 3:1. O
 * contorno do item aberto é a própria cor da agenda sobre o fundo aceso (a mesma conta da faixa; a `bordaCampo` ficava abaixo
 * de 3:1 sobre o tonal).
 */
const VARIANTES: [string, Cores, VarianteDoTema][] = Object.entries(PALETAS).flatMap(([codigo, p]) => [false, true].flatMap((alto) =>
  [false, true].map((reforcadas): [string, Cores, VarianteDoTema] => [
    `${codigo}${alto ? ', contraste alto' : ''}${reforcadas ? ', bordas reforçadas' : ''}`,
    coresComBordasReforcadas(coresComContraste(p.cores, alto ? 'ALTO' : 'PADRAO', p.modo === 'ESCURO'), reforcadas),
    p.variante,
  ])));

describe.each(VARIANTES)('bloco tonal no tema %s', (_nome, cores, variante) => {
  it.each(CHAVES_DA_AGENDA as ChaveDaCorDaAgenda[])('%s: texto, faixa e status legíveis sobre o fundo tonal', (chave) => {
    const cor = PALETA_DA_AGENDA[variante][chave];
    for (const aceso of [false, true]) {
      const fundo = fundoDoBloco(cor, cores.superficie, aceso);
      expect(contraste(cores.texto, fundo)).toBeGreaterThanOrEqual(CONTRASTE_DO_TEXTO);
      // O selo neutro ("Agendado") não tem pílula: o texto em `textoSuave` fica direto sobre o tonal.
      expect(contraste(cores.textoSuave, fundo)).toBeGreaterThanOrEqual(CONTRASTE_DO_TEXTO);
      expect(contraste(cor, fundo)).toBeGreaterThanOrEqual(CONTRASTE_DO_GRAFICO);
      for (const tom of [cores.sucesso, cores.atencao, cores.perigo, cores.neutro]) expect(contraste(tom, fundo)).toBeGreaterThanOrEqual(CONTRASTE_DO_GRAFICO);
    }
  });

  // Cor personalizada (22/12): qualquer hex. O bloco segura o tom até o texto passar; o ícone anda o mínimo até 3:1.
  it.each(['#FFF59D', '#FFFFFF', '#000000', '#0000FF', '#101014', '#FF0000', '#7F7F7F'])('personalizada %s: texto do evento legível e ícone visível', (cor) => {
    const fundos = [false, true].map((aceso) => fundoDoBloco(cor, cores.superficie, aceso, cores.textoSuave));
    for (const fundo of fundos) {
      expect(contraste(cores.texto, fundo)).toBeGreaterThanOrEqual(CONTRASTE_DO_TEXTO);
      expect(contraste(cores.textoSuave, fundo)).toBeGreaterThanOrEqual(CONTRASTE_DO_TEXTO);
      for (const tom of [cores.sucesso, cores.atencao, cores.perigo]) expect(contraste(tom, fundo)).toBeGreaterThanOrEqual(CONTRASTE_DO_GRAFICO);
      expect(contraste(marcaParaPeca(cor, [cores.superficie, ...fundos]), fundo)).toBeGreaterThanOrEqual(CONTRASTE_DO_GRAFICO);
    }
  });

  it('estados e intensidade do Ano: atrasada em vermelho, concluída no texto suave e o número do dia em cada degrau', () => {
    for (const aceso of [false, true]) {
      const fundo = fundoDoBloco(cores.perigo, cores.superficie, aceso);
      expect(contraste(cores.texto, fundo)).toBeGreaterThanOrEqual(CONTRASTE_DO_TEXTO);
      expect(contraste(cores.perigo, fundo)).toBeGreaterThanOrEqual(CONTRASTE_DO_GRAFICO);
    }
    for (const fundo of [cores.superficie, cores.sobre]) expect(contraste(cores.textoSuave, fundo)).toBeGreaterThanOrEqual(CONTRASTE_DO_TEXTO);
    expect(contraste(cores.perigo, cores.superficie2)).toBeGreaterThanOrEqual(CONTRASTE_DO_TEXTO);
    expect(contraste(cores.sobreAcao, cores.acao)).toBeGreaterThanOrEqual(CONTRASTE_DO_TEXTO);
    for (const total of [1, 2, 4, 7]) {
      expect(contraste(cores.texto, fundoDaIntensidade(PALETA_DA_AGENDA[variante][COR_DA_INTENSIDADE], cores.superficie, total))).toBeGreaterThanOrEqual(CONTRASTE_DO_TEXTO);
    }
  });
});
