import { RefreshCw } from 'lucide-react-native';

import { useTema } from '../../tema/TemaProvider';
import { useAtualizacaoOtaDoAluno } from '../useAtualizacaoOtaDoAluno';
import { CartaoDeAviso } from './CartaoDeAviso';

/**
 * "Atualização pronta · Reiniciar" no Início do app instalado (D21, 14/12): só com a atualização já baixada e fora de
 * treino e de descanso (`useAtualizacaoOtaDoAluno`). No desenho único dos avisos (`CartaoDeAviso`), com o ícone neutro: é
 * informação do app, não do plano. Não fecha: some sozinho quando o aluno reinicia (ou na próxima abertura).
 */
export function AvisoDeAtualizacaoDoAluno({ emTreino }: { emTreino: boolean }) {
  const { cores } = useTema();
  const { mostrar, reiniciando, reiniciar } = useAtualizacaoOtaDoAluno(emTreino);
  if (!mostrar) return null;
  return (
    <CartaoDeAviso
      testID="aviso-atualizacao-ota"
      titulo="Atualização pronta"
      subtitulo="Reinicie para usar a versão nova. Seus registros ficam."
      Icone={RefreshCw}
      cor={cores.textoSuave}
      acao={{ rotulo: 'Reiniciar', rotuloAcessivel: 'Reiniciar o app na versão nova', carregando: reiniciando, aoTocar: () => void reiniciar() }}
    />
  );
}
