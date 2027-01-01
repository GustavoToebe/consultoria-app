import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import { type ColunaDoDia, dataComDiaDaSemana, type ItemDoCalendario, itensDaCelula } from '../../dominio/agendaCalendario';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LINHA_DA_FAIXA, RAIO } from '../../tema/tokens';
import { elementoDaWeb } from '../../ui/Balao';
import { Grade } from '../../ui/Grade';
import { IconeBotao } from '../../ui/IconeBotao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useTeclado } from '../../ui/usoWeb';
import { type AoAbrirItem, ALTURA_COMPACTA, BlocoDaAgenda, elementoDoToque, INICIO_DO_TEXTO } from './itemDaAgenda';
import { resumoDosItens } from './ItensDoDia';
import { TABULAR } from './NumeroDoDia';

/** Linhas de cada dia na Semana: 5 itens, ou 4 e o "+N". */
const LINHAS_NA_SEMANA = 5;
/** Expandida, a faixa para nesta parte da janela e rola: a grade de horas continua à vista. */
const PARTE_DA_JANELA = 0.4;
/** No Dia, cada item de dia inteiro ocupa uma coluna de pelo menos isto. */
const COLUNA_DO_ITEM = 280;

interface DosItens { hoje: string; aoAbrir?: AoAbrirItem; escolhido: string | null; barraFina: object }

/**
 * "Dia todo" da Semana (22/12): até 5 itens por dia ou 4 e o "+7", que abre a lista só daquele dia. Com algo escondido, a seta
 * na coluna das horas mostra tudo na própria faixa (até 40% da janela, com rolagem por dentro; Esc recolhe). O rótulo tem o
 * desenho das horas e fica na altura do primeiro item; a seta, na da última linha. Some quando a semana não tem item de dia inteiro.
 */
export function FaixaDeDiaInteiro({ colunas, larguraDaCalha, aoVerDia, barraFina, aberta: escolhaAberta, aoAbrirTudo, ...dosItens }: DosItens & {
  colunas: readonly ColunaDoDia[]; larguraDaCalha: number; aoVerDia: (data: string, origem: HTMLElement | null) => void;
  /** A escolha da pessoa, que vale entre as semanas (mora na `TelaDaAgenda`). */
  aberta: boolean; aoAbrirTudo: (aberta: boolean) => void;
}) {
  const { cores } = useTema();
  const { height } = useWindowDimensions();
  // O item aberto (nome inteiro ao passar o mouse ou focar) cai por cima da grade: a faixa inteira sobe.
  const [itemAberto, setItemAberto] = useState(false);
  const faixa = useRef<View>(null);
  const recolhidos = colunas.map((c) => itensDaCelula(c.diaInteiro, LINHAS_NA_SEMANA));
  const escondidos = recolhidos.reduce((soma, r) => soma + r.mais, 0);
  const aberta = escolhaAberta && escondidos > 0;
  useTeclado(aberta, ({ key, alvo }) => {
    const no = elementoDaWeb(faixa.current);
    if (key !== 'Escape' || !alvo || !no?.contains(alvo)) return false;
    aoAbrirTudo(false);
    // O item focado pode sair da tela: o foco fica na seta.
    no.querySelector<HTMLElement>('[aria-expanded]')?.focus();
    return true;
  });
  if (!colunas.some((c) => c.diaInteiro.length)) return null;
  const dias = colunas.map((c, i) => {
    const { visiveis, mais } = aberta ? { visiveis: c.diaInteiro, mais: 0 } : recolhidos[i];
    return (
      <View key={c.data} style={[estilos.dia, { borderLeftColor: cores.divisor }]}>
        {visiveis.map((item) => <ItemDaFaixa key={item.chave} item={item} {...dosItens} aoRotulo={setItemAberto} />)}
        {mais > 0 ? <BotaoMais data={c.data} mais={mais} aoTocar={aoVerDia} /> : null}
      </View>
    );
  });
  const rotuloDaSeta = aberta ? 'Mostrar menos' : `Mostrar todos (mais ${escondidos})`;
  return (
    <View ref={faixa} testID="faixa-de-dia-inteiro" style={[estilos.linha, { borderBottomColor: cores.divisor }, itemAberto && estilos.porCima]}>
      <View style={[estilos.calha, { width: larguraDaCalha }]}>
        <View style={estilos.rotulo}><Texto variante="pequeno" cor={cores.textoSuave} numberOfLines={1} style={[estilos.normal, TABULAR]}>Dia todo</Texto></View>
        {escondidos > 0 ? (
          <View style={estilos.seta}>
            <IconeBotao Icone={aberta ? ChevronUp : ChevronDown} rotulo={rotuloDaSeta} dica={rotuloDaSeta} expandido={aberta} compacto aoTocar={() => aoAbrirTudo(!aberta)} />
          </View>
        ) : null}
      </View>
      {aberta
        ? <ScrollView {...barraFina} style={[LUGAR_DA_BARRA, { maxHeight: Math.round(height * PARTE_DA_JANELA) }]} contentContainerStyle={estilos.emLinha}>{dias}</ScrollView>
        : <>{dias}<FolgaDaBarra barraFina={barraFina} /></>}
    </View>
  );
}

/** Web: o lugar da barra de rolagem fica sempre reservado, para os dias terem a mesma largura com e sem ela. */
export const LUGAR_DA_BARRA = (Platform.OS === 'web' ? { scrollbarGutter: 'stable' } : {}) as ViewStyle;

/** O mesmo lugar à direita das linhas que não rolam (o cabeçalho dos dias e a faixa recolhida): as colunas ficam no prumo das horas. */
export const FolgaDaBarra = ({ barraFina }: { barraFina: object }) => <View {...barraFina} aria-hidden style={[estilos.folga, LUGAR_DA_BARRA]} />;

function BotaoMais({ data, mais, aoTocar }: { data: string; mais: number; aoTocar: (data: string, origem: HTMLElement | null) => void }) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Mais ${mais} de dia inteiro em ${dataComDiaDaSemana(data)}. Ver todos`}
      onPress={(e) => aoTocar(data, elementoDoToque(e))} style={(e) => [estilos.mais, sobre(e) && { backgroundColor: cores.sobre }]}>
      <Texto variante="pequeno" style={[estilos.forte, TABULAR]}>{`+${mais}`}</Texto>
    </Pressable>
  );
}

function ItemDaFaixa({ item, escolhido, aoRotulo, ...resto }: Omit<DosItens, 'barraFina'> & { item: ItemDoCalendario; aoRotulo: (aberto: boolean) => void }) {
  const [aberto, setAberto] = useState(false);
  // Aberto, o item deixa o fluxo (a linha não muda de altura) e cresce por cima da grade com o nome inteiro.
  return (
    <View style={[estilos.reserva, aberto && estilos.porCima]}>
      <BlocoDaAgenda {...resto} item={item} escolhido={item.chave === escolhido} compacto estiloAberto={estilos.soltoDoFluxo}
        aoMudarAberto={(v) => { setAberto(v); aoRotulo(v); }} />
    </View>
  );
}

/**
 * "Dia inteiro" do Dia (22/12): a área à direita da grade de horas, com a contagem por tipo na faixa e os itens em lista (em
 * colunas quando a largura deixa), com rolagem própria. Sem nada, some: a coluna vazia seria uma faixa vazia (regra de 08/12).
 */
export function ListaDeDiaInteiro({ itens, hoje, aoAbrir, escolhido, barraFina, alturaDaFaixa }: DosItens & { itens: readonly ItemDoCalendario[]; alturaDaFaixa: number }) {
  const { cores, bordas } = useTema();
  if (!itens.length) return null;
  return (
    <View testID="dia-inteiro" style={[estilos.bloco, { borderWidth: bordas.bloco, borderColor: cores.borda, backgroundColor: cores.superficie }]}>
      <View style={[estilos.faixa, { minHeight: alturaDaFaixa, backgroundColor: cores.superficie3, borderBottomColor: cores.bordaCampo }]}>
        <Texto variante="bloco" nivel={2}>Dia inteiro</Texto>
        <Texto variante="suave" style={TABULAR}>{resumoDosItens(itens)}</Texto>
      </View>
      <ScrollView {...barraFina} style={estilos.rolagem} contentContainerStyle={estilos.lista}>
        <Grade gap={espaco(0.75)} colunas={(l) => Math.max(1, Math.floor((l + espaco(0.75)) / (COLUNA_DO_ITEM + espaco(0.75))))}>
          {itens.map((item) => <BlocoDaAgenda key={item.chave} item={item} hoje={hoje} aoAbrir={aoAbrir} escolhido={item.chave === escolhido} statusEmbaixo />)}
        </Grade>
      </ScrollView>
    </View>
  );
}

/** Em volta dos itens de cada dia. */
const RESPIRO_DA_FAIXA = 2;
/** O que o alvo do `IconeBotao` tem a mais que o desenho compacto, de cada lado. */
const SOBRA_DO_ALVO = (ALVO_TOQUE - ALTURA_COMPACTA) / 2;

const estilos = StyleSheet.create({
  // Acima da grade: o alvo de 44 da seta passa um pouco da borda de baixo.
  linha: { flexDirection: 'row', borderBottomWidth: 1, flexShrink: 0, zIndex: 1 },
  folga: { overflow: 'hidden', flexShrink: 0 },
  emLinha: { flexDirection: 'row' },
  calha: { flexShrink: 0 },
  rotulo: { height: ALTURA_COMPACTA, marginTop: RESPIRO_DA_FAIXA, paddingRight: espaco(1), alignItems: 'flex-end', justifyContent: 'center' },
  normal: { fontFamily: fontes.normal },
  // O desenho de 32 no prumo das horas (8 px da grade) e da última linha; o alvo de 44 sobra em volta.
  seta: { position: 'absolute', right: espaco(1) - SOBRA_DO_ALVO, bottom: RESPIRO_DA_FAIXA - SOBRA_DO_ALVO },
  dia: { flex: 1, minWidth: 0, borderLeftWidth: 1, padding: RESPIRO_DA_FAIXA, gap: 2 },
  reserva: { minHeight: ALTURA_COMPACTA },
  porCima: { zIndex: 30 },
  soltoDoFluxo: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 30 },
  mais: { minHeight: ALTURA_COMPACTA, justifyContent: 'center', paddingLeft: INICIO_DO_TEXTO, borderRadius: 4 },
  forte: { fontFamily: fontes.semi },
  // Grade de horas e dia inteiro na proporção 3:2 (`GradeDeHorarios`).
  bloco: { flex: 2, minWidth: 0, borderRadius: RAIO, overflow: 'hidden' },
  faixa: { justifyContent: 'center', gap: 2, paddingHorizontal: espaco(2), paddingVertical: espaco(0.5), borderBottomWidth: LINHA_DA_FAIXA },
  rolagem: { flex: 1, minHeight: 0 },
  lista: { padding: espaco(1) },
});
