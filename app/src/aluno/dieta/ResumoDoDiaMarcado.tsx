import { Check, ChevronDown, ChevronUp, Contrast } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import type { AlimentoMarcado, Refeicao } from '../../api/tipos';
import { corDaRefeicao } from '../../dominio/corDaSerie';
import type { ValoresVisiveis } from '../../dominio/exibicaoDosValores';
import { inteiroComMilhar, numeroParaTela } from '../../dominio/formatos';
import {
  barraDoDia, estadoDaRefeicao, planejadoDoDia, proteinaDoDia, refeicoesFeitas, valoresMarcados, type BarraDoDia,
} from '../../dominio/marcacaoDaDieta';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Cartao } from '../../ui/Cartao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { MACROS } from '../../ui/ValoresDaDieta';

/** Por que, na prévia, nada marca (os ✓ e os botões de marcar ficam desabilitados). */
export const PREVIA_NAO_MARCA = 'Na prévia nada é marcado: só o aluno marca, no app dele.';

const kcal = (n: number) => inteiroComMilhar(Math.round(n));
const gramas = (n: number) => numeroParaTela(n, 1);
/** Altura fixa da barra: marcar muda a largura dos blocos, nunca a altura (sem salto de layout). */
const ALTURA_DA_BARRA = 32;
const VAO = 2;
const DURACAO_MS = 450;
/** Largura aproximada de um número de 4 dígitos com "kcal" fora (só o número entra no bloco). */
const cabeONumero = (larguraDoBloco: number, texto: string) => larguraDoBloco >= texto.length * 8 + 12;

/**
 * O que o aluno marcou hoje, no topo da Dieta. Com kcal (COMPLETO): "1.645 / 2.600 kcal", a barra com um bloco por refeição
 * marcada (na cor da refeição, em ordem do dia), o resto tracejado e o excedente em âmbar suave; a legenda dá o número de
 * cada bloco (o bloco estreito não o mostra dentro); a proteína logo abaixo e carboidrato e gordura recolhidos. "Sem kcal":
 * só a proteína em gramas. "Só quantidades": só "3 de 5 refeições". Números na cor do texto; cor só na identificação da
 * refeição e no excedente.
 */
export function ResumoDoDiaMarcado({ refeicoes, marcados, visiveis, previa = false }: {
  refeicoes: Refeicao[]; marcados: AlimentoMarcado[]; visiveis: ValoresVisiveis; previa?: boolean;
}) {
  // Na prévia, o porquê dos ✓ e botões desabilitados, uma vez só (P5), em vez de embaixo de cada item.
  const motivo = previa ? <Texto variante="pequeno">{PREVIA_NAO_MARCA}</Texto> : null;
  if (!visiveis.macros) {
    const { feitas, total } = refeicoesFeitas(refeicoes, marcados);
    return (
      <Cartao titulo="Marcado hoje">
        <Texto numerico variante="numero">{`${feitas} de ${total} ${total === 1 ? 'refeição' : 'refeições'}`}</Texto>
        {motivo}
      </Cartao>
    );
  }
  const proteina = proteinaDoDia(refeicoes, marcados);
  return (
    <Cartao titulo="Marcado hoje">
      {visiveis.kcal ? <Calorias refeicoes={refeicoes} marcados={marcados} /> : null}
      <LinhaDoMacro nome="Proteína" cor={MACROS[0].cor} marcada={proteina.marcada} meta={proteina.meta} destaque={!visiveis.kcal} />
      {visiveis.kcal ? <CarboidratoEGordura refeicoes={refeicoes} marcados={marcados} /> : null}
      {motivo}
    </Cartao>
  );
}

function Calorias({ refeicoes, marcados }: { refeicoes: Refeicao[]; marcados: AlimentoMarcado[] }) {
  const b = barraDoDia(refeicoes, marcados);
  return (
    <View style={estilos.calorias}>
      <View style={estilos.numeros}>
        <Texto variante="destaque" numerico>{b.meta > 0 ? `${kcal(b.kcal)} / ${kcal(b.meta)} kcal` : `${kcal(b.kcal)} kcal`}</Texto>
        {b.faltam > 0 ? <Texto variante="suave" numerico>{`faltam ${kcal(b.faltam)} kcal`}</Texto> : null}
        {b.excedente > 0 ? <Texto variante="suave" numerico>{`+${kcal(b.excedente)} kcal além do planejado`}</Texto> : null}
      </View>
      <BarraDeCalorias barra={b} refeicoes={refeicoes} />
      {b.blocos.length ? <LegendaDosBlocos barra={b} refeicoes={refeicoes} marcados={marcados} /> : null}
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
            {cabeONumero(px(p.visivel), kcal(p.kcal)) ? <Texto variante="pequeno" numerico cor={p.cor.cor} numberOfLines={1}>{kcal(p.kcal)}</Texto> : null}
          </View>
        ))}
        {b.excedente > 0 ? (
          <View testID="bloco-excedente" style={[estilos.bloco, { flexGrow: b.excedente, backgroundColor: cores.atencaoSuave, borderColor: cores.atencao }]}>
            {cabeONumero(px(b.excedente), `+${kcal(b.excedente)}`) ? <Texto variante="pequeno" numerico cor={cores.atencao} numberOfLines={1}>{`+${kcal(b.excedente)}`}</Texto> : null}
          </View>
        ) : null}
      </Animated.View>
      {b.faltam > 0 || escala === 0 ? (
        <View testID="restante-da-barra" style={[estilos.restante, { borderColor: cores.bordaCampo }]} />
      ) : null}
    </View>
  );
}

/** "Café da manhã · 673 kcal" com a marca da cor do bloco e ✓ (feita) ou ◐ (em parte); a mesma ordem da barra. */
function LegendaDosBlocos({ barra, refeicoes, marcados }: { barra: BarraDoDia; refeicoes: Refeicao[]; marcados: AlimentoMarcado[] }) {
  const { cores, identificacao } = useTema();
  return (
    <View role="list" aria-label="Refeições marcadas" style={estilos.legenda}>
      {barra.blocos.map((bloco) => {
        const indice = refeicoes.findIndex((r) => r.uid === bloco.refeicaoUid);
        const refeicao = refeicoes[indice];
        const feita = !!refeicao && estadoDaRefeicao(refeicao, marcados).situacao === 'feita';
        const nome = bloco.nome.trim() || `Refeição ${indice + 1}`;
        const Icone = feita ? Check : Contrast;
        return (
          <View key={bloco.refeicaoUid} role="listitem" style={estilos.itemDaLegenda} aria-label={`${nome}: ${kcal(bloco.kcal)} kcal, ${feita ? 'feita' : 'em parte'}`}>
            <View aria-hidden style={[estilos.marca, { backgroundColor: identificacao[corDaRefeicao(indice)].cor }]} />
            <Texto variante="pequeno" numerico cor={cores.texto} style={estilos.nomeDaLegenda}>{`${nome} · ${kcal(bloco.kcal)} kcal`}</Texto>
            <Icone size={14} color={feita ? cores.sucesso : cores.atencao} strokeWidth={2.5} aria-hidden />
          </View>
        );
      })}
    </View>
  );
}

/** "Proteína 156,8 / 200 g · faltam 43 g" com uma barra simples na cor do macro (identificação, não status). */
function LinhaDoMacro({ nome, cor, marcada, meta, destaque = false, pequena = false }: {
  nome: string; cor: (typeof MACROS)[number]['cor']; marcada: number; meta: number; destaque?: boolean; pequena?: boolean;
}) {
  const { identificacao } = useTema();
  const faltam = Math.max(0, meta - marcada);
  const valor = meta > 0 ? `${gramas(marcada)} / ${gramas(meta)} g` : `${gramas(marcada)} g`;
  const resto = faltam > 0 ? `faltam ${numeroParaTela(faltam, 0)} g` : null;
  return (
    <View style={estilos.macro}>
      {destaque ? (
        <>
          <Texto variante="destaque" numerico>{`${valor} de ${nome.toLowerCase()}`}</Texto>
          {resto ? <Texto variante="suave" numerico>{resto}</Texto> : null}
        </>
      ) : (
        <Texto variante={pequena ? 'pequeno' : 'corpo'} numerico>{`${nome} ${valor}${resto ? ` · ${resto}` : ''}`}</Texto>
      )}
      {meta > 0 ? (
        <BarraProgresso feitas={marcada} total={meta} cor={identificacao[cor].cor} rotulo={nome}
          valorEmTexto={`${gramas(marcada)} de ${gramas(meta)} gramas`} />
      ) : null}
    </View>
  );
}

/** "Ver carboidrato e gordura" (disclosure, APG): fechado por padrão, abre as duas linhas menores. */
function CarboidratoEGordura({ refeicoes, marcados }: { refeicoes: Refeicao[]; marcados: AlimentoMarcado[] }) {
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  const marcado = valoresMarcados(marcados);
  const meta = planejadoDoDia(refeicoes);
  const Seta = aberto ? ChevronUp : ChevronDown;
  return (
    <View style={estilos.mais}>
      <Pressable accessibilityRole="button" accessibilityLabel="Ver carboidrato e gordura" aria-expanded={aberto} accessibilityState={{ expanded: aberto }}
        onPress={() => setAberto((a) => !a)} style={estilos.alvo}>
        {(st) => (
          <View style={[estilos.chip, { borderColor: cores.borda, backgroundColor: sobre(st) ? cores.sobre : cores.superficie2 }]}>
            <Texto variante="pequeno" cor={cores.texto}>Ver carboidrato e gordura</Texto>
            <Seta size={14} color={cores.textoSuave} strokeWidth={2} />
          </View>
        )}
      </Pressable>
      {aberto ? (
        <View style={estilos.macrosMenores}>
          <LinhaDoMacro nome="Carboidrato" cor={MACROS[1].cor} marcada={marcado.carboidrato} meta={meta.carboidrato} pequena />
          <LinhaDoMacro nome="Gordura" cor={MACROS[2].cor} marcada={marcado.gordura} meta={meta.gordura} pequena />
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
  macrosMenores: { gap: espaco(1.5), alignSelf: 'stretch' },
  alvo: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: 28, paddingHorizontal: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
});
