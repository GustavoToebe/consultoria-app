import { ChevronDown, ChevronUp, CircleHelp, Layers, Pencil, Percent, Target, TrendingUp } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { UltimaCarga } from '../api/tipos';
import { nomeDoMes } from '../dominio/agendaCalendario';
import { dataCurta } from '../dominio/formatos';
import { textoDasPlacas, textoDoPesoDaPlaca } from '../dominio/cargaEmPlacas';
import { placasDaBase, textoDoUltimoRegistro } from '../dominio/telaDoExercicio';
import { nomeDaUnidade, numeroDaCarga, textoDaCarga, textoDoPasso } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import type { CorDoTipoDeSerie, MarcadorDoTipo as Marcador } from '../dominio/coresDeSerie';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { StepperDeCarga } from '../ui/AjusteDeCarga';
import { Botao } from '../ui/Botao';
import { MarcadorDoTipo, useCorDaSerie } from '../ui/CamadaDaSerie';
import { Folha } from '../ui/Folha';
import { IconeBotao } from '../ui/IconeBotao';
import { ListaComIcones } from '../ui/ListaComIcones';
import { Selo } from '../ui/Selo';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { FaixaDeProgressao } from './FaixaDeProgressao';

/** "8 de dezembro" (a fala do botão minimizado). */
function diaEMes(data: string): string {
  const [, mes, dia] = data.slice(0, 10).split('-').map(Number);
  return `${dia} de ${nomeDoMes(mes!)}`;
}

/**
 * "Carga de trabalho de hoje" (só com séries em % da WS ou na carga de trabalho, `usaCargaDeTrabalho`): o selo do tipo
 * de trabalho, o "?" com a explicação longa (numa folha, fora da tela) e o `[−] 90 kg [+]` de 52 px. Vazio, o campo mostra
 * apagada a última carga, que é de onde as séries em % saem; embaixo, "Último registro: …" ou "Sem registro anterior".
 * Sanfona própria, sem relação com a série aberta embaixo: sempre há o botão para minimizar (⌃) e para abrir (⌄). Com
 * registro anterior (pedido de 30/11) nasce minimizada numa linha só ("Carga de trabalho de hoje · 70 kg · WS" e, ao lado,
 * "igual a 23/11" ou "alterado hoje"); sem registro anterior nasce aberta, para o aluno ver na primeira vez, e minimizada diz
 * "Sem registro anterior". É um botão com `aria-expanded` que abre o − / kg / +, e fica como o aluno deixou até sair do
 * exercício (o estado é desta montagem: um exercício, uma sessão). Sem animação, então "Reduzir animações" já vale.
 *
 * Com o exercício em placas (D21) o bloco mostra e recebe placas ("12 placas", − e + de 1 placa), mas a base continua em kg:
 * as placas mostradas são só a leitura dela (62,5 kg com placa de 5 kg aparece como 13) e nada é gravado sem o aluno digitar
 * ou tocar − / +. O "Último registro" diz como aquele registro foi feito (placas ou kg).
 *
 * Com a progressão já nas sugestões de hoje, a frase dela é a faixa âmbar na base do próprio bloco, aberto ou minimizado
 * (C04, 08/12: só dentro do "?" o aluno não via por que as séries sugerem mais que a última carga), sem cartão solto.
 */
export function BlocoDaCargaDeTrabalho({ tipoTrabalho, corDoTipo, marcadorDoTipo = null, valorKg, passo, ultima, progressaoKg, aoMudarKg, placas, aoInformarPeso, nomeDoExercicio, pergunta = false }: {
  tipoTrabalho: string;
  corDoTipo: CorDoTipoDeSerie | null;
  /** Modo daltônico: letra e forma do tipo de trabalho, antes do selo. */
  marcadorDoTipo?: Marcador | null;
  /** O que a pessoa digitou (ou `null`). */
  valorKg: number | null;
  passo: number | null;
  ultima: UltimaCarga | null;
  /** Passo da progressão quando as sugestões de hoje já sobem (`SUBIR_CARGA`); `null` sem progressão. */
  progressaoKg: number | null;
  aoMudarKg: (kg: number | null) => void;
  /** O exercício está em placas: o peso de cada placa (o da escolha do exercício, `pesoEfetivoDaPlaca`). */
  placas?: { pesoKg: number; informado?: boolean } | null;
  /** Abre a folha do peso da placa; com ele, o peso nunca informado vira a linha neutra + botão aqui no cartão (e sai da lista de séries). */
  aoInformarPeso?: () => void;
  nomeDoExercicio?: string;
  /** Sem carga anterior e com aquecimento ou feeder em %: o título vira a pergunta, e o bloco fica antes da primeira dessas séries. */
  pergunta?: boolean;
}) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const [ajuda, abrirAjuda] = useState(false);
  const semPeso = !!placas && placas.informado === false && !!aoInformarPeso;
  const textoDaProgressao = progressaoKg != null ? `As sugestões de hoje já incluem a progressão da metodologia (+${textoDoPasso(progressaoKg, unidade)}).` : null;
  // O cartão é um só: o miolo (aberto ou minimizado) e, embaixo, a faixa da progressão, recortada pelo canto do cartão.
  const comAviso = (miolo: ReactNode) => (
    <View style={[estilos.moldura, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      {miolo}
      {semPeso ? (
        <View style={estilos.semPeso}>
          <Texto numerico variante="pequeno" cor={cores.textoSuave} style={estilos.textoDoTitulo}>placa sem peso informado: conta como 5 kg</Texto>
          <Botao rotulo="Informar peso da placa" rotuloAcessivel={`Informar o peso da placa de ${nomeDoExercicio ?? 'este exercício'}`} tipo="secundario" tamanho="pequeno" aoTocar={aoInformarPeso!} />
        </View>
      ) : null}
      {textoDaProgressao ? <FaixaDeProgressao texto={textoDaProgressao} forma="rodape" semFaixa /> : null}
    </View>
  );
  // No modo "Cor de ação" das séries o selo do tipo fica neutro, como nos cartões das séries.
  const tom = useCorDaSerie(corDoTipo).categoria;
  const base = ultima?.carga ?? null;
  const [aberto, abrir] = useState(() => base == null);
  const selo = (
    <View style={marcadorDoTipo ? estilos.comMarcador : undefined}>
      {marcadorDoTipo ? <MarcadorDoTipo marcador={marcadorDoTipo} tom={tom} /> : null}
      <Selo texto={tipoTrabalho} categoria={tom ? { cor: tom.cor, fundo: tom.fundo } : undefined} />
    </View>
  );
  if (!aberto) {
    const vale = valorKg ?? base;
    const alterado = valorKg != null && valorKg !== base;
    const comparacao = base == null ? 'Sem registro anterior' : alterado ? 'alterado hoje' : `igual a ${dataCurta(ultima!.data)}`;
    const emPlacas = placas && vale != null ? textoDasPlacas(placasDaBase(vale, placas.pesoKg) ?? 0) : null;
    const textoDoValor = vale == null ? '—' : (emPlacas ?? textoDaCarga(vale, unidade));
    const falado = `Carga de trabalho de hoje, ${vale == null ? 'sem valor' : (emPlacas ?? `${numeroDaCarga(vale, unidade)} ${nomeDaUnidade(unidade)}`)}, ${base == null ? 'sem registro anterior' : alterado ? 'alterado hoje' : `igual a ${diaEMes(ultima!.data)}`}, expandir para alterar`;
    return comAviso(
      <Pressable accessibilityRole="button" accessibilityLabel={falado} aria-expanded={false} accessibilityState={{ expanded: false }}
        onPress={() => abrir(true)}
        style={(estado) => [estilos.linha, { backgroundColor: sobre(estado) ? cores.superficie2 : 'transparent' }]}>
        {/* Numa linha quando cabe; em 390 px o selo e a comparação descem juntos (o valor nunca se separa do "kg"). */}
        <View style={estilos.resumo} aria-hidden>
          <Texto style={estilos.textoDoTitulo} numberOfLines={2}>
            Carga de trabalho de hoje · <Texto numerico style={estilos.valor}>{textoDoValor.replace(' ', '\u00A0')}</Texto>
          </Texto>
          <View style={estilos.comparacao}>
            {selo}
            <Texto variante="pequeno" numerico>{comparacao}</Texto>
          </View>
        </View>
        {/* Botão visível (pedido de 18/12: ninguém percebia que dava para mexer): é a mesma linha tocável, o rótulo só mostra o caminho. */}
        <View style={[estilos.alterar, { borderColor: cores.divisor }]} aria-hidden>
          <Pencil size={14} color={cores.texto} />
          <Texto variante="pequeno" style={estilos.textoDoTitulo}>Alterar</Texto>
        </View>
        <ChevronDown size={20} color={cores.textoSuave} />
      </Pressable>,
    );
  }
  return comAviso(
    <View style={estilos.bloco}>
      <View style={estilos.cabecalho}>
        <View style={estilos.titulo}>
          <Texto variante="bloco" nivel={2} style={estilos.textoDoTitulo}>{pergunta ? 'Qual carga vai usar hoje na série de trabalho?' : 'Carga de trabalho de hoje'}</Texto>
          {selo}
        </View>
        <IconeBotao Icone={CircleHelp} rotulo="O que é a carga de trabalho de hoje" aoTocar={() => abrirAjuda(true)} />
        {/* O mesmo botão da linha minimizada, aberto: `aria-expanded` verdadeiro (o `IconeBotao` não diz o estado). */}
        <Pressable accessibilityRole="button" accessibilityLabel="Minimizar a carga de trabalho de hoje" aria-expanded accessibilityState={{ expanded: true }}
          onPress={() => abrir(false)}
          style={(estado) => [estilos.minimizar, { backgroundColor: sobre(estado) ? cores.sobreNaFaixa : 'transparent' }]}>
          <ChevronUp size={20} color={cores.texto} />
        </Pressable>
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
      {/* Em placas, quanto isso pesa (a conta que vai para a carga em kg); o botão "Informar peso da placa" fica no aviso das séries. */}
      {placas && !semPeso && (valorKg ?? base) != null ? (
        <Texto numerico variante="pequeno" cor={cores.textoSuave}>
          {placas.informado === false ? 'placa sem peso informado: conta como 5 kg' : `≈ ${textoDaCarga((valorKg ?? base) as number, unidade)} (${textoDoPesoDaPlaca(placas.pesoKg, unidade)})`}
        </Texto>
      ) : null}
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
  comMarcador: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  // Raio de bloco aberto da `TabelaDeBlocos` (14); o `overflow` recorta a faixa da progressão na base.
  moldura: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  bloco: { padding: espaco(1.5), gap: espaco(1) },
  // O "?" e a seta de minimizar ficam sempre à direita; em 390 px quem desce é o selo, embaixo do título (como na linha minimizada).
  cabecalho: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  titulo: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1), rowGap: espaco(0.5) },
  textoDoTitulo: { flexShrink: 1, fontFamily: fontes.semi },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: ALVO_TOQUE, gap: espaco(1), padding: espaco(1.5) },
  resumo: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1), rowGap: espaco(0.5) },
  comparacao: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  valor: { fontFamily: fontes.monoSemi },
  minimizar: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE },
  stepper: { maxWidth: 360 },
  alterar: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: 36, paddingHorizontal: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  semPeso: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingBottom: espaco(1.5) },
});
