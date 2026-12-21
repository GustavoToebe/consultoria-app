import { router } from 'expo-router';

import type { ConteudoDieta } from '../../api/tipos';
import { normalizarDieta } from '../../dominio/dieta';
import { valoresVisiveis } from '../../dominio/exibicaoDosValores';
import { refeicoesDoDia } from '../../dominio/variacoesDaDieta';
import { useAluno } from '../../offline/AlunoProvider';
import { useEmPrevia } from '../../ui/emPrevia';
import { LembreteDoQueFaltou } from '../dieta/LembreteDoQueFaltou';
import { useMarcacaoNaTela } from '../dieta/useMarcacaoNaTela';

/**
 * O lembrete das refeições que faltaram marcar no Início, abaixo do cartão da dieta: a mesma peça e o mesmo hook da Dieta
 * (marcar pelo check grava igual), com até 3 refeições. Tocar no nome abre a Dieta já nela. Nada na prévia, com a marcação
 * desligada ou sem nada para lembrar.
 */
export function LembreteDaDietaNoInicio({ conteudo, dia }: { conteudo: ConteudoDieta | null | undefined; dia: number }) {
  const { marcacaoDaDieta } = useAluno();
  const emPrevia = useEmPrevia();
  const refeicoes = conteudo ? refeicoesDoDia(normalizarDieta(conteudo), dia) : [];
  const marcacao = useMarcacaoNaTela(emPrevia ? null : marcacaoDaDieta, refeicoes, refeicoes.length > 0);
  if (!marcacao || !conteudo) return null;
  return (
    <LembreteDoQueFaltou faltas={marcacao.faltas} comKcal={valoresVisiveis(conteudo.exibicaoValores).kcal}
      aoIrPara={(f) => router.push({ pathname: '/aluno/dieta', params: { refeicao: f.refeicaoUid } })}
      aoMarcar={(f) => { const r = refeicoes.find((x) => x.uid === f.refeicaoUid); if (r) marcacao.alternar(r); }} />
  );
}
