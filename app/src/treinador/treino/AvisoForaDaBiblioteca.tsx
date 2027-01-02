import type { ExercicioPlano } from '../../api/tipos';
import { avisoSemLigacao } from '../../dominio/ligarExercicios';
import { Botao } from '../../ui/Botao';
import { Alerta } from '../../ui/Estados';

/** Exercício digitado, fora da biblioteca: o que o aluno perde, sem impedir salvar nem publicar. `aoLigar` só para quem altera a biblioteca. */
export function AvisoForaDaBiblioteca({ exercicios, modelo, aoLigar }: { exercicios: readonly ExercicioPlano[]; modelo: boolean; aoLigar?: () => void }) {
  const aviso = avisoSemLigacao(exercicios);
  if (!aviso) return null;
  return (
    <Alerta tom="atencao" titulo={aviso.titulo} texto={`${aviso.texto} Dá para ${modelo ? 'salvar' : 'publicar'} assim.`}>
      {aoLigar ? <Botao rotulo="Ligar à biblioteca" tipo="secundario" aoTocar={aoLigar} style={{ alignSelf: 'flex-start' }} /> : null}
    </Alerta>
  );
}
