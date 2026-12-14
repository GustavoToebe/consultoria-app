import { ChevronDown, ChevronUp, CircleHelp, Layers, Percent, Target, TrendingUp } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { UltimaCarga } from '../api/tipos';
import { nomeDoMes } from '../dominio/agendaCalendario';
import { dataCurta } from '../dominio/formatos';
import { textoDasPlacas } from '../dominio/cargaEmPlacas';
import { placasDaBase, textoDoUltimoRegistro } from '../dominio/telaDoExercicio';
import { nomeDaUnidade, numeroDaCarga, textoDaCarga, textoDoPasso } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE, type ChaveDeIdentificacao } from '../tema/tokens';
import { StepperDeCarga } from '../ui/AjusteDeCarga';
import { useCorDaSerie } from '../ui/CamadaDaSerie';
import { Folha } from '../ui/Folha';
import { IconeBotao } from '../ui/IconeBotao';
import { ListaComIcones } from '../ui/ListaComIcones';
import { Selo } from '../ui/Selo';
import { sobre } from '../ui/sobre';
import { fundoPintado, superficiePintada } from '../ui/superficiePintada';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';

/**
 * "Carga de trabalho de hoje" (só com séries em % da WS ou na carga de trabalho, `usaCargaDeTrabalho`): o selo do tipo
 * de trabalho, o "?" com a explicação longa (numa folha, fora da tela) e o `[−] 90 kg [+]` de 52 px. Vazio, o campo mostra
 * apagada a última carga, que é de onde as séries em % saem; embaixo, "Último registro: …" ou "Sem registro anterior".
 * Com registro anterior (pedido de 30/11) abre minimizada numa linha só ("Carga de trabalho de hoje · 70 kg · WS" e, à
 * direita, "igual a 23/11" ou "alterado hoje" com a seta): é um botão com `aria-expanded` que abre o − / kg / +, e fica
 * aberta até o aluno minimizar ou sair do exercício (o estado é desta montagem: um exercício, uma sessão). Sem registro
 * anterior, aberta como sempre. Sem animação, então "Reduzir animações" já vale.
 *
 * Com o exercício em placas (D21) o bloco mostra e recebe placas ("12 placas", − e + de 1 placa), mas a base continua em kg:
 * as placas mostradas são só a leitura dela (62,5 kg com placa de 5 kg aparece como 13) e nada é gravado sem o aluno digitar
 * ou tocar − / +. O "Último registro" diz como aquele registro foi feito (placas ou kg).
 *
 * Com a progressão já nas sugestões de hoje, a frase dela fica num aviso pintado em âmbar logo embaixo do bloco, aberto ou
 * minimizado (C04, 08/12: só dentro do "?" o aluno não via por que as séries sugerem mais que a última carga).
 */
export function BlocoDaCargaDeTrabalho({ tipoTrabalho, corDoTipo, valorKg, passo, ultima, progressaoKg, aoMudarKg, placas }: {
  tipoTrabalho: string;
  corDoTipo: ChaveDeIdentificacao | null;
  /** O que a pessoa digitou (ou `null`). */
  valorKg: number | null;
  passo: number | null;
  ultima: UltimaCarga | null;
  /** Passo da progressão quando as sugestões de hoje já sobem (`SUBIR_CARGA`); `null` sem progressão. */
  progressaoKg: number | null;
  aoMudarKg: (kg: number | null) => void;
  /** O exercício está em placas: o peso de cada placa (o da escolha do exercício, `pesoEfetivoDaPlaca`). */
  placas?: { pesoKg: number } | null;
}) {
  const { cores, variante } = useTema();
  const unidade = useUnidadeDeCarga();
  const [ajuda, abrirAjuda] = useState(false);
  const textoDaProgressao = progressaoKg != null ? `As sugestões de hoje já incluem a progressão da metodologia (+${textoDoPasso(progressaoKg, unidade)}).` : null;
  const pintado = superficiePintada(cores.atencao, cores.superficie, variante, cores);
  const comAviso = (bloco: ReactNode) => (textoDaProgressao ? (
    <View style={estilos.comAviso}>
      {bloco}
      <View style={[estilos.aviso, fundoPintado(pintado), { borderColor: pintado.borda }]}>
        <View style={estilos.iconeDoAviso}><TrendingUp size={20} color={cores.atencao} aria-hidden /></View>
        <Texto numerico style={estilos.textoDoAviso} cor={cores.texto}>{textoDaProgressao}</Texto>
      </View>
    </View>
  ) : bloco);
  // No modo "Cor de ação" das séries o selo do tipo fica neutro, como nos cartões das séries.
  const tom = useCorDaSerie(corDoTipo).categoria;
  const base = ultima?.carga ?? null;
  const [aberto, abrir] = useState(() => base == null);
  const selo = <View><Selo texto={tipoTrabalho} categoria={tom ? { cor: tom.cor, fundo: tom.fundo } : undefined} /></View>;
  if (!aberto && ultima && base != null) {
    const vale = valorKg ?? base;
    const alterado = valorKg != null && valorKg !== base;
    const [, mes, dia] = ultima.data.slice(0, 10).split('-').map(Number);
    const comparacao = alterado ? 'alterado hoje' : `igual a ${dataCurta(ultima.data)}`;
    const emPlacas = placas ? textoDasPlacas(placasDaBase(vale, placas.pesoKg) ?? 0) : null;
    const falado = `Carga de trabalho de hoje, ${emPlacas ?? `${numeroDaCarga(vale, unidade)} ${nomeDaUnidade(unidade)}`}, ${alterado ? 'alterado hoje' : `igual a ${dia} de ${nomeDoMes(mes!)}`}, expandir para alterar`;
    return comAviso(
      <Pressable accessibilityRole="button" accessibilityLabel={falado} aria-expanded={false} accessibilityState={{ expanded: false }}
        onPress={() => abrir(true)}
        style={(estado) => [estilos.bloco, estilos.linha, { backgroundColor: sobre(estado) ? cores.superficie2 : cores.superficie, borderColor: cores.divisor }]}>
        {/* Numa linha quando cabe; em 390 px o selo e a comparação descem juntos (o valor nunca se separa do "kg"). */}
        <View style={estilos.resumo} aria-hidden>
          <Texto style={estilos.textoDoTitulo} numberOfLines={2}>
            Carga de trabalho de hoje · <Texto numerico style={estilos.valor}>{(emPlacas ?? textoDaCarga(vale, unidade)).replace(' ', '\u00A0')}</Texto>
          </Texto>
          <View style={estilos.comparacao}>
            {selo}
            <Texto variante="pequeno" numerico>{comparacao}</Texto>
          </View>
        </View>
        <ChevronDown size={20} color={cores.textoSuave} />
      </Pressable>,
    );
  }
  return comAviso(
    <View style={[estilos.bloco, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      <View style={estilos.cabecalho}>
        <View style={estilos.titulo}>
          <Texto variante="bloco" nivel={2} style={estilos.textoDoTitulo}>Carga de trabalho de hoje</Texto>
          {selo}
        </View>
        <IconeBotao Icone={CircleHelp} rotulo="O que é a carga de trabalho de hoje" aoTocar={() => abrirAjuda(true)} />
        {base != null ? (
          // O mesmo botão da linha minimizada, aberto: `aria-expanded` verdadeiro (o `IconeBotao` não diz o estado).
          <Pressable accessibilityRole="button" accessibilityLabel="Minimizar a carga de trabalho de hoje" aria-expanded accessibilityState={{ expanded: true }}
            onPress={() => abrir(false)}
            style={(estado) => [estilos.minimizar, { backgroundColor: sobre(estado) ? cores.sobreNaFaixa : 'transparent' }]}>
            <ChevronUp size={20} color={cores.texto} />
          </Pressable>
        ) : null}
      </View>
      <View style={estilos.stepper}>
        <StepperDeCarga
          valorKg={valorKg}
          sugestaoKg={base}
          passo={passo}
          rotulo="carga de trabalho"
          rotuloDoCampo="Carga de trabalho de hoje"
          aoMudarKg={aoMudarKg}
          placeholder={valorKg == null && base != null ? numeroDaCarga(base, unidade) : undefined}
          placas={placas ?? undefined}
        />
      </View>
      {/* Em `texto`, não no suave (C15, 08/12: a última carga "apagada" não se lia no celular). */}
      <Texto numerico variante="pequeno" cor={cores.texto}>{textoDoUltimoRegistro(ultima, unidade)}</Texto>
      <Folha visivel={ajuda} titulo="Carga de trabalho de hoje" aoFechar={() => abrirAjuda(false)}>
        {/* Uma ideia por item (regra da lista com ícones, 14/12); as frases são as de antes, inteiras. */}
        <ListaComIcones itens={[
          { icone: Target, texto: `É o ponto de partida do dia${valorKg == null && base != null ? '; sem nada aqui, as séries em % saem do último registro e a série de trabalho sugere a progressão' : ''}.` },
          { icone: Percent, texto: `Depois que você registrar a ${tipoTrabalho} nesta sessão (marcando a série como feita), as séries em "% da ${tipoTrabalho}" passam a sair dela.` },
          ...(textoDaProgressao ? [{ icone: TrendingUp, texto: `${textoDaProgressao} Use − e + ou digite ${placas ? 'outro número de placas' : 'outra carga'} se quiser fixar a base do dia.` }] : []),
          ...(placas ? [{ icone: Layers, texto: `Em placas, a base do dia é o número de placas × o peso da placa (${textoDaCarga(placas.pesoKg, unidade)}). − e + andam 1 placa.` }] : []),
        ]} />
      </Folha>
    </View>,
  );
}

const estilos = StyleSheet.create({
  bloco: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1) },
  // O "?" e a seta de minimizar ficam sempre à direita; em 390 px quem desce é o selo, embaixo do título (como na linha minimizada).
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  titulo: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1), rowGap: espaco(0.5) },
  textoDoTitulo: { flexShrink: 1, fontFamily: fontes.semi },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: ALVO_TOQUE, gap: espaco(1) },
  resumo: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1), rowGap: espaco(0.5) },
  comparacao: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  valor: { fontFamily: fontes.monoSemi },
  minimizar: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  stepper: { maxWidth: 360 },
  comAviso: { gap: espaco(1) },
  aviso: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1), borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
  iconeDoAviso: { paddingTop: 1, flexShrink: 0 },
  textoDoAviso: { flex: 1, minWidth: 0, fontFamily: fontes.semi },
});
