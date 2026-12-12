import { ajustePadrao } from './enquadramento';
import { fotoNaFicha, iniciais, limitarNoAvatar, LIMITES_FOTO_PERFIL, recorteDoAvatar } from './fotoDePerfil';
import { reducoesDeFoto } from './fotosAtualizacao';

describe('foto no círculo do cabeçalho da ficha', () => {
  const base = { podeAlterar: true, anonimizado: false, temFoto: true };

  it('56 px em qualquer largura (cabeçalho do aluno, 18/11), acima do alvo de toque', () => {
    expect(fotoNaFicha(base).tamanho).toBe(56);
    expect(fotoNaFicha({ ...base, podeAlterar: false }).tamanho).toBe(56);
  });

  it('quem pode editar troca pelo círculo (a Folha)', () => {
    expect(fotoNaFicha(base).edicao).toBe('canto');
  });

  it('sem ALUNO_ALTERAR ou com o aluno anonimizado, só a foto', () => {
    expect(fotoNaFicha({ ...base, podeAlterar: false })).toEqual({ tamanho: 56, edicao: 'nenhuma', lixeira: false, abre: true });
    expect(fotoNaFicha({ ...base, anonimizado: true })).toEqual({ tamanho: 56, edicao: 'nenhuma', lixeira: false, abre: true });
  });

  it('o círculo abre o modal para quem edita sempre; para quem só vê, só com foto', () => {
    expect(fotoNaFicha({ ...base, temFoto: null }).abre).toBe(true);
    expect(fotoNaFicha({ ...base, temFoto: false }).abre).toBe(true);
    expect(fotoNaFicha({ ...base, podeAlterar: false, temFoto: false }).abre).toBe(false);
    expect(fotoNaFicha({ ...base, podeAlterar: false, temFoto: null }).abre).toBe(false);
  });

  it('a lixeira só aparece quando se sabe que há foto', () => {
    expect(fotoNaFicha(base).lixeira).toBe(true);
    expect(fotoNaFicha({ ...base, temFoto: false }).lixeira).toBe(false);
    expect(fotoNaFicha({ ...base, temFoto: null }).lixeira).toBe(false);
  });
});

describe('foto de perfil', () => {
  it('iniciais do primeiro e do último nome', () => {
    expect(iniciais('Maria Fictícia Souza')).toBe('MS');
    expect(iniciais('  ana  ')).toBe('A');
    expect(iniciais('élio teste')).toBe('ÉT');
    expect(iniciais('Ana (Aninha)')).toBe('AA');
    expect(iniciais('(Aninha)')).toBe('A');
    expect(iniciais('')).toBe('?');
    expect(iniciais(null)).toBe('?');
  });

  it('a redução da foto de perfil nunca passa de 512 px e cabe no limite do servidor', () => {
    const lados = reducoesDeFoto(4000, 3000, LIMITES_FOTO_PERFIL.lados).map((r) => r.lado);
    expect(Math.max(...lados)).toBe(512);
    expect(new Set(lados)).toEqual(new Set([512, 384, 256]));
    expect(LIMITES_FOTO_PERFIL.bytesMaximo).toBeLessThanOrEqual(300_000);
    // Foto já pequena só é reencodada (sai o EXIF), sem ampliar.
    expect(Math.max(...reducoesDeFoto(200, 150, LIMITES_FOTO_PERFIL.lados).map((r) => r.lado))).toBe(200);
  });
});

describe('recorte no formato do avatar', () => {
  const paisagem = { largura: 400, altura: 300 };

  it('foto que não é quadrada sai quadrada e centralizada, mesmo sem ajuste', () => {
    expect(recorteDoAvatar(ajustePadrao(), paisagem)).toEqual({ rotacao: 0, originX: 50, originY: 0, width: 300, height: 300 });
    expect(recorteDoAvatar(ajustePadrao(), { largura: 300, altura: 400 })).toEqual({ rotacao: 0, originX: 0, originY: 50, width: 300, height: 300 });
  });

  it('foto já quadrada e sem ajuste vai como está', () => {
    expect(recorteDoAvatar(ajustePadrao(), { largura: 256, altura: 256 })).toBeNull();
    expect(recorteDoAvatar(ajustePadrao(), { largura: 0, altura: 256 })).toBeNull();
  });

  it('nunca deixa faixa: o zoom mínimo é 1 e o máximo 3', () => {
    expect(limitarNoAvatar({ ...ajustePadrao(), zoom: 0.5 }, paisagem).zoom).toBe(1);
    expect(limitarNoAvatar({ ...ajustePadrao(), zoom: Number.NaN }, paisagem).zoom).toBe(1);
    expect(limitarNoAvatar({ ...ajustePadrao(), zoom: 9 }, paisagem).zoom).toBe(3);
  });

  it('aproximar recorta um quadrado menor em volta do centro escolhido, dentro da foto', () => {
    expect(recorteDoAvatar({ zoom: 2, centroX: 0.5, centroY: 0.5, rotacao: 0 }, paisagem)).toEqual({ rotacao: 0, originX: 125, originY: 75, width: 150, height: 150 });
    // Centro no canto: preso para a janela não sair da foto.
    expect(recorteDoAvatar({ zoom: 2, centroX: 0, centroY: 1, rotacao: 0 }, paisagem)).toEqual({ rotacao: 0, originX: 0, originY: 150, width: 150, height: 150 });
  });

  it('girar mede o recorte na foto girada', () => {
    expect(recorteDoAvatar({ ...ajustePadrao(), rotacao: 90 }, paisagem)).toEqual({ rotacao: 90, originX: 0, originY: 50, width: 300, height: 300 });
    // Quadrada girada: recorta (gira) mesmo sem outro ajuste.
    expect(recorteDoAvatar({ ...ajustePadrao(), rotacao: 270 }, { largura: 256, altura: 256 })).toEqual({ rotacao: 270, originX: 0, originY: 0, width: 256, height: 256 });
  });

  it('arredondamento nunca passa da foto', () => {
    for (const zoom of [1, 1.07, 1.33, 2.71, 3]) {
      for (const c of [0, 0.31, 0.5, 0.77, 1]) {
        const r = recorteDoAvatar({ zoom, centroX: c, centroY: 1 - c, rotacao: 0 }, { largura: 333, altura: 251 })!;
        expect(r.width).toBe(r.height);
        expect(r.originX + r.width).toBeLessThanOrEqual(333);
        expect(r.originY + r.height).toBeLessThanOrEqual(251);
        expect(Math.min(r.originX, r.originY)).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
