import { desfazer, historicoVazio, JANELA_DE_DIGITACAO_MS, LIMITE_DO_HISTORICO, refazer, registrar, rotuloDoDesfazer, rotuloDoRefazer } from './historicoDoEditor';

describe('historicoDoEditor', () => {
  test('desfaz e refaz na ordem, com o rótulo de cada passo', () => {
    let h = registrar(historicoVazio<string>(), 'a', 'Série adicionada', 0);
    h = registrar(h, 'b', 'Tipo da série trocado', 5000);
    expect(rotuloDoDesfazer(h)).toBe('Tipo da série trocado');
    const d1 = desfazer(h, 'c')!;
    expect(d1.conteudo).toBe('b');
    expect(rotuloDoRefazer(d1.historico)).toBe('Tipo da série trocado');
    const d2 = desfazer(d1.historico, d1.conteudo)!;
    expect(d2.conteudo).toBe('a');
    expect(desfazer(d2.historico, d2.conteudo)).toBeNull();
    const r1 = refazer(d2.historico, d2.conteudo)!;
    expect(r1.conteudo).toBe('b');
    const r2 = refazer(r1.historico, r1.conteudo)!;
    expect(r2.conteudo).toBe('c');
    expect(refazer(r2.historico, r2.conteudo)).toBeNull();
  });

  test('digitação seguida no mesmo campo é uma entrada só (fica o conteúdo de antes do primeiro toque)', () => {
    let h = registrar(historicoVazio<string>(), 'v0', 'Série alterada', 0, 'campo');
    h = registrar(h, 'v1', 'Série alterada', JANELA_DE_DIGITACAO_MS - 1, 'campo');
    h = registrar(h, 'v2', 'Série alterada', 2 * JANELA_DE_DIGITACAO_MS - 2, 'campo');
    expect(h.passado).toHaveLength(1);
    expect(desfazer(h, 'v3')!.conteudo).toBe('v0');
    // Depois de uma pausa, ou noutro campo, vira outra entrada.
    expect(registrar(h, 'v3', 'Série alterada', 10_000, 'campo').passado).toHaveLength(2);
    expect(registrar(h, 'v3', 'Exercício alterado', 2 * JANELA_DE_DIGITACAO_MS, 'outro').passado).toHaveLength(2);
  });

  test('alteração nova apaga o refazer e a pilha guarda no máximo o limite', () => {
    let h = registrar(historicoVazio<number>(), 0, 'x', 0);
    const d = desfazer(h, 1)!;
    h = registrar(d.historico, d.conteudo, 'y', 1);
    expect(h.futuro).toEqual([]);
    for (let i = 0; i < LIMITE_DO_HISTORICO + 10; i += 1) h = registrar(h, i, `passo ${i}`, i * 10_000);
    expect(h.passado).toHaveLength(LIMITE_DO_HISTORICO);
    expect(rotuloDoDesfazer(h)).toBe(`passo ${LIMITE_DO_HISTORICO + 9}`);
  });
});
