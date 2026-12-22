import type { FotoDaLinha } from '../api/tipos';
import { enviosDasFotos, rotuloDoEnvio } from './gradeDeFotos';

const foto = (fotoId: string, data: string, extra: Partial<FotoDaLinha> = {}): FotoDaLinha => ({
  fotoId, origem: 'ATUALIZACAO', origemId: `at-${data}`, data, perguntaId: 'fotos', posicao: 'Fotos em jejum', ordem: 0, pesoKg: null, ...extra,
});

describe('fotos antigas na lista', () => {
  it('o rótulo diz que foi o treinador quem adicionou', () => {
    expect(rotuloDoEnvio({ data: '2025-03-09', origem: 'HISTORICO', pesoKg: 81.5 })).toBe('09/03/2025 · Foto antiga, adicionada pelo treinador · 81,5 kg');
    expect(rotuloDoEnvio({ data: '2025-03-09', origem: 'ATUALIZACAO', pesoKg: null })).toBe('09/03/2025 · Atualização · —');
  });

  it('as fotos antigas do mesmo dia ficam num grupo só, do mais recente ao mais antigo', () => {
    const antiga = (id: string, data: string, posicao: string) => foto(id, data, { origem: 'HISTORICO', origemId: id, perguntaId: `historica-${posicao}`, posicao });
    const envios = enviosDasFotos([
      antiga('a', '2024-01-10', 'frente'), antiga('b', '2024-01-10', 'costas'), antiga('c', '2023-05-02', 'frente'), foto('d', '2025-06-01'),
    ]);
    expect(envios.map((e) => e.data)).toEqual(['2025-06-01', '2024-01-10', '2023-05-02']);
    expect(envios[1].fotos.map((f) => f.fotoId)).toEqual(['a', 'b']);
  });
});
