import { Sparkles, TrendingUp, Wrench, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { plural } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { Cartao } from '../ui/Cartao';
import { ListaComIcones } from '../ui/ListaComIcones';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';
import { TIPOS, type Novidade, type TipoDaNovidade } from './leitura';
import { PLURAL_DO_TIPO, resumoDoMes, rotuloDoMes } from './regras';

const ICONE_DO_TIPO: Record<TipoDaNovidade, LucideIcon> = { novidade: Sparkles, melhoria: TrendingUp, correcao: Wrench };

/**
 * "Neste mês": quantas novidades, melhorias e correções o mês de hoje teve, na `ListaComIcones`. Na coluna direita do arranjo
 * `completo`, um embaixo do outro; no topo do feed (arranjo `filtros`), `colunas={3}`, lado a lado. Cada número com item é um
 * botão que liga o filtro daquele tipo (tocar de novo desliga; `aria-pressed`); o zero fica só como texto suave (não há o
 * que filtrar no mês).
 */
export function NesteMes({ lista, mes, tipoFiltrado, aoFiltrar, colunas = 1, style }: {
  lista: readonly Novidade[];
  /** `AAAA-MM` (`mesDeHoje()`). */
  mes: string;
  tipoFiltrado: TipoDaNovidade | null;
  aoFiltrar: (tipo: TipoDaNovidade) => void;
  colunas?: 1 | 3;
  style?: StyleProp<ViewStyle>;
}) {
  const { cores } = useTema();
  const resumo = resumoDoMes(lista, mes);
  const itens = TIPOS.map((t) => {
    const n = resumo[t];
    const texto = plural(n, PLURAL_DO_TIPO[t].um, PLURAL_DO_TIPO[t].varios);
    const ativo = tipoFiltrado === t;
    return {
      icone: ICONE_DO_TIPO[t],
      texto: n === 0 ? texto : (
        // O alvo cresce 13 px para cima e para baixo sem mexer na linha (o ícone da lista continua alinhado ao texto).
        <Pressable accessibilityRole="button" aria-pressed={ativo} accessibilityLabel={`Filtrar por ${PLURAL_DO_TIPO[t].varios}: ${n} neste mês`}
          onPress={() => aoFiltrar(t)} style={(estado) => [estilos.alvo, sobre(estado) && { backgroundColor: cores.sobre }]}>
          <Texto variante="pequeno" numerico cor={cores.texto} style={[estilos.link, ativo && estilos.ativo]}>{texto}</Texto>
        </Pressable>
      ),
    };
  });
  return (
    <View testID="neste-mes" role="complementary" aria-label="Neste mês" style={[estilos.coluna, style]}>
      <Cartao titulo="Neste mês" descricao={rotuloDoMes(`${mes}-01`)}>
        <ListaComIcones itens={itens} colunas={colunas} />
      </Cartao>
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { alignSelf: 'flex-start', flexShrink: 0 },
  // 18 da linha + 13 + 13 = 44 px de alvo sem mexer na linha; com o vão de 24 da lista, alvos vizinhos se sobrepõem 2 px.
  alvo: { alignSelf: 'flex-start', paddingVertical: 13, marginVertical: -13, paddingHorizontal: espaco(0.5), marginHorizontal: -espaco(0.5), borderRadius: RAIO_CONTROLE },
  link: { textDecorationLine: 'underline' },
  ativo: { fontFamily: fontes.semi },
});
