import { ErroApi } from '@plataforma/web';

import { tipoDoErroDaAnamnese } from './errosDaAnamnesePublica';

describe('tipoDoErroDaAnamnese', () => {
  it('404 é sempre o link inválido, qualquer que seja o código', () => {
    expect(tipoDoErroDaAnamnese(new ErroApi(404, 'NAO_ENCONTRADO', 'Link inválido ou já usado. Peça um novo ao seu treinador.'))).toBe('invalido');
    expect(tipoDoErroDaAnamnese(new ErroApi(404, null, 'x'))).toBe('invalido');
  });
  it('sem conexão, limite e versão diferente', () => {
    expect(tipoDoErroDaAnamnese(new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão.'))).toBe('sem-internet');
    expect(tipoDoErroDaAnamnese(new ErroApi(429, 'LIMITE', 'Muitas.'))).toBe('limite');
    expect(tipoDoErroDaAnamnese(new ErroApi(409, 'ANAMNESE_VERSAO_DIFERENTE', 'Outra versão.'))).toBe('versao');
  });
  it('422 e o resto seguem como "outro" (a tela mostra o texto ou os campos)', () => {
    expect(tipoDoErroDaAnamnese(new ErroApi(422, 'ANAMNESE_INVALIDA', 'Confira.'))).toBe('outro');
    expect(tipoDoErroDaAnamnese(new Error('qualquer'))).toBe('outro');
  });
});
