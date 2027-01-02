import type { ReactNode } from 'react';

import { alertasDoTreino } from '../../api/rotas';
import { ProvedorDeCuidados } from '../../ui/AlertaDeCuidado';
import { useCarregar } from '../../ui/useCarregar';

/** Os avisos do aluno para o editor do treino dele; no modelo nada é pedido, e os de um aluno nunca aparecem no de outro. */
export function ComCuidadosDoAluno({ alunoId, children }: { alunoId: string | null; children: ReactNode }) {
  const { dados, erro, dadosDeOutraChave } = useCarregar(alunoId ? `cuidados-do-treino:${alunoId}` : null, () => alertasDoTreino(alunoId!));
  return (
    <ProvedorDeCuidados dados={alunoId && !dadosDeOutraChave ? dados ?? null : null} falhou={!!alunoId && !!erro}>
      {children}
    </ProvedorDeCuidados>
  );
}
