import { CheckCircle2, ChevronDown, ChevronUp, PlayCircle } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { ConteudoMobilidadeApi } from '../api/tipos';
import { itemParaTela } from '../dominio/mobilidade';
import { contagemDaSecao, secaoCompleta } from '../dominio/mobilidadeFeita';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_TEXTO_CORRIDO, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { CabecalhoDeGrupo } from '../ui/CabecalhoDeGrupo';
import { Cartao } from '../ui/Cartao';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { coresDoFeito } from './coresDoFeito';

type Secao = ConteudoMobilidadeApi['secoes'][number];
type Item = Secao['itens'][number];

/**
 * Uma seção (bloco) da mobilidade como o aluno vê, no padrão da lista do treino do dia (04/12): a faixa do bloco com o
 * resumo, e cada item numa linha com o número da ordem antes do nome ("1. Gato e vaca"), a dose numa pílula ("—" sem ela, em texto), o atalho
 * "Ver vídeo" pequeno (abre fora do app) e a observação do treinador logo abaixo, em texto secundário (só quando há). Usada pela tela do
 * aluno (`ConteudoDaMobilidade`, com `feitos` e o ✓ em `marcar`) e pela prévia ao vivo e pela leitura do treinador
 * (`treinador/mobilidade/PreviaDaMobilidade`, `MobilidadeSomenteLeitura`, sem os dois), para nunca divergirem.
 *
 * Com `feitos`: o resumo é "1 de 3 feitos" e o bloco inteiro feito ganha a borda verde e o selo "Concluído"
 * (`secaoCompleta`). A linha feita segue a regra de 11/11 do ✓ (D9, 04/12): o que já estava feito fica neutro, como a série
 * feita do treino (`CartaoDaSerie`), e só a linha marcada nesta abertura (`marcadosAgora`) ganha o verde-suave
 * (`coresDoFeito`). A cor nunca fala sozinha: o ✓, a contagem e o selo dizem o mesmo em texto. Sem `feitos`, o resumo é
 * só "3 itens".
 */
export function CartaoDaSecaoDaMobilidade({ secao, aoVerVideo, feitos, marcadosAgora, marcar }: {
  secao: Secao;
  aoVerVideo: (url: string) => void;
  /** Itens feitos no dia escolhido (só na mobilidade vigente, com dia para marcar). */
  feitos?: ReadonlySet<string>;
  /** Itens que o aluno marcou com a tela aberta, neste dia: os únicos com a linha verde. */
  marcadosAgora?: ReadonlySet<string>;
  /** O ✓ de cada item; `completaOBloco`: marcar este item conclui o bloco (a vibração de "último"). */
  marcar?: (item: Item, completaOBloco: boolean) => ReactNode;
}) {
  const { cores } = useTema();
  const contagem = feitos ? contagemDaSecao(secao, feitos) : null;
  const completo = feitos ? secaoCompleta(secao, feitos) : false;
  const feito = coresDoFeito(cores, 'tudo');
  const total = secao.itens.length;
  const resumo = contagem ? `${contagem.feitos} de ${contagem.total} ${contagem.feitos === 1 && contagem.total === 1 ? 'feito' : 'feitos'}`
    : `${total} ${total === 1 ? 'item' : 'itens'}`;
  return (
    <Cartao
      style={completo ? { borderColor: feito.borda } : undefined}
      cabecalho={<CabecalhoDeGrupo titulo={secao.titulo?.trim() || 'Mobilidade'} resumo={resumo}
        selo={completo ? { texto: 'Concluído', tipo: 'sucesso', Icone: CheckCircle2 } : undefined} />}>
      <View style={estilos.itens}>
        {secao.itens.map((item, indice) => {
          const i = itemParaTela(item);
          const marcado = !!feitos?.has(item.uid);
          const completaOBloco = !!contagem && !marcado && contagem.feitos === contagem.total - 1;
          return (
            <View key={item.uid} testID={`mobilidade-item-${item.uid}`}
              style={[estilos.linha, { backgroundColor: marcado && marcadosAgora?.has(item.uid) ? feito.fundo : 'transparent' }]}>
              <View style={estilos.item}>
                {/* "1. Nome", como o exercício na lista do dia; o nome num trecho próprio (é o texto que a prévia procura). */}
                <Texto numerico style={estilos.nome}>{`${indice + 1}. `}<Texto numerico style={estilos.nome}>{i.nome}</Texto></Texto>
                <View style={estilos.dose}>
                  {item.prescricao?.trim() ? (
                    <View style={[estilos.pilula, { backgroundColor: cores.superficie3, borderColor: cores.divisor }]}>
                      <Texto numerico variante="pequeno" cor={cores.texto}>{i.prescricao}</Texto>
                    </View>
                  ) : <Texto numerico variante="suave">{i.prescricao}</Texto>}
                  {i.video ? (
                    <Botao rotulo="Ver vídeo" rotuloAcessivel={`Ver vídeo de ${i.nome}`} tipo="secundario" tamanho="pequeno" Icone={PlayCircle}
                      aoTocar={() => aoVerVideo(i.video!)} />
                  ) : null}
                </View>
                {i.observacao ? <Texto variante="pequeno" style={estilos.corrido}>{i.observacao}</Texto> : null}
              </View>
              {marcar?.(item, completaOBloco)}
            </View>
          );
        })}
      </View>
    </Cartao>
  );
}

/**
 * As orientações do treinador, antes das seções; sem texto, nada. Nascem em 3 linhas e, só quando o texto passa disso,
 * "Ver mais"/"Ver menos" (o texto fica parcialmente à vista; não é o cartão recolhível, que esconderia tudo). Quem decide
 * se passa são duas cópias invisíveis medidas na mesma largura, a inteira e a cortada em 3 linhas; elas só existem enquanto
 * medem (depois saem da árvore, para o texto não aparecer três vezes para quem procura por ele) e voltam quando a largura
 * ou o texto mudam.
 */
export function CartaoDasOrientacoesDaMobilidade({ texto }: { texto: string | null }) {
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  const [medida, setMedida] = useState<Medida>({ texto, largura: null, inteira: null, cortada: null, vez: 0 });
  // Outro texto (a prévia ao vivo do treinador): mede de novo. Estado ajustado no render, como o `useMarcadoAgora`.
  if (medida.texto !== texto) setMedida(remedir(medida, { texto }));
  if (!texto?.trim()) return null;
  const medindo = medida.inteira === null || medida.cortada === null;
  const passa = !medindo && medida.inteira! > medida.cortada! + 1;
  const Seta = aberto ? ChevronUp : ChevronDown;
  const aoMedir = (qual: 'inteira' | 'cortada') => (e: LayoutChangeEvent) => {
    const altura = e.nativeEvent.layout.height;
    setMedida((m) => (m[qual] === altura ? m : { ...m, [qual]: altura }));
  };
  return (
    <Cartao titulo="Orientações">
      <View style={estilos.orientacoes} onLayout={(e) => {
        const largura = e.nativeEvent.layout.width;
        setMedida((m) => (m.largura !== null && Math.abs(m.largura - largura) < 1 ? m : remedir(m, { largura })));
      }}>
        {medindo ? (
          // A chave troca a cada nova medida: as cópias montam de novo e o `onLayout` delas sempre volta a vir.
          <View key={medida.vez} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={estilos.medidas}>
            <Texto numerico style={[estilos.corrido, estilos.medida]} testID="orientacoes-medida-inteira" onLayout={aoMedir('inteira')}>{texto}</Texto>
            <Texto numerico numberOfLines={LINHAS_DAS_ORIENTACOES} style={[estilos.corrido, estilos.medida]} testID="orientacoes-medida-cortada"
              onLayout={aoMedir('cortada')}>{texto}</Texto>
          </View>
        ) : null}
        {/* Nasce já cortado (sem salto no primeiro quadro); texto de até 3 linhas cabe inteiro do mesmo jeito. */}
        <Texto numerico numberOfLines={aberto ? undefined : LINHAS_DAS_ORIENTACOES} style={estilos.corrido}>{texto}</Texto>
        {passa ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={aberto ? 'Ver menos das orientações' : 'Ver mais das orientações'}
            // `aria-expanded` direto, como no `CabecalhoDeGrupo`: só o `accessibilityState` não chega ao DOM na web.
            accessibilityState={{ expanded: aberto }}
            aria-expanded={aberto}
            onPress={() => setAberto((a) => !a)}
            style={(estado) => [estilos.verMais, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
            <Texto style={estilos.verMaisTexto}>{aberto ? 'Ver menos' : 'Ver mais'}</Texto>
            <Seta size={18} color={cores.textoSuave} aria-hidden />
          </Pressable>
        ) : null}
      </View>
    </Cartao>
  );
}

interface Medida { texto: string | null; largura: number | null; inteira: number | null; cortada: number | null; vez: number }

/** Zera as alturas para as cópias medirem de novo (outra largura ou outro texto). */
function remedir(m: Medida, mudou: Partial<Pick<Medida, 'texto' | 'largura'>>): Medida {
  return { ...m, ...mudou, inteira: null, cortada: null, vez: m.vez + 1 };
}

/** Linhas das orientações à vista antes do "Ver mais". */
export const LINHAS_DAS_ORIENTACOES = 3;

const estilos = StyleSheet.create({
  // A linha tem respiro próprio (o verde da feita vai até perto da borda do cartão) e o texto alinha com o título da faixa.
  itens: { gap: espaco(0.5), marginHorizontal: -espaco(1.25) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), paddingHorizontal: espaco(1.25), paddingVertical: espaco(1.5), borderRadius: RAIO_CONTROLE },
  item: { flex: 1, minWidth: 0, gap: espaco(0.75) },
  nome: { fontFamily: fontes.semi, fontSize: 16 },
  dose: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  // A pílula da modalidade do `CartaoExercicioDoDia`.
  pilula: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(1), paddingVertical: espaco(0.25) },
  corrido: { maxWidth: LARGURA_TEXTO_CORRIDO },
  orientacoes: { gap: espaco(0.5) },
  // As cópias de medida ocupam a largura do texto, fora do fluxo e sem aparecer.
  medidas: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  medida: { position: 'absolute', left: 0, right: 0, top: 0 },
  verMais: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), marginLeft: -espaco(1), borderRadius: RAIO_CONTROLE },
  verMaisTexto: { fontFamily: fontes.semi },
});
