import { destinoDoToqueNaPesquisa } from '../../dominio/satisfacao';
import { carregarNotificacoes } from '../compromissos/lembretes';

type RespostaDoToque = { actionIdentifier: string; notification: { request: { identifier: string; content: { data?: unknown } } } };

// O mesmo toque pode chegar pelo ouvinte e pela "última resposta" (app aberto pela notificação): navega uma vez só.
let ultimoTratado: string | null = null;

/**
 * Toque no push do convite da pesquisa de satisfação (molde de `treinador/push/pushDoTreinador.ouvirToqueNaNotificacao`): app
 * aberto e app aberto pela notificação levam a `/aluno/satisfacao`. O módulo vem por `carregarNotificacoes` (a guarda do Expo
 * Go e o tratador único do aluno). Devolve a função que para de ouvir. Na web este arquivo é trocado por `.web.ts`.
 */
export async function ouvirToqueDaSatisfacao(navegar: (destino: string) => void): Promise<() => void> {
  const Notifications = await carregarNotificacoes();
  if (!Notifications) return () => undefined;
  const tratar = (resposta: RespostaDoToque) => {
    const destino = destinoDoToqueNaPesquisa(resposta.notification.request.content.data, resposta.actionIdentifier, Notifications.DEFAULT_ACTION_IDENTIFIER);
    if (!destino || resposta.notification.request.identifier === ultimoTratado) return;
    ultimoTratado = resposta.notification.request.identifier;
    navegar(destino);
    Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
  };
  const assinatura = Notifications.addNotificationResponseReceivedListener(tratar);
  const ultima = await Notifications.getLastNotificationResponseAsync().catch(() => null);
  if (ultima) tratar(ultima);
  return () => assinatura.remove();
}
