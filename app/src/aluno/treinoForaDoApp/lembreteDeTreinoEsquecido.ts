import { Platform } from 'react-native';

import { ESQUECIDO_APOS_MS } from '../../dominio/treinoEmAndamento';
import { carregarNotificacoes } from '../compromissos/lembretes';

/** Identificador unico: reagendar substitui, concluir ou descartar cancela. */
export const ID_DO_LEMBRETE_DE_TREINO_ESQUECIDO = 'treino-esquecido';
const CANAL = 'treino-esquecido';
export const TITULO_DO_LEMBRETE_DE_TREINO_ESQUECIDO = 'Treino ainda aberto';
/** LGPD: sem pesos, repeticoes nem nomes de exercicio. */
export const TEXTO_DO_LEMBRETE_DE_TREINO_ESQUECIDO = 'Você tem séries registradas hoje que ainda não foram concluídas. Toque para salvar.';

/** Instante do lembrete: 90 min depois da ultima atividade do treino (nunca no passado). */
export function instanteDoLembreteDeTreinoEsquecido(ultimaAtividadeMs: number, agora: number): Date {
  return new Date(Math.max(ultimaAtividadeMs + ESQUECIDO_APOS_MS, agora + 1000));
}

/** Agenda (ou reagenda) o unico lembrete local do treino aberto; sem permissao do aparelho nao faz nada. */
export async function agendarLembreteDeTreinoEsquecido(ultimaAtividadeMs: number): Promise<void> {
  const Notifications = await carregarNotificacoes();
  if (!Notifications || !(await Notifications.getPermissionsAsync()).granted) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CANAL, { name: 'Treino esquecido', importance: Notifications.AndroidImportance.DEFAULT });
  }
  await Notifications.cancelScheduledNotificationAsync(ID_DO_LEMBRETE_DE_TREINO_ESQUECIDO);
  await Notifications.scheduleNotificationAsync({
    identifier: ID_DO_LEMBRETE_DE_TREINO_ESQUECIDO,
    content: { title: TITULO_DO_LEMBRETE_DE_TREINO_ESQUECIDO, body: TEXTO_DO_LEMBRETE_DE_TREINO_ESQUECIDO, data: { tipo: 'TREINO_ESQUECIDO' }, sound: false },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: instanteDoLembreteDeTreinoEsquecido(ultimaAtividadeMs, Date.now()), channelId: CANAL },
  });
}

export async function cancelarLembreteDeTreinoEsquecido(): Promise<void> {
  const Notifications = await carregarNotificacoes();
  if (!Notifications) return;
  await Notifications.cancelScheduledNotificationAsync(ID_DO_LEMBRETE_DE_TREINO_ESQUECIDO);
}
