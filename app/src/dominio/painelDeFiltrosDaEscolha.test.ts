import {
  CHAVE_DO_PAINEL_ABERTO, gravarPainelAberto, larguraDaFolhaComPainel, larguraDaListaComPainel, lerPainelAberto, LISTA_MAXIMA,
  LISTA_MINIMA, modoDoPainelDaEscolha, type Guarda,
} from './painelDeFiltrosDaEscolha';

describe('modoDoPainelDaEscolha', () => {
  it('ao lado a partir de 1440, por cima de 1024 a 1439 e etapa abaixo de 1024', () => {
    expect(modoDoPainelDaEscolha(1920)).toBe('aoLado');
    expect(modoDoPainelDaEscolha(1440)).toBe('aoLado');
    expect(modoDoPainelDaEscolha(1439)).toBe('porCima');
    expect(modoDoPainelDaEscolha(1280)).toBe('porCima');
    expect(modoDoPainelDaEscolha(1024)).toBe('porCima');
    expect(modoDoPainelDaEscolha(1023)).toBe('etapa');
    expect(modoDoPainelDaEscolha(390)).toBe('etapa');
  });
});

describe('larguras com o painel ao lado', () => {
  it('a folha cabe na janela de 1440 com 16 px de cada lado e a lista fica entre 640 e 960', () => {
    expect(larguraDaFolhaComPainel(1440)).toBeLessThanOrEqual(1440 - 32);
    expect(larguraDaListaComPainel(1440)).toBeGreaterThanOrEqual(LISTA_MINIMA);
    expect(larguraDaListaComPainel(1440)).toBeLessThanOrEqual(LISTA_MAXIMA);
  });
  it('em janela larga a lista para em 960 e a folha não cresce mais', () => {
    expect(larguraDaListaComPainel(1920)).toBe(LISTA_MAXIMA);
    expect(larguraDaFolhaComPainel(2560)).toBe(larguraDaFolhaComPainel(1920));
  });
  it('a folha é a lista mais o vão de 24 e o painel de 400 (e o que a folha tem em volta)', () => {
    expect(larguraDaFolhaComPainel(1920) - larguraDaListaComPainel(1920)).toBe(16 + 16 + 4 + 15 + 8 + 400);
  });
  it('nunca abaixo do mínimo da lista', () => {
    expect(larguraDaListaComPainel(800)).toBe(LISTA_MINIMA);
  });
});

describe('lembrar o painel aberto', () => {
  const memoria = (): Guarda & { dados: Map<string, string> } => {
    const dados = new Map<string, string>();
    return { dados, getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => { dados.set(k, v); } };
  };
  it('grava e lê aberto e fechado', () => {
    const g = memoria();
    expect(lerPainelAberto(g)).toBe(false);
    gravarPainelAberto(g, true);
    expect(g.dados.get(CHAVE_DO_PAINEL_ABERTO)).toBe('1');
    expect(lerPainelAberto(g)).toBe(true);
    gravarPainelAberto(g, false);
    expect(lerPainelAberto(g)).toBe(false);
  });
  it('sem armazenamento ou com erro, fechado e sem exceção', () => {
    const quebrado: Guarda = { getItem: () => { throw new Error('bloqueado'); }, setItem: () => { throw new Error('cota'); } };
    expect(lerPainelAberto(quebrado)).toBe(false);
    expect(() => gravarPainelAberto(quebrado, true)).not.toThrow();
    expect(lerPainelAberto(undefined)).toBe(false);
    expect(() => gravarPainelAberto(null, true)).not.toThrow();
  });
});
