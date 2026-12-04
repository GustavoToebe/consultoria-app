import type { Cores } from '../tema/tokens';

/**
 * Cores do `Switch` (`components/ui/switch`). Ligado = cor de destaque do app (trilho `acao`, botão `sobreAcao`: pedido de
 * 04/12, o ligado branco com a bolinha preta não parecia ligado); desligado = trilho `bordaCampo` com o botão `superficie`. Botão contra trilho e trilho contra o cartão ficam
 * ≥ 3:1 nos dois estados (WCAG 1.4.11, `contrasteDasPecas.test.ts`); o branco fixo de antes dava 1,95:1 no claro.
 */
export function coresDoInterruptor(cores: Pick<Cores, 'acao' | 'sobreAcao' | 'bordaCampo' | 'superficie'>, ligado: boolean) {
  return ligado ? { trilho: cores.acao, botao: cores.sobreAcao } : { trilho: cores.bordaCampo, botao: cores.superficie };
}
