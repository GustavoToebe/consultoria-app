import { ErroApi } from '../api/cliente';
import { descricaoDaConta, escolhaVencida, inicialDoNome, rotuloDaConta } from './escolhaDeConta';

describe('escolha de conta', () => {
  it('descreve a conta pelo papel e pela consultoria', () => {
    expect(descricaoDaConta({ papel: 'ALUNO', consultoriaNome: ' Consultoria Exemplo ' })).toBe('Aluno em Consultoria Exemplo');
    expect(rotuloDaConta({ papel: 'TREINADOR', consultoriaNome: 'Studio Teste' })).toBe('Entrar como Treinador em Studio Teste');
  });

  it('usa a primeira letra do nome, em maiúscula', () => {
    expect(inicialDoNome('  studio teste')).toBe('S');
    expect(inicialDoNome('')).toBe('');
  });

  it('só o ESCOLHA_INVALIDA manda de volta ao formulário', () => {
    expect(escolhaVencida(new ErroApi(401, 'ESCOLHA_INVALIDA', 'A escolha da conta expirou. Entre de novo.'))).toBe(true);
    expect(escolhaVencida(new ErroApi(401, 'MFA_CODIGO_INVALIDO', 'Código inválido.'))).toBe(false);
    expect(escolhaVencida(new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão.'))).toBe(false);
    expect(escolhaVencida(null)).toBe(false);
  });
});
