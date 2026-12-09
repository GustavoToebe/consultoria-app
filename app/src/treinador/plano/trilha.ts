import type { PassoDaTrilha } from '../../ui/Cabecalho';

/**
 * Trilha do topo dos editores de plano. O plano não traz o nome do aluno, então o passo do meio é "Ficha do aluno"
 * (sem rota nova só para isso). Modelo do Planejamento não tem aluno. `pasta`: o plano é de uma pasta (editor de treino,
 * 09/12), e a trilha ganha o passo dela antes do plano ("Pasta 08/12–22/12"), que volta à ficha com a Folha da pasta.
 */
export function trilhaDoPlano(modelo: boolean, alunoId: string | null | undefined, rotulo: string, pasta?: PassoDaTrilha): PassoDaTrilha[] {
  if (modelo || !alunoId) return [{ rotulo: 'Planejamento', href: '/treinador/planejamento' }, { rotulo }];
  return [
    { rotulo: 'Alunos', href: '/treinador/alunos' },
    { rotulo: 'Ficha do aluno', href: `/treinador/alunos/${alunoId}` },
    ...(pasta ? [pasta] : []),
    { rotulo },
  ];
}
