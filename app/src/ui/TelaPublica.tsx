import type { ReactNode, Ref } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Marca } from '../api/tipos';
import { NOME_DO_PRODUTO } from '../dominio/produto';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, textoSobre } from '../tema/tokens';
import { Chapeu, medidasDoChapeu, useFestaDeHoje } from './EnfeitesDaFesta';
import { coresDoDesabilitado, visualDoInativo } from './desabilitado';
import { FundoDaEntrada } from './FundoDaEntrada';
import { IconeDoProduto } from './MarcaDoProduto';
import { MarcaTitulo } from './MarcaTitulo';
import { Tela } from './Tela';
import { Texto } from './Texto';

/** Largura única das telas públicas (antes 440, 480 ou 560 conforme a tela). */
export const LARGURA_PUBLICA = 440;


/**
 * Casca única das telas públicas (Entrar, cadastro, convites, senha, inscrição): coluna de 440 px no meio da tela em
 * janela alta, o topo com o símbolo e o nome do produto (ou a marca da consultoria, quando a tela já a conhece) e o
 * título da tela, que é o h1. Antes cada tela tinha largura e margens próprias e o Entrar não dizia que app era.
 */
export function TelaPublica({ antes, titulo, subtitulo, marca, comFundo, semFesta, refDoTitulo, largura = LARGURA_PUBLICA, children }: {
  /** Acima da marca: o "Voltar" de quem chegou por outra página. */
  antes?: ReactNode;
  titulo: string;
  subtitulo?: string;
  /** Marca da consultoria (convite, inscrição); sem ela, o símbolo e o nome do produto. */
  marca?: Marca | null;
  /** Papel de parede das telas de entrada (Entrar, convites, esqueci/redefinir senha), com a cor da marca quando houver. */
  comFundo?: boolean;
  /** Sem o chapéu do Natal e do Ano Novo no símbolo (acesso bloqueado); os outros enfeites só vêm com o `comFundo`. */
  semFesta?: boolean;
  /** Para levar o foco ao título quando a tela troca sem navegar. */
  refDoTitulo?: Ref<View>;
  /** Só as páginas dos termos (coluna de leitura de 720) e o fim do teste com os planos (880); as demais ficam nos 440. */
  largura?: number;
  children: ReactNode;
}) {
  const { height } = useWindowDimensions();
  const centrado = height >= 700;
  return (
    <Tela largura={largura} centrado={centrado} decoracao={comFundo ? <FundoDaEntrada corDeDestaque={marca?.corPrimaria} /> : undefined}>
      {antes}
      <View style={[estilos.topo, !centrado && estilos.topoAlto]}>
        {marca ? <MarcaTitulo marca={marca} tamanho="grande" /> : <TopoDoProduto semFesta={semFesta} />}
        <View ref={refDoTitulo} tabIndex={refDoTitulo ? -1 : undefined} style={estilos.titulos}>
          <Texto variante="titulo" nivel={1}>{titulo}</Texto>
          {subtitulo ? <Texto variante="suave">{subtitulo}</Texto> : null}
        </View>
      </View>
      {children}
    </Tela>
  );
}

/** Símbolo e nome do produto. A marca de cada consultoria só aparece depois do login. */
export function TopoDoProduto({ semFesta }: { semFesta?: boolean }) {
  const { modo } = useTema();
  const festaDeHoje = useFestaDeHoje();
  const festa = semFesta ? null : festaDeHoje;
  return (
    <View style={estilos.produto} accessibilityRole="image" accessibilityLabel={NOME_DO_PRODUTO}>
      <View>
        <IconeDoProduto tamanho={36} />
        {festa ? <View testID="chapeu-da-festa" aria-hidden style={[estilos.chapeu, medidasDoChapeu(34), estilos.noAltoDoIcone]}><Chapeu festa={festa} modo={modo} simbolo={34} /></View> : null}
      </View>
      <Texto style={estilos.nomeDoProduto} accessible={false}>{NOME_DO_PRODUTO}</Texto>
    </View>
  );
}

/**
 * Ação principal das telas públicas. Sem consultoria conhecida não há cor de marca (o tema usa um cinza neutro, que no
 * escuro parecia botão desabilitado): o botão usa a seleção invertida (fundo na cor do texto, letra na do fundo). Na
 * inscrição, `cor` é a cor da consultoria. O `Botao` comum não recebe cor; quando o tema tiver uma marca neutra de alto
 * contraste, este volta a ser o `Botao` primário.
 */
export function BotaoPublico({ rotulo, aoTocar, href, carregando, desabilitado, motivo, cor }: {
  rotulo: string;
  aoTocar?: () => void;
  /**
   * Endereço externo: vira `<a target="_blank">` de verdade (web). O navegador de dentro do Instagram pode barrar o `window.open` do
   * `abrirLinkExterno`, e o link funciona. No celular nativo e no Desktop, use `aoTocar`.
   */
  href?: string;
  carregando?: boolean;
  desabilitado?: boolean;
  /** Por que está desabilitado; aparece abaixo do botão e vai para o leitor de tela. */
  motivo?: string;
  cor?: string | null;
}) {
  const { cores } = useTema();
  const inativo = !!desabilitado || !!carregando;
  const cinza = coresDoDesabilitado(cores);
  const visual = visualDoInativo(desabilitado, carregando);
  const fundo = visual.cinza ? cinza.fundo : cor ?? cores.texto;
  const letra = visual.cinza ? cinza.texto : cor ? textoSobre(cor) : cores.fundo;
  const explicacao = desabilitado && !carregando && motivo ? motivo : undefined;
  return (
    <View style={estilos.comMotivo}>
      <Pressable accessibilityRole={href ? 'link' : 'button'} accessibilityLabel={rotulo}
        {...(href ? { href, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } } as object : null)} accessibilityHint={explicacao}
        accessibilityState={{ disabled: inativo, busy: !!carregando }} disabled={inativo} onPress={aoTocar}
        style={({ pressed }) => [estilos.botao, { backgroundColor: fundo, borderColor: visual.cinza ? cinza.borda : fundo, opacity: visual.apagado ? 0.5 : pressed && !inativo ? 0.85 : 1 }]}>
        {carregando ? <ActivityIndicator size="small" color={letra} /> : null}
        <Texto numberOfLines={2} style={[estilos.rotulo, { color: letra }]}>{rotulo}</Texto>
      </Pressable>
      {explicacao ? <Texto variante="pequeno" style={estilos.motivo}>{explicacao}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  topo: { gap: espaco(2) },
  topoAlto: { marginTop: espaco(4) },
  titulos: { gap: espaco(0.5) },
  produto: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  chapeu: { position: 'absolute', pointerEvents: 'none' },
  noAltoDoIcone: { marginTop: 4, marginLeft: 1 },
  nomeDoProduto: { fontFamily: fontes.negrito, fontSize: 18 },
  comMotivo: { alignSelf: 'stretch', gap: espaco(0.5) },
  botao: { minHeight: ALVO_TOQUE, borderRadius: RAIO, borderWidth: 1, paddingHorizontal: espaco(2), paddingVertical: espaco(0.75), flexDirection: 'row', gap: espaco(1), alignItems: 'center', justifyContent: 'center' },
  rotulo: { fontFamily: fontes.semi, fontSize: 15, textAlign: 'center', flexShrink: 1 },
  motivo: { textAlign: 'center' },
});
