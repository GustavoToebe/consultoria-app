import { chaveDoNome, conferirLista, csvDasProntas, idsParaConvite, lerListaColada, resumoDaConferencia, telefoneDaLinha, textoDosQueFicaramDeFora, type AlunoParaCasar } from './colarListaDeAlunos';

// Só dados fictícios.
const ALUNOS: AlunoParaCasar[] = [
  { id: 'a1', nome: 'Ana Fictícia', ativo: true, temAcesso: false },
  { id: 'a2', nome: 'Bruno Exemplo', ativo: true, temAcesso: true },
  { id: 'a3', nome: 'Carla  Teste', ativo: true, temAcesso: false },
  { id: 'a4', nome: 'Diego Modelo', ativo: true, temAcesso: false },
  { id: 'a5', nome: 'Diego Modelo', ativo: true, temAcesso: false },
  { id: 'a6', nome: 'Elisa Amostra', ativo: false, temAcesso: false },
  { id: 'a7', nome: 'Fábio "Fabão" Demonstração', ativo: true, temAcesso: false },
];

describe('lerListaColada', () => {
  it('uma pessoa por linha, com qualquer separador e ordem; e-mail em minúsculas; telefone só com DDD e número', () => {
    const lidas = lerListaColada([
      'Nome;E-mail;Telefone',
      'Ana Fictícia;ANA@exemplo.test;(45) 99999-0001',
      'bruno@exemplo.test\tBruno Exemplo',
      'Carla Teste - carla@exemplo.test - +55 45 98888-0002',
      '',
      '[09/12, 13:07] Diego Modelo: diego@exemplo.test',
      'Elisa Amostra, 45 3333-0003',
    ].join('\n'));
    expect(lidas).toEqual([
      { linha: 2, nome: 'Ana Fictícia', email: 'ana@exemplo.test', telefone: '45999990001' },
      { linha: 3, nome: 'Bruno Exemplo', email: 'bruno@exemplo.test', telefone: null },
      { linha: 4, nome: 'Carla Teste', email: 'carla@exemplo.test', telefone: '45988880002' },
      { linha: 6, nome: 'Diego Modelo', email: 'diego@exemplo.test', telefone: null },
      { linha: 7, nome: 'Elisa Amostra', email: null, telefone: '4533330003' },
    ]);
  });

  it('linha só com e-mail (sem nome) e texto vazio não viram linha', () => {
    expect(lerListaColada('solto@exemplo.test\n   \n')).toEqual([]);
    expect(lerListaColada('')).toEqual([]);
  });

  it('telefone: tira o 55 e recusa o que não tem 10 ou 11 dígitos', () => {
    expect(telefoneDaLinha('+55 (45) 99999-0001')).toBe('45999990001');
    expect(telefoneDaLinha('45 3333-0003')).toBe('4533330003');
    expect(telefoneDaLinha('9999-0001')).toBeNull();
  });
});

describe('chaveDoNome', () => {
  it('igual à do servidor: sem acento, um espaço só, sem pontas, minúsculas', () => {
    expect(chaveDoNome('  Fábio   DEMONSTRAÇÃO ')).toBe('fabio demonstracao');
    expect(chaveDoNome('Carla  Teste')).toBe(chaveDoNome('carla teste'));
  });
});

describe('conferirLista', () => {
  const conferir = (texto: string) => conferirLista(lerListaColada(texto), ALUNOS);
  const situacoes = (texto: string) => conferir(texto).map((l) => l.situacao);

  it('pronto só com um aluno ativo e sem acesso, e-mail válido e nada repetido', () => {
    const [ana] = conferir('ana ficticia; ana@exemplo.test');
    expect(ana).toMatchObject({ situacao: 'PRONTO', alunoId: 'a1', alunoNome: 'Ana Fictícia' });
    expect(situacoes('Carla Teste carla@exemplo.test')).toEqual(['PRONTO']);
  });

  it('cada motivo para ficar de fora', () => {
    expect(situacoes('Bruno Exemplo bruno@exemplo.test')).toEqual(['JA_TEM_ACESSO']);
    expect(situacoes('Gabi Inexistente gabi@exemplo.test')).toEqual(['NAO_ENCONTRADO']);
    expect(situacoes('Diego Modelo diego@exemplo.test')).toEqual(['NOME_REPETIDO_NOS_ALUNOS']);
    expect(situacoes('Elisa Amostra elisa@exemplo.test')).toEqual(['INATIVO']);
    expect(situacoes('Ana Fictícia 45 99999-0001')).toEqual(['SEM_EMAIL']);
    expect(situacoes('Ana Fictícia a@exemplo.test\nAna Ficticia b@exemplo.test')).toEqual(['NOME_REPETIDO_NA_LISTA', 'NOME_REPETIDO_NA_LISTA']);
    expect(situacoes('Ana Fictícia igual@exemplo.test\nCarla Teste igual@exemplo.test')).toEqual(['EMAIL_REPETIDO_NA_LISTA', 'EMAIL_REPETIDO_NA_LISTA']);
  });

  it('resumo, CSV só das prontas com o nome do cadastro, e a lista dos que ficaram de fora', () => {
    const linhas = conferir('ana ficticia;ana@exemplo.test;45 99999-0001\nBruno Exemplo;bruno@exemplo.test\nGabi Inexistente;gabi@exemplo.test\nfabio "fabao" demonstracao;fabio@exemplo.test');
    expect(resumoDaConferencia(linhas)).toBe('2 prontos · 1 não é aluno · 1 já tem acesso');
    expect(csvDasProntas(linhas)).toBe('"nome";"email";"telefone"\r\n"Ana Fictícia";"ana@exemplo.test";"45999990001"\r\n"Fábio ""Fabão"" Demonstração";"fabio@exemplo.test";""');
    expect(textoDosQueFicaramDeFora(linhas)).toBe('Gabi Inexistente <gabi@exemplo.test> · Não é aluno');
  });

  it('quem veio sem e-mail e casou com um aluno sem acesso vai para o convite', () => {
    const alunos = [{ id: 'a1', nome: 'Ana Fictícia', ativo: true, temAcesso: false }, { id: 'a2', nome: 'Bruno Exemplo', ativo: true, temAcesso: true }];
    const linhas = conferirLista(lerListaColada('Ana Fictícia\nBruno Exemplo\nCarla Inventada'), alunos);
    expect(linhas.map((l) => l.situacao)).toEqual(['SEM_EMAIL', 'JA_TEM_ACESSO', 'NAO_ENCONTRADO']);
    expect(idsParaConvite(linhas)).toEqual(['a1']);
  });
});
