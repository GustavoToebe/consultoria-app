import { MessagesSquare } from 'lucide-react-native';

import { Vazio } from '../../ui/Estados';

/** Sem número conectado e sem conversa. `aoConectar` só vem para o Administrador. */
export function AntesDeConectar({ aoConectar }: { aoConectar?: () => void }) {
  return (
    <Vazio Icone={MessagesSquare} titulo="O WhatsApp ainda não está conectado"
      texto={aoConectar ? 'Com o número da consultoria conectado, as conversas com alunos e interessados aparecem aqui.'
        : 'Peça a um Administrador para conectar o número da consultoria. Depois, as conversas aparecem aqui.'}
      acao={aoConectar ? { rotulo: 'Conectar WhatsApp', aoTocar: aoConectar } : undefined} />
  );
}
