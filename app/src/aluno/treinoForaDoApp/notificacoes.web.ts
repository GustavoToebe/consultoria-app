import type { PlanoDeNotificacoes, ReacaoAoToque } from '../../dominio/treinoForaDoApp';

/** A web não tem notificação do treino: o aviso fica dentro do app (mesmo padrão de `compromissos/lembretes.web.ts`). */
export async function aplicarPlanoDeNotificacoes(_usuarioId: string, _plano: PlanoDeNotificacoes, _opcoes?: { forcar?: boolean }): Promise<void> { }
export async function removerNotificacoesDoTreino(_usuarioId: string): Promise<void> { }
export function ouvirToqueDoTreino(_aoReagir: (r: ReacaoAoToque) => void): () => void { return () => undefined; }
