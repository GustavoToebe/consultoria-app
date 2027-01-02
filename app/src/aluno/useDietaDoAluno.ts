import { ErroApi } from '../api/cliente';
import { dietaAluno } from '../api/rotas';
import type { DietaDoAluno } from '../api/tipos';
import { useAluno } from '../offline/AlunoProvider';
import { useCarregar } from '../ui/useCarregar';

/** A dieta na tela veio do aparelho (e por quê); `false` = veio do servidor agora. */
export type DietaSalva = false | 'semConexao' | 'servidorFora';

/**
 * Dieta publicada do aluno: busca online e guarda no aparelho; sem conexão ou com o servidor fora (5xx) devolve a última
 * vista (`salva` diz qual dos dois). `aoVoltar`: busca de novo na volta ao app (só em tela de leitura). Usada
 * pela aba Dieta e pelo cartão do início. A versão vem com a pasta dela (`pastaAtual`, `pastaConcluidaEm`), guardada junto,
 * como a mobilidade: a cópia salva antes do campo não tem `pastaAtual` e não mostra a faixa de plano anterior. Os alertas
 * de alérgeno vêm e ficam guardados junto: sem internet a dieta continua avisando.
 */
export function useDietaDoAluno({ aoVoltar = false } = {}) {
  const { repositorio } = useAluno();
  return useCarregar('dieta-aluno', async (): Promise<{ dieta: DietaDoAluno | null; salva: DietaSalva }> => {
    const guardada = await repositorio.lerDieta().catch(() => null);
    try {
      // Com a salva no aparelho não vale esperar a API voltar (`repetirNaTroca`, até 2 min): ela aparece na hora.
      const { dieta: versao, ...daPasta } = await dietaAluno({ semRepetir: !!guardada });
      const dieta: DietaDoAluno | null = versao ? { ...versao, ...daPasta } : null;
      await repositorio.salvarDieta(dieta);
      return { dieta, salva: false };
    } catch (e) {
      const foraDoAr = e instanceof ErroApi && (e.semConexao || e.status >= 500);
      if (guardada && foraDoAr) return { dieta: guardada, salva: (e as ErroApi).semConexao ? 'semConexao' : 'servidorFora' };
      throw e;
    }
  }, { aoVoltar, naoConta: (d) => d.salva === 'semConexao' });
}
