import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { FOLGA_DO_CARTAO } from '../dominio/colunasDosLembretes';
import { dividirDefinicao, type Definicao } from '../dominio/definicoes';
import { alternarPainel } from '../dominio/preferencias';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Cartao } from './Cartao';
import { DicaDeTexto } from './DicaDeTexto';
import { ListaComIcones, type ItemComIcone } from './ListaComIcones';
import { Texto } from './Texto';
import { useAreaDaTela } from './useAreaDaTela';

/** Uma métrica do glossário: a definição de sempre e o ícone (o do cartão, quando ele tem um). */
export interface MetricaDoGlossario extends Definicao {
  icone: LucideIcon;
}

/**
 * Aberto ou fechado, lembrado NESTE aparelho por bloco, na preferência local `paineisRecolhidos` com o sentido invertido
 * (presente = aberto), como o "Ver ao lado" da revisão da atualização: o padrão é fechado e nada vai à API.
 */
export function chaveDoGlossario(chave: string): string {
  return `glossario-aberto:${chave}`;
}

/**
 * Glossário de métricas (14/12; `docs/planos/glossario-de-metricas-15-12.md`): o "Como contamos" / "Como calculamos" das
 * telas de números, uma peça só. Cartão recolhível, **fechado por padrão** e lembrado por bloco neste aparelho. Aberto, a
 * `ListaComIcones` (a peça única de texto explicativo, 4.20): ícone, termo em negrito e a primeira frase; o resto da
 * definição fica no "ver mais" do próprio item (nenhuma palavra some). Colunas automáticas pela área da tela, com a última
 * linha dividindo a largura (sem buraco). `limites`: a parte opcional "Períodos e limites dos dados", depois de um filete.
 */
export function GlossarioDeMetricas({ titulo, chave, metricas, limites, larguraDisponivel, style }: {
  titulo: string;
  /** Uma por bloco (`interessados`, `financeiro`, `numeros`). */
  chave: string;
  metricas: readonly MetricaDoGlossario[];
  limites?: { titulo: string; itens: readonly ItemComIcone[] };
  /** Largura da área da lista; padrão: a área da `Tela` menos o recuo do cartão (o glossário ocupa a largura toda). */
  larguraDisponivel?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { cores, bordas, preferencias, escolherPreferencia } = useTema();
  const area = useAreaDaTela();
  const guardados = preferencias.paineisRecolhidos ?? [];
  const k = chaveDoGlossario(chave);
  const aberto = guardados.includes(k);
  const largura = larguraDisponivel ?? Math.max(0, area.largura - FOLGA_DO_CARTAO);
  const itens: ItemComIcone[] = metricas.map((m) => {
    const { primeira, resto } = dividirDefinicao(m.explicacao);
    return { icone: m.icone, nome: m.termo, texto: primeira, mais: resto ?? undefined };
  });
  return (
    <Cartao titulo={titulo} recolhivel recolhido={!aberto} aoAlternar={() => escolherPreferencia({ paineisRecolhidos: alternarPainel(guardados, k, !aberto) })} style={style}>
      <View testID={`glossario-${chave}`} style={estilos.corpo}>
        <ListaComIcones itens={itens} colunas="auto" larguraDisponivel={largura} />
        {limites ? (
          <>
            <View style={{ height: bordas.bloco, backgroundColor: cores.divisor }} />
            <View style={estilos.corpo}>
              <Texto variante="subtitulo" nivel={3}>{limites.titulo}</Texto>
              <ListaComIcones itens={limites.itens} colunas="auto" larguraDisponivel={largura} />
            </View>
          </>
        ) : null}
      </View>
    </Cartao>
  );
}

/**
 * O ⓘ de uma métrica no título de um cartão ou ao lado de um número (14/12): o `DicaDeTexto` com a definição do glossário,
 * sem deixar a linha mais alta (o alvo de 44 px avança sobre a margem), para a faixa do cartão ficar na altura das vizinhas.
 */
export function DicaDaMetrica({ termo, texto }: { termo: string; texto: string }) {
  return <View style={estilos.dica}><DicaDeTexto rotulo={`Sobre ${termo}`} texto={texto} /></View>;
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  dica: { marginVertical: -13 },
});
