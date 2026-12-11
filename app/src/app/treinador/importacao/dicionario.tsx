import { Redirect } from 'expo-router';

/** O dicionário virou aba da Importação (10/12): o endereço antigo abre a aba. */
export default function DicionarioDaImportacaoTela() {
  return <Redirect href="/treinador/importacao?aba=dicionario" />;
}
