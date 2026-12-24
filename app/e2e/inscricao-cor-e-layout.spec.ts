import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConfiguracaoInscricao } from '../src/api/inscricoesTipos';
import type { ConteudoQuestionario, QuestionarioDetalhe } from '../src/api/tipos';
import { contraste, marcaParaPeca, CLARO, ESCURO } from '../src/tema/tokens';
import { json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { CONFIG as CONFIG_DO_LINK } from './editor-questionario.dados';
import { CAMPOS_FIXOS, CODIGO, paginaPublica } from './inscricoes-falsas';
import { caixaParada } from './layoutEstavel';

/**
 * "Quero ser aluno", 23/12 (docs/planos/inscricao-cor-e-layout-23-12.md): o escolhido na cor da marca, legível no claro e no escuro; lista
 * para textos longos e grade para curtos; opcional que desmarca; obrigatória faltando rola até ela; "Editar", "Voltar" e o recarregar sem
 * perder nada; sem rolagem horizontal, também com o navegador do Instagram no iPhone; a cor nas duas prévias. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const INSTAGRAM_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 Instagram 330.0.0.40.101 (iPhone14,5; iOS 17_5; pt_BR; pt; scale=3.00; 1170x2532; 000000000)';
const VERSAO = 'v0000000-0000-4000-8000-000000000001';
const QUESTIONARIO_ID = 'q0000000-0000-4000-8000-000000000009';
const LONGA = 'Academia completa, com máquinas e pesos livres';

const PERGUNTAS: ConteudoQuestionario = {
  formato: 2, instrucoes: [],
  secoes: [{ uid: 's1', titulo: 'Sua rotina', perguntas: [
    { id: 'academia', tipo: 'ESCOLHA_UNICA', rotulo: 'Em que tipo de academia você treina?', obrigatoria: true,
      opcoes: [{ id: 'completa', rotulo: LONGA }, { id: 'casa', rotulo: 'Em casa' }, { id: 'nenhuma', rotulo: 'Não treino' }] },
    { id: 'dias', tipo: 'MULTIPLA_ESCOLHA', rotulo: 'Quais dias?', obrigatoria: false,
      opcoes: [{ id: 'seg', rotulo: 'Segunda' }, { id: 'qua', rotulo: 'Quarta' }, { id: 'sex', rotulo: 'Sexta' }] },
    { id: 'treina', tipo: 'SIM_NAO', rotulo: 'Já treina?', obrigatoria: true },
    { id: 'nota', tipo: 'NOTA', rotulo: 'Quanto quer mudar?', obrigatoria: false, min: 0, max: 10 },
  ] }],
} as ConteudoQuestionario;

const pagina = (corPrimaria: string | null = '#C62828') => paginaPublica({
  consultoria: { ...MARCA, corPrimaria: corPrimaria as string }, campos: CAMPOS_FIXOS, perguntas: { versaoId: VERSAO, conteudo: PERGUNTAS },
});

async function abrir(page: Page, corPrimaria?: string | null) {
  const api = await simularApi(page, {
    [`GET /publico/inscricoes/${CODIGO}`]: { corpo: pagina(corPrimaria) },
    [`POST /publico/inscricoes/${CODIGO}`]: { status: 202, corpo: { mensagem: 'Recebemos sua inscrição.' } },
  });
  await page.goto(`/inscricao/${CODIGO}`);
  await expect(page.getByLabel('Nome')).toBeVisible();
  return api;
}

async function irParaASegunda(page: Page) {
  await page.getByLabel('Nome').fill('Pessoa Fictícia');
  await page.getByLabel('WhatsApp com DDD').fill('(11) 98765-4321');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Sobre você', level: 2 })).toBeVisible();
}

const uma = (page: Page, pergunta: string, opcao: string) =>
  page.getByRole('radiogroup', { name: pergunta }).getByRole('radio', { name: opcao, exact: true });
const caixa = async (l: Locator) => (await caixaParada(l))!;
const semRolagemHorizontal = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

const hex = (rgb: string) => `#${(rgb.match(/\d+/g) ?? []).slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
/** Fundo, texto e ✓ de uma opção, como o navegador pinta. */
async function pintura(opcao: Locator, rotulo: string) {
  const fundo = hex(await opcao.evaluate((e) => getComputedStyle(e).backgroundColor));
  const texto = hex(await opcao.getByText(rotulo, { exact: true }).evaluate((e) => getComputedStyle(e).color));
  return { fundo, texto, vistos: await opcao.locator('svg').count() };
}

for (const tema of ['light', 'dark'] as const) {
  const cores = tema === 'light' ? CLARO : ESCURO;
  for (const [nome, cor] of [['Vermelho Intenso', '#C62828'], ['Âmbar', '#A16207'], ['amarelo claro', '#FFF59D'], ['quase preto', '#0A0A0A']]) {
    test(`escolhido na cor da marca, com ✓ e texto legível: ${nome}, ${tema}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: 390, height: 844 });
      const { errosDaPagina } = await abrir(page, cor);
      const peca = marcaParaPeca(cor, [cores.superficie, cores.campo, cores.sobre]).toUpperCase();
      await irParaASegunda(page);
      const escolhas: [Locator, string][] = [
        [uma(page, 'O que você procura?', 'Treino'), 'Treino'], [uma(page, 'Em que tipo de academia', LONGA), LONGA],
        [uma(page, 'Já treina?', 'Sim'), 'Sim'], [page.getByRole('checkbox', { name: 'Quarta' }), 'Quarta'],
      ];
      for (const [opcao, rotulo] of escolhas) {
        const antes = await pintura(opcao, rotulo);
        expect(antes.vistos).toBe(0);
        expect(antes.texto).toBe(cores.texto.toUpperCase());
        await opcao.click();
        await expect(opcao).toHaveAttribute('aria-checked', 'true');
        await page.mouse.move(0, 0);
        const depois = await pintura(opcao, rotulo);
        expect(depois).toMatchObject({ fundo: peca, vistos: 1 });
        expect(contraste(depois.texto, depois.fundo)).toBeGreaterThanOrEqual(4.5);
      }
      // Escala: a nota escolhida e o botão principal vão na mesma cor.
      const nota = uma(page, 'Quanto quer mudar?', '7 de 10');
      await nota.click();
      expect(hex(await nota.evaluate((e) => getComputedStyle(e).backgroundColor))).toBe(peca);
      expect(hex(await page.getByRole('button', { name: 'Enviar inscrição' }).evaluate((e) => getComputedStyle(e).backgroundColor))).toBe(peca);
      expect(errosDaPagina).toEqual([]);
    });
  }

  test(`sem cor definida: a seleção neutra, ${tema}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.setViewportSize({ width: 390, height: 844 });
    await abrir(page, null);
    await irParaASegunda(page);
    const opcao = uma(page, 'O que você procura?', 'Treino');
    await opcao.click();
    expect(await pintura(opcao, 'Treino')).toEqual({ fundo: cores.sobre.toUpperCase(), texto: cores.texto.toUpperCase(), vistos: 1 });
  });
}

for (const largura of [360, 390, 430, 1280, 1440]) {
  test(`lista nos textos longos, grade igual nos curtos, sem rolagem horizontal (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await abrir(page);
    await semRolagemHorizontal(page);
    await irParaASegunda(page);
    // Lista: um quadro por opção, na mesma largura, 48 px no mínimo e 8 px entre eles, com borda também nas não escolhidas.
    const grupo = page.getByRole('radiogroup', { name: 'Em que tipo de academia' });
    const quadros = grupo.getByRole('radio');
    const larguraDoGrupo = (await caixa(grupo)).width;
    // Todas na mesma leitura: a página ainda pode estar rolando para o topo da etapa, e medir uma a uma mistura as posições.
    const lidos = await quadros.evaluateAll((es) => es.map((e) => {
      const { y, width, height } = e.getBoundingClientRect();
      return { y, width, height, borda: getComputedStyle(e).borderTopWidth };
    }));
    expect(lidos.length).toBeGreaterThan(1);
    lidos.forEach((c, i) => {
      expect(Math.abs(c.width - larguraDoGrupo)).toBeLessThanOrEqual(1);
      expect(c.height).toBeGreaterThanOrEqual(48);
      if (i > 0) expect(Math.abs(c.y - lidos[i - 1].y - lidos[i - 1].height - 8)).toBeLessThanOrEqual(0.5);
      expect(c.borda).toBe('1px');
    });
    // Grade: 2 colunas no celular, 3 na tela larga, todas com a mesma altura; a que não cabe ocupa a linha toda.
    const origem = page.getByRole('radiogroup', { name: 'Como conheceu a consultoria?' });
    await expect(async () => {
      const caixas = await Promise.all((await origem.getByRole('radio').all()).map(caixa));
      const total = (await caixa(origem)).width;
      const colunas = caixas.filter((c) => c.width < total - 1);
      const esperada = largura >= 1280 ? (total - 16) / 3 : (total - 8) / 2;
      expect(colunas.length).toBeGreaterThan(3);
      for (const c of colunas) expect(Math.abs(c.width - esperada)).toBeLessThanOrEqual(1);
      for (const c of caixas) expect(Math.abs(c.height - caixas[0].height)).toBeLessThanOrEqual(1);
    }).toPass();
    if (largura < 1280) {
      const influenciador = await caixa(origem.getByRole('radio', { name: 'Influenciador(a) ou atleta do time' }));
      expect(Math.abs(influenciador.width - (await caixa(origem)).width)).toBeLessThanOrEqual(1);
    }
    // "Voltar" no rodapé, na mesma linha de "Enviar inscrição".
    await expect(async () => {
      const [voltar, enviar] = [await caixa(page.getByRole('button', { name: 'Voltar ao contato' })), await caixa(page.getByRole('button', { name: 'Enviar inscrição' }))];
      expect(voltar.x + voltar.width).toBeLessThan(enviar.x);
      expect(Math.abs(voltar.y + voltar.height / 2 - enviar.y - enviar.height / 2)).toBeLessThanOrEqual(4);
    }).toPass();
    await semRolagemHorizontal(page);
    // O "↑" (que surge ao rolar para cima) nunca fica por cima do formulário: some onde não há margem ao lado dele.
    await page.mouse.move(largura / 2, 400);
    await page.mouse.wheel(0, 3000);
    await expect(page.getByRole('button', { name: 'Enviar inscrição' })).toBeInViewport();
    await page.waitForTimeout(200);
    await page.mouse.wheel(0, -60);
    const topo = page.getByRole('button', { name: 'Voltar ao início da página' });
    if (largura < 1440) {
      await page.waitForTimeout(500);
      await expect(topo).toHaveCount(0);
    } else {
      await expect(topo).toBeVisible();
      const [t, e] = [await caixa(topo), await caixa(page.getByRole('button', { name: 'Enviar inscrição' }))];
      expect(t.x).toBeGreaterThanOrEqual(e.x + e.width);
    }
  });
}

test('opcional começa sem nada, desmarca ao tocar de novo e vai vazia; obrigatória não desmarca', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { pedidos, errosDaPagina } = await abrir(page);
  await irParaASegunda(page);
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'Não informar' })).toHaveCount(0);
  await expect(page.getByText('O que você procura? (opcional)', { exact: true })).toBeVisible();
  await expect(page.getByText('Quais dias? (opcional)', { exact: true })).toBeVisible();
  const treino = uma(page, 'O que você procura?', 'Treino');
  await treino.click();
  await expect(treino).toHaveAttribute('aria-checked', 'true');
  await treino.click();
  await expect(treino).toHaveAttribute('aria-checked', 'false');
  const sim = uma(page, 'Já treina?', 'Sim');
  await sim.click();
  await sim.click();
  await expect(sim).toHaveAttribute('aria-checked', 'true');
  // Várias escolhas, pelo teclado também.
  await page.getByRole('checkbox', { name: 'Segunda' }).click();
  await page.getByRole('checkbox', { name: 'Sexta' }).press(' ');
  await uma(page, 'Em que tipo de academia', 'Em casa').click();
  await page.getByRole('button', { name: 'Enviar inscrição' }).click();
  await expect(page.getByRole('heading', { name: 'Inscrição enviada' })).toBeVisible();
  const envio = pedidos.find((p) => p.metodo === 'POST' && p.caminho.startsWith('/publico/inscricoes/'));
  expect(envio?.corpo).toMatchObject({ interesse: null, modalidade: null, previsaoInicio: null, origem: null, respostas: { academia: 'casa', dias: ['seg', 'sex'], treina: true } });
  expect(errosDaPagina).toEqual([]);
});

test('obrigatória faltando: aviso com texto embaixo dela, e a tela rola e foca a primeira que falta', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  await irParaASegunda(page);
  await page.getByRole('button', { name: 'Enviar inscrição' }).click();
  const grupo = page.getByRole('radiogroup', { name: 'Em que tipo de academia' });
  await expect(uma(page, 'Em que tipo de academia', LONGA)).toBeFocused();
  await expect(grupo).toBeInViewport({ ratio: 1 });
  await expect(grupo).toHaveAttribute('aria-invalid', 'true');
  const aviso = page.getByText('Preencha este campo.').first();
  await expect(aviso).toBeInViewport();
  expect((await caixa(aviso)).y).toBeGreaterThan((await caixa(grupo)).y);
  // Responder tira o aviso; a próxima tentativa vai para a que ainda falta.
  await uma(page, 'Em que tipo de academia', LONGA).click();
  await expect(grupo).toHaveAttribute('aria-invalid', 'false');
  await page.getByRole('button', { name: 'Enviar inscrição' }).click();
  await expect(uma(page, 'Já treina?', 'Sim')).toBeFocused();
});

test.describe('navegador de dentro do Instagram no iPhone', () => {
  test.use({ userAgent: INSTAGRAM_IPHONE, viewport: { width: 390, height: 664 } });
  test('Editar, Voltar e recriar a página não perdem nada; ao enviar, nada fica na guia', async ({ page }) => {
    const { errosDaPagina } = await abrir(page);
    page.on('dialog', (d) => void d.accept());
    await irParaASegunda(page);
    await uma(page, 'O que você procura?', 'Treino').click();
    await uma(page, 'Em que tipo de academia', LONGA).click();
    await uma(page, 'Já treina?', 'Não').click();
    await expect(page.getByText('Pessoa Fictícia · (11) 98765-4321')).toBeVisible();

    await page.getByRole('button', { name: 'Editar contato' }).click();
    await expect(page.getByLabel('Nome')).toHaveValue('Pessoa Fictícia');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(uma(page, 'Em que tipo de academia', LONGA)).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Voltar ao contato' }).click();
    await expect(page.getByLabel('Nome')).toHaveValue('Pessoa Fictícia');

    await page.reload();
    await expect(page.getByLabel('Nome')).toHaveValue('Pessoa Fictícia');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(uma(page, 'O que você procura?', 'Treino')).toHaveAttribute('aria-checked', 'true');
    await expect(uma(page, 'Em que tipo de academia', LONGA)).toHaveAttribute('aria-checked', 'true');
    await expect(uma(page, 'Já treina?', 'Não')).toHaveAttribute('aria-checked', 'true');
    await semRolagemHorizontal(page);
    await page.getByRole('button', { name: 'Enviar inscrição' }).click();
    await expect(page.getByRole('heading', { name: 'Inscrição enviada' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.sessionStorage.length)).toBe(0);
    expect(errosDaPagina).toEqual([]);
  });
});

const PADRAO: QuestionarioDetalhe = {
  id: QUESTIONARIO_ID, nome: 'Inscrição', descricao: null, finalidade: 'INSCRICAO', padrao: true, arquivado: false, versaoPublicada: 1,
  publicadoEm: '2026-10-31T12:00:00Z', alteradoDesdePublicacao: false, rascunhoAlteradoEm: '2026-10-31T12:00:00Z', uso: { alunos: 0, pastas: 0, envios: 0 },
  versao: 3, rascunho: PERGUNTAS, versoes: [{ numero: 1, publicadoEm: '2026-10-31T12:00:00Z' }],
} as QuestionarioDetalhe;
const CONFIG: ConfiguracaoInscricao = {
  aberta: true, codigo: CODIGO, link: `https://consultoria.exemplo.test/inscricao/${CODIGO}`, responsavelId: null, texto: null, camposOcultos: [], versao: 4,
} as unknown as ConfiguracaoInscricao;

for (const largura of [390, 1280]) {
  test(`prévias na cor da marca: Planejamento › Inscrição e Marca (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const cor = '#1565C0';
    const marca = { ...MARCA, corPrimaria: cor };
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { marca, permissoes: [...PERMISSOES_TREINADOR, 'QUESTIONARIO_ALTERAR', 'MARCA_ALTERAR'], perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true } })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /inscricoes/configuracao': { corpo: CONFIG },
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /consultoria': (_p, route) => json(route, { marca, versao: 3, diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR' }),
      [`GET /questionarios/${QUESTIONARIO_ID}`]: { corpo: PADRAO },
      [`GET /questionarios/${QUESTIONARIO_ID}/link`]: { corpo: CONFIG_DO_LINK },
    });
    await page.goto(`/treinador/planejamento/questionario/${QUESTIONARIO_ID}`);
    await expect(page.getByRole('heading', { name: 'Perguntas da inscrição', level: 1 })).toBeVisible();
    await page.getByRole('tab', { name: 'Prévia' }).click();
    const opcao = uma(page, 'Em que tipo de academia', LONGA);
    await opcao.click();
    await page.mouse.move(0, 0);
    const pintada = await pintura(opcao, LONGA);
    expect(pintada.vistos).toBe(1);
    expect(pintada.fundo).toBe(marcaParaPeca(cor, [CLARO.superficie, CLARO.campo, CLARO.sobre]).toUpperCase());

    await page.goto('/treinador/marca');
    await page.getByRole('radiogroup', { name: 'Segunda tela da prévia' }).getByRole('radio', { name: 'Quero ser aluno' }).click();
    const previa = page.getByTestId('previa-da-inscricao');
    await expect(previa).toBeVisible();
    await expect(page.getByTestId('previa-de-entrar')).toHaveCount(0);
    // Os dois alternadores cabem no cartão (no celular, um embaixo do outro).
    const alternador = await caixa(page.getByRole('radiogroup', { name: 'Segunda tela da prévia' }));
    expect(alternador.x).toBeGreaterThanOrEqual(0);
    expect(alternador.x + alternador.width).toBeLessThanOrEqual(largura);
    await semRolagemHorizontal(page);
    const escolhida = previa.getByText('Treino e dieta', { exact: true }).locator('..');
    const fundo = () => escolhida.evaluate((e) => getComputedStyle(e).backgroundColor).then(hex);
    expect(await fundo()).toBe(pintada.fundo);
    // Muda junto com a cor escolhida no formulário.
    await page.getByRole('radiogroup', { name: 'Cor da marca' }).getByRole('radio', { name: 'Vermelho intenso' }).click();
    await expect.poll(fundo).toBe('#C62828');
    expect(errosDaPagina).toEqual([]);
  });
}
