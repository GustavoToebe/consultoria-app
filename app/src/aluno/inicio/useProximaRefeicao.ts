import type { ConteudoDieta } from '../../api/tipos';
import { normalizarDieta } from '../../dominio/dieta';
import { valoresVisiveis } from '../../dominio/exibicaoDosValores';
import { detalheDoQueFaltou, proximaParaMarcar, refeicaoMarcada } from '../../dominio/marcacaoDaDieta';
import { refeicoesDoDia } from '../../dominio/variacoesDaDieta';
import { useAluno } from '../../offline/AlunoProvider';
import { useEmPrevia } from '../../ui/emPrevia';
import { useMarcacaoNaTela } from '../dieta/useMarcacaoNaTela';

export interface ProximaNoInicio {
  uid: string;
  nome: string;
  /** "12:30 · 466 kcal" (a kcal só quando a dieta a mostra ao aluno). */
  detalhe: string;
  feita: boolean;
  alternar: () => void;
}

/**
 * A próxima refeição com o ✓ no cartão da Dieta do Início (`dominio/marcacaoDaDieta.proximaParaMarcar`): grava igual à Dieta, e
 * tocar de novo desmarca. Nula na prévia, com a marcação desligada, sem horário ou depois da última do dia (aí o cartão é o de antes).
 */
export function useProximaRefeicao(conteudo: ConteudoDieta | null | undefined, dia: number, agora: string): ProximaNoInicio | null {
  const { marcacaoDaDieta } = useAluno();
  const emPrevia = useEmPrevia();
  const refeicoes = conteudo ? refeicoesDoDia(normalizarDieta(conteudo), dia) : [];
  const marcacao = useMarcacaoNaTela(emPrevia ? null : marcacaoDaDieta, refeicoes, refeicoes.length > 0);
  const proxima = proximaParaMarcar(refeicoes, agora);
  const refeicao = refeicoes.find((r) => r.uid === proxima?.refeicaoUid);
  if (!marcacao || !proxima || !refeicao) return null;
  return {
    uid: refeicao.uid,
    nome: proxima.nome,
    detalhe: detalheDoQueFaltou(proxima, valoresVisiveis(conteudo?.exibicaoValores).kcal),
    feita: !!refeicaoMarcada(marcacao.marcadas, refeicao.uid),
    alternar: () => marcacao.alternar(refeicao),
  };
}
