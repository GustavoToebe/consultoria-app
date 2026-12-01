import { ErroApi } from '../api/cliente';
import { ehRotaNovaIndisponivel } from './rotaNovaIndisponivel';
import { mostrarViaOvertraining } from './viaOvertraining';

describe('mostrarViaOvertraining (D8)', () => {
  it('ausente (pacote salvo antes do campo) ou nulo = mostra; só o falso explícito esconde', () => {
    expect(mostrarViaOvertraining({})).toBe(true);
    expect(mostrarViaOvertraining({ mostrarViaOvertraining: null })).toBe(true);
    expect(mostrarViaOvertraining(undefined)).toBe(true);
    expect(mostrarViaOvertraining({ mostrarViaOvertraining: true })).toBe(true);
    expect(mostrarViaOvertraining({ mostrarViaOvertraining: false })).toBe(false);
  });
});

describe('ehRotaNovaIndisponivel (D13)', () => {
  it('404, 405, 501 e 503 são rota que ainda não existe; rede e os outros erros não', () => {
    for (const status of [404, 405, 501, 503]) expect(ehRotaNovaIndisponivel(new ErroApi(status, null, 'x'))).toBe(true);
    for (const status of [400, 401, 403, 422, 500, 502]) expect(ehRotaNovaIndisponivel(new ErroApi(status, null, 'x'))).toBe(false);
    expect(ehRotaNovaIndisponivel(new ErroApi(0, null, 'sem rede'))).toBe(false);
    expect(ehRotaNovaIndisponivel(new Error('x'))).toBe(false);
  });
});
