import { ErroApi } from '@plataforma/web';

import { ORIGEM_PUBLICA_DO_APP } from './loja';
import {
  avisoDoCodigoEnviado, codigoCompleto, codigoEmMetades, erroDoCodigo, erroDoEmail, LINK_DE_ENTRADA_DO_ALUNO, motivoParaEntrar, motivoParaPedirCodigo,
  normalizarCodigoOtp, normalizarEmailDeAcesso, oferecerCodigo, rotuloDoPedirOutro, segundosParaPedirOutro, TEXTO_CODIGO_INVALIDO,
  TEXTO_MUITAS_TENTATIVAS_DO_CODIGO, textoDoErroDoOtp,
} from './otpAluno';

describe('código de 6 dígitos', () => {
  it('fica só com dígitos, no máximo 6; colar com espaço, hífen ou texto funciona', () => {
    expect(normalizarCodigoOtp('123456')).toBe('123456');
    expect(normalizarCodigoOtp('123 456')).toBe('123456');
    expect(normalizarCodigoOtp('123-456')).toBe('123456');
    expect(normalizarCodigoOtp(' Código: 123456 ')).toBe('123456');
    expect(normalizarCodigoOtp('12a3')).toBe('123');
    expect(normalizarCodigoOtp('12345678')).toBe('123456');
    expect(normalizarCodigoOtp('000123')).toBe('000123');
  });
  it('completo só com 6 dígitos; em metades para mostrar', () => {
    expect(codigoCompleto('123-456')).toBe(true);
    expect(codigoCompleto('12345')).toBe(false);
    expect(codigoEmMetades('123456')).toBe('123 456');
    expect(codigoEmMetades('12')).toBe('12');
  });
  it('erros em português dizem o que falta', () => {
    expect(erroDoCodigo('')).toBe('Digite o código de 6 dígitos.');
    expect(erroDoCodigo('123')).toBe('O código tem 6 dígitos.');
    expect(erroDoCodigo('123 456')).toBeNull();
  });
});

describe('e-mail e estado do formulário', () => {
  it('e-mail sem espaços e em minúsculas; erro de formato', () => {
    expect(normalizarEmailDeAcesso('  Ana@Exemplo.TEST ')).toBe('ana@exemplo.test');
    expect(erroDoEmail('')).toBe('Informe o seu e-mail.');
    expect(erroDoEmail('ana@')).toBe('Informe um e-mail válido, como nome@exemplo.com.');
    expect(erroDoEmail('ana@exemplo.test')).toBeNull();
  });
  it('"Receber o código" espera e-mail válido e, com verificação humana ligada, o token', () => {
    expect(motivoParaPedirCodigo('', { ligada: false, tokenPronto: false })).toBe('Informe o seu e-mail.');
    expect(motivoParaPedirCodigo('a@exemplo.test', { ligada: true, tokenPronto: false })).toBe('Aguarde a verificação de segurança.');
    expect(motivoParaPedirCodigo('a@exemplo.test', { ligada: true, tokenPronto: true })).toBeNull();
    expect(motivoParaPedirCodigo('a@exemplo.test', { ligada: false, tokenPronto: false })).toBeNull();
  });
  it('"Entrar" pede e-mail e código completo', () => {
    expect(motivoParaEntrar('a@exemplo.test', '12')).toBe('O código tem 6 dígitos.');
    expect(motivoParaEntrar('a@exemplo.test', '123456')).toBeNull();
  });
  it('o código só é oferecido com o e-mail de verdade ligado', () => {
    expect(oferecerCodigo({ otpEmailDisponivel: true })).toBe(true);
    expect(oferecerCodigo({ otpEmailDisponivel: false })).toBe(false);
    expect(oferecerCodigo({})).toBe(false);
    expect(oferecerCodigo(null)).toBe(false);
  });
});

describe('textos', () => {
  it('o aviso do 202 nunca confirma que a conta existe', () => {
    expect(avisoDoCodigoEnviado(' Ana@Exemplo.test ')).toBe('Se ana@exemplo.test tiver acesso ao app, enviamos um código de 6 dígitos. Ele vale por 10 minutos.');
  });
  it('401 é sempre o mesmo texto, 429 não dá minutos, o resto é a mensagem da API', () => {
    expect(textoDoErroDoOtp(new ErroApi(401, 'CREDENCIAIS_INVALIDAS', 'Código inválido ou expirado.'))).toBe(TEXTO_CODIGO_INVALIDO);
    expect(textoDoErroDoOtp(new ErroApi(429, 'LOGIN_LIMITADO', 'Muitas tentativas de acesso.'))).toBe(TEXTO_MUITAS_TENTATIVAS_DO_CODIGO);
    expect(textoDoErroDoOtp(new ErroApi(503, 'REDEFINICAO_INDISPONIVEL', 'O envio de e-mails está desligado.'))).toBe('O envio de e-mails está desligado.');
    expect(textoDoErroDoOtp(new ErroApi(0, null, 'x'))).toBe('Sem conexão com o servidor. Confira a internet e tente de novo.');
  });
  it('o link de entrada usa a origem pública do app', () => {
    expect(LINK_DE_ENTRADA_DO_ALUNO).toBe(`${ORIGEM_PUBLICA_DO_APP}/aluno/entrar`);
  });
});

describe('reenvio', () => {
  it('conta os segundos que faltam e libera em zero', () => {
    expect(segundosParaPedirOutro(null, 1_000)).toBe(0);
    expect(segundosParaPedirOutro(0, 1_000)).toBe(59);
    expect(segundosParaPedirOutro(0, 59_001)).toBe(1);
    expect(segundosParaPedirOutro(0, 60_000)).toBe(0);
    expect(segundosParaPedirOutro(0, 600_000)).toBe(0);
    expect(segundosParaPedirOutro(0, 0, 30)).toBe(30);
  });
  it('rótulo com a contagem', () => {
    expect(rotuloDoPedirOutro(42)).toBe('Pedir outro código em 42 s');
    expect(rotuloDoPedirOutro(0)).toBe('Pedir outro código');
  });
});
