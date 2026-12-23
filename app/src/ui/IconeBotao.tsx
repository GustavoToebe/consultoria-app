import type { LucideIcon } from 'lucide-react-native';
import { createContext, useContext, useId, useRef } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, RAIO_CONTROLE } from '../tema/tokens';
import { DicaEscura, useDicaDePassar } from './Balao';
import { sobre } from './sobre';
import { Texto } from './Texto';

/** O `Campo` avisa que o botão está dentro da borda dele: o desenho recua 4 px, e o realce não cobre a borda (22/12). */
export const DentroDoCampo = createContext(false);

interface Props {
  Icone: LucideIcon;
  /** Obrigatório: o leitor de tela lê este texto. */
  rotulo: string;
  aoTocar: () => void;
  cor?: string;
  desabilitado?: boolean;
  /** Por que está desabilitado: vai no `accessibilityHint` (o texto visível fica com quem usa, perto do botão). Só com `desabilitado`. */
  motivo?: string;
  /** Ícone menor (16 px, desenho de 32 px, também com `moldura`) em linhas apertadas; o alvo continua com 44 px. */
  compacto?: boolean;
  /**
   * Com moldura (borda fina e fundo da superfície), como os botões da faixa do exercício e da série no editor de
   * treino (protótipo de 30/10): mostra que é botão mesmo sobre a faixa cinza. Desenho de 40 px dentro do alvo de 44.
   */
  moldura?: boolean;
  /**
   * Dica curta do botão habilitado ("Abrir na ficha", "Abrir WhatsApp"), só na web: abre com o mouse em cima e no foco,
   * o Esc a dispensa sem tirar o foco; o texto é a descrição acessível (`aria-describedby`). O toque faz a ação, não abre a
   * dica; o botão continua no Tab e sem `aria-disabled`. No celular vai no `accessibilityHint`.
   */
  dica?: string;
  /** Botão que mostra e esconde uma parte da tela: aberto ou fechado para o leitor de tela (`aria-expanded`). */
  expandido?: boolean;
}

/**
 * Ícone linear (lucide, 20 px) com alvo de toque de 44 px. O alvo é a caixa de fora, sempre 44×44 (C2 da auditoria de
 * 03/11: o `hitSlop` não vale no react-native-web); o desenho (moldura de 40 ou compacto de 32) fica centrado dentro dela.
 */
export function IconeBotao({ Icone, rotulo, aoTocar, cor, desabilitado, motivo, compacto, moldura, dica, expandido }: Props) {
  const { cores } = useTema();
  const noCampo = useContext(DentroDoCampo);
  const web = Platform.OS === 'web';
  const comDica = web && !!dica && !desabilitado;
  const passar = useDicaDePassar(comDica);
  const id = useId();
  const botao = useRef<View>(null);
  const alvo = (
    <Pressable
      ref={botao}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityHint={desabilitado ? motivo : web ? undefined : dica}
      aria-describedby={comDica ? id : undefined}
      {...(comDica ? { dataSet: { dica: 'passar' } } as object : null)}
      onHoverIn={comDica ? passar.entrar : undefined}
      onHoverOut={comDica ? passar.sair : undefined}
      onFocus={comDica ? passar.focar : undefined}
      onBlur={comDica ? passar.desfocar : undefined}
      accessibilityState={{ disabled: !!desabilitado }}
      aria-expanded={expandido}
      disabled={desabilitado}
      onPress={aoTocar}
      style={estilos.alvo}>
      {(estado) => (
        <View
          /* `compacto` por último: com `moldura` (linha da `ListaDeDados`) o desenho fica com 32, não 40. */
          style={[estilos.desenho, noCampo && estilos.noCampo, moldura && [estilos.moldura, { borderColor: cores.bordaCampo }], compacto && estilos.compacto,
            { backgroundColor: sobre(estado) && !desabilitado ? cores.sobreNaFaixa : moldura ? cores.superficie : 'transparent' }]}>
          <Icone size={compacto ? 16 : 20} color={desabilitado ? cores.textoSuave : cor ?? cores.texto} strokeWidth={2} />
        </View>
      )}
    </Pressable>
  );
  if (!comDica || !dica) return alvo;
  return (
    <>
      {alvo}
      <View id={id} style={estilos.oculto}><Texto>{dica}</Texto></View>
      {passar.aberta ? <DicaEscura ancora={botao} texto={dica} alinhar="centro" aoEntrar={passar.ficar} aoSair={passar.sair} /> : null}
    </>
  );
}

const estilos = StyleSheet.create({
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  desenho: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  compacto: { width: 32, height: 32 },
  noCampo: { width: ALVO_TOQUE - 8, height: ALVO_TOQUE - 8, borderRadius: RAIO_CONTROLE - 4 },
  moldura: { width: 40, height: 40, borderWidth: 1 },
  oculto: { display: 'none' },
});
