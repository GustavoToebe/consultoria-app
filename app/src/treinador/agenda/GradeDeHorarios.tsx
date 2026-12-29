import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, Platform, Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import {
  alturaDaGrade, colunasDaGrade, DIAS_DA_SEMANA_CURTOS, dataComDiaDaSemana, horaDoPontoDaGrade, type ItemDoCalendario, minutoDoDiaEmBrasilia,
  minutoInicialDaGrade, posicaoDoMinuto, type RetanguloNaJanela, ROTULOS_DAS_HORAS, type SegmentoNaGrade,
} from '../../dominio/agendaCalendario';
import { type FaixaDaGrade, faixaDoClique, podeArrastar, textoDaFaixa } from '../../dominio/agendaArraste';
import { type EscolhaDasHoras, type HorasDeFora, horasDaGrade } from '../../dominio/agendaPorDia';
import { diaDaSemanaIso } from '../../dominio/formatos';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_TEXTO_CORRIDO, LINHA_DA_FAIXA, RAIO } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { FaixaDeDiaInteiro, FolgaDaBarra, ListaDeDiaInteiro, LUGAR_DA_BARRA } from './DiaInteiro';
import { type AoAbrirItem, BlocoDaAgenda, elementoDoToque } from './itemDaAgenda';
import { resumoDosItens } from './ItensDoDia';
import { NumeroDoDia, TABULAR } from './NumeroDoDia';
import { retanguloDaFaixa, useArrasteNaGrade } from './useArrasteNaGrade';

/** Altura de uma hora: 48 px, como no Google Agenda, vezes o tamanho do texto (o bloco de 1 h precisa de título e horário). O item tem no mínimo o alvo de toque (44 px). */
const ALTURA_BASE_DA_HORA = 48;
/** A coluna das horas, vezes o tamanho do texto: cabe "Dia todo" com 8 px dos dois lados. */
const LARGURA_DAS_HORAS = espaco(9);
/** A faixa "Mostrar 00:00 – 06:00". */
const ALTURA_DAS_HORAS_DE_FORA = espaco(4);
/** Altura do cabeçalho dos dias (o dia da semana e o número no círculo). */
const ALTURA_DO_CABECALHO = ALVO_TOQUE + espaco(2);

interface Props {
  dias: readonly string[];
  itens: readonly ItemDoCalendario[];
  hoje: string;
  /** A chave do período aberto: a rolagem inicial acontece uma vez por período, não a cada recarga. */
  chaveDoPeriodo: string;
  /** Sem ele (o dia da pessoa na janela da Agenda), os itens são só para olhar. */
  aoAbrir?: AoAbrirItem;
  /** Tocar no cabeçalho do dia (na Semana) abre o Dia. */
  aoAbrirDia?: (data: string) => void;
  /** A faixa "Dia todo" da Semana mostra tudo (a escolha vale entre as semanas). */
  diaTodoAberto: boolean;
  aoAbrirDiaTodo: (aberto: boolean) => void;
  /** O "+3" do dia inteiro (na Semana): a lista do dia, ao lado do que foi tocado. */
  aoVerDia: (data: string, origem: HTMLElement | null) => void;
  /** Clicar (uma hora) ou arrastar (início e fim) num horário vazio: a janela "Criar", ao lado da faixa. Só na web, com `AGENDA_ALTERAR`. */
  aoCriarNaFaixa?: (faixa: FaixaDaGrade, ancora: RetanguloNaJanela, clique?: boolean) => void;
  /** Um item arrastado para outro horário (ou com a borda puxada). Só na web, com `AGENDA_ALTERAR`; a atualização nunca. */
  aoMudarHorario?: (item: ItemDoCalendario, faixa: FaixaDaGrade) => void;
  /** O horário que a janela "Criar" aberta vai ocupar, com o nome do item. */
  marcada?: { faixa: FaixaDaGrade; nome: string } | null;
  /** Uma faixa a trazer à vista (o horário sugerido pelo "Criar"): a grade rola até ela e diz onde ficou, uma vez por faixa. */
  revelar?: FaixaDaGrade | null;
  aoRevelar?: (ancora: RetanguloNaJanela) => void;
  /** Chave do item aberto na folha (`ItemDoCalendario.chave`): ganha o contorno forte. */
  escolhido?: string | null;
  /** Período sem nada: a dica no meio da janela da grade (`dicaDaGradeVazia`), que não segura o clique no horário. */
  vazio?: string | null;
  /** Só as horas de um dia, sem o cabeçalho dos dias nem o dia inteiro, na altura de quem a contém; só o `escolhido` se arrasta. */
  enxuta?: boolean;
}

/**
 * Dia e Semana no PC: uma coluna por dia, uma linha por hora, o "dia inteiro" (as atualizações entram aqui) numa faixa no
 * topo da Semana ou, no Dia, numa lista à direita da grade (`DiaInteiro`; 22/12), os itens sobrepostos lado a lado
 * (`colunasDaGrade`), a rolagem inicial em `minutoInicialDaGrade` (uma vez por período) e a linha do "agora" no dia de hoje. O cabeçalho e a faixa ficam fora da rolagem. A grade é um bloco (borda do
 * bloco) e a linha dos dias é a faixa dele (`superficie3` com a linha forte embaixo); os itens são o nível de item. Só o
 * horário de trabalho aparece (preferência, 6h às 22h por padrão; `horasDaGrade`): o resto fica recolhido numa faixa em cima e
 * outra embaixo, e abre sozinho quando há item ali.
 */
export function GradeDeHorarios({ dias, itens, hoje, chaveDoPeriodo, aoAbrir, aoAbrirDia, diaTodoAberto, aoAbrirDiaTodo, aoVerDia, aoCriarNaFaixa, aoMudarHorario, marcada = null, revelar = null, aoRevelar, escolhido = null, vazio, enxuta = false }: Props) {
  const { cores, bordas, fatorTexto, modo, preferencias } = useTema();
  const alturaDaHora = escalar(ALTURA_BASE_DA_HORA, fatorTexto);
  const calha = { width: escalar(LARGURA_DAS_HORAS, fatorTexto) };
  const horario = preferencias.horarioDeTrabalho;
  const [abertas, setAbertas] = useState<EscolhaDasHoras>({ antes: null, depois: null });
  const horas = horasDaGrade(itens, dias, horario, abertas);
  const colunas = colunasDaGrade(itens, dias, { alturaPorHora: alturaDaHora, alturaMinima: ALVO_TOQUE, horas });
  const altura = alturaDaGrade(alturaDaHora, horas.ate - horas.de);
  // O lugar das faixas "Mostrar 00:00 – 06:00", dentro da rolagem.
  const emCima = horas.antes ? ALTURA_DAS_HORAS_DE_FORA : 0;
  const embaixo = horas.depois ? ALTURA_DAS_HORAS_DE_FORA : 0;
  const barraFina = { dataSet: { rolagemFina: modo === 'ESCURO' && !preferencias.barrasEscuras ? 'clara' : 'tema' } } as object;
  const rolagem = useRef<ScrollView>(null);
  const rolouPara = useRef<string | null>(null);
  const agora = useAgora();
  const minutoDeAgora = minutoDoDiaEmBrasilia(agora);
  const umDia = dias.length === 1;
  const inicioDaGrade = horas.de * 60;
  const agoraNaGrade = minutoDeAgora >= inicioDaGrade && minutoDeAgora <= horas.ate * 60;

  const [diaRevelado, inicioRevelado, fimRevelado] = [revelar?.data, revelar?.inicio, revelar?.fim];
  // Ir até o dia sugerido troca o endereço, e os dias chegam uma pintura depois do pedido.
  const diaAVista = diaRevelado !== undefined && dias.includes(diaRevelado);
  // Rolagem inicial: uma vez por período (recarregar os itens não deve puxar a grade de volta) e antes da pintura, para a
  // grade já aparecer na hora certa.
  useLayoutEffect(() => {
    if (rolouPara.current === chaveDoPeriodo) return;
    rolouPara.current = chaveDoPeriodo;
    const minuto = dias.includes(hoje) && itens.length === 0 ? minutoDeAgora - 60 : minutoInicialDaGrade(itens, dias, horario.inicio * 60);
    // No dia da pessoa quem manda é o item do formulário, no meio da janela.
    const janela = enxuta ? rolagem.current?.getScrollableNode() as HTMLElement | undefined : undefined;
    if (janela && inicioRevelado !== undefined && fimRevelado !== undefined) {
      janela.scrollTop = emCima + posicaoDoMinuto((inicioRevelado + fimRevelado) / 2 - inicioDaGrade, alturaDaHora) - janela.clientHeight / 2;
      return;
    }
    // No começo da grade fica tudo em cima, com o botão das horas recolhidas à vista.
    rolagem.current?.scrollTo({ y: minuto <= inicioDaGrade ? 0 : emCima + posicaoDoMinuto(minuto - inicioDaGrade, alturaDaHora), animated: false });
  }, [alturaDaHora, chaveDoPeriodo, dias, emCima, enxuta, fimRevelado, hoje, horario.inicio, inicioDaGrade, inicioRevelado, itens, minutoDeAgora]);

  // Depois da rolagem inicial (a ordem dos dois importa quando a grade acabou de entrar na tela) e antes da pintura.
  const aoAchar = useRef(aoRevelar);
  useLayoutEffect(() => { aoAchar.current = aoRevelar; });
  const janelaDaGrade = useRef<View>(null);
  useLayoutEffect(() => {
    if (!diaAVista || inicioRevelado === undefined || fimRevelado === undefined) return;
    const coluna = (janelaDaGrade.current as unknown as HTMLElement | null)?.querySelector<HTMLElement>(`[data-coluna="${diaRevelado}"]`);
    const janela = rolagem.current?.getScrollableNode() as HTMLElement | undefined;
    if (!coluna || !janela) return;
    const topo = emCima + posicaoDoMinuto(inicioRevelado - inicioDaGrade, alturaDaHora);
    const base = emCima + posicaoDoMinuto(fimRevelado - inicioDaGrade, alturaDaHora);
    if (topo < janela.scrollTop || base > janela.scrollTop + janela.clientHeight) janela.scrollTop = topo - alturaDaHora;
    aoAchar.current?.(retanguloDaFaixa(coluna, { data: diaRevelado, inicio: inicioRevelado, fim: fimRevelado }, inicioDaGrade, alturaDaHora));
  }, [alturaDaHora, diaAVista, diaRevelado, emCima, fimRevelado, inicioDaGrade, inicioRevelado]);

  const podeMover = (item: ItemDoCalendario) => podeArrastar(item) && (!enxuta || item.chave === escolhido);
  const { area, arraste } = useArrasteNaGrade({
    podeMover, alturaDaHora, de: inicioDaGrade, ate: horas.ate * 60, itens, rolagem, aoMarcar: aoCriarNaFaixa, aoMudar: aoMudarHorario,
  });
  const fantasma = arraste ? { faixa: arraste.faixa, nome: arraste.item?.titulo } : marcada;

  const alternar = (lado: 'antes' | 'depois') => setAbertas((a) => ({ ...a, [lado]: !horas[lado]?.aberta }));
  const doBloco = { hoje, aoAbrir, escolhido, barraFina };

  const grade = (
    <View ref={janelaDaGrade} style={[estilos.moldura, enxuta ? estilos.cresce : umDia ? estilos.noLado : estilos.naAltura, { borderWidth: bordas.bloco, borderColor: cores.borda, backgroundColor: cores.superficie }]}>
      {/* Cabeçalho dos dias (a faixa do bloco) e a linha de dia inteiro. */}
      {enxuta ? null : <View style={[estilos.linha, estilos.faixa, { backgroundColor: cores.superficie3, borderBottomColor: cores.bordaCampo }]}>
        <View style={[estilos.calha, calha]} />
        {colunas.map((c) => {
          const ehHoje = c.data === hoje;
          const conteudo = <>
            <Texto variante="pequeno" cor={cores.textoSuave}>{DIAS_DA_SEMANA_CURTOS[diaDaSemanaIso(c.data) - 1]}</Texto>
            <NumeroDoDia dia={Number(c.data.slice(8, 10))} hoje={ehHoje} tamanho={32} grande />
          </>;
          return (
            <View key={c.data} style={[estilos.cabecalhoDoDia, { borderLeftColor: cores.divisor }]}>
              {aoAbrirDia && !umDia ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Abrir o dia ${dataComDiaDaSemana(c.data)}${ehHoje ? ', hoje' : ''}`}
                  onPress={() => aoAbrirDia(c.data)}
                  style={(e) => [estilos.botaoDoDia, sobre(e) && { backgroundColor: cores.superficie }]}>{conteudo}</Pressable>
              ) : <View style={estilos.botaoDoDia} accessibilityLabel={`${dataComDiaDaSemana(c.data)}${ehHoje ? ', hoje' : ''}`}>{conteudo}</View>}
            </View>
          );
        })}
        <FolgaDaBarra barraFina={barraFina} />
      </View>}
      {umDia ? null : <FaixaDeDiaInteiro colunas={colunas} larguraDaCalha={calha.width} aoVerDia={aoVerDia} aberta={diaTodoAberto} aoAbrirTudo={aoAbrirDiaTodo} {...doBloco} />}

      {/* A janela da rolagem é o que sobra da área da Agenda (a altura da janela), no máximo o dia inteiro. */}
      <View ref={area} style={[estilos.cresce, SEM_SELECAO]}>
      <ScrollView ref={rolagem} {...barraFina} style={[estilos.rolagem, LUGAR_DA_BARRA, { maxHeight: altura + emCima + embaixo }]} contentContainerStyle={[estilos.corpo, { paddingTop: emCima, paddingBottom: embaixo }]}>
        <View style={[estilos.calha, calha, { height: altura }]} aria-hidden>
          {ROTULOS_DAS_HORAS.map((h, i) => i === 0 || i < horas.de || i > horas.ate ? null : (
            <Texto key={h} variante="pequeno" cor={cores.textoSuave}
              // A primeira e a última ficam dentro da grade: fora dela, a faixa das horas recolhidas as cortaria.
              style={[estilos.hora, TABULAR, { top: Math.min(Math.max(0, (i - horas.de) * alturaDaHora - 9), altura - 18) }]}>{h}</Texto>
          ))}
        </View>
        {colunas.map((c) => (
          <View key={c.data} {...({ dataSet: { coluna: c.data } } as object)} style={[estilos.coluna, { height: altura, borderLeftColor: cores.divisor }]}>
            {/* Linhas das horas (decorativas) e o fundo clicável do horário vazio. */}
            {ROTULOS_DAS_HORAS.slice(horas.de, horas.ate).map((h, i) => <View key={h} pointerEvents="none"
              style={[estilos.linhaDaHora, { top: i * alturaDaHora, borderTopColor: cores.divisor }]} />)}
            {aoCriarNaFaixa && Platform.OS === 'web' ? (
              <Pressable accessible={false} focusable={false} tabIndex={-1} style={StyleSheet.absoluteFill}
                onPress={(e) => {
                  const faixa = faixaDoClique(c.data, horaDoPontoDaGrade(horas.de * alturaDaHora + pontoY(e), alturaDaHora));
                  const fundo = elementoDoToque(e);
                  if (fundo) aoCriarNaFaixa(faixa, retanguloDaFaixa(fundo, faixa, inicioDaGrade, alturaDaHora), true);
                }} />
            ) : null}
            {/* A pista dos blocos para em ~72 caracteres (tela larga: o Dia não estica o bloco por 2000 px); o fundo clicável e
                as linhas seguem na coluna toda. `box-none`: o clique fora dos blocos chega ao fundo e cria no horário. */}
            <View testID="pista-dos-blocos" pointerEvents="box-none" style={[estilos.pista, PISTA_SEM_CAMADA]}>
              {c.segmentos.map((s) => <Bloco key={s.chave} segmento={s} hoje={hoje} aoAbrir={aoAbrir} escolhido={s.item.chave === escolhido}
                esticavel={!!aoMudarHorario && Platform.OS === 'web' && podeMover(s.item)} />)}
              {/* A hora digitada pode cair nas horas recolhidas: ali não há onde marcar. */}
              {fantasma?.faixa.data === c.data && fantasma.faixa.fim > inicioDaGrade && fantasma.faixa.inicio < horas.ate * 60 ? <Fantasma faixa={fantasma.faixa} nome={fantasma.nome} de={inicioDaGrade} alturaDaHora={alturaDaHora} /> : null}
            </View>
            {c.data === hoje && agoraNaGrade ? (
              <View pointerEvents="none" aria-hidden style={[estilos.agora, { top: posicaoDoMinuto(minutoDeAgora - inicioDaGrade, alturaDaHora) }]}>
                <View style={[estilos.pontoDoAgora, { backgroundColor: cores.texto }]} />
                <View style={[estilos.linhaDoAgora, { backgroundColor: cores.texto }]} />
              </View>
            ) : null}
          </View>
        ))}
        {/* Por cima do conteúdo, no respiro que a rolagem reserva: as colunas seguem filhas diretas dela. */}
        {horas.antes ? <HorasDoLado {...horas.antes} de={0} ate={horario.inicio} aoTocar={() => alternar('antes')} calha={calha} lugar={{ top: 0 }} /> : null}
        {horas.depois ? <HorasDoLado {...horas.depois} de={horario.fim} ate={24} aoTocar={() => alternar('depois')} calha={calha} lugar={{ bottom: 0 }} /> : null}
      </ScrollView>
      {/* Por cima da janela da rolagem (não do conteúdo), sem pegar o clique: o horário embaixo continua criando. */}
      {vazio ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.vazio, { paddingLeft: calha.width }]}>
          <View style={[estilos.dica, { backgroundColor: cores.superficie, borderColor: cores.divisor }]} accessibilityLiveRegion="polite" aria-live="polite">
            <Texto variante="suave" style={estilos.textoDaDica}>{vazio}</Texto>
          </View>
        </View>
      ) : null}
      </View>
    </View>
  );
  return umDia && !enxuta ? (
    <View style={estilos.lado}>
      {grade}
      <ListaDeDiaInteiro itens={colunas[0].diaInteiro} alturaDaFaixa={ALTURA_DO_CABECALHO} {...doBloco} />
    </View>
  ) : grade;
}

/**
 * A faixa das horas fora do horário de trabalho: mostra ou recolhe a madrugada (em cima) e o fim da noite (embaixo). A seta
 * fica na coluna das horas, no prumo da seta de "Dia todo", e o texto logo ao lado; com algo marcado ali, diz quantos são.
 */
function HorasDoLado({ aberta, itens, de, ate, aoTocar, calha, lugar }: HorasDeFora & {
  de: number; ate: number; aoTocar: () => void; calha: ViewStyle; lugar: ViewStyle;
}) {
  const { cores } = useTema();
  const hora = (h: number) => `${String(h).padStart(2, '0')}:00`;
  const Seta = aberta ? ChevronUp : ChevronDown;
  const verbo = aberta ? 'Recolher' : 'Mostrar';
  const texto = `${hora(de)} – ${hora(ate)}${itens.length ? ` · ${resumoDosItens(itens)}` : ''}`;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${verbo} ${texto}`} aria-expanded={aberta} onPress={aoTocar}
      style={(e) => [estilos.horasDoLado, lugar, { backgroundColor: sobre(e) ? cores.sobre : cores.superficie2 }]}>
      <View style={[estilos.calha, calha, estilos.setaDasHoras]}><View style={estilos.desenhoDaSeta}><Seta size={16} color={cores.texto} aria-hidden /></View></View>
      <Texto variante="pequeno" cor={cores.texto} numberOfLines={1} style={[estilos.textoDasHoras, TABULAR]}>{itens.length ? texto : `${verbo} ${texto}`}</Texto>
    </Pressable>
  );
}

/**
 * O react-native-web dá `z-index: 0` a toda View, e a pista viraria uma camada própria: o bloco aberto pelo rótulo
 * (`zIndex` 10) ficaria embaixo da linha do "agora". `auto` devolve os blocos à camada da coluna, como antes da pista.
 * `auto` não está no tipo do React Native (o mesmo jeito do `sticky` na Comunidade).
 */
const PISTA_SEM_CAMADA = (Platform.OS === 'web' ? { zIndex: 'auto' } : {}) as unknown as ViewStyle;

/** Y do clique dentro da coluna (o fundo não tem filhos: `offsetY` na web é relativo a ele). */
function pontoY(e: GestureResponderEvent): number {
  const n = e.nativeEvent as unknown as { locationY?: number; offsetY?: number };
  return n.offsetY ?? n.locationY ?? 0;
}

/** O instante de agora, atualizado a cada minuto (a linha do "agora" anda sozinha). */
function useAgora(): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const relogio = setInterval(() => setAgora(new Date()), 60_000);
    return () => clearInterval(relogio);
  }, []);
  return agora;
}

/**
 * Lugar de um item com horário: o `BlocoDaAgenda` (o mesmo de todo item: faixa e fundo tonal na cor da agenda) posicionado
 * pelo segmento. Aberto (mouse ou foco), o lugar cresce por cima da grade e o bloco mostra o intervalo e o nome inteiros.
 */
function Bloco({ segmento: s, hoje, aoAbrir, escolhido, esticavel }: { segmento: SegmentoNaGrade; hoje: string; aoAbrir?: AoAbrirItem; escolhido: boolean; esticavel: boolean }) {
  const { cores } = useTema();
  const [aberto, setAberto] = useState(false);
  return (
    <View pointerEvents="box-none" {...({ dataSet: { item: s.item.chave } } as object)} style={[estilos.lugar, { top: s.topo, height: s.altura, left: `${s.esquerda * 100}%`, width: `${s.largura * 100}%` }, aberto && { height: undefined, minHeight: s.altura, zIndex: 10 }, !aoAbrir && esticavel && CURSOR_DE_ARRASTAR]}>
      <BlocoDaAgenda item={s.item} hoje={hoje} aoAbrir={aoAbrir} escolhido={escolhido} altura={s.altura} aoMudarAberto={setAberto} />
      {esticavel ? (
        <View aria-hidden {...({ dataSet: { borda: 'sim' } } as object)} style={[estilos.borda, CURSOR_DE_ESTICAR]}>
          {aberto ? <View style={[estilos.alca, { backgroundColor: cores.textoSuave }]} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** Onde o arraste vai cair (ou a janela "Criar" vai marcar): tracejado, com o horário e o nome escritos, por cima dos blocos. */
function Fantasma({ faixa, nome, de, alturaDaHora }: { faixa: FaixaDaGrade; nome?: string; de: number; alturaDaHora: number }) {
  const { cores } = useTema();
  return (
    <View testID="horario-marcado" pointerEvents="none" aria-hidden style={[estilos.fantasma, {
      top: posicaoDoMinuto(faixa.inicio - de, alturaDaHora), height: posicaoDoMinuto(faixa.fim - faixa.inicio, alturaDaHora), backgroundColor: cores.superficie3, borderColor: cores.texto,
    }]}>
      <Texto variante="pequeno" numberOfLines={1} style={[estilos.forte, TABULAR]}>{textoDaFaixa(faixa)}</Texto>
      {nome ? <Texto variante="pequeno" numberOfLines={1}>{nome}</Texto> : null}
    </View>
  );
}

/** Na grade se arrasta: texto selecionado viraria arraste nativo no próximo toque, e o `pointercancel` o perderia. */
const SEM_SELECAO = (Platform.OS === 'web' ? { userSelect: 'none' } : {}) as ViewStyle;

/** O cursor não está nos estilos do React Native. */
const CURSOR_DE_ESTICAR = (Platform.OS === 'web' ? { cursor: 'ns-resize' } : {}) as ViewStyle;

const CURSOR_DE_ARRASTAR = (Platform.OS === 'web' ? { cursor: 'grab' } : {}) as ViewStyle;

const estilos = StyleSheet.create({
  // Dia: a grade de horas e o "Dia inteiro" lado a lado (3:2); sem item de dia inteiro, só a grade, na largura toda.
  lado: { flexDirection: 'row', flexGrow: 1, flexShrink: 0, flexBasis: 360, gap: espaco(2) },
  horasDoLado: { position: 'absolute', left: 0, right: 0, height: ALTURA_DAS_HORAS_DE_FORA, flexDirection: 'row', alignItems: 'center' },
  setaDasHoras: { alignItems: 'flex-end', paddingRight: espaco(1) },
  desenhoDaSeta: { width: 32, alignItems: 'center' },
  textoDasHoras: { flexShrink: 1, marginLeft: espaco(1) },
  // Ocupa a área da Agenda; numa janela muito baixa para em 360 e a área rola.
  naAltura: { flexGrow: 1, flexShrink: 0, flexBasis: 360 },
  noLado: { flex: 3, minWidth: 0 },
  moldura: { borderRadius: RAIO, overflow: 'hidden' },
  cresce: { flex: 1, minHeight: 0 },
  rolagem: { flex: 1, minHeight: 0 },
  linha: { flexDirection: 'row', borderBottomWidth: 1 },
  faixa: { borderBottomWidth: LINHA_DA_FAIXA },
  calha: { flexShrink: 0 },
  cabecalhoDoDia: { flex: 1, minWidth: 0, borderLeftWidth: 1 },
  botaoDoDia: { minHeight: ALTURA_DO_CABECALHO, alignItems: 'center', justifyContent: 'center', paddingVertical: espaco(0.5), gap: 2 },
  pista: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, maxWidth: LARGURA_TEXTO_CORRIDO },
  corpo: { flexDirection: 'row' },
  vazio: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: espaco(2) },
  dica: { maxWidth: 420, paddingHorizontal: espaco(2), paddingVertical: espaco(1.5), borderRadius: RAIO, borderWidth: 1 },
  textoDaDica: { textAlign: 'center' },
  hora: { position: 'absolute', right: espaco(1), fontFamily: fontes.normal },
  coluna: { flex: 1, minWidth: 0, borderLeftWidth: 1, position: 'relative' },
  linhaDaHora: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1 },
  lugar: { position: 'absolute', padding: 1 },
  borda: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 10, alignItems: 'center', justifyContent: 'center' },
  alca: { width: 24, height: 3, borderRadius: 2 },
  fantasma: { position: 'absolute', left: 1, right: 1, zIndex: 20, borderWidth: 2, borderStyle: 'dashed', borderRadius: 4, paddingHorizontal: espaco(0.5), overflow: 'hidden' },
  forte: { fontFamily: fontes.semi },
  agora: { position: 'absolute', left: 0, right: 0, height: 2, flexDirection: 'row', alignItems: 'center' },
  pontoDoAgora: { width: 10, height: 10, borderRadius: 5, marginLeft: -5 },
  linhaDoAgora: { flex: 1, height: 2 },
});
