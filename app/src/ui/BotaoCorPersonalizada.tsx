import { Pipette } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { hexDaTag, mesmaCor } from '../dominio/corDaTag';
import type { Retangulo } from '../dominio/selosDaLinhaDeAluno';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { OpcaoCartao } from './OpcaoCartao';
import { SeletorDeCorPersonalizada } from './SeletorDeCorPersonalizada';
import { sobre } from './sobre';
import { Texto } from './Texto';

/** Pílula da tag: 32 px de altura (como os alvos das bolinhas dela), com a bolinha de 24 ou o conta-gotas. */
const PILULA = 32;
const ICONE = 24;
/** O react-native-web não repassa `title`: vai direto no elemento (só na web; reforço do mouse, nunca o único caminho). */
export const comTitulo = (dica: string) => (el: View | null) => {
  if (Platform.OS === 'web' && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', dica);
};

interface Props {
  /**
   * `pilula`: o botão "Personalizada" ao lado das bolinhas da tag (fora do grupo de rádio dela). `cartao` (09/12): uma
   * `OpcaoCartao` (um `radio` do grupo de quem usa), com o hex embaixo do nome quando escolhida: a última das cores de ação de
   * Aparência e preferências e, na Marca (11/12), a opção na largura toda embaixo das doze cores prontas.
   */
  forma: 'pilula' | 'cartao';
  /** Só no `cartao`: a disposição do `OpcaoCartao` (a amostra em cima do nome na linha das cinco cores de ação). */
  disposicao?: 'linha' | 'coluna';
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
export function BotaoCorPersonalizada({ forma, disposicao, cor, escolhida, area, parado = false, desabilitado, amostraDaCor, aoPrever, aoEscolher, previa }: Props) {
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
  const rotulo = escolhida ? `Cor personalizada: ${hex}, escolhida` : 'Cor personalizada';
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
        <OpcaoCartao ref={guardar} abreDialogo={{ aberto: !!aberto }}
          // Em coluna a célula pode ter ~60 px úteis: o hífen opcional deixa "Persona-lizada" quebrar em duas linhas sem cortar.
          titulo={disposicao === 'coluna' ? 'Persona\u00ADlizada' : 'Personalizada'} descricao={escolhida ? hex : 'Qualquer cor'}
          selecionada={escolhida} aoEscolher={abrir} disposicao={disposicao}
          amostra={escolhida && amostraDaCor ? amostraDaCor : <View aria-hidden><Pipette size={20} color={cores.texto} strokeWidth={2} /></View>} />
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
});
