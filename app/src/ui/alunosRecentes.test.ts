import { esquecerAluno, lembrarAluno } from './alunosRecentes';
import { lerDaSessao, limparCacheDaSessao } from './cacheDaSessao';

const lista = () => (lerDaSessao<{ id: string; nome: string }[]>('alunos-recentes') ?? []).map((a) => `${a.id}:${a.nome}`);

beforeEach(() => limparCacheDaSessao());

it('o último aberto vem primeiro, sem repetir e com o nome de agora; guarda até cinco', () => {
  for (const id of ['1', '2', '3', '4', '5', '6']) lembrarAluno({ id, nome: `Aluno ${id}` });
  expect(lista()).toEqual(['6:Aluno 6', '5:Aluno 5', '4:Aluno 4', '3:Aluno 3', '2:Aluno 2']);
  lembrarAluno({ id: '4', nome: 'Nome novo' });
  expect(lista()).toEqual(['4:Nome novo', '6:Aluno 6', '5:Aluno 5', '3:Aluno 3', '2:Aluno 2']);
});

it('guarda só id e nome, esquece o anonimizado e some ao sair da conta', () => {
  const comTelefone = { id: '1', nome: 'Ana Fictícia', telefone: '(00) 00000-0000' };
  lembrarAluno(comTelefone);
  expect(lerDaSessao('alunos-recentes')).toEqual([{ id: '1', nome: 'Ana Fictícia' }]);
  esquecerAluno('1');
  expect(lista()).toEqual([]);
  lembrarAluno({ id: '2', nome: 'Bia Fictícia' });
  limparCacheDaSessao();
  expect(lista()).toEqual([]);
});
