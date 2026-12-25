import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { DocumentoDoPost, EstiloDoPost, PaginaDoPost, Post, TamanhoDaMarca, TipoDePagina } from '../api/posts';
import { contraste } from '../tema/tokens';
import { ajustarTexto, FORMATOS_DA_ARTE, type TextoDaArte } from './arte';
import {
  arteDoPost, CAMPOS_DO_TIPO, comContrasteCorrigido, comTextoGerado, contrasteBaixo, dadosDoPost, duplicarPagina, escritoNaPagina, LIMITES_DO_POST, logoDaPagina, logoEscura,
  moverPagina, nomeDoArquivo, novaPagina, novoPost, paletasDoPost, postAlterado, problemasDaPagina, rascunhoDe, textoDoConsumo, textoDoProblema, type PostEmEdicao,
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
const TIPOS = Object.keys(CAMPOS_DO_TIPO) as TipoDePagina[];
const ESTILOS: EstiloDoPost[] = ['IMPACTO', 'ELEGANTE', 'MODERNO', 'MINIMALISTA', 'TEXTO'];
/** Palavras de verdade até o tamanho pedido. */
const ate = (n: number) => LONGO.repeat(3).slice(0, n).trim();
/** A página de cada tipo com todos os campos, no tamanho pedido (`cheio`: o máximo que a API aceita). */
function completa(tipo: TipoDePagina, cheio: boolean): Partial<PaginaDoPost> {
  const curto = (titulo: string) => ({ titulo, itens: ['Separe os horários', 'Anote o que pesou na semana', 'Combine o próximo passo'] });
  const itens = (n: number, tamanho: number) => Array.from({ length: n }, (_, i) => `${i + 1} ${ate(tamanho - 2)}`);
  const coluna = (titulo: string) => (cheio ? { titulo: ate(LIMITES_DO_POST.tituloDaColuna), itens: itens(LIMITES_DO_POST.itensDaColuna, LIMITES_DO_POST.itemDaColuna) } : curto(titulo));
  return {
    tipo,
    titulo: cheio ? ate(LIMITES_DO_POST.tituloDaPagina) : 'Organize a sua semana',
    texto: cheio ? ate(LIMITES_DO_POST.textoDaPagina) : 'Um passo de cada vez.',
    itens: cheio ? itens(LIMITES_DO_POST.itensDaLista, LIMITES_DO_POST.itemDaLista) : curto('').itens,
    colunas: [coluna(tipo === 'COMPARACAO' ? 'Sem agenda' : ''), coluna(tipo === 'COMPARACAO' ? 'Com agenda' : '')],
  };
}
const AUTOR = { nome: 'Consultoria Fictícia', arroba: 'consultoria.ficticia', imagemId: IMAGEM };

const gerar = (d: DocumentoDoPost, formato: (typeof FORMATOS_DA_ARTE)[number], temLogo: boolean) => ({
  documento: d, temLogo, nomeDaMarca: MARCA.nome, logoEscura: logoEscura(d, d.paginas[0]), arte: arteDoPost(d, d.paginas[0], formato, { nome: MARCA.nome, temLogo }),
});
const casos = () => [
  ...PAGINAS.flatMap((p) => FORMATOS_DA_ARTE.flatMap((formato) => [true, false].flatMap((temLogo) => [
    documento([p], { formato, comMarca: temLogo || formato !== 'FEED' }),
    documento([p], { formato, fonte: 'CONDENSADA', cores: paletasDoPost('#F2C94C')[2].cores }),
  ].map((d) => gerar(d, formato, temLogo))))),
  ...TIPOS.flatMap((tipo) => FORMATOS_DA_ARTE.flatMap((formato) => (['MINIMALISTA', 'TEXTO', 'IMPACTO'] as const).flatMap((estilo) => [
    gerar(documento([completa(tipo, false)], { estilo, formato, tamanhoDaMarca: 'PEQUENA', cores: paletasDoPost('#C8102E')[1].cores }), formato, true),
    gerar(documento([{ ...completa(tipo, true), fundo: 'IMAGEM', imagemId: IMAGEM }], { estilo, formato, tamanhoDaMarca: 'GRANDE', autor: AUTOR }), formato, false),
  ]))),
  ...(['SO_NOME', 'GRANDE'] as const).map((tamanhoDaMarca) => gerar(documento([completa('LISTA', false)], { estilo: 'TEXTO', tamanhoDaMarca }), 'FEED', true)),
];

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

test('cada tipo de página desenha todos os seus campos, em todo estilo e formato', () => {
  for (const tipo of TIPOS) {
    for (const estilo of ESTILOS) {
      const d = documento([completa(tipo, false)], { estilo });
      const pagina = d.paginas[0];
      expect([tipo, estilo, problemasDaPagina(d, pagina, NA_ARTE)]).toEqual([tipo, estilo, []]);
      for (const formato of FORMATOS_DA_ARTE) {
        const escrito = arteDoPost(d, pagina, formato, NA_ARTE).elementos.flatMap((e) => (e.tipo === 'texto' ? ajustarTexto(e).linhas.map((l) => l.texto) : [])).join(' ');
        for (const palavra of escritoNaPagina(pagina).split(/[.\s]+/).filter(Boolean)) expect(escrito).toContain(palavra);
      }
    }
  }
});

test('no máximo que a API aceita nada sai da página, e o que não coube é avisado', () => {
  for (const tipo of TIPOS) {
    for (const estilo of ESTILOS) {
      for (const tamanhoDaMarca of ['PEQUENA', 'MEDIA', 'GRANDE', 'SO_NOME'] as TamanhoDaMarca[]) {
        for (const fundo of ['LISO', 'IMAGEM'] as const) {
          const d = documento([{ ...completa(tipo, true), fundo, imagemId: IMAGEM }], { estilo, tamanhoDaMarca, autor: AUTOR });
          const avisados = problemasDaPagina(d, d.paginas[0], NA_ARTE).some((p) => p.tipo === 'cortado');
          let cortou = false;
          for (const formato of FORMATOS_DA_ARTE) {
            const arte = arteDoPost(d, d.paginas[0], formato, NA_ARTE);
            for (const e of arte.elementos) {
              expect(e.lugar.y).toBeGreaterThanOrEqual(0);
              expect(e.lugar.y + e.lugar.altura).toBeLessThanOrEqual(arte.altura);
              if (e.tipo === 'texto' && ajustarTexto(e).cortado && e.texto !== MARCA.nome) cortou = true;
            }
          }
          expect(avisados).toBe(cortou);
        }
      }
    }
  }
});

test('estilo sem desenho próprio sai como o minimalista; o Post de texto leva foto, nome e @, sem a marca no pé', () => {
  const d = documento([completa('CAPA', false)], { autor: AUTOR });
  const arte = (estilo: EstiloDoPost) => arteDoPost({ ...d, estilo }, d.paginas[0], 'FEED', NA_ARTE);
  expect(arte('IMPACTO')).toEqual(arte('MINIMALISTA'));
  const elementos = arte('TEXTO').elementos;
  expect(elementos).toContainEqual(expect.objectContaining({ tipo: 'foto', indice: 1 }));
  expect(elementos.flatMap((e) => (e.tipo === 'texto' ? [e.texto] : []))).toEqual(['Consultoria Fictícia', '@consultoria.ficticia', 'Organize a sua semana', 'Um passo de cada vez.']);
});

test('a segunda logo entra só em fundo escuro', () => {
  const marca = { ...MARCA, logoUrl: 'clara', logoEscuraUrl: 'escura' };
  const d = documento([{ titulo: 'Oi' }]);
  const com = (fundo: string) => logoDaPagina({ ...d, cores: { ...d.cores, fundo } }, d.paginas[0], marca);
  expect([com('#111318'), com('#FFFFFF')]).toEqual(['escura', 'clara']);
  expect(logoDaPagina(d, d.paginas[0], { ...marca, logoEscuraUrl: null })).toBe('clara');
});

test('texto da IA numa página de lista vira página de texto, para não sumir', () => {
  const d = documento([{ tipo: 'LISTA', itens: ['A'] }, { tipo: 'CAPA' }]);
  const gerado = { titulo: 'X', texto: 'Y', textoAlternativo: '' };
  expect(comTextoGerado(d, { legenda: '', paginas: [gerado, gerado] }).paginas.map((p) => p.tipo)).toEqual(['TEXTO', 'CAPA']);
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
