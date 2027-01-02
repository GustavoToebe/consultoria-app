import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

import { abrir, APARENCIA, botao, campo, capturar, doAgente, enviar, painel, PERMISSOES, RESPOSTA, SALDO } from './agente-treinador.dados';
import { ALUNO, erroApi, json, MARCA, sessao, simularApi } from './api-falsa';
import { ALUNO_ID, PLANO_ID } from './editor-inspetor.dados';
import { CLARO, ESCURO } from '../src/tema/tokens';
import { caixaParada } from './layoutEstavel';

/**
 * O balão do assistente e a janela que abre dele: mover, esconder, desfazer, trazer de volta, recarregar, não cobrir as ações
 * da tela, continuar entre telas e o símbolo oficial. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const FICHA = `/treinador/alunos/${ALUNO_ID}`;
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const caixa = async (l: Locator) => (await caixaParada(l))!;
const encosta = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const sino = (page: Page) => page.getByRole('button', { name: /^Notificações/ });
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/** Leva o balão com o mouse até o ponto (o centro dele). */
async function arrastar(page: Page, para: { x: number; y: number }) {
  const b = await caixa(botao(page));
  await page.mouse.move(b.x + 28, b.y + 28);
  await page.mouse.down();
  await page.mouse.move(b.x + 8, b.y + 8, { steps: 4 });
  await page.mouse.move(para.x, para.y, { steps: 8 });
  await page.mouse.up();
}

/** Uma resposta que só sai quando o teste manda. */
function respostaPresa(corpo: object = RESPOSTA) {
  let soltar: () => void = () => undefined;
  const espera = new Promise<void>((ok) => { soltar = ok; });
  return { rota: async (_p: unknown, route: Route) => { await espera; await json(route, corpo).catch(() => undefined); }, soltar };
}

for (const largura of [360, 390, 430, 1280, 1366, 1920, 2560, 3440]) {
  test(`o balão fica no canto, longe das ações, e a conversa cabe em ${largura} px`, async ({ page }) => {
    const api = await abrir(page, { largura, caminho: FICHA });
    await expect(botao(page)).toBeVisible();
    // Com o balão, nenhum ícone no topo.
    await expect(botao(page)).toHaveCount(1);
    const b = await caixa(botao(page));
    expect([b.width, b.height]).toEqual([56, 56]);
    expect(Math.round(largura - b.x - b.width)).toBe(24);
    if (largura >= 768) expect(Math.round(900 - b.y - b.height)).toBe(24);
    else expect(b.y + b.height).toBeLessThan((await caixa(page.getByRole('link', { name: 'Perfil' }).first())).y);
    expect(await semRolagemLateral(page)).toBe(true);
    await capturar(page, `balao-${largura}`);
    await botao(page).click();
    const p = painel(page, largura);
    await expect(campo(page)).toBeVisible();
    await expect(botao(page)).toHaveCount(0);
    const j = await caixa(p);
    expect(j.x).toBeGreaterThanOrEqual(0);
    expect(j.y).toBeGreaterThanOrEqual(0);
    expect(j.x + j.width).toBeLessThanOrEqual(largura);
    expect(j.y + j.height).toBeLessThanOrEqual(900);
    if (largura >= 768) expect([j.width, j.height]).toEqual([400, 640]);
    else expect(j.width).toBe(largura);
    expect(await semRolagemLateral(page)).toBe(true);
    await capturar(page, `conversa-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('arrasta, encosta na lateral mais perto e recarregar mantém', async ({ page }) => {
  await abrir(page, { largura: 1280, caminho: FICHA });
  await expect(botao(page)).toBeVisible();
  const menu = (await caixa(page.getByTestId('balao-do-assistente').locator('xpath=..'))).x;
  await arrastar(page, { x: 420, y: 400 });
  await expect.poll(async () => Math.round((await caixa(botao(page))).x - menu)).toBe(24);
  // Soltar o arraste não abre a conversa.
  await expect(campo(page)).toHaveCount(0);
  const { y } = await caixa(botao(page));
  // O arraste só começa depois de 6 px de movimento.
  expect(Math.abs(y - 372)).toBeLessThanOrEqual(8);
  await page.reload();
  await expect.poll(async () => Math.round((await caixa(botao(page))).x - menu)).toBe(24);
  expect(Math.round((await caixa(botao(page))).y)).toBe(Math.round(y));
  // A janela abre do lado do balão.
  await botao(page).click();
  await expect.poll(async () => Math.round((await caixa(painel(page, 1280))).x - menu)).toBe(24);
  await capturar(page, 'conversa-a-esquerda-1280');
});

test('esconde pelo ✕, desfaz, esconde de novo, recarrega e volta pela conversa', async ({ page }) => {
  await abrir(page, { largura: 1280, caminho: FICHA });
  await botao(page).hover();
  await expect(page.getByText('Falar com o Over', { exact: true })).toBeVisible();
  await capturar(page, 'balao-com-mouse-1280');
  await page.getByRole('button', { name: 'Esconder balão' }).click();
  await expect(page.getByText('O Over agora fica aqui em cima')).toBeVisible();
  await expect(page.getByTestId('balao-do-assistente')).toHaveCount(0);
  await expect(botao(page)).toHaveCount(1);
  // Ao lado do sino.
  const [i, s] = [await caixa(botao(page)), await caixa(sino(page))];
  expect(Math.abs(i.y - s.y)).toBeLessThanOrEqual(2);
  expect(Math.abs(s.x - i.x - i.width)).toBeLessThanOrEqual(8);
  await capturar(page, 'balao-escondido-1280');
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByTestId('balao-do-assistente')).toBeVisible();
  await expect(botao(page)).toHaveCount(1);

  await botao(page).hover();
  await page.getByRole('button', { name: 'Esconder balão' }).click();
  await page.reload();
  await expect(botao(page)).toBeVisible();
  await expect(page.getByTestId('balao-do-assistente')).toHaveCount(0);
  await botao(page).click();
  await page.getByRole('button', { name: 'Mais opções do assistente' }).click();
  await page.getByRole('button', { name: /^Mostrar balão/ }).click();
  await page.getByRole('button', { name: 'Minimizar conversa' }).click();
  await expect(page.getByTestId('balao-do-assistente')).toBeVisible();
});

test('celular: segurar o balão abre o menu, que troca de lado e esconde', async ({ page }) => {
  await abrir(page, { largura: 390, caminho: FICHA });
  await botao(page).click({ delay: 700 });
  const menu = page.getByRole('dialog', { name: 'Over' });
  await expect(menu.getByRole('button', { name: /^Esconder balão/ })).toBeVisible();
  await capturar(page, 'menu-do-balao-390');
  await menu.getByRole('button', { name: /^Passar o balão para a esquerda/ }).click();
  await expect.poll(async () => Math.round((await caixa(botao(page))).x)).toBe(24);
  await botao(page).click({ delay: 700 });
  await menu.getByRole('button', { name: /^Esconder balão/ }).click();
  await expect(page.getByTestId('balao-do-assistente')).toHaveCount(0);
  await expect(botao(page)).toBeVisible();
  await capturar(page, 'balao-escondido-390');
});

for (const largura of [390, 1280]) {
  test(`não cobre a barra de salvar, o "↑" nem o fim da página em ${largura} px`, async ({ page }) => {
    await abrir(page, { largura, permissoes: [...PERMISSOES, 'MARCA_ALTERAR'], caminho: APARENCIA });
    await page.getByRole('radio', { name: 'Parceiro' }).click();
    const salvar = page.getByRole('button', { name: 'Salvar assistente' });
    await expect(salvar).toBeVisible();
    await expect.poll(async () => encosta(await caixa(botao(page)), await caixa(salvar))).toBe(false);
    await capturar(page, `balao-e-barra-de-salvar-${largura}`);
    // O editor de treino rola bastante: o "↑" aparece e o balão sobe acima dele; no fim, nada fica embaixo do balão.
    await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
    await expect(botao(page)).toBeVisible();
    await page.setViewportSize({ width: largura, height: 420 });
    await page.mouse.move(largura - 200, 200);
    for (let i = 0; i < 12; i += 1) await page.mouse.wheel(0, 400);
    const topo = page.getByRole('button', { name: 'Voltar ao início da página' });
    if (await topo.count()) await expect.poll(async () => encosta(await caixa(botao(page)), await caixa(topo))).toBe(false);
    await capturar(page, `balao-no-fim-${largura}`);
    const b = await caixa(botao(page));
    const embaixo = await page.evaluate((r) => {
      const fora = (el: Element) => !el.closest('[data-testid="balao-do-assistente"]');
      return [...document.querySelectorAll('[role="button"],button,a[href],input')].filter(fora).filter((el) => {
        const c = el.getBoundingClientRect();
        if (!c.width || c.bottom < 0 || c.top > window.innerHeight) return false;
        // Coberto de verdade: o centro do controle está debaixo do balão.
        const [x, y] = [c.left + c.width / 2, c.top + c.height / 2];
        return x > r.x && x < r.x + r.width && y > r.y && y < r.y + r.height;
      }).map((el) => el.getAttribute('aria-label') ?? el.textContent);
    }, b);
    expect(embaixo).toEqual([]);
  });

  test(`minimizada durante a resposta, trocando de tela, e aberta de novo em ${largura} px`, async ({ page }) => {
    const presa = respostaPresa();
    const api = await abrir(page, { largura, caminho: FICHA, rotas: { 'POST /agente/conversas/{id}/mensagens': presa.rota } });
    await botao(page).click();
    await campo(page).fill('Troque o supino');
    await enviar(page).click();
    // Lido de uma vez, sem repetir: quando o botão apaga o foco já está na conversa, senão o Esc logo em seguida cai fora.
    // No celular não fica no campo, para o teclado não cobrir a resposta.
    expect(await campo(page).evaluate((el) => el === document.activeElement)).toBe(largura >= 768);
    await expect(painel(page, largura).getByRole('status', { name: 'Respondendo' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Parar a resposta' })).toBeVisible();
    await capturar(page, `pensando-${largura}`);
    await page.keyboard.press('Escape');
    await expect(campo(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Falar com o Over. Respondendo' })).toBeFocused();
    await expect(page.getByTestId('over-respondendo')).toBeAttached();
    await capturar(page, `balao-respondendo-${largura}`);
    await page.getByRole('link', { name: 'Alunos', exact: true }).first().click();
    await expect(page).toHaveURL(/\/treinador\/alunos$/);
    presa.soltar();
    await expect(page.getByRole('button', { name: 'Falar com o Over. Resposta nova' })).toBeVisible();
    await expect(page.getByTestId('over-respondeu')).toBeAttached();
    await capturar(page, `balao-respondeu-${largura}`);
    await botao(page).click();
    await expect(painel(page, largura).getByText(RESPOSTA.resposta)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Falar com o Over', exact: true })).toBeVisible();
    expect(api.pedidos.filter((p) => p.caminho.endsWith('/mensagens'))).toHaveLength(1);
  });

  test(`"Parar" para no servidor, mostra o que gastou e dá para avaliar a resposta seguinte em ${largura} px`, async ({ page }) => {
    const presa = respostaPresa({ ...RESPOSTA, proposta: null, resposta: 'Você parou.' });
    const api = await abrir(page, {
      largura, caminho: FICHA,
      rotas: {
        'POST /agente/conversas/{id}/mensagens': presa.rota,
        'POST /agente/conversas/{id}/parar': (_p, route) => { presa.soltar(); return route.fulfill({ status: 204 }); },
      },
    });
    await botao(page).click();
    await campo(page).fill('Troque o supino');
    await enviar(page).click();
    await page.getByRole('button', { name: 'Parar a resposta' }).click();
    await expect(painel(page, largura).getByText('Você parou.')).toBeVisible();
    const envio = api.pedidos.find((p) => p.caminho.endsWith('/mensagens'))?.corpo as { pedidoId: string };
    expect(api.pedidos.find((p) => p.caminho.endsWith('/parar'))?.corpo).toEqual({ pedidoId: envio.pedidoId });
    // O que a pessoa parou não se avalia.
    await expect(page.getByRole('button', { name: 'Não ajudou' })).toHaveCount(0);
    await capturar(page, `parou-${largura}`);
  });

  test(`"Não ajudou" leva o motivo e o comentário em ${largura} px`, async ({ page }) => {
    const api = await abrir(page, {
      largura, caminho: FICHA,
      rotas: { 'PUT /agente/mensagens/{id}/avaliacao': (_p, route) => route.fulfill({ status: 204 }) },
    });
    await botao(page).click();
    await campo(page).fill('Troque o supino');
    await enviar(page).click();
    await page.getByRole('button', { name: 'Não ajudou' }).click();
    await page.getByRole('radio', { name: 'Errou o dado' }).click();
    await page.getByRole('textbox', { name: 'Comentário (opcional)' }).fill('Comentário fictício');
    await capturar(page, `avaliar-${largura}`);
    await page.getByRole('button', { name: 'Enviar avaliação' }).click();
    await expect(page.getByText('Avaliação enviada: não ajudou.')).toBeVisible();
    expect(api.pedidos.find((p) => p.caminho.endsWith('/avaliacao'))?.corpo)
      .toEqual({ ajudou: false, motivo: 'ERROU_O_DADO', comentario: 'Comentário fictício' });
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`sem o servidor saber do "Parar", o texto volta e pede para conferir antes de repetir em ${largura} px`, async ({ page }) => {
    const presa = respostaPresa();
    await abrir(page, {
      largura, caminho: FICHA,
      rotas: {
        'POST /agente/conversas/{id}/mensagens': presa.rota,
        'POST /agente/conversas/{id}/parar': erroApi(500, 'Falhou.'),
        'GET /agente/conversas/{id}': { corpo: { id: 'b0000000-0000-4000-8000-000000000001', alunoContextoId: ALUNO_ID, mensagens: [
          { id: 'm1', papel: 'USUARIO', texto: 'Troque o supino', criadoEm: '2026-12-22T12:00:00Z', proposta: null },
          { id: 'm2', papel: 'ASSISTENTE', texto: '', criadoEm: '2026-12-22T12:00:00Z', proposta: null },
        ] } },
      },
    });
    await botao(page).click();
    await campo(page).fill('Troque o supino');
    await enviar(page).click();
    await page.getByRole('button', { name: 'Parar a resposta' }).click();
    await expect(page.getByText(/^Você parou de esperar/)).toBeVisible();
    await expect(campo(page)).toHaveValue('Troque o supino');
    await expect(enviar(page)).toBeDisabled();
    // O servidor ainda não terminou: a resposta em branco não vira "não respondeu".
    await page.getByRole('button', { name: 'Atualizar conversa' }).click();
    await expect(page.getByText(/^O pedido ainda está sendo atendido/)).toBeVisible();
    await capturar(page, `parou-sem-servidor-${largura}`);
    presa.soltar();
  });

  test(`a resposta em Markdown com o aluno como link em ${largura} px`, async ({ page }) => {
    const resposta = 'O treino de **Aluna Fictícia** tem dois pontos:\n\n- **Supino:** faltam as repetições\n- Remada repetida\n\n1. Ajuste o supino\n2. Tire uma remada\n\n<b>Quer</b> que eu mude?';
    await abrir(page, { largura, caminho: `/treinador/treinos/${PLANO_ID}/editar`, rotas: { 'POST /agente/conversas/{id}/mensagens': (_p, route) => json(route, { ...RESPOSTA, resposta, proposta: null }) } });
    await botao(page).click();
    await expect(page.getByTestId('contexto-do-agente')).toContainText('Aluna Fictícia');
    await campo(page).fill('Revise o treino');
    await enviar(page).click();
    const p = painel(page, largura);
    await expect(p.getByText('faltam as repetições')).toBeVisible();
    await expect(p.getByRole('listitem')).toHaveCount(4);
    expect(await p.innerText()).not.toMatch(/\*\*|<b>|^- /m);
    await capturar(page, `markdown-${largura}`);
    await p.getByRole('link', { name: 'Abrir a ficha de Aluna Fictícia' }).click();
    await expect(page).toHaveURL(new RegExp(`${FICHA}$`));
    // No PC a conversa continua ao lado; no celular a ficha fica à vista e a conversa espera no balão.
    await expect(campo(page)).toHaveCount(largura >= 768 ? 1 : 0);
  });

  for (const [tema, cores] of [['CLARO', CLARO], ['ESCURO', ESCURO]] as const) {
    test(`créditos: o anel mostra o que resta, na cor certa, em ${largura} px (${tema.toLowerCase()})`, async ({ page }) => {
      let resta = 1000;
      await abrir(page, { largura, tema, caminho: FICHA, rotas: { 'GET /agente/creditos': (_p, route) => json(route, { ...SALDO, franquiaMensal: 1000, usadosNoCiclo: 1000 - resta, disponivelMensal: resta, saldoAvulso: 0, disponivelTotal: resta, percentualDisponivel: Math.round(resta / 10),
        // Renovação sempre em outro ano, para a data vir com o ano sem prender o relógio (parado, o arco não anima).
        renovaEm: '2099-01-01' }) } });
      for (const [valor, numero, tom, detalhe] of [
        [1000, '1.000', 'sucesso', '100% disponível. Restam 1.000 de 1.000'], [989, '989', 'sucesso', '98% disponível. Restam 989 de 1.000'], [500, '500', 'sucesso', '50% disponível. Restam 500 de 1.000'],
        [499, '499', 'atencao', '49% disponível. Restam 499 de 1.000'], [200, '200', 'atencao', '20% disponível. Restam 200 de 1.000'],
        [199, '199', 'perigo', '19% disponível. Restam 199 de 1.000'], [1, '1', 'perigo', 'Menos de 1% disponível. Restam 1 de 1.000'], [0, '0', 'perigo', 'Sem créditos. Restam 0 de 1.000'],
      ] as const) {
        resta = valor;
        await botao(page).click();
        const creditos = painel(page, largura).getByRole('button', { name: `Créditos: ${numero}`, exact: true });
        await expect(creditos).toBeVisible();
        expect(await creditos.innerText()).toBe('');
        const alvo = await caixa(creditos);
        expect([alvo.width, alvo.height]).toEqual([44, 44]);
        const [trilho, arco] = [creditos.locator('circle').nth(0), creditos.locator('circle').nth(1)];
        await expect(arco).toHaveAttribute('stroke', cores[tom]);
        await expect(trilho).toHaveAttribute('stroke', valor === 0 ? cores.perigo : cores.borda);
        // O arco desenhado, e não só o valor anunciado: o que falta é o deslocamento do tracejado.
        await expect.poll(() => arco.evaluate((c) => {
          const e = getComputedStyle(c);
          return 1 - parseFloat(e.strokeDashoffset) / parseFloat(e.strokeDasharray);
        // Entre 0 e 100% sobram sempre 2,5 px de folga e de arco (4,7% do anel): 989 não parece cheio, 1 não parece vazio.
        })).toBeCloseTo(({ 989: 0.953, 1: 0.047 } as Record<number, number>)[valor] ?? valor / 1000, 2);
        await capturar(page, `anel-${valor}-${largura}-${tema}`);
        await creditos.click();
        const balao = page.getByTestId('detalhe-dos-creditos');
        await expect(balao.getByRole('heading', { name: 'Créditos' })).toBeVisible();
        await expect(balao).toContainText(`${detalhe} créditos. Renovam em 01/01`);
        await expect(balao.getByRole('progressbar', { name: 'Créditos' }).locator('> *')).toHaveCSS('background-color', rgb(cores[tom]));
        await capturar(page, `creditos-${valor}-${largura}-${tema}`);
        if (valor === 1000) await campo(page).click();
        else await page.keyboard.press('Escape');
        await expect(balao).toHaveCount(0);
        if (largura >= 768) await page.getByRole('button', { name: 'Minimizar conversa' }).click();
        else await page.keyboard.press('Escape');
        await expect(campo(page)).toHaveCount(0);
      }
    });

    test(`créditos carregando e com erro: só o trilho neutro em ${largura} px (${tema.toLowerCase()})`, async ({ page }) => {
      let soltar = () => {};
      const espera = new Promise<void>((r) => { soltar = r; });
      await abrir(page, { largura, tema, caminho: FICHA, rotas: { 'GET /agente/creditos': async (_p, route) => { await espera; await json(route, { codigo: 'ERRO_INTERNO', mensagem: 'Falhou.' }, 500); } } });
      await botao(page).click();
      const creditos = painel(page, largura).getByRole('button', { name: 'Créditos', exact: true });
      const neutro = async () => { for (const i of [0, 1]) await expect(creditos.locator('circle').nth(i)).toHaveAttribute('stroke', cores.bordaCampo); };
      await neutro();
      await creditos.click();
      const balao = page.getByTestId('detalhe-dos-creditos');
      await expect(balao).toContainText('Conferindo os créditos…');
      soltar();
      await expect(balao).toContainText('Não deu para ver os créditos.');
      await expect(balao.getByRole('progressbar')).toHaveCount(0);
      await neutro();
      await capturar(page, `creditos-erro-${largura}-${tema}`);
    });
  }
}

test('expande para a coluna, recolhe, e a escolha fica no aparelho', async ({ page }) => {
  await abrir(page, { largura: 1280 });
  await expect(page.getByText('Supino reto com barra').first()).toBeVisible();
  await botao(page).click();
  await campo(page).fill('Rascunho do pedido');
  await page.getByRole('button', { name: 'Expandir conversa' }).click();
  const coluna = page.getByRole('complementary', { name: 'Assistente Over' });
  await expect(coluna).toBeVisible();
  await expect(coluna.getByRole('button', { name: 'Créditos: 180' }).locator('[role="progressbar"]')).toHaveAttribute('aria-valuenow', '72');
  const c = await caixa(coluna);
  expect([Math.round(c.x + c.width), Math.round(c.height)]).toEqual([1280, 900]);
  await expect(campo(page)).toHaveValue('Rascunho do pedido');
  await capturar(page, 'expandida-1280');
  await page.reload();
  await botao(page).click();
  await expect(coluna).toBeVisible();
  await page.getByRole('button', { name: 'Recolher conversa' }).click();
  await expect(page.getByRole('dialog', { name: 'Assistente Over' })).toBeVisible();
});

test('o campo cresce até cinco linhas, Shift+Enter quebra e o foco tem um contorno só', async ({ page }) => {
  const api = await abrir(page, { largura: 1280, caminho: FICHA });
  await botao(page).click();
  await expect(campo(page)).toBeFocused();
  const contornos = await campo(page).evaluate((el) => { const c = getComputedStyle(el); return { fora: c.outlineStyle, borda: c.borderTopWidth }; });
  expect(contornos).toEqual({ fora: 'none', borda: '2px' });
  const uma = (await caixa(campo(page))).height;
  await campo(page).pressSequentially('um');
  for (let i = 0; i < 4; i += 1) { await campo(page).press('Shift+Enter'); await campo(page).pressSequentially('linha'); }
  const cinco = (await caixa(campo(page))).height;
  expect(cinco).toBeGreaterThan(uma + 60);
  await campo(page).press('Shift+Enter');
  await campo(page).pressSequentially('mais uma');
  expect((await caixa(campo(page))).height).toBe(cinco);
  await capturar(page, 'campo-cheio-1280');
  expect(api.pedidos.filter((p) => p.caminho.endsWith('/mensagens'))).toEqual([]);
});

for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`o símbolo oficial, centrado e nítido em 20, 28 e 56 px (${tema.toLowerCase()})`, async ({ page }) => {
    await abrir(page, { largura: 1280, tema, caminho: FICHA, eu: { marca: { ...MARCA, logoUrl: '/logo-falsa.png' } } });
    const conferir = async (l: Locator, tamanho: number) => {
      const m = await l.evaluate((el) => {
        const c = el.getBoundingClientRect();
        const barras = [...el.querySelectorAll('rect')].slice(1).map((r) => r.getBoundingClientRect());
        const esquerda = Math.min(...barras.map((b) => b.left)); const direita = Math.max(...barras.map((b) => b.right));
        const topo = Math.min(...barras.map((b) => b.top)); const pe = Math.max(...barras.map((b) => b.bottom));
        return { w: c.width, h: c.height, cores: [...el.querySelectorAll('rect')].map((r) => r.getAttribute('fill')), dx: (esquerda + direita) / 2 - (c.left + c.right) / 2, dy: (topo + pe) / 2 - (c.top + c.bottom) / 2, alto: (pe - topo) / c.height, imagens: el.querySelectorAll('img').length };
      });
      expect([m.w, m.h]).toEqual([tamanho, tamanho]);
      expect(m.cores).toEqual(['#0A0A0A', '#F2050B', '#F2050B', '#F2050B']);
      expect(Math.abs(m.dx)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(m.dy)).toBeLessThanOrEqual(0.5);
      expect(m.alto).toBeGreaterThan(0.55);
      expect(m.alto).toBeLessThan(0.7);
      expect(m.imagens).toBe(0);
    };
    await conferir(botao(page).getByTestId('simbolo-do-over'), 56);
    await botao(page).click();
    await campo(page).fill('Troque o supino');
    await enviar(page).click();
    await expect(page.getByText(RESPOSTA.resposta)).toBeVisible();
    const p = painel(page, 1280);
    await conferir(p.getByTestId('simbolo-do-over').first(), 28);
    await conferir(p.getByRole('group', { name: 'Resposta do assistente' }).getByTestId('simbolo-do-over'), 20);
    await capturar(page, `simbolo-${tema}`);
  });
}

for (const largura of [390, 1280]) {
  test(`"Mostrar balão" em Aparência e preferências esconde, mostra e volta com Restaurar padrão em ${largura} px`, async ({ page }) => {
    await abrir(page, { largura, caminho: '/treinador/ajustes' });
    const opcao = page.getByTestId('preferencias-layout').getByRole('switch', { name: 'Mostrar balão' });
    await expect(opcao).toBeChecked();
    await opcao.click();
    await expect(page.getByTestId('balao-do-assistente')).toHaveCount(0);
    await opcao.scrollIntoViewIfNeeded();
    await capturar(page, `ajustes-mostrar-balao-${largura}`);
    await page.reload();
    await expect(opcao).not.toBeChecked();
    await page.getByRole('button', { name: 'Restaurar padrão' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Restaurar' }).click();
    await expect(opcao).toBeChecked();
    await expect(page.getByTestId('balao-do-assistente')).toBeVisible();
  });
}

test('sem o assistente, "Mostrar balão" não existe em Aparência e preferências', async ({ page }) => {
  await abrir(page, { largura: 1280, chave: false, caminho: '/treinador/ajustes' });
  await expect(page.getByTestId('preferencias-layout')).toBeVisible();
  await expect(page.getByText('Mostrar balão')).toHaveCount(0);
});

test('o aluno nunca vê o balão nem consulta o assistente', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const api = await simularApi(page, await sessao(page, ALUNO, { agenteHabilitado: true, permissoes: ['AGENTE_USAR'] }));
  await page.goto('/aluno');
  await expect(page.getByRole('link', { name: /Início/ }).first()).toBeVisible();
  await expect(botao(page)).toHaveCount(0);
  await expect(page.getByTestId('simbolo-do-over')).toHaveCount(0);
  expect(doAgente(api.pedidos)).toEqual([]);
});

test('o teclado alcança o balão, abre, e o Esc devolve o foco a ele', async ({ page }) => {
  await abrir(page, { largura: 1280, caminho: FICHA });
  await botao(page).focus();
  await page.keyboard.press('Enter');
  await expect(campo(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(botao(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Esconder balão' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Esconder balão' })).toHaveCSS('opacity', '1');
});
