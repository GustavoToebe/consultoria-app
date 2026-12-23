import { cartaoDaSituacao, retornoDoGoogle } from './googleAgenda';

describe('cartaoDaSituacao', () => {
  it('só quem está conectado desconecta; quem parou de sincronizar é chamado a conectar de novo', () => {
    expect(cartaoDaSituacao('CONECTADA')).toMatchObject({ acao: 'desconectar', tipo: 'sucesso' });
    expect(cartaoDaSituacao('DESCONECTADA')).toMatchObject({ acao: 'conectar', tipo: 'neutro' });
    for (const s of ['REVOGADO', 'AGENDA_APAGADA'] as const) {
      expect(cartaoDaSituacao(s)).toMatchObject({ acao: 'conectar', tipo: 'atencao', selo: 'Parou de sincronizar' });
    }
  });

  it('desligando não oferece ação; com falha no envio avisa e deixa desconectar', () => {
    expect(cartaoDaSituacao('DESCONECTANDO')).toMatchObject({ acao: null, selo: 'Desconectando' });
    expect(cartaoDaSituacao('FALHA_NO_ENVIO')).toMatchObject({ acao: 'desconectar', tipo: 'atencao' });
  });
});

describe('retornoDoGoogle', () => {
  it('lê o código e o state, a recusa ou nada', () => {
    expect(retornoDoGoogle({ code: 'c', state: 'e' })).toEqual({ codigo: 'c', estado: 'e' });
    expect(retornoDoGoogle({ code: ['c'], state: ['e'] })).toEqual({ codigo: 'c', estado: 'e' });
    expect(retornoDoGoogle({ error: 'access_denied', state: 'e' })).toBe('recusado');
    expect(retornoDoGoogle({ code: 'c' })).toBeNull();
    expect(retornoDoGoogle({})).toBeNull();
  });
});
