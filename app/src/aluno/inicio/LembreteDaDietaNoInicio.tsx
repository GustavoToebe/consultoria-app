import type { ConteudoDieta } from '../../api/tipos';
import { normalizarDieta } from '../../dominio/dieta';
import { refeicoesDoDia } from '../../dominio/variacoesDaDieta';
import { useAluno } from '../../offline/AlunoProvider';
import { useEmPrevia } from '../../ui/emPrevia';
import { LembreteDoQueFaltou } from '../dieta/LembreteDoQueFaltou';
import { useMarcacaoNaTela } from '../dieta/useMarcacaoNaTela';

/**
 * "Faltou da refeição 2: Banana · 120 g" com "Marcar agora" no Início, abaixo do cartão da dieta (a mesma peça e o mesmo
 * hook da Dieta, então "marcar" grava igual). Só a falta da refeição mais recente, como na Dieta; nada na prévia, com a
 * marcação desligada ou sem nada para lembrar.
 */
export function LembreteDaDietaNoInicio({ conteudo, dia }: { conteudo: ConteudoDieta | null | undefined; dia: number }) {
  const { marcacaoDaDieta } = useAluno();
  const emPrevia = useEmPrevia();
  const refeicoes = conteudo ? refeicoesDoDia(normalizarDieta(conteudo), dia) : [];
  const marcacao = useMarcacaoNaTela(emPrevia ? null : marcacaoDaDieta, refeicoes, refeicoes.length > 0);
  const falta = marcacao?.faltas.at(-1);
  return marcacao && falta ? <LembreteDoQueFaltou faltas={[falta]} aoMarcarAgora={marcacao.marcarFaltas} /> : null;
}
