import { useCallback, useEffect, useRef } from 'react';

import { hojeIso } from '../dominio/formatos';
import { ehDeAgora, textoDasSalvas } from '../dominio/preenchidas';
import type { ReferenciaDaSerie } from '../dominio/rascunhoDaSerie';
import { useAluno } from '../offline/AlunoProvider';
import { useAviso } from '../ui/Aviso';

/**
 * Salva as séries preenchidas do treino de agora e avisa "Série 1 salva" com "Desfazer" (28/12). Desfazer desmarca pela mesma
 * gravação: a série só volta a se salvar sozinha quando o aluno mudar um número. Devolve sempre a mesma função, para a tela
 * poder chamá-la ao sair.
 */
export function useSalvarSozinho(): (quais?: (ref: ReferenciaDaSerie) => boolean) => void {
  const { salvarPreenchidas, registrar } = useAluno();
  const { avisar } = useAviso();
  const salvar = async (quais: (ref: ReferenciaDaSerie) => boolean = () => true) => {
    const salvas = await salvarPreenchidas((ref, r) => quais(ref) && ehDeAgora(ref, r, hojeIso(), new Date()));
    if (!salvas.length) return;
    // Etapa salva no meio da série não tem o que desmarcar: a série ainda não está feita.
    const feitas = salvas.filter((s) => s.registro.concluida);
    avisar(textoDasSalvas(salvas), 'sucesso', feitas.length ? {
      rotulo: 'Desfazer',
      aoTocar: () => void Promise.all(feitas.map((s) => registrar({ ...s.registro, concluida: false }))).catch(() => avisar('Não foi possível desfazer. Desmarque a série na tela.', 'perigo')),
    } : undefined);
  };
  const atual = useRef(salvar);
  useEffect(() => { atual.current = salvar; });
  return useCallback((quais) => void atual.current(quais), []);
}
