import { Check, Pipette } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { hexDaTag, mesmaCor } from '../dominio/corDaTag';
import type { Retangulo } from '../dominio/selosDaLinhaDeAluno';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, textoSobre } from '../tema/tokens';
import { OpcaoCartao } from './OpcaoCartao';
import { SeletorDeCorPersonalizada } from './SeletorDeCorPersonalizada';
import { sobre } from './sobre';
import { Texto } from './Texto';

/** Pílula da tag: 32 px de altura (como os alvos das bolinhas dela), com a bolinha de 24 ou o conta-gotas. */
const PILULA = 32;
const ICONE = 24;
/** Amostra da grade de cores da Marca: a bolinha de 40 com o anel de seleção em volta (o mesmo desenho do `OpcaoDeAmostra`). */
const AMOSTRA = 40;
const ANEL = 4;

/** O react-native-web não repassa `title`: vai direto no elemento (só na web; reforço do mouse, nunca o único caminho). */
export const comTitulo = (dica: string) => (el: View | null) => {
  if (Platform.OS === 'web' && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', dica);
};

interface Props {
  /**
   * `pilula`: o botão "Personalizada" ao lado das bolinhas da tag (fora do grupo de rádio dela). `amostra`: a última opção da
   * grade de cores da Marca, do tamanho das outras (bolinha de 40 com o nome embaixo), e um `radio` do grupo dela. `cartao`
   * (09/12): uma `OpcaoCartao` na grade da cor de ação de Aparência e preferências, com o hex embaixo do nome quando escolhida.
   */
  forma: 'pilula' | 'amostra' | 'cartao';
  /** A cor atual: o seletor abre nela. */
  cor: string;
  /** A cor atual é personalizada (nenhuma das prontas): o botão mostra a cor e o ✓. */
  escolhida: boolean;
  /** A linha de cores inteira: o seletor abre fora dela (sem ela, fora do botão). */
  area?: RefObject<View | null>;
  /** Gravando outra coisa: não abre (apagado), mas continua focável. */
  parado?: boolean;
  /** Fora de uso de verdade: nem o toque. */
  desabilitado?: boolean;
  /** Na pílula e no cartão com a cor escolhida: o desenho dela (a bolinha como o chip da tag ou a opção a pintam). */
  amostraDaCor?: ReactNode;
  /** Cada mudança no seletor aberto (a prévia ao vivo de quem usa); `null` ao fechar. */
  aoPrever?: (hex: string | null) => void;
  /** "Usar esta cor" com uma cor diferente da atual. */
  aoEscolher: (hex: string) => void;
  /** O bloco "Prévia" dentro do seletor, na cor em edição (`largura`: a útil da caixa). */
  previa: (hex: string, largura: number) => ReactNode;
}

/**
 * "Personalizada" (conta-gotas) das cores da tag e da Marca (09/12: a Marca trocou o campo "Outra cor (#)" por este botão):
 * abre o seletor livre (`SeletorDeCorPersonalizada`) ancorado nele e fora da linha de cores, com a cor atual. Escolhida uma
 * cor personalizada, mostra a cor com o ✓; tocar de novo reabre o seletor nela. Enquanto o seletor está aberto, `aoPrever`
 * recebe a cor em edição (e `null` ao fechar); só "Usar esta cor" chama `aoEscolher` (uma vez). Ao fechar, o foco volta ao botão.
 */
export function BotaoCorPersonalizada({ forma, cor, escolhida, area, parado = false, desabilitado, amostraDaCor, aoPrever, aoEscolher, previa }: Props) {
  const { cores } = useTema();
  const botao = useRef<View>(null);
  // O botão e a linha inteira, medidos na janela: o seletor abre fora dos dois.
  const [aberto, setAberto] = useState<{ ancora: Retangulo; area: Retangulo } | null>(null);
  // Já fechou: uma prévia que chegue depois (o blur do campo HEX no Esc) não volta a pintar a prévia de quem usa.
  const seletorAberto = useRef(false);
  const hex = hexDaTag(cor);
  // Desmontado com o seletor aberto (a grade da Marca remonta ao mudar o número de colunas): a prévia de quem usa volta à cor dele.
  const prever = useRef(aoPrever);
  useEffect(() => { prever.current = aoPrever; });
  useEffect(() => () => { if (seletorAberto.current) prever.current?.(null); }, []);

  const abrir = () => {
    if (parado) return;
    botao.current?.measureInWindow((x, y, w, h) => {
      const ancora = { x, y, w, h };
      const abrirCom = (a: Retangulo) => { seletorAberto.current = true; setAberto({ ancora, area: a }); };
      if (area?.current) area.current.measureInWindow((lx, ly, lw, lh) => abrirCom({ x: lx, y: ly, w: lw, h: lh }));
      else abrirCom(ancora);
    });
  };
  const fechar = () => {
    seletorAberto.current = false;
    setAberto(null);
    aoPrever?.(null);
    // O Modal sai do DOM e o foco cairia no corpo da página: volta ao "Personalizada".
    if (Platform.OS === 'web') setTimeout(() => (botao.current as unknown as HTMLElement | null)?.focus?.(), 0);
  };
  const amostra = forma === 'amostra';
  const rotulo = escolhida ? `Cor personalizada: ${hex}${amostra ? '' : ', escolhida'}` : 'Cor personalizada';
  const guardar = (no: View | null) => { botao.current = no; comTitulo('Escolher qualquer cor')(no); };
  const comum = {
    accessibilityLabel: rotulo,
    'aria-haspopup': 'dialog' as const,
    'aria-expanded': !!aberto,
    'aria-disabled': parado,
    disabled: desabilitado,
    onPress: abrir,
  };

  return (
    <>
      {forma === 'cartao' ? (
        <OpcaoCartao ref={guardar} abreDialogo={{ aberto: !!aberto }} titulo="Personalizada" descricao={escolhida ? hex : 'Qualquer cor'}
          selecionada={escolhida} aoEscolher={abrir}
          amostra={escolhida && amostraDaCor ? amostraDaCor : <View aria-hidden><Pipette size={20} color={cores.texto} strokeWidth={2} /></View>} />
      ) : amostra ? (
        // Rádio do grupo "Cor da marca" (a personalizada é uma das escolhas), que abre o seletor.
        <Pressable ref={guardar} {...comum} accessibilityRole="radio" aria-checked={escolhida} accessibilityState={{ checked: escolhida, expanded: !!aberto, disabled: parado }}
          style={estilos.opcao}>
          {(estado) => (
            <>
              <View style={[estilos.anel, { borderColor: escolhida ? cores.texto : sobre(estado) && !parado ? cores.bordaCampo : 'transparent' }]}>
                <View style={[estilos.amostra, escolhida
                  ? { backgroundColor: cor }
                  : { backgroundColor: cores.superficie2, borderColor: cores.bordaCampo, borderWidth: 1 }]}>
                  {escolhida
                    ? <Check aria-hidden size={20} color={textoSobre(cor)} strokeWidth={3} />
                    : <Pipette aria-hidden size={18} color={cores.texto} strokeWidth={2} />}
                </View>
              </View>
              <Texto aria-hidden numberOfLines={1}
                style={[estilos.nome, estilos.nomeLargo, { color: escolhida ? cores.texto : cores.textoSuave, fontFamily: escolhida ? fontes.semi : fontes.normal }]}>
                Personalizada
              </Texto>
            </>
          )}
        </Pressable>
      ) : (
        <Pressable ref={guardar} {...comum} accessibilityRole="button" accessibilityState={{ expanded: !!aberto, disabled: parado }}
          style={(estado) => [estilos.pilula, {
            borderColor: escolhida ? cores.texto : cores.bordaCampo,
            borderWidth: escolhida ? 2 : 1,
            backgroundColor: sobre(estado) && !parado ? cores.sobre : 'transparent',
            opacity: parado ? 0.5 : 1,
          }]}>
          {escolhida && amostraDaCor ? amostraDaCor : (
            <View aria-hidden style={estilos.icone}><Pipette size={16} color={cores.texto} strokeWidth={2} /></View>
          )}
          <Texto style={[estilos.textoDaPilula, { color: cores.texto }]}>Personalizada</Texto>
        </Pressable>
      )}
      {aberto ? (
        <SeletorDeCorPersonalizada ancora={aberto.ancora} area={aberto.area} cor={cor} previa={previa}
          aoMudar={(c) => { if (seletorAberto.current) aoPrever?.(c); }} aoCancelar={fechar}
          aoAplicar={(c) => { fechar(); if (!mesmaCor(c, cor)) aoEscolher(c); }} />
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  pilula: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), height: PILULA, borderRadius: PILULA / 2, paddingLeft: 3, paddingRight: espaco(1.5) },
  icone: { width: ICONE, height: ICONE, alignItems: 'center', justifyContent: 'center' },
  textoDaPilula: { fontFamily: fontes.medio, fontSize: 13, lineHeight: 18 },
  // As medidas do `OpcaoDeAmostra` (treinador/marca/GradeDeAmostras): a mesma altura das outras opções da grade.
  opcao: { alignItems: 'center', gap: espaco(0.5), minHeight: 44 },
  anel: { width: AMOSTRA + ANEL * 2, height: AMOSTRA + ANEL * 2, borderRadius: AMOSTRA / 2 + ANEL, borderWidth: 2, padding: ANEL - 2, alignItems: 'center', justifyContent: 'center' },
  amostra: { width: AMOSTRA, height: AMOSTRA, borderRadius: AMOSTRA / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  nome: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
  // "Personalizada" mede ~81 px (12 px, semi) e a célula da grade 56 a 64: numa linha só (a altura das outras opções), o rótulo
  // passa um pouco para os lados, centrado (o `maxWidth` desfaz o 100% que o RN-web põe na linha única). A vizinha é sempre
  // "Bronze" (curta) e à direita só há a célula vazia ou a margem.
  nomeLargo: { width: 88, maxWidth: 88 },
});
