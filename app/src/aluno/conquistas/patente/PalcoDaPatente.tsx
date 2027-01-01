import { StyleSheet, View } from 'react-native';

import type { EstiloDoElo } from '../../../api/gamificacaoTipos';
import { DURACAO_DO_CLARAO, particulasDe, type FaceDaPatente } from '../../../dominio/comemoracaoDaPatente';
import { LUZ_DA_PATENTE, PEDRA_DA_PATENTE } from '../../../tema/tokens';
import { AneisDeChoque, Cintilacoes, Clarao, HaloAntigo, HaloNovo, PontosDeLuz, RaiosDeLuz, RiscosPuxados, type Palco } from './pecas';
import { Pedacos, SimboloAntigo } from './SimboloAntigo';
import { SimboloNovo } from './SimboloNovo';

/** O símbolo na tela, em medidas do desenho: raio 48 × 1,62 numa tela de 390. */
const ESCALA_DO_SIMBOLO = 1.62;

/**
 * A cena inteira, decorativa: o que ela conta está nos textos. As peças de antes do estouro (símbolo antigo, riscos, anéis,
 * pedaços e clarão) saem da memória quando a cena acaba. `parado` monta só o estado final, sem partícula nenhuma.
 */
export function PalcoDaPatente({ palco, de, para, estilo, poucas, acabou, parado, altura }: {
  palco: Palco; de: FaceDaPatente; para: FaceDaPatente; estilo?: EstiloDoElo; poucas: boolean; acabou: boolean; parado: boolean; altura: number;
}) {
  const escala = ESCALA_DO_SIMBOLO * palco.u;
  const particulas = particulasDe(para.codigo, poucas);
  const [luzAntiga, luz] = [LUZ_DA_PATENTE[de.codigo], LUZ_DA_PATENTE[para.codigo]];
  return (
    <View testID="palco-da-patente" aria-hidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, estilos.palco]}>
      {acabou ? null : <HaloAntigo palco={palco} cor={luzAntiga} />}
      <HaloNovo palco={palco} cor={PEDRA_DA_PATENTE[para.codigo]} />
      <RaiosDeLuz palco={palco} codigo={para.codigo} />
      {acabou ? null : (
        <>
          <RiscosPuxados palco={palco} quantos={particulas.riscos} cor={luzAntiga} />
          <SimboloAntigo palco={palco} patente={de} estiloDoElo={estilo} escala={escala} />
          <Pedacos palco={palco} patente={de} escala={escala} />
          <AneisDeChoque palco={palco} cor={luz} />
        </>
      )}
      <SimboloNovo palco={palco} patente={para} estiloDoElo={estilo} escala={escala} particulas={particulas} parado={parado} />
      {parado ? null : (
        <>
          <Cintilacoes palco={palco} quantas={particulas.cintilacoes} />
          <PontosDeLuz palco={palco} quantos={particulas.pontos} cor={luz} />
        </>
      )}
      {acabou ? null : <Clarao palco={palco} codigo={para.codigo} raio={altura * 0.75} duracao={DURACAO_DO_CLARAO} />}
    </View>
  );
}

const estilos = StyleSheet.create({ palco: { pointerEvents: 'none', overflow: 'hidden' } });
