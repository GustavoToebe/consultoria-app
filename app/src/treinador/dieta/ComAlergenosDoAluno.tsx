import type { ReactNode } from 'react';

import { alergenosDoAluno } from '../../api/rotas';
import { ProvedorDeAlergenos } from '../../ui/AlertaDeAlergeno';
import { useCarregar } from '../../ui/useCarregar';

/** Os alertas do aluno para o editor e o "Ver como o aluno" da dieta dele; sem aluno (modelo), nada é pedido. */
export function ComAlergenosDoAluno({ alunoId, children }: { alunoId: string | null; children: ReactNode }) {
  const { dados, erro, dadosDeOutraChave } = useCarregar(alunoId ? `alergenos:${alunoId}` : null, () => alergenosDoAluno(alunoId!));
  // Os alertas de um aluno nunca aparecem na dieta de outro, nem num modelo, enquanto a busca nova não chega.
  return (
    <ProvedorDeAlergenos dados={alunoId && !dadosDeOutraChave ? dados ?? null : null} falhou={erro ? 'Não foi possível conferir os alérgenos deste aluno.' : null}>
      {children}
    </ProvedorDeAlergenos>
  );
}
