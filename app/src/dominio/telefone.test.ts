import {
  ERRO_DO_TELEFONE, ERRO_DO_TELEFONE_DE_FORA, erroDoTelefonePais, formatarTelefoneComPais, linkDoWhatsApp, mascaraPorPais,
  montarTelefone, numeroDoWhatsApp, separarTelefone,
} from './telefone';

describe('separarTelefone', () => {
  it('sem "+" ou com +55 é o Brasil, número só com dígitos', () => {
    expect(separarTelefone('(45) 99810-8716')).toEqual({ iso: 'BR', nacional: '45998108716' });
    expect(separarTelefone('+55 45 99810-8716')).toEqual({ iso: 'BR', nacional: '45998108716' });
    expect(separarTelefone('+5545998108716')).toEqual({ iso: 'BR', nacional: '45998108716' });
    expect(separarTelefone(null)).toEqual({ iso: 'BR', nacional: '' });
  });

  it('outro país: DDI antes do espaço ou pelo maior prefixo; desconhecido fica como veio', () => {
    expect(separarTelefone('+351 912345678')).toEqual({ iso: 'PT', nacional: '912345678' });
    expect(separarTelefone('+595981234567')).toEqual({ iso: 'PY', nacional: '981234567' });
    expect(separarTelefone('+18095551234')).toEqual({ iso: 'DO', nacional: '5551234' });
    expect(separarTelefone('+1 2025550123')).toEqual({ iso: 'US', nacional: '2025550123' });
    expect(separarTelefone('+999123456')).toEqual({ iso: null, nacional: '+999123456' });
    expect(separarTelefone('+999 123456')).toEqual({ iso: null, nacional: '+999 123456' });
  });
});

describe('montarTelefone e mascaraPorPais', () => {
  it('Brasil com a máscara de sempre; outro país "+DDI nacional"', () => {
    expect(montarTelefone('BR', '45998108716')).toBe('(45) 99810-8716');
    expect(montarTelefone('BR', '4532221111')).toBe('(45) 3222-1111');
    expect(montarTelefone('PT', '912345678')).toBe('+351 912345678');
    expect(montarTelefone('PY', '981-234-567')).toBe('+595 981234567');
    expect(montarTelefone('PT', '')).toBe('');
  });

  it('corta o nacional para fechar 15 dígitos com o DDI', () => {
    expect(mascaraPorPais('PT', '1234567890123456')).toBe('123456789012');
    expect(montarTelefone('PT', '1234567890123456')).toHaveLength(17);
    expect(mascaraPorPais('BR', '45998108716')).toBe('(45) 99810-8716');
  });
});

describe('formatarTelefoneComPais', () => {
  it('sem "+" é a máscara do Brasil', () => {
    expect(formatarTelefoneComPais('45999998888')).toBe('(45) 99999-8888');
    expect(formatarTelefoneComPais('')).toBe('');
  });

  it('+55 completo vira o formato do Brasil; enquanto curto, fica como digitado', () => {
    expect(formatarTelefoneComPais('+5545999998888')).toBe('(45) 99999-8888');
    expect(formatarTelefoneComPais('+55')).toBe('+55');
    expect(formatarTelefoneComPais('+55 4599')).toBe('+55 4599');
  });

  it('outro país separa o DDI; DDI incompleto ou desconhecido fica como digitado', () => {
    expect(formatarTelefoneComPais('+351912345678')).toBe('+351 912345678');
    expect(formatarTelefoneComPais('+351 912 345-678')).toBe('+351 912345678');
    expect(formatarTelefoneComPais('+')).toBe('+');
    expect(formatarTelefoneComPais('+35')).toBe('+35');
    expect(formatarTelefoneComPais('+351')).toBe('+351');
    expect(formatarTelefoneComPais('+351 ')).toBe('+351 ');
    expect(formatarTelefoneComPais('+999 12')).toBe('+999 12');
  });
});

describe('erroDoTelefonePais', () => {
  it('vazio é válido; Brasil pela regra de sempre', () => {
    expect(erroDoTelefonePais('')).toBeUndefined();
    expect(erroDoTelefonePais('(45) 99810-8716')).toBeUndefined();
    expect(erroDoTelefonePais('(45) 3222-1111')).toBeUndefined();
    expect(erroDoTelefonePais('+55 45 99810-8716')).toBeUndefined();
    expect(erroDoTelefonePais('9999')).toBe(ERRO_DO_TELEFONE);
    expect(erroDoTelefonePais('(01) 98765-4321')).toBe(ERRO_DO_TELEFONE);
  });

  it('outro país: 8 a 15 dígitos com o DDI, só dígitos', () => {
    expect(erroDoTelefonePais('+351 912345678')).toBeUndefined();
    expect(erroDoTelefonePais('+595981234567')).toBeUndefined();
    expect(erroDoTelefonePais('+999123456')).toBeUndefined();
    expect(erroDoTelefonePais('+351 123')).toBe(ERRO_DO_TELEFONE_DE_FORA);
    expect(erroDoTelefonePais('+351 1234567890123')).toBe(ERRO_DO_TELEFONE_DE_FORA);
    expect(erroDoTelefonePais('+351 91234abc5678')).toBe(ERRO_DO_TELEFONE_DE_FORA);
    expect(erroDoTelefonePais('+351 912-345-678')).toBe(ERRO_DO_TELEFONE_DE_FORA);
    expect(erroDoTelefonePais('+351 912 345 678')).toBe(ERRO_DO_TELEFONE_DE_FORA);
  });
});

describe('WhatsApp', () => {
  it('Brasil com o 55 na frente, como sempre', () => {
    expect(numeroDoWhatsApp('(45) 99999-8888')).toBe('5545999998888');
    expect(numeroDoWhatsApp('45999998888')).toBe('5545999998888');
    expect(numeroDoWhatsApp('+55 45 3333-4444')).toBe('554533334444');
    expect(numeroDoWhatsApp('999')).toBeNull();
    expect(numeroDoWhatsApp(undefined)).toBeNull();
  });

  it('outro país vira só dígitos com o DDI', () => {
    expect(numeroDoWhatsApp('+351 912345678')).toBe('351912345678');
    expect(numeroDoWhatsApp('+595981234567')).toBe('595981234567');
    expect(numeroDoWhatsApp('+351 12')).toBeNull();
  });

  it('link com ou sem texto', () => {
    expect(linkDoWhatsApp('+351 912345678')).toBe('https://wa.me/351912345678');
    expect(linkDoWhatsApp('(45) 99999-8888', 'Oi & tudo?')).toBe('https://wa.me/5545999998888?text=Oi%20%26%20tudo%3F');
    expect(linkDoWhatsApp('(45) 99999-8888', '  ')).toBe('https://wa.me/5545999998888');
    expect(linkDoWhatsApp('12', 'Oi')).toBeNull();
  });
});
