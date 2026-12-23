import { useEffect } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { useFocoAcimaDoRodape } from '../../ui/focoAcimaDoRodape';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { Texto } from '../../ui/Texto';

/**
 * Na web o rodapé gruda na base da janela enquanto houver formulário abaixo dela (28/11: o salvar sempre à vista); o aviso
 * do toast já sobe acima de peça `sticky` embaixo (`ui/rodapeFixoDaPagina`). No celular fica no fim, como antes.
 */
const GRUDADO = (Platform.OS === 'web' ? { position: 'sticky', bottom: espaco(2), zIndex: 2 } : {}) as unknown as ViewStyle;

interface Props {
  alterado: boolean;
  rotulo: string;
  aoSalvar: () => void;
  salvando: boolean;
  /** Por que não dá para salvar agora; `null` libera o botão. */
  motivo: string | null;
  /** Volta ao que está salvo ("Cancelar"); sem ele, só o salvar (Padrões do acompanhamento). */
  aoCancelar?: () => void;
}

/**
 * Fim do formulário das telas da consultoria (Marca, Contato, Padrões): "Alterações não salvas", Cancelar (quando a tela
 * o passa) e o salvar, só com alteração (nada de botão apagado à toa); segura a saída enquanto houver o que perder
 * (`useGuardaDeSaida`).
 */
export function RodapeDeSalvar({ alterado, rotulo, aoSalvar, salvando, motivo, aoCancelar }: Props) {
  const { cores } = useTema();
  useGuardaDeSaida(alterado);
  // Tab no último campo não fica escondido atrás do rodapé grudado (WCAG 2.4.11).
  const ref = useFocoAcimaDoRodape(alterado);
  useEffect(() => (Platform.OS === 'web' && alterado ? reservarAlturaNaRolagem(ref.current as unknown as HTMLElement | null) : undefined), [alterado, ref]);
  if (!alterado) return null;
  return (
    <View ref={ref} style={[estilos.rodape, GRUDADO, { backgroundColor: cores.superficie, borderColor: cores.divisor, boxShadow: cores.sombra }]}>
      <View aria-live="polite" style={estilos.texto}><Texto variante="suave" cor={cores.texto}>Alterações não salvas</Texto></View>
      <View style={estilos.botoes}>
        {aoCancelar ? <Botao rotulo="Cancelar" tipo="secundario" desabilitado={salvando} aoTocar={aoCancelar} /> : null}
        <Botao rotulo={rotulo} aoTocar={aoSalvar} carregando={salvando} desabilitado={motivo !== null} motivo={motivo ?? undefined} />
      </View>
    </View>
  );
}

/**
 * Web: quando o foco vai para o formulário, a rolagem em que o rodapé gruda reserva a altura dele embaixo
 * (`scroll-padding-bottom`), então a rolagem que o próprio navegador faz ao focar já para acima da barra. Cobre o que o
 * `useFocoAcimaDoRodape` perde: no grupo de rádios com foco itinerante (`Escolha`) o foco passa pelo grupo e cai na opção
 * dentro do mesmo evento, e a medida dele fica no grupo (28/11, chips das fases em Padrões do acompanhamento).
 * Quando o foco vai para o próprio rodapé não há reserva: os botões ficam dentro da faixa reservada, e tocar em "Salvar"
 * fazia a página descer ~400 px (23/12, Lembretes). A decisão é no `focusout`: o navegador rola antes do `focusin`.
 */
function reservarAlturaNaRolagem(rodape: HTMLElement | null): (() => void) | undefined {
  let rolagem = rodape?.parentElement ?? null;
  while (rolagem && !/(auto|scroll)/.test(getComputedStyle(rolagem).overflowY)) rolagem = rolagem.parentElement;
  if (!rodape || !rolagem) return undefined;
  const alvo = rolagem;
  const antes = alvo.style.scrollPaddingBottom;
  const aoSairOFoco = ({ relatedTarget: destino }: FocusEvent) => {
    const noFormulario = destino instanceof Node && alvo.contains(destino) && !rodape.contains(destino);
    // A barra, o recuo do `sticky` (bottom) e a folga de 8 do foco.
    alvo.style.scrollPaddingBottom = noFormulario ? `${rodape.offsetHeight + espaco(2) + espaco(1)}px` : antes;
  };
  document.addEventListener('focusout', aoSairOFoco);
  return () => {
    document.removeEventListener('focusout', aoSairOFoco);
    alvo.style.scrollPaddingBottom = antes;
  };
}

const estilos = StyleSheet.create({
  rodape: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5), borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
  texto: { flexShrink: 1 },
  // Também quando descem para baixo do texto (celular), ficam à direita, como na `BarraDoEditor`.
  botoes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: espaco(1), marginLeft: 'auto' },
});
