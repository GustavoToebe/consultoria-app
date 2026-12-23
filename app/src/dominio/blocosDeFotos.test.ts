import type { FotoDaLinha, RegistroPeso } from '../api/tipos';
import {
  avisoDasSemPeso, blocosDeFotos, erroDoPeso, faixaDePeso, filtrarFotos, haQuantoTempoDaFoto, periodoDoFiltro, pesoDoDia, posicaoDaFoto, posicoesDoFiltro, textoDaContagem,
  type FiltroDeFotos,
} from './blocosDeFotos';

const HOJE = '2026-12-22';
let n = 0;
const foto = (data: string, posicao: string, pesoKg: number | null = null, origem: FotoDaLinha['origem'] = 'HISTORICO'): FotoDaLinha =>
  ({ fotoId: `f${n += 1}`, origem, origemId: 'o', data, perguntaId: posicao, posicao, ordem: 0, pesoKg });
const FOTOS = [
  foto('2026-12-01', 'Costas', 82, 'ATUALIZACAO'), foto('2026-12-01', 'Foto de frente', 82, 'ATUALIZACAO'), foto('2026-12-01', 'Livre', 82),
  foto('2026-08-10', 'Frente'),
  foto('2026-05-14', 'Lado esquerdo', 80), foto('2026-05-14', 'Lado direito', 80),
  foto('2023-02-10', 'Frente', 90, 'ANAMNESE'),
];
const TUDO: FiltroDeFotos = { periodo: periodoDoFiltro('TUDO', HOJE), pesoDe: null, pesoAte: null, posicao: null };

describe('blocosDeFotos', () => {
  const blocos = blocosDeFotos(FOTOS);
  it('junta por data, da mais recente à mais antiga, com as posições sempre na mesma ordem', () => {
    expect(blocos.map((b) => b.data)).toEqual(['2026-12-01', '2026-08-10', '2026-05-14', '2023-02-10']);
    expect(blocos[0].fotos.map((f) => f.posicao)).toEqual(['Foto de frente', 'Costas', 'Livre']);
    expect(blocos[2].fotos.map((f) => f.posicao)).toEqual(['Lado direito', 'Lado esquerdo']);
    expect(blocos[0].origens).toEqual(['Atualização', 'Adicionada pela equipe']);
  });
  it('a diferença é para a data anterior com peso, pulando a que não tem', () => {
    expect(blocos.map((b) => b.diferenca)).toEqual(['+2,0 kg', null, '−10,0 kg', null]);
  });
});

describe('filtrarFotos', () => {
  const contar = (f: Partial<FiltroDeFotos>) => textoDaContagem(filtrarFotos(FOTOS, { ...TUDO, ...f }));
  it('data, peso e posição, sozinhos e combinados', () => {
    expect(contar({})).toBe('4 datas · 7 fotos');
    expect(contar({ periodo: periodoDoFiltro('3M', HOJE) })).toBe('1 data · 3 fotos');
    expect(contar({ periodo: periodoDoFiltro('6M', HOJE) })).toBe('2 datas · 4 fotos');
    expect(contar({ periodo: periodoDoFiltro('1A', HOJE) })).toBe('3 datas · 6 fotos');
    expect(contar({ posicao: 'FRENTE' })).toBe('3 datas · 3 fotos');
    expect(contar({ pesoDe: 81 })).toBe('2 datas · 4 fotos');
    expect(contar({ pesoDe: 81, pesoAte: 85, posicao: 'FRENTE' })).toBe('1 data · 1 foto');
    expect(contar({ posicao: 'LADO' })).toBe('0 datas · 0 fotos');
  });
  it('o filtro de peso conta as datas sem peso que esconde', () => {
    expect(filtrarFotos(FOTOS, { ...TUDO, pesoDe: 70 }).datasSemPeso).toBe(1);
    expect(filtrarFotos(FOTOS, { ...TUDO, pesoDe: 70, posicao: 'COSTAS' }).datasSemPeso).toBe(0);
    expect(filtrarFotos(FOTOS, TUDO).datasSemPeso).toBe(0);
    expect(avisoDasSemPeso(0)).toBeNull();
    expect(avisoDasSemPeso(1)).toBe('1 data sem peso não aparece');
    expect(avisoDasSemPeso(2)).toBe('2 datas sem peso não aparecem');
  });
  it('aluno sem nenhum peso não tem faixa', () => {
    expect(faixaDePeso([null, null])).toBeNull();
    expect(faixaDePeso([82, null, 90])).toEqual({ menor: 82, maior: 90 });
  });
});

it('há quanto tempo, em dias, meses e anos completos', () => {
  expect(['2026-12-22', '2026-12-01', '2026-11-22', '2026-05-14', '2025-12-23', '2024-01-10'].map((d) => haQuantoTempoDaFoto(d, HOJE)))
    .toEqual(['hoje', 'há 21 dias', 'há 1 mês', 'há 7 meses', 'há 11 meses', 'há 2 anos']);
});

it('reconhece a posição do texto do questionário; "Lado" só vira opção quando existe', () => {
  expect(['Foto de Frente', 'De costas', 'Perfil direito', 'Lateral esquerda', 'De lado', 'Bíceps'].map((posicao) => posicaoDaFoto({ posicao })))
    .toEqual(['FRENTE', 'COSTAS', 'LADO_DIREITO', 'LADO_ESQUERDO', 'LADO', 'LIVRE']);
  expect(posicoesDoFiltro(FOTOS).map((p) => p.rotulo)).toEqual(['Frente', 'Costas', 'Lado direito', 'Lado esquerdo', 'Livre']);
  expect(posicoesDoFiltro([foto(HOJE, 'Lado')]).map((p) => p.valor)).toContain('LADO');
});

describe('peso do dia', () => {
  it('barra o valor absurdo e aceita vazio', () => {
    expect(erroDoPeso(null)).toBeUndefined();
    expect(erroDoPeso(82.4)).toBeUndefined();
    expect(erroDoPeso(824)).toBe('Confira o peso: de 20 a 400 kg.');
    expect(erroDoPeso(8)).toBeDefined();
  });
  it('o que o aluno informou é só leitura; o da equipe se edita', () => {
    const r = (data: string, registradoPeloAluno: boolean): RegistroPeso => ({ id: data, data, pesoKg: 80, variacao: null, observacao: null, registradoPeloAluno });
    const pesos = [r('2026-05-14', true), r('2026-05-15', false)];
    expect(pesoDoDia(pesos, '2026-05-14')).toMatchObject({ soLeitura: true });
    expect(pesoDoDia(pesos, '2026-05-15')).toMatchObject({ registro: { pesoKg: 80 }, soLeitura: false });
    expect(pesoDoDia(pesos, '2026-05-16')).toEqual({ registro: null, soLeitura: false });
  });
});
