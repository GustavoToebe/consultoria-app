import { StyleSheet } from 'react-native';

import type { LinhaDosTermos } from '../../dominio/trocaDePlano';
import { fontes } from '../../tema/tokens';
import { Tabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';

/** Os termos da contratação, antes e depois (trocar plano e renovar): o que mudou fica em negrito. */
export function TermosAntesEDepois({ termos }: { termos: readonly LinhaDosTermos[] }) {
  return (
    <Tabela rotulo="Contratação, antes e depois" linhas={termos} chave={(t) => t.rotulo} larguraMinima={280} alinharLinhas="topo" colunas={[
      { chave: 'termo', titulo: 'Contratação', render: (t) => <Texto variante="suave">{t.rotulo}</Texto> },
      { chave: 'antes', titulo: 'Antes', render: (t) => <Texto variante="suave" numerico>{t.antes}</Texto> },
      { chave: 'depois', titulo: 'Depois', render: (t) => <Texto variante={t.mudou ? undefined : 'suave'} numerico style={t.mudou ? estilos.forte : null}>{t.depois}</Texto> },
    ]} />
  );
}

const estilos = StyleSheet.create({ forte: { fontFamily: fontes.monoSemi } });
