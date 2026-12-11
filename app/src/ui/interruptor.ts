import type { Cores } from '../tema/tokens';
import { coresDoDesabilitado } from './desabilitado';

/**
 * Cores do `Switch` (`components/ui/switch`). Ligado = cor de destaque do app (trilho `acao`, botão `sobreAcao`: pedido de
 * 04/12, o ligado branco com a bolinha preta não parecia ligado); desligado = trilho `bordaCampo` com o botão `superficie`. Botão contra trilho e trilho contra o cartão ficam
 * ≥ 3:1 nos dois estados (WCAG 1.4.11, `contrasteDasPecas.test.ts`); o branco fixo de antes dava 1,95:1 no claro.
 */
export function coresDoInterruptor(
  cores: Pick<Cores, 'acao' | 'sobreAcao' | 'bordaCampo' | 'superficie' | 'superficie3' | 'borda' | 'textoSuave'>,
  ligado: boolean,
  desabilitado = false,
) {
  // Desabilitado (11/12): o cinza único do desabilitado (`ui/desabilitado`), sem opacidade e sem a cor de ação; ligado ou
  // desligado continua dito pela posição do botão (e pelo `aria-checked`).
  if (desabilitado) {
    const c = coresDoDesabilitado(cores);
    return { trilho: c.fundo, botao: c.texto, borda: c.borda };
  }
  const trilho = ligado ? cores.acao : cores.bordaCampo;
  return { trilho, botao: ligado ? cores.sobreAcao : cores.superficie, borda: trilho };
}
