import { indiceDaTecla, textoDosDestaques } from './regrasDaJanela';

const tecla = (key: string, extra: Partial<{ ctrl: boolean; alt: boolean; shift: boolean; emCampo: boolean }> = {}) =>
  ({ key, ctrl: false, alt: false, shift: false, emCampo: false, ...extra });

describe('janela de novidades', () => {
  test('selo de destaques no singular e no plural', () => {
    expect(textoDosDestaques(1)).toBe('1 destaque');
    expect(textoDosDestaques(2)).toBe('2 destaques');
  });

  test('← e → andam uma novidade e param nas pontas', () => {
    expect(indiceDaTecla(tecla('ArrowRight'), 0, 3)).toBe(1);
    expect(indiceDaTecla(tecla('ArrowLeft'), 2, 3)).toBe(1);
    expect(indiceDaTecla(tecla('ArrowLeft'), 0, 3)).toBeNull();
    expect(indiceDaTecla(tecla('ArrowRight'), 2, 3)).toBeNull();
  });

  test('não toma a tecla de campo de texto, atalho com Alt/Ctrl/Shift, Esc nem outra tecla', () => {
    expect(indiceDaTecla(tecla('ArrowRight', { emCampo: true }), 0, 3)).toBeNull();
    expect(indiceDaTecla(tecla('ArrowRight', { alt: true }), 0, 3)).toBeNull();
    expect(indiceDaTecla(tecla('ArrowRight', { ctrl: true }), 0, 3)).toBeNull();
    expect(indiceDaTecla(tecla('ArrowRight', { shift: true }), 0, 3)).toBeNull();
    expect(indiceDaTecla(tecla('Escape'), 1, 3)).toBeNull();
    expect(indiceDaTecla(tecla('Enter'), 1, 3)).toBeNull();
  });
});
