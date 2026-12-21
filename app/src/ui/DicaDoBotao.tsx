import { useId, useRef, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { LARGURA_MENU_LATERAL } from '../tema/tokens';
import { DicaEscura, useDicaDePassar } from './Balao';
import { Texto } from './Texto';

interface Props {
  /** O rótulo do botão: vira o nome do envoltório focável (o botão de dentro sai da leitura para não haver dois). */
  rotulo: string;
  /** Por que o botão está desabilitado ("Salve o modelo antes."); sem motivo, o botão vai sozinho, sem envoltório nem dica. */
  motivo?: string;
  /**
   * Desenha o `Botao`. Recebe o motivo que o botão deve escrever embaixo (abaixo de 768 px ou no celular, como sempre) ou
   * `undefined` quando a dica cuida dele.
   */
  children: (motivoNoBotao: string | undefined) => ReactNode;
  /** A dica prefere abrir acima do botão (vira para baixo se não couber). */
  acima?: boolean;
}

/**
 * Motivo de um botão desabilitado em dica (27/11, cabeçalho único do modelo de treino), onde o motivo escrito embaixo do
 * botão quebraria a faixa. O botão `disabled` sai do Tab, então quem recebe o foco é o envoltório: papel de botão,
 * `aria-disabled`, o rótulo do botão e o motivo como descrição (`aria-describedby`). A dica abre com o mouse em cima e no
 * foco; fecha ao sair (com um instante para o mouse chegar a ela) e no blur, e o Esc a dispensa sem tirar o foco (WCAG
 * 1.4.13). Desde 15/12 mora num portal fora do cartão e do modal (`ui/Balao`) e fica inteira na janela pela regra
 * `dominio/lugarDoBalao`: o cartão com `overflow` não a corta mais ("Nada mudou no andamento" do Interessado). Mesmo
 * desenho da dica das redes: fundo `texto`, letra `fundo`. Só na web e com o menu lateral (768 px): abaixo disso não há
 * mouse e o motivo continua escrito sob o botão. Sem animação.
 */
export function DicaDoBotao({ rotulo, motivo, children, acima }: Props) {
  const id = useId();
  const { width } = useWindowDimensions();
  const comDica = !!motivo && Platform.OS === 'web' && width >= LARGURA_MENU_LATERAL;
  const dica = useDicaDePassar(comDica);
  const envolve = useRef<View>(null);

  if (!comDica) return <>{children(motivo)}</>;
  // `aria-disabled` pelas props faz o react-native-web emitir um botão nativo com `disabled`, que sai do Tab e não mostra o motivo
  // pelo teclado (WCAG 2.1.1): o atributo vai direto no nó, e o envoltório segue focável.
  const marcarDesabilitado = (no: View | null) => {
    envolve.current = no;
    if (Platform.OS === 'web' && no && typeof (no as unknown as HTMLElement).setAttribute === 'function') (no as unknown as HTMLElement).setAttribute('aria-disabled', 'true');
  };
  const doMouse = {
    onPointerEnter: (e: { nativeEvent: { pointerType?: string } }) => { if (e.nativeEvent.pointerType === 'mouse') dica.entrar(); },
    onPointerLeave: dica.sair,
  };
  return (
    <View
      role="button"
      ref={marcarDesabilitado}
      aria-label={rotulo}
      aria-describedby={id}
      accessibilityHint={motivo}
      tabIndex={0}
      onFocus={dica.focar}
      onBlur={dica.desfocar}
      style={estilos.envolve}
      {...({ dataSet: { dica: 'passar' } } as object)}
      {...doMouse}>
      {/* O botão de dentro (desabilitado, fora do Tab) sai da leitura: o envoltório já é o botão com nome e motivo. */}
      <View aria-hidden importantForAccessibility="no-hide-descendants">{children(undefined)}</View>
      <View id={id} style={estilos.oculto}><Texto>{motivo}</Texto></View>
      {dica.aberta && motivo ? <DicaEscura ancora={envolve} texto={motivo} lado={acima ? 'acima' : 'abaixo'} alinhar="fim" testID="dica-do-botao" aoEntrar={dica.ficar} aoSair={dica.sair} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  envolve: { position: 'relative', alignSelf: 'flex-start', maxWidth: '100%' },
  oculto: { display: 'none' },
});
