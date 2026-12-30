import type { ConversaResumo } from '../../api/tipos';
import type { AcaoDoMenu } from '../FolhaDeAcoes';

/** Encaixe do T-003 (mídia): o que entra no botão + da conversa (T-006) e o botão de gravar ao lado do campo. */
export const useAnexos = (_conversa: ConversaResumo): AcaoDoMenu[] => [];

export function BotaoDeAudio(_: { conversa: ConversaResumo }) {
  return null;
}
