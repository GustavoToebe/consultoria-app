import { Pressable, StyleSheet, View } from 'react-native';

import type { Refeicao } from '../../api/tipos';
import { kcalPorRefeicao, type KcalDaRefeicao } from '../../dominio/dieta';
import { linhasDaGrade } from '../../dominio/gradeDeIndicadores';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { kcalNaTela, MACROS, MarcaDoMacro } from '../../ui/ValoresDaDieta';
import { tituloDaRefeicao } from './CartaoRefeicao';

/** Gramas inteiras do "Por refeição" ("24"); "—" sem valor. */
const gramasInteiras = (v: number | null) => (v === null ? '—' : String(Math.round(v)));

/** "437 kcal · 31%", "271 kcal (parcial)" ou "—": o % só com o total do dia conhecido. */
function kcalDaLinha(l: KcalDaRefeicao): string {
  if (l.kcal === null) return kcalNaTela(null);
  return `${kcalNaTela(l.kcal)} kcal${l.parcial ? ' (parcial)' : ''}${l.percentual === null ? '' : ` · ${l.percentual}%`}`;
}

/** "Café da manhã, 437 kcal, 31% do dia, proteína 24 g, carboidrato 47 g, gordura 17 g": o que a linha mostra, numa frase. */
function nomeDaLinha(nome: string, l: KcalDaRefeicao): string {
  const kcal = l.kcal === null ? 'sem kcal' : `${kcalNaTela(l.kcal)} kcal${l.parcial ? ', parcial' : ''}`;
  const parte = l.percentual === null ? '' : `, ${l.percentual}% do dia`;
  const macros = MACROS.map((m) => `${m.nome.toLowerCase()} ${l[m.chave] === null ? 'sem dado' : `${gramasInteiras(l[m.chave])} g`}`).join(', ');
  return `${nome}, ${kcal}${parte}, ${macros}`;
}

/**
 * "Por refeição" do Total do dia (25/11; 01/12): uma linha por refeição, na ordem do dia, com o nome, as kcal da opção A e o
 * % do dia ("437 kcal · 31%"), a barra do quanto ela pesa no dia, dividida nas cores de P, C e G pela parte de cada um nas
 * kcal da refeição (as marcas do topo; sem macros, neutra em `texto`), e os macros em gramas embaixo, ao lado da barra
 * ("P 24  C 47  G 17 g"). Embaixo dos cartões do Total do dia; na linha larga, em colunas (11/12). Sem total do dia conhecido (algum item sem kcal, ou 0) não há barra nem %; refeição que soma só os itens com kcal:
 * "N kcal (parcial)". A barra é decorativa (o nome acessível diz tudo e a cor nunca é a única informação). Tocar leva à
 * refeição no editor (`aoEscolher`). Com uma refeição só a seção não aparece (uma barra cheia não diz nada).
 */
export function PorRefeicao({ refeicoes, aoEscolher }: { refeicoes: Refeicao[]; aoEscolher: (uid: string) => void }) {
  const { cores } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  if (refeicoes.length < 2) return null;
  const linhas = kcalPorRefeicao(refeicoes);
  // Linha larga (11/12, Total do dia em cartões): as refeições em colunas de pelo menos `COLUNA_MINIMA`, em linhas
  // equilibradas (5 em até 4 colunas = 3 + 2), na ordem do dia da esquerda para a direita; estreito, uma embaixo da outra.
  const colunas = largura > 0 ? (linhasDaGrade(refeicoes.length, Math.floor((largura + VAO_DAS_COLUNAS) / (COLUNA_MINIMA + VAO_DAS_COLUNAS)))[0] ?? 1) : 1;
  // `- 1`: o onLayout da web arredonda a largura e a última célula desceria por meio pixel (como na `ui/Grade`).
  const celula = colunas > 1 ? { width: (largura - 1 - VAO_DAS_COLUNAS * (colunas - 1)) / colunas } : null;
  return (
    <View style={estilos.secao}>
      <Texto variante="rotulo" nivel={3}>Por refeição</Texto>
      <View role="list" onLayout={aoMedir} style={[estilos.lista, colunas > 1 ? estilos.emColunas : null]}>
        {refeicoes.map((r, i) => {
          const l = linhas[i];
          const nome = tituloDaRefeicao(r, i);
          return (
            <View key={r.uid} role="listitem" style={celula}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={nomeDaLinha(nome, l)}
                accessibilityHint="Mostra a refeição no editor."
                onPress={() => aoEscolher(r.uid)}
                style={(s) => [estilos.linha, { backgroundColor: sobre(s) ? cores.sobre : 'transparent' }]}>
                <View style={estilos.topo} aria-hidden>
                  <Texto variante="suave" cor={cores.texto} numberOfLines={1} style={estilos.nome}>{nome}</Texto>
                  <Texto variante="numero">{kcalDaLinha(l)}</Texto>
                </View>
                {/* A barra e, ao lado dela, os macros em gramas como legenda (sem espaço, os macros descem para baixo dela). */}
                <View style={estilos.baixo}>
                  <Barra linha={l} />
                  <View style={estilos.macros} aria-hidden>
                    {MACROS.map((m, mi) => (
                      <View key={m.chave} style={estilos.macro}>
                        <MarcaDoMacro cor={m.cor} />
                        {/* A unidade uma vez, no fim ("P 24  C 47  G 17 g"); "—" não leva unidade. */}
                        <Texto variante="pequeno" cor="suave" numerico>{`${m.curto} ${gramasInteiras(l[m.chave])}${mi === MACROS.length - 1 && l[m.chave] !== null ? ' g' : ''}`}</Texto>
                      </View>
                    ))}
                  </View>
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/**
 * A barra: o trilho (`superficie3`, vazio sem total do dia conhecido) e, na largura da parte da refeição no dia, um
 * segmento por macro na cor dele, na proporção das kcal (P e C × 4, G × 9). Um vão de 2 px entre os segmentos os separa sem depender da cor. Sem macros
 * (só kcal), o cheio é neutro (`texto`).
 */
function Barra({ linha: l }: { linha: KcalDaRefeicao }) {
  const { cores, identificacao } = useTema();
  const largura = `${Math.min(l.fracao ?? 0, 1) * 100}%` as const;
  const partes = l.divisao && identificacao ? MACROS.filter((m) => (l.divisao?.[m.chave] ?? 0) > 0) : [];
  return (
    <View aria-hidden testID="barra-da-refeicao" style={[estilos.trilho, { backgroundColor: cores.superficie3 }]}>
      {l.fracao ? (
        <View style={[estilos.cheio, { width: largura }, partes.length ? null : { backgroundColor: cores.texto }]}>
          {partes.map((m) => (
            <View key={m.chave} style={[estilos.parte, { flexGrow: l.divisao?.[m.chave] ?? 0, backgroundColor: identificacao?.[m.cor]?.cor }]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Largura mínima de uma refeição em coluna: a barra (120) e os macros (156) numa linha, com folga. */
const COLUNA_MINIMA = 340;
/** Entre as colunas: maior que as duas margens negativas do realce (8 + 8), para o hover de uma não encostar na outra. */
const VAO_DAS_COLUNAS = espaco(3);

const estilos = StyleSheet.create({
  secao: { gap: espaco(0.5) },
  lista: { gap: 2 },
  emColunas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: VAO_DAS_COLUNAS, rowGap: 2 },
  // A linha toda é o alvo (44 px); a margem negativa alinha o texto com o resto do cartão e deixa o hover respirar.
  linha: { minHeight: ALVO_TOQUE, justifyContent: 'center', gap: 2, borderRadius: 8, paddingVertical: espaco(0.5), paddingHorizontal: espaco(1), marginHorizontal: -espaco(1) },
  topo: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1) },
  nome: { flex: 1, minWidth: 0 },
  baixo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: 2 },
  // A barra fica com o que sobra ao lado dos macros, nunca menos que 120 px (abaixo disso os macros descem).
  trilho: { flexGrow: 1, flexBasis: 120, height: 6, borderRadius: 3, overflow: 'hidden' },
  cheio: { height: '100%', flexDirection: 'row', gap: 2, borderRadius: 3, overflow: 'hidden' },
  parte: { flexBasis: 0, height: '100%' },
  // Largura mínima igual em toda linha: os trilhos ficam do mesmo tamanho e as barras se comparam entre as refeições.
  macros: { minWidth: 156, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: 2 },
  macro: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
});
