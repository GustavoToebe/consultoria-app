import type { FotoDaLinha } from '../api/tipos';
import { alternarComLimite } from './selecaoMultipla';
import { lugaresDasFotos } from './arte';
import {
  MAXIMO_DATAS,
  arteDaComparacao,
  colunasNaTela,
  datasDaPosicao,
  imagensPorPose,
  indiceDoAntes,
  intervaloDas,
  logoDaComparacao,
  nomeDaComparacao,
  paresNaOrdem,
  posicoesDe,
  primeiraEUltima,
  proporcaoDoQuadro,
  rotuloDaData,
  problemaDoTitulo,
  sugestoesDeTitulo,
  textoDaDiferenca,
  tituloForaDoIntervalo,
} from './comparacaoDeFotos';

function foto(parcial: Partial<FotoDaLinha> & Pick<FotoDaLinha, 'fotoId' | 'data' | 'perguntaId' | 'posicao'>): FotoDaLinha {
  return {
    origem: 'ATUALIZACAO',
    origemId: 'origem',
    ordem: 0,
    pesoKg: null,
    ...parcial,
  };
}

describe('comparação de fotos', () => {
  it('agrupa pelo id e junta o mesmo rótulo quando o id mudou', () => {
    const grupos = posicoesDe([
      foto({ fotoId: 'a', data: '2026-02-01', perguntaId: 'frente-nova', posicao: 'Foto de frente' }),
      foto({ fotoId: 'b', data: '2026-01-01', perguntaId: 'frente-velha', posicao: 'Foto de Frente' }),
      foto({ fotoId: 'c', data: '2026-01-01', perguntaId: 'lado', posicao: 'Foto de lado' }),
    ]);
    expect(grupos.map((g) => g.rotulo)).toEqual(['Foto de frente', 'Foto de lado']);
    expect(grupos[0].fotos.map((f) => f.fotoId)).toEqual(['b', 'a']);
  });

  it('datas da posição, primeira × última e limite de 4', () => {
    const datas = datasDaPosicao([
      foto({ fotoId: '1', data: '2026-03-01', perguntaId: 'f', posicao: 'Frente' }),
      foto({ fotoId: '2', data: '2026-01-01', perguntaId: 'f', posicao: 'Frente' }),
      foto({ fotoId: '3', data: '2026-01-01', perguntaId: 'f', posicao: 'Frente', ordem: 1 }),
    ]);
    expect(datas).toEqual(['2026-01-01', '2026-03-01']);
    expect(primeiraEUltima(datas)).toEqual(['2026-01-01', '2026-03-01']);
    let marcados = new Set(datas);
    const quinta = alternarComLimite(marcados, '2026-04-01', true, MAXIMO_DATAS);
    expect(quinta.recusado).toBe(false);
    marcados = quinta.marcados;
    for (const extra of ['2026-05-01', '2026-06-01']) {
      const passo = alternarComLimite(marcados, extra, true, MAXIMO_DATAS);
      marcados = passo.marcados;
    }
    expect(marcados.size).toBe(4);
    expect(alternarComLimite(marcados, '2026-07-01', true, MAXIMO_DATAS).recusado).toBe(true);
  });

  it('o carrossel emparelha pela ordem e para na data mais curta', () => {
    const fotos = [
      foto({ fotoId: 'a2', data: '2026-01-01', perguntaId: 'fotos', posicao: 'Fotos em jejum', ordem: 2 }),
      foto({ fotoId: 'a0', data: '2026-01-01', perguntaId: 'fotos', posicao: 'Fotos em jejum', ordem: 0 }),
      foto({ fotoId: 'a1', data: '2026-01-01', perguntaId: 'fotos', posicao: 'Fotos em jejum', ordem: 1 }),
      foto({ fotoId: 'b1', data: '2026-03-01', perguntaId: 'fotos', posicao: 'Fotos em jejum', ordem: 1 }),
      foto({ fotoId: 'b0', data: '2026-03-01', perguntaId: 'fotos', posicao: 'Fotos em jejum', ordem: 0 }),
    ];
    const pares = paresNaOrdem(fotos, '2026-01-01', '2026-03-01');
    expect(pares.map((p) => p.rotulo)).toEqual(['Foto 1', 'Foto 2']);
    expect(pares[0].fotos.map((f) => f.fotoId)).toEqual(['a0', 'b0']);
    expect(pares[1].fotos.map((f) => f.fotoId)).toEqual(['a1', 'b1']);
    const muitas = [
      ...Array.from({ length: 7 }, (_, i) => foto({ fotoId: `x${i}`, data: '2026-01-01', perguntaId: 'fotos', posicao: 'Fotos em jejum', ordem: i })),
      ...Array.from({ length: 7 }, (_, i) => foto({ fotoId: `y${i}`, data: '2026-03-01', perguntaId: 'fotos', posicao: 'Fotos em jejum', ordem: i })),
    ];
    expect(paresNaOrdem(muitas, '2026-01-01', '2026-03-01')).toHaveLength(6);
  });

  it('diferença só com peso nas duas pontas', () => {
    const de = foto({ fotoId: 'a', data: '2026-01-01', perguntaId: 'f', posicao: 'Frente', pesoKg: 80 });
    const ate = foto({ fotoId: 'b', data: '2026-01-22', perguntaId: 'f', posicao: 'Frente', pesoKg: 79.3 });
    expect(textoDaDiferenca(de, ate)).toBe('01/01 → 22/01: −0,7 kg em 21 dias');
    // Mesmas casas do Peso: "−1,0 kg", nunca "−1 kg".
    expect(textoDaDiferenca(de, { ...ate, pesoKg: (de.pesoKg ?? 0) - 1 })).toBe('01/01 → 22/01: −1,0 kg em 21 dias');
    expect(textoDaDiferenca(de, { ...ate, pesoKg: null })).toBeNull();
    // Foto antiga: datas de anos diferentes levam o ano.
    const antiga = { ...de, data: `2023${de.data.slice(4)}` };
    expect(textoDaDiferenca(antiga, ate)).toMatch(/^01\/01\/2023 → 22\/01\/\d{4}: /);
    expect(rotuloDaData([antiga, ate], antiga.data)).toMatch(/01\/01\/2023$/);
  });

  it('nome do arquivo e colunas da tela', () => {
    expect(colunasNaTela(1)).toBe(1);
    expect(colunasNaTela(4)).toBe(4);
    expect(nomeDaComparacao('QUADRADO', 1)).toBe('quadrado.jpg');
    expect(nomeDaComparacao('FEED', 1)).toBe('feed.jpg');
    expect(nomeDaComparacao('STORIES', 1)).toBe('stories.jpg');
    expect(nomeDaComparacao('TODOS', 1)).toBe('comparacao.zip');
    expect(nomeDaComparacao('STORIES', 2)).toBe('comparacao.zip');
  });
});

describe('criar imagem', () => {
  const entre = (de: string, ate: string) => intervaloDas([
    foto({ fotoId: 'b', data: ate, perguntaId: 'f', posicao: 'Frente' }),
    foto({ fotoId: 'a', data: de, perguntaId: 'f', posicao: 'Frente' }),
  ]);

  it('os títulos prontos saem do intervalo real, seja qual for a ordem das fotos', () => {
    expect(entre('2026-01-01', '2026-01-01')).toBeNull();
    expect(sugestoesDeTitulo(null)).toEqual([]);
    expect(entre('2026-01-01', '2026-03-04')).toEqual({ de: '2026-01-01', ate: '2026-03-04', dias: 62 });
    expect(sugestoesDeTitulo(entre('2026-01-01', '2026-03-04'))).toEqual(['62 dias de evolução', 'Antes e depois']);
    // Semanas e meses só quando fecham exatos.
    expect(sugestoesDeTitulo(entre('2026-01-01', '2026-02-26'))).toEqual(['56 dias de evolução', '8 semanas de evolução', 'Antes e depois']);
    expect(sugestoesDeTitulo(entre('2025-11-10', '2026-02-10'))).toEqual(['92 dias de evolução', '3 meses de evolução', 'Antes e depois']);
    expect(sugestoesDeTitulo(entre('2026-01-10', '2026-02-10'))).toContain('1 mês de evolução');
    expect(sugestoesDeTitulo(entre('2026-01-01', '2026-01-02'))[0]).toBe('1 dia de evolução');
    // O que o app sugere, ele aceita.
    for (const t of [...sugestoesDeTitulo(entre('2026-01-01', '2026-02-26')), ...sugestoesDeTitulo(entre('2026-01-10', '2026-02-10'))]) expect(problemaDoTitulo(t, 'PADRAO')).toBeNull();
  });

  it('avisa quando o título fala de outro tempo', () => {
    const i = entre('2026-01-01', '2026-03-04');
    expect(tituloForaDoIntervalo('90 dias de foco', i)).toBe('Entre as fotos há 62 dias.');
    expect(tituloForaDoIntervalo('62 dias de foco', i)).toBeNull();
    expect(tituloForaDoIntervalo('2 meses de foco', i)).toBeNull();
    expect(tituloForaDoIntervalo('3 meses de foco', i)).not.toBeNull();
    expect(tituloForaDoIntervalo('Resultado do time', i)).toBeNull();
  });

  it('o quadro é 3:4 enquanto falta o tamanho de alguma foto', () => {
    const alta = { largura: 1080, altura: 1920 };
    expect(proporcaoDoQuadro([])).toBe(3 / 4);
    expect(proporcaoDoQuadro([alta, undefined], 0)).toBe(3 / 4);
    expect(proporcaoDoQuadro([alta, { largura: 0, altura: 0 }])).toBe(3 / 4);
    // Índice de "foto inteira" que não existe na imagem (`indexOf` = -1) não conta.
    expect(proporcaoDoQuadro([alta, alta], -1)).toBe(2 / 3);
  });

  it('sem moldura as fotos saem coladas, com a logo numa faixa fora delas e sem faixa lisa', () => {
    const arte = (formato: 'QUADRADO' | 'STORIES', quantidade = 2, comMarca = true) => arteDaComparacao(formato, quantidade, {
      moldura: null, titulo: null, antes: 0, comMarca, logoLargura: 100, logoAltura: 40,
      nomeDaMarca: 'Equipe Fictícia', corDaMarca: '#E11D48', fonteDaMarca: 'ESPORTIVA', proporcao: 3 / 4,
    }).elementos;
    const quadrado = arte('QUADRADO');
    expect(quadrado.flatMap((e) => (e.tipo === 'foto' ? [e.lugar] : []))).toEqual([
      { x: 0, y: 0, largura: 540, altura: 964 }, { x: 540, y: 0, largura: 540, altura: 964 },
    ]);
    expect(quadrado.find((e) => e.tipo === 'forma')?.lugar).toMatchObject({ x: 20, y: 20 });
    expect(quadrado.find((e) => e.tipo === 'logo')?.lugar).toEqual({ x: 240, y: 984, largura: 600, altura: 76 });
    // O que sobra leva a primeira foto desfocada, atrás de tudo; quando as fotos enchem o quadro, não há o que cobrir.
    expect(arte('STORIES')[0]).toEqual({ tipo: 'desfoque', lugar: { x: 0, y: 0, largura: 1080, altura: 1920 }, indice: 0 });
    expect(quadrado[0].tipo).toBe('desfoque');
    expect(arte('QUADRADO', 2, false).some((e) => e.tipo === 'desfoque')).toBe(false);
    // No Stories a foto não vira uma tira de 540×1920, e a logo fica acima do que o Instagram cobre.
    expect(arte('STORIES').find((e) => e.tipo === 'foto')?.lugar).toEqual({ x: 0, y: 250, largura: 540, altura: 1310 });
    expect(arte('STORIES').find((e) => e.tipo === 'logo')?.lugar).toEqual({ x: 240, y: 1584, largura: 600, altura: 86 });
    expect(arte('STORIES', 2, false).find((e) => e.tipo === 'foto')?.lugar).toEqual({ x: 0, y: 285, largura: 540, altura: 1350 });
  });

  it('fundo escuro usa a logo para fundo escuro, quando existe', () => {
    const marca = { logoUrl: 'clara', logoEscuraUrl: 'escura' };
    expect(logoDaComparacao(null, '#FFFFFF', marca)).toBe('escura');
    expect(logoDaComparacao('ESCURA', '#FFFFFF', marca)).toBe('escura');
    expect(logoDaComparacao('CLARA', '#000000', marca)).toBe('clara');
    expect(logoDaComparacao('MARCA', '#000000', marca)).toBe('escura');
    expect(logoDaComparacao('MARCA', '#FFD60A', marca)).toBe('clara');
    expect(logoDaComparacao(null, '#000000', { logoUrl: 'clara' })).toBe('clara');
    expect(logoDaComparacao('CLARA', '#000000', { logoEscuraUrl: 'escura' })).toBeNull();
  });

  it('"Antes" é a foto mais antiga, também com as fotos invertidas', () => {
    const antiga = foto({ fotoId: 'a', data: '2026-01-01', perguntaId: 'f', posicao: 'Frente' });
    const nova = foto({ fotoId: 'b', data: '2026-03-01', perguntaId: 'f', posicao: 'Frente' });
    expect(indiceDoAntes([antiga, nova])).toBe(0);
    expect(indiceDoAntes([nova, antiga])).toBe(1);
    expect(indiceDoAntes([antiga, { ...nova, data: antiga.data }])).toBeNull();
    expect(indiceDoAntes([antiga, nova, nova])).toBeNull();
  });

  it('uma imagem por pose com foto nas duas datas, na ordem pedida', () => {
    const grupos = posicoesDe([
      foto({ fotoId: 'f1', data: '2026-01-01', perguntaId: 'frente', posicao: 'Frente' }),
      foto({ fotoId: 'f2', data: '2026-03-01', perguntaId: 'frente', posicao: 'Frente' }),
      foto({ fotoId: 'c1', data: '2026-01-01', perguntaId: 'costas', posicao: 'Costas' }),
      foto({ fotoId: 'l1', data: '2026-01-01', perguntaId: 'lado', posicao: 'Lado' }),
      foto({ fotoId: 'l2', data: '2026-03-01', perguntaId: 'lado', posicao: 'Lado' }),
    ]);
    const imagens = imagensPorPose(grupos, '2026-03-01', '2026-01-01');
    expect(imagens.map((i) => i.rotulo)).toEqual(['Frente', 'Lado']);
    expect(imagens[0].fotos.map((f) => f.fotoId)).toEqual(['f2', 'f1']);
    expect(imagensPorPose(grupos, '2026-01-01', '2026-01-01')).toEqual([]);
  });
});
