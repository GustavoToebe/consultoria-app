import { apresentacaoPara, SITE_DE_APRESENTACAO } from './apresentacao';

const visita = { hostname: 'overtraining.app', search: '', instalado: false, temConta: false };

describe('apresentacaoPara', () => {
  it('visitante em overtraining.app vai para a apresentação', () => {
    expect(apresentacaoPara(visita)).toBe(SITE_DE_APRESENTACAO);
  });
  it('leva só as marcas de campanha do link', () => {
    expect(apresentacaoPara({ ...visita, search: '?utm_source=instagram&ovt_rota=%2Faluno&utm_medium=bio' })).toBe(`${SITE_DE_APRESENTACAO}?utm_source=instagram&utm_medium=bio`);
  });
  it('fica no app: instalado, com conta guardada no aparelho ou em outro endereço', () => {
    expect(apresentacaoPara({ ...visita, instalado: true })).toBeNull();
    expect(apresentacaoPara({ ...visita, temConta: true })).toBeNull();
    for (const hostname of ['localhost', '127.0.0.1', 'www.overtraining.app', 'overtraining.app.exemplo.com']) expect(apresentacaoPara({ ...visita, hostname })).toBeNull();
  });
});
