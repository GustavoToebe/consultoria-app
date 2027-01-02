import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { DocumentoDoPost, EstiloDoPost, PaginaDoPost, Post, TamanhoDaMarca, TipoDePagina } from '../api/posts';
import { contraste } from '../tema/tokens';
import { ajustarTexto, entrelinhaDoTexto, FORMATOS_DA_ARTE, type Arte, type ElementoDaArte, type TextoDaArte } from './arte';
import {
  arrobaDe, arteDoPost, brilhoDe, CAMPOS_DO_TIPO, CLARO, NOITE, comContrasteCorrigido, comEstilo, contrasteBaixo, dadosDoPost, duplicarPagina, escritoNaPagina, limiteDosItens, LIMITES_DO_POST, logoDaPagina, logoEscura,
  hashtagsDe, legendaParaColar, moverPagina, nomeDoArquivo, novaPagina, novoPost, paletasDoPost, posicoesDoTexto, postAlterado, problemasDaPagina, rascunhoDe, textosDoConsumo, textoDoProblema, type PostEmEdicao,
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
const ESTILOS: EstiloDoPost[] = ['IMPACTO', 'ELEGANTE', 'MODERNO', 'MINIMALISTA', 'TEXTO', 'NEON', 'MANCHETE'];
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
    itens: cheio ? itens(limiteDosItens(tipo).quantos, limiteDosItens(tipo).tamanho) : curto('').itens,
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
  ...TIPOS.flatMap((tipo) => FORMATOS_DA_ARTE.flatMap((formato) => ESTILOS.flatMap((estilo) => [
    gerar(documento([completa(tipo, false)], { estilo, formato, tamanhoDaMarca: 'PEQUENA', cores: paletasDoPost('#C8102E')[1].cores }), formato, true),
    gerar(documento([{ ...completa(tipo, true), fundo: 'IMAGEM', imagemId: IMAGEM }], { estilo, formato, tamanhoDaMarca: 'GRANDE', autor: AUTOR }), formato, false),
  ]))),
  // O ajuste da cor do Neon (brilho e página de destaque) é a mesma conta dos dois lados.
  ...['#000000', '#FFFFFF', '#F2C94C', '#000080', '#0F766E'].map((destaque) => gerar(documento([{ ...completa('CAPA', false), fundo: 'DESTAQUE' }],
    { estilo: 'NEON', cores: { fundo: '#FFFFFF', texto: '#000000', destaque } }), 'FEED', true)),
  ...(['SO_NOME', 'GRANDE'] as const).map((tamanhoDaMarca) => gerar(documento([completa('LISTA', false)], { estilo: 'TEXTO', tamanhoDaMarca }), 'FEED', true)),
  // Com outra página depois: a seta da Manchete aparece.
  ...FORMATOS_DA_ARTE.map((formato) => gerar(documento([completa('CAPA', false), completa('TEXTO', false)], { estilo: 'MANCHETE', formato, cores: paletasDoPost('#C8102E')[1].cores }), formato, true)),
];

test('a arte é a mesma do servidor (paridade-post/casos.json)', () => {
  if (process.env.GERAR_PARIDADE || !existsSync(ARQUIVO)) writeFileSync(ARQUIVO, `[\n${casos().map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);
  expect(casos()).toEqual(JSON.parse(readFileSync(ARQUIVO, 'utf8')));
});

test('o desenho do app é a cópia do da API (node scripts/arte/gerar-desenho-do-post.mjs)', () => {
  const ler = (caminho: string) => JSON.parse(readFileSync(resolve(__dirname, caminho), 'utf8'));
  expect(ler('./desenhoDoPost.json')).toEqual(ler('../../../api/src/main/resources/arte/desenho-do-post.json'));
});

const naPagina = ({ lugar }: ElementoDaArte, arte: Arte) => {
  expect(Math.min(lugar.x, lugar.y, lugar.largura - 1, lugar.altura - 1)).toBeGreaterThanOrEqual(0);
  expect(lugar.x + lugar.largura).toBeLessThanOrEqual(arte.largura);
  expect(lugar.y + lugar.altura).toBeLessThanOrEqual(arte.altura);
};
/** Texto, logo e foto de quem assina: um nunca cobre o outro. As aspas do desenho ficam de fora: a letra ocupa só o alto da linha. */
const semCobrir = (arte: Arte) => {
  const lugares = arte.elementos.filter((e) => e.tipo === 'texto' ? e.texto !== '“' : e.tipo === 'logo' || (e.tipo === 'foto' && e.indice === 1)).map((e) => e.lugar);
  lugares.forEach((a, i) => lugares.slice(i + 1).forEach((b) => {
    const cobre = a.x < b.x + b.largura && b.x < a.x + a.largura && a.y < b.y + b.altura && b.y < a.y + a.altura;
    if (cobre) throw new Error(`um texto cobre o outro: ${JSON.stringify([a, b])}`);
  }));
};

test('medir de novo no espaço justo dá o mesmo ajuste, e nada sai da página', () => {
  for (const { arte } of casos()) {
    for (const e of arte.elementos) {
      naPagina(e, arte);
      if (e.tipo !== 'texto') continue;
      const { linhas, tamanho } = ajustarTexto(e);
      expect((linhas.length * tamanho * entrelinhaDoTexto(e)) / 100).toBeLessThanOrEqual(e.lugar.altura + 0.01);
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
        const escrito = arteDoPost(d, pagina, formato, NA_ARTE).elementos.flatMap((e) => (e.tipo === 'texto' ? ajustarTexto(e).linhas.map((l) => l.texto) : [])).join(' ').toLowerCase();
        for (const palavra of escritoNaPagina(pagina).toLowerCase().split(/[.\s]+/).filter(Boolean)) expect(escrito).toContain(palavra);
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
            semCobrir(arte);
            for (const e of arte.elementos) {
              naPagina(e, arte);
              if (e.tipo === 'texto' && ajustarTexto(e).cortado && e.texto.toUpperCase() !== MARCA.nome.toUpperCase()) cortou = true;
            }
          }
          expect(avisados).toBe(cortou);
        }
      }
    }
  }
});

test('cada estilo tem o seu desenho; o Post de texto leva foto, nome e @, sem a marca no pé', () => {
  const d = documento([completa('CAPA', false)], { autor: AUTOR });
  const arte = (estilo: EstiloDoPost) => arteDoPost({ ...d, estilo }, d.paginas[0], 'FEED', NA_ARTE);
  for (const tipo of TIPOS) {
    const p = novaPagina(completa(tipo, false));
    expect(new Set(ESTILOS.map((estilo) => JSON.stringify(arteDoPost({ ...d, estilo }, p, 'FEED', NA_ARTE)))).size).toBe(ESTILOS.length);
  }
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
  expect(problemasDaPagina(d, novaPagina(), NA_ARTE)).toEqual([{ tipo: 'vazia', falta: 'texto' }]);
  // Lista e colunas só com o título também estão incompletas, com imagem ou sem.
  expect(problemasDaPagina(d, novaPagina({ tipo: 'LISTA', titulo: 'Oi', texto: 'guardado', itens: [' '], fundo: 'IMAGEM', imagemId: IMAGEM }), NA_ARTE)).toEqual([{ tipo: 'vazia', falta: 'itens' }]);
  expect(problemasDaPagina(d, novaPagina({ tipo: 'MITO_REALIDADE', titulo: 'Oi' }), NA_ARTE)).toEqual([{ tipo: 'vazia', falta: 'colunas' }]);
  expect(problemasDaPagina(d, novaPagina({ tipo: 'COMPARACAO', colunas: [{ titulo: 'A', itens: ['a'] }, { titulo: 'B', itens: [] }] }), NA_ARTE)).toEqual([{ tipo: 'vazia', falta: 'colunas' }]);
  expect(problemasDaPagina(d, novaPagina({ fundo: 'IMAGEM' }), NA_ARTE)).toEqual([{ tipo: 'semImagem' }]);
  expect(problemasDaPagina(d, novaPagina({ titulo: 'Curto' }), NA_ARTE)).toEqual([]);
});

test('trocar o estilo troca a letra, menos a que a pessoa escolheu', () => {
  const d = documento([{ titulo: 'Oi' }], { fonte: 'CONDENSADA' });
  const marca = { fonteTitulo: 'CONDENSADA' } as const;
  const impacto = comEstilo(d, 'IMPACTO', marca);
  expect(impacto).toMatchObject({ estilo: 'IMPACTO', fonte: 'BLOCO' });
  expect(comEstilo(impacto, 'MINIMALISTA', marca)).toEqual(d);
  expect(comEstilo({ ...impacto, fonte: 'PINCEL' }, 'ELEGANTE', marca).fonte).toBe('PINCEL');
});

test('o post novo começa no estilo padrão da consultoria, com a letra dele', () => {
  expect(novoPost(MARCA, { titulo: 'Novo' }).documento.estilo).toBe('MINIMALISTA');
  expect(novoPost({ ...MARCA, estiloDosPosts: 'IMPACTO' }, { titulo: 'Novo' }).documento).toMatchObject({ estilo: 'IMPACTO', fonte: 'BLOCO' });
  expect(novoPost({ ...MARCA, estiloDosPosts: 'NEON' }, { titulo: 'Novo' }).documento).toMatchObject({ estilo: 'NEON', fonte: MARCA.fonteTitulo });
});

test('Neon: fundo quase preto e texto claro com quaisquer cores, e o brilho não some nem apaga a letra', () => {
  for (const destaque of ['#000000', '#FFFFFF', '#777777', '#F2C94C', '#000080', '#0000FF', '#C8102E', '#0F766E']) {
    const brilho = brilhoDe(destaque);
    expect(contraste(brilho, NOITE)).toBeGreaterThanOrEqual(3);
    expect(contraste(brilho, CLARO)).toBeGreaterThanOrEqual(2);
    const d = documento([{ titulo: 'Oi', texto: 'Corpo' }], { estilo: 'NEON', cores: { fundo: '#FFFFFF', texto: '#000000', destaque } });
    const arte = arteDoPost(d, d.paginas[0], 'FEED', NA_ARTE);
    expect(arte.fundo).toBe(NOITE);
    expect(arte.elementos[0]).toMatchObject({ tipo: 'halo', cor: brilho });
    const escrito = (t: string) => arte.elementos.find((e): e is TextoDaArte => e.tipo === 'texto' && e.texto === t);
    const [titulo, corpo] = [escrito('Oi')!, escrito('Corpo')!];
    expect(titulo).toMatchObject({ cor: CLARO, brilho: { cor: brilho } });
    expect(corpo.brilho).toBeUndefined();
  }
});

test('no estilo que divide a página com a foto o texto fica em cima ou embaixo', () => {
  const com = (estilo: EstiloDoPost, mudanca: Partial<PaginaDoPost>) => { const d = documento([mudanca], { estilo }); return posicoesDoTexto(d, d.paginas[0]); };
  expect(com('MODERNO', { fundo: 'IMAGEM' })).toEqual({ opcoes: ['TOPO', 'BASE'], atual: 'BASE' });
  expect(com('TEXTO', { fundo: 'IMAGEM' }).atual).toBe('TOPO');
  expect(com('MODERNO', {}).opcoes).toHaveLength(3);
  expect(com('IMPACTO', { fundo: 'IMAGEM' }).opcoes).toHaveLength(3);
});

test('o @ e as hashtags saem como a API aceita, do jeito que a pessoa escrever', () => {
  expect(['@marina.treina', 'https://exemplo.test/marina_treina/?a=1', ' marina treina! '].map(arrobaDe)).toEqual(['marina.treina', 'marina_treina', 'marinatreina']);
  expect(hashtagsDe('#treino, Rotina  #constância#TREINO bem-estar !')).toEqual(['treino', 'Rotina', 'constância', 'bemestar']);
  expect(legendaParaColar(' Oi ', ['a', 'b'])).toBe('Oi\n\n#a #b');
  expect([legendaParaColar('', ['a']), legendaParaColar('Oi', [])]).toEqual(['#a', 'Oi']);
});

test('as cores que saem das três do post se leem, com qualquer marca', () => {
  for (const cor of ['#C8102E', '#F2C94C', '#7A7A7A', '#0A0A0A', '#FFFFFF', '#4F5BD5']) {
    for (const { cores } of paletasDoPost(cor)) {
      for (const estilo of ESTILOS) for (const tipo of TIPOS) for (const fundo of ['LISO', 'DESTAQUE'] as const) {
        const d = documento([{ ...completa(tipo, false), fundo }], { estilo, cores });
        const { elementos, fundo: atras } = arteDoPost(d, d.paginas[0], 'FEED', NA_ARTE);
        elementos.forEach((e, i) => {
          if (e.tipo !== 'texto') return;
          // A forma mais de cima, entre as de baixo do texto, que cobre o meio dele.
          const x = e.lugar.x + (e.alinhar === 'ESQUERDA' ? 4 : e.lugar.largura / 2), y = e.lugar.y + e.lugar.altura / 2;
          const sob = elementos.slice(0, i).filter((f) => f.tipo === 'forma' && f.lugar.x <= x && x <= f.lugar.x + f.lugar.largura && f.lugar.y <= y && y <= f.lugar.y + f.lugar.altura).at(-1);
          const { tamanho } = ajustarTexto(e);
          const c = contraste(e.cor, sob?.tipo === 'forma' ? sob.cor : atras);
          if (c < (tamanho >= 60 ? 3 : 4.5)) throw new Error(`${estilo} ${tipo} ${fundo} ${JSON.stringify(cores)} "${e.texto}" ${e.cor}: ${c.toFixed(2)}`);
        });
      }
    }
  }
});

test('paletas prontas contrastam, e corrigir o contraste resolve', () => {
  for (const marca of ['#C8102E', '#F2C94C', '#7A7A7A', '#0A0A0A', 'sem cor']) {
    for (const p of paletasDoPost(marca)) expect(contrasteBaixo(p.cores)).toBe(false);
  }
  const ruim = { fundo: '#EEEEEE', texto: '#FFFFFF', destaque: '#000000' };
  expect(contrasteBaixo(ruim)).toBe(true);
  expect(contrasteBaixo(comContrasteCorrigido(ruim))).toBe(false);
});

test('mover e duplicar preservam a ordem e a aparência', () => {
  const [a, b, c] = ['A', 'B', 'C'].map((titulo) => novaPagina({ titulo, fundo: 'DESTAQUE' }));
  expect(moverPagina([a, b, c], 0, 2).map((p) => p.titulo)).toEqual(['B', 'C', 'A']);
  expect(duplicarPagina([a, b], 0).map((p) => p.titulo)).toEqual(['A', 'A', 'B']);
});

test('alterado só quando muda o que a API grava', () => {
  const dados = novoPost(MARCA, { titulo: 'Post', paginas: [{ titulo: 'A' }] });
  const salvo: Post = { ...dados, id: '1', versao: 0, atualizadoEm: '2026-12-24T10:00:00Z', geracao: null, escritoPorIa: false, revisadoEm: null, alertas: [] };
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
  expect(textosDoConsumo({ minimo: 22, maximo: 79, disponivel: 1240 })).toEqual({ previsto: 'Previsto: de 22 a 79 créditos', saldo: 'Você tem 1.240. Só cobra o que usar' });
  expect(textosDoConsumo({ minimo: 1, maximo: 1, disponivel: 5 }).previsto).toBe('Previsto: 1 crédito');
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

test('a origem do texto de aluno sobrevive a salvar, reabrir e duplicar; a lista vazia da API não conta como mudança', () => {
  const base = novoPost({ corPrimaria: '#C8102E', fonteTitulo: 'PADRAO' } as Parameters<typeof novoPost>[0],
    { titulo: 'Post fictício', paginas: [{ tipo: 'FEEDBACKS', itens: ['Muito bom'], origens: ['x'] }, { tipo: 'TEXTO' }] });
  expect(dadosDoPost(base).documento.paginas.map((p) => p.origens)).toEqual([['x'], undefined]);
  expect(rascunhoDe(base).documento.paginas[0].origens).toEqual(['x']);
  expect(duplicarPagina(base.documento.paginas, 0)[1].origens).toEqual(['x']);
  const daApi = { ...base, documento: { ...base.documento, paginas: base.documento.paginas.map((p) => ({ ...p, origens: p.origens ?? [] })) } };
  expect(postAlterado(rascunhoDe(daApi), daApi)).toBe(false);
});
