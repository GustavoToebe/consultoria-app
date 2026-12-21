import { Platform, type View } from 'react-native';

const CAMPOS = ['input', 'textarea', 'select', '[aria-haspopup]'];

/**
 * Web: põe o foco no campo da linha aberta (a região `role="region"` do editor dela) dentro de `raiz`: o marcado com erro
 * (`aria-invalid`), senão o primeiro campo (texto ou escolha). A linha recém-criada e a da pendência clicada abrem com o
 * foco no campo (pedido de 11/12); o resto nasce recolhido.
 * shortcut: no nativo não faz nada (o leitor de tela segue a linha); trocar por ref por campo se pedirem foco lá.
 */
export function focarCampoDaLinhaAberta(raiz: View | null, comErroPrimeiro = false, quantidadePrimeiro = false): void {
  if (Platform.OS !== 'web' || !raiz) return;
  const no = raiz as unknown as HTMLElement;
  const regiao = '[role="region"]';
  const campos = (extra = '') => CAMPOS.map((c) => `${regiao} ${c}${extra}`).join(', ');
  const alvo = (comErroPrimeiro ? no.querySelector<HTMLElement>(campos('[aria-invalid="true"]')) : null)
    ?? (quantidadePrimeiro ? no.querySelector<HTMLElement>('[data-testid="quantidade-e-medida"] input') : null)
    ?? no.querySelector<HTMLElement>(campos());
  if (!alvo) return;
  alvo.focus({ preventScroll: true });
  alvo.scrollIntoView?.({ block: 'center' });
}
