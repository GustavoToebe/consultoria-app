import { expect, test, type Page } from '@playwright/test';

import type { Aprendizado } from '../src/api/posts';
import type { ComoEuTrabalho } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { pngDeCor, pngDeRuido } from './imagens-falsas';

/**
 * "Ensinar com os seus posts" (parte 8 de `docs/planos/posts-materiais-e-estilos.md`). O servidor é simulado: nada vai à IA. Só
 * dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const LARGURAS = [390, 1280] as const;
const LEGENDAS = [
  'Treino bom é o que cabe na sua semana.\n\nSalva para lembrar na segunda.', 'Mito: precisa suar muito.\nVerdade: precisa treinar com constância.', 'Você não precisa de duas horas. Precisa de um plano.',
  'Mito: sem dor não adianta.\nVerdade: dor não é medida de treino.', 'Organize o treino de hoje antes do café. Funciona?',
];
const LIDO: Aprendizado = {
  jeitoDeFalar: ['Frases curtas e diretas, falando com "você"', 'Fecha o post com uma pergunta ou um pedido para salvar'], assuntos: ['Organização da semana de treino', 'Mitos sobre esforço e dor'],
  formatos: ['Mito e verdade em duas linhas'], evitar: ['Prometer resultado rápido'], creditos: 3,
};
const GUARDADO = 'Jeito: Frases curtas\nAssunto frequente: Organização da semana\nEvitar: Prometer resultado rápido';
const EM_LINHAS = 'Jeito: Frases curtas e diretas, falando com "você"\nJeito: Fecha o post com uma pergunta ou um pedido para salvar\nAssunto frequente: Organização da semana de treino\nAssunto frequente: Mitos sobre esforço e dor\nFormato mais usado: Mito e verdade em duas linhas\nEvitar: Prometer resultado rápido';

/** O "Como eu trabalho" de mentira: guarda a seção, confere a versão e recusa contato, como a API. */
function metodo({ posts = '', outros = 0 }: { posts?: string; outros?: number } = {}) {
  const s = { texto: posts, versao: 1, gravados: [] as string[] };
  const secao = () => ({ secao: 'POSTS' as const, titulo: 'Nos meus posts', texto: s.texto, versao: `v${s.versao}` });
  const rotas: RespostasApi = {
    'GET /agente/como-eu-trabalho': (_p, r) => json(r, { secoes: [secao()], total: outros + s.texto.split('\n').filter(Boolean).length, maximo: 100, comecoRapido: [] } satisfies ComoEuTrabalho),
    'PUT /agente/como-eu-trabalho/POSTS': (p, r) => {
      const corpo = p.corpo as { texto: string; versao: string };
      if (corpo.versao !== `v${s.versao}`) return json(r, erroApi(409, 'Esta seção mudou.', 'CONFLITO_EDICAO').corpo, 409);
      const contato = corpo.texto.split('\n').findIndex((l) => l.includes('@'));
      if (contato >= 0) return json(r, erroApi(422, `Linha ${contato + 1}: não guarde e-mail, telefone ou site.`, 'AGENTE_INVALIDO').corpo, 422);
      s.texto = corpo.texto;
      s.versao++;
      s.gravados.push(corpo.texto);
      return json(r, secao());
    },
  };
  return { s, rotas };
}

async function abrir(page: Page, { largura, tema = 'CLARO', altera = true, over = true, previsao = {}, rotas = {} }: {
  largura: number; tema?: 'CLARO' | 'ESCURO'; altera?: boolean; over?: boolean; previsao?: object; rotas?: RespostasApi;
}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'POST_ALTERAR', 'AGENTE_USAR', ...(altera ? ['MARCA_ALTERAR'] : [])], agenteHabilitado: over })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /agente/configuracao': { status: 503, corpo: { message: 'Indisponível.', codigo: 'AGENTE_INDISPONIVEL' } },
    'GET /agente/creditos': { status: 503, corpo: { message: 'Indisponível.', codigo: 'AGENTE_INDISPONIVEL' } },
    'GET /posts': { corpo: [] },
    'GET /posts/temas': { corpo: { data: null, atualizadoEm: null, temas: [] } },
    'GET /posts/aprendizado/previsao': { corpo: { minimo: 2, maximo: 5, disponivel: 40, leImagem: true, ...previsao } },
    'POST /posts/aprendizado': { corpo: LIDO },
    ...metodo().rotas,
    ...rotas,
  });
  await page.goto('/treinador/posts');
  await expect(page.getByRole('heading', { level: 2, name: 'Seus posts' })).toBeVisible();
  return api;
}

async function capturar(page: Page, nome: string) {
  if (!process.env.E2E_CAPTURAS) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png` });
}

const entrada = (page: Page) => page.getByRole('button', { name: /^Ensinar com os seus posts/ });
const folha = (page: Page) => page.getByRole('dialog', { name: 'Ensinar com os seus posts' });
const ler = (page: Page) => folha(page).getByRole('button', { name: 'Ler os posts' });
const usar = (page: Page) => folha(page).getByRole('button', { name: 'Usar nos meus posts' });
const previsto = (page: Page) => page.getByRole('alertdialog', { name: /^Ler \d+ posts/ });
const item = (page: Page, grupo: string, n: number) => folha(page).getByRole('textbox', { name: `${grupo}, item ${n}` });
const leituras = (api: { pedidos: { metodo: string; caminho: string }[] }) => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/posts/aprendizado');
const semRolagemLateral = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

async function colar(page: Page, legendas: readonly string[] = LEGENDAS) {
  for (const [i, texto] of legendas.entries()) await folha(page).getByRole('textbox', { name: `Legenda ${i + 1}`, exact: true }).fill(texto);
}
async function lerTudo(page: Page) {
  await ler(page).click();
  await previsto(page).getByRole('button', { name: 'Ler e gastar créditos' }).click();
}
async function escolherPrints(page: Page, imagens: Buffer[]) {
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha(page).getByRole('button', { name: /^(Escolher|Adicionar mais) prints$/ }).click()]);
  await seletor.setFiles(imagens.map((buffer, i) => ({ name: `print-${i + 1}.png`, mimeType: 'image/png', buffer })));
}

for (const largura of LARGURAS) {
  test.describe(`${largura}px`, () => {
    test('cola cinco legendas, vê o previsto, confirma, ajusta e só então vale', async ({ page }) => {
      const { s, rotas } = metodo();
      const api = await abrir(page, { largura, rotas });
      await capturar(page, `ensinar-entrada-${largura}-claro`);
      await entrada(page).click();
      await expect(folha(page).getByText('Envie pelo menos 5 posts (há 0).')).toBeVisible();
      await expect(folha(page).getByText(/Instagram/)).toHaveCount(0);
      await capturar(page, `ensinar-vazio-${largura}-claro`);
      await colar(page, LEGENDAS.slice(0, 4));
      await expect(ler(page)).toBeDisabled();
      await expect(folha(page).getByText('Envie pelo menos 5 posts (há 4).')).toBeVisible();
      await colar(page);
      await capturar(page, `ensinar-legendas-${largura}-claro`);

      await ler(page).click();
      await expect(previsto(page).getByText('Gasta de 2 a 5 créditos. A consultoria tem 40. Se falhar, nada é cobrado.')).toBeVisible();
      await capturar(page, `ensinar-previsto-${largura}-claro`);
      expect(leituras(api)).toHaveLength(0);
      const envio = page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/posts/aprendizado'));
      await previsto(page).getByRole('button', { name: 'Ler e gastar créditos' }).click();
      const corpo = (await envio).postDataBuffer()!.toString('utf8');
      // O campo vazio do fim não vai.
      expect(corpo.match(/name="legenda"/g)).toHaveLength(5);
      expect(corpo).not.toContain('name="arquivo"');

      await expect(folha(page).getByText('Ainda não está valendo')).toBeVisible();
      for (const grupo of ['Jeito de falar', 'Assuntos que mais aparecem', 'Formato que mais usa', 'O que evitar']) await expect(folha(page).getByRole('group', { name: grupo })).toBeVisible();
      await semRolagemLateral(page);
      await capturar(page, `ensinar-resultado-${largura}-claro`);
      expect(s.gravados).toEqual([]);

      await folha(page).getByRole('button', { name: 'Tirar o item 2 de Jeito de falar' }).click();
      await folha(page).getByRole('button', { name: 'Adicionar em O que evitar' }).click();
      await expect(item(page, 'O que evitar', 2)).toBeFocused();
      await item(page, 'O que evitar', 2).fill('Termo técnico sem explicar');
      await usar(page).click();
      await expect(page.getByText('Guardado. O Over já usa isto nos seus posts.')).toBeVisible();
      await expect(folha(page)).toHaveCount(0);
      expect(s.gravados).toEqual([`${EM_LINHAS.split('\n').filter((_, i) => i !== 1).join('\n')}\nEvitar: Termo técnico sem explicar`]);
      expect(leituras(api)).toHaveLength(1);
      // Nada do conteúdo em endereço nem no aparelho.
      expect(api.pedidos.every((p) => !decodeURIComponent(p.caminho).includes('Treino bom'))).toBe(true);
      expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(/Treino bom|Frases curtas/);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('mistura legendas e prints; tirar um print volta a pedir o que falta', async ({ page }) => {
      const api = await abrir(page, { largura, tema: 'ESCURO' });
      await entrada(page).click();
      await colar(page, LEGENDAS.slice(0, 3));
      await escolherPrints(page, [pngDeCor(400, [40, 120, 90]), pngDeCor(400, [120, 60, 40])]);
      await expect(folha(page).getByText('2 prints escolhidos')).toBeVisible();
      await expect(ler(page)).toBeEnabled();
      // Com prints, a grade toma o lugar da área (`ui/EnvioDeImagens`).
      await expect(folha(page).getByTestId('area-de-envio')).toHaveCount(0);
      await folha(page).getByRole('button', { name: 'Tirar o print 2' }).click();
      await expect(folha(page).getByText('Envie pelo menos 5 posts (há 4).')).toBeVisible();
      await escolherPrints(page, [pngDeCor(400, [30, 60, 140])]);
      await folha(page).getByText('2 prints escolhidos').scrollIntoViewIfNeeded();
      await capturar(page, `ensinar-prints-${largura}-escuro`);
      const envio = page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/posts/aprendizado'));
      await lerTudo(page);
      const corpo = (await envio).postDataBuffer()!.toString('latin1');
      expect(corpo.match(/name="legenda"/g)).toHaveLength(3);
      expect(corpo.match(/name="arquivo"; filename="foto.jpg"/g)).toHaveLength(2);
      await expect(folha(page).getByText('Ainda não está valendo')).toBeVisible();
      await capturar(page, `ensinar-resultado-${largura}-escuro`);
      expect(api.pedidos.filter((p) => p.caminho === '/posts/aprendizado/previsao')).not.toHaveLength(0);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('a leitura que falha não perde as legendas; sair com a leitura paga pergunta antes', async ({ page }) => {
      let vezes = 0;
      let soltar = () => undefined as void;
      const presa = new Promise<void>((ok) => { soltar = ok; });
      const api = await abrir(page, { largura, rotas: {
        'POST /posts/aprendizado': (_p, r) => (vezes++ ? presa.then(() => json(r, LIDO)) : json(r, erroApi(502, 'O Over não conseguiu ler agora. Nada foi cobrado.', 'POST_IA_FALHOU').corpo, 502)),
      } });
      await entrada(page).click();
      await colar(page);
      await lerTudo(page);
      await expect(folha(page).getByText('O Over não conseguiu ler agora. Nada foi cobrado.')).toBeVisible();
      await expect(folha(page).getByRole('textbox', { name: 'Legenda 1', exact: true })).toHaveValue(LEGENDAS[0]);
      await capturar(page, `ensinar-falhou-${largura}-claro`);
      await lerTudo(page);
      // Lendo: a folha avisa, trava e não fecha.
      await expect(folha(page).getByText('O Over está lendo os seus posts. Pode levar até dois minutos.')).toBeVisible();
      await expect(folha(page).getByRole('textbox', { name: 'Legenda 1', exact: true })).not.toBeEditable();
      await page.keyboard.press('Escape');
      await capturar(page, `ensinar-lendo-${largura}-claro`);
      await expect(folha(page)).toBeVisible();
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
      soltar();
      await expect(folha(page).getByText('Ainda não está valendo')).toBeVisible();

      await page.keyboard.press('Escape');
      const saida = page.getByRole('alertdialog', { name: 'Sair sem usar?' });
      await expect(saida.getByText('Esta leitura já foi paga e se perde se você sair agora.')).toBeVisible();
      await capturar(page, `ensinar-sair-${largura}-claro`);
      await saida.getByRole('button', { name: 'Continuar aqui' }).click();
      await expect(item(page, 'Jeito de falar', 1)).toHaveValue(LIDO.jeitoDeFalar[0]);
      // Refazer mantém o que foi lido até a leitura nova, e as legendas para trocar.
      await folha(page).getByRole('button', { name: 'Refazer com outros posts' }).click();
      await expect(folha(page).getByRole('textbox', { name: 'Legenda 5', exact: true })).toHaveValue(LEGENDAS[4]);
      await folha(page).getByRole('button', { name: 'Voltar' }).click();
      await expect(item(page, 'Jeito de falar', 1)).toHaveValue(LIDO.jeitoDeFalar[0]);
      await page.keyboard.press('Escape');
      await saida.getByRole('button', { name: 'Sair e perder a leitura' }).click();
      await expect(folha(page)).toHaveCount(0);
      expect(leituras(api)).toHaveLength(2);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('o que já vale abre para editar: linha recusada no campo, mudança de outra pessoa e apagar', async ({ page }) => {
      const { s, rotas } = metodo({ posts: GUARDADO });
      const api = await abrir(page, { largura, rotas });
      await entrada(page).click();
      await expect(folha(page).getByText('O Over já usa isto quando escreve os posts da consultoria.')).toBeVisible();
      await expect(usar(page)).toBeDisabled();
      await expect(folha(page).getByText('Já está valendo assim.')).toBeVisible();
      await expect(folha(page).getByRole('group', { name: 'Formato que mais usa' }).getByText('Nada aqui.')).toBeVisible();
      await capturar(page, `ensinar-vigente-${largura}-claro`);

      await item(page, 'Assuntos que mais aparecem', 1).fill('Rotina com a @ficticia');
      await usar(page).click();
      await expect(folha(page).getByText(/^Linha 2 \(“Assunto frequente: Rotina com a @.*”\): não guarde e-mail, telefone ou site\.$/)).toBeVisible();
      await expect(item(page, 'Assuntos que mais aparecem', 1)).toBeFocused();
      await capturar(page, `ensinar-linha-${largura}-claro`);

      await item(page, 'Assuntos que mais aparecem', 1).fill('Rotina corrida');
      s.texto = 'Jeito: Mudou em outro aparelho';
      s.versao++;
      await usar(page).click();
      await expect(folha(page).getByText('Jeito: Mudou em outro aparelho')).toBeVisible();
      await expect(item(page, 'Assuntos que mais aparecem', 1)).toHaveValue('Rotina corrida');
      await usar(page).click();
      await expect(page.getByText('Guardado. O Over já usa isto nos seus posts.')).toBeVisible();
      expect(s.texto).toBe('Jeito: Frases curtas\nAssunto frequente: Rotina corrida\nEvitar: Prometer resultado rápido');

      await entrada(page).click();
      await folha(page).getByRole('button', { name: 'Apagar o que o Over aprendeu' }).click();
      await page.getByRole('alertdialog', { name: 'Apagar o que o Over aprendeu?' }).getByRole('button', { name: 'Apagar', exact: true }).click();
      await expect(page.getByText('Apagado. O Over não usa mais o que aprendeu com os seus posts.')).toBeVisible();
      await expect(folha(page).getByRole('textbox', { name: 'Legenda 1', exact: true })).toBeVisible();
      expect(s.texto).toBe('');
      expect(leituras(api)).toHaveLength(0);
      expect(api.naoTratadas).toEqual([]);
      expect(api.errosDaPagina).toEqual([]);
    });

    test('sem créditos, sem espaço e sem leitura de print: avisa antes de a pessoa gastar', async ({ page }) => {
      await abrir(page, { largura, previsao: { disponivel: 1 } });
      await entrada(page).click();
      await expect(folha(page).getByText('Esta leitura gasta pelo menos 2 créditos e a consultoria tem 1.')).toBeVisible();
      await colar(page);
      await expect(ler(page)).toBeDisabled();
      await folha(page).getByRole('textbox', { name: 'Legenda 1', exact: true }).scrollIntoViewIfNeeded();
      await capturar(page, `ensinar-sem-creditos-${largura}-claro`);

      await abrir(page, { largura, tema: 'ESCURO', previsao: { leImagem: false }, rotas: metodo({ outros: 100 }).rotas });
      await entrada(page).click();
      await expect(folha(page).getByText('O Como eu trabalho está cheio')).toBeVisible();
      await expect(folha(page).getByRole('button', { name: 'Escolher prints' })).toHaveCount(0);
      await colar(page);
      await expect(ler(page)).toBeDisabled();
      await folha(page).getByText('O Como eu trabalho está cheio').scrollIntoViewIfNeeded();
      await capturar(page, `ensinar-cheio-${largura}-escuro`);

      await abrir(page, { largura, rotas: metodo({ outros: 97 }).rotas });
      await entrada(page).click();
      await expect(folha(page).getByText('Cabem só 3 itens')).toBeVisible();
      await colar(page);
      await lerTudo(page);
      await usar(page).click();
      await expect(folha(page).getByText('Cabem 100 combinados na consultoria. Tire 3 linhas para salvar.')).toBeVisible();
    });

    test('a primeira carga que falha tenta de novo', async ({ page }) => {
      let vezes = 0;
      await abrir(page, { largura, rotas: {
        'GET /posts/aprendizado/previsao': (_p, r) => (vezes++ ? json(r, { minimo: 2, maximo: 5, disponivel: 40, leImagem: true }) : json(r, erroApi(500, 'Falhou agora.', 'ERRO_INTERNO').corpo, 500)),
      } });
      await entrada(page).click();
      await expect(folha(page).getByText('Falhou agora.')).toBeVisible();
      await capturar(page, `ensinar-erro-${largura}-claro`);
      await folha(page).getByRole('button', { name: 'Tentar de novo' }).click();
      await expect(folha(page).getByRole('textbox', { name: 'Legenda 1', exact: true })).toBeVisible();
    });
  });
}

test('sem poder mudar a marca, ou sem o Over, a entrada não existe', async ({ page }) => {
  await abrir(page, { largura: 1280, altera: false });
  await expect(entrada(page)).toHaveCount(0);
  await abrir(page, { largura: 1280, over: false });
  await expect(entrada(page)).toHaveCount(0);
});

test('muitos prints pesados encolhem até o envio caber no proxy', async ({ page }) => {
  test.setTimeout(120_000);
  await abrir(page, { largura: 1280 });
  await entrada(page).click();
  await escolherPrints(page, Array.from({ length: 8 }, () => pngDeRuido(1100)));
  await expect(folha(page).getByText('8 prints escolhidos')).toBeVisible({ timeout: 60_000 });
  const envio = page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/posts/aprendizado'));
  await lerTudo(page);
  const corpo = (await envio).postDataBuffer()!;
  expect(corpo.toString('latin1').match(/filename="foto.jpg"/g)).toHaveLength(8);
  expect(corpo.length).toBeGreaterThan(1024 * 1024);
  expect(corpo.length).toBeLessThan(6 * 1024 * 1024);
  await expect(folha(page).getByText('Ainda não está valendo')).toBeVisible({ timeout: 30_000 });
});
