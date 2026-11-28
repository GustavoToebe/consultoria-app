import { LARGURA_LISTA } from '../../tema/tokens';
import { Cabecalho } from '../../ui/Cabecalho';
import { Tela } from '../../ui/Tela';
import { DicionarioDaImportacao } from './DicionarioDaImportacao';
import { TelaImportacao } from './TelaImportacao';

/**
 * Importação por planilhas; a importação assistida por IA tem rota própria (`importacao/assistida`), aberta pelo botão da
 * lista. A mesma página serve à rota inteira e ao item de Configurações (coluna da direita, 28/11).
 */
export function PaginaDaImportacao() {
  return (
    <Tela bordas={['top']} largura={LARGURA_LISTA}>
      <Cabecalho
        titulo="Importação"
        descricao="Alunos, pesos, exercícios, alimentos e biblioteca. Planilhas completas ou leitura assistida de documentos."
      />
      <TelaImportacao />
    </Tela>
  );
}

/** Dicionário da consultoria (item do hub de Configurações, grupo Dados): os termos que a importação assistida aprendeu. */
export function PaginaDoDicionario() {
  return (
    <Tela bordas={['top']} largura={LARGURA_LISTA}>
      <Cabecalho
        titulo="Dicionário da importação"
        descricao="Os nomes de exercícios e alimentos que a importação assistida aprendeu com as suas respostas. Remova o que estiver errado: a próxima importação volta a perguntar."
      />
      <DicionarioDaImportacao />
    </Tela>
  );
}
