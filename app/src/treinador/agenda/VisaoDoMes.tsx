import { CircleAlert, ClipboardCheck } from 'lucide-react-native';
import { useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  agruparPorDia, type CelulaDoDia, DIAS_DA_SEMANA_CURTOS, dataComDiaDaSemana, type ItemDoCalendario, semanasDoMes, tituloCurto,
} from '../../dominio/agendaCalendario';
import { horasDoItemDoCalendario } from '../../dominio/agendaDoInicio';
import { textoDoItemNoMes } from '../../dominio/agendaLegivel';
import { estadoDoItem, linhasDaCelula, linhasQueCabem } from '../../dominio/agendaPorDia';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LINHA_DA_FAIXA, RAIO } from '../../tema/tokens';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { elementoDoToque, IconeDoStatus, IconeDoTipo, seloCurtoDoItem, useCorDaAgenda, useCoresDoBloco } from './itemDaAgenda';
import { IconeDoGoogle } from '../googleAgenda/PecasDoGoogle';
import { NumeroDoDia, TABULAR } from './NumeroDoDia';

/** Altura de cada linha de item na célula (vezes o tamanho do texto) e o vão entre elas. */
const LINHA_DO_ITEM = 24;
const VAO = 2;
const NUMERO = 28;
/** O que há em cima dos itens: o respiro da célula, o número do dia e o vão. */
const TOPO_DOS_ITENS = espaco(0.5) + NUMERO + VAO;
/** Célula mais estreita que isto não desenha o ícone do tipo: o texto fica com o espaço (o do status continua). */
const LARGURA_PARA_O_TIPO = 120;
/** Pontos por célula no Mês do celular (um por agenda que tem item no dia). */
const PONTOS_NA_CELULA = 3;

interface Props {
  data: string;
  hoje: string;
  itens: readonly ItemDoCalendario[];
  /** `compacta` = celular: pontos coloridos e a lista do dia tocado embaixo (quem chama a desenha). */
  compacta: boolean;
  /** PC: abre o Dia. Celular: escolhe o dia (a lista embaixo muda). */
  aoTocarDia: (data: string) => void;
  /** PC: junta as atualizações do dia numa linha ("11 atualizações"; preferência, ligada por padrão). */
  agrupar?: boolean;
  /** PC: o "+8" e o grupo abrem a lista do dia (inteira ou só as atualizações) ao lado do que foi tocado. */
  aoVerDia?: (data: string, origem: HTMLElement | null, soAtualizacoes: boolean) => void;
}

const quantos = (n: number) => (n === 0 ? 'nada marcado' : n === 1 ? '1 item' : `${n} itens`);

/**
 * Mês em grade de 7 colunas (segunda a domingo). No PC só as semanas que têm dia do mês (4 a 6) dividem a altura e cada célula mostra quantos
 * itens couberem (`linhasQueCabem`; 22/12): o bloco tonal da agenda com a hora antes do nome, as atualizações numa linha só e o
 * "+8", que abre a lista do dia. A célula é um botão que abre o Dia. No celular, o número do dia com até 3 pontos nas cores das
 * agendas, e o toque escolhe o dia. O nome do botão é a data por extenso com quantos itens há. O mês é um bloco (borda do
 * bloco) e a linha dos dias da semana é a faixa dele.
 */
export function VisaoDoMes({ data, hoje, itens, compacta, aoTocarDia, agrupar = false, aoVerDia }: Props) {
  const { cores, bordas, fatorTexto } = useTema();
  const asSeis = semanasDoMes(data, hoje, { data: compacta ? data : undefined });
  // PC: a semana inteira do mês vizinho sai, e a altura dela vira mais um item em cada célula.
  const semanas = compacta ? asSeis : asSeis.filter((s) => s.some((c) => c.doMes));
  const de = semanas[0][0].data;
  const ate = semanas[semanas.length - 1][6].data;
  const porDia = new Map(agruparPorDia(itens, de, ate).map((d) => [d.data, d.itens]));
  // A altura da semana não depende dos itens (`flexBasis` 0): medir uma basta, e antes da pintura, para os itens não pularem.
  const umaSemana = useRef<View>(null);
  const [semana, setSemana] = useState({ altura: 0, largura: 0 });
  useLayoutEffect(() => {
    const caixa = umaSemana.current?.getBoundingClientRect?.();
    if (caixa) setSemana({ altura: caixa.height, largura: caixa.width });
  }, [semanas.length]);
  const alturaDaLinha = escalar(LINHA_DO_ITEM, fatorTexto);
  const linhas = linhasQueCabem(semana.altura - TOPO_DOS_ITENS - VAO, alturaDaLinha, VAO);
  return (
    // PC: o mês vai até a base da coluna principal (sem faixa vazia embaixo das colunas, 09/12) e as semanas dividem a altura.
    <View style={[estilos.moldura, !compacta && estilos.cresce, { borderWidth: bordas.bloco, borderColor: cores.borda, backgroundColor: cores.superficie }]}>
      <View style={[estilos.semana, estilos.faixa, { backgroundColor: cores.superficie3, borderBottomColor: cores.bordaCampo }]}>
        {DIAS_DA_SEMANA_CURTOS.map((d) => (
          <View key={d} style={estilos.cabecalho} aria-hidden>
            <Texto variante="pequeno" style={estilos.forte}>{d}</Texto>
          </View>
        ))}
      </View>
      {semanas.map((s, i) => (
        <View key={s[0].data} ref={i === 0 ? umaSemana : undefined} testID={compacta ? undefined : 'semana-do-mes'}
          onLayout={i === 0 && !compacta ? (e) => { const { height, width } = e.nativeEvent.layout; setSemana({ altura: height, largura: width }); } : undefined}
          style={[estilos.semana, !compacta && estilos.semanaAlta, { borderBottomColor: cores.divisor }]}>
          {s.map((celula) => {
            const doDia = porDia.get(celula.data) ?? [];
            return compacta
              ? <CelulaCompacta key={celula.data} celula={celula} itens={doDia} aoTocar={() => aoTocarDia(celula.data)} />
              : <Celula key={celula.data} celula={celula} itens={doDia} hoje={hoje} linhas={linhas} alturaDaLinha={alturaDaLinha} agrupar={agrupar}
                comTipo={semana.largura / 7 >= LARGURA_PARA_O_TIPO} aoTocar={() => aoTocarDia(celula.data)} aoVerDia={aoVerDia} />;
          })}
        </View>
      ))}
    </View>
  );
}

const rotuloDaCelula = (c: CelulaDoDia, n: number) => `${dataComDiaDaSemana(c.data)}${c.hoje ? ', hoje' : ''}, ${quantos(n)}`;

function CelulaCompacta({ celula, itens, aoTocar }: { celula: CelulaDoDia; itens: readonly ItemDoCalendario[]; aoTocar: () => void }) {
  const { cores } = useTema();
  const corDe = useCorDaAgenda();
  const coresDoDia = [...new Set(itens.map((i) => i.cor))].slice(0, PONTOS_NA_CELULA);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotuloDaCelula(celula, itens.length)} accessibilityState={{ selected: celula.selecionado }}
      aria-selected={celula.selecionado} onPress={aoTocar} style={(e) => [estilos.celulaCompacta, sobre(e) && { backgroundColor: cores.sobre }]}>
      <NumeroDoDia dia={celula.dia} hoje={celula.hoje} marcado={celula.selecionado} apagado={!celula.doMes} tamanho={NUMERO} />
      <View style={estilos.pontos} aria-hidden>
        {coresDoDia.map((c) => <View key={c} style={[estilos.ponto, { backgroundColor: corDe(c) }]} />)}
      </View>
    </Pressable>
  );
}

interface PropsDaCelula {
  celula: CelulaDoDia;
  itens: readonly ItemDoCalendario[];
  hoje: string;
  /** Quantas linhas cabem embaixo do número. */
  linhas: number;
  alturaDaLinha: number;
  agrupar: boolean;
  comTipo: boolean;
  aoTocar: () => void;
  aoVerDia: Props['aoVerDia'];
}

/**
 * A célula do PC. O grupo das atualizações e o "+N" são botões próprios, irmãos do botão da célula (botão dentro de botão não
 * existe) e postos por cima do lugar que ela reserva para eles.
 */
function Celula({ celula, itens, hoje, linhas, alturaDaLinha, agrupar, comTipo, aoTocar, aoVerDia }: PropsDaCelula) {
  const { cores } = useTema();
  const { grupo, visiveis, mais } = linhasDaCelula(itens, linhas, agrupar);
  const porExtenso = dataComDiaDaSemana(celula.data);
  const naLinha = (i: number) => ({ top: TOPO_DOS_ITENS + i * (alturaDaLinha + VAO), height: alturaDaLinha });
  return (
    <View style={[estilos.celula, { borderLeftColor: cores.divisor }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${rotuloDaCelula(celula, itens.length)}. Abrir o dia`} onPress={aoTocar}
        style={(e) => [estilos.botaoDaCelula, sobre(e) && { backgroundColor: cores.sobre }]}>
        <View style={estilos.noMeio}><NumeroDoDia dia={celula.dia} hoje={celula.hoje} apagado={!celula.doMes} tamanho={NUMERO} /></View>
        <View style={estilos.chips} aria-hidden>
          {grupo ? <View style={{ height: alturaDaLinha }} /> : null}
          {visiveis.map((item) => <ItemNaCelula key={item.chave} item={item} hoje={hoje} altura={alturaDaLinha} comTipo={comTipo} />)}
        </View>
      </Pressable>
      {grupo ? <GrupoDeAtualizacoes itens={grupo} comTipo={comTipo} data={porExtenso} lugar={naLinha(0)} aoTocar={(no) => aoVerDia?.(celula.data, no, true)} /> : null}
      {mais > 0 ? <BotaoMais mais={mais} data={porExtenso} lugar={naLinha(visiveis.length + (grupo ? 1 : 0))} aoTocar={(no) => aoVerDia?.(celula.data, no, false)} /> : null}
    </View>
  );
}

function ItemNaCelula({ item, hoje, altura, comTipo }: { item: ItemDoCalendario; hoje: string; altura: number; comTipo: boolean }) {
  const { cores } = useTema();
  const coresDe = useCoresDoBloco();
  const corDe = useCorDaAgenda();
  const estado = estadoDoItem(item);
  const selo = estado ? seloCurtoDoItem(item, hoje) : null;
  return (
    <View style={[estilos.item, { height: altura }, coresDe(item.cor, false, false, estado)]}>
      {selo ? <IconeDoStatus selo={selo} /> : comTipo ? <IconeDoTipo item={item} cor={corDe(item.cor)} tamanho={14} /> : null}
      <Texto variante="pequeno" cor={estado === 'concluida' ? cores.textoSuave : cores.texto} numberOfLines={1}
        style={[estilos.textoDoItem, TABULAR, item.cancelado && estilos.riscado]}>
        {textoDoItemNoMes({
          titulo: tituloCurto(item), diaInteiro: item.diaInteiro, origem: item.origem, cancelado: item.cancelado,
          inicioCurto: horasDoItemDoCalendario(item)?.hora ?? '',
        })}
      </Texto>
      {item.google && comTipo ? <IconeDoGoogle size={12} color={cores.textoSuave} /> : null}
    </View>
  );
}

type Lugar = { top: number; height: number };

function GrupoDeAtualizacoes({ itens, comTipo, data, lugar, aoTocar }: { itens: readonly ItemDoCalendario[]; comTipo: boolean; data: string; lugar: Lugar; aoTocar: (origem: HTMLElement | null) => void }) {
  const { cores } = useTema();
  const coresDe = useCoresDoBloco();
  const corDe = useCorDaAgenda();
  const atrasadas = itens.filter((i) => estadoDoItem(i) === 'atrasada').length;
  const texto = `${itens.length} atualizações`;
  return (
    <Pressable accessibilityRole="button" onPress={(e) => aoTocar(elementoDoToque(e))}
      accessibilityLabel={`${texto} em ${data}${atrasadas ? `, ${atrasadas} ${atrasadas === 1 ? 'atrasada' : 'atrasadas'}` : ''}. Ver todas`}
      style={(e) => [estilos.item, estilos.porCima, lugar, coresDe(itens[0].cor, sobre(e), false)]}>
      {atrasadas ? <CircleAlert size={14} color={cores.perigo} strokeWidth={2.5} aria-hidden />
        : comTipo ? <ClipboardCheck size={14} color={corDe(itens[0].cor)} strokeWidth={2.25} aria-hidden /> : null}
      <Texto variante="pequeno" cor={cores.texto} numberOfLines={1} style={[estilos.textoDoItem, comTipo && estilos.forte, TABULAR]}>{texto}</Texto>
    </Pressable>
  );
}

function BotaoMais({ mais, data, lugar, aoTocar }: { mais: number; data: string; lugar: Lugar; aoTocar: (origem: HTMLElement | null) => void }) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Mais ${mais} em ${data}. Ver todos`} onPress={(e) => aoTocar(elementoDoToque(e))}
      style={(e) => [estilos.mais, estilos.porCima, lugar, sobre(e) && { backgroundColor: cores.superficie3 }]}>
      <Texto variante="pequeno" cor={cores.texto} style={[estilos.forte, TABULAR]}>{`+${mais}`}</Texto>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  moldura: { borderRadius: RAIO, overflow: 'hidden' },
  cresce: { flexGrow: 1 },
  semana: { flexDirection: 'row', borderBottomWidth: 1 },
  // As semanas com a mesma altura; numa janela baixa, o número e duas linhas, e a área rola.
  semanaAlta: { flexGrow: 1, flexBasis: 0, minHeight: 92 },
  faixa: { borderBottomWidth: LINHA_DA_FAIXA },
  cabecalho: { flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: espaco(0.75) },
  celula: { flex: 1, minWidth: 0, borderLeftWidth: 1, overflow: 'hidden' },
  botaoDaCelula: { flex: 1, padding: espaco(0.5), gap: VAO },
  celulaCompacta: { flex: 1, minWidth: 0, minHeight: ALVO_TOQUE + espaco(1.5), alignItems: 'center', justifyContent: 'center', paddingVertical: 2, gap: 2 },
  noMeio: { alignItems: 'center' },
  forte: { fontFamily: fontes.semi },
  pontos: { flexDirection: 'row', gap: 3, height: 6 },
  ponto: { width: 6, height: 6, borderRadius: 3, flexShrink: 0 },
  chips: { gap: VAO },
  item: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0, borderWidth: 1, borderLeftWidth: 4, borderRadius: 4, paddingHorizontal: 4, overflow: 'hidden' },
  textoDoItem: { flexShrink: 1, minWidth: 0 },
  porCima: { position: 'absolute', left: espaco(0.5), right: espaco(0.5) },
  mais: { justifyContent: 'center', paddingHorizontal: 4, borderRadius: 4 },
  riscado: { textDecorationLine: 'line-through' },
});
