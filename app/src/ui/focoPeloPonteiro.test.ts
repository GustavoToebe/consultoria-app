/** @jest-environment jsdom */
import { acompanharPonteiro } from './focoPeloPonteiro';

const marcado = () => document.documentElement.hasAttribute('data-ponteiro');
const tecla = (key: string) => document.dispatchEvent(new KeyboardEvent('keydown', { key }));

it('o ponteiro marca a raiz; tecla de verdade desmarca e modificador sozinho não', () => {
  const parar = acompanharPonteiro(document);
  expect(marcado()).toBe(false);
  document.dispatchEvent(new Event('pointerdown'));
  expect(marcado()).toBe(true);
  tecla('Shift');
  expect(marcado()).toBe(true);
  tecla('Tab');
  expect(marcado()).toBe(false);

  document.dispatchEvent(new Event('pointerdown'));
  parar();
  expect(marcado()).toBe(false);
  document.dispatchEvent(new Event('pointerdown'));
  expect(marcado()).toBe(false);
});
