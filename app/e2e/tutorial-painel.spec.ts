import { expect, test } from '@playwright/test';

import { sessaoDeAluno } from './aluno';
import { PERMISSOES_TREINADOR, simularApi } from './api-falsa';
import { GUIAS } from '../src/ajuda/conteudo';
import { abrirAjuda, noPasso, painel, PASSOS } from './tutorialDoPainel';

/**
 * Tutorial passo a passo em painel lateral (pedido de 11/12, `docs/planos/tutorial-painel-lateral-11-12.md`): o painel
 * fica ao lado da tela (no celular, folha de baixo até metade da altura) sem bloqueá-la; cada passo abre a tela dele e
 * destaca o elemento com o anel do "Conhecer o menu"; o perfil limitado pula passos e a contagem acompanha; ✕/Esc guardam
 * o passo e a Ajuda oferece continuar; "Ver detalhes" traz o texto completo. Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const caixa = async (l: import('@playwright/test').Locator) => {
  const c = await l.boundingBox();
  if (!c) throw new Error('elemento sem caixa');
  return c;
};

test('PC 1280: abre, avança e volta abrindo a tela certa, destaca o Filtros, Ver detalhes e a tela continua clicável', async ({ page }) => {
  const { errosDaPagina } = await abrirAjuda(page, { largura: 1280, altura: 800 });
  // O botão do cartão no estilo dos outros dois (secundário), sem progresso guardado.
  await page.getByRole('button', { name: 'Começar o tutorial' }).click();
  await noPasso(page, 1, 17, 'Boas-vindas');
  // Painel à direita, na largura pedida, e a tela ao lado dele (não por baixo).
  const p = await caixa(painel(page));
  expect(p.width).toBeGreaterThanOrEqual(380);
  expect(p.width).toBeLessThanOrEqual(420);
  expect(Math.round(p.x + p.width)).toBe(1280);
  await expect(painel(page).getByRole('button', { name: /^Ir ao passo \d+:/ })).toHaveCount(17);
  await expect(painel(page).getByRole('button', { name: 'Anterior' })).toHaveCount(0);

  // Próximo: o Início (Menu e busca), com a lista de grupos do menu de agora.
  await painel(page).getByRole('button', { name: 'Próximo' }).click();
  await noPasso(page, 2, 17, 'Menu e busca');
  await expect(page).toHaveURL(/\/treinador$/);
  await expect(painel(page).getByText('No computador, o menu fica à esquerda, em grupos: Acompanhamento, Conteúdo, Vendas e Gestão.')).toBeVisible();
  // O destaque do passo: a busca do menu.
  await expect(page.getByTestId('anel-do-destaque')).toBeVisible();

  // Alunos: a lista abre e o anel fica em volta do botão Filtros.
  await painel(page).getByRole('button', { name: 'Próximo' }).click();
  await noPasso(page, 3, 17, 'Alunos');
  await expect(page).toHaveURL(/\/treinador\/alunos$/);
  const filtros = page.getByRole('button', { name: /^Filtros/ }).first();
  await expect(filtros).toBeVisible();
  const anel = page.getByTestId('anel-do-destaque');
  await expect(anel).toBeVisible();
  await expect.poll(async () => {
    const a = await caixa(anel);
    const f = await caixa(filtros);
    return a.x <= f.x && a.y <= f.y && a.x + a.width >= f.x + f.width && a.y + a.height >= f.y + f.height;
  }).toBe(true);
  // O botão destacado não fica embaixo do painel: a tela encolheu para caber ao lado.
  expect((await caixa(filtros)).x + (await caixa(filtros)).width).toBeLessThanOrEqual(p.x);

  // Ver detalhes: o texto completo do passo, que estava escondido.
  const completo = PASSOS[2].texto;
  await expect(painel(page).getByText(completo)).toHaveCount(0);
  await painel(page).getByRole('button', { name: 'Ver detalhes' }).click();
  await expect(painel(page).getByText(completo)).toBeVisible();

  // A tela real continua clicável com o painel aberto: o Filtros abre o painel de filtros da lista.
  await filtros.click();
  await expect(page.getByRole('dialog', { name: 'Filtros de alunos' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Filtros de alunos' })).toHaveCount(0);
  await expect(painel(page)).toBeVisible(); // o Esc fechou o que estava por cima, não o tutorial

  // Anterior volta ao passo e à tela dele.
  await painel(page).getByRole('button', { name: 'Anterior' }).click();
  await noPasso(page, 2, 17, 'Menu e busca');
  await expect(page).toHaveURL(/\/treinador$/);
  // Teclado com o foco no painel: → avança, Esc fecha.
  await painel(page).getByRole('button', { name: 'Anterior' }).focus();
  await page.keyboard.press('ArrowRight');
  await noPasso(page, 3, 17, 'Alunos');
  await expect(page).toHaveURL(/\/treinador\/alunos$/);
  // Segmento da barra de progresso leva ao passo.
  await painel(page).getByRole('button', { name: 'Ir ao passo 7: Atualizações' }).click();
  await noPasso(page, 7, 17, 'Atualizações');
  await expect(page).toHaveURL(/\/treinador\/atualizacoes/);
  await expect(painel(page).getByRole('button', { name: 'Ir ao passo 7: Atualizações' })).toHaveAttribute('aria-current', 'step');
  await painel(page).getByRole('button', { name: 'Próximo' }).focus();
  await page.keyboard.press('Escape');
  await expect(painel(page)).toHaveCount(0);
  await expect(page.getByTestId('anel-do-destaque')).toHaveCount(0);

  // De volta à Ajuda: o cartão oferece continuar e o painel pergunta "Continuar do passo N" ou "Recomeçar".
  await page.getByRole('menubar').getByRole('link', { name: 'Ajuda', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar (passo 7 de 17)' }).click();
  await expect(painel(page).getByRole('button', { name: 'Recomeçar' })).toBeVisible();
  await painel(page).getByRole('button', { name: 'Continuar do passo 7' }).click();
  await noPasso(page, 7, 17, 'Atualizações');
  await expect(page).toHaveURL(/\/treinador\/atualizacoes/);
  // ✕ fecha e guarda; o foco vai ao título da tela aberta (o botão sumiu com o painel); recomeçar volta ao primeiro.
  await painel(page).getByRole('button', { name: 'Fechar o tutorial' }).click();
  await expect(painel(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Atualizações' })).toBeFocused();
  await page.getByRole('menubar').getByRole('link', { name: 'Ajuda', exact: true }).click();
  await page.getByRole('button', { name: 'Continuar (passo 7 de 17)' }).click();
  await painel(page).getByRole('button', { name: 'Recomeçar' }).click();
  await noPasso(page, 1, 17, 'Boas-vindas');
  // Pular tutorial esquece o progresso: o cartão volta a "Começar o tutorial".
  await painel(page).getByRole('button', { name: 'Pular tutorial' }).click();
  await expect(painel(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Começar o tutorial' })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('perfil limitado: os passos das telas que ele não abre ficam de fora e a contagem acompanha', async ({ page }) => {
  // Sem Atualizações, Agenda, Comunidade (treino), Satisfação, Biblioteca e Equipe.
  const { errosDaPagina } = await abrirAjuda(page, { largura: 1280, altura: 800, permissoes: PERMISSOES_TREINADOR, acessoTotal: false });
  await page.getByRole('button', { name: 'Começar o tutorial' }).click();
  await noPasso(page, 1, 11, 'Boas-vindas');
  const segmentos = painel(page).getByRole('button', { name: /^Ir ao passo \d+:/ });
  expect(await segmentos.evaluateAll((b) => b.map((x) => (x.getAttribute('aria-label') ?? '').replace(/^Ir ao passo \d+: /, '')))).toEqual([
    'Boas-vindas', 'Menu e busca', 'Alunos', 'Interessados', 'Ficha do aluno', 'Pastas de plano', 'Números', 'Editores de plano', 'Importar planilhas',
    'Planejamento', 'Sua conta e Ajuda',
  ]);
  // Das Pastas de plano o Próximo pula Atualizações, Agenda, Comunidade e Satisfação.
  await segmentos.nth(5).click();
  await noPasso(page, 6, 11, 'Pastas de plano');
  await painel(page).getByRole('button', { name: 'Próximo' }).click();
  await noPasso(page, 7, 11, 'Números');
  await expect(page).toHaveURL(/\/treinador\/numeros$/);
  await page.getByRole('menubar').getByRole('link', { name: 'Ajuda', exact: true }).click();
  await painel(page).getByRole('button', { name: 'Fechar o tutorial' }).click();
  await expect(page.getByRole('button', { name: 'Continuar (passo 7 de 11)' })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('celular 390: folha de baixo até metade da altura, com a tela em cima clicável', async ({ page }) => {
  const { errosDaPagina } = await abrirAjuda(page, { largura: 390, altura: 844 });
  await page.getByRole('button', { name: 'Começar o tutorial' }).click();
  await noPasso(page, 1, 17, 'Boas-vindas');
  await painel(page).getByRole('button', { name: 'Próximo' }).click();
  await painel(page).getByRole('button', { name: 'Próximo' }).click();
  await noPasso(page, 3, 17, 'Alunos');
  await expect(page).toHaveURL(/\/treinador\/alunos$/);
  const f = await caixa(painel(page));
  expect(Math.round(f.width)).toBe(390);
  expect(f.height).toBeLessThanOrEqual(844 / 2 + 1);
  expect(f.y).toBeGreaterThanOrEqual(844 / 2 - 1 - 80); // embaixo (acima só da barra de baixo)
  // Rodapé do painel à vista, sem rolar.
  await expect(painel(page).getByRole('button', { name: 'Próximo' })).toBeInViewport();
  // A tela em cima continua usável: a busca da lista recebe o texto.
  const busca = page.getByRole('textbox', { name: 'Buscar nome do aluno' });
  await busca.fill('Duda');
  await expect(busca).toHaveValue('Duda');
  await expect(painel(page)).toBeVisible();
  // Sem rolagem lateral.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(errosDaPagina).toEqual([]);
});

test('aluno 390: a folha fica acima da barra de baixo, os passos abrem as abas e a barra continua clicável', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errosDaPagina } = await simularApi(page, await sessaoDeAluno(page));
  await page.goto('/aluno/ajuda', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Começar o tutorial' }).click();
  const total = GUIAS.aluno.tutorial.length;
  await noPasso(page, 1, total, 'Boas-vindas');
  await painel(page).getByRole('button', { name: 'Próximo' }).click();
  await noPasso(page, 2, total, 'Início');
  await expect(page).toHaveURL(/\/aluno$/);
  await painel(page).getByRole('button', { name: 'Próximo' }).click();
  await noPasso(page, 3, total, 'Treino');
  await expect(page).toHaveURL(/\/aluno\/treino$/);
  // A barra de baixo do aluno fica por cima do conteúdo: a folha sobe acima dela, sem esconder as abas.
  const aba = page.getByRole('menubar').getByRole('link', { name: 'Histórico', exact: true });
  await expect(aba).toBeVisible();
  const folha = await caixa(painel(page));
  expect(folha.y + folha.height).toBeLessThanOrEqual((await caixa(aba)).y + 1);
  expect(folha.height).toBeLessThanOrEqual(844 / 2 + 1);
  await expect(painel(page).getByRole('button', { name: 'Próximo' })).toBeInViewport();
  // A barra continua clicável com a folha aberta, e a folha fica.
  await aba.click();
  await expect(page).toHaveURL(/\/aluno\/historico/);
  await expect(painel(page)).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});
