import type { EuResponse } from '../src/api/tipos';
import type { RespostasApi } from './api-falsa';

/**
 * Aquecimento e feeder nascem só guia: o aluno lê e não registra. Os specs que registram essas séries ligam o padrão da
 * consultoria ("Alunos anotam aquecimento e feeder", 23/12) no `GET /eu`. A tela segue abrindo na primeira série de trabalho.
 */
export function ligarAnotacaoDoAquecimento(rotas: RespostasApi): void {
  (rotas['GET /eu'] as { corpo: EuResponse }).corpo.alunosAnotamAquecimento = true;
}
