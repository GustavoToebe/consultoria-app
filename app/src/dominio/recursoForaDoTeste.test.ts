import { erroForaDoTeste } from './recursoForaDoTeste';

describe('erroForaDoTeste', () => {
  it('reconhece só o 403 do teste grátis', () => {
    expect(erroForaDoTeste({ status: 403, codigo: 'RECURSO_FORA_DO_TESTE', message: 'Disponível depois de assinar um plano.' })).toBe(true);
    expect(erroForaDoTeste({ status: 403, codigo: 'FUNCIONALIDADE_FORA_DO_PLANO' })).toBe(false);
    expect(erroForaDoTeste({ status: 403, codigo: 'ACESSO_BLOQUEADO' })).toBe(false);
    expect(erroForaDoTeste(new Error('falhou'))).toBe(false);
    expect(erroForaDoTeste(null)).toBe(false);
    expect(erroForaDoTeste('RECURSO_FORA_DO_TESTE')).toBe(false);
  });
});
