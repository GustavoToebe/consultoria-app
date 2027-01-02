import { lerAvisoDoCadastro } from './cadastroDaMeta';

const aviso = (event: string, data: object) => JSON.stringify({ type: 'WA_EMBEDDED_SIGNUP', event, data });
const FB = 'https://www.facebook.com';

describe('lerAvisoDoCadastro', () => {
  it('lê a conta e o número do fim do cadastro, com ou sem o número', () => {
    expect(lerAvisoDoCadastro(FB, aviso('FINISH', { waba_id: '123456', phone_number_id: '654321' })))
      .toEqual({ tipo: 'pronto', wabaId: '123456', phoneNumberId: '654321' });
    expect(lerAvisoDoCadastro('https://web.facebook.com', aviso('FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', { waba_id: '123456' })))
      .toEqual({ tipo: 'pronto', wabaId: '123456', phoneNumberId: null });
  });

  it('diz quando a pessoa desistiu', () => {
    expect(lerAvisoDoCadastro(FB, aviso('CANCEL', { current_step: 'X' }))).toEqual({ tipo: 'interrompido' });
  });

  it('ignora outra origem, outro assunto e o que não é o formato', () => {
    const fim = aviso('FINISH', { waba_id: '123456' });
    for (const origem of ['https://evilfacebook.com', 'https://facebook.com.exemplo.test', 'http://www.facebook.com']) {
      expect(lerAvisoDoCadastro(origem, fim)).toBeNull();
    }
    expect(lerAvisoDoCadastro(FB, 'nao e json')).toBeNull();
    expect(lerAvisoDoCadastro(FB, { type: 'WA_EMBEDDED_SIGNUP' })).toBeNull();
    expect(lerAvisoDoCadastro(FB, JSON.stringify({ type: 'outro' }))).toBeNull();
    expect(lerAvisoDoCadastro(FB, 'null')).toBeNull();
  });
});
