import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { DocumentoDoPost, PaginaDoPost, Post } from '../api/posts';
import { contraste } from '../tema/tokens';
import { ajustarTexto, FORMATOS_DA_ARTE, type TextoDaArte } from './arte';
import {
  arteDoPost, comContrasteCorrigido, comTextoGerado, contrasteBaixo, dadosDoPost, duplicarPagina, moverPagina, nomeDoArquivo, novaPagina, novoPost, paletasDoPost, postAlterado,
  problemasDaPagina, rascunhoDe, textoDoConsumo, textoDoProblema, type PostEmEdicao,
} from './post';
import { SUGESTOES, sugestoesDoDia } from './sugestoesDePost';

const MARCA = { nome: 'Consultoria Fictícia', corPrimaria: '#C8102E', fonteTitulo: 'PADRAO', logoUrl: null } as const;
const NA_ARTE = { nome: MARCA.nome, temLogo: false };
const LONGO = 'Organizar a semana ajuda a manter a rotina mesmo quando aparecem imprevistos no trabalho e em casa. '.repeat(5).slice(0, 500);
const documento = (paginas: Partial<PaginaDoPost>[], mudanca: Partial<DocumentoDoPost> = {}): DocumentoDoPost =>
  ({ ...novoPost(MARCA, { titulo: 'Teste', paginas }).documento, ...mudanca });

/** Os mesmos casos de `ArteDoPostTest` na API. `GERAR_PARIDADE=1` regrava o arquivo depois de mudar o desenho ou o interpretador. */
const ARQUIVO = resolve(__dirname, '../../../api/src/test/resources/paridade-post/casos.json');
const IMAGEM = '00000000-0000-4000-8000-000000000001';
const PAGINAS: Partial<PaginaDoPost>[] = [
  { titulo: 'Só o título' },
  { texto: 'Só o texto, sem título.' },
  { titulo: 'Título e texto', texto: 'Com um texto curto embaixo.', posicao: 'TOPO' },
  { titulo: 'Como funciona a minha consultoria, passo a passo, do começo ao fim', texto: LONGO, posicao: 'BASE' },
  { titulo: 'No destaque', texto: 'Texto na cor que contrasta.', fundo: 'DESTAQUE' },
  { titulo: 'Sobre a imagem', texto: 'O texto vai num painel.', fundo: 'IMAGEM', imagemId: IMAGEM, foco: 'CIMA', posicao: 'BASE' },
  { titulo: 'Título comprido sobre a imagem para apertar', texto: LONGO, fundo: 'IMAGEM', imagemId: IMAGEM },
  { fundo: 'IMAGEM', imagemId: IMAGEM },
  { titulo: 'Sem imagem escolhida', fundo: 'IMAGEM' },
];
const casos = () => PAGINAS.flatMap((p) => FORMATOS_DA_ARTE.flatMap((formato) => [true, false].flatMap((temLogo) => [
  documento([p], { formato, comMarca: temLogo || formato !== 'FEED' }),
  documento([p], { formato, fonte: 'CONDENSADA', cores: paletasDoPost('#F2C94C')[2].cores }),
].map((d) => ({ documento: d, temLogo, nomeDaMarca: MARCA.nome, arte: arteDoPost(d, d.paginas[0], formato, { nome: MARCA.nome, temLogo }) })))));

test('a arte é a mesma do servidor (paridade-post/casos.json)', () => {
  if (process.env.GERAR_PARIDADE || !existsSync(ARQUIVO)) writeFileSync(ARQUIVO, `[\n${casos().map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);
  expect(casos()).toEqual(JSON.parse(readFileSync(ARQUIVO, 'utf8')));
});

test('o desenho do app é a cópia do da API (node scripts/arte/gerar-desenho-do-post.mjs)', () => {
  const ler = (caminho: string) => JSON.parse(readFileSync(resolve(__dirname, caminho), 'utf8'));
  expect(ler('./desenhoDoPost.json')).toEqual(ler('../../../api/src/main/resources/arte/desenho-do-post.json'));
});

test('medir de novo no espaço justo dá o mesmo ajuste, e nada sai da página', () => {
  for (const { arte } of casos()) {
    for (const e of arte.elementos) {
      expect(e.lugar.y).toBeGreaterThanOrEqual(0);
      expect(e.lugar.y + e.lugar.altura).toBeLessThanOrEqual(arte.altura);
      if (e.tipo !== 'texto') continue;
      const { linhas, tamanho } = ajustarTexto(e);
      expect(linhas.length * tamanho * 1.15).toBeLessThanOrEqual(e.lugar.altura + 0.01);
    }
  }
});

test('o texto do destaque contrasta com qualquer cor', () => {
  for (const cor of ['#777777', '#C8102E', '#F2C94C', '#000000', '#FFFFFF', '#4F5BD5']) {
    const d = documento([{ titulo: 'Oi', fundo: 'DESTAQUE' }], { cores: { fundo: '#FFFFFF', texto: '#FFFFFF', destaque: cor } });
    const texto = arteDoPost(d, d.paginas[0], 'FEED', NA_ARTE).elementos.find((e): e is TextoDaArte => e.tipo === 'texto');
    expect(contraste(texto!.cor, cor)).toBeGreaterThanOrEqual(4.5);
  }
});

test('avisa o que não coube, em quais formatos, e o que a letra não escreve', () => {
  const d = documento([{ titulo: 'Título', texto: `${LONGO.slice(0, 497)} 💪`, fundo: 'IMAGEM', imagemId: IMAGEM }]);
  const problemas = problemasDaPagina(d, d.paginas[0], NA_ARTE);
  const cortado = problemas.find((p) => p.tipo === 'cortado');
  expect(cortado).toMatchObject({ campo: 'texto' });
  expect(cortado?.tipo === 'cortado' && cortado.formatos).toContain('QUADRADO');
  expect(problemas).toContainEqual({ tipo: 'letra', campo: 'texto', letras: '💪' });
  expect(textoDoProblema({ tipo: 'cortado', campo: 'titulo', formatos: ['QUADRADO', 'FEED'] }))
    .toBe('O título não coube e sai cortado em Quadrado e Feed. Encurte ou divida em duas páginas.');
  expect(problemasDaPagina(d, novaPagina(), NA_ARTE)).toEqual([{ tipo: 'vazia' }]);
  expect(problemasDaPagina(d, novaPagina({ fundo: 'IMAGEM' }), NA_ARTE)).toEqual([{ tipo: 'semImagem' }]);
  expect(problemasDaPagina(d, novaPagina({ titulo: 'Curto' }), NA_ARTE)).toEqual([]);
});

test('paletas prontas contrastam, e corrigir o contraste resolve', () => {
  for (const marca of ['#C8102E', '#F2C94C', '#7A7A7A', '#0A0A0A', 'sem cor']) {
    for (const p of paletasDoPost(marca)) expect(contrasteBaixo(p.cores)).toBe(false);
  }
  const ruim = { fundo: '#EEEEEE', texto: '#FFFFFF', destaque: '#000000' };
  expect(contrasteBaixo(ruim)).toBe(true);
  expect(contrasteBaixo(comContrasteCorrigido(ruim))).toBe(false);
});

test('mover, duplicar e aplicar o texto gerado preservam a ordem e a aparência', () => {
  const [a, b, c] = ['A', 'B', 'C'].map((titulo) => novaPagina({ titulo, fundo: 'DESTAQUE' }));
  expect(moverPagina([a, b, c], 0, 2).map((p) => p.titulo)).toEqual(['B', 'C', 'A']);
  expect(duplicarPagina([a, b], 0).map((p) => p.titulo)).toEqual(['A', 'A', 'B']);
  const novo = comTextoGerado(documento([a, b, c]), { legenda: '', paginas: [{ titulo: 'X', texto: 'Y', textoAlternativo: 'Z' }] });
  expect(novo.paginas).toEqual([{ ...a, titulo: 'X', texto: 'Y', textoAlternativo: 'Z' }]);
});

test('alterado só quando muda o que a API grava', () => {
  const dados = novoPost(MARCA, { titulo: 'Post', paginas: [{ titulo: 'A' }] });
  const salvo: Post = { ...dados, id: '1', versao: 0, atualizadoEm: '2026-12-24T10:00:00Z' };
  const r = rascunhoDe(salvo);
  expect(postAlterado(r, salvo)).toBe(false);
  expect(postAlterado({ ...r, objetivo: '  ', titulo: 'Post ' }, salvo)).toBe(false);
  expect(postAlterado({ ...r, documento: { ...r.documento, comMarca: false } }, salvo)).toBe(true);
  // A marca de página mexida é só da tela: não conta como mudança nem vai à API.
  const mexido: PostEmEdicao = { ...r, documento: { ...r.documento, paginas: r.documento.paginas.map((p) => ({ ...p, mexida: true })) } };
  expect(postAlterado(mexido, salvo)).toBe(false);
  expect(dadosDoPost(mexido).documento.paginas[0]).not.toHaveProperty('mexida');
});

test('nomes de arquivo e consumo', () => {
  expect(nomeDoArquivo('Vagas de março!', 'FEED', 1)).toBe('vagas-de-marco-feed.jpg');
  expect(nomeDoArquivo('Vagas', 'STORIES', 3)).toBe('vagas-stories.zip');
  expect(nomeDoArquivo('🙂', null, 1)).toBe('post.zip');
  expect(textoDoConsumo({ minimo: 1, maximo: 2 })).toBe('Gasta de 1 a 2 créditos');
  expect(textoDoConsumo({ minimo: 1, maximo: 1 })).toBe('Gasta 1 crédito');
});

describe('sugestões', () => {
  test('três por dia, iguais no mesmo dia, e a lista inteira passa antes de repetir', () => {
    const semana = Array.from({ length: 7 }, (_, i) => sugestoesDoDia(`2026-12-${String(20 + i)}`));
    expect(new Set(semana.flat().map((s) => s.id)).size).toBe(21);
    expect(sugestoesDoDia('2026-12-24')).toEqual(sugestoesDoDia('2026-12-24'));
  });
  test('a linha larga mostra mais, sem repetir nem trocar as três primeiras', () => {
    expect(sugestoesDoDia('2026-12-24', 8).slice(0, 3)).toEqual(sugestoesDoDia('2026-12-24'));
    expect(new Set(sugestoesDoDia('2026-12-24', 99).map((s) => s.id)).size).toBe(SUGESTOES.length);
  });
  test('cabem nos três formatos, sem prometer popularidade nem falar de saúde', () => {
    for (const s of SUGESTOES) {
      const d = novoPost(MARCA, s).documento;
      for (const p of d.paginas) expect([s.id, problemasDaPagina(d, p, NA_ARTE)]).toEqual([s.id, []]);
      expect(JSON.stringify(s)).not.toMatch(/em alta|viral|tend[êe]ncia|mais curtid|emagre|caloria|\bdor\b|les[ãa]o|suplement|rem[ée]dio|—/i);
    }
  });
});
