import { useEffect, useRef, useState } from 'react';
import { type GestureResponderEvent, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import {
  alturaDaGrade, colunasDaGrade, DIAS_DA_SEMANA_CURTOS, dataComDiaDaSemana, horaDoPontoDaGrade, type ItemDoCalendario, minutoDoDiaEmBrasilia,
  minutoInicialDaGrade, posicaoDoMinuto, ROTULOS_DAS_HORAS, type SegmentoNaGrade,
} from '../../dominio/agendaCalendario';
import { diaDaSemanaIso } from '../../dominio/formatos';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_TEXTO_CORRIDO, LINHA_DA_FAIXA, RAIO } from '../../tema/tokens';
import { useAteABaseDaJanela } from '../../ui/ateABaseDaJanela';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { TracoDeHoje } from '../../ui/TracoDeHoje';
import { type AoAbrirItem, BlocoDaAgenda } from './itemDaAgenda';

/** Altura de uma hora: 48 px, como no Google Agenda, vezes o tamanho do texto (o bloco de 1 h precisa de título e horário). O item tem no mínimo o alvo de toque (44 px). */
const ALTURA_BASE_DA_HORA = 48;
const LARGURA_DAS_HORAS = 52;
/** Quantos itens de dia inteiro cada dia mostra na faixa do topo da Semana antes do "+N". */
const DIA_INTEIRO_NA_SEMANA = 2;

interface Props {
  dias: readonly string[];
  itens: readonly ItemDoCalendario[];
  hoje: string;
  meus: boolean;
  /** A chave do período aberto: a rolagem inicial acontece uma vez por período, não a cada recarga. */
  chaveDoPeriodo: string;
  aoAbrir: AoAbrirItem;
  /** Tocar no cabeçalho do dia (na Semana) abre o Dia. */
  aoAbrirDia?: (data: string) => void;
  /** Clique num horário vazio (só no PC, com `AGENDA_ALTERAR`): abre o compromisso novo já com o dia e a hora (F13). */
  aoCriarNoHorario?: (data: string, hora: string) => void;
  /** Chave do item aberto na folha (`ItemDoCalendario.chave`): ganha o contorno forte. */
  escolhido?: string | null;
  /** Período sem nada: a dica no meio da janela da grade (`dicaDaGradeVazia`), que não segura o clique no horário. */
  vazio?: string | null;
}

/**
 * Dia e Semana no PC: uma coluna por dia, uma linha por hora, a faixa de "dia inteiro" no topo (as atualizações entram
 * aqui), os itens sobrepostos lado a lado (`colunasDaGrade`), a rolagem inicial em `minutoInicialDaGrade` (uma vez por
 * período) e a linha do "agora" no dia de hoje. O cabeçalho e a faixa ficam fora da rolagem. A grade é um bloco (borda do
 * bloco) e a linha dos dias é a faixa dele (`superficie3` com a linha forte embaixo); os itens são o nível de item.
 */
export function GradeDeHorarios({ dias, itens, hoje, meus, chaveDoPeriodo, aoAbrir, aoAbrirDia, aoCriarNoHorario, escolhido = null, vazio }: Props) {
  const { cores, bordas, marcaTexto, fatorTexto, modo, preferencias } = useTema();
  const alturaDaHora = escalar(ALTURA_BASE_DA_HORA, fatorTexto);
  const { height } = useWindowDimensions();
  const colunas = colunasDaGrade(itens, dias, { alturaPorHora: alturaDaHora, alturaMinima: ALVO_TOQUE });
  const altura = alturaDaGrade(alturaDaHora);
  // A janela da rolagem vai do topo dela até a base da janela, medida (15/12; antes a conta estimava 320 px acima dela e a
  // grade acabava 71 a 120 px antes da base em 1920×1080). Até a medida chegar, e no nativo, a estimativa de antes.
  const janelaDaGrade = useRef<View>(null);
  // A linha "Dia inteiro" (acima da grade) vem e vai com o período: relê o topo quando ela muda.
  const base = useAteABaseDaJanela(janelaDaGrade, `${chaveDoPeriodo}|${colunas.some((c) => c.diaInteiro.length)}`);
  const alturaDaJanela = Math.max(360, Math.min(altura, base.disponivel ?? height - 320));
  const barraFina = { dataSet: { rolagemFina: modo === 'ESCURO' && !preferencias.barrasEscuras ? 'clara' : 'tema' } } as object;
  const rolagem = useRef<ScrollView>(null);
  const rolouPara = useRef<string | null>(null);
  const agora = useAgora();
  const minutoDeAgora = minutoDoDiaEmBrasilia(agora);
  const umDia = dias.length === 1;
  // O item de dia inteiro aberto (nome inteiro ao passar o mouse ou focar) cai por cima da grade: a linha dele sobe.
  const [diaInteiroAberto, setDiaInteiroAberto] = useState(false);

  // Rolagem inicial: uma vez por período (voltar à tela recarrega os itens e não deve puxar a grade de volta).
  useEffect(() => {
    if (rolouPara.current === chaveDoPeriodo) return;
    rolouPara.current = chaveDoPeriodo;
    const minuto = dias.includes(hoje) && itens.length === 0 ? Math.max(0, minutoDeAgora - 60) : minutoInicialDaGrade(itens, dias);
    rolagem.current?.scrollTo({ y: posicaoDoMinuto(minuto, alturaDaHora), animated: false });
  }, [alturaDaHora, chaveDoPeriodo, dias, hoje, itens, minutoDeAgora]);

  return (
    <View style={[estilos.moldura, { borderWidth: bordas.bloco, borderColor: cores.borda, backgroundColor: cores.superficie }]}>
      {/* Cabeçalho dos dias (a faixa do bloco) e a linha de dia inteiro. */}
      <View style={[estilos.linha, estilos.faixa, { backgroundColor: cores.superficie3, borderBottomColor: cores.bordaCampo }]}>
        <View style={estilos.calha} />
        {colunas.map((c) => {
          const ehHoje = c.data === hoje;
          const dia = Number(c.data.slice(8, 10));
          const conteudo = <>
            <Texto variante="pequeno" cor={cores.textoSuave}>{DIAS_DA_SEMANA_CURTOS[diaDaSemanaIso(c.data) - 1]}</Texto>
            {/* Hoje: o número na cor da marca, sem círculo invertido, e o traço embaixo (a cor não fala sozinha). */}
            <View style={estilos.numero}>
              <Texto variante="bloco" numerico cor={ehHoje ? marcaTexto : cores.texto}>{String(dia)}</Texto>
              {ehHoje ? <TracoDeHoje /> : null}
            </View>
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
      </View>
      {colunas.some((c) => c.diaInteiro.length) ? (
        <View style={[estilos.linha, { borderBottomColor: cores.divisor }, diaInteiroAberto && estilos.porCima]}>
          <View style={[estilos.calha, estilos.rotuloDiaInteiro]}><Texto variante="pequeno" cor={cores.textoSuave}>Dia inteiro</Texto></View>
          {colunas.map((c) => {
            const limite = umDia ? c.diaInteiro.length : DIA_INTEIRO_NA_SEMANA;
            const visiveis = c.diaInteiro.length > limite ? c.diaInteiro.slice(0, limite - 1) : c.diaInteiro;
            const mais = c.diaInteiro.length - visiveis.length;
            return (
              <View key={c.data} style={[estilos.faixaDoDia, { borderLeftColor: cores.divisor }]}>
                {visiveis.map((item) => <ItemDeDiaInteiro key={item.chave} item={item} hoje={hoje} meus={meus} aoAbrir={aoAbrir} aoRotulo={setDiaInteiroAberto} escolhido={item.chave === escolhido} />)}
                {mais > 0 ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Mais ${mais} de dia inteiro em ${dataComDiaDaSemana(c.data)}. Abrir o dia`}
                    onPress={() => aoAbrirDia?.(c.data)} style={(e) => [estilos.mais, sobre(e) && { backgroundColor: cores.sobre }]}>
                    <Texto variante="pequeno" numerico>{`+${mais}`}</Texto>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {/* A janela da rolagem parte da altura da janela e cresce até a base da coluna (a lateral da Agenda mais alta; sem faixa
          vazia embaixo das colunas, 09/12), no máximo o dia inteiro. */}
      <View ref={janelaDaGrade} onLayout={base.aoMedir} style={estilos.cresce}>
      <ScrollView ref={rolagem} {...barraFina} style={{ flexBasis: alturaDaJanela, flexGrow: 1, flexShrink: 0, maxHeight: altura }} contentContainerStyle={estilos.corpo}>
        <View style={[estilos.calha, { height: altura }]} aria-hidden>
          {ROTULOS_DAS_HORAS.map((h, i) => i === 0 ? null : (
            <Texto key={h} variante="pequeno" numerico cor={cores.textoSuave}
              style={[estilos.hora, { top: i * alturaDaHora - 9 }]}>{h}</Texto>
          ))}
        </View>
        {colunas.map((c) => (
          <View key={c.data} style={[estilos.coluna, { height: altura, borderLeftColor: cores.divisor }]}>
            {/* Linhas das horas (decorativas) e o fundo clicável do horário vazio. */}
            {ROTULOS_DAS_HORAS.map((h, i) => <View key={h} pointerEvents="none"
              style={[estilos.linhaDaHora, { top: i * alturaDaHora, borderTopColor: cores.divisor }]} />)}
            {aoCriarNoHorario && Platform.OS === 'web' ? (
              <Pressable accessible={false} focusable={false} tabIndex={-1} style={StyleSheet.absoluteFill}
                onPress={(e) => aoCriarNoHorario(c.data, horaDoPontoDaGrade(pontoY(e), alturaDaHora))} />
            ) : null}
            {/* A pista dos blocos para em ~72 caracteres (tela larga: o Dia não estica o bloco por 2000 px); o fundo clicável e
                as linhas seguem na coluna toda. `box-none`: o clique fora dos blocos chega ao fundo e cria no horário. */}
            <View testID="pista-dos-blocos" pointerEvents="box-none" style={[estilos.pista, PISTA_SEM_CAMADA]}>
              {c.segmentos.map((s) => <Bloco key={s.chave} segmento={s} hoje={hoje} meus={meus} aoAbrir={aoAbrir} escolhido={s.item.chave === escolhido} />)}
            </View>
            {c.data === hoje ? (
              <View pointerEvents="none" aria-hidden style={[estilos.agora, { top: posicaoDoMinuto(minutoDeAgora, alturaDaHora) }]}>
                <View style={[estilos.pontoDoAgora, { backgroundColor: cores.texto }]} />
                <View style={[estilos.linhaDoAgora, { backgroundColor: cores.texto }]} />
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>
      {/* Por cima da janela da rolagem (não do conteúdo de 24 h), sem pegar o clique: o horário embaixo continua criando. */}
      {vazio ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.vazio]}>
          <View style={[estilos.dica, { backgroundColor: cores.superficie, borderColor: cores.divisor }]} accessibilityLiveRegion="polite" aria-live="polite">
            <Texto variante="suave" style={estilos.textoDaDica}>{vazio}</Texto>
          </View>
        </View>
      ) : null}
      </View>
    </View>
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
function Bloco({ segmento: s, hoje, meus, aoAbrir, escolhido }: { segmento: SegmentoNaGrade; hoje: string; meus: boolean; aoAbrir: AoAbrirItem; escolhido: boolean }) {
  const [aberto, setAberto] = useState(false);
  return (
    <View pointerEvents="box-none" style={[estilos.lugar, { top: s.topo, height: s.altura, left: `${s.esquerda * 100}%`, width: `${s.largura * 100}%` }, aberto && { height: undefined, minHeight: s.altura, zIndex: 10 }]}>
      <BlocoDaAgenda item={s.item} hoje={hoje} meus={meus} aoAbrir={aoAbrir} escolhido={escolhido} altura={s.altura} aoMudarAberto={setAberto} />
    </View>
  );
}

/**
 * Item de dia inteiro (evento ou atualização) na faixa do topo: o mesmo bloco, numa linha, com o status em selo ao lado do
 * título quando cabe, ou em ícone.
 */
function ItemDeDiaInteiro({ item, hoje, meus, aoAbrir, aoRotulo, escolhido }: { item: ItemDoCalendario; hoje: string; meus: boolean; aoAbrir: AoAbrirItem; aoRotulo: (aberto: boolean) => void; escolhido: boolean }) {
  const [aberto, setAberto] = useState(false);
  // Aberto, o item deixa o fluxo (a linha não muda de altura) e cresce por cima da grade com o nome inteiro.
  return (
    <View style={[estilos.reserva, aberto && estilos.porCima]}>
      <BlocoDaAgenda item={item} hoje={hoje} meus={meus} aoAbrir={aoAbrir} escolhido={escolhido} estiloAberto={estilos.soltoDoFluxo}
        aoMudarAberto={(v) => { setAberto(v); aoRotulo(v); }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  // Cresce na coluna principal da Agenda quando a lateral é mais alta (fora da linha com a lateral, nada sobra para crescer).
  moldura: { borderRadius: RAIO, overflow: 'hidden', flexGrow: 1 },
  cresce: { flexGrow: 1 },
  linha: { flexDirection: 'row', borderBottomWidth: 1 },
  faixa: { borderBottomWidth: LINHA_DA_FAIXA },
  calha: { width: LARGURA_DAS_HORAS, flexShrink: 0 },
  rotuloDiaInteiro: { justifyContent: 'center', paddingHorizontal: espaco(0.5) },
  cabecalhoDoDia: { flex: 1, minWidth: 0, borderLeftWidth: 1 },
  botaoDoDia: { minHeight: ALVO_TOQUE + espaco(2), alignItems: 'center', justifyContent: 'center', paddingVertical: espaco(0.5), gap: 2 },
  numero: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  faixaDoDia: { flex: 1, minWidth: 0, borderLeftWidth: 1, padding: 2, gap: 2 },
  pista: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, maxWidth: LARGURA_TEXTO_CORRIDO },
  // O item de dia inteiro para na mesma largura da pista dos blocos.
  reserva: { minHeight: ALVO_TOQUE, maxWidth: LARGURA_TEXTO_CORRIDO },
  porCima: { zIndex: 30 },
  soltoDoFluxo: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 30 },
  mais: { minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(0.75), borderRadius: 4 },
  corpo: { flexDirection: 'row' },
  vazio: { alignItems: 'center', justifyContent: 'center', paddingLeft: LARGURA_DAS_HORAS, paddingHorizontal: espaco(2) },
  dica: { maxWidth: 420, paddingHorizontal: espaco(2), paddingVertical: espaco(1.5), borderRadius: RAIO, borderWidth: 1 },
  textoDaDica: { textAlign: 'center' },
  hora: { position: 'absolute', right: espaco(1), fontFamily: fontes.normal },
  coluna: { flex: 1, minWidth: 0, borderLeftWidth: 1, position: 'relative' },
  linhaDaHora: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1 },
  lugar: { position: 'absolute', padding: 1 },
  agora: { position: 'absolute', left: 0, right: 0, height: 2, flexDirection: 'row', alignItems: 'center' },
  pontoDoAgora: { width: 10, height: 10, borderRadius: 5, marginLeft: -5 },
  linhaDoAgora: { flex: 1, height: 2 },
});
