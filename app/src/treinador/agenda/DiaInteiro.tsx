import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { type ColunaDoDia, dataComDiaDaSemana, type ItemDoCalendario, itensDaCelula } from '../../dominio/agendaCalendario';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LINHA_DA_FAIXA, RAIO } from '../../tema/tokens';
import { Grade } from '../../ui/Grade';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { type AoAbrirItem, ALTURA_COMPACTA, BlocoDaAgenda, elementoDoToque } from './itemDaAgenda';
import { resumoDosItens } from './ItensDoDia';
import { TABULAR } from './NumeroDoDia';

/** Linhas de cada dia na Semana: 4 itens e o "+N" (o quinto aparece no lugar do "+1"). */
const LINHAS_NA_SEMANA = 5;
/** Expandida, a faixa para nesta parte da janela e rola: a grade de horas continua à vista. */
const PARTE_DA_JANELA = 0.4;
/** No Dia, cada item de dia inteiro ocupa uma coluna de pelo menos isto. */
const COLUNA_DO_ITEM = 280;

interface DosItens { hoje: string; meus: boolean; aoAbrir: AoAbrirItem; escolhido: string | null; barraFina: object }

/**
 * "Dia inteiro" da Semana (22/12): até 4 itens por dia, o "+3" que abre a lista do dia e, com algo escondido, "Expandir", que
 * mostra todos na própria faixa (com rolagem). Some quando a semana não tem item de dia inteiro.
 */
export function FaixaDeDiaInteiro({ colunas, larguraDaCalha, aoVerDia, barraFina, ...dosItens }: DosItens & {
  colunas: readonly ColunaDoDia[]; larguraDaCalha: number; aoVerDia: (data: string, origem: HTMLElement | null) => void;
}) {
  const { cores } = useTema();
  const { height } = useWindowDimensions();
  const [expandida, setExpandida] = useState(false);
  // O item aberto (nome inteiro ao passar o mouse ou focar) cai por cima da grade: a faixa inteira sobe.
  const [itemAberto, setItemAberto] = useState(false);
  if (!colunas.some((c) => c.diaInteiro.length)) return null;
  const temMais = colunas.some((c) => c.diaInteiro.length > LINHAS_NA_SEMANA);
  const aberta = expandida && temMais;
  const Seta = aberta ? ChevronUp : ChevronDown;
  const dias = colunas.map((c) => {
    const { visiveis, mais } = itensDaCelula(c.diaInteiro, aberta ? c.diaInteiro.length : LINHAS_NA_SEMANA);
    return (
      <View key={c.data} style={[estilos.dia, { borderLeftColor: cores.divisor }]}>
        {visiveis.map((item) => <ItemDaFaixa key={item.chave} item={item} {...dosItens} aoRotulo={setItemAberto} />)}
        {mais > 0 ? <BotaoMais data={c.data} mais={mais} aoTocar={aoVerDia} /> : null}
      </View>
    );
  });
  return (
    <View testID="faixa-de-dia-inteiro" style={[estilos.linha, { borderBottomColor: cores.divisor }, itemAberto && estilos.porCima]}>
      <View style={[estilos.calha, { width: larguraDaCalha }]}>
        <Texto variante="pequeno" cor={cores.textoSuave}>Dia inteiro</Texto>
        {temMais ? (
          <Pressable accessibilityRole="button" accessibilityLabel={aberta ? 'Recolher dia inteiro' : 'Expandir dia inteiro'} aria-expanded={aberta}
            onPress={() => setExpandida(!aberta)} style={(e) => [estilos.expandir, sobre(e) && { backgroundColor: cores.sobre }]}>
            <Seta size={16} color={cores.texto} aria-hidden />
            <Texto variante="pequeno" numberOfLines={1} style={estilos.forte}>{aberta ? 'Recolher' : 'Expandir'}</Texto>
          </Pressable>
        ) : null}
      </View>
      {aberta ? <ScrollView {...barraFina} style={{ maxHeight: Math.round(height * PARTE_DA_JANELA) }} contentContainerStyle={estilos.emLinha}>{dias}</ScrollView> : dias}
    </View>
  );
}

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
export function ListaDeDiaInteiro({ itens, hoje, meus, aoAbrir, escolhido, barraFina, alturaDaFaixa }: DosItens & { itens: readonly ItemDoCalendario[]; alturaDaFaixa: number }) {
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
          {itens.map((item) => <BlocoDaAgenda key={item.chave} item={item} hoje={hoje} meus={meus} aoAbrir={aoAbrir} escolhido={item.chave === escolhido} statusEmbaixo />)}
        </Grade>
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', borderBottomWidth: 1, flexShrink: 0 },
  emLinha: { flexDirection: 'row' },
  calha: { flexShrink: 0, paddingHorizontal: espaco(0.5), paddingTop: espaco(0.75) },
  expandir: { minHeight: ALVO_TOQUE, marginHorizontal: -espaco(0.5), alignItems: 'center', justifyContent: 'center', borderRadius: 4 },
  dia: { flex: 1, minWidth: 0, borderLeftWidth: 1, padding: 2, gap: 2 },
  reserva: { minHeight: ALTURA_COMPACTA },
  porCima: { zIndex: 30 },
  soltoDoFluxo: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 30 },
  mais: { minHeight: ALTURA_COMPACTA, justifyContent: 'center', paddingHorizontal: espaco(0.75), borderRadius: 4 },
  forte: { fontFamily: fontes.semi },
  // Grade de horas e dia inteiro na proporção 3:2 (`GradeDeHorarios`).
  bloco: { flex: 2, minWidth: 0, borderRadius: RAIO, overflow: 'hidden' },
  faixa: { justifyContent: 'center', gap: 2, paddingHorizontal: espaco(2), paddingVertical: espaco(0.5), borderBottomWidth: LINHA_DA_FAIXA },
  rolagem: { flex: 1, minHeight: 0 },
  lista: { padding: espaco(1) },
});
