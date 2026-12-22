import type { PostDoMural } from '../api/comunidadeTipos';
import { TIPOS_DE_POST } from './comunidade';
import {
  alturaMaximaDaFoto, avisoLongo, colunasDasFotos, juntarPublicacoes, larguraDaFoto, pesoDaPublicacao, proporcaoDaFoto, proximaPagina,
  reacoesComContagem, rotuloDasNovas, rotuloDosAvisos, temMais, tempoDaPublicacao, textoDosComentarios, textoSemPublicacoes, TIPOS_DOS_AVISOS,
  tiposDasPublicacoes,
} from './publicacoesDoMural';

const post = (id: string, extra: Partial<PostDoMural> = {}): PostDoMural => ({
  id, autorId: 'u1', autorNome: 'Pessoa Teste', autorApelido: null, autorEhAluno: false, autorFotoUrl: null, texto: 'Oi', tipo: 'CONVERSA',
  videoUrl: null, capaId: null, fotos: [], enquete: null, respondida: false, fixado: false, criadoEm: '2026-12-18T17:30:00Z', reacoes: {},
  podId: null, podNome: null, minhasReacoes: [], totalComentarios: 0, ...extra,
});

describe('o que cada lista pede', () => {
  it('avisos e publicações, juntos, têm todos os tipos, e nenhum está nas duas (nada aparece duas vezes)', () => {
    const publicacoes = tiposDasPublicacoes({ tipo: null });
    expect(publicacoes.filter((t) => TIPOS_DOS_AVISOS.includes(t))).toEqual([]);
    expect([...TIPOS_DOS_AVISOS, ...publicacoes].sort()).toEqual(TIPOS_DE_POST.map((t) => t.tipo).sort());
    expect(tiposDasPublicacoes({ tipo: 'DUVIDA' })).toEqual(['DUVIDA']);
  });
});

describe('páginas', () => {
  const ids = (n: number, de = 0) => Array.from({ length: n }, (_, i) => post(`p${de + i}`));

  it('junta sem repetir, guarda o instante da primeira leitura e pede a página que contém a próxima', () => {
    const lida = { content: ids(20), totalElements: 30, lidoEm: '2026-12-22T10:00:00Z' };
    expect(proximaPagina(20)).toBe(1);
    // Uma foi removida no meio: 19 na tela, a página 0 ainda contém a próxima.
    expect(proximaPagina(19)).toBe(0);
    const junta = juntarPublicacoes(lida, { content: ids(11, 19), totalElements: 30, lidoEm: '2026-12-22T10:05:00Z' });
    expect(junta.content.map((p) => p.id)).toEqual(ids(30).map((p) => p.id));
    expect(junta.lidoEm).toBe('2026-12-22T10:00:00Z');
    expect(temMais(lida)).toBe(true);
    expect(temMais(junta)).toBe(false);
    expect(temMais(undefined)).toBe(false);
  });

  it('página sem nada novo encerra a lista', () => {
    const lida = { content: ids(20), totalElements: 25 };
    expect(temMais(juntarPublicacoes(lida, { content: ids(5), totalElements: 25 }))).toBe(false);
  });
});

describe('foto', () => {
  const com = (largura: number | null, altura: number | null) => post('p', { fotos: ['f'], medidasDasFotos: [{ id: 'f', largura, altura }] });

  it('deitada e quadrada na proporção delas; em pé, no máximo 4:5; sem medida, 4:5', () => {
    expect(proporcaoDaFoto(com(1600, 900), 'f')).toBeCloseTo(16 / 9);
    expect(proporcaoDaFoto(com(900, 900), 'f')).toBe(1);
    expect(proporcaoDaFoto(com(900, 1600), 'f')).toBe(0.8);
    expect(proporcaoDaFoto(com(null, null), 'f')).toBe(0.8);
    expect(proporcaoDaFoto(post('p', { fotos: ['f'] }), 'f')).toBe(0.8);
  });

  it('o bloco de fotos nunca passa de 480 px, em 1 a 4 fotos', () => {
    expect([1, 2, 3, 4].map(colunasDasFotos)).toEqual([1, 2, 3, 2]);
    expect([1, 2, 3].map(alturaMaximaDaFoto)).toEqual([480, 480, 480]);
    expect(alturaMaximaDaFoto(4) * 2 + 8).toBe(480);
  });

  it('pede a menor largura que cobre a coluna na densidade do aparelho', () => {
    expect(larguraDaFoto(354, 1)).toBe(480);
    expect(larguraDaFoto(354, 2)).toBe(800);
    expect(larguraDaFoto(591, 2)).toBe(1200);
    expect(larguraDaFoto(893, 3)).toBe(1200);
  });
});

it('o peso cresce com o texto, a foto, o vídeo e a enquete', () => {
  const curta = pesoDaPublicacao(post('a'));
  expect(pesoDaPublicacao(post('b', { texto: 'Linha\n'.repeat(10) }))).toBeGreaterThan(curta);
  expect(pesoDaPublicacao(post('c', { fotos: ['f'] }))).toBe(curta + 480);
  expect(pesoDaPublicacao(post('d', { fotos: ['f'], medidasDasFotos: [{ id: 'f', largura: 1600, altura: 800 }] }))).toBe(curta + 240);
  expect(pesoDaPublicacao(post('e', { tipo: 'VIDEO' }))).toBeGreaterThan(curta);
  const opcao = { id: 'o', texto: 'Sim', votos: 0, votantesAmostra: [] };
  expect(pesoDaPublicacao(post('f', { tipo: 'ENQUETE', enquete: { variasRespostas: false, encerrada: false, encerraEm: null, opcoes: [opcao, opcao], meusVotos: [], participantes: 0 } }))).toBeGreaterThan(curta);
});

describe('textos', () => {
  it('tempo relativo e data completa pelo dia de Brasília', () => {
    const agora = new Date('2026-12-22T15:00:00Z');
    expect(tempoDaPublicacao('2026-12-18T17:30:00Z', agora)).toEqual({ relativo: 'há 4 dias', completo: '18/12/2026 às 14:30' });
    // 01:00 UTC do dia 22 ainda é dia 21 em Brasília.
    expect(tempoDaPublicacao('2026-12-22T01:00:00Z', agora)).toEqual({ relativo: 'ontem', completo: '21/12/2026 às 22:00' });
    expect(tempoDaPublicacao('sem data', agora)).toEqual({ relativo: '', completo: '' });
  });

  it('só as reações marcadas; "Comentar" para quem pode, no lugar de "Nenhum comentário"', () => {
    expect(reacoesComContagem({ reacoes: { PALMAS: 2, CURTIR: 1, FOGO: 0 } }).map((r) => r.codigo)).toEqual(['CURTIR', 'PALMAS']);
    expect(textoDosComentarios(0, true)).toBe('Comentar');
    expect(textoDosComentarios(0, false)).toBe('Nenhum comentário');
    expect(textoDosComentarios(2, true)).toBe('2 comentários');
  });

  it('avisos recolhidos e publicações novas', () => {
    expect(rotuloDosAvisos(0, 0)).toBe('Nenhum aviso');
    expect(rotuloDosAvisos(1, 0)).toBe('1 aviso');
    expect(rotuloDosAvisos(3, 0)).toBe('3 avisos');
    expect(rotuloDosAvisos(2, 2)).toBe('2 avisos fixados');
    expect(rotuloDosAvisos(4, 1)).toBe('1 aviso fixado e mais 3');
    expect(rotuloDasNovas(1)).toBe('1 nova publicação');
    expect(rotuloDasNovas(3)).toBe('3 novas publicações');
  });

  it('aviso longo: mais de 4 linhas de texto ou de quebra', () => {
    expect(avisoLongo('Treino às 7h.')).toBe(false);
    expect(avisoLongo('a\nb\nc\nd')).toBe(false);
    expect(avisoLongo('a\nb\nc\nd\ne')).toBe(true);
    expect(avisoLongo('palavra '.repeat(40))).toBe(true);
  });

  it('vazio: do mural, do grupo ou do filtro', () => {
    const limpo = { tipo: null, denunciados: false };
    expect(textoSemPublicacoes(limpo, '', null)).toBe('Nenhuma publicação ainda.');
    expect(textoSemPublicacoes(limpo, '', 'Turma das 6h')).toBe('Nenhuma publicação no grupo Turma das 6h ainda.');
    expect(textoSemPublicacoes({ tipo: 'DUVIDA', denunciados: false }, '', null)).toBe('Nenhuma publicação encontrada com esse filtro.');
    expect(textoSemPublicacoes(limpo, 'zzz', null)).toBe('Nenhuma publicação encontrada com esse filtro.');
  });
});
