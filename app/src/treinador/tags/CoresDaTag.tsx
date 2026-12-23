import { StyleSheet, View } from 'react-native';

import type { CorDaTag } from '../../api/tipos';
import { aparenciaDoChip } from '../../dominio/corDaTag';
import { COR_DAS_TAGS } from '../../dominio/tagsDeAluno';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { SeletorDeCor } from '../../ui/SeletorDeCor';
import { Texto } from '../../ui/Texto';
import { ChipDeTag } from './ChipDeTag';

/**
 * A cor da tag: o seletor compartilhado (`ui/SeletorDeCor`) com os 10 atalhos (`COR_DAS_TAGS`), cada bolinha pintada como o
 * chip a pinta no tema, e o chip com o nome da tag na prévia da cor personalizada. No painel da tag cada atalho grava na hora.
 */
export function CoresDaTag({ rotulo, valor, nomeDaTag, aoEscolher, aoPrever, desabilitado, ocupado }: {
  /** Nome do grupo, com o nome da tag na linha ("Cor da tag Online"): sem ele, N grupos iguais na leitura. */
  rotulo: string; valor: CorDaTag; nomeDaTag: string; aoEscolher: (cor: CorDaTag) => void;
  aoPrever?: (cor: CorDaTag | null) => void; desabilitado?: boolean;
  /** Gravando outra coisa: as bolinhas não respondem (apagadas), mas continuam focáveis. */
  ocupado?: boolean;
}) {
  const { cores } = useTema();
  return (
    <SeletorDeCor rotulo={rotulo} prontas={COR_DAS_TAGS} valor={valor} hex={valor} pintar={(cor) => aparenciaDoChip(cor, cores.superficie)}
      aoEscolher={aoEscolher} aoPrever={aoPrever} desabilitado={desabilitado} ocupado={ocupado}
      previa={(hex, largura) => (
        <View style={estilos.previa} accessible accessibilityLabel={`Prévia: ${nomeDaTag}`}>
          <Texto variante="pequeno">Prévia</Texto>
          <ChipDeTag tag={{ id: 'previa-personalizada', nome: nomeDaTag, cor: hex }} larguraMaxima={largura - 64} />
        </View>
      )} />
  );
}

const estilos = StyleSheet.create({
  previa: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
});
