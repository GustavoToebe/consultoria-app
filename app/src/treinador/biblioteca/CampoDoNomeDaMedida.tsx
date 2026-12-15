import { StyleSheet, View } from 'react-native';

import type { Alimento } from '../../api/tipos';
import { MEDIDA_CASEIRA_MAXIMO, medidaDoTexto, sugestoesDeMedida } from '../../dominio/medidaCaseira';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Texto } from '../../ui/Texto';

/**
 * Nome da medida caseira com sugestões, no padrão do campo Grupo do alimento: as medidas já gravadas na biblioteca e as
 * padrão (`sugestoesDeMedida`), com busca, e o nome novo por "Usar “…”". Hoje na Biblioteca › Alimentos.
 */
export function CampoDoNomeDaMedida({ rotulo, valor, aoMudar, alimentos, erro }: {
  rotulo: string;
  valor: string;
  aoMudar: (nome: string) => void;
  /** Alimentos da biblioteca, de onde vêm os nomes já gravados. */
  alimentos: readonly Pick<Alimento, 'medidasCaseiras'>[];
  erro?: string;
}) {
  const { cores } = useTema();
  const nomes = sugestoesDeMedida(alimentos, valor);
  return (
    <View style={estilos.campo}>
      <EscolhaSuspensa<string> rotulo={rotulo} titulo="Nome da medida" valor={valor.replace(/\s+/g, ' ').trim()} aoMudar={aoMudar}
        rotuloDaBusca="Buscar ou digitar uma medida" textoVazio="Nenhuma medida encontrada."
        opcoes={nomes.map((n) => ({ valor: n, rotulo: n }))}
        digitado={{
          maxLength: MEDIDA_CASEIRA_MAXIMO,
          opcao: (t) => { const m = medidaDoTexto(t, nomes); return m === null ? null : { valor: m, rotulo: `Usar “${m}”`, detalhe: 'Medida nova' }; },
        }} />
      {erro ? <Texto variante="pequeno" cor={cores.perigo} accessibilityLiveRegion="polite">{erro}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({ campo: { gap: espaco(1) } });
