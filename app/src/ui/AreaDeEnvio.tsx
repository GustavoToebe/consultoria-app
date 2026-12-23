import type { LucideIcon } from 'lucide-react-native';
import { CircleAlert } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_LATERAL, RAIO } from '../tema/tokens';
import { Botao } from './Botao';
import { LinhaDeAcoes } from './LinhaDeAcoes';
import { sobre } from './sobre';
import { Texto } from './Texto';
import { useSoltarArquivos } from './useSoltarArquivos';

const WEB = Platform.OS === 'web';

/** Um arquivo que não entrou. Sem `nome` quando o motivo já o diz ou vale para a escolha toda ("Só 3 couberam"). */
export interface ErroDoEnvio { nome?: string | null; motivo: string }

interface Props {
  Icone: LucideIcon;
  /** O que se envia, com artigo ("o arquivo", "as fotos"): o título é "Arraste … aqui" e, no celular, "Escolha …". */
  oQue: string;
  /** Texto do botão: "Escolher arquivo". */
  botao: string;
  /** Formatos e limite reais de cada envio, vindos da regra de quem usa. */
  formatos: string;
  limite: string;
  /** Aceita vários de uma vez. Sem isto, soltar mais de um é recusado aqui mesmo. */
  varios?: boolean;
  aoEscolher: () => void;
  /** Só na web. */
  aoSoltar: (arquivos: File[]) => void;
  carregando?: boolean;
  /** Clicar e soltar não fazem nada; o `motivo` fica sob o botão. */
  desabilitada?: boolean;
  motivo?: string;
  erros?: readonly ErroDoEnvio[];
  /** Outras entradas ao lado do botão ("Colar texto", "Câmera"). */
  acoes?: ReactNode;
  /** Embaixo dos formatos (avisos). */
  children?: ReactNode;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * A área de enviar arquivo do app (23/12, `docs/planos/area-de-envio.md`): ícone, título, botão e formatos, um embaixo do outro. A
 * área inteira é clicável e, na web, aceita soltar; o teclado e o leitor de tela usam o botão, um alvo só. O que não entrou
 * aparece dentro dela. Não lê arquivo nem fala com a API: só chama de volta.
 */
export function AreaDeEnvio({ Icone, oQue, botao, formatos, limite, varios = false, aoEscolher, aoSoltar, carregando = false, desabilitada = false, motivo, erros = [], acoes, children, testID = 'area-de-envio', style }: Props) {
  const { cores } = useTema();
  const { width } = useWindowDimensions();
  const area = useRef<View>(null);
  const [demais, setDemais] = useState(false);
  const travada = desabilitada || carregando;
  const porCima = useSoltarArquivos(area, (arquivos) => {
    const sobrou = !varios && arquivos.length > 1;
    setDemais(sobrou);
    if (!sobrou) aoSoltar(arquivos);
  }, travada);
  const escolher = () => { setDemais(false); aoEscolher(); };
  const comArrastar = WEB && width >= LARGURA_MENU_LATERAL;
  return (
    <Pressable ref={area} collapsable={false} testID={testID} accessible={false} tabIndex={-1} disabled={travada} onPress={escolher}
      style={(estado) => [estilos.area, {
        borderColor: porCima ? cores.acao : cores.bordaCampo,
        backgroundColor: porCima ? cores.acaoSuave : sobre(estado) && !travada ? cores.sobre : cores.superficie2,
      }, style]}>
      <Icone size={28} color={porCima ? cores.acao : cores.textoSuave} strokeWidth={1.75} aria-hidden />
      <Texto variante="bloco" cor={porCima ? cores.acao : cores.texto} style={estilos.centro} aria-live="polite">
        {porCima ? 'Solte aqui' : comArrastar ? `Arraste ${oQue} aqui` : `Escolha ${oQue}`}
      </Texto>
      <LinhaDeAcoes style={estilos.botoes}>
        <Botao rotulo={botao} Icone={Icone} carregando={carregando} desabilitado={desabilitada} motivo={motivo} aoTocar={escolher} />
        {acoes}
      </LinhaDeAcoes>
      <ErrosDoEnvio erros={demais ? [{ motivo: 'Solte um arquivo por vez.' }] : erros} />
      <Texto variante="pequeno" numerico style={estilos.centro}>{`${formatos} · ${limite}`}</Texto>
      {children}
    </Pressable>
  );
}

/** Os arquivos que não entraram, um por linha: o nome e o motivo. Fora da área só quando ela já deu lugar ao que foi escolhido. */
export function ErrosDoEnvio({ erros }: { erros: readonly ErroDoEnvio[] }) {
  const { cores } = useTema();
  if (erros.length === 0) return null;
  return (
    <View role="alert" accessibilityLiveRegion="polite" style={estilos.erros}>
      {erros.map((e, i) => (
        <View key={i} style={estilos.erro}>
          <View aria-hidden style={estilos.iconeDoErro}><CircleAlert size={14} color={cores.perigo} strokeWidth={2.5} /></View>
          <View style={estilos.textoDoErro}>
            {e.nome ? <Texto variante="pequeno" cor={cores.perigo} numberOfLines={2} style={estilos.nome}>{e.nome}</Texto> : null}
            <Texto variante="pequeno" cor={cores.perigo}>{e.motivo}</Texto>
          </View>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  area: {
    minHeight: 200, borderWidth: 2, borderStyle: 'dashed', borderRadius: RAIO,
    alignItems: 'center', justifyContent: 'center', gap: espaco(1.5), paddingVertical: espaco(3), paddingHorizontal: espaco(1.5),
  },
  centro: { textAlign: 'center' },
  // Empilhados no celular, os botões ficam no eixo da área, como o texto.
  botoes: { justifyContent: 'center' },
  erros: { gap: espaco(1), maxWidth: '100%' },
  erro: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.75) },
  iconeDoErro: { paddingTop: 2 },
  textoDoErro: { flexShrink: 1, minWidth: 0 },
  nome: { fontFamily: fontes.semi },
});
