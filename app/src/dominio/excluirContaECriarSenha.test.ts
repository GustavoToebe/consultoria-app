import { ErroApi } from '@plataforma/web';

import {
  credencialDaExclusao, formaDeConfirmarExclusao, motivoParaNaoExcluirCom,
} from './excluirConta';
import {
  formaDeMudarASenha, motivoDeCriarSenha, TEXTO_SEM_SENHA_DEFINIDA, TEXTO_SENHA_JA_DEFINIDA, textoDoErroDeCriarSenha, textoDoErroDeTrocarSenha,
} from './trocaDeSenha';
import { TEXTO_CODIGO_INVALIDO } from './otpAluno';

describe('excluir minha conta sem senha', () => {
  it('sem senha só o código; com senha ou sem saber, a senha', () => {
    expect(formaDeConfirmarExclusao(false)).toBe('CODIGO');
    expect(formaDeConfirmarExclusao(true)).toBe('SENHA');
    expect(formaDeConfirmarExclusao(null)).toBe('SENHA');
    expect(formaDeConfirmarExclusao(undefined)).toBe('SENHA');
  });
  it('o botão final pede a credencial da forma e a palavra EXCLUIR', () => {
    expect(motivoParaNaoExcluirCom('SENHA', '', 'EXCLUIR')).toBe('Digite a sua senha.');
    expect(motivoParaNaoExcluirCom('SENHA', 'segredo', 'x')).toBe('Digite EXCLUIR para confirmar.');
    expect(motivoParaNaoExcluirCom('SENHA', 'segredo', ' excluir ')).toBeNull();
    expect(motivoParaNaoExcluirCom('CODIGO', '123', 'EXCLUIR')).toBe('Digite o código de 6 dígitos que enviamos ao seu e-mail.');
    expect(motivoParaNaoExcluirCom('CODIGO', '123 456', 'x')).toBe('Digite EXCLUIR para confirmar.');
    expect(motivoParaNaoExcluirCom('CODIGO', '123 456', 'EXCLUIR')).toBeNull();
  });
  it('a credencial: senha como digitada; código só com os 6 dígitos', () => {
    expect(credencialDaExclusao('SENHA', ' com espaço ')).toEqual({ senha: ' com espaço ' });
    expect(credencialDaExclusao('CODIGO', '123-456')).toEqual({ codigoOtp: '123456' });
  });
});

describe('criar senha (aluno sem senha)', () => {
  it('sem senha a Conta oferece "Criar"; com senha ou sem saber, "Trocar"', () => {
    expect(formaDeMudarASenha(false)).toBe('CRIAR');
    expect(formaDeMudarASenha(true)).toBe('TROCAR');
    expect(formaDeMudarASenha(null)).toBe('TROCAR');
  });
  it('habilita com o código completo e a senha pela regra da API', () => {
    expect(motivoDeCriarSenha('12', 'senha-nova-1', 'a@exemplo.test')).toBe('Digite o código de 6 dígitos do e-mail.');
    expect(motivoDeCriarSenha('123456', '', 'a@exemplo.test')).toBe('Preencha a senha nova.');
    expect(motivoDeCriarSenha('123456', 'curta', 'a@exemplo.test')).toBe('A senha precisa ter pelo menos 8 caracteres.');
    expect(motivoDeCriarSenha('123456', 'a@exemplo.test', 'a@exemplo.test')).toBe('Corrija a nova senha.');
    expect(motivoDeCriarSenha('123 456', 'senha-nova-1', 'a@exemplo.test')).toBeNull();
  });
  it('os 409 viram orientação; código errado e a senha atual errada têm cada um o seu texto', () => {
    expect(textoDoErroDeTrocarSenha(new ErroApi(409, 'SEM_SENHA_DEFINIDA', 'x'))).toBe(TEXTO_SEM_SENHA_DEFINIDA);
    expect(textoDoErroDeTrocarSenha(new ErroApi(401, 'CREDENCIAIS_INVALIDAS', 'Senha atual incorreta.'))).toBe('Senha atual incorreta.');
    expect(textoDoErroDeCriarSenha(new ErroApi(409, 'SENHA_JA_DEFINIDA', 'x'))).toBe(TEXTO_SENHA_JA_DEFINIDA);
    expect(textoDoErroDeCriarSenha(new ErroApi(401, 'CREDENCIAIS_INVALIDAS', 'x'))).toBe(TEXTO_CODIGO_INVALIDO);
  });
});
