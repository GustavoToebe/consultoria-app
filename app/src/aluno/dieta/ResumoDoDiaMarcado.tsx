import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import type { Refeicao, RefeicaoMarcada } from '../../api/tipos';
import { corDaRefeicao } from '../../dominio/corDaSerie';
import type { ValoresVisiveis } from '../../dominio/exibicaoDosValores';
import { inteiroComMilhar } from '../../dominio/formatos';
import { barraDoDia, planejadoDoDia, proteinaDoDia, refeicoesFeitas, valoresMarcados, type BarraDoDia } from '../../dominio/marcacaoDaDieta';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Cartao } from '../../ui/Cartao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { MACROS } from '../../ui/ValoresDaDieta';

/** Por que, na prévia, nada marca (os checks das refeições ficam desabilitados). */
export const PREVIA_NAO_MARCA = 'Na prévia nada é marcado: só o aluno marca, no app dele.';

const inteiro = (n: number) => inteiroComMilhar(Math.round(n));
/** Algarismos tabulares na fonte do app (não mono): os números do cartão não dançam ao marcar. */
const TABULAR = { fontVariant: ['tabular-nums' as const] };
/** Altura fixa da barra: marcar muda a largura dos blocos, nunca a altura (sem salto de layout). */
const ALTURA_DA_BARRA = 32;
const VAO = 2;
const DURACAO_MS = 450;
/** Largura aproximada de um número de 4 dígitos com "kcal" fora (só o número entra no bloco). */
const cabeONumero = (larguraDoBloco: number, texto: string) => larguraDoBloco >= texto.length * 8 + 12;

/**
 * As refeições que o aluno marcou hoje, no topo da Dieta (18/12: a marcação é por refeição). Com kcal (COMPLETO): "1.645 /
 * 2.600 kcal", a barra com um bloco por refeição marcada (as kcal gravadas na marcação, na cor da refeição, na ordem do dia),
 * o resto tracejado e o excedente em âmbar suave; a legenda dá o número de cada bloco (o bloco estreito não o mostra dentro);
 * embaixo, "Ver macros" (recolhido) abre Proteína, Carboidrato e Gordura. "Sem kcal": só a proteína em gramas, em destaque.
 * "Só quantidades": só "3 de 5 refeições". Números inteiros, na fonte do app com algarismos tabulares, na cor do texto; cor
 * só na identificação da refeição e no que passou da meta (âmbar, nunca vermelho).
 */
export function ResumoDoDiaMarcado({ refeicoes, marcadas, visiveis, previa = false, quando = null }: {
  refeicoes: Refeicao[]; marcadas: RefeicaoMarcada[]; visiveis: ValoresVisiveis; previa?: boolean;
  /** "dd/mm" quando o dia aberto não é hoje. */
  quando?: string | null;
}) {
  const titulo = quando ? `Marcado em ${quando}` : 'Marcado hoje';
  // Na prévia, o porquê dos checks desabilitados, uma vez só (P5), em vez de embaixo de cada item.
  const motivo = previa ? <Texto variante="pequeno">{PREVIA_NAO_MARCA}</Texto> : null;
  if (!visiveis.macros) {
    const { feitas, total } = refeicoesFeitas(refeicoes, marcadas);
    return (
      <Cartao titulo={titulo}>
        <Texto variante="bloco" style={TABULAR}>{`${feitas} de ${total} ${total === 1 ? 'refeição' : 'refeições'}`}</Texto>
        {motivo}
      </Cartao>
    );
  }
  if (!visiveis.kcal) {
    const proteina = proteinaDoDia(refeicoes, marcadas);
    return (
      <Cartao titulo={titulo}>
        <LinhaDoMacro nome="Proteína" cor={MACROS[0].cor} marcada={proteina.marcada} meta={proteina.meta} destaque />
        {motivo}
      </Cartao>
    );
  }
  return (
    <Cartao titulo={titulo}>
      <Calorias refeicoes={refeicoes} marcadas={marcadas} />
      <VerMacros refeicoes={refeicoes} marcadas={marcadas} />
      {motivo}
    </Cartao>
  );
}

function Calorias({ refeicoes, marcadas }: { refeicoes: Refeicao[]; marcadas: RefeicaoMarcada[] }) {
  const b = barraDoDia(refeicoes, marcadas);
  return (
    <View style={estilos.calorias}>
      <View style={estilos.numeros}>
        <Texto variante="titulo" style={TABULAR}>{b.meta > 0 ? `${inteiro(b.kcal)} / ${inteiro(b.meta)} kcal` : `${inteiro(b.kcal)} kcal`}</Texto>
        {b.faltam > 0 ? <Texto variante="suave" style={TABULAR}>{`faltam ${inteiro(b.faltam)} kcal`}</Texto> : null}
        {b.excedente > 0 ? <Texto variante="suave" style={TABULAR}>{`+${inteiro(b.excedente)} kcal além do planejado`}</Texto> : null}
      </View>
      <BarraDeCalorias barra={b} refeicoes={refeicoes} />
      {b.blocos.length ? <LegendaDosBlocos barra={b} refeicoes={refeicoes} /> : null}
    </View>
  );
}

/**
 * A barra em si (só desenho; o leitor ouve os números do texto acima e da legenda). Os blocos cabem até a meta; o que passa
 * dela vira o bloco âmbar do fim. A parte preenchida cresce (450 ms) ao entrar e a cada marca; com movimento reduzido, salta.
 */
function BarraDeCalorias({ barra: b, refeicoes }: { barra: BarraDoDia; refeicoes: Refeicao[] }) {
  const { cores, identificacao } = useTema();
  const reduzido = useMovimentoReduzido();
  const [largura, setLargura] = useState(0);
  const escala = Math.max(b.meta, b.kcal);
  // Sem meta (dieta sem kcal planejada), a barra toda é o marcado.
  const teto = b.meta > 0 ? b.meta : b.kcal;
  const pedacos = b.blocos.map((bloco, i) => {
    const antes = b.blocos.slice(0, i).reduce((a, x) => a + x.kcal, 0);
    const visivel = Math.max(0, Math.min(bloco.kcal, teto - antes));
    return { ...bloco, visivel, cor: identificacao[corDaRefeicao(refeicoes.findIndex((r) => r.uid === bloco.refeicaoUid))] };
  }).filter((p) => p.visivel > 0);
  const preenchida = escala > 0 ? largura * (b.kcal / escala) : 0;
  const cheio = useSharedValue(0);
  useEffect(() => {
    cheio.set(reduzido ? preenchida : withTiming(preenchida, { duration: DURACAO_MS, easing: Easing.out(Easing.cubic) }));
  }, [preenchida, reduzido, cheio]);
  const estiloCheio = useAnimatedStyle(() => ({ width: cheio.get() }));
  const px = (k: number) => (escala > 0 ? (largura * k) / escala : 0);
  return (
    <View testID="barra-de-calorias" aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.barra}
      onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      <Animated.View style={[estilos.cheio, estiloCheio]}>
        {pedacos.map((p) => (
          <View key={p.refeicaoUid} testID={`bloco-${p.refeicaoUid}`} style={[estilos.bloco, { flexGrow: p.visivel, backgroundColor: p.cor.fundo, borderColor: p.cor.cor }]}>
            {cabeONumero(px(p.visivel), inteiro(p.kcal)) ? <Texto variante="pequeno" style={TABULAR} cor={p.cor.cor} numberOfLines={1}>{inteiro(p.kcal)}</Texto> : null}
          </View>
        ))}
        {b.excedente > 0 ? (
          <View testID="bloco-excedente" style={[estilos.bloco, { flexGrow: b.excedente, backgroundColor: cores.atencaoSuave, borderColor: cores.atencao }]}>
            {cabeONumero(px(b.excedente), `+${inteiro(b.excedente)}`) ? <Texto variante="pequeno" style={TABULAR} cor={cores.atencao} numberOfLines={1}>{`+${inteiro(b.excedente)}`}</Texto> : null}
          </View>
        ) : null}
      </Animated.View>
      {b.faltam > 0 || escala === 0 ? (
        <View testID="restante-da-barra" style={[estilos.restante, { borderColor: cores.bordaCampo }]} />
      ) : null}
    </View>
  );
}

/** "Café da manhã · 673 kcal" com a marca da cor do bloco, na mesma ordem da barra (todo bloco é uma refeição feita). */
function LegendaDosBlocos({ barra, refeicoes }: { barra: BarraDoDia; refeicoes: Refeicao[] }) {
  const { cores, identificacao } = useTema();
  return (
    <View role="list" aria-label="Refeições marcadas" style={estilos.legenda}>
      {barra.blocos.map((bloco) => {
        const indice = refeicoes.findIndex((r) => r.uid === bloco.refeicaoUid);
        const nome = bloco.nome;
        return (
          <View key={bloco.refeicaoUid} role="listitem" style={estilos.itemDaLegenda} aria-label={`${nome}: ${inteiro(bloco.kcal)} kcal`}>
            <View aria-hidden style={[estilos.marca, { backgroundColor: identificacao[corDaRefeicao(indice)].cor }]} />
            <Texto variante="pequeno" cor={cores.texto} style={[estilos.nomeDaLegenda, TABULAR]}>{`${nome} · ${inteiro(bloco.kcal)} kcal`}</Texto>
          </View>
        );
      })}
    </View>
  );
}

/**
 * "Proteína 79 / 195 g · faltam 116 g" com a barra na cor do macro (identificação, não status). Passou da meta: a barra
 * cheia e "passou 12 g" numa pílula âmbar suave (o mesmo par do excedente da barra de kcal), nunca vermelho.
 */
function LinhaDoMacro({ nome, cor, marcada, meta, destaque = false }: {
  nome: string; cor: (typeof MACROS)[number]['cor']; marcada: number; meta: number; destaque?: boolean;
}) {
  const { cores, identificacao } = useTema();
  const m = Math.round(marcada);
  const alvo = Math.round(meta);
  const valor = alvo > 0 ? `${inteiro(m)} / ${inteiro(alvo)} g` : `${inteiro(m)} g`;
  const faltam = alvo > 0 && m < alvo ? `faltam ${inteiro(alvo - m)} g` : null;
  const passou = alvo > 0 && m > alvo ? (
    <View testID={`passou-${nome}`} style={[estilos.passou, { backgroundColor: cores.atencaoSuave, borderColor: cores.atencao }]}>
      <Texto variante="pequeno" cor={cores.atencao} style={TABULAR}>{`passou ${inteiro(m - alvo)} g`}</Texto>
    </View>
  ) : null;
  return (
    <View style={estilos.macro}>
      {destaque ? (
        <>
          <Texto variante="titulo" style={TABULAR}>{`${valor} de ${nome.toLowerCase()}`}</Texto>
          {faltam ? <Texto variante="suave" style={TABULAR}>{faltam}</Texto> : passou}
        </>
      ) : (
        <View style={estilos.linhaDoMacro}>
          <Texto style={TABULAR}>{`${nome} ${valor}${faltam ? ` · ${faltam}` : ''}`}</Texto>
          {passou}
        </View>
      )}
      {alvo > 0 ? (
        <BarraProgresso feitas={Math.min(m, alvo)} total={alvo} cor={identificacao[cor].cor} rotulo={nome}
          valorEmTexto={`${inteiro(m)} de ${inteiro(alvo)} gramas`} />
      ) : null}
    </View>
  );
}

/** "Ver macros" (disclosure, APG): fechado por padrão, abre Proteína, Carboidrato e Gordura, nessa ordem. */
function VerMacros({ refeicoes, marcadas }: { refeicoes: Refeicao[]; marcadas: RefeicaoMarcada[] }) {
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  // Só as refeições que ainda estão na dieta de hoje (como a barra).
  const marcado = valoresMarcados(marcadas.filter((x) => refeicoes.some((r) => r.uid === x.refeicaoUid)));
  const meta = planejadoDoDia(refeicoes);
  const Seta = aberto ? ChevronUp : ChevronDown;
  return (
    <View style={estilos.mais}>
      <Pressable accessibilityRole="button" accessibilityLabel="Ver macros" aria-expanded={aberto} accessibilityState={{ expanded: aberto }}
        onPress={() => setAberto((a) => !a)} style={estilos.alvo}>
        {(st) => (
          <View style={[estilos.chip, { borderColor: cores.borda, backgroundColor: sobre(st) ? cores.sobre : cores.superficie2 }]}>
            <Texto variante="pequeno" cor={cores.texto}>Ver macros</Texto>
            <Seta size={14} color={cores.textoSuave} strokeWidth={2} />
          </View>
        )}
      </Pressable>
      {aberto ? (
        <View style={estilos.macrosAbertos} testID="macros-do-dia">
          <LinhaDoMacro nome="Proteína" cor={MACROS[0].cor} marcada={marcado.proteina} meta={meta.proteina} />
          <LinhaDoMacro nome="Carboidrato" cor={MACROS[1].cor} marcada={marcado.carboidrato} meta={meta.carboidrato} />
          <LinhaDoMacro nome="Gordura" cor={MACROS[2].cor} marcada={marcado.gordura} meta={meta.gordura} />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  calorias: { gap: espaco(1) },
  numeros: { gap: 2 },
  barra: { height: ALTURA_DA_BARRA, flexDirection: 'row', gap: VAO },
  cheio: { flexDirection: 'row', gap: VAO, overflow: 'hidden' },
  bloco: { flexBasis: 0, minWidth: 0, borderWidth: 1, borderRadius: RAIO_CONTROLE, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  restante: { flex: 1, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: RAIO_CONTROLE },
  legenda: { gap: espaco(0.5) },
  itemDaLegenda: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  marca: { width: 10, height: 10, borderRadius: 2 },
  nomeDaLegenda: { flexShrink: 1 },
  macro: { gap: espaco(0.75) },
  mais: { gap: espaco(1), alignItems: 'flex-start' },
  macrosAbertos: { gap: espaco(1.5), alignSelf: 'stretch' },
  linhaDoMacro: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: 2 },
  passou: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(0.75), paddingVertical: 1 },
  alvo: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: 28, paddingHorizontal: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
});
