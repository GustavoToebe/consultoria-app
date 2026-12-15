import { Flag } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { GradeLida, NotasPorDia } from '../../aluno/atualizacao/LeituraDasRespostas';
import { ImagemDaPergunta } from '../../aluno/atualizacao/ImagemDaPergunta';
import { OpcoesComImagem } from '../../aluno/atualizacao/OpcoesComImagem';
import type { ConteudoQuestionario, FatoDeAtencao, RespostasAtualizacao } from '../../api/tipos';
import { NAO_RESPONDEU, NAO_SE_APLICA, textoDasPerguntas } from '../../dominio/atualizacaoQuestionario';
import { escalaDaNota } from '../../dominio/questionario';
import { avaliarRespostas } from '../../dominio/respostasAtualizacao';
import {
  cartoesDaSecao, colunasDasRespostas, linhasDosCartoes, segmentosDaNota, VAO_DOS_CARTOES, type CartaoDeResposta,
} from '../../dominio/respostasDaRevisao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO, RAIO } from '../../tema/tokens';
import { CabecalhoDeGrupo } from '../../ui/CabecalhoDeGrupo';
import { Cartao } from '../../ui/Cartao';
import { comDica } from '../../ui/LinhaDaLista';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Texto } from '../../ui/Texto';
import { TextoFormatado } from '../../ui/TextoFormatado';

/** A seção "Fotos" do Resumo do período: o "Ver nas fotos ↑" das respostas rola até ela. */
export const ALVO_DAS_FOTOS = 'revisao:fotos';

/**
 * As respostas na revisão do treinador (`docs/planos/atualizacoes-pontos-de-atencao.md`, lote 2; regras em
 * `dominio/respostasDaRevisao`): uma seção por cartão, com a contagem num selo ao lado do título, e as perguntas em cartões
 * numa grade de 1 (estreito) a 4 colunas, sem buraco na última linha. A resposta que disparou ponto de atenção tem a borda e
 * a bandeira de atenção; "Não se aplica" e "Não respondeu" ficam apagados, no fim. As fotos ficam só no Resumo: aqui a
 * pergunta de fotos é um link "Ver nas fotos ↑". A leitura do aluno continua a `LeituraDasRespostas`.
 */
export function RespostasDaRevisao({ modelo, respostas, dataAtualizacao, atencao, esticarUltimo }: {
  modelo: ConteudoQuestionario; respostas: RespostasAtualizacao; dataAtualizacao?: string | null;
  /** Os fatos do envio, só quando a pessoa vê os pontos (`pontosDeAtencaoVisiveis`). */
  atencao: readonly FatoDeAtencao[];
  esticarUltimo?: boolean;
}) {
  const { escondidas, secoesEscondidas } = avaliarRespostas(modelo, respostas, true);
  return <>
    {modelo.secoes.map((secao, si) => {
      const escondida = secoesEscondidas.has(si);
      return <Cartao key={secao.uid ?? `${si}:${secao.titulo}`} style={esticarUltimo && si === modelo.secoes.length - 1 ? estilos.esticar : undefined}
        cabecalho={<CabecalhoDeGrupo titulo={secao.titulo} selo={escondida ? undefined : { texto: textoDasPerguntas(secao.perguntas), tipo: 'neutro' }} />}>
        {escondida ? <Texto variante="suave">Seção que não se aplica, pelas respostas anteriores.</Texto> : <>
          <TextoFormatado texto={secao.descricao} />
          <GradeDeRespostas cartoes={cartoesDaSecao(secao, respostas, escondidas, dataAtualizacao, atencao)} respostas={respostas} />
        </>}
      </Cartao>;
    })}
  </>;
}

function GradeDeRespostas({ cartoes, respostas }: { cartoes: CartaoDeResposta[]; respostas: RespostasAtualizacao }) {
  const [largura, setLargura] = useState(0);
  const linhas = linhasDosCartoes(cartoes, colunasDasRespostas(largura));
  return <View testID="grade-de-respostas" style={estilos.grade} onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}>
    {linhas.map((linha) => <View key={linha[0].p.id} style={estilos.linha}>
      {linha.map((c) => <CartaoDaResposta key={c.p.id} c={c} respostas={respostas} />)}
    </View>)}
  </View>;
}

function CartaoDaResposta({ c, respostas }: { c: CartaoDeResposta; respostas: RespostasAtualizacao }) {
  const { cores } = useTema();
  const borda = c.atencao ? cores.atencao : cores.divisor;
  return <View testID="cartao-de-resposta" role="group" aria-label={c.p.rotulo}
    style={[estilos.cartao, { backgroundColor: cores.superficie2, borderColor: borda, borderWidth: c.atencao ? 2 : 1 }]}>
    <View style={estilos.pergunta}>
      {c.atencao ? <Flag size={14} color={cores.atencao} strokeWidth={2.25} aria-label="Ponto de atenção" style={estilos.bandeira} /> : null}
      <View ref={comDica(c.p.rotulo)} style={estilos.textoDaPergunta}><Texto variante="pequeno" numberOfLines={2}>{c.p.rotulo}</Texto></View>
    </View>
    <Resposta c={c} valor={respostas[c.p.id] ?? null} />
  </View>;
}

function Resposta({ c, valor }: { c: CartaoDeResposta; valor: RespostasAtualizacao[string] | null }) {
  const { cores } = useTema();
  const { rolarAte } = useRolagem();
  const lida = c.lida;
  if (!lida) return <Texto variante="suave">{NAO_SE_APLICA}</Texto>;
  switch (lida.forma) {
    case 'vazia': return <Texto variante="suave">{NAO_RESPONDEU}</Texto>;
    case 'desconhecida': return <Texto variante="suave">Atualize o app para ver esta resposta.</Texto>;
    case 'texto': return c.largo
      ? <Texto style={estilos.textoCorrido}>{lida.texto}</Texto>
      : <Texto cor={cores.texto} style={[estilos.destaque, lida.numerico ? estilos.tabular : null]}>{lida.texto}</Texto>;
    case 'nota': return <EscalaDaNota valor={typeof valor === 'number' ? valor : null} texto={lida.nota} escala={escalaDaNota(c.p)} legenda={lida.escala} />;
    case 'simNao': return <Texto cor={cores.texto} style={estilos.destaque}>{lida.texto}</Texto>;
    case 'notasPorDia': return <NotasPorDia dias={lida.dias} />;
    case 'grade': return <GradeLida linhas={lida.linhas} />;
    case 'itens': return <View style={estilos.itens}>
      {lida.itens.map((i) => <View key={i.id} style={estilos.item}>
        <Texto cor={cores.texto} style={estilos.textoCorrido}>{i.nome}</Texto>
        {i.motivo ? <Texto variante="suave" style={estilos.textoCorrido}>{`${lida.rotuloDoMotivo} ${i.motivo}`}</Texto> : null}
      </View>)}
    </View>;
    case 'opcoesComImagem': return <OpcoesComImagem p={c.p} valor={valor} />;
    case 'fotos': return <Pressable accessibilityRole="link" accessibilityLabel={`Ver as fotos de ${c.p.rotulo} no Resumo do período`}
      onPress={() => rolarAte([ALVO_DAS_FOTOS])} style={estilos.link}>
      <Texto style={[estilos.textoDoLink, { color: cores.texto }]}>Ver nas fotos ↑</Texto>
    </Pressable>;
    case 'informativo': return <>
      <TextoFormatado texto={c.p.texto} />
      {c.p.imagemId ? <ImagemDaPergunta id={c.p.imagemId} descricao={`Imagem da pergunta: ${c.p.rotulo}`} /> : null}
    </>;
    default: {
      const semCaso: never = lida;
      return semCaso;
    }
  }
}

/** A nota grande e a barrinha de 10 segmentos (vermelho ao verde pela posição na escala); o leitor de tela ouve só a nota. */
export function EscalaDaNota({ valor, texto, escala, legenda }: { valor: number | null; texto: string; escala: { min: number; max: number }; legenda?: string | null }) {
  const { cores } = useTema();
  const segmentos = valor === null ? null : segmentosDaNota(valor, escala.min, escala.max);
  return <View style={estilos.escala}>
    <Texto cor={cores.texto} style={[estilos.notaGrande, estilos.tabular]}>{texto}</Texto>
    {segmentos ? <View testID="barra-da-nota" aria-hidden style={estilos.barra}>
      {segmentos.tons.map((tom, i) => <View key={i} style={[estilos.segmento, { backgroundColor: i < segmentos.acesos ? cores[tom] : cores.superficie3 }]} />)}
    </View> : null}
    {legenda ? <Texto variante="pequeno">{legenda}</Texto> : null}
  </View>;
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  grade: { gap: VAO_DOS_CARTOES },
  linha: { flexDirection: 'row', gap: VAO_DOS_CARTOES, alignItems: 'stretch' },
  cartao: { flex: 1, flexBasis: 0, minWidth: 0, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(0.75) },
  pergunta: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.5) },
  bandeira: { marginTop: 2 },
  textoDaPergunta: { flexShrink: 1, minWidth: 0 },
  // A resposta em destaque; números na fonte do app com algarismos tabulares (não a mono).
  destaque: { fontFamily: fontes.semi, fontSize: 17, lineHeight: 24 },
  tabular: { fontVariant: ['tabular-nums'] },
  textoCorrido: { maxWidth: LARGURA_TEXTO_CORRIDO },
  itens: { gap: espaco(1) },
  item: { gap: espaco(0.25) },
  link: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  textoDoLink: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
  escala: { gap: espaco(0.5) },
  notaGrande: { fontFamily: fontes.semi, fontSize: 24, lineHeight: 30 },
  barra: { flexDirection: 'row', gap: 2, maxWidth: 220 },
  segmento: { flex: 1, height: 6, borderRadius: 2 },
});
