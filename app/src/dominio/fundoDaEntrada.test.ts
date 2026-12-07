import { desenhoDoFundoDaEntrada, LARGURA_DOS_FANTASMAS, PASSO_DA_GRADE } from './fundoDaEntrada';

describe('desenhoDoFundoDaEntrada', () => {
  it('sem área medida, sem desenho', () => {
    expect(desenhoDoFundoDaEntrada(0, 900, 'ESCURO')).toBeNull();
    expect(desenhoDoFundoDaEntrada(1280, 0, 'CLARO')).toBeNull();
    expect(desenhoDoFundoDaEntrada(Number.NaN, 900, 'ESCURO')).toBeNull();
  });

  it('grade centralizada, com o passo certo e um "+" em cada cruzamento', () => {
    const d = desenhoDoFundoDaEntrada(1456, 818, 'ESCURO')!;
    expect(d.verticais).toContain(728);
    expect(d.horizontais).toContain(409);
    for (let i = 1; i < d.verticais.length; i++) expect(d.verticais[i] - d.verticais[i - 1]).toBeCloseTo(PASSO_DA_GRADE);
    expect(d.marcadores).toHaveLength(d.verticais.length * d.horizontais.length);
    expect(d.cantoneiras).toHaveLength(4);
  });

  it('em tela larga, três cartões-fantasma de cada lado, o do meio em destaque, fora da coluna do formulário', () => {
    const d = desenhoDoFundoDaEntrada(1920, 1080, 'ESCURO')!;
    expect(d.fantasmas).toHaveLength(6);
    expect(d.fantasmas.filter((f) => f.destaque)).toHaveLength(2);
    const meio = 1920 / 2;
    for (const f of d.fantasmas) expect(f.x + f.largura < meio - 220 || f.x > meio + 220).toBe(true);
  });

  it('sem cartões abaixo da largura mínima; no celular, só a grade', () => {
    expect(desenhoDoFundoDaEntrada(LARGURA_DOS_FANTASMAS - 1, 900, 'ESCURO')!.fantasmas).toHaveLength(0);
    const cel = desenhoDoFundoDaEntrada(390, 844, 'ESCURO')!;
    expect(cel.fantasmas).toHaveLength(0);
    expect(cel.cantoneiras).toHaveLength(0);
    expect(cel.brilho.rx).toBe(0);
    expect(cel.opacidades.grade).toBeLessThan(desenhoDoFundoDaEntrada(1280, 844, 'ESCURO')!.opacidades.grade);
  });

  it('tudo dentro da área (nada passa da janela)', () => {
    for (const [largura, altura] of [[390, 844], [1280, 800], [2560, 1440]]) {
      const d = desenhoDoFundoDaEntrada(largura, altura, 'CLARO')!;
      for (const x of d.verticais) expect(x > 0 && x < largura).toBe(true);
      for (const y of d.horizontais) expect(y > 0 && y < altura).toBe(true);
      for (const f of d.fantasmas) {
        expect(f.x).toBeGreaterThanOrEqual(0);
        expect(f.x + f.largura).toBeLessThanOrEqual(largura);
      }
      expect(d.brilho.cx + d.brilho.rx).toBeLessThanOrEqual(largura);
    }
  });

  it('o brilho no alto é fraco e o tema claro é mais suave', () => {
    const escuro = desenhoDoFundoDaEntrada(1440, 900, 'ESCURO')!;
    const claro = desenhoDoFundoDaEntrada(1440, 900, 'CLARO')!;
    expect(escuro.opacidades.brilho).toBeLessThanOrEqual(0.15);
    expect(claro.opacidades.brilho).toBeLessThan(escuro.opacidades.brilho);
    expect(escuro.brilho.cy).toBeLessThan(900 / 4);
  });

  it('determinístico', () => {
    expect(desenhoDoFundoDaEntrada(1366, 768, 'ESCURO')).toEqual(desenhoDoFundoDaEntrada(1366, 768, 'ESCURO'));
  });
});
