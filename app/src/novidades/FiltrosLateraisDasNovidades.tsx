import { Check, ChevronDown, ChevronUp } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Campo } from '../ui/Campo';
import { Cartao } from '../ui/Cartao';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { TIPOS, type TipoDaNovidade } from './leitura';
import { categoriaDoTipo } from './coresDoTipo';
import { filtroAtivo, ROTULO_DO_TIPO, SEM_FILTRO, textoDaSemana, type contagensDoFiltro, type FiltroDasNovidades } from './regras';

/** Os textos do campo de busca, os mesmos da barra do celular (o rótulo é o nome que os testes procuram). */
export const BUSCA_DAS_NOVIDADES = { rotulo: 'Buscar nas novidades', placeholder: 'Palavra do título ou do texto' } as const;

/**
 * Coluna de filtros da página (arranjos `filtros` e `completo`), no lugar do botão "Filtros": a busca no topo e, num
 * cartão, a semana escolhida (só quando se chega pela linha "Novidades da semana" do sino) e as listas Tipo, Área e "Só não vistas" (esta só com o estado do servidor conhecido), cada opção com quantas
 * novidades traria (`contagensDoFiltro`: a busca e os outros filtros valem, a própria faceta não). Tocar liga; tocar de
 * novo desliga (`aria-pressed`, seleção neutra com ✓, como a "Equipe por perfil"). "Limpar filtros" só com filtro ligado.
 * Área: `areas` já vem de `areasDoFiltro` (só as com novidade, maior contagem primeiro); com área escondida, `alternarAreas`
 * põe "Mostrar todas as áreas" embaixo da lista. Quem chama a deixa parada ao rolar (`useFixoAoRolar`, pelo `style`).
 */
export function FiltrosLateraisDasNovidades({ busca, aoBuscar, filtro, aoMudar, contagens, naSemana, areas, alternarAreas, comNaoVistas, style }: {
  busca: string;
  aoBuscar: (texto: string) => void;
  filtro: FiltroDasNovidades;
  aoMudar: (filtro: FiltroDasNovidades) => void;
  contagens: ReturnType<typeof contagensDoFiltro>;
  /** Quantas a semana escolhida (`filtro.semana`, vinda do sino) mostra agora. */
  naSemana: number;
  areas: readonly string[];
  /** Só com área escondida (zero nos filtros de agora): o botão que mostra todas ou só as com novidade. */
  alternarAreas?: AlternarAreas;
  /** Estado "já vi" conhecido: sem ele a opção "Só não vistas" some (não há o que filtrar). */
  comNaoVistas: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { cores, identificacao } = useTema();
  const alternarTipo = (tipo: TipoDaNovidade) => aoMudar({ ...filtro, tipo: filtro.tipo === tipo ? null : tipo });
  return (
    <View testID="filtros-das-novidades" role="group" aria-label="Filtros das novidades" style={[estilos.coluna, style]}>
      <Campo rotulo={BUSCA_DAS_NOVIDADES.rotulo} placeholder={BUSCA_DAS_NOVIDADES.placeholder} valor={busca} aoMudar={aoBuscar} inputMode="search"
        autoCapitalize="none" autoCorrect={false} spellCheck={false} autoComplete="off" enterKeyHint="search" />
      <Cartao>
        <View style={estilos.grupos}>
          {filtro.semana ? (
            <Grupo titulo="Semana">
              <ItemDoFiltro rotulo={textoDaSemana(filtro.semana)} total={naSemana} marcado aoTocar={() => aoMudar({ ...filtro, semana: null })} />
            </Grupo>
          ) : null}
          <Grupo titulo="Tipo">
            {TIPOS.map((t) => (
              <ItemDoFiltro key={t} rotulo={ROTULO_DO_TIPO[t]} total={contagens.tipos[t]} marcado={filtro.tipo === t} aoTocar={() => alternarTipo(t)}
                antes={<View aria-hidden style={[estilos.ponto, { backgroundColor: categoriaDoTipo(t, cores, identificacao).cor }]} />} />
            ))}
          </Grupo>
          <Grupo titulo="Área" depois={alternarAreas ? <BotaoDasAreas {...alternarAreas} /> : null}>
            {areas.map((a) => (
              <ItemDoFiltro key={a} rotulo={a} total={contagens.areas[a] ?? 0} marcado={filtro.area === a}
                aoTocar={() => aoMudar({ ...filtro, area: filtro.area === a ? null : a })} />
            ))}
          </Grupo>
          {comNaoVistas ? (
            <Grupo titulo="Leitura">
              <ItemDoFiltro rotulo="Só não vistas" total={contagens.naoVistas} marcado={filtro.soNaoVistas}
                aoTocar={() => aoMudar({ ...filtro, soNaoVistas: !filtro.soNaoVistas })} />
            </Grupo>
          ) : null}
          {filtroAtivo(filtro) ? (
            <Botao rotulo="Limpar filtros" rotuloAcessivel="Limpar filtros aplicados" tipo="fantasma" tamanho="pequeno"
              aoTocar={() => aoMudar(SEM_FILTRO)} style={estilos.limpar} />
          ) : null}
        </View>
      </Cartao>
    </View>
  );
}

/** Mostrar todas as áreas (também as com zero nos filtros de agora) ou só as com novidade: estado da tela. */
export interface AlternarAreas { todas: boolean; aoAlternar: () => void }

/** "Mostrar todas as áreas" ⇄ "Mostrar só com novidades", embaixo da lista de áreas (coluna lateral e painel "Filtros"). */
export function BotaoDasAreas({ todas, aoAlternar }: AlternarAreas) {
  return (
    <Botao rotulo={todas ? 'Mostrar só com novidades' : 'Mostrar todas as áreas'} tipo="fantasma" tamanho="pequeno" Icone={todas ? ChevronUp : ChevronDown}
      aoTocar={aoAlternar} style={estilos.limpar} />
  );
}

/** Um grupo de opções: o sobretítulo em caixa alta e a lista (o leitor de tela anuncia "Tipo, lista, 3 itens"); `depois` fica fora da lista. */
function Grupo({ titulo, depois, children }: { titulo: string; depois?: ReactNode; children: ReactNode }) {
  return (
    <View role="group" aria-label={titulo} style={estilos.grupo}>
      <Texto variante="secao">{titulo}</Texto>
      <View role="list" style={estilos.lista}>{children}</View>
      {depois}
    </View>
  );
}

/**
 * Uma opção do filtro: rótulo, contagem e ✓ quando ligada (`aria-pressed`). `rotuloAcessivel` troca o nome lido ("Filtrar por
 * área Dieta: 2 neste mês" no "Por área"); sem ele, "Dieta: 2".
 */
export function ItemDoFiltro({ rotulo, total, marcado, aoTocar, antes, rotuloAcessivel }: {
  rotulo: string; total: number; marcado: boolean; aoTocar: () => void; antes?: ReactNode; rotuloAcessivel?: string;
}) {
  const { cores } = useTema();
  return (
    // O fio embaixo de cada opção atravessa a coluna: sem ele a lista deixa um vão vertical entre o rótulo e a contagem.
    <View role="listitem" style={[estilos.divisoria, { borderBottomColor: cores.borda }]}>
      <Pressable accessibilityRole="button" aria-pressed={marcado} accessibilityLabel={rotuloAcessivel ?? `${rotulo}: ${total}`}
        accessibilityHint={marcado ? 'Tira este filtro.' : 'Mostra só estas novidades.'} onPress={aoTocar}
        style={(estado) => [estilos.item, { borderColor: marcado ? cores.bordaCampo : 'transparent' }, (marcado || sobre(estado)) && { backgroundColor: cores.sobre }]}>
        {antes}
        <Texto style={[estilos.rotulo, marcado && estilos.marcado]} numberOfLines={2}>{rotulo}</Texto>
        <Texto numerico cor={total ? cores.texto : cores.textoSuave} style={estilos.total}>{String(total)}</Texto>
        <View style={estilos.marca}>{marcado ? <Check size={16} color={cores.texto} strokeWidth={2.5} /> : null}</View>
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2), alignSelf: 'flex-start', flexShrink: 0 },
  grupos: { gap: espaco(3) },
  // 24 entre os grupos, 8 do sobretítulo à lista: o grupo se lê pelo espaço, sem divisória.
  grupo: { gap: espaco(1) },
  lista: { gap: 2 },
  divisoria: { borderBottomWidth: StyleSheet.hairlineWidth },
  // Margem negativa (a da "Equipe por perfil"): o texto fica na borda do sobretítulo e o realce sai um pouco para os lados.
  item: {
    minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO,
    paddingHorizontal: espaco(1), marginHorizontal: -espaco(1),
  },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  rotulo: { flex: 1, minWidth: 0 },
  marcado: { fontFamily: fontes.semi },
  total: { fontFamily: fontes.semi },
  marca: { width: 16, alignItems: 'center' },
  limpar: { marginLeft: -(espaco(1.25) + 1) },
});
