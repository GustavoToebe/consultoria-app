import { ErroApi } from '../api/cliente';
import { dietaAluno } from '../api/rotas';
import type { DietaDoAluno } from '../api/tipos';
import { useAluno } from '../offline/AlunoProvider';
import { useCarregar } from '../ui/useCarregar';

/**
 * Dieta publicada do aluno: busca online e guarda no aparelho; sem conexão devolve a última vista (`salva: true`). Usada
 * pela aba Dieta e pelo cartão do início. A versão vem com a pasta dela (`pastaAtual`, `pastaConcluidaEm`), guardada junto,
 * como a mobilidade: a cópia salva antes do campo não tem `pastaAtual` e não mostra a faixa de plano anterior.
 */
export function useDietaDoAluno() {
  const { repositorio } = useAluno();
  return useCarregar('dieta-aluno', async (): Promise<{ dieta: DietaDoAluno | null; salva: boolean }> => {
    try {
      const { dieta: versao, pastaConcluidaEm, pastaAtual } = await dietaAluno();
      const dieta: DietaDoAluno | null = versao ? { ...versao, pastaConcluidaEm, pastaAtual } : null;
      await repositorio.salvarDieta(dieta);
      return { dieta, salva: false };
    } catch (e) {
      const salva = e instanceof ErroApi && e.semConexao ? await repositorio.lerDieta() : null;
      if (salva) return { dieta: salva, salva: true };
      throw e;
    }
  });
}
