import { registrarPushTokenDoTreinador, removerPushTokenDoTreinador } from '../../api/rotas';
import { obterPushDoAparelho, pushPermitido } from '../../aluno/push/pushNativo';
import { carregarNotificacoes } from '../../aluno/compromissos/lembretes';

/**
 * Push do aviso de pontos de atenção no aparelho do membro da equipe (C7 de `docs/planos/regras-de-atencao.md`). Usa a mesma
 * camada nativa do aluno (`aluno/push/pushNativo`, que só obtém o token) com as rotas `/eu/push-token`. A permissão do aparelho
 * só é pedida em `ativarPushDoTreinador` (ação da pessoa no cartão "Avisos no celular"); o resto nunca pede. O token nunca vai a
 * log, aviso nem erro. Na web este arquivo é trocado por `pushDoTreinador.web.ts`.
 */

export { pushPermitido };

/** Para onde o toque na notificação leva (`data.tipo` do `TipoDePush.ATUALIZACAO_ATENCAO`). */
export const DESTINO_DO_TOQUE_DE_ATENCAO = '/treinador/atualizacoes?comAtencao=true';

/** Quanto o "Sair" espera para apagar o token antes de seguir (sem internet, não trava a saída). */
const ESPERA_DO_SAIR_MS = 4000;

/** Ligar neste aparelho: pede a permissão (se ainda não há) e registra o token. Falha da API sobe para quem chama avisar. */
export async function ativarPushDoTreinador(): Promise<'ok' | 'negada' | 'indisponivel'> {
  const aparelho = await obterPushDoAparelho(true);
  if (aparelho.estado !== 'ok') return aparelho.estado;
  await registrarPushTokenDoTreinador(aparelho.token, aparelho.plataforma);
  return 'ok';
}

/** Registra de novo (idempotente) só se o aparelho já deixa notificar; nunca pede permissão. */
export async function registrarPushDoTreinador(): Promise<void> {
  if ((await pushPermitido()) !== true) return;
  const aparelho = await obterPushDoAparelho(false);
  if (aparelho.estado === 'ok') await registrarPushTokenDoTreinador(aparelho.token, aparelho.plataforma);
}

/**
 * "Sair": apaga na API só o token DESTE aparelho (o `DELETE` sem corpo apagaria os outros celulares da pessoa), enquanto a
 * sessão vale. Sem permissão não há token a apagar. Falha ou demora não bloqueiam a saída (o servidor apaga em 30 dias).
 */
export async function removerPushDoTreinadorAoSair(): Promise<void> {
  const apagar = (async () => {
    if ((await pushPermitido()) !== true) return;
    const aparelho = await obterPushDoAparelho(false, false);
    if (aparelho.estado === 'ok') await removerPushTokenDoTreinador(aparelho.token);
  })();
  let espera: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([apagar, new Promise<void>((resolver) => { espera = setTimeout(resolver, ESPERA_DO_SAIR_MS); })])
    .catch(() => undefined)
    .finally(() => clearTimeout(espera));
}

type RespostaDoToque = { actionIdentifier: string; notification: { request: { identifier: string; content: { data?: unknown } } } };

/**
 * Para onde o toque num push `nota` ("Nota no treino", `TipoDePush.NOTA_NO_TREINO`) leva: o texto do push é fixo e não traz aluno,
 * então abre a lista de alunos (de lá, o Histórico de cada um).
 */
export const DESTINO_DO_TOQUE_DE_NOTA = '/treinador/alunos';

/** O toque num push `cobranca` ("Pagamento atrasado", `TipoDePush.COBRANCA_ATRASADA`): as cobranças vencidas do Financeiro. */
export const DESTINO_DO_TOQUE_DE_COBRANCA = '/treinador/financeiro?aba=cobrancas&situacao=VENCIDA';

/** O toque num push `pausa` ("Acesso pausado por atraso", `TipoDePush.ACESSO_PAUSADO`): os alunos com cobrança vencida. */
export const DESTINO_DO_TOQUE_DE_PAUSA = '/treinador/alunos?emAtraso=true';

/** O toque num push de interessado (`TipoDePush.INSCRICAO_NOVA` e `INSCRICAO_PAGA`) sem id: a lista (vários juntos). */
export const DESTINO_DO_TOQUE_DE_INTERESSADO = '/treinador/interessados';
/** O toque no resumo diário (`TipoDePush.RETORNOS_DO_DIA`): os seus retornos de hoje e atrasados. */
export const DESTINO_DO_TOQUE_DE_RETORNOS = '/treinador/interessados?retornos=ATE_HOJE&meus=true';
/** O toque num push `responsavel` (`TipoDePush.ALUNO_RECEBIDO`): os seus alunos. */
export const DESTINO_DO_TOQUE_DE_ALUNOS_RECEBIDOS = '/treinador/alunos?meus=true';
const ID_DA_INSCRICAO = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const DESTINOS_DO_TOQUE: Readonly<Record<string, string>> = {
  atencao: DESTINO_DO_TOQUE_DE_ATENCAO,
  nota: DESTINO_DO_TOQUE_DE_NOTA,
  cobranca: DESTINO_DO_TOQUE_DE_COBRANCA,
  pausa: DESTINO_DO_TOQUE_DE_PAUSA,
  interessado: DESTINO_DO_TOQUE_DE_INTERESSADO,
  retornos: DESTINO_DO_TOQUE_DE_RETORNOS,
  responsavel: DESTINO_DO_TOQUE_DE_ALUNOS_RECEBIDOS,
  // Mensagem nova no WhatsApp: abre a lista, e nunca uma conversa (o push não diz qual).
  conversa: '/treinador/mensagens',
  // Avisos do fim do teste grátis (`TipoDePush`, tipo "teste"): os planos.
  teste: '/treinador/minha-conta',
};

/**
 * Regra pura: só o toque no corpo (ação padrão) de um push `atencao`, `nota`, `cobranca`, `pausa`, `conversa`, `interessado`, `retornos`,
 * `responsavel` ou `teste` leva ao destino; o resto (compromisso, lembrete local) não. O de um interessado só traz o id e abre a inscrição dele.
 */
export function destinoDoToque(resposta: RespostaDoToque, acaoPadrao: string): string | null {
  if (resposta.actionIdentifier !== acaoPadrao) return null;
  const dados = resposta.notification.request.content.data;
  const { tipo, inscricao } = (dados && typeof dados === 'object' ? dados : {}) as { tipo?: unknown; inscricao?: unknown };
  if (typeof tipo !== 'string' || !Object.hasOwn(DESTINOS_DO_TOQUE, tipo)) return null;
  return tipo === 'interessado' && typeof inscricao === 'string' && ID_DA_INSCRICAO.test(inscricao)
    ? `${DESTINO_DO_TOQUE_DE_INTERESSADO}/${inscricao}` : DESTINOS_DO_TOQUE[tipo];
}

// O mesmo toque pode chegar pelo ouvinte e pela "última resposta" (app aberto pela notificação): navega uma vez só.
let ultimoTratado: string | null = null;

/**
 * Ouve o toque na notificação (app aberto e app aberto pela notificação) e chama `navegar` com o destino. Devolve a função
 * que para de ouvir. Sem o módulo (Expo Go no Android), não faz nada.
 */
export async function ouvirToqueNaNotificacao(navegar: (destino: string) => void): Promise<() => void> {
  const Notifications = await carregarNotificacoes();
  if (!Notifications) return () => undefined;
  const tratar = (resposta: RespostaDoToque) => {
    const destino = destinoDoToque(resposta, Notifications.DEFAULT_ACTION_IDENTIFIER);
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
