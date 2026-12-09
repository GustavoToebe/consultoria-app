import { Platform } from 'react-native';
import {
  ACOES_DA_NOTIFICACAO, CANAL_DO_TREINO_EM_ANDAMENTO, CATEGORIAS_DA_NOTIFICACAO, idDaNotificacaoFixa, idDoAvisoDeDescanso,
  reacaoAoToque, reacaoAoToqueNativo, type ConteudoDaNotificacao, type PlanoDeNotificacoes, type ReacaoAoToque, type TipoDaNotificacaoDoTreino,
} from '../../dominio/treinoForaDoApp';
import { carregarNotificacoes } from '../compromissos/lembretes';
import { mostrarFixaNativa, ouvirToqueNativo, removerFixaNativa } from './nativo';

/**
 * Camada nativa do treino em andamento fora do app (`docs/planos/treino-fora-do-app.md`): a fixa (layout próprio, cronômetros
 * nativos) é do módulo `modules/notificacao-do-treino` (`./nativo`, `docs/planos/notificacao-treino-ao-vivo.md`); o aviso de
 * fim do descanso e a permissão são do expo-notifications. Toda decisão (texto, canal, quando agendar, o que o toque faz)
 * vem de `dominio/treinoForaDoApp`. Nada vai à API nem a log.
 */

type Notificacoes = NonNullable<Awaited<ReturnType<typeof carregarNotificacoes>>>;

let fila: Promise<unknown> = Promise.resolve();
function emFila<T>(acao: () => Promise<T>): Promise<T> {
  const resultado = fila.then(acao, acao);
  fila = resultado.catch(() => undefined);
  return resultado;
}

/** O que já foi aplicado por usuário (assinatura do conteúdo): só a parte que mudou é reapresentada. */
const aplicado = new Map<string, { fixa?: string; fim?: string }>();
const SEM_NOTIFICACAO = 'nenhuma';
const assinatura = (parte: unknown) => (parte === null ? SEM_NOTIFICACAO : JSON.stringify(parte));

/**
 * Canal da notificação fixa: importância baixa, sem som nem vibração (o módulo nativo usa o mesmo id). Também usado por
 * `permissao.ts` (no Android 13 a permissão só é pedida com algum canal criado). Idempotente; a configuração desta id nunca muda.
 */
export async function prepararCanalDoTreino(Notifications: Notificacoes): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CANAL_DO_TREINO_EM_ANDAMENTO.id, {
    name: CANAL_DO_TREINO_EM_ANDAMENTO.nome, importance: Notifications.AndroidImportance.LOW, sound: null, enableVibrate: false,
  });
}

/** Cria só o canal do aviso em uso (o id já codifica importância, som e vibração: nunca recriar com outra configuração). */
async function prepararCanalDoAviso(Notifications: Notificacoes, canal: NonNullable<PlanoDeNotificacoes['fim']>['canal']): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(canal.id, {
    name: canal.nome,
    importance: canal.importancia === 'ALTA' ? Notifications.AndroidImportance.HIGH : Notifications.AndroidImportance.DEFAULT,
    sound: canal.som ? 'default' : null,
    enableVibrate: canal.vibracao !== null,
    vibrationPattern: canal.vibracao ?? undefined,
  });
}

// Uma vez por processo e antes de apresentar: sem a categoria registrada a notificação sai sem botões.
let categorias: Promise<unknown> | null = null;
function registrarCategorias(Notifications: Notificacoes): Promise<unknown> {
  categorias ??= Notifications.setNotificationCategoryAsync(CATEGORIAS_DA_NOTIFICACAO.fimDoDescanso, [
    { identifier: ACOES_DA_NOTIFICACAO.proximaSerie, buttonTitle: 'Próxima série', options: { opensAppToForeground: true } },
    { identifier: ACOES_DA_NOTIFICACAO.mais30, buttonTitle: '+30 s', options: { opensAppToForeground: false } },
  ]).catch((erro) => { categorias = null; throw erro; });
  return categorias;
}

function conteudo(c: ConteudoDaNotificacao, tipo: TipoDaNotificacaoDoTreino) {
  return { title: c.titulo, body: c.corpo, data: { tipo }, categoryIdentifier: c.categoria ?? undefined };
}

/**
 * Som e vibração do aviso. No Android 8+ quem decide é o canal; o conteúdo só não pode ficar sem som E sem vibração, que o
 * expo-notifications transforma em `setSilent` (sem som, vibração nem pop-up, por cima do canal). No Android 7 (sem canal) vale o
 * conteúdo.
 * shortcut: no Android 7 o aviso "sem som e sem vibração" toca o som padrão; trocar se aparecer aluno em Android 7.
 */
function somDoAviso(canal: NonNullable<PlanoDeNotificacoes['fim']>['canal']) {
  return { sound: canal.som || canal.vibracao === null, ...(canal.vibracao ? { vibrate: canal.vibracao } : {}) };
}

/** A fixa nativa e, por garantia, a do formato antigo (expo-notifications) que um APK anterior pode ter deixado na barra. */
async function dispensarFixa(Notifications: Notificacoes, usuarioId: string): Promise<void> {
  removerFixaNativa();
  const id = idDaNotificacaoFixa(usuarioId);
  await Notifications.cancelScheduledNotificationAsync(id);
  await Notifications.dismissNotificationAsync(id);
}

async function cancelarFim(Notifications: Notificacoes, usuarioId: string): Promise<void> {
  const id = idDoAvisoDeDescanso(usuarioId);
  await Notifications.cancelScheduledNotificationAsync(id);
  await Notifications.dismissNotificationAsync(id);
}

async function aplicar(usuarioId: string, plano: PlanoDeNotificacoes, forcar: boolean): Promise<void> {
  const Notifications = await carregarNotificacoes();
  if (!Notifications) return;
  const visto = aplicado.get(usuarioId) ?? {};
  const fixa = assinatura(plano.fixa);
  const fim = assinatura(plano.fim);
  // Sem permissão do aparelho nada é apresentado, mas o que já existe ainda é removido (e nada fica marcado como aplicado).
  const permitido = (await Notifications.getPermissionsAsync()).granted;

  if (plano.fixa === null) {
    if (visto.fixa !== SEM_NOTIFICACAO || forcar) await dispensarFixa(Notifications, usuarioId);
    visto.fixa = SEM_NOTIFICACAO;
  } else if (permitido && (forcar || visto.fixa !== fixa)) {
    await prepararCanalDoTreino(Notifications);
    mostrarFixaNativa(plano.fixa);
    visto.fixa = fixa;
  } else if (!permitido) {
    await dispensarFixa(Notifications, usuarioId);
    delete visto.fixa;
  }

  if (plano.fim === null) {
    if (visto.fim !== SEM_NOTIFICACAO || forcar) await cancelarFim(Notifications, usuarioId);
    visto.fim = SEM_NOTIFICACAO;
  } else if (permitido && (forcar || visto.fim !== fim)) {
    // Reagendar = cancelar o anterior (mesmo id) e agendar de novo. Data já passada: o descanso acabou, nada a avisar.
    await cancelarFim(Notifications, usuarioId);
    if (plano.fim.quandoMs > Date.now()) {
      await prepararCanalDoAviso(Notifications, plano.fim.canal);
      await registrarCategorias(Notifications);
      await Notifications.scheduleNotificationAsync({
        identifier: idDoAvisoDeDescanso(usuarioId),
        content: { ...conteudo(plano.fim.conteudo, 'treino-fim-do-descanso'), ...somDoAviso(plano.fim.canal) },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(plano.fim.quandoMs), channelId: plano.fim.canal.id },
      });
    }
    visto.fim = fim;
  } else if (!permitido) {
    await cancelarFim(Notifications, usuarioId);
    delete visto.fim;
  }

  aplicado.set(usuarioId, visto);
}

/**
 * Faz o aparelho refletir o plano: só a parte que mudou desde a última aplicação deste usuário é reapresentada ou
 * reagendada (reapresentar a mesma fixa pode alertar de novo), salvo `forcar`. Parte nula apaga a notificação. Falha do
 * aparelho nunca derruba o treino: a parte que não foi aplicada tenta de novo na próxima chamada.
 */
export function aplicarPlanoDeNotificacoes(usuarioId: string, plano: PlanoDeNotificacoes, opcoes?: { forcar?: boolean }): Promise<void> {
  return emFila(() => aplicar(usuarioId, plano, opcoes?.forcar === true).catch(() => { aplicado.delete(usuarioId); }));
}

/** Treino concluído, "Sair" ou preferência desligada: cancela o que está agendado e dispensa o que está na barra, da fixa e do aviso. */
export function removerNotificacoesDoTreino(usuarioId: string): Promise<void> {
  return emFila(async () => {
    aplicado.delete(usuarioId);
    const Notifications = await carregarNotificacoes();
    if (!Notifications) return;
    await Promise.all([dispensarFixa(Notifications, usuarioId), cancelarFim(Notifications, usuarioId)]).catch(() => undefined);
  });
}

type Resposta = import('expo-notifications').NotificationResponse;

// O mesmo toque chega pelo ouvinte e pela "última resposta" (app aberto pela notificação): a segunda via só vale se a
// primeira ainda não o tratou. Toques repetidos na mesma notificação, vindos do ouvinte, valem todos.
let ultimaChave: string | null = null;
const chaveDaResposta = (r: Resposta) => `${r.notification.request.identifier}|${r.actionIdentifier}|${r.notification.date}`;

/**
 * Ouve o toque no corpo e nos botões das notificações do treino (app aberto, em segundo plano ou aberto pelo toque) e
 * chama `aoReagir` com o que o toque faz. Devolve a função que para de ouvir. Sem o módulo (Expo Go no Android), nada.
 * Os toques da fixa nativa (corpo, "Concluir série", "+15 s", "Pular descanso") chegam pelo módulo, em `./nativo`.
 */
export function ouvirToqueDoTreino(aoReagir: (r: ReacaoAoToque) => void): () => void {
  const pararNativo = ouvirToqueNativo((acao) => {
    const reacao = reacaoAoToqueNativo(acao);
    if (reacao.tipo !== 'IGNORAR') aoReagir(reacao);
  });
  let parou = false;
  let inscricao: { remove: () => void } | null = null;
  void (async () => {
    const Notifications = await carregarNotificacoes();
    if (!Notifications || parou) return;
    const tratar = (r: Resposta) => {
      ultimaChave = chaveDaResposta(r);
      const reacao = reacaoAoToque(r.notification.request.content.data, r.actionIdentifier);
      if (reacao.tipo === 'IGNORAR') return;
      aoReagir(reacao);
      Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
    };
    inscricao = Notifications.addNotificationResponseReceivedListener(tratar);
    const ultima = await Notifications.getLastNotificationResponseAsync().catch(() => null);
    if (ultima && !parou && chaveDaResposta(ultima) !== ultimaChave) tratar(ultima);
  })();
  return () => { parou = true; inscricao?.remove(); pararNativo(); };
}
