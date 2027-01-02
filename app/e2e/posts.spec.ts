import { expect, test, type Locator, type Page } from '@playwright/test';

import type { DadosDoPost, GeracaoDoPost, Post, TemaDeHoje } from '../src/api/posts';
import { hojeEmBrasilia } from '../src/dominio/financeiro';
import { somarDias } from '../src/dominio/formatos';
import { novoPost } from '../src/dominio/post';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { pngDeCor } from './imagens-falsas';

/**
 * Editor de posts (E7 de `docs/planos/videos-plano-unico-23-12.md`; passo 0 de `docs/planos/criador-de-posts-24-12.md`): o post nasce
 * na memória e só vai ao servidor ao salvar, enviar imagem, criar com o Over ou baixar; a saída pergunta e "Sair sem salvar"
 * apaga o que só existia por causa disso. Também: criar do zero e de uma sugestão, imagem e paleta, reabrir, páginas, alertas,
 * baixar nos formatos, legenda e os estados vazio, erro e conflito. Desde o B1: estilo, tipo da página, itens, colunas, quem assina
 * e hashtags. Desde o B2: criar com o Over (andamento, sair e voltar, falha e recusa), refazer uma página e conferir antes de baixar.
 * Desde o B3: temas de hoje (com e sem o Over, sem temas e com erro).
 * O servidor é simulado. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' }, permissions: ['clipboard-read', 'clipboard-write'] });

const LARGURAS = [390, 1280] as const;
const ID = 'd0000000-0000-4000-8000-000000000001';
const IMAGEM = 'e0000000-0000-4000-8000-000000000001';
const PNG = pngDeCor(400, [40, 120, 90]);
const VERSOES = { atualizadoEm: '2026-12-23T12:00:00Z' };
const SEM_IA = { geracao: null, escritoPorIa: false, revisadoEm: null, alertas: [] } satisfies Partial<Post>;
const NOVO = 'd0000000-0000-4000-8000-000000000009';

const POST: Post = {
  ...novoPost(MARCA, {
    titulo: 'Semana corrida', objetivo: 'Ajudar na organização', publico: 'Alunos', legenda: 'Salve para a próxima semana.',
    paginas: [{ titulo: 'Semana corrida? Organize assim' }, { titulo: 'Olhe a agenda no domingo', texto: 'Marque os horários que já são seus.' }, { titulo: 'Não deu? Me avisa', fundo: 'DESTAQUE' }],
  }),
  id: ID, versao: 3, ...VERSOES, ...SEM_IA,
};

/** O que o Over escreve no servidor simulado: um número sem fonte na página 2 e uma frase de saúde na legenda. */
const ESCRITO = novoPost(MARCA, {
  titulo: 'Vagas de janeiro', legenda: 'Treinar melhora o sono de muita gente. Conte aqui como está a sua semana.',
  paginas: [
    { tipo: 'CAPA', titulo: 'Voltar a treinar sem complicar', texto: 'Um passo de cada vez.' },
    { tipo: 'LISTA', titulo: 'O que atrapalha', itens: ['Querer compensar tudo na segunda', '73% das pessoas param no primeiro mês', 'Não separar um horário'] },
    { tipo: 'MITO_REALIDADE', titulo: 'Sobre o tempo', colunas: [{ titulo: '', itens: ['Só vale com uma hora livre'] }, { titulo: '', itens: ['O treino curto também conta'] }] },
    { titulo: 'Comece pelo que cabe', texto: 'Escolha os dias que você já sabe que consegue.' },
    { tipo: 'FRASE', titulo: 'Constância é voltar no dia seguinte.', texto: 'Equipe Aurora' },
    { tipo: 'CHAMADA_FINAL', titulo: 'Quer um plano que cabe na sua rotina?', texto: 'Mande “QUERO” no direct' },
  ],
});
const ALERTAS: Post['alertas'] = [
  { pagina: 1, campo: 'itens[1]', tipo: 'NUMERO', trecho: '73%', bloqueia: true },
  { pagina: null, campo: 'legenda', tipo: 'SAUDE', trecho: 'melhora o sono', bloqueia: false },
];
const GERANDO: GeracaoDoPost = { situacao: 'GERANDO', chave: 'c0000000-0000-4000-8000-000000000001', pagina: null, paginas: 6, prontas: 0, creditos: null, codigo: null, mensagem: null };
/** O post com as primeiras páginas escritas; a legenda só chega no fim. */
const comPaginas = (post: Post, prontas: number, mudanca: Partial<GeracaoDoPost> = {}): Post => ({
  ...post, versao: post.versao + 1, escritoPorIa: true, revisadoEm: null,
  documento: { ...post.documento, paginas: ESCRITO.documento.paginas.slice(0, prontas) },
  geracao: { ...(post.geracao ?? GERANDO), prontas, ...mudanca },
});
const pronto = (post: Post): Post => ({ ...comPaginas(post, 6, { situacao: 'CONCLUIDA', creditos: 12 }), legenda: ESCRITO.legenda, alertas: ALERTAS });
/** Fictícios. O primeiro tem os 80 e 280 do limite; o segundo, a data que a busca não disse. */
const TEMAS: TemaDeHoje[] = [
  { titulo: 'Pesquisa ouve 1.200 pessoas sobre o que mais atrapalha manter o treino na semana', categoria: 'TREINO', link: 'https://www.exemplo.invalid/noticias/treino?origem=1', dataDaFonte: '2026-12-24',
    resumo: 'Levantamento fictício de uma universidade ouviu 1.200 adultos em cinco capitais. Falta de horário fixo apareceu em 41% das respostas, na frente de cansaço e de distância até a academia. Quem marcava o treino na agenda contou que falta menos nas semanas cheias de trabalho e de viagem.' },
  { titulo: 'Feiras de bairro ampliam horário no verão', categoria: 'ALIMENTACAO', link: 'https://feiras.exemplo.org/verao', dataDaFonte: null, resumo: 'Prefeituras fictícias abrem feiras à noite para quem trabalha durante o dia.' },
  { titulo: 'Como organizar a semana das festas sem parar', categoria: 'ROTINA', link: 'https://rotina.exemplo.org/festas', dataDaFonte: '2026-12-23', resumo: 'Reportagem fictícia reúne ideias de planejamento para a última semana do ano.' },
  { titulo: 'Consultoria on-line muda a forma de contratar treinador', categoria: 'MERCADO', link: 'https://mercado.exemplo.org/consultoria', dataDaFonte: '2026-12-22', resumo: 'Texto fictício sobre contratos a distância.' },
  { titulo: 'Parques abrem mais cedo para caminhada', categoria: 'TREINO', link: 'https://parques.exemplo.org/cedo', dataDaFonte: '2026-12-22', resumo: 'Parques fictícios passam a abrir às 5h.' },
  { titulo: 'Guia explica como ler o rótulo dos alimentos', categoria: 'ALIMENTACAO', link: 'https://rotulo.exemplo.org/guia', dataDaFonte: '2026-12-21', resumo: 'Guia fictício mostra onde ficam a porção e os ingredientes.' },
  { titulo: 'Estudo acompanha a rotina de sono de quem treina à noite', categoria: 'ROTINA', link: 'https://sono.exemplo.org/noite', dataDaFonte: '2026-12-20', resumo: 'Estudo fictício acompanhou turmas da noite por seis semanas.' },
  { titulo: 'Academias pequenas crescem fora das capitais', categoria: 'MERCADO', link: 'https://mercado.exemplo.org/academias', dataDaFonte: '2026-12-19', resumo: 'Levantamento fictício do setor.' },
];
/** Buscados às 5:10 de Brasília do `dia`. */
const temasDoDia = (temas: TemaDeHoje[], dia = hojeEmBrasilia()) =>
  ({ corpo: temas.length ? { data: dia, atualizadoEm: `${dia}T08:10:00Z`, temas } : { data: null, atualizadoEm: null, temas } });
const DO_OVER = pronto({ ...POST, titulo: 'Vagas de janeiro' });

async function abrir(page: Page, { largura, tema = 'CLARO', posts = [POST], caminho = '/treinador/posts', over = false, rotas = {} }: {
  largura: number; tema?: 'CLARO' | 'ESCURO'; posts?: Post[]; caminho?: string; over?: boolean; rotas?: RespostasApi;
}) {
  let guardados = [...posts];
  const achar = (caminhoDaApi: string) => guardados.find((p) => caminhoDaApi.includes(p.id));
  const guardar = (novo: Post) => { guardados = guardados.map((x) => (x.id === novo.id ? novo : x)); return novo; };
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'POST_ALTERAR', ...(over ? ['AGENTE_USAR'] : [])], agenteHabilitado: over })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /agente/configuracao': erroApi(503, 'Indisponível.', 'AGENTE_INDISPONIVEL'),
    'GET /agente/creditos': erroApi(503, 'Indisponível.', 'AGENTE_INDISPONIVEL'),
    'GET /posts': (_p, route) => json(route, guardados.map((p) => ({
      id: p.id, titulo: p.titulo, paginas: p.documento.paginas.length, capa: { ...p.documento, paginas: p.documento.paginas.slice(0, 1) }, atualizadoEm: p.atualizadoEm, versao: p.versao,
    }))),
    'GET /posts/temas': temasDoDia([]),
    'POST /posts': (p, route) => {
      const novo: Post = { ...(p.corpo as DadosDoPost), id: NOVO, versao: 0, atualizadoEm: new Date().toISOString(), ...SEM_IA };
      guardados = [novo, ...guardados];
      return json(route, novo);
    },
    'GET /posts/{id}': (p, route) => { const post = achar(p.caminho); return post ? json(route, post) : json(route, { message: 'Post não encontrado.', codigo: 'NAO_ENCONTRADO' }, 404); },
    'PUT /posts/{id}': (p, route) => {
      const antes = achar(p.caminho)!;
      const { versao, ...dados } = p.corpo as DadosDoPost & { versao: number };
      if (versao !== antes.versao) return json(route, { message: 'Este post foi alterado em outro aparelho.', codigo: 'CONFLITO_EDICAO' }, 409);
      if (antes.geracao?.situacao === 'GERANDO') return json(route, { message: 'A IA ainda está escrevendo este post. Espere terminar.', codigo: 'POST_GERACAO_EM_ANDAMENTO' }, 409);
      const alertas = antes.alertas.filter((a) => JSON.stringify(a.pagina === null ? dados.legenda : dados.documento.paginas[a.pagina]).includes(a.trecho));
      return json(route, guardar({ ...antes, ...dados, alertas, versao: versao + 1, atualizadoEm: new Date().toISOString() }));
    },
    'DELETE /posts/{id}': (p, route) => { guardados = guardados.filter((x) => !p.caminho.includes(x.id)); return route.fulfill({ status: 204 }); },
    'POST /posts/{id}/imagens': { corpo: { id: IMAGEM } },
    'GET /posts/{id}/imagens/{imagemId}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    'POST /posts/{id}/exportar': (_p, route) => route.fulfill({ status: 200, contentType: 'application/zip', body: Buffer.from('PK') }),
    'GET /posts/geracao/consumo': (p, route) => { const n = Number(p.busca.get('paginas')); return json(route, { minimo: 2 * n, maximo: 4 * n, disponivel: 40, forca: p.busca.get('forca') ?? 'EQUILIBRADO' }); },
    'POST /posts/{id}/gerar': (p, route) => {
      const { chave, paginas } = p.corpo as { chave: string; paginas: number };
      return json(route, guardar({ ...achar(p.caminho)!, geracao: { ...GERANDO, chave, paginas } }));
    },
    'POST /posts/{id}/paginas/{indice}/refazer': (p, route) =>
      json(route, guardar({ ...achar(p.caminho)!, geracao: { ...GERANDO, chave: (p.corpo as { chave: string }).chave, paginas: 1, pagina: Number(p.caminho.split('/').at(-2)) } })),
    'POST /posts/{id}/revisao': (p, route) => {
      const antes = achar(p.caminho)!;
      if (antes.alertas.some((a) => a.bloqueia)) return json(route, { message: 'Há número sem fonte no post.', codigo: 'POST_NUMERO_SEM_FONTE' }, 409);
      return json(route, guardar({ ...antes, revisadoEm: new Date().toISOString() }));
    },
    ...rotas,
  });
  await page.goto(caminho);
  return { ...api, servidor: { guardados: () => guardados, trocar: guardar, /** O próximo passo do Over no post mais recente. */ andar: (passo: (p: Post) => Post) => guardar(passo(guardados[0])) } };
}

async function capturar(page: Page, nome: string) {
  if (!process.env.E2E_CAPTURAS) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` });
}

/** A página inteira no papel: a tela rola dentro de um contêiner, então cresce a janela. */
async function capturarInteira(page: Page, nome: string, altura = 1900) {
  if (!process.env.E2E_CAPTURAS) return;
  const antes = page.viewportSize()!;
  await page.setViewportSize({ width: antes.width, height: altura });
  await capturar(page, nome);
  await page.setViewportSize(antes);
}

const situacao = (page: Page) => page.getByTestId('indicador-de-salvamento');
const pergunta = (page: Page) => page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
/** O que foi gravado em `/posts`, na ordem ("POST /posts"). */
const gravados = (api: { pedidos: { metodo: string; caminho: string }[] }) => api.pedidos.filter((p) => p.caminho.startsWith('/posts') && p.metodo !== 'GET').map((p) => `${p.metodo} ${p.caminho}`);
const naLista = (page: Page) => expect(page.getByRole('heading', { level: 1, name: 'Posts' })).toBeVisible();
async function enviarImagem(page: Page) {
  await page.getByRole('radio', { name: 'Imagem', exact: true }).click();
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: /^Imagem da página: escolher foto/ }).click()]);
  await seletor.setFiles({ name: 'foto-ficticia.png', mimeType: 'image/png', buffer: PNG });
}

/** "Novo post" abre a escolha de por onde começar, com ou sem o Over. */
async function comecarEmBranco(page: Page) {
  await page.getByRole('button', { name: 'Novo post', exact: true }).click();
  await page.getByRole('dialog', { name: 'Novo post' }).getByRole('button', { name: /^Em branco/ }).click();
}
const pedido = (page: Page) => page.getByRole('dialog', { name: 'Criar com o Over' });
const previa = (page: Page) => page.getByRole('group', { name: /^Prévia da página/ });
async function escolherTipo(page: Page, tipo: string) {
  await page.getByRole('button', { name: /^Tipo da página: / }).click();
  await page.getByRole('option', { name: tipo, exact: true }).or(page.getByRole('radio', { name: tipo, exact: true })).click();
  await expect(page.getByRole('button', { name: `Tipo da página: ${tipo}. Escolher.` })).toBeVisible();
}

const semRolagemLateral = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

async function soltarImagens(page: Page, alvo: Locator, nomes: string[]) {
  const dataTransfer = await page.evaluateHandle(({ lista, png }) => {
    const d = new DataTransfer();
    const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
    for (const nome of lista) d.items.add(nome.endsWith('.txt') ? new File(['texto ficticio'], nome, { type: 'text/plain' }) : new File([bytes], nome, { type: 'image/png' }));
    return d;
  }, { lista: nomes, png: PNG.toString('base64') });
  await alvo.dispatchEvent('dragenter', { dataTransfer });
  await alvo.dispatchEvent('drop', { dataTransfer });
}

for (const [largura, altura] of [[390, 844], [1366, 768], [1920, 1080]] as const) for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`já tenho o texto em ${largura}px (${tema}): a área de envio padrão, a grade e o que não entrou com o nome`, async ({ page }) => {
    const api = await abrir(page, { largura, tema, posts: [] });
    await page.setViewportSize({ width: largura, height: altura });
    await page.getByRole('button', { name: 'Novo post', exact: true }).click();
    await page.getByRole('button', { name: /^Já tenho o texto/ }).click();
    const folha = page.getByRole('dialog', { name: 'Já tenho o texto' });
    const area = folha.getByTestId('area-de-envio');
    const grade = folha.getByTestId('area-de-envio-grade');
    const montar = folha.getByRole('button', { name: /^Montar as páginas/ });
    const tirar = folha.getByRole('button', { name: /^Tirar a imagem/ });
    await expect(folha.getByText('Imagens (opcional)', { exact: true })).toBeVisible();
    await expect(folha.getByText('Uma por página, na ordem, a partir da segunda.', { exact: true })).toBeVisible();
    await expect(area.getByText(largura < 768 ? 'Escolha as imagens' : 'Arraste as imagens aqui', { exact: true })).toBeVisible();
    await expect(area.getByText('JPG, PNG ou HEIC · até 10 imagens; o app reduz cada uma a 700 KB', { exact: true })).toBeVisible();
    await expect(montar).toBeInViewport({ ratio: 1 });
    // No notebook, a área inteira cabe sem rolar.
    if (largura === 1366) await expect(area).toBeInViewport({ ratio: 1 });
    await folha.getByLabel('Seu texto').fill('Anote o treino\n\nCarga e repetições\n\nO que mudou na semana\n\nSalve para o próximo');
    await capturar(page, `0-imagens-${largura}-${tema}`);

    await soltarImagens(page, area, ['nota-ficticia.txt']);
    await expect(area.getByRole('alert').getByText('nota-ficticia.txt', { exact: true })).toBeVisible();
    await area.scrollIntoViewIfNeeded();
    await capturar(page, `erro-formato-${largura}-${tema}`);

    await soltarImagens(page, area, ['a.png', 'b.png']);
    await expect(tirar).toHaveCount(2);
    await expect(area).toHaveCount(0);
    await expect(grade).toBeFocused();
    await soltarImagens(page, grade, ['c.png']);
    await expect(tirar).toHaveCount(3);
    await expect(grade.getByRole('alert')).toHaveCount(0);
    await expect(montar).toBeInViewport({ ratio: 1 });
    await expect(montar).toBeEnabled();
    const mais = grade.getByRole('button', { name: 'Adicionar mais imagens' });
    await mais.scrollIntoViewIfNeeded();
    const [ultima, quadro] = [(await grade.getByRole('img', { name: 'Imagem 3' }).boundingBox())!, (await mais.boundingBox())!];
    expect(quadro.y >= ultima.y + ultima.height || quadro.x >= ultima.x + ultima.width).toBe(true);
    await capturar(page, `3-imagens-${largura}-${tema}`);

    // Pelo botão, mais do que cabe: as dez entram e os nomes que sobraram aparecem.
    const [seletor] = await Promise.all([page.waitForEvent('filechooser'), mais.click()]);
    expect(seletor.isMultiple()).toBe(true);
    await seletor.setFiles(Array.from({ length: 9 }, (_, i) => ({ name: `lote-${i + 1}.png`, mimeType: 'image/png', buffer: PNG })));
    await expect(tirar).toHaveCount(10);
    await expect(grade.getByRole('alert')).toContainText('lote-8.png, lote-9.png');
    await expect(grade.getByRole('alert')).toContainText('O post tem até 10 imagens.');
    await expect(mais).toBeDisabled();
    await grade.scrollIntoViewIfNeeded();
    await capturar(page, `erro-quantidade-${largura}-${tema}`);
    // Cheia, soltar não some em silêncio.
    await soltarImagens(page, grade, ['outra.png']);
    await expect(grade.getByRole('alert')).toContainText('outra.png');
    await semRolagemLateral(page);
    expect(gravados(api)).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of LARGURAS) {
  test.describe(`${largura}px`, () => {
    test('de uma sugestão: troca imagem e paleta, salva, reabre e baixa nos três formatos', async ({ page }) => {
      const api = await abrir(page, { largura });
      await expect(page.getByRole('heading', { level: 1, name: 'Posts' })).toBeVisible();
      const sugestoes = page.getByRole('list', { name: 'Sugestões' });
      // Quantas couberem na linha: no celular, duas linhas de duas.
      await expect(sugestoes.getByRole('listitem')).toHaveCount(4);
      await expect(page.getByText(/popular|em alta|tend[eê]ncia/i)).toHaveCount(0);
      await semRolagemLateral(page);
      await capturarInteira(page, `lista-${largura}-claro`, 1300);

      await sugestoes.getByRole('link', { name: /^Usar a sugestão/ }).first().click();
      await expect(page.getByRole('button', { name: 'Baixar imagens' })).toBeVisible();
      await expect(situacao(page)).toHaveText('Não salvo');
      expect(gravados(api)).toEqual([]);
      await expect(page.getByRole('group', { name: /^Prévia da página 1/ })).toBeVisible();

      await enviarImagem(page);
      await expect(page.getByRole('button', { name: 'Trocar imagem da página' })).toBeVisible();
      // A imagem criou o post, mas para a pessoa ele ainda não foi salvo.
      expect(gravados(api)).toEqual(['POST /posts', `POST /posts/${NOVO}/imagens`]);
      await expect(situacao(page)).toHaveText('Não salvo');
      await expect(page).toHaveURL(/\/posts\/novo/);
      await page.getByRole('tab', { name: 'Aparência' }).click();
      await page.getByRole('radio', { name: 'Areia' }).click();
      await semRolagemLateral(page);
      await capturarInteira(page, `editor-imagem-aparencia-${largura}-claro`);

      await page.getByRole('button', { name: 'Salvar rascunho' }).click();
      await expect(page.getByText('Rascunho salvo.')).toBeVisible();
      await expect(situacao(page)).toHaveText(/^Salvo às \d{2}:\d{2}$/);
      expect(gravados(api).filter((g) => g === 'POST /posts')).toHaveLength(1);
      await expect(page).toHaveURL(new RegExp(`/posts/${NOVO}$`));
      // A tela é a mesma: a aba aberta não voltou para o começo.
      await expect(page.getByRole('tab', { name: 'Aparência' })).toHaveAttribute('aria-selected', 'true');

      // Outro aparelho: a página abre do zero, só com o que está no servidor.
      await page.reload();
      await page.getByRole('tab', { name: 'Aparência' }).click();
      await expect(page.getByRole('radio', { name: 'Areia' })).toHaveAttribute('aria-checked', 'true');
      await page.getByRole('tab', { name: /^Página 1/ }).click();
      await expect(page.getByRole('button', { name: 'Trocar imagem da página' })).toBeVisible();

      await page.getByRole('button', { name: 'Baixar imagens' }).click();
      const folha = page.getByRole('dialog', { name: 'Baixar imagens' });
      await folha.getByRole('radio', { name: 'Os três' }).click();
      await expect(folha.getByText(/uma pasta por formato/)).toBeVisible();
      await capturar(page, `baixar-${largura}-claro`);
      const [arquivo] = await Promise.all([page.waitForEvent('download'), folha.getByRole('button', { name: 'Baixar', exact: true }).click()]);
      expect(arquivo.suggestedFilename()).toMatch(/^[a-z0-9-]+\.zip$/);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('já tenho o texto: a imagem que não subiu avisa, fica na página com Tentar de novo e não some com o envio seguinte', async ({ page }) => {
      let envios = 0;
      const api = await abrir(page, { largura, posts: [], rotas: {
        'POST /posts/{id}/imagens': (_p, route) => (++envios === 1 ? json(route, { message: 'Não foi possível guardar a imagem.', codigo: 'IMAGEM_INVALIDA' }, 422) : json(route, { id: IMAGEM })),
      } });
      await page.getByRole('button', { name: 'Novo post', exact: true }).click();
      await page.getByRole('button', { name: /^Já tenho o texto/ }).click();
      const folha = page.getByRole('dialog', { name: 'Já tenho o texto' });
      await folha.getByLabel('Seu texto').fill('Um\n\nDois\n\nTrês');
      const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher imagens' }).click()]);
      await seletor.setFiles(['a', 'b'].map((n) => ({ name: `${n}-ficticia.png`, mimeType: 'image/png', buffer: PNG })));
      await expect(folha.getByRole('button', { name: 'Tirar a imagem 2' })).toBeVisible();
      await folha.getByRole('button', { name: /^Montar as páginas/ }).click();
      await page.getByRole('dialog', { name: 'Conferir' }).getByRole('button', { name: 'Abrir no editor' }).click();

      await expect(page.getByText('A imagem da página 2 não subiu. Tente de novo na página.')).toBeVisible();
      await expect.poll(() => envios).toBe(2);
      await expect(page.getByText('Não foi possível guardar a imagem.')).toBeVisible();
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect.poll(() => envios).toBe(3);
      await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
      await page.getByRole('button', { name: /^Salvar/ }).click();
      await expect.poll(() => gravados(api).at(-1)).toBe(`PUT /posts/${NOVO}`);
      expect(api.servidor.guardados()[0].documento.paginas.map((p) => [p.fundo, p.imagemId])).toEqual([['LISO', null], ['IMAGEM', IMAGEM], ['IMAGEM', IMAGEM]]);
    });

    test('já tenho o texto: cola, confere, troca a ordem e abre no editor com a imagem na página', async ({ page }) => {
      const api = await abrir(page, { largura, posts: [] });
      await page.getByRole('button', { name: 'Novo post' }).click();
      await page.getByRole('button', { name: /^Já tenho o texto/ }).click();
      const folha = page.getByRole('dialog', { name: 'Já tenho o texto' });
      const montar = folha.getByRole('button', { name: /^Montar as páginas/ });
      await expect(montar).toBeDisabled();
      await folha.getByLabel('Seu texto').fill('Sem registro, você treina no escuro\n\nAnote na hora\nCarga e repetições.\n\nO que anotar\n- Carga\n- Repetições\n\nSalve para o próximo treino\n\nLegenda: Anote hoje.\n#treino #rotina');
      await expect(folha.getByText('Vai dar 4 páginas.')).toBeVisible();
      // Sem o Over não há o que ajustar.
      await expect(folha.getByRole('button', { name: /^Ajustar com o/ })).toHaveCount(0);
      const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher imagens' }).click()]);
      await seletor.setFiles({ name: 'foto-ficticia.png', mimeType: 'image/png', buffer: PNG });
      await expect(folha.getByRole('button', { name: 'Tirar a imagem 1' })).toBeVisible();
      await capturar(page, `texto-pronto-colar-${largura}`);
      await montar.click();
      const conferir = page.getByRole('dialog', { name: 'Conferir' });
      const paginas = conferir.getByRole('list', { name: 'Páginas do post' }).getByRole('listitem');
      await expect(paginas).toHaveCount(4);
      await expect(paginas.nth(1)).toContainText('2. Texto com imagem');
      await expect(conferir.getByRole('radio', { name: 'Manchete' })).toBeChecked();
      await capturar(page, `texto-pronto-conferir-${largura}`);
      await conferir.getByRole('button', { name: 'Descer a página 2' }).click();
      await expect(paginas.nth(2)).toContainText('3. Texto com imagem');
      // Voltar guarda o texto e as imagens.
      await conferir.getByRole('button', { name: 'Voltar ao texto' }).click();
      await expect(folha.getByLabel('Seu texto')).toHaveValue(/Sem registro/);
      await expect(folha.getByTestId('area-de-envio-grade')).not.toBeFocused();
      await montar.click();
      await conferir.getByRole('button', { name: 'Abrir no editor' }).click();
      await expect(conferir).toBeHidden();
      await expect(page.getByRole('button', { name: /^Página \d de 4/ })).toHaveCount(4);
      await expect.poll(() => gravados(api)).toEqual(['POST /posts', `POST /posts/${NOVO}/imagens`]);
      await capturar(page, `texto-pronto-editor-${largura}`);
      await page.getByRole('button', { name: /^Salvar/ }).click();
      await expect.poll(() => gravados(api).at(-1)).toBe(`PUT /posts/${NOVO}`);
      const { titulo, legenda, documento } = api.servidor.guardados()[0];
      expect([titulo, legenda, documento.estilo, documento.hashtags]).toEqual(['Sem registro, você treina no escuro', 'Anote hoje.', 'MANCHETE', ['treino', 'rotina']]);
      expect(documento.paginas.map((p) => [p.tipo, p.fundo, p.imagemId])).toEqual([
        ['CAPA', 'LISO', null], ['TEXTO', 'IMAGEM', IMAGEM], ['LISTA', 'LISO', null], ['CHAMADA_FINAL', 'DESTAQUE', null]]);
      await semRolagemLateral(page);
      // Um voltar só: a folha que abriu com a tela não deixa nada para trás.
      await page.goBack();
      await naLista(page);
    });

    test('já tenho o texto: ajustar com o Over mostra o antes e o depois, só troca se usar e a falha mantém o texto', async ({ page }) => {
      const MEU = 'anote o treino\n\nassim voce sabe o que fez';
      const AJUSTADO = 'Anote o treino\n---\nAssim você sabe o que fez';
      const pedidos: { chave: string; texto: string }[] = [];
      let soltar = () => {};
      const espera = new Promise<void>((r) => { soltar = r; });
      const api = await abrir(page, { largura, posts: [], over: true, rotas: {
        'POST /posts/ajuste': async (p, route) => {
          pedidos.push(p.corpo as { chave: string; texto: string });
          if (pedidos.length === 1) return json(route, { message: 'A IA não conseguiu escrever agora. Nada foi cobrado.', codigo: 'POST_IA_FALHOU' }, 502);
          await espera;
          return json(route, { texto: AJUSTADO, creditos: 3 });
        },
      } });
      if (largura !== 390) await page.setViewportSize({ width: 1366, height: 800 });
      await page.getByRole('button', { name: 'Novo post' }).click();
      await page.getByRole('button', { name: /^Já tenho o texto/ }).click();
      const folha = page.getByRole('dialog', { name: 'Já tenho o texto' });
      const campo = folha.getByLabel('Seu texto');
      const ajustar = folha.getByRole('button', { name: /^Ajustar com o Over/ });
      await campo.fill(MEU);
      await expect(folha.getByText('Previsto: de 2 a 4 créditos')).toBeVisible();

      await ajustar.click();
      await expect(folha.getByText('A IA não conseguiu escrever agora. Nada foi cobrado. O seu texto continua como estava.')).toBeVisible();
      await expect(campo).toHaveValue(MEU);

      // Dois toques, um pedido; enquanto ele não volta, o texto e o "Montar" esperam.
      await ajustar.dblclick();
      await expect(folha.getByText(/está ajustando o texto/)).toBeVisible();
      await expect(campo).not.toBeEditable();
      await expect(folha.getByRole('button', { name: /^Montar as páginas/ })).toBeDisabled();
      await capturar(page, `texto-pronto-ajustando-${largura}`);
      soltar();
      const comparar = page.getByRole('dialog', { name: 'Antes e depois' });
      await expect(comparar.getByRole('group', { name: 'Seu texto' })).toContainText('assim voce sabe');
      await expect(comparar.getByRole('group', { name: 'Texto ajustado' })).toContainText('Assim você sabe');
      await expect(comparar.getByText(/Gastou 3 créditos/)).toBeVisible();
      expect(pedidos).toHaveLength(2);
      // Repetir o mesmo texto repete a chave: quem já pagou não paga de novo.
      expect(pedidos[1].chave).toBe(pedidos[0].chave);
      await capturar(page, `texto-pronto-antes-depois-${largura}`);
      await semRolagemLateral(page);

      await comparar.getByRole('button', { name: 'Ficar com o meu' }).click();
      await expect(campo).toHaveValue(MEU);
      await ajustar.click();
      await comparar.getByRole('button', { name: 'Usar o ajustado' }).click();
      await expect(campo).toHaveValue(AJUSTADO);
      await expect(folha.getByText('Vai dar 2 páginas.')).toBeVisible();
      expect(gravados(api)).toEqual(['POST /posts/ajuste', 'POST /posts/ajuste', 'POST /posts/ajuste']);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('do zero: páginas, desfazer, texto longo avisa o corte e baixar salva antes', async ({ page }) => {
      const api = await abrir(page, { largura, posts: [] });
      await expect(page.getByText(/^Nenhum post ainda/)).toBeVisible();
      await capturarInteira(page, `lista-vazia-${largura}-claro`, 1300);
      await comecarEmBranco(page);
      const titulo = page.getByLabel('Título da página');
      // Página em branco não é erro: nada para conferir até mexer nela.
      await expect(page.getByRole('button', { name: 'Página 1 de 1, aberta', exact: true })).toBeVisible();
      await expect(page.getByText(/^Confira a página/)).toHaveCount(0);
      await capturarInteira(page, `editor-novo-${largura}-claro`, 1300);
      await titulo.fill('Primeira');
      await page.getByRole('button', { name: 'Duplicar página' }).click();
      await titulo.fill('Segunda');
      await page.getByRole('button', { name: 'Mover página para antes' }).click();
      await page.getByRole('button', { name: 'Adicionar página' }).click();
      const paginas = page.getByRole('list', { name: 'Páginas do post' }).getByRole('listitem');
      await expect(paginas).toHaveCount(3);
      await expect(page.getByRole('button', { name: 'Página 3 de 3, aberta', exact: true })).toBeVisible();
      await titulo.fill('Vai sair');
      await titulo.fill('');
      await expect(page.getByRole('button', { name: 'Página 3 de 3, aberta, com alerta' })).toBeVisible();
      await expect(page.getByText('Confira a página 3')).toBeVisible();
      await page.getByRole('button', { name: 'Apagar página' }).click();
      await expect(paginas).toHaveCount(2);
      await page.getByRole('button', { name: 'Desfazer' }).click();
      await expect(paginas).toHaveCount(3);
      await titulo.fill('Palavra muito comprida para caber '.repeat(4).slice(0, 120));
      await page.getByLabel('Texto da página').fill('Um texto longo de propósito, para conferir o aviso de corte. '.repeat(9).slice(0, 500));
      await expect(page.getByText(/sai cortado em/)).toBeVisible();
      await semRolagemLateral(page);
      await capturarInteira(page, `texto-longo-${largura}-claro`);

      await page.getByRole('button', { name: 'Baixar imagens' }).click();
      const folha = page.getByRole('dialog', { name: 'Baixar imagens' });
      // No Feed este texto cabe: o alerta é só do formato que corta.
      await expect(folha.getByText(/sai cortado/)).toHaveCount(0);
      await folha.getByRole('radio', { name: 'Quadrado 1:1' }).click();
      await expect(folha.getByText(/^Página 3: .*sai cortado em Quadrado/)).toBeVisible();
      await capturar(page, `baixar-com-alerta-${largura}-claro`);
      await Promise.all([page.waitForEvent('download'), folha.getByRole('button', { name: 'Salvar e baixar' }).click()]);
      expect(gravados(api)).toEqual(['POST /posts', `POST /posts/${NOVO}/exportar`]);
      // Baixar guarda o post: ele conta como salvo e ganha o endereço dele.
      await expect(situacao(page)).toHaveText(/^Salvo às/);
      await expect(page).toHaveURL(new RegExp(`/posts/${NOVO}$`));
      expect(api.servidor.guardados()[0].documento.paginas.map((p) => p.titulo.split(' ')[0])).toEqual(['Segunda', 'Primeira', 'Palavra']);
    });

    test('contraste baixo avisa e corrige, a legenda copia e o nome vazio não salva', async ({ page }) => {
      const claro = { ...POST, documento: { ...POST.documento, cores: { fundo: '#FFFFFF', texto: '#DDDDDD', destaque: '#B91C1C' } } };
      await abrir(page, { largura, posts: [claro], caminho: `/treinador/posts/${ID}` });
      await page.getByRole('tab', { name: 'Aparência' }).click();
      await expect(page.getByText('Texto difícil de ler')).toBeVisible();
      await page.getByRole('button', { name: 'Corrigir contraste' }).click();
      await expect(page.getByText('Texto difícil de ler')).toHaveCount(0);
      await page.getByRole('tab', { name: 'Legenda' }).click();
      await page.getByRole('button', { name: 'Copiar legenda' }).click();
      await expect(page.getByText('Legenda copiada.')).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Salve para a próxima semana.');
      await page.getByRole('button', { name: 'Editar nome' }).click();
      const nome = page.getByLabel('Nome do post');
      await nome.fill('Semana mais leve');
      await expect(page.getByRole('heading', { level: 1, name: 'Semana mais leve' })).toBeVisible();
      await page.getByRole('button', { name: 'Concluir' }).click();
      await expect(nome).toHaveCount(0);
      await page.getByRole('button', { name: 'Editar nome' }).click();
      await nome.fill('');
      await expect(page.getByRole('button', { name: 'Salvar rascunho' })).toBeDisabled();
      await expect(page.getByText('Dê um nome ao post para salvar.').filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByText('A prévia é igual à imagem que você baixa.', { exact: false })).toHaveCount(0);
      await capturarInteira(page, `nome-vazio-${largura}-claro`);
    });

    test('entrar e sair sem mudar nada não grava nem pergunta', async ({ page }) => {
      const api = await abrir(page, { largura });
      const voltar = async () => { await page.getByRole('button', { name: 'Voltar', exact: true }).click(); await naLista(page); };
      await comecarEmBranco(page);
      await expect(page.getByRole('heading', { level: 1, name: 'Novo post' })).toBeVisible();
      await voltar();
      await page.getByRole('link', { name: /^Usar a sugestão/ }).first().click();
      await expect(situacao(page)).toHaveText('Não salvo');
      await page.goBack();
      await naLista(page);
      await page.getByRole('link', { name: /^Abrir Semana corrida/ }).click();
      await expect(situacao(page)).toHaveText('Salvo');
      await expect(page.getByRole('button', { name: 'Salvar rascunho' })).toBeDisabled();
      await voltar();
      await expect(page.getByText('1 rascunho guardado na consultoria.')).toBeVisible();
      expect(gravados(api)).toEqual([]);
    });

    test('sair com mudança pergunta: continuar, sair sem salvar e salvar rascunho', async ({ page }) => {
      const api = await abrir(page, { largura, posts: [] });
      await comecarEmBranco(page);
      const titulo = page.getByLabel('Título da página');
      await titulo.fill('Quase pronto');
      await page.goBack();
      await expect(pergunta(page)).toBeVisible();
      await capturar(page, `sair-${largura}-claro`);
      await pergunta(page).getByRole('button', { name: 'Continuar editando' }).click();
      await expect(titulo).toHaveValue('Quase pronto');
      await page.goBack();
      await pergunta(page).getByRole('button', { name: 'Sair sem salvar' }).click();
      await naLista(page);
      expect(gravados(api)).toEqual([]);

      // A guarda fica liberada por 1,5 s depois de uma saída confirmada (`useGuardaDeSaida`): ninguém reabre, digita e sai antes disso.
      await page.waitForTimeout(1600);
      await comecarEmBranco(page);
      await titulo.fill('Este fica');
      if (largura === 390) await page.getByRole('button', { name: 'Voltar', exact: true }).click();
      else await page.getByRole('link', { name: 'Posts' }).first().click();
      await pergunta(page).getByRole('button', { name: 'Salvar rascunho' }).click();
      await naLista(page);
      await expect(page.getByRole('link', { name: /^Abrir Novo post/ })).toBeVisible();
      expect(gravados(api)).toEqual(['POST /posts']);
      // O post já guardado: mudar e desistir não o apaga.
      await page.getByRole('link', { name: /^Abrir Novo post/ }).click();
      await titulo.fill('Desisti desta');
      await expect(situacao(page)).toHaveText('Alterações não salvas');
      await page.goBack();
      await pergunta(page).getByRole('button', { name: 'Sair sem salvar' }).click();
      await naLista(page);
      expect(gravados(api)).toEqual(['POST /posts']);
      expect(api.servidor.guardados()[0].documento.paginas[0].titulo).toBe('Este fica');
    });

    test('sair sem salvar apaga o post que só existia pela imagem, e a lista já vem sem ele', async ({ page }) => {
      const api = await abrir(page, { largura, posts: [] });
      await comecarEmBranco(page);
      await enviarImagem(page);
      await expect(page.getByRole('button', { name: 'Trocar imagem da página' })).toBeVisible();
      expect(api.servidor.guardados()).toHaveLength(1);
      await page.getByRole('button', { name: 'Voltar', exact: true }).click();
      await pergunta(page).getByRole('button', { name: 'Sair sem salvar' }).click();
      await naLista(page);
      await expect(page.getByText(/^Nenhum post ainda/)).toBeVisible();
      await expect(page.getByRole('link', { name: /^Abrir/ })).toHaveCount(0);
      expect(gravados(api)).toEqual(['POST /posts', `POST /posts/${NOVO}/imagens`, `DELETE /posts/${NOVO}`]);
    });

    test('clique duplo em Salvar cria um post só', async ({ page }) => {
      const api = await abrir(page, { largura, posts: [] });
      await comecarEmBranco(page);
      await page.getByRole('button', { name: 'Salvar rascunho' }).dblclick();
      await expect(page).toHaveURL(new RegExp(`/posts/${NOVO}$`));
      expect(gravados(api)).toEqual(['POST /posts']);
      // Voltar sai direto para a lista: o endereço foi trocado, não empilhado.
      await page.goBack();
      await naLista(page);
      await expect(page.getByText('1 rascunho guardado na consultoria.')).toBeVisible();
    });

    test('o salvar que falha diz o que houve, guarda o digitado e tenta de novo', async ({ page }) => {
      await abrir(page, { largura, posts: [], rotas: { 'POST /posts': erroApi(409, 'A consultoria já tem 100 posts. Exclua um para criar outro.', 'POSTS_LIMITE') } });
      await comecarEmBranco(page);
      await page.getByLabel('Título da página').fill('Não coube');
      await page.getByRole('button', { name: 'Salvar rascunho' }).click();
      await expect(page.getByText('A consultoria já tem 100 posts.', { exact: false })).toBeInViewport();
      await expect(situacao(page)).toHaveText('Falha ao salvar');
      await expect(page.getByLabel('Título da página')).toHaveValue('Não coube');
      await expect(page.getByRole('button', { name: 'Salvar rascunho' })).toBeEnabled();
      await capturar(page, `salvar-falhou-${largura}-claro`);
    });

    test('outro aparelho salvou antes: nada se perde, a pessoa escolhe', async ({ page }) => {
      const api = await abrir(page, { largura, caminho: `/treinador/posts/${ID}` });
      await page.getByLabel('Título da página').fill('A minha versão');
      api.servidor.trocar({ ...POST, versao: 4, legenda: 'De outro aparelho' });
      await page.getByRole('button', { name: 'Salvar rascunho' }).click();
      await expect(page.getByText('Este post mudou em outro aparelho')).toBeInViewport();
      await expect(page.getByLabel('Título da página')).toHaveValue('A minha versão');
      await capturar(page, `conflito-${largura}-claro`);
      await page.getByRole('button', { name: 'Manter a minha' }).click();
      await expect(page.getByText('Rascunho salvo.')).toBeVisible();
      if (largura === 390) await page.getByRole('button', { name: 'Voltar', exact: true }).click();
      else await page.getByRole('link', { name: 'Posts' }).first().click();
      await expect(page.getByRole('heading', { level: 1, name: 'Posts' })).toBeVisible();
      expect(api.servidor.guardados()[0].documento.paginas[0].titulo).toBe('A minha versão');
    });

    test('erro da API: a lista e o download dizem o que houve e deixam tentar de novo', async ({ page }) => {
      let falhar = true;
      await abrir(page, { largura, rotas: {
        'GET /posts': (_p, route) => (falhar ? json(route, { message: 'Não foi possível carregar agora.' }, 500) : json(route, [])),
        'POST /posts/{id}/exportar': (_p, route) => (falhar ? json(route, { message: 'Não foi possível montar as imagens.', codigo: 'IMAGEM_INVALIDA' }, 422) : route.fulfill({ status: 200, contentType: 'application/zip', body: Buffer.from('PK') })),
      } });
      await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
      await expect(page.getByRole('list', { name: 'Sugestões' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Novo post' })).toBeVisible();
      falhar = false;
      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(page.getByText(/^Nenhum post ainda/)).toBeVisible();

      falhar = true;
      await page.goto(`/treinador/posts/${ID}`);
      await page.getByRole('button', { name: 'Baixar imagens' }).click();
      const folha = page.getByRole('dialog', { name: 'Baixar imagens' });
      await folha.getByRole('button', { name: 'Baixar', exact: true }).click();
      await expect(folha.getByText('Não foi possível montar as imagens.')).toBeVisible();
      await capturar(page, `baixar-erro-${largura}-claro`);
      falhar = false;
      await Promise.all([page.waitForEvent('download'), folha.getByRole('button', { name: 'Baixar', exact: true }).click()]);
    });

    test('exclui com confirmação', async ({ page }) => {
      await abrir(page, { largura });
      await page.getByRole('button', { name: 'Mais ações de Semana corrida' }).click();
      await page.getByRole('dialog', { name: 'Semana corrida' }).getByRole('button', { name: 'Excluir post' }).click();
      const confirmar = page.getByRole('alertdialog', { name: 'Excluir este post?' });
      await expect(confirmar).toBeVisible();
      await confirmar.getByRole('button', { name: 'Excluir post' }).click();
      await expect(page.getByText(/^Nenhum post ainda/)).toBeVisible();
    });

    test('criar com o Over: do tema às páginas prontas, sem perder nada ao sair, e só baixa depois de conferir', async ({ page }) => {
      // A conta do Forte é o triplo e só chega quando o teste solta.
      let soltar = () => {};
      const esperaDoForte = new Promise<void>((r) => { soltar = r; });
      const api = await abrir(page, { largura, over: true, posts: [], rotas: {
        'GET /posts/geracao/consumo': async (p, route) => {
          const n = Number(p.busca.get('paginas'));
          const forca = p.busca.get('forca') ?? 'EQUILIBRADO';
          if (forca === 'FORTE') await esperaDoForte;
          const peso = forca === 'FORTE' ? 3 : 1;
          return json(route, { minimo: 2 * n * peso, maximo: 4 * n * peso, disponivel: 40, forca });
        },
      } });
      await page.getByRole('button', { name: 'Novo post' }).click();
      const escolha = page.getByRole('dialog', { name: 'Novo post' });
      await expect(escolha.getByRole('button', { name: /^Em branco/ })).toBeVisible();
      await capturar(page, `novo-escolha-${largura}-claro`);
      await escolha.getByRole('button', { name: /^Criar com o Over/ }).click();
      const folha = pedido(page);
      await expect(folha.getByText('Previsto: de 12 a 24 créditos')).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Gerar post' })).toBeDisabled();
      await folha.getByLabel('Tema ou ideia').fill('Vagas de janeiro. Para quem parou.');
      await folha.getByRole('radio', { name: 'Quadrado 1:1' }).click();
      await folha.getByRole('radio', { name: 'Impacto' }).click();
      await folha.getByRole('radio', { name: 'Forte' }).click();
      // A faixa da força anterior não vale enquanto a nova não chega.
      await expect(folha.getByRole('button', { name: 'Gerar post' })).toBeDisabled();
      await expect(folha.getByText('Previsto: de 12 a 24 créditos')).toHaveCount(0);
      soltar();
      await expect(folha.getByText('Previsto: de 36 a 72 créditos')).toBeVisible();
      await folha.getByRole('button', { name: /^Objetivo e público/ }).click();
      await folha.getByLabel('Objetivo (opcional)').fill('Divulgar vagas');
      await folha.getByLabel('Público (opcional)').fill('Quem ainda não é aluno');
      expect(gravados(api)).toEqual([]);
      await folha.getByRole('button', { name: 'Gerar post' }).click();

      // Uma página por vez, sem botão que o servidor recusaria.
      const paginas = page.getByRole('list', { name: 'Páginas do post' });
      await expect(page.getByRole('heading', { name: 'Escrevendo a página 1 de 6' })).toBeVisible();
      await expect(page.getByRole('heading', { level: 1, name: 'Vagas de janeiro' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Baixar|Salvar|Criar com|Editar nome/ })).toHaveCount(0);
      expect(gravados(api)).toEqual(['POST /posts', `POST /posts/${NOVO}/gerar`]);
      expect(api.pedidos.find((p) => p.caminho.endsWith('/gerar'))!.corpo).toMatchObject({ versao: 0, ideia: 'Vagas de janeiro. Para quem parou.', objetivo: 'Divulgar vagas', publico: 'Quem ainda não é aluno', paginas: 6, forca: 'FORTE' });
      expect(api.servidor.guardados()[0]).toMatchObject({ titulo: 'Vagas de janeiro', documento: { formato: 'QUADRADO', estilo: 'IMPACTO' } });
      api.servidor.andar((p) => comPaginas(p, 2));
      await expect(page.getByRole('heading', { name: 'Escrevendo a página 3 de 6' })).toBeVisible();
      await expect(paginas.getByRole('listitem', { name: 'Página 2 de 6, pronta' })).toBeVisible();
      await expect(paginas.getByRole('listitem', { name: 'Página 3 de 6, sendo escrita' })).toBeVisible();
      await semRolagemLateral(page);
      await capturarInteira(page, `over-escrevendo-${largura}-claro`, 1300);

      // Sair não pergunta e não perde; ao voltar, segue de onde está.
      await expect(page).toHaveURL(new RegExp(`/posts/${NOVO}$`));
      await page.getByRole('button', { name: 'Voltar', exact: true }).click();
      await naLista(page);
      await expect(pergunta(page)).toHaveCount(0);
      api.servidor.andar((p) => comPaginas(p, 4));
      await page.getByRole('link', { name: /^Abrir Vagas de janeiro/ }).click();
      await expect(page.getByRole('heading', { name: 'Escrevendo a página 5 de 6' })).toBeVisible();
      api.servidor.andar(pronto);
      await expect(page.getByText('Post pronto, com 6 páginas. Gastou 12 créditos.')).toBeVisible();
      await expect(situacao(page)).toHaveText(/^Salvo/);
      await expect(page.getByLabel('Título da página')).toHaveValue('Voltar a treinar sem complicar');

      // Texto da IA: a legenda não copia e baixar passa pela conferência.
      await expect(page.getByText('Há 1 número sem fonte: edite ou tire antes de baixar.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Página 2 de 6, com alerta' })).toBeVisible();
      await capturarInteira(page, `over-pronto-${largura}-claro`);
      await page.getByRole('tab', { name: 'Legenda' }).click();
      await expect(page.getByRole('button', { name: 'Copiar legenda' })).toBeDisabled();
      await page.getByRole('button', { name: 'Baixar imagens' }).click();
      const conferir = page.getByRole('dialog', { name: 'Confira o texto' });
      await expect(conferir.getByText('Sem fonte: “73%”.')).toBeVisible();
      await expect(conferir.getByRole('button', { name: 'Conferi o texto' })).toBeDisabled();
      await capturar(page, `over-conferir-${largura}-claro`);
      await conferir.getByRole('button', { name: 'Editar página 2' }).click();
      await expect(page.getByText('Item 2: “73%” é um número sem fonte.', { exact: false })).toBeVisible();
      await capturarInteira(page, `over-numero-na-pagina-${largura}-claro`);
      await page.getByLabel('Itens da lista, 2', { exact: true }).fill('Parar no primeiro mês');
      await expect(page.getByText(/número sem fonte/)).toHaveCount(0);

      await page.getByRole('button', { name: 'Conferir texto' }).click();
      await expect(conferir.getByText('Parar no primeiro mês')).toBeVisible();
      await expect(conferir.getByText('Realidade', { exact: true })).toBeVisible();
      await conferir.getByRole('button', { name: 'Conferi o texto' }).click();
      const baixar = page.getByRole('dialog', { name: 'Baixar imagens' });
      await Promise.all([page.waitForEvent('download'), baixar.getByRole('button', { name: 'Baixar', exact: true }).click()]);
      expect(gravados(api).slice(2)).toEqual([`PUT /posts/${NOVO}`, `POST /posts/${NOVO}/revisao`, `POST /posts/${NOVO}/exportar`]);
      await expect(page.getByText('Confira o texto do Over')).toHaveCount(0);
      await page.getByRole('tab', { name: 'Legenda' }).click();
      await expect(page.getByRole('button', { name: 'Copiar legenda' })).toBeEnabled();
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('sem ideia: três perguntas sem custo montam o tema, e quem escreve por cima fica com o seu', async ({ page }) => {
      const api = await abrir(page, { largura, over: true, posts: [], caminho: '/treinador/posts/novo?over=1' });
      const folha = pedido(page);
      await folha.getByRole('button', { name: /^Sem ideia/ }).click();
      await folha.getByRole('radio', { name: 'Rotina de treino' }).click();
      await folha.getByRole('radio', { name: 'Erros comuns' }).click();
      await folha.getByRole('radio', { name: 'Quem está começando' }).click();
      const campo = folha.getByLabel('Tema ou ideia');
      await expect(campo).toHaveValue('Erros comuns sobre rotina de treino, para quem está começando.');
      await semRolagemLateral(page);
      await capturar(page, `over-sem-ideia-${largura}-claro`);
      await campo.fill('Outra coisa');
      await expect(folha.getByRole('button', { name: /^Sem ideia/ })).toHaveCount(0);
      // Desistir não deixa nada para trás.
      await page.keyboard.press('Escape');
      await expect(folha).toHaveCount(0);
      await page.getByRole('button', { name: 'Voltar', exact: true }).click();
      await naLista(page);
      expect(gravados(api)).toEqual([]);
    });

    test('o pedido que não passa: erro no campo, mesma chave ao repetir, e sair sem salvar apaga o post', async ({ page }) => {
      let tentativas = 0;
      const api = await abrir(page, { largura, over: true, posts: [], caminho: '/treinador/posts/novo?over=1', rotas: {
        'POST /posts/{id}/gerar': (_p, route) => {
          tentativas += 1;
          const { status, corpo } = tentativas === 1 ? erroApi(500, 'Não foi possível pedir agora.') : erroApi(422, 'Confira o pedido.', 'POST_PEDIDO_INVALIDO', [{ field: 'objetivo', message: 'Tire o nome de aluno.' }]);
          return json(route, corpo, status);
        },
      } });
      const folha = pedido(page);
      await folha.getByLabel('Tema ou ideia').fill('Bastidores da consultoria');
      await folha.getByRole('button', { name: 'Gerar post' }).click();
      await expect.poll(() => tentativas).toBe(1);
      await expect(folha.getByRole('button', { name: 'Gerar post' })).toBeEnabled();
      await folha.getByRole('button', { name: 'Gerar post' }).click();
      await expect(folha.getByText('Tire o nome de aluno.')).toBeInViewport();
      await expect(folha.getByLabel('Objetivo (opcional)')).toBeFocused();
      await capturar(page, `over-pedido-invalido-${largura}-claro`);
      const chaves = api.pedidos.filter((p) => p.caminho.endsWith('/gerar')).map((p) => (p.corpo as { chave: string }).chave);
      expect(chaves).toHaveLength(2);
      expect(new Set(chaves).size).toBe(1);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Voltar', exact: true }).click();
      await pergunta(page).getByRole('button', { name: 'Sair sem salvar' }).click();
      await naLista(page);
      expect(api.servidor.guardados()).toEqual([]);
    });

    test('o pedido segue a prévia: ideia, páginas, força, o gasto previsto e Gerar', async ({ page }) => {
      for (const tema of ['CLARO', 'ESCURO'] as const) {
        await abrir(page, { largura, tema, over: true, posts: [], caminho: '/treinador/posts/novo?over=1', rotas: {
          'GET /posts/geracao/consumo': (p, route) => json(route, { minimo: 22, maximo: 79, disponivel: 1240, forca: p.busca.get('forca') ?? 'EQUILIBRADO' }),
        } });
        const folha = pedido(page);
        await folha.getByLabel('Tema ou ideia').fill('Como voltar a treinar depois das festas');
        const pecas = [folha.getByLabel('Tema ou ideia'), folha.getByRole('button', { name: 'Páginas: 6. Escolher.' }), folha.getByRole('radio', { name: 'Equilibrado' }), folha.getByText('Muda só neste post.'),
          folha.getByText('Previsto: de 22 a 79 créditos'), folha.getByText('Você tem 1.240. Só cobra o que usar'), folha.getByRole('button', { name: 'Gerar post' })];
        for (const peca of pecas) await expect(peca).toBeInViewport();
        const alturas = await Promise.all(pecas.map(async (x) => (await x.boundingBox())!.y));
        // Previsto e Gerar dividem o rodapé: lado a lado no PC, um embaixo do outro no celular.
        expect(alturas.slice(0, 6)).toEqual([...alturas.slice(0, 6)].sort((a, b) => a - b));
        await semRolagemLateral(page);
        const daCaptura = largura < 768 ? largura : 1366;
        await page.setViewportSize({ width: daCaptura, height: 900 });
        await capturar(page, `item14-post-${daCaptura}-${tema}`);
      }
    });

    test('sem créditos: avisa antes de pedir e aceita um pedido menor', async ({ page }) => {
      await abrir(page, { largura, over: true, caminho: `/treinador/posts/${ID}`, rotas: {
        'GET /posts/geracao/consumo': (p, route) => json(route, { minimo: 2 * Number(p.busca.get('paginas')), maximo: 40, disponivel: 4, forca: p.busca.get('forca') ?? 'EQUILIBRADO' }),
      } });
      await page.getByRole('button', { name: 'Criar com o Over' }).click();
      const folha = pedido(page);
      await expect(folha.getByText('Este post já tem texto.', { exact: false })).toBeVisible();
      await folha.getByLabel('Tema ou ideia').fill('Bastidores');
      await expect(folha.getByText('Previsto: de 6 a 40 créditos')).toBeVisible();
      await expect(folha.getByText('Os créditos não dão para o Equilibrado. Escolha uma força menor ou peça menos páginas.').first()).toBeVisible();
      // Nada troca sozinho: a escolhida continua marcada.
      await expect(folha.getByRole('radio', { name: 'Equilibrado' })).toBeChecked();
      await expect(folha.getByRole('button', { name: 'Gerar post' })).toBeDisabled();
      await capturar(page, `over-sem-creditos-${largura}-claro`);
      await folha.getByRole('button', { name: /^Páginas: / }).click();
      await page.getByRole('option', { name: '2', exact: true }).or(page.getByRole('radio', { name: '2', exact: true })).click();
      await expect(folha.getByRole('button', { name: 'Gerar post' })).toBeEnabled();
    });

    test('falhou: vale o documento do servidor; recusado: a ideia volta para mudar', async ({ page }) => {
      const api = await abrir(page, { largura, over: true, caminho: `/treinador/posts/${ID}` });
      const pedir = async () => { await pedido(page).getByRole('button', { name: 'Gerar post' }).click(); await expect(page.getByRole('heading', { name: /^Escrevendo a página 1/ })).toBeVisible(); };
      await page.getByRole('button', { name: 'Criar com o Over' }).click();
      await pedido(page).getByLabel('Tema ou ideia').fill('Bastidores');
      await pedir();
      api.servidor.andar((p) => comPaginas(p, 2));
      await expect(page.getByRole('heading', { name: 'Escrevendo a página 3 de 3' })).toBeVisible();
      const acabou = (fim: 'FALHOU' | 'RECUSADA', mensagem: string) => (p: Post): Post => ({ ...POST, versao: p.versao + 1, geracao: { ...p.geracao!, situacao: fim, prontas: 0, codigo: 'X', mensagem } });
      api.servidor.andar(acabou('FALHOU', 'O texto não ficou pronto. Nenhum crédito foi gasto.'));
      await expect(page.getByText('O Over não terminou de escrever o post')).toBeVisible();
      await expect(page.getByText('Nenhum crédito foi gasto.', { exact: false })).toBeVisible();
      // O servidor devolveu o post ao que era: nada das duas páginas que chegaram.
      await expect(page.getByLabel('Título da página')).toHaveValue('Semana corrida? Organize assim');
      await expect(page.getByRole('list', { name: 'Páginas do post' }).getByRole('listitem')).toHaveCount(3);
      await expect(situacao(page)).toHaveText(/^Salvo/);
      await expect(page.getByText('Confira o texto do Over')).toHaveCount(0);
      await capturarInteira(page, `over-falhou-${largura}-claro`, 1300);

      await page.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(pedido(page).getByLabel('Tema ou ideia')).toHaveValue('Bastidores');
      await pedir();
      api.servidor.andar(acabou('RECUSADA', 'Este tema fica com um profissional. Nenhum crédito foi gasto.'));
      await expect(page.getByText('O Over não escreve sobre isso')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Mudar a ideia' })).toBeVisible();
      await capturarInteira(page, `over-recusado-${largura}-claro`, 1300);
      await page.getByRole('button', { name: 'Fechar aviso' }).click();
      await expect(page.getByText('O Over não escreve sobre isso')).toHaveCount(0);
      // A versão veio da leitura: salvar depois da falha não conflita.
      await page.getByLabel('Título da página').fill('Eu mesmo escrevo');
      await page.getByRole('button', { name: 'Salvar rascunho' }).click();
      await expect(page.getByText('Rascunho salvo.')).toBeVisible();
    });

    test('refazer uma página: consumo antes, as outras continuam editáveis e dá para desfazer', async ({ page }) => {
      const api = await abrir(page, { largura, over: true, posts: [{ ...DO_OVER, alertas: [], revisadoEm: '2026-12-23T12:00:00Z' }], caminho: `/treinador/posts/${ID}` });
      await page.getByRole('button', { name: 'Página 2 de 6' }).click();
      await page.getByRole('button', { name: 'Refazer página' }).click();
      const painel = page.getByRole('alertdialog', { name: 'Refazer a página 2?' });
      await expect(painel.getByText('Previsto: de 2 a 4 créditos')).toBeVisible();
      await painel.getByRole('radio', { name: 'Rápido' }).click();
      await expect(painel.getByRole('radio', { name: 'Rápido' })).toBeChecked();
      await capturar(page, `over-refazer-${largura}-claro`);
      await painel.getByRole('button', { name: 'Refazer página' }).click();
      await expect.poll(() => api.pedidos.find((p) => p.caminho.endsWith('/refazer'))?.corpo).toMatchObject({ forca: 'RAPIDO' });
      await expect(page.getByText('O Over está refazendo esta página.', { exact: false })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Baixar imagens' })).toBeDisabled();
      await expect(page.getByRole('button', { name: /^Apagar página/ })).toBeDisabled();
      await capturarInteira(page, `over-refazendo-${largura}-claro`, 1300);

      await page.getByRole('button', { name: 'Página 1 de 6' }).click();
      await page.getByLabel('Título da página').fill('Mudei enquanto ele escrevia');
      api.servidor.andar((p) => ({
        ...p, versao: p.versao + 1, revisadoEm: null, geracao: { ...p.geracao!, situacao: 'CONCLUIDA', prontas: 1, creditos: 1 },
        documento: { ...p.documento, paginas: p.documento.paginas.map((x, i) => (i === 1 ? { ...x, titulo: 'Outro título', itens: ['Item novo'] } : x)) },
      }));
      await expect(page.getByText('Página 2 refeita. Gastou 1 crédito.')).toBeVisible();
      await expect(page.getByLabel('Título da página')).toHaveValue('Mudei enquanto ele escrevia');
      await expect(page.getByText('Confira o texto do Over')).toBeVisible();
      await page.getByRole('button', { name: 'Desfazer' }).click();
      await page.getByRole('button', { name: 'Página 2 de 6' }).click();
      await expect(page.getByLabel('Título da página')).toHaveValue('O que atrapalha');
      await page.getByRole('button', { name: 'Salvar rascunho' }).click();
      await expect(page.getByText('Rascunho salvo.')).toBeVisible();
      expect(api.servidor.guardados()[0].documento.paginas.slice(0, 2).map((p) => p.titulo)).toEqual(['Mudei enquanto ele escrevia', 'O que atrapalha']);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('outro aparelho já pediu ao Over: acompanha em vez de brigar', async ({ page }) => {
      const api = await abrir(page, { largura, over: true, caminho: `/treinador/posts/${ID}` });
      await page.getByLabel('Título da página').fill('Mudei aqui');
      api.servidor.andar((p) => ({ ...p, geracao: GERANDO }));
      await page.getByRole('button', { name: 'Salvar rascunho' }).click();
      await expect(page.getByText('O Over já está escrevendo este post')).toBeVisible();
      await page.getByRole('button', { name: 'Acompanhar' }).click();
      await expect(page.getByRole('heading', { name: 'Escrevendo a página 1 de 6' })).toBeVisible();
    });

    test('Over fora do ar: explica e o editor segue funcionando', async ({ page }) => {
      await abrir(page, { largura, over: true, caminho: `/treinador/posts/${ID}`, rotas: { 'GET /posts/geracao/consumo': erroApi(503, 'O assistente não está disponível.', 'AGENTE_INDISPONIVEL') } });
      await page.getByRole('button', { name: 'Criar com o Over' }).click();
      const folha = pedido(page);
      await expect(folha.getByText('Você pode escrever, ajustar e baixar o post normalmente sem ele.')).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Gerar post' })).toBeDisabled();
      await page.keyboard.press('Escape');
      await page.getByLabel('Título da página').fill('Sem IA');
      await page.getByRole('button', { name: 'Salvar rascunho' }).click();
      await expect(page.getByText('Rascunho salvo.')).toBeVisible();
    });

    test('estilo, tipo da página, lista e colunas: a prévia acompanha e o que o tipo não usa fica guardado', async ({ page }) => {
      const api = await abrir(page, { largura, posts: [] });
      await comecarEmBranco(page);
      await page.getByRole('tab', { name: 'Aparência' }).click();
      const estilos = page.getByRole('radiogroup', { name: 'Estilo' });
      await expect(estilos.getByRole('radio')).toHaveCount(7);
      await expect(estilos.getByRole('radio', { name: 'Minimalista' })).toHaveAttribute('aria-checked', 'true');
      await capturarInteira(page, `estilos-em-branco-${largura}-claro`, 2000);
      await estilos.getByRole('radio', { name: 'Impacto' }).click();
      await expect(estilos.getByRole('radio', { name: 'Impacto' })).toHaveAttribute('aria-checked', 'true');
      // A letra dos títulos vem com o estilo; a que a pessoa escolhe fica.
      await expect(page.getByRole('button', { name: /^Letra dos títulos: Bloco/ })).toBeVisible();
      await page.getByRole('radio', { name: 'Pequena' }).click();

      await page.getByRole('tab', { name: /^Página 1/ }).click();
      await page.getByLabel('Texto da página').fill('Este fica guardado');
      await escolherTipo(page, 'Lista');
      await expect(page.getByLabel('Texto da página')).toHaveCount(0);
      await page.getByLabel('Título da página').fill('Antes da semana');
      await expect(page.getByText('A lista está vazia. Escreva pelo menos um item.')).toBeVisible();
      await page.getByLabel('Itens da lista, 1', { exact: true }).fill('Separe a roupa');
      await page.keyboard.press('Enter');
      await expect(page.getByLabel('Itens da lista, 2', { exact: true })).toBeFocused();
      await page.keyboard.type('Escolha os horários');
      await page.getByRole('button', { name: 'Adicionar item em Itens da lista' }).click();
      await page.getByLabel('Itens da lista, 3', { exact: true }).fill('Vai sair');
      await page.getByRole('button', { name: 'Remover item 3' }).click();
      await expect(page.getByLabel('Itens da lista, 2', { exact: true })).toBeFocused();
      await expect(page.getByText(/^Confira a página/)).toHaveCount(0);
      await expect(previa(page).first()).toHaveAccessibleName(/Antes da semana\. Separe a roupa\. Escolha os horários/);
      await semRolagemLateral(page);
      await capturarInteira(page, `lista-de-itens-${largura}-claro`, 1700);

      await escolherTipo(page, 'Mito x Realidade');
      await expect(page.getByText('Escreva pelo menos um item em cada coluna.')).toBeVisible();
      await expect(page.getByText('Vazio, sai “Mito”.')).toBeVisible();
      await page.getByLabel('Itens da primeira coluna, 1', { exact: true }).fill('Só vale uma hora');
      await page.getByLabel('Itens da segunda coluna, 1', { exact: true }).fill('O curto também conta');
      await expect(page.getByText(/^Confira a página/)).toHaveCount(0);
      await semRolagemLateral(page);
      await capturarInteira(page, `colunas-${largura}-claro`, 2000);

      await page.getByRole('button', { name: 'Salvar rascunho' }).click();
      await expect(page.getByText('Rascunho salvo.')).toBeVisible();
      const { documento } = api.servidor.guardados()[0];
      expect(documento).toMatchObject({ estilo: 'IMPACTO', fonte: 'BLOCO', tamanhoDaMarca: 'PEQUENA' });
      expect(documento.paginas[0]).toMatchObject({ tipo: 'MITO_REALIDADE', texto: 'Este fica guardado', itens: ['Separe a roupa', 'Escolha os horários'], colunas: [{ titulo: '', itens: ['Só vale uma hora'] }, { titulo: '', itens: ['O curto também conta'] }] });
      await page.reload();
      await escolherTipo(page, 'Texto');
      await expect(page.getByLabel('Texto da página')).toHaveValue('Este fica guardado');
      expect(api.errosDaPagina).toEqual([]);
    });

    test('Neon: só a cor do brilho se escolhe, e "Usar este estilo em tudo" vale nos posts novos', async ({ page }) => {
      const api = await abrir(page, { largura, posts: [], rotas: { 'PUT /posts/estilo-padrao': (_p, route) => route.fulfill({ status: 204 }) } });
      await comecarEmBranco(page);
      await page.getByLabel('Título da página').fill('Voltar a treinar sem complicar');
      await page.getByRole('tab', { name: 'Aparência' }).click();
      const estilos = page.getByRole('radiogroup', { name: 'Estilo' });
      await expect(page.getByText('Minimalista é o estilo padrão')).toBeVisible();
      await estilos.getByRole('radio', { name: 'Neon' }).click();
      await expect(estilos.getByRole('radio', { name: 'Neon' })).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByRole('radiogroup', { name: 'Paleta' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Cor do fundo:/ })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Cor de destaque:/ })).toBeVisible();
      await expect(page.getByText('Trocar de estilo não gasta créditos')).toBeVisible();
      await page.getByRole('button', { name: /^Usar este estilo em tudo/ }).click();
      await expect(page.getByText('Os próximos posts começam em Neon.')).toBeVisible();
      await expect(page.getByText('Neon é o estilo padrão')).toBeVisible();
      expect(api.pedidos.filter((p) => p.caminho === '/posts/estilo-padrao').map((p) => p.corpo)).toEqual([{ estilo: 'NEON' }]);
      await semRolagemLateral(page);
      await capturarInteira(page, `neon-aparencia-${largura}-claro`, 2000);

      // Sem recarregar o app: o post novo já nasce no estilo padrão.
      await page.getByRole('button', { name: 'Salvar rascunho' }).click();
      await expect(page.getByText('Rascunho salvo.')).toBeVisible();
      expect(api.servidor.guardados()[0].documento.estilo).toBe('NEON');
      await page.goBack();
      await comecarEmBranco(page);
      await page.getByRole('tab', { name: 'Aparência' }).last().click();
      await expect(page.getByRole('radio', { name: 'Neon' }).last()).toHaveAttribute('aria-checked', 'true');
      expect(api.errosDaPagina).toEqual([]);
    });

    test('Post de texto: foto que falha tenta de novo, nome, @ colado e sem a marca embaixo', async ({ page }) => {
      let falhar = true;
      const api = await abrir(page, { largura, posts: [], rotas: {
        'POST /posts/{id}/imagens': (_p, route) => (falhar ? json(route, { message: 'Não foi possível guardar a imagem.' }, 500) : json(route, { id: IMAGEM })),
      } });
      await comecarEmBranco(page);
      await page.getByLabel('Título da página').fill('Uma nota');
      await page.getByRole('tab', { name: 'Aparência' }).click();
      await page.getByRole('radio', { name: /^Post de texto/ }).click();
      const quem = page.getByRole('group', { name: 'Quem assina' });
      await expect(page.getByRole('switch', { name: /^Mostrar/ })).toHaveCount(0);
      const [seletor] = await Promise.all([page.waitForEvent('filechooser'), quem.getByRole('button', { name: /^Foto de quem assina: escolher foto/ }).click()]);
      await seletor.setFiles({ name: 'foto-ficticia.png', mimeType: 'image/png', buffer: PNG });
      await expect(quem.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
      falhar = false;
      await quem.getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(quem.getByRole('button', { name: 'Trocar foto de quem assina' })).toBeVisible();
      await quem.getByLabel('Nome de quem assina').fill('Marina Duarte');
      await quem.getByLabel('@ do perfil').fill('https://exemplo.test/marina.treina/');
      await expect(quem.getByLabel('@ do perfil')).toHaveValue('marina.treina');
      await semRolagemLateral(page);
      await capturarInteira(page, `post-de-texto-${largura}-claro`, 2100);
      await page.getByRole('button', { name: 'Salvar rascunho' }).click();
      await expect(page.getByText('Rascunho salvo.')).toBeVisible();
      expect(api.servidor.guardados()[0].documento).toMatchObject({ estilo: 'TEXTO', autor: { nome: 'Marina Duarte', arroba: 'marina.treina', imagemId: IMAGEM } });
      // A imagem de quem assina não mexe no fundo da página.
      expect(api.servidor.guardados()[0].documento.paginas[0]).toMatchObject({ fundo: 'LISO', imagemId: null });
    });

    test('hashtags: aceita do jeito que vier, trava acima de cinco e vai junto ao copiar', async ({ page }) => {
      const api = await abrir(page, { largura, caminho: `/treinador/posts/${ID}` });
      await page.getByRole('tab', { name: 'Legenda' }).click();
      const campo = page.getByLabel('Hashtags');
      await campo.pressSequentially('treino, #rotina bem-estar');
      await expect(campo).toHaveValue('treino, #rotina bem-estar');
      await expect(page.getByText('Vão embaixo da legenda: #treino #rotina #bemestar')).toBeVisible();
      await page.getByRole('button', { name: 'Copiar legenda' }).click();
      expect((await page.evaluate(() => navigator.clipboard.readText())).split('\r\n').join('\n')).toBe('Salve para a próxima semana.\n\n#treino #rotina #bemestar');
      await campo.fill('#a #b #c #d #e #f');
      await expect(page.getByText('Deixe até 5 hashtags. Agora são 6.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Salvar rascunho' })).toBeDisabled();
      await capturarInteira(page, `hashtags-demais-${largura}-claro`, 1500);
      await campo.fill('#a #b');
      await page.getByRole('button', { name: 'Salvar rascunho' }).click();
      await expect(page.getByText('Rascunho salvo.')).toBeVisible();
      expect(api.servidor.guardados()[0].documento.hashtags).toEqual(['a', 'b']);
    });

    test('temas de hoje: resumo, fonte fora do app e Criar leva o tema ao pedido do Over', async ({ page, context }) => {
      const api = await abrir(page, { largura, over: true, rotas: { 'GET /posts/temas': temasDoDia(TEMAS) } });
      const temas = page.getByRole('list', { name: 'Temas de hoje' });
      await expect(page.getByRole('heading', { level: 2, name: 'Temas de hoje' })).toBeVisible();
      await expect(page.getByText('Atualizado hoje, às 5:10')).toBeVisible();
      await expect(page.getByText(/em alta|viral|popular|tend[eê]ncia/i)).toHaveCount(0);
      if (largura < 768) {
        await expect(temas.getByRole('listitem')).toHaveCount(4);
        await page.getByRole('button', { name: 'Mostrar mais temas' }).click();
      }
      await expect(temas.getByRole('listitem')).toHaveCount(8);
      if (largura < 768) await expect(page.getByRole('button', { name: 'Mostrar menos temas' })).toBeFocused();

      // Só com o teclado; o foco volta ao tema ao fechar.
      const semData = temas.getByRole('button', { name: 'Alimentação: Feiras de bairro ampliam horário no verão' });
      await semData.press('Enter');
      const folhaSemData = page.getByRole('dialog', { name: TEMAS[1].titulo });
      await expect(folhaSemData.getByText('—', { exact: true })).toBeVisible();
      await capturar(page, `tema-sem-data-${largura}-claro`);
      await page.keyboard.press('Escape');
      await expect(folhaSemData).toHaveCount(0);
      await expect(semData).toBeFocused();

      await temas.getByRole('button', { name: `Treino: ${TEMAS[0].titulo}` }).click();
      const folha = page.getByRole('dialog', { name: TEMAS[0].titulo });
      await expect(folha.getByText(TEMAS[0].resumo)).toBeVisible();
      await expect(folha.getByText('exemplo.invalid', { exact: true })).toBeVisible();
      await expect(folha.getByText('24/12/2026')).toBeVisible();
      const criar = folha.getByRole('button', { name: 'Criar com o Over' });
      await expect(criar).toBeInViewport({ ratio: 1 });
      await semRolagemLateral(page);
      await capturar(page, `tema-aberto-${largura}-claro`);

      let cabecalhos: Record<string, string> = {};
      await context.route('https://www.exemplo.invalid/**', async (route) => { cabecalhos = route.request().headers(); await route.fulfill({ contentType: 'text/html; charset=utf-8', body: 'Fonte fictícia' }); });
      const [fonte] = await Promise.all([context.waitForEvent('page'), folha.getByRole('button', { name: /^Abrir a fonte/ }).click()]);
      await expect(fonte.getByText('Fonte fictícia')).toBeVisible();
      expect(fonte.url()).toBe(TEMAS[0].link);
      expect(await fonte.evaluate(() => window.opener)).toBeNull();
      expect(Object.keys(cabecalhos).filter((c) => /authorization|cookie/i.test(c))).toEqual([]);
      await fonte.close();

      await criar.click();
      await expect(pedido(page).getByLabel('Tema ou ideia')).toHaveValue(`${TEMAS[0].titulo}\n${TEMAS[0].resumo}`);
      await expect(pedido(page).getByRole('button', { name: 'Gerar post' })).toBeEnabled();
      await capturar(page, `tema-no-pedido-${largura}-claro`);
      expect(gravados(api)).toEqual([]);
      await pedido(page).getByRole('button', { name: 'Gerar post' }).click();
      await expect(page).toHaveURL(new RegExp(`/posts/${NOVO}$`));
      expect(api.pedidos.find((p) => p.caminho.endsWith('/gerar'))?.corpo).toMatchObject({ ideia: `${TEMAS[0].titulo}\n${TEMAS[0].resumo}` });
      expect(api.naoTratadas).toEqual([]);
    });

    test('temas de hoje sem o Over: Criar abre o editor com o título, e sair sem mudar não pergunta', async ({ page }) => {
      const api = await abrir(page, { largura, rotas: { 'GET /posts/temas': temasDoDia(TEMAS) } });
      await page.getByRole('button', { name: /^Rotina: Como organizar/ }).click();
      await page.getByRole('dialog', { name: TEMAS[2].titulo }).getByRole('button', { name: 'Criar post' }).click();
      await expect(page.getByLabel('Título da página')).toHaveValue(TEMAS[2].titulo);
      await expect(page.getByRole('heading', { level: 1, name: TEMAS[2].titulo })).toBeVisible();
      await page.goBack();
      await naLista(page);
      expect(gravados(api)).toEqual([]);
    });

    test('antes da busca de hoje: os de ontem ficam, como "Últimos temas"', async ({ page }) => {
      await abrir(page, { largura, rotas: { 'GET /posts/temas': temasDoDia(TEMAS.slice(0, 3), somarDias(hojeEmBrasilia(), -1)) } });
      await expect(page.getByRole('heading', { level: 2, name: 'Últimos temas' })).toBeVisible();
      await expect(page.getByText('Atualizado ontem, às 5:10')).toBeVisible();
      await expect(page.getByRole('list', { name: 'Últimos temas' }).getByRole('listitem')).toHaveCount(3);
      await expect(page.getByRole('list', { name: 'Sugestões' })).toHaveCount(0);
    });

    test('temas com erro: as sugestões fixas tomam o lugar, sem mensagem de erro', async ({ page }) => {
      let responder = () => {};
      const espera = new Promise<void>((ok) => { responder = ok; });
      await abrir(page, { largura, rotas: { 'GET /posts/temas': async (_p, route) => { await espera; return json(route, { message: 'Falhou.', codigo: 'ERRO_INTERNO' }, 500); } } });
      await expect(page.getByRole('progressbar', { name: 'Carregando os temas de hoje' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Novo post' })).toBeVisible();
      await capturar(page, `temas-carregando-${largura}-claro`);
      responder();
      await expect(page.getByRole('heading', { level: 2, name: 'Sugestões', exact: true })).toBeVisible();
      await expect(page.getByRole('list', { name: 'Sugestões' }).getByRole('listitem')).toHaveCount(4);
      await expect(page.getByText('Temas de hoje')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
    });

    test('sem o Over habilitado o botão não aparece', async ({ page }) => {
      await abrir(page, { largura, caminho: `/treinador/posts/${ID}` });
      await expect(page.getByRole('button', { name: 'Baixar imagens' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Over|Refazer/ })).toHaveCount(0);
    });

    test('sem o Over habilitado, o post que ele escreveu ainda se confere e baixa', async ({ page }) => {
      const api = await abrir(page, { largura, posts: [{ ...DO_OVER, alertas: ALERTAS.slice(1) }], caminho: `/treinador/posts/${ID}` });
      await page.getByRole('button', { name: 'Conferir texto' }).click();
      await page.getByRole('dialog', { name: 'Confira o texto' }).getByRole('button', { name: 'Conferi o texto' }).click();
      await expect(page.getByRole('dialog', { name: 'Baixar imagens' })).toBeVisible();
      expect(gravados(api)).toEqual([`POST /posts/${ID}/revisao`]);
    });
  });
}

for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`temas de hoje cabem em ${largura}px ${tema}: linhas cheias e sem rolagem lateral`, async ({ page }) => {
      const altura = largura < 768 ? 844 : largura >= 2560 ? 1440 : largura === 1920 ? 1080 : 768;
      for (const quantos of tema === 'CLARO' ? [8, 7, 5, 1] : [8]) {
        await page.unrouteAll();
        await abrir(page, { largura, tema, over: true, posts: VARIOS, rotas: { 'GET /posts/temas': temasDoDia(TEMAS.slice(0, quantos)) } });
        await page.setViewportSize({ width: largura, height: altura });
        const lista = page.getByRole('list', { name: 'Temas de hoje' });
        await expect(lista.getByRole('button')).toHaveCount(largura < 768 && quantos > 5 ? 4 : quantos);
        await semRolagemLateral(page);
        await expect.poll(() => lista.evaluate((no) => {
          const fim = no.getBoundingClientRect().right;
          const linhas = new Map<number, DOMRect[]>();
          for (const b of no.querySelectorAll('[role="button"], button')) { const c = b.getBoundingClientRect(); linhas.set(Math.round(c.y), [...(linhas.get(Math.round(c.y)) ?? []), c]); }
          // Cada linha vai até a borda direita, e os cartões dela têm a mesma altura.
          return [...linhas.values()].every((l) => fim - Math.max(...l.map((c) => c.right)) <= 3 && Math.max(...l.map((c) => c.height)) - Math.min(...l.map((c) => c.height)) <= 1);
        })).toBe(true);
        if (quantos !== 1) await capturar(page, `temas-${quantos}-${largura}-${tema.toLowerCase()}`);
      }
    });
  }
}

const COM_IMAGEM: Post = { ...POST, documento: { ...POST.documento, paginas: POST.documento.paginas.map((p, i) => (i === 1 ? { ...p, fundo: 'IMAGEM', imagemId: IMAGEM } : p)) } };
const VARIOS: Post[] = [COM_IMAGEM, ...['QUADRADO', 'STORIES', 'FEED', 'FEED'].map((formato, i): Post => ({
  ...POST, id: `d0000000-0000-4000-8000-0000000000${20 + i}`, titulo: `Post fictício ${i + 1}`, documento: { ...POST.documento, formato: formato as Post['documento']['formato'] },
}))];

for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  test(`cabe em ${largura}px: sem rolagem lateral e com a prévia maior que as opções`, async ({ page }) => {
    await abrir(page, { largura, posts: VARIOS, over: true });
    await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : largura >= 2560 ? 1440 : largura === 1920 ? 1080 : 800 });
    const sugestoes = page.getByRole('list', { name: 'Sugestões' }).getByRole('listitem');
    await expect(sugestoes.first()).toBeVisible();
    await semRolagemLateral(page);
    const caixas = await sugestoes.evaluateAll((nos) => nos.map((n) => { const c = n.getBoundingClientRect(); return { y: Math.round(c.y), direita: c.right, largura: c.width }; }));
    if (largura < 768) expect(caixas.map((c) => c.y === caixas[0].y)).toEqual([true, true, false, false]);
    else {
      expect(caixas.length).toBeGreaterThanOrEqual(3);
      expect(new Set(caixas.map((c) => c.y)).size).toBe(1);
      for (const c of caixas) expect(c.largura).toBeLessThan(300);
    }

    await page.getByRole('link', { name: /^Abrir Semana corrida/ }).click();
    await page.getByRole('button', { name: 'Página 2 de 3' }).click();
    await expect(page.getByLabel('Título da página')).toHaveValue('Olhe a agenda no domingo');
    await semRolagemLateral(page);
    const salvar = (await page.getByRole('button', { name: 'Salvar rascunho' }).boundingBox())!;
    const altura = page.viewportSize()!.height;
    if (largura < 768) {
      expect(salvar.y).toBeGreaterThan(altura - 120);
      // Na primeira vista, o balão do Over não cobre as ações da página nem o "+".
      await expect.poll(async () => {
        const balao = (await page.getByTestId('balao-do-assistente').boundingBox())!;
        const caixasDasAcoes = await Promise.all(['Adicionar página', 'Duplicar página', 'Apagar página'].map((name) => page.getByRole('button', { name, exact: true }).boundingBox()));
        return caixasDasAcoes.some((c) => c!.x < balao.x + balao.width && c!.x + c!.width > balao.x && c!.y < balao.y + balao.height && c!.y + c!.height > balao.y);
      }).toBe(false);
    } else {
      expect(salvar.y).toBeLessThan(160);
      const previa = (await page.getByRole('group', { name: /^Prévia da página 2/ }).boundingBox())!;
      const campo = (await page.getByLabel('Título da página').boundingBox())!;
      expect(campo.width).toBeLessThanOrEqual(480);
      expect(previa.width).toBeGreaterThan(campo.width);
      // Na tela grande a página usa a altura: nada de um terço da janela vazio embaixo dela.
      if (largura >= 1920) expect(previa.height).toBeGreaterThan(altura * 0.7);
      // A página e a fila de ações cabem na janela sem rolar.
      const apagar = (await page.getByRole('button', { name: 'Apagar página' }).boundingBox())!;
      expect(apagar.y + apagar.height).toBeLessThanOrEqual(altura);
      await expect(page.getByRole('tab')).toHaveCount(largura >= 2560 ? 0 : 3);
      // As vizinhas ficam à direita da página, uma sobre a outra (a anterior em cima); o clique abre a página.
      if (largura >= 1920) {
        await page.mouse.click(previa.x + previa.width + 60, previa.y + previa.height * 0.75);
        await expect(page.getByRole('button', { name: 'Página 3 de 3, aberta' })).toBeVisible();
      }
    }
  });
}

for (const largura of [360, 390, 430, 768, 1366, 1920, 2560, 3440]) {
  test(`estilos, colunas e quem assina cabem em ${largura}px`, async ({ page }) => {
    const nota: Post = { ...POST, documento: { ...POST.documento, estilo: 'TEXTO', paginas: [{ ...POST.documento.paginas[0], tipo: 'COMPARACAO', colunas: [{ titulo: 'Sem plano', itens: ['Decide na hora'] }, { titulo: 'Com plano', itens: ['Já sabe o que fazer'] }] }] } };
    await abrir(page, { largura, posts: [nota], caminho: `/treinador/posts/${ID}` });
    await expect(page.getByLabel('Itens da segunda coluna, 1', { exact: true })).toBeVisible();
    await semRolagemLateral(page);
    if (largura < 2560) await page.getByRole('tab', { name: 'Aparência' }).click();
    const caixas = await page.getByRole('radiogroup', { name: 'Estilo' }).getByRole('radio').evaluateAll((nos) => nos.map((n) => { const c = n.getBoundingClientRect(); return { y: Math.round(c.y), altura: c.height, largura: c.width }; }));
    // No celular os seis estilos vão três por linha (com folga, os seis cabem numa); o Post de texto fica na linha dele.
    const porLinha = caixas.slice(0, 6).filter((c) => c.y === caixas[0].y).length;
    expect(largura < 768 ? [3] : [3, 6]).toContain(porLinha);
    expect(caixas[6].y).toBeGreaterThan(caixas[5].y);
    for (const c of caixas) expect(Math.min(c.altura, c.largura)).toBeGreaterThanOrEqual(44);
    // A foto e os campos lado a lado: nada sobra ao lado da foto.
    const foto = (await page.getByRole('button', { name: /^Foto de quem assina/ }).boundingBox())!;
    const nome = (await page.getByLabel('Nome de quem assina').boundingBox())!;
    expect(nome.x).toBeGreaterThan(foto.x + foto.width);
    await semRolagemLateral(page);
  });
}

const ALTURA_DA_JANELA = (largura: number) => (largura < 768 ? 844 : largura >= 2560 ? 1440 : largura === 1920 ? 1080 : 800);
for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    // O escuro só muda cor: roda quando é para olhar.
    test(`o Over cabe em ${largura}px ${tema}: escrita, conferência e pedido`, async ({ page }) => {
      test.skip(tema === 'ESCURO' && !process.env.E2E_CAPTURAS, 'só com E2E_CAPTURAS');
      const nome = `${largura}-${tema.toLowerCase()}`;
      const janela = { width: largura, height: ALTURA_DA_JANELA(largura) };
      const api = await abrir(page, { largura, tema, over: true, posts: [{ ...comPaginas(DO_OVER, 3), alertas: [], geracao: { ...GERANDO, prontas: 3 } }], caminho: `/treinador/posts/${ID}` });
      await page.setViewportSize(janela);
      const itens = page.getByRole('list', { name: 'Páginas do post' }).getByRole('listitem');
      await expect(itens).toHaveCount(6);
      await semRolagemLateral(page);
      // Fora do celular, todas as páginas cabem na janela sem rolar.
      if (largura >= 768) await expect.poll(async () => { const c = (await itens.last().boundingBox())!; return c.y + c.height; }).toBeLessThanOrEqual(janela.height);
      await capturar(page, `b2-escrevendo-${nome}`);

      api.servidor.trocar({ ...DO_OVER, versao: 9 });
      await expect(page.getByRole('button', { name: 'Conferir texto' })).toBeVisible();
      await semRolagemLateral(page);
      // Com o aviso no alto, a página e as ações dela ainda cabem na janela; no celular as ações ficam numa fila só.
      const acao = async (name: string) => (await page.getByRole('button', { name, exact: true }).boundingBox())!;
      if (largura >= 768) await expect.poll(async () => { const c = await acao('Apagar página'); return c.y + c.height; }).toBeLessThanOrEqual(janela.height);
      else {
        const [antes, apagar] = [await acao('Mover página para antes'), await acao('Apagar página')];
        expect(Math.abs(antes.y + antes.height / 2 - apagar.y - apagar.height / 2)).toBeLessThan(4);
      }
      await capturar(page, `b2-pronto-${nome}`);
      await page.getByRole('button', { name: 'Conferir texto' }).click();
      const conferir = page.getByRole('dialog', { name: 'Confira o texto' });
      await expect(conferir.getByRole('button', { name: 'Conferi o texto' })).toBeInViewport();
      await semRolagemLateral(page);
      await capturar(page, `b2-conferir-${nome}`);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Criar com o Over' }).click();
      const folha = pedido(page);
      await folha.getByLabel('Tema ou ideia').fill('Como voltar a treinar depois das férias');
      await expect(folha.getByRole('button', { name: 'Gerar post' })).toBeInViewport();
      await semRolagemLateral(page);
      await capturar(page, `b2-pedido-${nome}`);
    });
  }
}

/** Só com `E2E_CAPTURAS`: os estilos, os tipos e quem assina, para aprovar o visual. */
for (const [largura, altura] of [[390, 1900], [1366, 1500], [2560, 1500]] as const) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`captura B1 ${largura} ${tema}`, async ({ page }) => {
      test.skip(!process.env.E2E_CAPTURAS, 'só com E2E_CAPTURAS');
      const nome = `${largura}-${tema.toLowerCase()}`;
      const paginas = novoPost(MARCA, { titulo: '', paginas: [
        { titulo: '5 erros que travam a sua semana de treino', texto: 'E como resolver cada um sem complicar a rotina.' },
        { tipo: 'LISTA', titulo: 'Antes de começar a semana', itens: ['Separe a roupa na noite anterior', 'Escolha três horários possíveis', 'Combine com quem divide a casa'] },
        { tipo: 'MITO_REALIDADE', titulo: 'Sobre voltar a treinar', colunas: [{ titulo: '', itens: ['Só vale com uma hora livre', 'Preciso esperar a segunda'] }, { titulo: '', itens: ['O treino curto também conta', 'Hoje já é um bom dia'] }] },
        { tipo: 'FRASE', titulo: 'Constância é voltar no dia seguinte, sem drama.', texto: 'Equipe Aurora', fundo: 'IMAGEM', imagemId: IMAGEM },
        { tipo: 'CHAMADA_FINAL', titulo: 'Quer um plano que cabe na sua rotina?', texto: 'Mande “QUERO” no direct' },
      ] }).documento.paginas;
      const base: Post = { ...POST, documento: { ...POST.documento, estilo: 'IMPACTO', fonte: 'BLOCO', hashtags: ['treino', 'rotina'], paginas } };
      await abrir(page, { largura, tema, posts: [base], caminho: `/treinador/posts/${ID}` });
      await page.setViewportSize({ width: largura, height: altura });
      const aba = async (a: string | RegExp) => { if (largura < 2560) await page.getByRole('tab', { name: a }).click(); };
      await capturar(page, `b1-capa-impacto-${nome}`);
      await page.getByRole('button', { name: 'Página 2 de 5' }).click();
      await capturar(page, `b1-lista-impacto-${nome}`);
      await page.getByRole('button', { name: 'Página 3 de 5' }).click();
      await aba('Aparência');
      await page.getByRole('radio', { name: 'Moderno' }).click();
      await capturar(page, `b1-aparencia-moderno-${nome}`);
      await aba(/^Página/);
      await capturar(page, `b1-colunas-moderno-${nome}`);
      await aba('Aparência');
      await page.getByRole('radio', { name: 'Elegante' }).click();
      await page.getByRole('button', { name: 'Página 4 de 5' }).click();
      await capturar(page, `b1-elegante-${nome}`);
      await page.getByRole('radio', { name: /^Post de texto/ }).click();
      await page.getByRole('button', { name: 'Página 1 de 5' }).click();
      await page.getByLabel('Nome de quem assina').fill('Marina Duarte');
      await page.getByLabel('@ do perfil').fill('marina.treina');
      await capturar(page, `b1-post-de-texto-${nome}`);
      await aba('Legenda');
      await capturar(page, `b1-legenda-${nome}`);
    });
  }
}

/** Só com `E2E_CAPTURAS`: a tela pronta nas quatro larguras, clara e escura, do tamanho da janela. */
for (const [largura, altura] of [[390, 844], [1280, 800], [1920, 1080], [2560, 1440]] as const) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`captura ${largura} ${tema}`, async ({ page }) => {
      test.skip(!process.env.E2E_CAPTURAS, 'só com E2E_CAPTURAS');
      const nome = `${largura}-${tema.toLowerCase()}`;
      await abrir(page, { largura, tema, posts: VARIOS, over: true });
      await page.setViewportSize({ width: largura, height: altura });
      await expect(page.getByRole('link', { name: /^Abrir Semana corrida/ })).toBeVisible();
      await capturar(page, `pronta-lista-${nome}`);
      if (largura === 390) await capturarInteira(page, `pronta-lista-inteira-${nome}`, 2200);
      await page.getByRole('link', { name: /^Abrir Semana corrida/ }).click();
      await page.getByRole('button', { name: 'Página 2 de 3' }).click();
      await page.getByLabel('Texto da página').fill('Marque os horários que já são seus e avise quem precisa saber.');
      await page.getByRole('heading', { level: 1 }).click();
      await capturar(page, `pronta-editor-${nome}`);
      if (largura === 2560) {
        await page.goto('/treinador/posts/novo');
        await page.getByLabel('Título da página').fill('Uma página só');
        await capturar(page, `pronta-uma-pagina-${nome}`);
      }
      if (largura === 390) await capturarInteira(page, `pronta-editor-inteiro-${nome}`, 1900);
      if (largura < 2560) {
        await page.getByRole('tab', { name: 'Aparência' }).click();
        await capturar(page, `pronta-aparencia-${nome}`);
      }
    });
  }
}

test('sem a permissão POST_ALTERAR a tela não abre', async ({ page }) => {
  const api = await abrir(page, { largura: 1280, rotas: await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR }) });
  await expect(page.getByRole('heading', { name: 'Posts' })).toHaveCount(0);
  expect(api.pedidos.filter((p) => p.caminho.startsWith('/posts'))).toHaveLength(0);
});

test('a página Feedbacks digitada à mão lembra de pedir autorização ao aluno', async ({ page }) => {
  await abrir(page, { largura: 390 });
  await comecarEmBranco(page);
  await expect(page.getByText('Peça autorização ao aluno')).toHaveCount(0);
  await escolherTipo(page, 'Feedbacks');
  await expect(page.getByText('Peça autorização ao aluno')).toBeVisible();
});
