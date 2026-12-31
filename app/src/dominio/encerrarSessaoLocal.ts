import { notificarLimpezaDeSessaoPwa } from '../pwa/estadoPwa';

/**
 * Por que a sessão local acaba. `sair` = a pessoa tocou em "Sair". `recusada` = o servidor derrubou a sessão no meio do
 * uso. Nos dois, sai tudo que é dado sensível, mas o que ainda não foi enviado fica, separado por usuário, até o mesmo
 * usuário entrar de novo ou vencer o prazo (`DIAS_FILA_RETIDA`). `excluida` = conta excluída, acesso retirado ou "Sair e
 * apagar deste aparelho": não sobra nada. Quem registra uma limpeza em `aoSair` decide o que isso significa para os seus dados.
 */
export type MotivoDoEncerramento = 'sair' | 'recusada' | 'excluida';

/**
 * Apaga do aparelho o que é da sessão: credenciais, perfil salvo e as limpezas registradas por `aoSair` (dados offline
 * do aluno, favoritos...). Vale para o "Sair" e para o servidor que recusou a sessão no meio do uso: nos dois, os dados
 * da pessoa não devem ficar no aparelho (a única exceção é o que ainda não foi enviado, fora da conta excluída).
 *
 * Ordem: credenciais primeiro (se algo falhar adiante, a sessão já não abre), depois o perfil salvo e por fim as
 * limpezas, cada uma isolada (uma que falhe não impede as outras). Sem `usuarioId` (sessão que nem chegou a abrir) não
 * há o que limpar por usuário. Só `limparSessaoLocal` pode lançar; as demais falhas são engolidas.
 */
export interface DependenciasDoEncerramento {
  /** Id de quem está encerrando, lido na hora (não uma cópia velha). */
  usuarioId: string | undefined;
  motivo: MotivoDoEncerramento;
  limparSessaoLocal: () => Promise<void>;
  removerPerfilSalvo: () => Promise<void>;
  limpezas: Iterable<(usuarioId: string, motivo: MotivoDoEncerramento) => Promise<void>>;
}

export async function apagarDadosDaSessaoLocal({
  usuarioId,
  motivo,
  limparSessaoLocal,
  removerPerfilSalvo,
  limpezas,
}: DependenciasDoEncerramento): Promise<void> {
  await limparSessaoLocal();
  notificarLimpezaDeSessaoPwa();
  await removerPerfilSalvo().catch(() => undefined);
  if (!usuarioId) return;
  for (const limpar of [...limpezas]) {
    await limpar(usuarioId, motivo).catch(() => undefined);
  }
}
