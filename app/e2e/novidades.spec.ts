import { expect, test, type Locator, type Page } from '@playwright/test';

import { erroApi, TREINADOR } from './api-falsa';
import { botaoDaConta } from './menuDaConta';
import { abrir, COM_FINANCEIRO, COM_VOLUME, janela, PUBLICADAS, RASCUNHO, servidorDasNovidades, titulo } from './novidades-apoio';
import { limiteDeSobra, medirSobra } from './sem-faixa-vazia/medida';
import { CARTAO_MINIMO } from '../src/novidades/regras';

/**
 * Página "Novidades" do treinador e o selo do menu, com as novidades FICTÍCIAS do build do e2e (`src/novidades/ficticias.ts`:
 * em dezembro de 2026 Agenda e Pix (novidades) e Treino (melhoria); em novembro a correção da Dieta; com `COM_VOLUME`, mais 12
 * de dezembro). A janela de entrada fica em `novidades-janela.spec.ts`. Na largura toda: 1280 e 1366, filtros à esquerda e o
 * feed em 1 coluna com "Neste mês" no topo; 1920 em diante, também a coluna do resumo encostada na direita ("Marcar todas",
 * "Neste mês" e "Por área") e o feed em grade (2 colunas em 1920, 3 em 2560); 390: a barra de sempre, com o botão "Filtros".
 */
const HOJE = new Date('2026-12-10T15:00:00Z');
// As fixtures vão até 09/12/2026: com o relógio solto, num mês sem novidade a coluna do resumo não aparece.
test.beforeEach(({ page }) => page.clock.setFixedTime(HOJE));
const busca = (page: Page) => page.getByRole('searchbox', { name: 'Buscar nas novidades' }).or(page.getByRole('textbox', { name: 'Buscar nas novidades' })).first();
const cartao = (page: Page, id: string) => page.getByTestId(`novidade-${id}`);
const pontos = (page: Page) => page.getByRole('img', { name: 'Não vista' });
const lateral = (page: Page) => page.getByTestId('filtros-das-novidades');
const filtro = (page: Page, nome: string | RegExp) => lateral(page).getByRole('button', { name: nome, exact: typeof nome === 'string' });
const bloco = (page: Page) => page.getByTestId('bloco-das-novidades');
/** As colunas da grade de dezembro (todas existem, mesmo vazias). */
const colunasDeDezembro = (page: Page) => page.locator('[data-testid^="coluna-da-grade-2026-12-"]');
const cartoesDa = (coluna: Locator) => coluna.locator('[data-testid^="novidade-"]');
async function caixa(l: Locator) {
  const c = await l.boundingBox();
  if (!c) throw new Error('elemento sem caixa (fora da tela ou escondido)');
  return c;
}

for (const largura of [390, 1280]) {
  test.describe(`${largura} px`, () => {
    test('página: por mês, busca, filtro vazio e "Ler mais" com vídeo, capítulo e "Ver no app"', async ({ page }) => {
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
      await page.getByRole('button', { name: 'Ver no app: Agenda fictícia com lembretes' }).click();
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

    test('o sino mostra só o ponto das não vistas, sem número, e "Marcar todas como vistas" o tira', async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true });
      await abrir(page, largura, '/treinador/ajuda', servidor.api);
      // As novidades não entram no número do sino (22/12): só um ponto; o menu e o cartão da conta também não as contam.
      await expect(page.getByRole('button', { name: 'Notificações, novidade do app não lida', exact: true })).toBeVisible();
      await expect(page.getByTestId('ponto-do-sino').first()).toBeAttached();
      await expect(page.getByTestId('contador-do-sino')).toHaveCount(0);
      if (largura >= 1024) {
        await expect(page.getByRole('menubar').getByRole('link', { name: 'Início', exact: true })).toBeVisible();
        await expect(botaoDaConta(page)).toHaveAccessibleName(`Conta de ${TREINADOR.nome}`);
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
      await expect(page.getByRole('button', { name: 'Notificações', exact: true })).toBeVisible();
      if (largura >= 1024) {
        await expect(page.getByRole('menubar').getByRole('link', { name: 'Início', exact: true })).toBeVisible();
        await expect(botaoDaConta(page)).toHaveAccessibleName(`Conta de ${TREINADOR.nome}`);
      }
    });

    test('cada novidade conta como vista quando aparece na tela, a de baixo só depois de rolar', async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true });
      // Janela baixa: a novidade de novembro (a última) começa abaixo da dobra. Em 1280 o "Neste mês" fica no topo do feed e
      // empurra a Agenda: 720 (a menor altura do teste-guarda) a deixa inteira à vista e a Dieta continua bem abaixo.
      await abrir(page, largura, '/treinador/novidades', servidor.api, COM_FINANCEIRO, largura < 768 ? 480 : 720);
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

    test('`?semana=` (a linha "Novidades da semana" do sino) mostra só aquela semana, e tirar o filtro mostra tudo e limpa o endereço', async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true });
      await abrir(page, largura, '/treinador/novidades?semana=2026-11-30', servidor.api);
      await expect(cartao(page, 'nov-teste-treino-rapido')).toBeVisible();
      await expect(cartao(page, 'nov-teste-financeiro-pix')).toHaveCount(1);
      await expect(cartao(page, 'nov-teste-agenda-nova')).toHaveCount(0);
      await expect(cartao(page, 'nov-teste-correcao-dieta')).toHaveCount(0);
      await page.screenshot({ path: test.info().outputPath(`novidades-semana-${largura}.png`) });
      if (largura >= 1024) await filtro(page, '30/11 a 06/12: 2').click();
      else await page.getByRole('button', { name: /Semana: 30\/11 a 06\/12/ }).click();
      await expect(cartao(page, 'nov-teste-agenda-nova')).toBeVisible();
      await expect(page).toHaveURL(/\/treinador\/novidades$/);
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
    // Em 1280 o "Neste mês" vai no topo do feed (sem a coluna do resumo, que pede mais área).
    await expect(page.getByTestId('feed-das-novidades').getByTestId('neste-mes')).toBeVisible();
    await expect(page.getByTestId('coluna-do-resumo')).toHaveCount(0);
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
    // Só as áreas com novidade nestes filtros; as com zero ficam atrás de "Mostrar todas as áreas".
    for (const nome of ['Agenda: 1', 'Financeiro: 1']) await expect(filtro(page, nome)).toBeVisible();
    for (const nome of [/^Dieta:/, /^Treino:/]) await expect(filtro(page, nome)).toHaveCount(0);
    await lateral(page).getByRole('button', { name: 'Mostrar todas as áreas' }).click();
    for (const nome of ['Dieta: 0', 'Treino: 0']) await expect(filtro(page, nome)).toBeVisible();
    // A maior contagem primeiro: as com 1 antes das com 0.
    const ordem = await lateral(page).getByRole('group', { name: 'Área' }).getByRole('listitem').getByRole('button')
      .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    expect(ordem).toEqual(['Agenda: 1', 'Financeiro: 1', 'Dieta: 0', 'Treino: 0']);
    await lateral(page).getByRole('button', { name: 'Mostrar só com novidades' }).click();
    await expect(filtro(page, 'Dieta: 0')).toHaveCount(0);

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
    for (const nome of ['Correção: 1', 'Novidade: 0', 'Dieta: 1']) await expect(filtro(page, nome)).toBeVisible();
    // Agenda tem zero com esta busca: escondida até "Mostrar todas as áreas".
    await expect(filtro(page, /^Agenda:/)).toHaveCount(0);
    await expect(lateral(page).getByRole('button', { name: 'Mostrar todas as áreas' })).toBeVisible();
  });

  test('a data vai no cabeçalho do cartão, na linha dos selos, sem a coluna de datas ao lado', async ({ page }) => {
    const servidor = servidorDasNovidades({ adiadoHoje: true });
    await abrir(page, 1280, '/treinador/novidades', servidor.api);
    const dieta = cartao(page, 'nov-teste-correcao-dieta');
    const data = dieta.getByText('20/11, sex', { exact: true });
    await expect(data).toBeVisible();
    const [d, selo, c] = await Promise.all([data, dieta.getByText('Correção', { exact: true }), dieta].map(caixa));
    expect(Math.abs((d.y + d.height / 2) - (selo.y + selo.height / 2))).toBeLessThan(8);
    // O cartão começa na borda esquerda do feed: nada de coluna de data antes dele.
    const feed = await caixa(page.getByTestId('feed-das-novidades'));
    expect(Math.abs(c.x - feed.x)).toBeLessThanOrEqual(1);
    await expect(cartao(page, 'nov-teste-agenda-nova').getByText('08/12, ter', { exact: true })).toBeVisible();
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

test('1920 px: a coluna do resumo traz "Marcar todas", "Neste mês" por tipo e "Por área"; tocar filtra', async ({ page }) => {
  await page.clock.setFixedTime(HOJE);
  const servidor = servidorDasNovidades({ adiadoHoje: true });
  await abrir(page, 1920, '/treinador/novidades', servidor.api, COM_FINANCEIRO, 1080);
  const resumo = page.getByTestId('coluna-do-resumo');
  // "Marcar todas" sai do cabeçalho e vai para o topo da coluna do resumo (uma vez só na página).
  await expect(resumo.getByRole('button', { name: 'Marcar todas como vistas' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Marcar todas como vistas' })).toHaveCount(1);
  const mes = resumo.getByTestId('neste-mes');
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

  // "Por área": só as áreas de dezembro com novidade (a Dieta é de novembro).
  const porArea = resumo.getByTestId('por-area');
  for (const area of ['Agenda', 'Financeiro', 'Treino']) {
    await expect(porArea.getByRole('button', { name: `Filtrar por área ${area}: 1 neste mês`, exact: true })).toBeVisible();
  }
  await expect(porArea.getByRole('button', { name: /Dieta/ })).toHaveCount(0);
  const agenda = porArea.getByRole('button', { name: 'Filtrar por área Agenda: 1 neste mês' });
  await agenda.click();
  await expect(agenda).toHaveAttribute('aria-pressed', 'true');
  await expect(filtro(page, 'Agenda: 1')).toHaveAttribute('aria-pressed', 'true');
  await expect(cartao(page, 'nov-teste-treino-rapido')).toHaveCount(0);
  await agenda.click();
  await expect(cartao(page, 'nov-teste-treino-rapido')).toBeVisible();
});

test.describe('grade na largura toda', () => {
  for (const [largura, colunas] of [[1366, 1], [1920, 2], [2560, 3]] as const) {
    test(`${largura} px: ${colunas} ${colunas === 1 ? 'coluna' : 'colunas'} na grade`, async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true });
      await abrir(page, largura, '/treinador/novidades', servidor.api, COM_VOLUME, 1080);
      await expect(cartao(page, 'nov-teste-agenda-nova')).toBeVisible();
      await expect(colunasDeDezembro(page)).toHaveCount(colunas);
      // As colunas dividem o feed por igual, com o cartão de pelo menos 500 (CARTAO_MINIMO).
      const larguras = await colunasDeDezembro(page).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
      for (const l of larguras) expect(l).toBeGreaterThanOrEqual(CARTAO_MINIMO - 1);
      expect(Math.max(...larguras) - Math.min(...larguras)).toBeLessThanOrEqual(1);
    });
  }

  test('1366 px: "Neste mês" no topo do feed, acima do primeiro mês', async ({ page }) => {
    await page.clock.setFixedTime(HOJE);
    const servidor = servidorDasNovidades({ adiadoHoje: true });
    await abrir(page, 1366, '/treinador/novidades', servidor.api, COM_FINANCEIRO, 768);
    const feed = page.getByTestId('feed-das-novidades');
    const mes = feed.getByTestId('neste-mes');
    await expect(mes).toBeVisible();
    await expect(page.getByTestId('coluna-do-resumo')).toHaveCount(0);
    const [m, f, dezembro] = await Promise.all([mes, feed, page.getByRole('heading', { name: 'Dezembro de 2026' })].map(caixa));
    expect(Math.abs(m.y - f.y)).toBeLessThanOrEqual(1);
    expect(m.y + m.height).toBeLessThan(dezembro.y);
    // Na largura do feed e com os três tipos lado a lado.
    expect(Math.abs(m.width - f.width)).toBeLessThanOrEqual(1);
    await expect(mes.getByRole('button', { name: 'Filtrar por novidades: 2 neste mês', exact: true })).toBeVisible();
    // "Marcar todas" fica no cabeçalho da página.
    await expect(page.getByRole('button', { name: 'Marcar todas como vistas' })).toHaveCount(1);
    await expect(page.getByTestId('coluna-do-resumo').getByRole('button', { name: 'Marcar todas como vistas' })).toHaveCount(0);
  });

  for (const [largura, altura] of [[2560, 1080], [3440, 1440]] as const) {
    test(`${largura} px: sem faixa vazia dos lados; filtros e resumo encostados nas laterais`, async ({ page }) => {
      const servidor = servidorDasNovidades({ adiadoHoje: true });
      await abrir(page, largura, '/treinador/novidades', servidor.api, COM_VOLUME, altura);
      await expect(cartao(page, 'nov-teste-agenda-nova')).toBeVisible();
      const [b, filtros, resumo] = await Promise.all([bloco(page), lateral(page), page.getByTestId('coluna-do-resumo')].map(caixa));
      expect(Math.abs(filtros.x - b.x)).toBeLessThanOrEqual(1);
      expect(Math.abs((resumo.x + resumo.width) - (b.x + b.width))).toBeLessThanOrEqual(1);
      // E o bloco vai de uma borda à outra da área, só com o respiro lateral do tema.
      const sobra = await medirSobra(page);
      if (!sobra) throw new Error('a página não desenhou nada');
      expect(sobra.esquerda).toBeLessThanOrEqual(limiteDeSobra(sobra.area));
      expect(sobra.direita).toBeLessThanOrEqual(limiteDeSobra(sobra.area));
    });
  }

  test('2560 px: "Ler mais" abre dentro do cartão e só empurra a própria coluna, sem buraco', async ({ page }) => {
    const servidor = servidorDasNovidades({ adiadoHoje: true });
    await abrir(page, 2560, '/treinador/novidades', servidor.api, COM_VOLUME, 1080);
    await expect(colunasDeDezembro(page)).toHaveCount(3);
    const [primeira, ...outras] = await colunasDeDezembro(page).all();
    const doAberto = cartoesDa(primeira).nth(0);
    const deBaixo = cartoesDa(primeira).nth(1);
    await expect(deBaixo).toBeVisible();
    const posicoes = async () => Promise.all(outras.map(async (c) => (await cartoesDa(c).evaluateAll((els) => els.map((e) => {
      const r = e.getBoundingClientRect();
      return [Math.round(r.left), Math.round(r.top)];
    })))));
    const antes = await posicoes();
    const alturaAntes = (await caixa(doAberto)).height;

    await doAberto.getByRole('button', { name: /^Ler mais: / }).click();
    await expect(doAberto.getByRole('button', { name: /^Mostrar menos: / })).toBeVisible();
    await expect(doAberto.locator('[data-testid^="detalhe-"]')).toBeVisible();
    const [a, b] = await Promise.all([doAberto, deBaixo].map(caixa));
    expect(a.height).toBeGreaterThan(alturaAntes);
    // O de baixo encosta no aberto com o vão da grade (24), sem buraco.
    expect(Math.abs(b.y - (a.y + a.height) - 24)).toBeLessThanOrEqual(1);
    expect(Math.abs(b.x - a.x)).toBeLessThanOrEqual(1);
    // As outras colunas não se mexem.
    expect(await posicoes()).toEqual(antes);
  });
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
  // Com o tipo Novidade, as áreas sem novidade somem do painel até "Mostrar todas as áreas".
  await painel.getByRole('radio', { name: 'Novidade, 2' }).click();
  await expect(painel.getByRole('radio', { name: 'Agenda, 1' })).toBeVisible();
  await expect(painel.getByRole('radio', { name: /^Dieta, / })).toHaveCount(0);
  await painel.getByRole('button', { name: 'Mostrar todas as áreas' }).click();
  await expect(painel.getByRole('radio', { name: 'Dieta, 0' })).toBeVisible();
  await painel.getByRole('radio', { name: /^Todos/ }).click();
  await painel.getByRole('radio', { name: /^Só não vistas, / }).click();
  // O "Mostrar N novidades" do rodapé (o "Mostrar todas as áreas" e o "Mostrar só com novidades" também começam assim).
  await painel.getByRole('button', { name: /^Mostrar (\d+ )?novidades?$/ }).click();
  await expect(page.getByText('Só não vistas', { exact: true })).toBeVisible();
  await expect(cartao(page, 'nov-teste-agenda-nova')).toHaveCount(0);
  await expect(cartao(page, 'nov-teste-financeiro-pix')).toHaveCount(0);
  // A Dieta começa bem abaixo da dobra: estava na foto, com certeza.
  await expect(cartao(page, 'nov-teste-correcao-dieta')).toHaveCount(1);
});
