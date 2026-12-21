import { Clock } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeOut, ReduceMotion } from 'react-native-reanimated';

import { contornoDoCartao } from '../../dominio/preferencias';
import { detalheDoQueFaltou, linhasDoLembrete, textoDoQueFaltou, type QueFaltou } from '../../dominio/marcacaoDaDieta';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, misturar, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { BotaoMarcar } from '../../ui/BotaoMarcar';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';

/** Quantas refeições o cartão lista; as outras viram "e mais N". */
const MAXIMO_DE_LINHAS = 3;
const CIRCULO = 40;

/** O rótulo do check da refeição, o mesmo no cabeçalho dela e no lembrete. */
export const rotuloDoCheckDaRefeicao = (nome: string) => `Refeição feita: ${nome}`;

/**
 * Lembrete das refeições que já passaram sem marcar (18/12), logo abaixo do "Marcado hoje" na Dieta e abaixo da dieta no
 * Início: um cartão só, com a casca dos avisos do Início (`inicio/CartaoDeAviso`: superfície, contorno, sombra, ícone num
 * círculo) e o ícone neutro, sem âmbar e sem bronca. Uma linha por refeição, até 3 (+ "e mais N"): "Faltou: Pré-treino",
 * "10:00 · 466 kcal" (a kcal só quando a dieta mostra kcal ao aluno) e, à direita, o mesmo check do cabeçalho da refeição.
 * Tocar no nome leva à refeição (`aoIrPara`); marcar pelo cartão marca a refeição, e a linha (ou o cartão) sai com um
 * esmaecimento curto (nenhum com movimento reduzido). Sem falta, nada aparece. Só por props: a Dieta e o Início usam a mesma peça.
 */
export function LembreteDoQueFaltou({ faltas, comKcal, aoMarcar, aoIrPara }: {
  faltas: QueFaltou[]; comKcal: boolean; aoMarcar: (falta: QueFaltou) => void; aoIrPara: (falta: QueFaltou) => void;
}) {
  const { cores, bordas, preferencias } = useTema();
  const reduzido = useMovimentoReduzido();
  if (!faltas.length) return null;
  const { linhas, restantes } = linhasDoLembrete(faltas, MAXIMO_DE_LINHAS);
  const saida = reduzido ? undefined : FadeOut.duration(180).reduceMotion(ReduceMotion.System);
  return (
    <Animated.View testID="lembrete-do-que-faltou" role="region" aria-label="Refeições sem marcar" exiting={saida}
      style={[estilos.cartao, { backgroundColor: cores.superficie, borderWidth: bordas.bloco, borderColor: contornoDoCartao(cores, preferencias.contraste), boxShadow: cores.sombra }]}>
      <View aria-hidden style={[estilos.circulo, { backgroundColor: misturar(cores.superficie, cores.textoSuave, 0.16) }]}>
        <Clock size={20} color={cores.textoSuave} strokeWidth={2} />
      </View>
      <View style={estilos.linhas}>
        {linhas.map((f, i) => {
          const detalhe = detalheDoQueFaltou(f, comKcal);
          return (
            <Animated.View key={f.refeicaoUid} exiting={saida} testID={`falta-${f.refeicaoUid}`}
              style={[estilos.linha, i > 0 && { borderTopWidth: 1, borderColor: cores.divisor, paddingTop: espaco(1) }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${textoDoQueFaltou(f)}${detalhe ? `, ${detalhe}` : ''}`}
                accessibilityHint="Mostra a refeição na dieta" onPress={() => aoIrPara(f)} style={estilos.alvo}>
                {(st) => (
                  <View style={[estilos.textos, sobre(st) && { backgroundColor: cores.sobre }]}>
                    <Texto variante="bloco" numberOfLines={2}>{textoDoQueFaltou(f)}</Texto>
                    {detalhe ? <Texto variante="suave" numerico numberOfLines={1}>{detalhe}</Texto> : null}
                  </View>
                )}
              </Pressable>
              <BotaoMarcar feito={false} rotulo={rotuloDoCheckDaRefeicao(f.nome)} aoTocar={() => aoMarcar(f)} />
            </Animated.View>
          );
        })}
        {restantes > 0 ? <Texto variante="suave" numerico>{`e mais ${restantes}`}</Texto> : null}
      </View>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  // A casca do `CartaoDeAviso` (mesmo raio, recuo e vão).
  cartao: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5), borderRadius: RAIO, paddingVertical: espaco(1.5), paddingHorizontal: espaco(2) },
  // Centrado na primeira linha (o check tem 52 de altura).
  circulo: { width: CIRCULO, height: CIRCULO, borderRadius: CIRCULO / 2, alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 6 },
  linhas: { flex: 1, minWidth: 0, gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // O nome quebra em até duas linhas antes de empurrar o check, que nunca encolhe.
  alvo: { flex: 1, minWidth: 0, minHeight: ALVO_TOQUE, justifyContent: 'center' },
  // O fundo do hover passa um pouco do texto, sem desalinhar o nome da borda do cartão.
  textos: { gap: 1, borderRadius: RAIO_CONTROLE, paddingVertical: 2, paddingHorizontal: espaco(0.5), marginHorizontal: -espaco(0.5) },
});
