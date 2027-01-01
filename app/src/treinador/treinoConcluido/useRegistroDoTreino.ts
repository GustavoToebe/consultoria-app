import { useEffect, useState } from 'react';

import { ErroApi } from '../../api/cliente';
import { execucoesDoAluno, marcarNotasVistas, midiasDaSessaoParaTreinador, notasDeExercicioDoAlunoParaTreinador, trocasDeExercicioDoAluno } from '../../api/rotas';
import type { SessaoConcluidaDoServidor } from '../../api/tipos';
import { deveMarcarNotasVistas, exerciciosDoTreino, textoDaRegraNotaNoTreino } from '../../dominio/treinoConcluidoNaFicha';
import { useSessao } from '../../sessao/SessaoProvider';
import { usePassoNoHistorico } from '../../ui/historicoDasFolhas';
import { useCarregar } from '../../ui/useCarregar';
import type { FotosAbertas } from './MidiasDoTreino';

/** A rota das notas ainda não existe na produção (D13) ou o retorno está desligado: a tela segue sem as notas, sem erro. */
const semNotas = (e: unknown) => e instanceof ErroApi && (e.status === 403 || e.status === 404 || e.status === 503);

/**
 * Os dados e o comportamento do registro de um treino concluído, com dois desenhos: a folha da ficha e do Início
 * (`FolhaTreinoConcluido`) e o modal da lista "Treinos concluídos" (`ModalDoTreinoConcluido`). Cada parte é buscada só ao
 * abrir; sem `ALUNO_SENSIVEL_LER` (`restrito`) as notas e as mídias nem são buscadas. Com nota e permissão, marca o "Visto"
 * das notas depois que elas chegaram à tela. A nota e o comentário são dado do aluno: só na tela, nunca em log ou aviso.
 * Quem usa monta um componente por sessão (`key`), então a resposta de um treino nunca aparece no outro.
 */
export function useRegistroDoTreino(alunoId: string, sessao: SessaoConcluidaDoServidor) {
  const { pode } = useSessao();
  const [aberta, setAberta] = useState<FotosAbertas | null>(null);
  // Na web, o voltar do navegador com a foto aberta volta ao treino (não fecha a folha).
  usePassoNoHistorico(aberta !== null, () => setAberta(null));
  const restrito = !!sessao.restrito;
  const exec = useCarregar(`treino-concluido:${alunoId}:${sessao.data}`, () => execucoesDoAluno(alunoId, sessao.data, sessao.data));
  const notas = useCarregar(restrito ? null : `notas-treino:${alunoId}:${sessao.data}`, () => notasDeExercicioDoAlunoParaTreinador(alunoId, sessao.data, sessao.data));
  const sessaoId = sessao.id;
  // A troca "só hoje" no nome do exercício. Falhar (403 sem REGISTRO_LER, rede) só deixa o nome simples.
  // shortcut: a rota sem `de`/`ate` cobre os últimos 7 dias; treino mais antigo sai sem a frase da troca. Trocar quando `rotas.trocasDeExercicioDoAluno` aceitar o período.
  const trocas = useCarregar(`trocas-treino:${alunoId}`, () => trocasDeExercicioDoAluno(alunoId));
  const comMidias = !restrito && !!sessaoId && (sessao.midias ?? 0) > 0;
  const midias = useCarregar(comMidias ? `midias-treino:${alunoId}:${sessaoId}` : null, () => midiasDaSessaoParaTreinador(alunoId, sessaoId!));
  // "Visto" das notas depois que elas chegaram à tela: PUT próprio, idempotente, sem estado (falha ou rota ausente não mudam nada).
  const notasNaTela = notas.dados !== undefined;
  const marcar = deveMarcarNotasVistas(sessao);
  useEffect(() => {
    if (notasNaTela && marcar && sessaoId) void marcarNotasVistas(alunoId, sessaoId).catch(() => undefined);
  }, [notasNaTela, marcar, alunoId, sessaoId]);
  // Erro nas notas não segura os exercícios: aparecem sem as notas, com o erro e o "Tentar de novo" acima.
  const notasProntas = restrito || notas.dados !== undefined || notas.erro !== undefined;
  const trocasProntas = trocas.dados !== undefined || trocas.erro !== undefined;
  const exercicios = exec.dados && notasProntas && trocasProntas ? exerciciosDoTreino(exec.dados, sessao, notas.dados?.notas ?? [], trocas.dados?.trocas ?? []) : null;
  const planoAnterior = !!exec.dados?.some((d) => d.data === sessao.data && d.sessoes.some((s) => s.sessaoUid === sessao.sessaoUid && s.planoAnterior));
  return {
    restrito, exec, notas, midias, comMidias, exercicios, aberta, setAberta, planoAnterior,
    erroDasNotas: notas.erro && !semNotas(notas.erro) ? notas.erro : undefined,
    regra: sessao.comNota ? textoDaRegraNotaNoTreino(notas.dados?.regraNotaNoTreino) : null,
    // O link das regras só para quem abre a tela delas (mesma guarda da rota: `dominio/permissoes`).
    verRegras: pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER'),
  };
}
