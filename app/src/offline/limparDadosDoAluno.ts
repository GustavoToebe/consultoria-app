import { esquecerConfiguracaoDeFotos } from '../aluno/atualizacao/fotos/configuracaoSalva';
import { apagarTodasAsFotosLocais } from '../aluno/atualizacao/fotos/fotosLocais';
import { cancelarLembretesAtualizacao } from '../aluno/atualizacao/lembretes';
import { encerrarLembretesDeCompromisso } from '../aluno/compromissos/lembretes';
import { removerNotificacoesDoTreino } from '../aluno/treinoForaDoApp/notificacoes';
import type { MotivoDoEncerramento } from '../dominio/encerrarSessaoLocal';
import { novoUid } from '../dominio/uid';
import { abrirRepositorio } from './abrirRepositorio';
import { apagarTodasAsMidiasLocais } from './arquivoDeMidia';
import { registrarFilaRetida } from './filasRetidas';
import type { RepositorioLocal } from './repositorioLocal';
import { apagarVideosGuardados } from './videosGuardados';

/**
 * Limpa do aparelho o que é do aluno quando a sessão acaba. Em `sair` e em `recusada` saem lembretes (de atualização e de
 * compromisso), as notificações do treino em andamento, fotos locais, cópias dos vídeos dos exercícios, configuração de fotos, plano, dieta, mobilidade e o
 * que já foi enviado; fica só o que falta enviar (registros, notas, placas, fotos e vídeo do treino), para o mesmo aluno
 * enviar ao entrar de novo (`DIAS_FILA_RETIDA`). Em `excluida` não sobra nada.
 * `repositorio` é o já aberto pelo `AlunoProvider`; sem ele (abertura do app com a sessão já recusada) abre o do usuário.
 */
export async function limparDadosDoAluno(
  usuarioId: string,
  motivo: MotivoDoEncerramento,
  repositorio?: RepositorioLocal,
): Promise<void> {
  await cancelarLembretesAtualizacao(usuarioId).catch(() => undefined);
  await encerrarLembretesDeCompromisso(usuarioId).catch(() => undefined);
  await removerNotificacoesDoTreino(usuarioId).catch(() => undefined);
  await apagarTodasAsFotosLocais(usuarioId).catch(() => undefined);
  // Arquivos de foto e vídeo do treino: os que faltam enviar ficam com a fila; o enviado já saiu no envio.
  if (motivo === 'excluida') {
    try {
      // Esperado: a web recarrega logo depois (troca de conta) e cortaria a exclusão no meio.
      await apagarTodasAsMidiasLocais(usuarioId);
    } catch {
      // Pasta que já não existe: nada a apagar.
    }
  }
  await apagarVideosGuardados(usuarioId).catch(() => undefined);
  await esquecerConfiguracaoDeFotos(usuarioId);
  const alvo = repositorio ?? abrirRepositorio(usuarioId, novoUid);
  try {
    if (motivo !== 'excluida') {
      // Primeiro anota na lista do aparelho: se o app morrer no meio, a varredura ainda acha a fila para vencer.
      await registrarFilaRetida(usuarioId);
      await alvo.reterSoAFila();
    } else {
      await alvo.apagarTudo();
    }
  } finally {
    if (!repositorio) await alvo.fechar().catch(() => undefined);
  }
}
