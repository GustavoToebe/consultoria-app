import { trechosDoWhatsApp } from './previaDoWhatsApp';

describe('trechosDoWhatsApp', () => {
  it('negrito, itálico, tachado e mono como o WhatsApp', () => {
    expect(trechosDoWhatsApp('*a* _b_ ~c~ ```d```')).toEqual([
      { texto: 'a', estilo: { negrito: true } },
      { texto: ' ', estilo: {} },
      { texto: 'b', estilo: { italico: true } },
      { texto: ' ', estilo: {} },
      { texto: 'c', estilo: { tachado: true } },
      { texto: ' ', estilo: {} },
      { texto: 'd', estilo: { mono: true } },
    ]);
  });

  it('quebra de linha fica no texto (também a do Windows)', () => {
    expect(trechosDoWhatsApp('Oi\r\nTudo bem?\n\nAté')).toEqual([{ texto: 'Oi\nTudo bem?\n\nAté', estilo: {} }]);
  });

  it('marcas se combinam: *_oi_* é negrito e itálico', () => {
    expect(trechosDoWhatsApp('*_oi_*')).toEqual([{ texto: 'oi', estilo: { negrito: true, italico: true } }]);
    expect(trechosDoWhatsApp('*Olá _Mariana_!*')).toEqual([
      { texto: 'Olá ', estilo: { negrito: true } },
      { texto: 'Mariana', estilo: { negrito: true, italico: true } },
      { texto: '!', estilo: { negrito: true } },
    ]);
  });

  it('dentro do mono nada é formatado', () => {
    expect(trechosDoWhatsApp('```*cru* _cru_```')).toEqual([{ texto: '*cru* _cru_', estilo: { mono: true } }]);
  });

  it('marcador solto, com espaço por dentro ou dentro de palavra fica como texto', () => {
    expect(trechosDoWhatsApp('2 * 3 = 6, * a*, meu_nome_aqui')).toEqual([{ texto: '2 * 3 = 6, * a*, meu_nome_aqui', estilo: {} }]);
  });

  it('HTML digitado é texto, nunca marcação', () => {
    expect(trechosDoWhatsApp('<b>oi</b> *sim*')).toEqual([
      { texto: '<b>oi</b> ', estilo: {} },
      { texto: 'sim', estilo: { negrito: true } },
    ]);
  });

  it('texto vazio não tem trecho', () => {
    expect(trechosDoWhatsApp('')).toEqual([]);
  });
});
