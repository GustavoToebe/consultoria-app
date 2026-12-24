import { expect, test, type Page } from '@playwright/test';

import { ALUNO, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { caixaParada, esperarAssentar } from './layoutEstavel';

/**
 * Ajuda em formato de documentação (28/11): página inicial "Começar a usar" (tutorial, passeio, Primeiros passos e a
 * grade dos assuntos, que é o índice da página inicial), índice dos assuntos à esquerda no PC só com um assunto aberto
 * (11/12; seletor "Assunto" no celular), o artigo do assunto com um
 * h3 por tópico e "Nesta página" à direita na tela larga; a busca lista os tópicos com o trecho e Enter abre o primeiro;
 * `?secao=&topico=` abre o artigo no tópico. Tela larga (28/11): sem teto, a grade dos assuntos preenche a coluna principal,
 * o artigo fica centrado nela e, com área a partir de 1760 px (2560 e 3440 com o menu aberto, e a "Largura do conteúdo"
 * Limitada, 1800), as Perguntas frequentes vão para uma coluna à direita, em sanfona,
 * que a busca filtra. Sem rolagem lateral de 390 a 3440 px, nos temas claro e escuro e com o
 * texto maior; o treinador e o aluno têm cada um o seu guia. A fonte de vídeos começa vazia: nada de bloco de vídeo.
 * `CAPTURAS` aponta a pasta das capturas (sem ela, a pasta de resultados de cada teste). Só dados fictícios.
 */
const captura = (nome: string) => (process.env.CAPTURAS ? `${process.env.CAPTURAS}/${nome}` : test.info().outputPath(nome));

const TODAS = [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'AGENDA_LER', 'BIBLIOTECA_LER', 'MODELO_LER', 'FINANCEIRO_LER', 'EQUIPE_LER'];

type Preferencias = { tema?: 'ESCURO'; tamanhoTexto?: 'EXTRA'; larguraConteudo?: 'LIMITADA'; barrasEscuras?: false };

async function preferir(page: Page, id: string, prefs: Preferencias) {
  await page.addInitScript(([chave, valor]) => localStorage.setItem(chave, valor), [`treinos:${id}:preferencias`, JSON.stringify(prefs)] as const);
}

async function abrirTreinador(page: Page, largura: number, opcoes: { prefs?: Preferencias; menuRecolhido?: boolean; caminho?: string } = {}) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  if (opcoes.prefs) await preferir(page, TREINADOR.id, opcoes.prefs);
  if (opcoes.menuRecolhido) await page.addInitScript(() => localStorage.setItem('menu-lateral-recolhido', '1'));
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: TODAS, pagamentosHabilitados: true })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
  });
  await page.goto(opcoes.caminho ?? '/treinador/ajuda', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Ajuda', level: 1 })).toBeVisible();
  return { errosDaPagina };
}

async function abrirAluno(page: Page, largura: number, prefs?: Preferencias) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 900 });
  if (prefs) await preferir(page, ALUNO.id, prefs);
  const { errosDaPagina } = await simularApi(page, await sessaoDeAluno(page));
  await page.goto('/aluno/ajuda', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Ajuda', level: 1 })).toBeVisible();
  return { errosDaPagina };
}

const indice = (page: Page) => page.getByRole('navigation', { name: 'Tópicos da ajuda' });
const nestaPagina = (page: Page) => page.getByRole('navigation', { name: 'Nesta página' });
const seletor = (page: Page) => page.getByRole('button', { name: /^Assunto: .*\. Escolher\.$/ });
const campoDaBusca = (page: Page) => page.getByLabel('Buscar na ajuda');
const resultados = (page: Page) => page.getByRole('list', { name: 'Resultados da busca' });
const artigo = (page: Page, titulo: string) => page.getByRole('heading', { name: titulo, level: 2, exact: true });
const topico = (page: Page, titulo: string) => page.getByRole('heading', { name: titulo, level: 3, exact: true });

/** O "Nesta página" inteiro dentro da janela (o cartão nunca passa da base: a lista rola por dentro). */
async function nestaPaginaCabeNaJanela(page: Page) {
  await expect(async () => {
    const { topo, base, janela } = await nestaPagina(page).evaluate((el) => {
      const b = el.getBoundingClientRect();
      return { topo: b.top, base: b.bottom, janela: window.innerHeight };
    });
    expect(topo).toBeGreaterThanOrEqual(0);
    expect(base).toBeLessThanOrEqual(janela);
  }).toPass({ timeout: 5_000 });
}

async function semRolagemLateral(page: Page) {
  const { documento, janela } = await page.evaluate(() => ({ documento: document.documentElement.scrollWidth, janela: document.documentElement.clientWidth }));
  expect(documento).toBeLessThanOrEqual(janela);
}

test('treinador no PC (1280): página inicial, busca em lista com o trecho, Enter abre o primeiro e "Nenhum resultado" devolve o foco', async ({ page }) => {
  const { errosDaPagina } = await abrirTreinador(page, 1280);
  await expect(artigo(page, 'Começar a usar')).toBeVisible();
  // Página inicial (11/12): sem o índice da esquerda, a grade dos assuntos é o índice.
  await expect(indice(page)).toHaveCount(0);
  await expect(seletor(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Começar o tutorial' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Conhecer o menu' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Início, \d+ tópicos$/ }).first()).toBeVisible();
  await expect(page.getByText(/Vídeos? \(abre fora do app\)/)).toHaveCount(0);
  // O nome acessível começa pelo texto visível (WCAG 2.5.3).
  await expect(page.getByRole('button', { name: /^Abrir o guia \(PDF\)/ })).toBeVisible();
  // Abaixo de ~1190 px de área (1280 com o menu aberto) não há "Nesta página". Com o assunto aberto, o índice aparece com
  // ele marcado, e "Começar a usar" volta à página inicial.
  await page.getByRole('button', { name: /^Início, \d+ tópicos$/ }).click();
  await expect(artigo(page, 'Início')).toBeVisible();
  await expect(indice(page)).toBeVisible();
  await expect(indice(page).getByRole('button', { name: /^Início,/ })).toHaveAttribute('aria-current', 'location');
  await expect(nestaPagina(page)).toHaveCount(0);
  await semRolagemLateral(page);
  await page.screenshot({ path: captura('ajuda-treinador-1280.png') });

  // Sem acento acha "Emissão": a lista traz o assunto, o tópico e o trecho com a palavra.
  await campoDaBusca(page).fill('emissao');
  await expect(page.getByText(/^\d+ resultados?$/)).toBeVisible();
  const achado = resultados(page).getByRole('link', { name: /Achar uma cobrança/ });
  await expect(achado).toBeVisible();
  await expect(achado).toContainText(/emissão/i);
  await campoDaBusca(page).fill('Emissão');
  await expect(achado).toBeVisible();
  await page.screenshot({ path: captura('ajuda-treinador-1280-busca.png') });
  await achado.click();
  await expect(page).toHaveURL(/secao=financeiro&topico=achar-uma-cobranca/);
  await expect(campoDaBusca(page)).toHaveValue('');
  await expect(topico(page, 'Achar uma cobrança')).toBeInViewport();

  // Enter abre o primeiro resultado (o tópico cujo título casa vem primeiro).
  await campoDaBusca(page).fill('trocas para ver');
  await campoDaBusca(page).press('Enter');
  await expect(page).toHaveURL(/secao=inicio&topico=trocas-para-ver/);
  await expect(topico(page, 'Trocas para ver')).toBeInViewport();

  await campoDaBusca(page).fill('xyzzy');
  await expect(page.getByText('Nenhum resultado', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Limpar busca' }).click();
  await expect(campoDaBusca(page)).toBeFocused();
  await expect(campoDaBusca(page)).toHaveValue('');
  expect(errosDaPagina).toEqual([]);
});

const perguntasAoLado = (page: Page) => page.getByRole('complementary', { name: 'Perguntas frequentes' });
const caixaDe = async (alvo: ReturnType<Page['locator']>) => {
  const c = await caixaParada(alvo);
  if (!c) throw new Error('elemento sem caixa');
  return c;
};
/** Borda direita da área da Ajuda (o conjunto ocupa a área toda: cabeçalho e corpo na mesma largura). */
const direitaDoConjunto = async (page: Page) => {
  const c = await caixaDe(page.getByTestId('bloco-da-ajuda'));
  return c.x + c.width;
};
const VAO = 24;

// 28/11 (tela larga, item 7): sem o teto de 1308 px. A coluna das perguntas entra com área (janela - menu de 240 - barra
// de rolagem) a partir de 1760 px: 1920 com o menu aberto (~1665) não tem; 2560 (~2305) e 3440 (~3185) têm.
for (const [largura, comPerguntas] of [[1920, false], [2560, true], [3440, true]] as const) {
  test(`treinador em ${largura}: artigo centrado entre as colunas, "Nesta página" acompanha a rolagem e o índice fica parado`, async ({ page }) => {
    const { errosDaPagina } = await abrirTreinador(page, largura, { caminho: '/treinador/ajuda?secao=inicio' });
    await expect(artigo(page, 'Início')).toBeVisible();
    await expect(nestaPagina(page)).toBeVisible();
    await expect(perguntasAoLado(page)).toHaveCount(comPerguntas ? 1 : 0);
    // Sem faixa vazia antes do título: o índice começa na mesma borda do título "Ajuda" e a coluna de leitura para em 760.
    const titulo = await caixaDe(page.getByRole('heading', { name: 'Ajuda', level: 1 }));
    const caixaDoIndice = await caixaDe(indice(page));
    expect(Math.abs(caixaDoIndice.x - titulo.x)).toBeLessThanOrEqual(8);
    const leitura = await artigo(page, 'Início').evaluate((el) => el.parentElement!.parentElement!.getBoundingClientRect().width);
    expect(leitura).toBeLessThanOrEqual(760);
    // A sobra vira margem igual dos dois lados do grupo artigo + "Nesta página" (nunca um buraco só à direita), e a busca
    // começa na mesma borda do artigo.
    const inicioDoArtigo = (await caixaDe(artigo(page, 'Início'))).x;
    const caixaDaNesta = await caixaDe(nestaPagina(page));
    const fimDaColuna = comPerguntas ? (await caixaDe(perguntasAoLado(page))).x - VAO : await direitaDoConjunto(page);
    const esquerda = inicioDoArtigo - (caixaDoIndice.x + caixaDoIndice.width + VAO);
    const direita = fimDaColuna - (caixaDaNesta.x + caixaDaNesta.width);
    expect(esquerda).toBeGreaterThan(0);
    expect(Math.abs(esquerda - direita)).toBeLessThanOrEqual(4);
    expect(Math.abs((await caixaDe(campoDaBusca(page))).x - inicioDoArtigo)).toBeLessThanOrEqual(4);
    if (comPerguntas) {
      const perguntas = await caixaDe(perguntasAoLado(page));
      expect(perguntas.width).toBeGreaterThanOrEqual(420);
      expect(perguntas.width).toBeLessThanOrEqual(560);
      expect(Math.abs(perguntas.x + perguntas.width - (await direitaDoConjunto(page)))).toBeLessThanOrEqual(2);
    }
    // O cartão "Nesta página" das três telas (`ui/IndiceDeSecoes`), dentro da janela antes e depois de rolar.
    await expect(nestaPagina(page).getByTestId('cartao')).toHaveCount(1);
    await nestaPaginaCabeNaJanela(page);
    const ultimo = nestaPagina(page).getByRole('link').last();
    await ultimo.click();
    await expect(ultimo).toHaveAttribute('aria-current', 'location');
    await expect(page.locator('[id^="ajuda-topico-"]').last()).toBeInViewport();
    await nestaPaginaCabeNaJanela(page);
    // A rolagem até o tópico é animada (sem movimento reduzido) e parte do topo da página (ao abrir, a tela não rola
    // sozinha): a posição é conferida quando a animação termina (fim da página), não no meio dela.
    await esperarAssentar(page, 'css:[id^="ajuda-topico-"]');
    const topoDe = (alvo: ReturnType<Page['locator']>) => alvo.evaluate((el) => el.getBoundingClientRect().top);
    await expect.poll(() => topoDe(indice(page))).toBeLessThan(40);
    expect(await topoDe(indice(page))).toBeGreaterThanOrEqual(0);
    if (comPerguntas) {
      // A coluna das perguntas também fica parada ao rolar.
      await expect.poll(() => topoDe(perguntasAoLado(page))).toBeLessThan(40);
      expect(await topoDe(perguntasAoLado(page))).toBeGreaterThanOrEqual(0);
    }
    await expect(indice(page).getByRole('button', { name: /^Início,/ })).toHaveAttribute('aria-current', 'location');
    await semRolagemLateral(page);
    await page.screenshot({ path: captura(`ajuda-treinador-${largura}-artigo.png`) });
    expect(errosDaPagina).toEqual([]);
  });

  test(`treinador em ${largura}: "Começar a usar" e os assuntos preenchem a coluna principal`, async ({ page }) => {
    const { errosDaPagina } = await abrirTreinador(page, largura);
    await expect(artigo(page, 'Começar a usar')).toBeVisible();
    // Sem o índice da esquerda (11/12): a coluna principal começa na borda do título "Ajuda" e ocupa a largura liberada.
    await expect(indice(page)).toHaveCount(0);
    const inicio = (await caixaDe(page.getByTestId('bloco-da-ajuda'))).x;
    const fim = comPerguntas ? (await caixaDe(perguntasAoLado(page))).x - VAO : await direitaDoConjunto(page);
    // Os cartões de "Começar a usar" numa linha, dividindo a largura toda da coluna.
    const cartoes = page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: /^(Tutorial passo a passo|Conhecer o menu|Primeiros passos)$/ }) });
    const caixas = await Promise.all((await cartoes.all()).map(caixaDe));
    expect(caixas.length).toBeGreaterThanOrEqual(2);
    for (const c of caixas) expect(Math.abs(c.y - caixas[0].y)).toBeLessThan(2);
    expect(Math.abs(caixas[0].x - inicio)).toBeLessThanOrEqual(2);
    expect(Math.abs(caixas[caixas.length - 1].x + caixas[caixas.length - 1].width - fim)).toBeLessThanOrEqual(2);
    // Grade dos assuntos "auto-fill": células de pelo menos 240 px, quantas couberem (antes, no máximo 4).
    const assuntos: { x: number; y: number; width: number }[] = [];
    for (const b of await page.getByRole('button', { name: /, \d+ tópicos?$/ }).all()) {
      const c = await caixaDe(b);
      if (c.x >= inicio - 2) assuntos.push(c);
    }
    const primeiraLinha = assuntos.filter((c) => Math.abs(c.y - assuntos[0].y) < 2);
    // O 1 px que a `ui/Grade` desconta da largura medida (`dominio/colunasDaAjuda.colunasDosAssuntos`).
    expect(primeiraLinha.length).toBe(Math.floor((fim - inicio - 1 + 12) / (240 + 12)));
    for (const c of primeiraLinha) expect(c.width).toBeGreaterThanOrEqual(240);
    const ultimaDaLinha = primeiraLinha[primeiraLinha.length - 1];
    expect(Math.abs(ultimaDaLinha.x + ultimaDaLinha.width - fim)).toBeLessThanOrEqual(2);
    // Com a coluna, as perguntas ficam só nela: fora da grade (e do índice, que só aparece com um assunto aberto).
    await expect(page.getByRole('button', { name: /^Perguntas frequentes, \d+ tópicos$/ })).toHaveCount(comPerguntas ? 0 : 1);
    await semRolagemLateral(page);
    await page.screenshot({ path: captura(`ajuda-treinador-${largura}-inicio.png`) });
    expect(errosDaPagina).toEqual([]);
  });
}

test('treinador em 3440: as 14 perguntas em sanfona à direita, e a busca filtra os assuntos e as perguntas', async ({ page }) => {
  const { errosDaPagina } = await abrirTreinador(page, 3440);
  const coluna = perguntasAoLado(page);
  await expect(coluna.getByRole('heading', { name: 'Perguntas frequentes', level: 2 })).toBeVisible();
  await expect(coluna.getByText('14 perguntas')).toBeVisible();
  await expect(coluna.getByRole('button', { expanded: false })).toHaveCount(14);
  // Abrir uma pergunta mostra a resposta; tocar de novo fecha.
  const primeira = coluna.getByRole('button', { name: 'Editei um plano e o aluno ainda vê o antigo.' });
  await primeira.click();
  await expect(primeira).toHaveAttribute('aria-expanded', 'true');
  await expect(coluna.getByText(/só vê o que está publicado/)).toBeVisible();
  await page.screenshot({ path: captura('ajuda-treinador-3440-perguntas.png') });
  await primeira.click();
  await expect(primeira).toHaveAttribute('aria-expanded', 'false');

  // "senha" casa com tópicos dos assuntos (na lista) e com perguntas (na coluna, já abertas); a lista não repete as perguntas.
  await campoDaBusca(page).fill('senha');
  await expect(resultados(page).getByRole('link').first()).toBeVisible();
  await expect(resultados(page).getByText('Perguntas frequentes', { exact: true })).toHaveCount(0);
  await expect(coluna.getByText(/^\d+ de 14$/)).toBeVisible();
  const achadas = coluna.getByRole('button', { expanded: true });
  await expect(achadas.first()).toBeVisible();
  await expect(coluna.getByRole('button', { expanded: false })).toHaveCount(0);
  expect(await achadas.count()).toBeLessThan(14);
  await page.screenshot({ path: captura('ajuda-treinador-3440-busca.png') });

  // Nada casa: o vazio na coluna principal e na das perguntas.
  await campoDaBusca(page).fill('xyzzy');
  await expect(page.getByText('Nenhum resultado', { exact: true }).first()).toBeVisible();
  await expect(coluna.getByText('Nenhuma pergunta com essa busca.')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar busca' }).click();
  await expect(coluna.getByRole('button', { expanded: false })).toHaveCount(14);

  // O endereço de uma pergunta (vindo da busca numa tela menor) abre a página inicial com aquela pergunta aberta na coluna.
  await page.goto('/treinador/ajuda?secao=perguntas&topico=o-aluno-nao-consegue-entrar', { waitUntil: 'domcontentloaded' });
  await expect(artigo(page, 'Começar a usar')).toBeVisible();
  await expect(coluna.getByRole('button', { name: 'O aluno não consegue entrar.' })).toHaveAttribute('aria-expanded', 'true');
  await semRolagemLateral(page);
  expect(errosDaPagina).toEqual([]);
});

test('treinador em 3440 com a "Largura do conteúdo" Limitada (1800): a coluna das perguntas aparece no bloco de 1800', async ({ page }) => {
  const { errosDaPagina } = await abrirTreinador(page, 3440, { prefs: { larguraConteudo: 'LIMITADA' } });
  await expect(artigo(page, 'Começar a usar')).toBeVisible();
  const coluna = perguntasAoLado(page);
  await expect(coluna).toBeVisible();
  await expect(coluna.getByRole('button', { expanded: false })).toHaveCount(14);
  await expect(page.getByRole('button', { name: /^Perguntas frequentes, \d+ tópicos$/ })).toHaveCount(0);
  const bloco = await caixaDe(page.getByTestId('bloco-da-ajuda'));
  expect(Math.abs(bloco.width - 1800)).toBeLessThanOrEqual(1);
  const perguntas = await caixaDe(coluna);
  expect(perguntas.width).toBeGreaterThanOrEqual(420);
  expect(perguntas.width).toBeLessThanOrEqual(560);
  expect(Math.abs(perguntas.x + perguntas.width - (bloco.x + bloco.width))).toBeLessThanOrEqual(2);
  await semRolagemLateral(page);
  await page.screenshot({ path: captura('ajuda-treinador-3440-limitada.png') });
  expect(errosDaPagina).toEqual([]);
});

// Regra do "Nesta página" (a mesma do índice dos termos, `dominio/termos.secaoAtiva`): no topo, o primeiro; ao rolar, o
// tópico cujo título passou de 30% da altura da janela; o clique marca na hora e vale até a próxima rolagem à mão; no fim,
// o último. 1920 com o menu aberto: "Nesta página" sem a coluna das perguntas.
test('treinador em 1920: "Nesta página" pela linha de 30%, o clique vale até rolar à mão e o fim marca o último', async ({ page }) => {
  const { errosDaPagina } = await abrirTreinador(page, 1920, { caminho: '/treinador/ajuda?secao=inicio' });
  await expect(artigo(page, 'Início')).toBeVisible();
  const itens = nestaPagina(page).getByRole('link');
  expect(await itens.count()).toBeGreaterThanOrEqual(5);
  await expect(itens.first()).toHaveAttribute('aria-current', 'location');
  // Sem clicar: rola só até o título do 2º tópico ficar um pouco acima da linha de 30% (a página não chega ao fim).
  const chegouAoFim = await page.locator('[id^="ajuda-topico-"]').nth(1).evaluate((h) => {
    let el = h.parentElement;
    while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
    if (!el) return true;
    el.scrollTop = Math.max(1, el.scrollTop + h.getBoundingClientRect().top - window.innerHeight * 0.28);
    return el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
  });
  expect(chegouAoFim).toBe(false);
  await expect(itens.nth(1)).toHaveAttribute('aria-current', 'location');
  await expect(itens.first()).not.toHaveAttribute('aria-current', 'location');
  // O clique marca na hora, sem esperar a rolagem que ele provoca, e a rolagem animada não tira a marca.
  await itens.nth(3).click();
  expect(await itens.nth(3).getAttribute('aria-current')).toBe('location');
  await expect(page.locator('[id^="ajuda-topico-"]').nth(3)).toBeInViewport();
  await expect(itens.nth(3)).toHaveAttribute('aria-current', 'location');
  // A rolagem suave do clique ainda corre quando o tópico entra na janela: a roda só vale depois que ela assenta
  // (a animação do navegador desfaz uma rolagem dada no meio dela).
  let ultimoTopo = -1;
  await expect.poll(async () => {
    const topo = await page.locator('[id^="ajuda-topico-"]').nth(3).evaluate((h) => {
      let el = h.parentElement;
      while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
      return el ? el.scrollTop : 0;
    });
    const parou = topo === ultimoTopo;
    ultimoTopo = topo;
    return parou;
  }, { intervals: [250] }).toBe(true);
  // A rolagem à mão (roda do mouse sobre o artigo) até o fim solta o clique e marca o último.
  const texto = await caixaDe(artigo(page, 'Início'));
  await page.mouse.move(texto.x + texto.width / 2, 500);
  await page.mouse.wheel(0, 20000);
  await expect(itens.last()).toHaveAttribute('aria-current', 'location');
  expect(errosDaPagina).toEqual([]);
});

test('treinador em 1920: as perguntas frequentes continuam um assunto da grade e do índice', async ({ page }) => {
  const { errosDaPagina } = await abrirTreinador(page, 1920);
  await expect(perguntasAoLado(page)).toHaveCount(0);
  await page.getByRole('button', { name: /^Perguntas frequentes, \d+ tópicos$/ }).click();
  await expect(artigo(page, 'Perguntas frequentes')).toBeVisible();
  await expect(indice(page).getByRole('button', { name: /^Perguntas frequentes,/ })).toHaveAttribute('aria-current', 'location');
  await expect(topico(page, 'O aluno não consegue entrar.')).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('o "Saiba mais" abre o artigo no tópico, destacado por um instante', async ({ page }) => {
  const { errosDaPagina } = await abrirTreinador(page, 1440, { caminho: '/treinador/ajuda?secao=inicio&topico=graficos' });
  await expect(artigo(page, 'Início')).toBeVisible();
  await expect(topico(page, 'Gráficos')).toBeInViewport();
  // Deep-link antigo, só com a seção: o artigo no topo.
  await page.goto('/treinador/ajuda?secao=consultoria', { waitUntil: 'domcontentloaded' });
  await expect(artigo(page, 'Consultoria')).toBeInViewport();
  // Seção que não existe: a página inicial.
  await page.goto('/treinador/ajuda?secao=nao-existe', { waitUntil: 'domcontentloaded' });
  await expect(artigo(page, 'Começar a usar')).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('treinador no celular (390): seletor de assunto no topo, sem índice e sem rolagem lateral', async ({ page }) => {
  const { errosDaPagina } = await abrirTreinador(page, 390);
  await expect(indice(page)).toHaveCount(0);
  await expect(seletor(page)).toBeVisible();
  await semRolagemLateral(page);
  await page.screenshot({ path: captura('ajuda-treinador-390.png') });
  await seletor(page).click();
  await page.getByRole('option', { name: /Agenda presencial/ }).click();
  await expect(artigo(page, 'Agenda presencial')).toBeVisible();
  await semRolagemLateral(page);
  await page.screenshot({ path: captura('ajuda-treinador-390-artigo.png') });
  expect(errosDaPagina).toEqual([]);
});

test('treinador no tema escuro e com o texto maior (1280 e 390): sem rolagem lateral', async ({ page }) => {
  const { errosDaPagina } = await abrirTreinador(page, 1280, { prefs: { tema: 'ESCURO', tamanhoTexto: 'EXTRA' } });
  await campoDaBusca(page).fill('lote');
  await expect(resultados(page).getByRole('link', { name: /Registrar pagamentos em lote/ })).toBeVisible();
  await semRolagemLateral(page);
  await page.screenshot({ path: captura('ajuda-treinador-1280-escuro-extra.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(seletor(page)).toBeVisible();
  await semRolagemLateral(page);
  await page.screenshot({ path: captura('ajuda-treinador-390-escuro-extra.png') });
  expect(errosDaPagina).toEqual([]);
});

test('aluno: guia próprio, busca e seletor no celular', async ({ page }) => {
  const { errosDaPagina } = await abrirAluno(page, 390);
  await expect(seletor(page)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Comunidade, \d+ tópicos$/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Financeiro \(cobrar seus alunos\)/ })).toHaveCount(0);
  await expect(page.getByText(/Vídeos? \(abre fora do app\)/)).toHaveCount(0);
  await semRolagemLateral(page);
  await page.screenshot({ path: captura('ajuda-aluno-390.png') });
  await campoDaBusca(page).fill('colecoes');
  await expect(resultados(page).getByRole('link', { name: /Comunidade/ }).first()).toBeVisible();
  await semRolagemLateral(page);
  await page.screenshot({ path: captura('ajuda-aluno-390-busca.png') });
  expect(errosDaPagina).toEqual([]);
});

test('aluno no PC (1280, escuro): a grade abre o assunto, o índice aparece ao lado e sem rolagem lateral', async ({ page }) => {
  const { errosDaPagina } = await abrirAluno(page, 1280, { tema: 'ESCURO' });
  await expect(indice(page)).toHaveCount(0);
  await page.getByRole('button', { name: /^Sem internet,/ }).click();
  await expect(indice(page)).toBeVisible();
  await expect(artigo(page, 'Sem internet')).toBeInViewport();
  await expect(indice(page).getByRole('button', { name: /^Sem internet,/ })).toHaveAttribute('aria-current', 'location');
  await semRolagemLateral(page);
  await page.screenshot({ path: captura('ajuda-aluno-1280-escuro.png') });
  expect(errosDaPagina).toEqual([]);
});

for (const tema of [undefined, 'ESCURO'] as const) test(`aluno em 3440${tema ? ' (escuro)' : ''}: as perguntas do guia dele à direita, sem rolagem lateral`, async ({ page }) => {
  const { errosDaPagina } = await abrirAluno(page, 3440, tema ? { tema } : undefined);
  const coluna = perguntasAoLado(page);
  await expect(coluna.getByRole('button', { expanded: false })).toHaveCount(8);
  await expect(coluna.getByRole('button', { name: 'Esqueci a senha.' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Perguntas frequentes, \d+ tópicos$/ })).toHaveCount(0);
  await semRolagemLateral(page);
  await page.screenshot({ path: captura(`ajuda-aluno-3440${tema ? '-escuro' : ''}.png`) });
  expect(errosDaPagina).toEqual([]);
});

// Capturas (só com `E2E_CAPTURAS`, fora do git): o artigo "Início" nas quatro larguras e nos dois temas (em 1366 não há
// "Nesta página": a área fica abaixo de 1188 px).
const CAPTURAS = process.env.E2E_CAPTURAS;
for (const largura of [1366, 1920, 2560, 3440]) {
  for (const tema of ['claro', 'escuro'] as const) {
    test(`captura da ajuda ${largura}, ${tema}`, async ({ page }) => {
      test.skip(!CAPTURAS, 'sem E2E_CAPTURAS');
      await abrirTreinador(page, largura, { caminho: '/treinador/ajuda?secao=inicio', ...(tema === 'escuro' ? { prefs: { tema: 'ESCURO' } } : {}) });
      await expect(artigo(page, 'Início')).toBeVisible();
      if (largura >= 1920) await nestaPaginaCabeNaJanela(page);
      else await expect(nestaPagina(page)).toHaveCount(0);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${CAPTURAS}/ajuda-${largura}-${tema}.png` });
    });
  }
}

test('treinador em 1920 numa janela baixa (560): o "Nesta página" cabe na janela e o último tópico ainda se alcança', async ({ page }) => {
  await abrirTreinador(page, 1920, { caminho: '/treinador/ajuda?secao=inicio' });
  await page.setViewportSize({ width: 1920, height: 560 });
  await expect(artigo(page, 'Início')).toBeVisible();
  await nestaPaginaCabeNaJanela(page);
  const ultimo = nestaPagina(page).getByRole('link').last();
  await ultimo.scrollIntoViewIfNeeded();
  await ultimo.click();
  await expect(ultimo).toHaveAttribute('aria-current', 'location');
  await nestaPaginaCabeNaJanela(page);
});

// Pedido de 11/12 (`docs/planos/ajuda-sem-faixa-11-12.md`): a página inicial sem o índice da esquerda (a grade é o índice)
// e com a grade na largura liberada; o índice só com um assunto aberto, com ele marcado; as colunas laterais na altura
// disponível (terminam junto com o centro ou 16 px acima da base da janela, nunca no meio), rolando por dentro com a barra
// fina do app; as setas das perguntas frequentes na mesma posição horizontal.

/** Base de cada coluna lateral visível e o limite dela: a base da coluna principal ou a da janela (menos o respiro de 16). */
async function basesDasLaterais(page: Page) {
  return page.evaluate(() => {
    const fimDoCentro = document.querySelector('[data-testid="principal-da-ajuda"]')!.getBoundingClientRect().bottom;
    const laterais = [...document.querySelectorAll<HTMLElement>('[aria-label="Tópicos da ajuda"], [aria-label="Perguntas frequentes"][role="complementary"]')];
    return laterais.map((el) => ({ nome: el.getAttribute('aria-label')!, topo: el.getBoundingClientRect().top, base: el.getBoundingClientRect().bottom, fimDoCentro, janela: window.innerHeight }));
  });
}

async function lateraisSemFaixa(page: Page, esperadas: number) {
  await expect(async () => {
    const bases = await basesDasLaterais(page);
    expect(bases).toHaveLength(esperadas);
    for (const b of bases) {
      // Termina junto com o centro (página mais baixa que a janela) ou 16 px acima da base da janela, nunca no meio.
      const limite = Math.min(b.fimDoCentro, b.janela - 16);
      expect(Math.abs(b.base - limite), `${b.nome}: base ${Math.round(b.base)}, centro ${Math.round(b.fimDoCentro)}, janela ${b.janela}`).toBeLessThanOrEqual(2);
    }
  }).toPass({ timeout: 5_000 });
}

/** Rola a página (a rolagem da `Tela`, a que contém o bloco) até o fim. */
async function rolarAteOFim(page: Page) {
  await page.getByTestId('bloco-da-ajuda').evaluate((bloco) => {
    let el = bloco.parentElement;
    while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
    if (el) el.scrollTop = el.scrollHeight;
  });
}

for (const largura of [1280, 1920] as const) {
  test(`pedido 11/12 em ${largura}: página inicial sem o índice, grade na largura; assunto aberto com o índice marcado e as laterais sem faixa`, async ({ page }) => {
    const { errosDaPagina } = await abrirTreinador(page, largura);
    await expect(artigo(page, 'Começar a usar')).toBeVisible();
    await expect(indice(page)).toHaveCount(0);
    // A grade começa na borda do bloco (onde ficava o índice) e a última célula da linha encosta na borda direita.
    const bloco = await caixaDe(page.getByTestId('bloco-da-ajuda'));
    const celulas = await Promise.all((await page.getByRole('button', { name: /, \d+ tópicos?$/ }).all()).map(caixaDe));
    const primeiraLinha = celulas.filter((c) => Math.abs(c.y - celulas[0].y) < 2);
    expect(Math.abs(primeiraLinha[0].x - bloco.x)).toBeLessThanOrEqual(2);
    const ultima = primeiraLinha[primeiraLinha.length - 1];
    expect(Math.abs(ultima.x + ultima.width - (bloco.x + bloco.width))).toBeLessThanOrEqual(2);
    for (const c of primeiraLinha) expect(Math.abs(c.width - primeiraLinha[0].width)).toBeLessThanOrEqual(1);

    // A grade abre o assunto: o índice aparece com ele marcado.
    await page.getByRole('button', { name: /^Financeiro \(cobrar seus alunos\), \d+ tópicos$/ }).click();
    await expect(artigo(page, 'Financeiro (cobrar seus alunos)')).toBeVisible();
    await expect(indice(page)).toBeVisible();
    await expect(indice(page).getByRole('button', { name: /^Financeiro \(cobrar seus alunos\),/ })).toHaveAttribute('aria-current', 'location');
    await expect(indice(page).getByRole('button', { name: 'Começar a usar' })).not.toHaveAttribute('aria-current', 'location');
    // O índice vai até a base da janela (o artigo é mais alto que ela), no topo e depois de rolar até o fim; a lista rola
    // por dentro com a barra fina.
    await lateraisSemFaixa(page, 1);
    // A lista rola por dentro com a barra fina do app (`global.css`, `data-rolagem-fina`), não a nativa com setas.
    const lista = indice(page).locator('[data-rolagem-fina]');
    await expect(lista).toHaveCount(1);
    expect(await lista.evaluate((el) => getComputedStyle(el).overflowY)).toBe('auto');
    await rolarAteOFim(page);
    await lateraisSemFaixa(page, 1);
    // "Começar a usar" no índice volta à página inicial, sem o índice.
    await indice(page).getByRole('button', { name: 'Começar a usar' }).click();
    await expect(artigo(page, 'Começar a usar')).toBeVisible();
    await expect(indice(page)).toHaveCount(0);
    await semRolagemLateral(page);
    expect(errosDaPagina).toEqual([]);
  });
}

test('pedido 11/12 em 1920 com o menu recolhido: perguntas frequentes na altura da área, abrindo e fechando, com as setas alinhadas', async ({ page }) => {
  const { errosDaPagina } = await abrirTreinador(page, 1920, { menuRecolhido: true });
  const coluna = perguntasAoLado(page);
  await expect(coluna.getByRole('button', { expanded: false })).toHaveCount(14);
  await expect(indice(page)).toHaveCount(0);
  // Página inicial: centro e perguntas; a coluna termina junto com o centro ou na base da janela.
  await lateraisSemFaixa(page, 1);
  // A seta de cada pergunta (a de título longo, que quebra linha, também) na mesma posição horizontal, à direita.
  const direitas = await coluna.getByRole('button').evaluateAll((botoes) => botoes.map((b) => b.querySelector('svg')!.getBoundingClientRect().right));
  expect(direitas).toHaveLength(14);
  expect(Math.max(...direitas) - Math.min(...direitas)).toBeLessThanOrEqual(2);
  const caixaDaColuna = await caixaDe(coluna);
  expect(caixaDaColuna.x + caixaDaColuna.width - Math.max(...direitas)).toBeLessThan(48);
  const longa = coluna.getByRole('button', { name: /^Apareceu "Seu plano permite/ });
  // O título longo quebra em duas linhas (o botão tem 44 de altura mínima, então mede-se o texto: 2 × 21 px).
  expect(await longa.evaluate((b) => b.querySelector('div[dir], div')!.getBoundingClientRect().height)).toBeGreaterThan(30);
  // Abre e fecha; aberta, a seta continua na mesma coluna.
  await longa.click();
  await expect(longa).toHaveAttribute('aria-expanded', 'true');
  const aberta = await longa.evaluate((b) => b.querySelector('svg')!.getBoundingClientRect().right);
  expect(Math.abs(aberta - direitas[0])).toBeLessThanOrEqual(2);
  await longa.click();
  await expect(longa).toHaveAttribute('aria-expanded', 'false');
  // Com um assunto aberto: índice, artigo e perguntas; as duas laterais vão até a base da janela.
  await page.getByRole('button', { name: /^Alunos, \d+ tópicos$/ }).click();
  await expect(artigo(page, 'Alunos')).toBeVisible();
  await lateraisSemFaixa(page, 2);
  await rolarAteOFim(page);
  await lateraisSemFaixa(page, 2);
  await semRolagemLateral(page);
  expect(errosDaPagina).toEqual([]);
});

test('pedido 11/12 no tema escuro: a barra fina segue "Barras de rolagem escuras" (desligada, fica clara)', async ({ page }) => {
  const barra = (p: Page) => indice(p).locator('[data-rolagem-fina]');
  await abrirTreinador(page, 1280, { prefs: { tema: 'ESCURO' }, caminho: '/treinador/ajuda?secao=financeiro' });
  // Ligada (padrão): a barra nas cores do tema escuro.
  await expect(barra(page)).toHaveAttribute('data-rolagem-fina', 'tema');
  const outra = await page.context().newPage();
  await abrirTreinador(outra, 1280, { prefs: { tema: 'ESCURO', barrasEscuras: false }, caminho: '/treinador/ajuda?secao=financeiro' });
  await expect(barra(outra)).toHaveAttribute('data-rolagem-fina', 'clara');
  // A regra da barra (sem setas, nas cores do tema) chegou à página com o CSS global.
  const temARegra = await outra.evaluate(() => [...document.styleSheets].some((f) => {
    try { return [...f.cssRules].some((r) => r.cssText.includes('data-rolagem-fina="clara"')); } catch { return false; }
  }));
  expect(temARegra).toBe(true);
});

test('pedido 11/12 no celular (390): sem o índice da esquerda, o seletor e a grade continuam', async ({ page }) => {
  const { errosDaPagina } = await abrirTreinador(page, 390);
  await expect(indice(page)).toHaveCount(0);
  await expect(seletor(page)).toBeVisible();
  await page.getByRole('button', { name: /^Alunos, \d+ tópicos$/ }).click();
  await expect(artigo(page, 'Alunos')).toBeVisible();
  await expect(indice(page)).toHaveCount(0);
  await semRolagemLateral(page);
  expect(errosDaPagina).toEqual([]);
});
