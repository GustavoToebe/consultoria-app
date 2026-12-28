import type { FotoDaLinha } from '../api/tipos';
import { posicoesDe } from './comparacaoDeFotos';
import {
  alinharImagem, escolhaDoRascunho, fotoInteiraDa, fotoParaAdicionar, fotosAMarcar, RASCUNHO_NOVO, realinharImagem, restaurarFotos, trocarFoto, verFotoInteira,
  type RascunhoDaImagem,
} from './criarImagem';

const foto = (fotoId: string, posicao: string, data: string): FotoDaLinha =>
  ({ fotoId, posicao, data, perguntaId: posicao, origem: 'ATUALIZACAO', origemId: 'o', ordem: 0, pesoKg: null });

const poses = posicoesDe([
  foto('c1', 'Costas', '2026-01-01'),
  foto('f1', 'Frente', '2026-01-01'), foto('f2', 'Frente', '2026-02-01'), foto('f3', 'Frente', '2026-03-01'),
  foto('l1', 'Lado', '2026-01-01'), foto('l3', 'Lado', '2026-03-01'),
]);

describe('rascunho da imagem', () => {
  it('começa na primeira pose com duas datas, da primeira à última', () => {
    const e = escolhaDoRascunho(poses, RASCUNHO_NOVO);
    expect(e?.pose.rotulo).toBe('Frente');
    expect(e?.fotos.map((f) => f.fotoId)).toEqual(['f1', 'f3']);
    expect(e?.imagens).toHaveLength(1);
    expect(e?.porPose.map((i) => i.rotulo)).toEqual(['Frente', 'Lado']);
    expect(escolhaDoRascunho(poses.filter((p) => p.rotulo === 'Costas'), RASCUNHO_NOVO)).toBeNull();
  });

  it('a ordem pedida fica (invertida), e uma por pose segue a mesma ordem', () => {
    const e = escolhaDoRascunho(poses, { ...RASCUNHO_NOVO, fotoIds: ['f3', 'f1'], porPose: true });
    expect(e?.imagens.map((i) => i.fotos.map((f) => f.fotoId))).toEqual([['f3', 'f1'], ['l3', 'l1']]);
    // Três fotos: só a imagem única.
    expect(escolhaDoRascunho(poses, { ...RASCUNHO_NOVO, fotoIds: ['f1', 'f2', 'f3'], porPose: true })?.imagens).toHaveLength(1);
  });

  it('foto que saiu da lista volta à escolha inicial', () => {
    expect(escolhaDoRascunho(poses, { ...RASCUNHO_NOVO, fotoIds: ['f2', 'excluida'] })?.fotos.map((f) => f.fotoId)).toEqual(['f1', 'f3']);
  });

  it('escolher a foto que já está em outro lugar troca as duas', () => {
    expect(trocarFoto(['f1', 'f3'], 0, 'f3')).toEqual(['f3', 'f1']);
    expect(trocarFoto(['f1', 'f3'], 0, 'f2')).toEqual(['f2', 'f3']);
  });

  it('adicionar traz a data que falta, até acabarem as fotos', () => {
    const [, frente] = poses;
    const todas = frente.fotos;
    expect(fotoParaAdicionar(frente, [todas[0], todas[2]])?.fotoId).toBe('f2');
    expect(fotoParaAdicionar(frente, todas)).toBeNull();
  });
});

describe('alinhar no rascunho', () => {
  const imagem = escolhaDoRascunho(poses, RASCUNHO_NOVO)!.imagens[0];
  const quadro = { largura: 494, altura: 741 };
  const tamanhos = { f1: { largura: 1080, altura: 1920 }, f3: { largura: 900, altura: 1200 } };
  const pontos = (pescoco: number, referencia: number) => ({ pescoco: { x: 0.5, y: pescoco }, referencia: { x: 0.5, y: referencia } });
  const marcado: RascunhoDaImagem = { ...RASCUNHO_NOVO, marcas: { f1: pontos(0.2, 0.47), f3: pontos(0.25, 0.45) } };
  const alinhado = alinharImagem(marcado, imagem, quadro, tamanhos)!.rascunho;

  it('pede os pontos que faltam e não alinha sem eles ou sem o tamanho', () => {
    expect(fotosAMarcar(RASCUNHO_NOVO, imagem)).toEqual(['f1', 'f3']);
    expect(fotosAMarcar(marcado, imagem)).toEqual([]);
    // Girar 90° deita os pontos: aquela foto pede para marcar de novo.
    expect(fotosAMarcar({ ...marcado, ajustes: { f3: { zoom: 1, centroX: 0.5, centroY: 0.5, rotacao: 90 } } }, imagem)).toEqual(['f3']);
    expect(alinharImagem(RASCUNHO_NOVO, imagem, quadro, tamanhos)).toBeNull();
    expect(alinharImagem(marcado, imagem, quadro, { f1: tamanhos.f1 })).toBeNull();
  });

  it('alinhar grava os ajustes, liga "juntas" e desliga a foto inteira', () => {
    expect(alinhado.juntas).toBe(true);
    expect(alinhado.ajustes.f3.zoom).toBeGreaterThan(1);
    const comInteira = verFotoInteira(marcado, 'unica', 'f1');
    expect(alinharImagem(comInteira, imagem, quadro, tamanhos)!.rascunho.fotoInteira).toEqual({});
  });

  it('realinhar sozinho não mexe em "juntas" nem recalcula com a foto inteira', () => {
    expect(realinharImagem({ ...alinhado, juntas: false }, imagem, quadro, tamanhos)!.rascunho.juntas).toBe(false);
    expect(realinharImagem(verFotoInteira(alinhado, 'unica', 'f1'), imagem, quadro, tamanhos)).toBeNull();
  });

  it('foto inteira: a escolhida volta ao padrão mantendo o giro e "juntas" desliga', () => {
    const girada: RascunhoDaImagem = { ...alinhado, ajustes: { ...alinhado.ajustes, f3: { ...alinhado.ajustes.f3, rotacao: 180 } } };
    const r = verFotoInteira(girada, 'unica', 'f3');
    expect(r.ajustes.f3).toEqual({ zoom: 1, centroX: 0.5, centroY: 0.5, rotacao: 180 });
    expect(r.ajustes.f1).toBe(alinhado.ajustes.f1);
    expect(r.juntas).toBe(false);
    expect(fotoInteiraDa(r, imagem)).toBe('f3');
    expect(verFotoInteira(r, 'unica', null).fotoInteira).toEqual({});
    expect(verFotoInteira(alinhado, 'unica', 'f3').ajustes.f3).toBeUndefined();
  });

  it('foto inteira de uma foto que saiu da imagem não vale', () => {
    const r = verFotoInteira(RASCUNHO_NOVO, 'unica', 'f2');
    expect(fotoInteiraDa(r, imagem)).toBeUndefined();
  });

  it('restaurar apaga o ajuste e os pontos só das fotos pedidas', () => {
    const r = restaurarFotos(alinhado, ['f3']);
    expect(r.ajustes.f3).toBeUndefined();
    expect(r.marcas).toEqual({ f1: marcado.marcas.f1 });
    expect(r.ajustes.f1).toBe(alinhado.ajustes.f1);
  });
});
