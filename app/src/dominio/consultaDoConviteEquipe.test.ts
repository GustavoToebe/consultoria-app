import { ErroApi } from '@plataforma/web';

import {
  AVISO_CONSULTA_DO_CONVITE, consultaDoConviteFalhou, erroDoCodigoNoAceite, erroDoEnvioDoCodigo, pedeCodigoDoEmail, TEXTO_ENVIO_DO_CODIGO_INDISPONIVEL,
  TEXTO_LIMITE_DIARIO_DO_CODIGO,
  textoDoCodigoDoEmail,
} from './consultaDoConviteEquipe';
import { TEXTO_CODIGO_INVALIDO, TEXTO_MUITAS_TENTATIVAS_DO_CODIGO } from './otpAluno';

describe('consultaDoConviteFalhou', () => {
  it('rede, servidor, tempo esgotado e limite avisam', () => {
    expect(consultaDoConviteFalhou(new ErroApi(0, 'SEM_CONEXAO', 'Sem conexão.'))).toBe(true);
    expect(consultaDoConviteFalhou(new ErroApi(500, 'ERRO_INTERNO', 'Erro.'))).toBe(true);
    expect(consultaDoConviteFalhou(new ErroApi(503, 'INDISPONIVEL', 'Fora.'))).toBe(true);
    expect(consultaDoConviteFalhou(new ErroApi(408, 'TEMPO', 'Tempo.'))).toBe(true);
    expect(consultaDoConviteFalhou(new ErroApi(429, 'LIMITE', 'Limite.'))).toBe(true);
    expect(consultaDoConviteFalhou(new TypeError('Failed to fetch'))).toBe(true);
  });
  it('convite inválido, vencido ou já aceito (404) e outras recusas não avisam', () => {
    expect(consultaDoConviteFalhou(new ErroApi(404, 'NAO_ENCONTRADO', 'Convite inválido.'))).toBe(false);
    expect(consultaDoConviteFalhou(new ErroApi(400, 'REQUISICAO_INVALIDA', 'Inválido.'))).toBe(false);
  });
  it('o texto do aviso diz que ainda dá para aceitar', () => {
    expect(AVISO_CONSULTA_DO_CONVITE).toBe('Não deu para carregar os dados da consultoria agora. Você ainda pode aceitar o convite.');
  });
});

describe('código do e-mail no aceite do convite de equipe', () => {
  it('só o convite que diz que não pede deixa o código de fora; sem consulta, pede', () => {
    expect(pedeCodigoDoEmail({ exigeCodigo: true })).toBe(true);
    expect(pedeCodigoDoEmail({ exigeCodigo: false })).toBe(false);
    expect(pedeCodigoDoEmail(null)).toBe(true);
  });
  it('o texto diz para onde o código vai e quanto vale depois de enviado', () => {
    expect(textoDoCodigoDoEmail('m***@exemplo.com', false)).toBe('Para confirmar que o e-mail é seu, enviamos um código de 6 dígitos para m***@exemplo.com.');
    expect(textoDoCodigoDoEmail('m***@exemplo.com', true)).toBe('Enviamos um código de 6 dígitos para m***@exemplo.com. Ele vale por 10 minutos.');
    expect(textoDoCodigoDoEmail(null, true)).toContain('o e-mail convidado');
  });
  it('erro do envio: 429 com os segundos para contar, 503 indisponível, o resto pela API', () => {
    expect(erroDoEnvioDoCodigo(new ErroApi(429, 'LOGIN_LIMITADO', 'Muitas.'), '42')).toEqual({ texto: 'Aguarde para pedir outro código. Tente de novo em 1 minuto.', segundos: 42 });
    expect(erroDoEnvioDoCodigo(new ErroApi(429, 'LOGIN_LIMITADO', 'Muitas.'), null)).toEqual({ texto: TEXTO_MUITAS_TENTATIVAS_DO_CODIGO, segundos: null });
    expect(erroDoEnvioDoCodigo(new ErroApi(503, 'CODIGO_INDISPONIVEL', 'Fora.'), null).texto).toBe(TEXTO_ENVIO_DO_CODIGO_INDISPONIVEL);
    // Teto do dia: avisa sem contar 24 h na tela.
    expect(erroDoEnvioDoCodigo(new ErroApi(429, 'CODIGO_LIMITE_DIARIO', 'Muitas.'), '80000')).toEqual({ texto: TEXTO_LIMITE_DIARIO_DO_CODIGO, segundos: null });
    expect(erroDoEnvioDoCodigo(new ErroApi(404, 'NAO_ENCONTRADO', 'Convite inválido ou expirado.'), null).texto).toBe('Convite inválido ou expirado.');
  });
  it('só o CODIGO_INVALIDO do aceite vai ao campo do código', () => {
    expect(erroDoCodigoNoAceite(new ErroApi(400, 'CODIGO_INVALIDO', 'Código inválido ou expirado.'))).toBe(TEXTO_CODIGO_INVALIDO);
    expect(erroDoCodigoNoAceite(new ErroApi(404, 'NAO_ENCONTRADO', 'Convite inválido ou expirado.'))).toBeNull();
  });
});
