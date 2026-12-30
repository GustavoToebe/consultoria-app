import { MessagesSquare } from 'lucide-react-native';

import { Vazio } from '../../ui/Estados';

/** Sem número conectado e sem conversa. Encaixe do T-007 (o que muda ao conectar e o botão "Conectar WhatsApp"). */
export function AntesDeConectar() {
  return <Vazio Icone={MessagesSquare} titulo="O WhatsApp ainda não está conectado" texto="Com o número da consultoria conectado, as conversas com alunos e interessados aparecem aqui." />;
}
