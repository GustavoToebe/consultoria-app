import { StyleSheet, View } from 'react-native';

import { Botao } from '../../ui/Botao';

/** Linhas à vista nas tabelas da Evolução antes do "Ver todos". */
export const LINHAS_DA_TABELA = 5;

/** "Ver todos (12)" embaixo da tabela; some quando tudo já aparece. */
export function VerTodos({ total, abertos, aoAlternar, de }: {
  total: number; abertos: boolean; aoAlternar: () => void;
  /** De qual tabela é, para o leitor de tela ("registros de Supino"). */
  de: string;
}) {
  if (total <= LINHAS_DA_TABELA) return null;
  const rotulo = abertos ? 'Ver menos' : `Ver todos (${total})`;
  return (
    <View style={estilos.linha}>
      <Botao rotulo={rotulo} rotuloAcessivel={`${rotulo}: ${de}`} tipo="fantasma" aoTocar={aoAlternar} />
    </View>
  );
}

const estilos = StyleSheet.create({ linha: { flexDirection: 'row' } });
