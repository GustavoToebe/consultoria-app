import { esquecerConfiguracaoDeFotos } from '../aluno/atualizacao/fotos/configuracaoSalva';
import { apagarTodasAsFotosLocais } from '../aluno/atualizacao/fotos/fotosLocais';
import { cancelarLembretesAtualizacao } from '../aluno/atualizacao/lembretes';
import { encerrarLembretesDeCompromisso } from '../aluno/compromissos/lembretes';
import { removerNotificacoesDoTreino } from '../aluno/treinoForaDoApp/notificacoes';
import type { MotivoDoEncerramento } from '../dominio/encerrarSessaoLocal';
import { novoUid } from '../dominio/uid';
import { abrirRepositorio } from './abrirRepositorio';
import { asyncStorage } from './armazenamento';
import { apagarTodasAsMidiasLocais } from './arquivoDeMidia';
import { esquecerFilaRetida, registrarFilaRetida } from './filasRetidas';
import { apagarRascunhosDeTentativa } from './rascunhosDeTentativa';
import type { RepositorioLocal } from './repositorioLocal';
import { apagarVideosGuardados } from './videosGuardados';

/**
 * Limpa do aparelho o que é do aluno quando a sessão acaba. Em `sair` e em `recusada` saem lembretes (de atualização e de
 * compromisso), as notificações do treino em andamento, fotos locais, cópias dos vídeos dos exercícios, o rascunho do
 * campeonato, configuração de fotos, plano, dieta, mobilidade e o
 * que já foi enviado; fica só o que falta enviar (registros, notas, placas, fotos e vídeo do treino), para o mesmo aluno
 * enviar ao entrar de novo (`DIAS_FILA_RETIDA`). Em `excluida` (conta excluída, acesso retirado ou "Sair e apagar deste
 * aparelho") não sobra nada, nem as preferências; se a mídia ou o rascunho não saírem, o resto sai mesmo assim e a função
 * rejeita (em `sair` e `recusada` a falha é engolida, e o prazo do rascunho o apaga depois).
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
  let falha: { erro: unknown } | null = null;
  if (motivo === 'excluida') {
    try {
      // Esperado: a web recarrega logo depois (troca de conta) e cortaria a exclusão no meio.
      await apagarTodasAsMidiasLocais(usuarioId);
    } catch (erro) {
      falha = { erro };
    }
  }
  await apagarVideosGuardados(usuarioId).catch(() => undefined);
  try {
    await apagarRascunhosDeTentativa(usuarioId);
  } catch (erro) {
    if (motivo === 'excluida') falha ??= { erro };
  }
  await esquecerConfiguracaoDeFotos(usuarioId);
  const alvo = repositorio ?? abrirRepositorio(usuarioId, novoUid);
  try {
    if (motivo !== 'excluida') {
      // Primeiro anota na lista do aparelho: se o app morrer no meio, a varredura ainda acha a fila para vencer.
      await registrarFilaRetida(usuarioId);
      await alvo.reterSoAFila();
    } else {
      await apagarChavesSoltas(usuarioId);
      await esquecerFilaRetida(usuarioId);
      // Por último: apagado, o repositório ignora gravação; nada depois dele pode falhar com a pessoa ainda na conta.
      try {
        await alvo.apagarTudo();
      } catch (erro) {
        // Sobrou no aparelho: volta à lista, para a varredura dos 30 dias ainda achar a fila.
        await registrarFilaRetida(usuarioId).catch(() => undefined);
        throw erro;
      }
    }
  } finally {
    if (!repositorio) await alvo.fechar().catch(() => undefined);
  }
  if (falha) throw falha.erro;
}

/**
 * O que é da pessoa e fica fora do repositório (preferências, plano visto, nomes da troca, marcas do desktop): toda chave
 * com o id dela. Menos a do banco a apagar, que é o que faz a próxima abertura tentar de novo.
 */
async function apagarChavesSoltas(usuarioId: string): Promise<void> {
  const chaves = (await asyncStorage.chaves()).filter((c) => c.includes(`:${usuarioId}`) && !c.startsWith('treinos:banco_a_apagar:'));
  await asyncStorage.apagar(chaves);
}

/** "Sair e apagar": rascunho do campeonato, vídeo e foto primeiro. Rejeitando, a fila não foi tocada e a pessoa continua na conta. */
export async function apagarArquivosDoAluno(usuarioId: string): Promise<void> {
  await apagarRascunhosDeTentativa(usuarioId);
  await apagarTodasAsMidiasLocais(usuarioId);
  await apagarTodasAsFotosLocais(usuarioId);
}
