/**
 * `GET /alunos/aniversariantes?dias=&meus=` (`ALUNO_LER`): nome, dia, mês e telefone. Nunca o ano nem a idade (D1 de
 * `docs/planos/aniversarios.md`); `diasAte` 0 = hoje. `telefone` é o mesmo da ficha do aluno (com ALUNO_LER); `null` = sem telefone.
 */
export interface AniversarianteDoAluno {
  alunoId: string;
  nome: string;
  dia: number;
  mes: number;
  diasAte: number;
  telefone: string | null;
}
