import { ehLinkDosPlanos } from './destinoDoLink';

const abrindoEm = (pathname: string, search: string) => {
  Object.defineProperty(window, 'location', { configurable: true, value: { pathname, search } });
  let modulo!: typeof import('./destinoDoLink');
  jest.isolateModules(() => {
    modulo = require('./destinoDoLink');
  });
  return modulo;
};

describe('link "Escolher plano" do aviso do teste', () => {
  const original = window.location;
  afterAll(() => Object.defineProperty(window, 'location', { configurable: true, value: original }));

  it('só a rota dos planos com a marca do aviso', () => {
    expect(ehLinkDosPlanos({ pathname: '/treinador/minha-conta', search: '?de=aviso' })).toBe(true);
    expect(ehLinkDosPlanos({ pathname: '/treinador/minha-conta', search: '' })).toBe(false);
    expect(ehLinkDosPlanos({ pathname: '/treinador/alunos', search: '?de=aviso' })).toBe(false);
    expect(ehLinkDosPlanos(undefined)).toBe(false);
  });

  it('guarda o destino só para o treinador, até a tela dos planos abrir', () => {
    const link = abrindoEm('/treinador/minha-conta', '?de=aviso');
    expect(link.destinoDoLink('ALUNO')).toBeNull();
    expect(link.destinoDoLink('TREINADOR')).toBe('/treinador/minha-conta');
    link.esquecerDestinoDoLink();
    expect(link.destinoDoLink('TREINADOR')).toBeNull();
  });

  it('abrindo em qualquer outro endereço, o login segue como sempre', () => {
    expect(abrindoEm('/treinador/entrar', '').destinoDoLink('TREINADOR')).toBeNull();
  });
});
