import { expect, test, type Page } from '@playwright/test';

import { erroApi, TREINADOR } from './api-falsa';
import { botaoDaConta, menuDaConta } from './menuDaConta';
import { abrir, COM_FINANCEIRO, janela, PUBLICADAS, RASCUNHO, servidorDasNovidades, titulo } from './novidades-apoio';

/**
 * Página "Novidades" do treinador e o selo do menu, com as novidades FICTÍCIAS do build do e2e (`src/novidades/ficticias.ts`:
 * em dezembro de 2026 Agenda e Pix (novidades) e Treino (melhoria); em novembro a correção da Dieta). A janela de entrada
 * fica em `novidades-janela.spec.ts`. Largo (1280): filtros com contagem na coluna da esquerda; 1920: também "Neste mês" à
 * direita; 390: a barra de sempre, com o botão "Filtros".
 */
const HOJE = new Date('2026-12-10T15:00:00Z');
const busca = (page: Page) => page.getByRole('searchbox', { name: 'Buscar nas novidades' }).or(page.getByRole('textbox', { name: 'Buscar nas novidades' })).first();
const cartao = (page: Page, id: string) => page.getByTestId(`novidade-${id}`);
const pontos = (page: Page) => page.getByRole('img', { name: 'Não vista' });
const lateral = (page: Page) => page.getByTestId('filtros-das-novidades');
const filtro = (page: Page, nome: string | RegExp) => lateral(page).getByRole('button', { name: nome, exact: typeof nome === 'string' });
const bloco = (page: Page) => page.getByTestId('bloco-das-novidades');

for (const largura of [390, 1280]) {
  test.describe(`${largura} px`, () => {
    test('página: por mês, busca, filtro vazio e "Ler mais" com vídeo, capítulo e "Abrir no app"', async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true });
      const { errosDaPagina } = await abrir(page, largura, '/treinador/novidades', servidor.api);
      await expect(titulo(page)).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Dezembro de 2026' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Novembro de 2026' })).toBeVisible();
      await expect(page.getByText(RASCUNHO)).toHaveCount(0);

      await busca(page).fill('calorias');
      await expect(page.getByText('Correção fictícia na dieta')).toBeVisible();
      await expect(page.getByText('Agenda fictícia com lembretes')).toHaveCount(0);
      await busca(page).fill('palavra-que-nao-existe');
      await expect(page.getByText('Nenhuma novidade encontrada')).toBeVisible();
      await page.getByRole('button', { name: 'Limpar busca e filtros' }).click();
      await expect(page.getByText('Agenda fictícia com lembretes')).toBeVisible();

      await page.getByRole('button', { name: 'Ler mais: Agenda fictícia com lembretes' }).click();
      await expect(page.getByText('Primeiro passo fictício')).toBeVisible();
      await page.getByRole('button', { name: 'Assistir aqui: Agenda fictícia com lembretes' }).click();
      const player = page.locator('iframe[src*="youtube-nocookie.com"]');
      await expect(player).toHaveCount(1);
      await page.getByRole('button', { name: /1:05, Lembretes fictícios/ }).click();
      await expect(page.locator('iframe[src*="start=65"]')).toHaveCount(1);
      await page.getByRole('button', { name: 'Abrir no app: Agenda fictícia com lembretes' }).click();
      await expect(page).toHaveURL(/\/treinador\/agenda/);
      expect(errosDaPagina).toEqual([]);
    });

    test('"Ler mais" abre no mesmo cartão (e marca como vista) e "Mostrar menos" fecha', async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true });
      await abrir(page, largura, '/treinador/novidades', servidor.api);
      const treino = cartao(page, 'nov-teste-treino-rapido');
      await treino.getByRole('button', { name: 'Ler mais: Editor de treino fictício mais rápido' }).click();
      await expect(treino.getByText('Corpo fictício da melhoria.')).toBeVisible();
      // Vídeo fora do YouTube: abre fora do app, sem player embutido.
      await expect(treino.getByRole('button', { name: 'Abrir vídeo: Editor de treino fictício mais rápido' })).toBeVisible();
      await expect.poll(() => servidor.enviadas.flat()).toContain('nov-teste-treino-rapido');
      await treino.getByRole('button', { name: 'Mostrar menos: Editor de treino fictício mais rápido' }).click();
      await expect(treino.getByText('Corpo fictício da melhoria.')).toHaveCount(0);
      await expect(treino.getByRole('button', { name: 'Ler mais: Editor de treino fictício mais rápido' })).toBeVisible();
    });

    test('selo do menu conta as não vistas e "Marcar todas como vistas" zera', async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true });
      await abrir(page, largura, '/treinador/ajuda', servidor.api);
      // Na web o item mora no menu da conta (14/12): o cartão diz o número e o item, o selo de contagem.
      if (largura >= 1024) {
        await expect(botaoDaConta(page)).toHaveAccessibleName(/, 4 novidades$/);
        await botaoDaConta(page).click();
        await expect(menuDaConta(page).getByRole('menuitem', { name: 'Novidades, 4 não vistas', exact: true })).toBeVisible();
        await page.keyboard.press('Escape');
      }
      await page.goto('/treinador/novidades');
      await expect(titulo(page)).toBeVisible();
      // A de novembro fica abaixo da dobra: ela ainda tem o ponto e o selo do topo ainda conta (o 0 abaixo testa algo).
      await expect(page.getByTestId('nao-vista-nov-teste-correcao-dieta')).toHaveCount(1);
      await expect(bloco(page).getByText(/^\d+ não vistas?$/)).toBeVisible();
      await page.getByRole('button', { name: 'Marcar todas como vistas' }).click();
      await expect.poll(() => [...new Set(servidor.enviadas.flat())].sort()).toEqual([...PUBLICADAS].sort());
      await expect(page.getByText('Você já viu todas.')).toBeVisible();
      await expect(pontos(page)).toHaveCount(0);
      await expect(bloco(page).getByText(/^\d+ não vistas?$/)).toHaveCount(0);
      if (largura >= 1024) {
        await expect(botaoDaConta(page)).toHaveAccessibleName(`Conta de ${TREINADOR.nome}`);
        await botaoDaConta(page).click();
        await expect(menuDaConta(page).getByRole('menuitem', { name: 'Novidades', exact: true })).toBeVisible();
      }
    });

    test('cada novidade conta como vista quando aparece na tela, a de baixo só depois de rolar', async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true });
      // Janela baixa: a novidade de novembro (a última) começa abaixo da dobra.
      await abrir(page, largura, '/treinador/novidades', servidor.api, COM_FINANCEIRO, 480);
      await expect(titulo(page)).toBeVisible();
      await expect.poll(() => servidor.enviadas.flat()).toContain('nov-teste-agenda-nova');
      expect(servidor.enviadas.flat()).not.toContain('nov-teste-correcao-dieta');
      await cartao(page, 'nov-teste-correcao-dieta').scrollIntoViewIfNeeded();
      await expect.poll(() => servidor.enviadas.flat()).toContain('nov-teste-correcao-dieta');
    });

    test('`?filtro=nao-vistas` (o "+N" da janela) abre já em "Só não vistas" e a lista não encolhe enquanto as novidades contam como vistas', async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true, vistas: ['nov-teste-agenda-nova', 'nov-teste-financeiro-pix'] });
      await abrir(page, largura, '/treinador/novidades?filtro=nao-vistas', servidor.api);
      await expect(cartao(page, 'nov-teste-treino-rapido')).toBeVisible();
      await expect(cartao(page, 'nov-teste-correcao-dieta')).toHaveCount(1);
      await expect(cartao(page, 'nov-teste-agenda-nova')).toHaveCount(0);
      await expect(cartao(page, 'nov-teste-financeiro-pix')).toHaveCount(0);
      if (largura >= 1024) await expect(filtro(page, 'Só não vistas: 2')).toHaveAttribute('aria-pressed', 'true');
      else await expect(page.getByText('Só não vistas', { exact: true })).toBeVisible();
      // O Treino aparece e conta como visto: o ponto some, o cartão fica.
      await expect.poll(() => servidor.enviadas.flat()).toContain('nov-teste-treino-rapido');
      await expect(page.getByTestId('nao-vista-nov-teste-treino-rapido')).toHaveCount(0);
      await expect(cartao(page, 'nov-teste-treino-rapido')).toBeVisible();
    });

    test('estado do servidor fora do ar: a página lista sem pontos, sem "Marcar todas" e sem "Só não vistas"', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, largura, '/treinador/novidades', { 'GET /novidades/estado': erroApi(500, 'Falha.') });
      await expect(titulo(page)).toBeVisible();
      await expect(page.getByText('Agenda fictícia com lembretes')).toBeVisible();
      await expect(pontos(page)).toHaveCount(0);
      await expect(bloco(page).getByText(/^\d+ não vistas?$/)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Marcar todas como vistas' })).toHaveCount(0);
      if (largura >= 1024) {
        await expect(filtro(page, 'Novidade: 2')).toBeVisible();
        await expect(filtro(page, /^Só não vistas/)).toHaveCount(0);
      } else {
        await page.getByRole('button', { name: 'Filtros, nenhum ligado' }).click();
        const painel = page.getByRole('dialog', { name: 'Filtros das novidades' });
        await expect(painel.getByRole('radio', { name: /^Melhoria/ })).toBeVisible();
        await expect(painel.getByRole('radio', { name: /^Só não vistas/ })).toHaveCount(0);
      }
      await expect(janela(page)).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test.describe('1280 px: filtros na coluna da esquerda', () => {
  test('Tipo e Área com contagem: tocar filtra, a contagem das outras facetas reage e tocar de novo desliga', async ({ page }) => {
    const servidor = servidorDasNovidades({ adiadoHoje: true });
    await abrir(page, 1280, '/treinador/novidades', servidor.api);
    await expect(titulo(page)).toBeVisible();
    // Sem coluna "Neste mês" em 1280 (o arranjo completo pede 1304 px de área).
    await expect(page.getByTestId('neste-mes')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Filtros,/ })).toHaveCount(0);
    for (const nome of ['Novidade: 2', 'Melhoria: 1', 'Correção: 1', 'Agenda: 1', 'Dieta: 1', 'Financeiro: 1', 'Treino: 1']) {
      await expect(filtro(page, nome)).toHaveAttribute('aria-pressed', 'false');
    }

    await filtro(page, 'Novidade: 2').click();
    await expect(filtro(page, 'Novidade: 2')).toHaveAttribute('aria-pressed', 'true');
    await expect(cartao(page, 'nov-teste-agenda-nova')).toBeVisible();
    await expect(cartao(page, 'nov-teste-financeiro-pix')).toBeVisible();
    await expect(cartao(page, 'nov-teste-treino-rapido')).toHaveCount(0);
    await expect(cartao(page, 'nov-teste-correcao-dieta')).toHaveCount(0);
    for (const nome of ['Agenda: 1', 'Financeiro: 1', 'Dieta: 0', 'Treino: 0']) await expect(filtro(page, nome)).toBeVisible();

    // Área junto do tipo: a contagem dos tipos passa a valer dentro da área.
    await filtro(page, 'Agenda: 1').click();
    await expect(cartao(page, 'nov-teste-financeiro-pix')).toHaveCount(0);
    for (const nome of ['Novidade: 1', 'Melhoria: 0', 'Correção: 0']) await expect(filtro(page, nome)).toBeVisible();

    // Tocar de novo desliga.
    await filtro(page, 'Novidade: 1').click();
    await expect(filtro(page, 'Novidade: 1')).toHaveAttribute('aria-pressed', 'false');
    await lateral(page).getByRole('button', { name: 'Limpar filtros aplicados' }).click();
    await expect(cartao(page, 'nov-teste-correcao-dieta')).toBeVisible();
    await expect(lateral(page).getByRole('button', { name: 'Limpar filtros aplicados' })).toHaveCount(0);
  });

  test('a busca fica no topo da coluna e as contagens seguem a busca', async ({ page }) => {
    const servidor = servidorDasNovidades({ adiadoHoje: true });
    await abrir(page, 1280, '/treinador/novidades', servidor.api);
    const campo = lateral(page).getByRole('searchbox', { name: 'Buscar nas novidades' }).or(lateral(page).getByRole('textbox', { name: 'Buscar nas novidades' })).first();
    await campo.fill('calorias');
    await expect(cartao(page, 'nov-teste-correcao-dieta')).toBeVisible();
    await expect(cartao(page, 'nov-teste-agenda-nova')).toHaveCount(0);
    for (const nome of ['Correção: 1', 'Novidade: 0', 'Dieta: 1', 'Agenda: 0']) await expect(filtro(page, nome)).toBeVisible();
  });

  test('"Só não vistas" + "Marcar todas como vistas": a lista não encolhe, porque o filtro segue a foto', async ({ page }) => {
    const servidor = servidorDasNovidades({ adiadoHoje: true, vistas: ['nov-teste-agenda-nova', 'nov-teste-financeiro-pix'] });
    await abrir(page, 1280, '/treinador/novidades', servidor.api, COM_FINANCEIRO, 480);
    await filtro(page, 'Só não vistas: 2').click();
    await expect(filtro(page, 'Só não vistas: 2')).toHaveAttribute('aria-pressed', 'true');
    // A Dieta está abaixo da dobra: ainda não vista, então o botão está ligado.
    await expect(page.getByTestId('nao-vista-nov-teste-correcao-dieta')).toHaveCount(1);
    await page.getByRole('button', { name: 'Marcar todas como vistas' }).click();
    await expect(pontos(page)).toHaveCount(0);
    await expect(cartao(page, 'nov-teste-treino-rapido')).toHaveCount(1);
    await expect(cartao(page, 'nov-teste-correcao-dieta')).toHaveCount(1);
    await expect(filtro(page, 'Só não vistas: 2')).toBeVisible();
  });

  test('"Só não vistas": filtra pela foto de quando foi ligado; a lista não encolhe ao rolar', async ({ page }) => {
    // Janela baixa e as duas de cima já vistas: Treino e Dieta ficam não vistas até rolar.
    const servidor = servidorDasNovidades({ adiadoHoje: true, vistas: ['nov-teste-agenda-nova', 'nov-teste-financeiro-pix'] });
    await abrir(page, 1280, '/treinador/novidades', servidor.api, COM_FINANCEIRO, 480);
    await filtro(page, 'Só não vistas: 2').click();
    await expect(filtro(page, 'Só não vistas: 2')).toHaveAttribute('aria-pressed', 'true');
    await expect(cartao(page, 'nov-teste-agenda-nova')).toHaveCount(0);
    await expect(cartao(page, 'nov-teste-treino-rapido')).toHaveCount(1);
    await expect(cartao(page, 'nov-teste-correcao-dieta')).toHaveCount(1);

    await cartao(page, 'nov-teste-correcao-dieta').scrollIntoViewIfNeeded();
    await expect.poll(() => servidor.enviadas.flat()).toContain('nov-teste-correcao-dieta');
    await expect(page.getByTestId('nao-vista-nov-teste-correcao-dieta')).toHaveCount(0);
    await expect(cartao(page, 'nov-teste-correcao-dieta')).toBeVisible();

    // Ao rolar, Treino e Dieta apareceram e já contam como vistas: não sobra o que marcar (o botão fica desligado, como sempre)
    // e a lista não encolhe, porque o filtro segue a foto de quando foi ligado.
    await expect(page.getByRole('button', { name: 'Marcar todas como vistas' })).toBeDisabled();
    await expect(pontos(page)).toHaveCount(0);
    await expect(cartao(page, 'nov-teste-treino-rapido')).toHaveCount(1);
    await expect(filtro(page, 'Só não vistas: 2')).toBeVisible();

    // Desligar e ligar de novo tira outra foto: agora não sobra nenhuma.
    await filtro(page, 'Só não vistas: 2').click();
    await expect(cartao(page, 'nov-teste-agenda-nova')).toHaveCount(1);
    await filtro(page, 'Só não vistas: 0').click();
    await expect(page.getByText('Nenhuma novidade encontrada')).toBeVisible();
  });
});

test('1920 px: "Neste mês" mostra o mês de hoje por tipo e tocar num número filtra', async ({ page }) => {
  await page.clock.setFixedTime(HOJE);
  const servidor = servidorDasNovidades({ adiadoHoje: true });
  await abrir(page, 1920, '/treinador/novidades', servidor.api, COM_FINANCEIRO, 1080);
  const mes = page.getByTestId('neste-mes');
  await expect(mes.getByRole('heading', { name: 'Neste mês' })).toBeVisible();
  await expect(mes.getByText('Dezembro de 2026')).toBeVisible();
  await expect(mes.getByRole('button', { name: 'Filtrar por novidades: 2 neste mês', exact: true })).toBeVisible();
  await expect(mes.getByRole('button', { name: 'Filtrar por melhorias: 1 neste mês', exact: true })).toBeVisible();
  // A correção é de novembro: zero no mês, sem botão (não há o que filtrar).
  await expect(mes.getByText('0 correções', { exact: true })).toBeVisible();
  await expect(mes.getByRole('button', { name: /correções/ })).toHaveCount(0);

  await mes.getByRole('button', { name: 'Filtrar por melhorias: 1 neste mês' }).click();
  await expect(mes.getByRole('button', { name: 'Filtrar por melhorias: 1 neste mês' })).toHaveAttribute('aria-pressed', 'true');
  await expect(filtro(page, 'Melhoria: 1')).toHaveAttribute('aria-pressed', 'true');
  await expect(cartao(page, 'nov-teste-treino-rapido')).toBeVisible();
  await expect(cartao(page, 'nov-teste-agenda-nova')).toHaveCount(0);
  await mes.getByRole('button', { name: 'Filtrar por melhorias: 1 neste mês' }).click();
  await expect(cartao(page, 'nov-teste-agenda-nova')).toBeVisible();
});

test('390 px: sem coluna lateral; "Filtros" abre o painel com Tipo, Área e "Só não vistas"', async ({ page }) => {
  await page.clock.setFixedTime(HOJE);
  const servidor = servidorDasNovidades({ adiadoHoje: true, vistas: ['nov-teste-agenda-nova', 'nov-teste-financeiro-pix'] });
  await abrir(page, 390, '/treinador/novidades', servidor.api);
  await expect(titulo(page)).toBeVisible();
  await expect(lateral(page)).toHaveCount(0);
  await expect(page.getByTestId('neste-mes')).toHaveCount(0);
  await page.getByRole('button', { name: 'Filtros, nenhum ligado' }).click();
  const painel = page.getByRole('dialog', { name: 'Filtros das novidades' });
  await expect(painel.getByRole('radio', { name: 'Novidade, 2' })).toBeVisible();
  await expect(painel.getByRole('radio', { name: 'Dieta, 1' })).toBeVisible();
  await painel.getByRole('radio', { name: /^Só não vistas, / }).click();
  await painel.getByRole('button', { name: /^Mostrar / }).click();
  await expect(page.getByText('Só não vistas', { exact: true })).toBeVisible();
  await expect(cartao(page, 'nov-teste-agenda-nova')).toHaveCount(0);
  await expect(cartao(page, 'nov-teste-financeiro-pix')).toHaveCount(0);
  // A Dieta começa bem abaixo da dobra: estava na foto, com certeza.
  await expect(cartao(page, 'nov-teste-correcao-dieta')).toHaveCount(1);
});
