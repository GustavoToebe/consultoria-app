import type { ReactNode } from 'react';

import { alergenosDoAluno } from '../../api/rotas';
import { ProvedorDeAlergenos } from '../../ui/AlertaDeAlergeno';
import { useCarregar } from '../../ui/useCarregar';

/** Os alertas do aluno para o editor e o "Ver como o aluno" da dieta dele; sem aluno (modelo), nada é pedido. */
export function ComAlergenosDoAluno({ alunoId, children }: { alunoId: string | null; children: ReactNode }) {
  const { dados, erro } = useCarregar(alunoId ? `alergenos:${alunoId}` : null, () => alergenosDoAluno(alunoId!));
  return <ProvedorDeAlergenos dados={dados ?? null} falhou={!!erro}>{children}</ProvedorDeAlergenos>;
}
