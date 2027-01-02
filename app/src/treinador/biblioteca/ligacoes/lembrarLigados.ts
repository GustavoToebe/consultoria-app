import { listarExercicios } from '../../../api/rotas';
import type { ResultadoDaLigacao } from '../../../api/tipos';
import { ensinoDe } from '../../../dominio/dicionarioDoColar';
import { ensinarApelido } from '../../../servicos/importacaoAssistida';
import { buscarDaSessao } from '../../../ui/cacheDaSessao';
import { CHAVE_DOS_EXERCICIOS } from '../../plano/cacheDosPlanos';

/**
 * Guarda os nomes ligados no Dicionário da consultoria. O Dicionário acha o exercício pelo nome na biblioteca, que pode não
 * ser o do catálogo: por isso o nome vem do id que a API devolveu. Um pedido por vez, para não soltar centenas juntos.
 * Devolve quantos não entraram.
 */
export async function lembrarLigados(ligados: readonly ResultadoDaLigacao[]): Promise<number> {
  const exercicios = await buscarDaSessao(CHAVE_DOS_EXERCICIOS, () => listarExercicios()).catch(() => []);
  let fora = 0;
  for (const l of ligados) {
    const nome = exercicios.find((e) => e.id === l.exercicioId)?.nome;
    const ensino = nome ? ensinoDe('EXERCICIO', l.nome, nome, l.exercicioId) : null;
    try {
      if (ensino) await ensinarApelido(ensino);
      else fora += 1;
    } catch {
      fora += 1;
    }
  }
  return fora;
}
