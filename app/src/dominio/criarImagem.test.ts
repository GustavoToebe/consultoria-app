import type { FotoDaLinha } from '../api/tipos';
import { posicoesDe } from './comparacaoDeFotos';
import { escolhaDoRascunho, fotoParaAdicionar, RASCUNHO_NOVO, trocarFoto } from './criarImagem';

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
