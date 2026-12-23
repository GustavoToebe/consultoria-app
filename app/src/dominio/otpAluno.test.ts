import { ErroApi } from '@plataforma/web';

import { ORIGEM_PUBLICA_DO_APP } from './loja';
import {
  avisoDoCodigoEnviado, codigoCompleto, codigoEmMetades, corpoComEspera, erroDoCodigo, erroDoEmail, erroDoPedidoDoCodigo, LINK_DE_ENTRADA_DO_ALUNO, motivoParaEntrar,
  motivoParaPedirCodigo, normalizarCodigoOtp, normalizarEmailDeAcesso, oferecerCodigo, rotuloDoPedirOutro, segundosDoRetryAfter, segundosParaPedirOutro,
  TEXTO_CODIGO_INDISPONIVEL, TEXTO_CODIGO_INVALIDO, TEXTO_MUITAS_TENTATIVAS_DO_CODIGO, TEXTO_SEM_ACESSO_PELO_EMAIL, textoDeTentarDeNovo, textoDoErroDoOtp,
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
  it('o aviso do 202 diz para onde foi o código e quanto tempo ele vale', () => {
    expect(avisoDoCodigoEnviado(' Ana@Exemplo.test ')).toBe('Enviamos um código de 6 dígitos para ana@exemplo.test. Ele vale por 10 minutos.');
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

describe('erro do pedido do código', () => {
  const semAcesso = new ErroApi(404, 'OTP_EMAIL_SEM_ACESSO', TEXTO_SEM_ACESSO_PELO_EMAIL);
  it('sem acesso: só pelo código da API, com o texto dela', () => {
    expect(erroDoPedidoDoCodigo(semAcesso)).toEqual({ tipo: 'semAcesso', texto: TEXTO_SEM_ACESSO_PELO_EMAIL });
    // Um 404 sem o código (proxy, rota que não existe) não diz que o e-mail não tem acesso.
    expect(erroDoPedidoDoCodigo(new ErroApi(404, null, 'Não foi possível concluir.')).tipo).toBe('generico');
  });
  it('indisponível: texto próprio que leva à senha', () => {
    expect(erroDoPedidoDoCodigo(new ErroApi(503, 'CODIGO_INDISPONIVEL', 'x'))).toEqual({ tipo: 'indisponivel', texto: TEXTO_CODIGO_INDISPONIVEL });
    expect(erroDoPedidoDoCodigo(new ErroApi(503, null, 'O servidor teve um problema. Tente de novo.')).tipo).toBe('generico');
  });
  it('limitado: minutos do Retry-After, arredondados para cima; sem o cabeçalho, o texto de sempre', () => {
    const limite = new ErroApi(429, 'LOGIN_LIMITADO', 'Muitas tentativas de acesso.');
    expect(erroDoPedidoDoCodigo(limite, '90')).toEqual({ tipo: 'limitado', texto: 'Muitas tentativas. Tente de novo em 2 minutos.' });
    expect(erroDoPedidoDoCodigo(limite, null)).toEqual({ tipo: 'limitado', texto: TEXTO_MUITAS_TENTATIVAS_DO_CODIGO });
    expect(erroDoPedidoDoCodigo(new ErroApi(429, null, 'x'), '30').texto).toBe('Muitas tentativas. Tente de novo em 1 minuto.');
  });
  it('sem conexão e o resto seguem o texto do OTP', () => {
    expect(erroDoPedidoDoCodigo(new ErroApi(0, 'SEM_CONEXAO', 'x'))).toEqual({ tipo: 'generico', texto: 'Sem conexão com o servidor. Confira a internet e tente de novo.' });
    expect(erroDoPedidoDoCodigo(new ErroApi(400, 'VALIDACAO', 'E-mail inválido.')).texto).toBe('E-mail inválido.');
  });
  it('limite com o texto padrão da API: os minutos entram no lugar do "aguarde"; o resto fica como veio', () => {
    const corpo = { codigo: 'LOGIN_LIMITADO', message: 'Muitas tentativas de acesso. Aguarde e tente novamente.' };
    expect(corpoComEspera(corpo, '61')).toEqual({ ...corpo, message: 'Muitas tentativas de acesso. Tente de novo em 2 minutos.' });
    expect(corpoComEspera(corpo, null)).toBe(corpo);
    const proprio = { message: 'Muitas leituras com IA. Tente de novo mais tarde.' };
    expect(corpoComEspera(proprio, '61')).toBe(proprio);
    expect(corpoComEspera(undefined, '61')).toBeUndefined();
  });
  it('Retry-After: só segundos inteiros positivos', () => {
    expect(segundosDoRetryAfter('120')).toBe(120);
    expect(segundosDoRetryAfter(' 5 ')).toBe(5);
    for (const invalido of [null, undefined, '', '0', '-3', '1.5', 'abc', 'Wed, 21 Oct 2026 07:28:00 GMT']) expect(segundosDoRetryAfter(invalido)).toBeNull();
  });
  it('"Tente de novo em N minutos": para cima, 1 no mínimo, singular e plural', () => {
    expect(textoDeTentarDeNovo(1)).toBe('Tente de novo em 1 minuto.');
    expect(textoDeTentarDeNovo(59)).toBe('Tente de novo em 1 minuto.');
    expect(textoDeTentarDeNovo(60)).toBe('Tente de novo em 1 minuto.');
    expect(textoDeTentarDeNovo(61)).toBe('Tente de novo em 2 minutos.');
    expect(textoDeTentarDeNovo(90)).toBe('Tente de novo em 2 minutos.');
    expect(textoDeTentarDeNovo(3600)).toBe('Tente de novo em 60 minutos.');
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
