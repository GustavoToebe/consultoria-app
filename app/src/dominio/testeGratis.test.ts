import { alunosDoTeste, telaLivreParaJanela, textoDosGuardados, tituloDaJanela, tituloDoCartao } from './testeGratis';
import { diaDoFechamento } from './prazoTeste';

test('títulos do cartão e da janela nos últimos dias', () => {
  expect([7, 3, 2, 1].map(tituloDoCartao)).toEqual([
    'Teste grátis · faltam 7 dias', 'Teste grátis · faltam 3 dias', 'Teste grátis · faltam 2 dias', 'Teste grátis · último dia',
  ]);
  expect([2, 1].map(tituloDaJanela)).toEqual(['Faltam 2 dias do seu teste', 'Hoje é o último dia do seu teste']);
});

test('o dia em que o acesso fecha é o de Brasília, inclusive na virada do mês', () => {
  expect(diaDoFechamento(Date.parse('2026-12-22T03:00:00Z'))).toBe('22');
  expect(diaDoFechamento(Date.parse('2027-01-01T03:00:00Z'))).toBe('1');
});

test('o que fica guardado nunca leva zero inventado', () => {
  expect(textoDosGuardados(null)).toBe('Seus alunos, treinos e dietas ficam guardados');
  expect(textoDosGuardados(0)).toBe('Seus alunos, treinos e dietas ficam guardados');
  expect(textoDosGuardados(1)).toBe('Seu 1 aluno, treinos e dietas ficam guardados');
  expect(textoDosGuardados(8)).toBe('Seus 8 alunos, treinos e dietas ficam guardados');
});

test('alunos do teste usam o limite da API e somem sem ele', () => {
  const item = (limite: number | null) => [{ codigo: 'alunos_ativos', usado: 3, limite }];
  expect(alunosDoTeste(item(10))).toBe('3 de 10 alunos do teste');
  expect(alunosDoTeste(item(null))).toBeNull();
  expect(alunosDoTeste(undefined)).toBeNull();
});

test('a janela só abre nas listas do menu', () => {
  for (const c of ['/treinador', '/treinador/alunos', '/treinador/agenda']) expect(telaLivreParaJanela(c)).toBe(true);
  for (const c of ['/treinador/alunos/novo', '/treinador/alunos/a1', '/treinador/treinos/t1', '/treinador/minha-conta',
    '/treinador/marca', '/treinador/configuracoes', '/aluno/treino']) expect(telaLivreParaJanela(c)).toBe(false);
});
