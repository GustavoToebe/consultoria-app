import { RefreshCw } from 'lucide-react-native';

import { useAtualizacaoOtaDoAluno } from '../useAtualizacaoOtaDoAluno';
import type { Aviso } from './CartaoDeAviso';

/**
 * "Atualização pronta · Reiniciar" no Início do app instalado (D21, 14/12): só com a atualização já baixada e fora de
 * treino e de descanso (`useAtualizacaoOtaDoAluno`). Ícone neutro: é informação do app, não do plano. Não fecha: some
 * sozinho quando o aluno reinicia (ou na próxima abertura).
 */
export function useAvisoDeAtualizacaoDoApp(emTreino: boolean): Aviso | null {
  const { mostrar, reiniciando, reiniciar } = useAtualizacaoOtaDoAluno(emTreino);
  if (!mostrar) return null;
  return {
    testID: 'aviso-atualizacao-ota',
    titulo: 'Atualização pronta',
    detalhe: 'Reinicie para usar a versão nova. Seus registros ficam.',
    Icone: RefreshCw,
    cor: 'textoSuave',
    acao: { rotulo: 'Reiniciar', rotuloAcessivel: 'Reiniciar o app na versão nova', carregando: reiniciando, aoTocar: () => void reiniciar() },
  };
}
