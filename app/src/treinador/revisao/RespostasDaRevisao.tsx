import { Flag, ImagePlus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { GradeLida } from '../../aluno/atualizacao/LeituraDasRespostas';
import { ImagemDaPergunta } from '../../aluno/atualizacao/ImagemDaPergunta';
import { OpcoesComImagem } from '../../aluno/atualizacao/OpcoesComImagem';
import type { ConteudoQuestionario, FatoDeAtencao, RespostasAtualizacao } from '../../api/tipos';
import { NAO_RESPONDEU, NAO_SE_APLICA, textoDasPerguntas } from '../../dominio/atualizacaoQuestionario';
import { respostasParaOPost, type RespostaParaOPost } from '../../dominio/feedbackEmPost';
import { escalaDaNota } from '../../dominio/questionario';
import { avaliarRespostas } from '../../dominio/respostasAtualizacao';
import {
  cartoesDaSecao, colunasDasRespostas, graficoDosDias, linhasDosCartoes, segmentosDaNota, VAO_DOS_CARTOES, type CartaoDeResposta,
} from '../../dominio/respostasDaRevisao';
import { useTema } from '../../tema/TemaProvider';
import { numeroParaTela } from '../../dominio/formatos';
import { pesoComCasas } from '../../dominio/variacaoDoPeso';
import { espaco, fontes, LARGURA_TEXTO_CORRIDO, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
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
export function RespostasDaRevisao({ modelo, respostas, dataAtualizacao, atencao, esticarUltimo, aoUsarEmPost, semAutorizacao }: {
  modelo: ConteudoQuestionario; respostas: RespostasAtualizacao; dataAtualizacao?: string | null;
  /** Os fatos do envio, só quando a pessoa vê os pontos (`pontosDeAtencaoVisiveis`). */
  atencao: readonly FatoDeAtencao[];
  esticarUltimo?: boolean;
  /** Leva o que o aluno escreveu para um post (`dominio/feedbackEmPost`); ausente para quem não edita posts e sem a autorização do aluno. */
  aoUsarEmPost?: (escolha: { disponiveis: RespostaParaOPost[]; escolhida: string }) => void;
  /** Quem edita posts sabe o que falta; a API não diz qual das condições é. */
  semAutorizacao?: boolean;
}) {
  const { escondidas, secoesEscondidas } = avaliarRespostas(modelo, respostas, true);
  const cartoes = modelo.secoes.map((secao, si) => (secoesEscondidas.has(si) ? [] : cartoesDaSecao(secao, respostas, escondidas, dataAtualizacao, atencao)));
  const disponiveis = aoUsarEmPost || semAutorizacao ? respostasParaOPost(cartoes.flat()) : [];
  const usar = (escolhida: string) => (aoUsarEmPost && disponiveis.some((r) => r.id === escolhida) ? () => aoUsarEmPost({ disponiveis, escolhida }) : undefined);
  return <>
    {modelo.secoes.map((secao, si) => {
      const escondida = secoesEscondidas.has(si);
      return <Cartao key={secao.uid ?? `${si}:${secao.titulo}`} style={esticarUltimo && si === modelo.secoes.length - 1 ? estilos.esticar : undefined}
        cabecalho={<CabecalhoDeGrupo titulo={secao.titulo} selo={escondida ? undefined : { texto: textoDasPerguntas(secao.perguntas), tipo: 'neutro' }} />}>
        {escondida ? <Texto variante="suave">Seção que não se aplica, pelas respostas anteriores.</Texto> : <>
          <TextoFormatado texto={secao.descricao} />
          <GradeDeRespostas cartoes={cartoes[si]} respostas={respostas} usarEmPost={usar} />
        </>}
      </Cartao>;
    })}
    {semAutorizacao && disponiveis.length ? <Texto variante="suave" style={estilos.textoCorrido}>{SEM_AUTORIZACAO}</Texto> : null}
  </>;
}

const SEM_AUTORIZACAO = 'Para usar estas respostas em um post, o aluno precisa ter 18 anos ou mais pela data de nascimento do cadastro, estar com o acesso ativo e autorizar no app dele, em Conta\u00a0› Privacidade\u00a0› Uso do que você escreve.';

type UsarEmPost = (perguntaId: string) => (() => void) | undefined;

function GradeDeRespostas({ cartoes, respostas, usarEmPost }: { cartoes: CartaoDeResposta[]; respostas: RespostasAtualizacao; usarEmPost: UsarEmPost }) {
  const [largura, setLargura] = useState(0);
  const linhas = linhasDosCartoes(cartoes, colunasDasRespostas(largura));
  return <View testID="grade-de-respostas" style={estilos.grade} onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}>
    {linhas.map((linha) => <View key={linha[0].p.id} style={estilos.linha}>
      {linha.map((c) => <CartaoDaResposta key={c.p.id} c={c} respostas={respostas} aoUsarEmPost={usarEmPost(c.p.id)} />)}
    </View>)}
  </View>;
}

function CartaoDaResposta({ c, respostas, aoUsarEmPost }: { c: CartaoDeResposta; respostas: RespostasAtualizacao; aoUsarEmPost?: () => void }) {
  const { cores } = useTema();
  const borda = c.atencao ? cores.atencao : cores.divisor;
  // O feedback livre longo é o que o treinador mais lê: fundo do cartão (mais claro que o poço) e a barrinha à esquerda.
  return <View testID="cartao-de-resposta" role="group" aria-label={c.p.rotulo}
    style={[estilos.cartao, { backgroundColor: c.longo ? cores.superficie : cores.superficie2, borderColor: borda, borderWidth: c.atencao ? 2 : 1 },
      c.longo && !c.atencao ? { borderLeftWidth: 4, borderLeftColor: cores.bordaCampo } : null]}>
    <View style={estilos.pergunta}>
      {c.atencao ? <Flag size={14} color={cores.atencao} strokeWidth={2.25} aria-label="Ponto de atenção" style={estilos.bandeira} /> : null}
      <View ref={comDica(c.p.rotulo)} style={estilos.textoDaPergunta}><Texto variante="pequeno" numberOfLines={2}>{c.p.rotulo}</Texto></View>
    </View>
    <Resposta c={c} valor={respostas[c.p.id] ?? null} />
    {aoUsarEmPost ? <Botao rotulo="Usar em um post" rotuloAcessivel={`Usar em um post: ${c.p.rotulo}`} Icone={ImagePlus} tipo="secundario" tamanho="pequeno" style={estilos.usar} aoTocar={aoUsarEmPost} /> : null}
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
    case 'texto': return c.longo
      ? <Texto cor={cores.texto} style={[estilos.textoCorrido, estilos.leitura]}>{lida.texto}</Texto>
      // O peso com uma casa, como no Resumo e no "O que mudou" ("80,0 kg"); a leitura do aluno fica como era.
      : <Texto cor={cores.texto} style={[estilos.destaque, lida.numerico ? estilos.tabular : null]}>{c.p.tipo === 'PESO' && typeof valor === 'number' ? `${pesoComCasas(valor)} kg` : lida.texto}</Texto>;
    case 'nota': return <EscalaDaNota valor={typeof valor === 'number' ? valor : null} texto={lida.nota} escala={escalaDaNota(c.p)} legenda={lida.escala} />;
    case 'simNao': return <Texto cor={cores.texto} style={estilos.destaque}>{lida.texto}</Texto>;
    case 'notasPorDia': return <GraficoDosDias dias={c.p.dias ?? []} valor={valor} />;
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

/**
 * Notas por dia (0 a 10) num gráfico de colunas: a altura pela nota e a cor pela escala (a mesma da barrinha), o número em
 * cima e "Dia N" embaixo; o dia sem resposta é uma coluna vazia tracejada com "—". Ao lado, a média dos dias respondidos. O
 * leitor de tela ouve a lista dos dias (o gráfico é decorativo).
 */
export function GraficoDosDias({ dias, valor }: { dias: readonly number[]; valor: unknown }) {
  const { cores } = useTema();
  const g = graficoDosDias(dias, valor);
  const media = g.media === null ? 'média —' : `média ${g.media.toFixed(1).replace('.', ',')}`;
  const resumo = `${media} · ${g.respondidos} de ${g.colunas.length} ${g.colunas.length === 1 ? 'dia' : 'dias'}`;
  const lido = g.colunas.map((c) => `Dia ${c.dia}: ${c.nota === null ? 'sem resposta' : numeroParaTela(c.nota, 0)}`).join(', ');
  return <View testID="grafico-dos-dias" style={estilos.dias} accessible accessibilityLabel={`${lido}. ${resumo}.`}>
    <View style={estilos.colunas} aria-hidden>
      {g.colunas.map((c) => <View key={c.dia} testID="coluna-do-dia" style={estilos.colunaDoDia}>
        <Texto variante="pequeno" cor={c.nota === null ? cores.textoSuave : cores.texto} style={[estilos.tabular, estilos.numeroDoDia]}>{c.nota === null ? '—' : numeroParaTela(c.nota, 0)}</Texto>
        <View style={estilos.trilho}>
          {c.nota === null
            ? <View style={[estilos.vazia, { borderColor: cores.bordaCampo }]} />
            : <View style={[estilos.barraDoDia, { height: `${Math.max(4, c.altura * 100)}%`, backgroundColor: cores[c.tom!] }]} />}
        </View>
        <Texto variante="pequeno" style={estilos.tabular}>{`Dia ${c.dia}`}</Texto>
      </View>)}
    </View>
    <Texto variante="pequeno" cor={cores.texto} style={[estilos.tabular, estilos.mediaDosDias]}>{resumo}</Texto>
  </View>;
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  usar: { alignSelf: 'flex-start' },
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
  // O feedback em tamanho de leitura.
  leitura: { fontSize: 16, lineHeight: 24 },
  dias: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: espaco(2) },
  colunas: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1), flexShrink: 1 },
  colunaDoDia: { flexBasis: 40, flexShrink: 1, minWidth: 28, maxWidth: 48, alignItems: 'center', gap: espaco(0.5) },
  numeroDoDia: { fontFamily: fontes.semi },
  trilho: { height: 64, width: 24, justifyContent: 'flex-end' },
  barraDoDia: { width: '100%', borderRadius: 4 },
  vazia: { flex: 1, borderWidth: 1, borderStyle: 'dashed', borderRadius: 4 },
  mediaDosDias: { paddingBottom: espaco(0.25) },
});
