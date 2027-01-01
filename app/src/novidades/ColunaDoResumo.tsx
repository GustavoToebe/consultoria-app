import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { espaco } from '../tema/tokens';
import { Cartao } from '../ui/Cartao';
import { ItemDoFiltro } from './FiltrosLateraisDasNovidades';
import type { Novidade, TipoDaNovidade } from './leitura';
import { NesteMes } from './NesteMes';
import { areasDoMes, type FiltroDasNovidades } from './regras';

/**
 * Coluna direita do arranjo `completo`, encostada na lateral: "Marcar todas como vistas" no topo (quem chama manda o botão,
 * ou nada sem o estado do servidor), "Neste mês" por tipo e "Por área" com as áreas do mês que têm novidade (maior contagem
 * primeiro). Tocar numa área liga o filtro de Área dela; tocar de novo desliga (`aria-pressed`, a mesma opção da coluna de
 * filtros). Com menos de 3 áreas no mês a coluna nem entra (`cabeAColunaDoResumo`). Quem chama a deixa parada ao rolar (`style`).
 */
export function ColunaDoResumo({ lista, mes, filtro, aoMudar, marcarTodas, style }: {
  lista: readonly Novidade[];
  /** `AAAA-MM` (`mesDeHoje()`). */
  mes: string;
  filtro: FiltroDasNovidades;
  aoMudar: (filtro: FiltroDasNovidades) => void;
  marcarTodas: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const porArea = areasDoMes(lista, mes);
  const alternarTipo = (tipo: TipoDaNovidade) => aoMudar({ ...filtro, tipo: filtro.tipo === tipo ? null : tipo });
  return (
    <View testID="coluna-do-resumo" style={[estilos.coluna, style]}>
      {marcarTodas}
      <NesteMes lista={lista} mes={mes} tipoFiltrado={filtro.tipo} aoFiltrar={alternarTipo} style={estilos.largura} />
      {porArea.length ? (
        <View testID="por-area" role="complementary" aria-label="Por área">
          <Cartao titulo="Por área">
            <View role="list" style={estilos.lista}>
              {porArea.map(({ area, total }) => (
                <ItemDoFiltro key={area} rotulo={area} total={total} marcado={filtro.area === area}
                  rotuloAcessivel={`Filtrar por área ${area}: ${total} neste mês`}
                  aoTocar={() => aoMudar({ ...filtro, area: filtro.area === area ? null : area })} />
              ))}
            </View>
          </Cartao>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // `flex-start`: sem isso a coluna estica até a altura do feed e o `sticky` não fica parado.
  coluna: { gap: espaco(2), alignSelf: 'flex-start', flexShrink: 0 },
  largura: { alignSelf: 'stretch' },
  lista: { gap: 2 },
});
