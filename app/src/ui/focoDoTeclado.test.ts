/** @jest-environment jsdom */
jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));

const marcado = () => document.documentElement.hasAttribute('data-ponteiro');
const tecla = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key }));

it('o ponteiro marca a raiz; tecla de verdade desmarca e modificador sozinho não', () => {
  const { focoVeioDoTeclado } = require('./focoDoTeclado') as typeof import('./focoDoTeclado');
  expect(marcado()).toBe(false);
  window.dispatchEvent(new Event('pointerdown'));
  expect(marcado()).toBe(true);
  tecla('Shift');
  expect(marcado()).toBe(true);
  tecla('Tab');
  expect(marcado()).toBe(false);
  expect(focoVeioDoTeclado()).toBe(true);
});
