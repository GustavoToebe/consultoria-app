import { expect, test, type Page } from '@playwright/test';

import type { DadosDoPost, Post } from '../src/api/posts';
import { novoPost } from '../src/dominio/post';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { pngDeCor } from './imagens-falsas';

/**
 * Editor de posts (E7 de `docs/planos/videos-plano-unico-23-12.md`; passo 0 de `docs/planos/criador-de-posts-24-12.md`): o post nasce
 * na memória e só vai ao servidor ao salvar, enviar imagem, escrever com o Over ou baixar; a saída pergunta e "Sair sem salvar"
 * apaga o que só existia por causa disso. Também: criar do zero e de uma sugestão, imagem e paleta, reabrir, páginas, alertas,
 * baixar nos formatos, legenda, escrita com IA e os estados vazio, erro e conflito. Desde o B1: estilo, tipo da página, itens,
 * colunas, quem assina e hashtags. O servidor é simulado. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' }, permissions: ['clipboard-read', 'clipboard-write'] });

const LARGURAS = [390, 1280] as const;
const ID = 'd0000000-0000-4000-8000-000000000001';
const IMAGEM = 'e0000000-0000-4000-8000-000000000001';
const PNG = pngDeCor(400, [40, 120, 90]);
const VERSOES = { atualizadoEm: '2026-12-23T12:00:00Z' };
const NOVO = 'd0000000-0000-4000-8000-000000000009';

const POST: Post = {
  ...novoPost(MARCA, {
    titulo: 'Semana corrida', objetivo: 'Ajudar na organização', publico: 'Alunos', legenda: 'Salve para a próxima semana.',
    paginas: [{ titulo: 'Semana corrida? Organize assim' }, { titulo: 'Olhe a agenda no domingo', texto: 'Marque os horários que já são seus.' }, { titulo: 'Não deu? Me avisa', fundo: 'DESTAQUE' }],
  }),
  id: ID, versao: 3, ...VERSOES,
};

async function abrir(page: Page, { largura, tema = 'CLARO', posts = [POST], caminho = '/treinador/posts', over = false, rotas = {} }: {
  largura: number; tema?: 'CLARO' | 'ESCURO'; posts?: Post[]; caminho?: string; over?: boolean; rotas?: RespostasApi;
}) {
  let guardados = [...posts];
  const achar = (caminhoDaApi: string) => guardados.find((p) => caminhoDaApi.includes(p.id));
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
    'POST /posts': (p, route) => {
      const novo: Post = { ...(p.corpo as DadosDoPost), id: NOVO, versao: 0, atualizadoEm: new Date().toISOString() };
      guardados = [novo, ...guardados];
      return json(route, novo);
    },
    'GET /posts/{id}': (p, route) => { const post = achar(p.caminho); return post ? json(route, post) : json(route, { message: 'Post não encontrado.', codigo: 'NAO_ENCONTRADO' }, 404); },
    'PUT /posts/{id}': (p, route) => {
      const antes = achar(p.caminho)!;
      const { versao, ...dados } = p.corpo as DadosDoPost & { versao: number };
      if (versao !== antes.versao) return json(route, { message: 'Este post foi alterado em outro aparelho.', codigo: 'CONFLITO_EDICAO' }, 409);
      const novo: Post = { ...dados, id: antes.id, versao: versao + 1, atualizadoEm: new Date().toISOString() };
      guardados = guardados.map((x) => (x.id === novo.id ? novo : x));
      return json(route, novo);
    },
    'DELETE /posts/{id}': (p, route) => { guardados = guardados.filter((x) => !p.caminho.includes(x.id)); return route.fulfill({ status: 204 }); },
    'POST /posts/{id}/imagens': { corpo: { id: IMAGEM } },
    'GET /posts/{id}/imagens/{imagemId}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    'POST /posts/{id}/exportar': (_p, route) => route.fulfill({ status: 200, contentType: 'application/zip', body: Buffer.from('PK') }),
    'GET /posts/geracao/consumo': { corpo: { minimo: 1, maximo: 2, disponivel: 40 } },
    ...rotas,
  });
  await page.goto(caminho);
  return { ...api, servidor: { guardados: () => guardados, trocar: (p: Post) => { guardados = guardados.map((x) => (x.id === p.id ? p : x)); } } };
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

const previa = (page: Page) => page.getByRole('group', { name: /^Prévia da página/ });
async function escolherTipo(page: Page, tipo: string) {
  await page.getByRole('button', { name: /^Tipo da página: / }).click();
  await page.getByRole('option', { name: tipo, exact: true }).or(page.getByRole('radio', { name: tipo, exact: true })).click();
  await expect(page.getByRole('button', { name: `Tipo da página: ${tipo}. Escolher.` })).toBeVisible();
}

const semRolagemLateral = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

for (const largura of LARGURAS) {
  test.describe(`${largura}px`, () => {
    test('de uma sugestão: troca imagem e paleta, salva, reabre e baixa nos três formatos', async ({ page }) => {
      const api = await abrir(page, { largura });
      await expect(page.getByRole('heading', { level: 1, name: 'Posts' })).toBeVisible();
      const sugestoes = page.getByRole('list', { name: 'Sugestões de hoje' });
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

    test('do zero: páginas, desfazer, texto longo avisa o corte e baixar salva antes', async ({ page }) => {
      const api = await abrir(page, { largura, posts: [] });
      await expect(page.getByText(/^Nenhum post ainda/)).toBeVisible();
      await capturarInteira(page, `lista-vazia-${largura}-claro`, 1300);
      await page.getByRole('link', { name: 'Novo post' }).click();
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
      const paginas = page.getByRole('list', { name: 'Páginas do post' }).getByRole('button');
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
      await page.getByRole('link', { name: 'Novo post' }).click();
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
      await page.getByRole('link', { name: 'Novo post' }).click();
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
      await page.getByRole('link', { name: 'Novo post' }).click();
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
      await page.getByRole('link', { name: 'Novo post' }).click();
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
      await page.getByRole('link', { name: 'Novo post' }).click();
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
      await page.getByRole('link', { name: 'Novo post' }).click();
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
      await expect(page.getByRole('list', { name: 'Sugestões de hoje' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Novo post' })).toBeVisible();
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

    test('novo com o Over: a folha já abre, objetivo e público ficam no post e sair sem salvar o apaga', async ({ page }) => {
      const api = await abrir(page, { largura, over: true, posts: [], rotas: {
        'POST /posts/{id}/gerar': { corpo: { sugestao: { paginas: [{ titulo: 'Texto do Over', texto: '', textoAlternativo: '' }], legenda: 'Legenda do Over' }, creditos: 1 } },
      } });
      await page.getByRole('button', { name: 'Novo post' }).click();
      const escolha = page.getByRole('dialog', { name: 'Novo post' });
      await expect(escolha.getByRole('button', { name: /^Em branco/ })).toBeVisible();
      await capturar(page, `novo-escolha-${largura}-claro`);
      await escolha.getByRole('button', { name: /^Criar com o Over/ }).click();
      const folha = page.getByRole('dialog', { name: 'Escrever com o Over' });
      await folha.getByLabel('Ideia do post').fill('Vagas de janeiro');
      await folha.getByLabel('Objetivo (opcional)').fill('Divulgar vagas');
      await folha.getByLabel('Público (opcional)').fill('Quem ainda não é aluno');
      expect(gravados(api)).toEqual([]);
      await folha.getByRole('button', { name: 'Escrever texto' }).click();
      await page.getByRole('button', { name: 'Usar no post' }).click();
      await expect(page.getByLabel('Título da página')).toHaveValue('Texto do Over');
      await expect(situacao(page)).toHaveText('Não salvo');
      expect(gravados(api)).toEqual(['POST /posts', `POST /posts/${NOVO}/gerar`]);
      const gerar = api.pedidos.find((p) => p.caminho.endsWith('/gerar'))!.corpo as { objetivo: string; publico: string };
      expect([gerar.objetivo, gerar.publico]).toEqual(['Divulgar vagas', 'Quem ainda não é aluno']);

      await page.getByRole('button', { name: 'Voltar', exact: true }).click();
      await pergunta(page).getByRole('button', { name: 'Sair sem salvar' }).click();
      await naLista(page);
      await expect(page.getByText(/^Nenhum post ainda/)).toBeVisible();
      expect(api.servidor.guardados()).toEqual([]);
    });

    test('escreve com o Over: consumo antes, falha não cobra, repete com a mesma chave e só muda o post ao usar', async ({ page }) => {
      let falhar = true;
      const api = await abrir(page, { largura, over: true, caminho: `/treinador/posts/${ID}`, rotas: {
        'POST /posts/{id}/gerar': (_p, route) => (falhar ? json(route, { message: 'A IA não conseguiu escrever agora. Tente de novo.', codigo: 'POST_IA_FALHOU' }, 502)
          : json(route, { sugestao: { paginas: [{ titulo: 'Texto do Over', texto: 'Para revisar.', textoAlternativo: '' }, { titulo: 'Fale com a gente', texto: '', textoAlternativo: '' }], legenda: 'Legenda do Over' }, creditos: 1 })),
      } });
      await page.getByRole('button', { name: 'Escrever com o Over' }).click();
      const folha = page.getByRole('dialog');
      await expect(folha.getByText('Gasta de 1 a 2 créditos. A consultoria tem 40.', { exact: false })).toBeVisible();
      await folha.getByLabel('Ideia do post').fill('Bastidores da consultoria');
      await capturar(page, `over-pedido-${largura}-claro`);
      await folha.getByRole('button', { name: 'Escrever texto' }).click();
      await expect(folha.getByText(/Nenhum crédito foi gasto/)).toBeVisible();
      falhar = false;
      await folha.getByRole('button', { name: 'Escrever texto' }).click();
      await expect(folha.getByText('Texto do Over')).toBeVisible();
      const chaves = api.pedidos.filter((p) => p.caminho.endsWith('/gerar')).map((p) => (p.corpo as { chave: string }).chave);
      expect(chaves).toHaveLength(2);
      expect(new Set(chaves).size).toBe(1);
      await capturar(page, `over-revisar-${largura}-claro`);
      await folha.getByRole('button', { name: 'Usar no post' }).click();
      await expect(page.getByLabel('Título da página')).toHaveValue('Texto do Over');
      await page.getByRole('button', { name: 'Desfazer' }).click();
      await expect(page.getByLabel('Título da página')).toHaveValue('Semana corrida? Organize assim');
      expect(api.pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);
    });

    test('Over fora do ar: explica e o editor segue funcionando', async ({ page }) => {
      await abrir(page, { largura, over: true, caminho: `/treinador/posts/${ID}`, rotas: { 'GET /posts/geracao/consumo': erroApi(503, 'O assistente não está disponível.', 'AGENTE_INDISPONIVEL') } });
      await page.getByRole('button', { name: 'Escrever com o Over' }).click();
      const folha = page.getByRole('dialog');
      await expect(folha.getByText('Você pode escrever, ajustar e baixar o post normalmente sem ele.')).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Escrever texto' })).toBeDisabled();
      await page.keyboard.press('Escape');
      await page.getByLabel('Título da página').fill('Sem IA');
      await page.getByRole('button', { name: 'Salvar rascunho' }).click();
      await expect(page.getByText('Rascunho salvo.')).toBeVisible();
    });

    test('estilo, tipo da página, lista e colunas: a prévia acompanha e o que o tipo não usa fica guardado', async ({ page }) => {
      const api = await abrir(page, { largura, posts: [] });
      await page.getByRole('link', { name: 'Novo post' }).click();
      await page.getByRole('tab', { name: 'Aparência' }).click();
      const estilos = page.getByRole('radiogroup', { name: 'Estilo' });
      await expect(estilos.getByRole('radio')).toHaveCount(5);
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

    test('Post de texto: foto que falha tenta de novo, nome, @ colado e sem a marca embaixo', async ({ page }) => {
      let falhar = true;
      const api = await abrir(page, { largura, posts: [], rotas: {
        'POST /posts/{id}/imagens': (_p, route) => (falhar ? json(route, { message: 'Não foi possível guardar a imagem.' }, 500) : json(route, { id: IMAGEM })),
      } });
      await page.getByRole('link', { name: 'Novo post' }).click();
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

    test('sem o Over habilitado o botão não aparece', async ({ page }) => {
      await abrir(page, { largura, caminho: `/treinador/posts/${ID}` });
      await expect(page.getByRole('button', { name: 'Baixar imagens' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Over/ })).toHaveCount(0);
    });
  });
}

const COM_IMAGEM: Post = { ...POST, documento: { ...POST.documento, paginas: POST.documento.paginas.map((p, i) => (i === 1 ? { ...p, fundo: 'IMAGEM', imagemId: IMAGEM } : p)) } };
const VARIOS: Post[] = [COM_IMAGEM, ...['QUADRADO', 'STORIES', 'FEED', 'FEED'].map((formato, i): Post => ({
  ...POST, id: `d0000000-0000-4000-8000-0000000000${20 + i}`, titulo: `Post fictício ${i + 1}`, documento: { ...POST.documento, formato: formato as Post['documento']['formato'] },
}))];

for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  test(`cabe em ${largura}px: sem rolagem lateral e com a prévia maior que as opções`, async ({ page }) => {
    await abrir(page, { largura, posts: VARIOS, over: true });
    await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : largura >= 2560 ? 1440 : largura === 1920 ? 1080 : 800 });
    const sugestoes = page.getByRole('list', { name: 'Sugestões de hoje' }).getByRole('listitem');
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
    // Os quatro estilos numa linha; o Post de texto na linha dele, na largura toda.
    expect(new Set(caixas.slice(0, 4).map((c) => c.y)).size).toBe(1);
    expect(caixas[4].y).toBeGreaterThan(caixas[0].y);
    for (const c of caixas) expect(Math.min(c.altura, c.largura)).toBeGreaterThanOrEqual(44);
    // A foto e os campos lado a lado: nada sobra ao lado da foto.
    const foto = (await page.getByRole('button', { name: /^Foto de quem assina/ }).boundingBox())!;
    const nome = (await page.getByLabel('Nome de quem assina').boundingBox())!;
    expect(nome.x).toBeGreaterThan(foto.x + foto.width);
    await semRolagemLateral(page);
  });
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
