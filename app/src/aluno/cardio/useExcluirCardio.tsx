import { useState } from 'react';

import { useAluno } from '../../offline/AlunoProvider';
import type { RegistroCardioLocal } from '../../offline/repositorioLocal';
import { useAviso } from '../../ui/Aviso';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { linhaDoCardio, rotuloDoTipo } from './alvoDoCardio';

/** Excluir um cardio, com a pergunta: o mesmo no Histórico e na casa do cardio. `painel` se desenha uma vez. */
export function useExcluirCardio() {
  const { salvarCardio } = useAluno();
  const { avisar } = useAviso();
  const [excluindo, setExcluindo] = useState<RegistroCardioLocal | null>(null);
  const excluir = () => {
    if (!excluindo) return;
    setExcluindo(null);
    salvarCardio({ ...excluindo, removido: true }).then(() => avisar('Cardio excluído.'), () => avisar('Não foi possível excluir o cardio. Tente de novo.', 'perigo'));
  };
  const painel = (
    <PainelConfirmacao visivel={!!excluindo} titulo="Excluir este cardio?"
      mensagem={excluindo ? `${rotuloDoTipo(excluindo.tipo)}, ${linhaDoCardio(excluindo)}.${excluindo.planoVersaoId ? ' O ✓ deste bloco no treino desse dia também é desmarcado.' : ''}` : undefined}
      rotuloCancelar="Manter" rotuloConfirmar="Excluir cardio" perigo aoCancelar={() => setExcluindo(null)} aoConfirmar={excluir} />
  );
  return { pedirExclusao: setExcluindo, painel };
}
