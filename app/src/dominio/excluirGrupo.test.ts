import {
  avisoDasPublicacoesDoGrupo, avisoDosAlunosDoGrupo, digitouONomeDoGrupo, mensagemDaExclusaoDoGrupo, motivoParaNaoExcluirGrupo,
  pedeONomeParaExcluir,
} from './excluirGrupo';

const VAZIO = { nome: 'Turma das 6h', membros: 0, publicacoes: 0 };
const COM_POSTS = { nome: 'Turma das 6h', membros: 5, publicacoes: 3 };

describe('excluir o grupo da Comunidade', () => {
  test('o nome vale sem diferença de caixa e sem espaços nas pontas', () => {
    expect(digitouONomeDoGrupo('Turma das 6h', 'Turma das 6h')).toBe(true);
    expect(digitouONomeDoGrupo('  turma DAS 6H ', 'Turma das 6h')).toBe(true);
    expect(digitouONomeDoGrupo('Turma das 6', 'Turma das 6h')).toBe(false);
    expect(digitouONomeDoGrupo('', 'Turma das 6h')).toBe(false);
    expect(digitouONomeDoGrupo('ÁGUIAS', 'Águias')).toBe(true);
  });

  test('só pede o nome quando há publicações a apagar', () => {
    expect(pedeONomeParaExcluir(VAZIO)).toBe(false);
    expect(pedeONomeParaExcluir(COM_POSTS)).toBe(true);
    expect(motivoParaNaoExcluirGrupo(VAZIO, '')).toBeNull();
    expect(motivoParaNaoExcluirGrupo({ ...VAZIO, membros: 4 }, '')).toBeNull();
    expect(motivoParaNaoExcluirGrupo(COM_POSTS, '')).toBe('Digite o nome do grupo para confirmar.');
    expect(motivoParaNaoExcluirGrupo(COM_POSTS, 'outro')).toBe('Digite o nome do grupo para confirmar.');
    expect(motivoParaNaoExcluirGrupo(COM_POSTS, ' turma das 6H')).toBeNull();
  });

  test('os alunos que saem, no singular e no plural', () => {
    expect(avisoDosAlunosDoGrupo(0)).toBeNull();
    expect(avisoDosAlunosDoGrupo(null)).toBe('Os alunos do grupo voltam a ficar sem grupo.');
    expect(avisoDosAlunosDoGrupo(1)).toBe('1 aluno volta a ficar sem grupo.');
    expect(avisoDosAlunosDoGrupo(5)).toBe('5 alunos voltam a ficar sem grupo.');
  });

  test('as publicações apagadas, no singular e no plural', () => {
    expect(avisoDasPublicacoesDoGrupo(0)).toBeNull();
    expect(avisoDasPublicacoesDoGrupo(1)).toBe('1 publicação e as fotos dela serão apagadas para sempre.');
    expect(avisoDasPublicacoesDoGrupo(3)).toBe('3 publicações e as fotos delas serão apagadas para sempre.');
  });

  test('a mensagem junta o que se aplica', () => {
    expect(mensagemDaExclusaoDoGrupo(VAZIO)).toBe('O grupo «Turma das 6h» será excluído.');
    expect(mensagemDaExclusaoDoGrupo({ ...VAZIO, membros: 1 })).toBe('O grupo «Turma das 6h» será excluído. 1 aluno volta a ficar sem grupo.');
    expect(mensagemDaExclusaoDoGrupo(COM_POSTS)).toBe(
      'O grupo «Turma das 6h» será excluído. 5 alunos voltam a ficar sem grupo. 3 publicações e as fotos delas serão apagadas para sempre.',
    );
  });
});
