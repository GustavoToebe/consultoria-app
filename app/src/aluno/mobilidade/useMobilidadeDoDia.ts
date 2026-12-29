import type { ConteudoMobilidadeApi, VersaoDetalhe } from '../../api/tipos';
import { hojeIso } from '../../dominio/formatos';
import { datasDaMobilidade, feitosDoDia } from '../../dominio/mobilidadeFeita';
import { travadoPelaConclusao } from '../../dominio/planoConcluido';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';

export type VersaoDaMobilidade = VersaoDetalhe<ConteudoMobilidadeApi>;

/**
 * Quem pode marcar a mobilidade, em que dias e o que já está feito: a mesma regra para a tela, o cartão do Início e o da aba
 * Treino, para um nunca oferecer o que o outro nega. Marcar só vale na mobilidade vigente (a de outra pasta, ou uma versão
 * que já foi trocada, é consulta), com o recurso no plano e com dia para marcar.
 */
export function useMobilidadeDoDia(versao: VersaoDaMobilidade | null) {
  const { avisar } = useAviso();
  const { temFuncionalidade } = useSessao();
  const { mobilidade, escolhida, marcasDeMobilidade, marcarMobilidade } = useAluno();
  const hoje = hojeIso();
  const vigente = !!versao && !escolhida && versao.id === mobilidade?.id;
  const noPlano = temFuncionalidade('MOBILIDADE');
  // Pasta concluída que já não é a atual (D6): só os dias até a conclusão, a mesma regra do servidor, também sem internet.
  const pasta = { concluidaEm: vigente ? mobilidade?.pastaConcluidaEm : null, atual: mobilidade?.pastaAtual };
  const todas = versao ? datasDaMobilidade(versao, hoje) : [];
  const datas = todas.filter((d) => !travadoPelaConclusao(d, pasta));
  const podeMarcar = vigente && noPlano && datas.length > 0;
  return {
    hoje,
    datas,
    podeMarcar,
    /** Por que não dá para marcar (o aluno vê o conteúdo, sem os botões); `null` quando dá. */
    motivo: podeMarcar ? null : semMarcar(vigente, noPlano, todas.length > 0),
    feitosEm: (data: string): Set<string> => (versao ? feitosDoDia(marcasDeMobilidade, versao.id, data) : new Set()),
    /** Grava no aparelho na hora (a fila envia depois). `false` = o aparelho não gravou, com o aviso já na tela. */
    marcar: async (item: { uid: string; secaoUid: string }, data: string, feito: boolean): Promise<boolean> => {
      if (!versao) return false;
      try {
        await marcarMobilidade({ planoVersaoId: versao.id, secaoUid: item.secaoUid, itemUid: item.uid, data, feito });
        return true;
      } catch {
        avisar('Não foi possível guardar neste aparelho. Tente de novo.', 'perigo');
        return false;
      }
    },
  };
}

function semMarcar(vigente: boolean, noPlano: boolean, tinhaDatas: boolean): string {
  if (!vigente) return 'Este plano é só para consulta: marcar como feito vale na mobilidade em uso.';
  if (!noPlano) return 'A marcação da mobilidade não está disponível agora: dá para ver, mas não para marcar como feito. Fale com o seu treinador.';
  if (tinhaDatas) return 'Esta pasta foi concluída: dá para ver, mas não para marcar como feito.';
  return 'Fora do período desta mobilidade: não há dia para marcar.';
}
