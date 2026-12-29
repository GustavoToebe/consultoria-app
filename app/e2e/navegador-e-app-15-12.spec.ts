import { expect, test, type Page } from '@playwright/test';

import { PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { colunasEstaveis } from './alturasDeColunas';
import { RESOLUCOES } from './sem-faixa-vazia/base';
import { caixaParada, conferirLayoutEstavel, conferirVaosEntreCartoes, esperarAssentar } from './layoutEstavel';
import { medirColunasQueAcabamCedo } from './sem-faixa-vazia/colunas';
import { maiorVazioNosCartoes, VAZIO_MAXIMO_NO_CARTAO } from './sem-faixa-vazia/vazio-nos-cartoes';

/**
 * Aparência e preferências, "Navegador e app" (15/12, `docs/planos/configuracoes-tres-telas-15-12.md`, lote A): as barras de
 * rolagem e o "Instalar o app" num cartão só (sem a linha própria de largura toda), o estado instalado sem mudar a altura
 * do cartão e as colunas terminando juntas sem cartão com área vazia dentro, nas cinco resoluções do teste-guarda, com o
 * app nos três estados do "Instalar o app" (15/12, depois do #342: a seção sumia quando o navegador não oferecia o clique
 * único, como o Chrome com o app já instalado e aberto numa aba): `prompt` (clique único), `instalado` e `menu` (sem o
 * `beforeinstallprompt`: os passos do menu do navegador). O Playwright não instala PWA: o `beforeinstallprompt` é disparado
 * à mão e o "instalado" é o `navigator.standalone` do Safari. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const cartao = (page: Page) => page.getByTestId('preferencias-navegador');

type EstadoDoInstalar = 'prompt' | 'instalado' | 'menu';

async function abrir(page: Page, largura: number, altura: number, estado: EstadoDoInstalar) {
  const instalado = estado === 'instalado';
  await page.setViewportSize({ width: largura, height: altura });
  if (instalado) await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }));
  const { errosDaPagina } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { unidadeDeCargaHabilitada: true, regrasAtencaoHabilitada: true, permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /eu/preferencias-de-push': { corpo: { atencao: true } },
  });
  await page.goto('/treinador/ajustes');
  await expect(page.getByRole('heading', { name: 'Aparência e preferências', level: 1 })).toBeVisible();
  if (estado === 'prompt') {
    await page.evaluate(() => {
      const evento = new Event('beforeinstallprompt', { cancelable: true });
      Object.assign(evento, { prompt: () => Promise.resolve(), userChoice: Promise.resolve({ outcome: 'accepted' }) });
      window.dispatchEvent(evento);
    });
  }
  await expect(page.getByRole('heading', { name: 'Avisos no celular', level: 2 })).toBeVisible();
  await expect(cartao(page).getByRole('heading', { name: 'Instalar o app', level: 3 })).toBeVisible();
  return errosDaPagina;
}

/**
 * Diferença máxima entre o fim da coluna mais alta e o da mais curta (15/12, item 2 do pedido: ordem fixa por faixa,
 * `ORDEM_POR_COLUNAS`). O "Modo daltônico" (21/12) somou ~88 à Leitura: em duas colunas a ordem de hoje continua a que fecha
 * melhor, com 88 em 1280, 58 em 1366 e até 66 em 1920; em três, o Navegador passou a abrir a última coluna (como na
 * ultralarga), e a sobra fica no fim da mais curta, sem espalhar nem esticar cartão. O teto aqui segura que não piore.
 * 29/12: "Avisos no celular" ganhou três interruptores de interessados (de ~133 para 313). Em três colunas nenhuma ordem com o
 * Navegador no topo da última fecha em menos de 129 (2560) e 91 (3440); o teto das duas subiu para esses valores.
 * 29/12, lote seguinte: "Versão do app" somou 69 ao "Navegador e app"; nenhuma ordem que mantenha "Botões e destaques" sob o Tema
 * fecha menos que o medido (103 em 1366, 123 em 1920, 198 em 2560 e 144 em 3440).
 */
const DIFERENCA_MAXIMA: Record<number, number> = { 1280: 90, 1366: 104, 1920: 124, 2560: 200, 3440: 146 };

for (const r of RESOLUCOES) for (const estado of ['prompt', 'instalado', 'menu'] as const) {
  test(`${r.nome}, ${estado}: "Navegador e app" com o "Instalar o app", colunas próximas, vão padrão, estável e sem área vazia`, async ({ page }) => {
    const errosDaPagina = await abrir(page, r.largura, r.altura, estado);
    const navegador = cartao(page);
    await expect(navegador.getByRole('heading', { name: 'Navegador e app', level: 2 })).toBeVisible();
    await expect(navegador.getByRole('switch', { name: 'Barras de rolagem escuras' })).toBeVisible();
    if (estado === 'menu') {
      await expect(navegador.getByText('Abra o menu do navegador (⋮ ou ⋯).')).toBeVisible();
      await expect(navegador.getByRole('button', { name: 'Instalar app' })).toHaveCount(0);
      await expect(navegador.getByText('App instalado neste aparelho', { exact: true })).toHaveCount(0);
    } else {
      await expect(navegador.getByText('Abre pelo ícone, em janela própria, sem a barra do navegador.')).toBeVisible();
    }
    if (estado === 'instalado') {
      await expect(navegador.getByText('App instalado neste aparelho', { exact: true })).toBeVisible();
      await expect(navegador.getByRole('button', { name: 'Instalar app' })).toHaveCount(0);
    } else if (estado === 'prompt') {
      await expect(navegador.getByRole('button', { name: 'Instalar app' })).toBeVisible();
    }
    // Sem a linha própria de largura toda: o cartão de antes não existe e o "Navegador e app" tem a largura de uma coluna.
    await expect(page.getByTestId('cartao-instalar-pwa')).toHaveCount(0);
    await esperarAssentar(page, 'preferencias-', 6);
    const colunas = await colunasEstaveis(page, 'preferencias');
    const resumo = colunas.map((c) => `${c.pecas.join('+')}=${Math.round(c.fim)}`).join(' | ');
    test.info().annotations.push({ type: 'colunas', description: resumo });
    expect(colunas.length, resumo).toBeGreaterThan(1);
    // Três colunas (2560 e 3440): o Navegador no topo da última coluna.
    if (colunas.length === 3) expect(colunas[2].pecas[0], resumo).toBe('navegador');
    const fins = colunas.map((c) => c.fim);
    expect(Math.max(...fins) - Math.min(...fins), `diferença entre o fim das colunas · ${resumo}`).toBeLessThanOrEqual(DIFERENCA_MAXIMA[r.largura]);
    const larguraDaColuna = (await caixaParada(page.getByTestId('preferencias-tema')))!.width;
    expect(Math.abs((await caixaParada(navegador))!.width - larguraDaColuna)).toBeLessThan(2);
    // 15/12 (regra do Gustavo, trocada): o vão padrão entre os cartões; a diferença entre as colunas fica no fim da mais curta ...
    await conferirVaosEntreCartoes(page, 'preferencias-', 16);
    expect(await medirColunasQueAcabamCedo(page), resumo).toEqual([]);
    // ... e nenhum cartão esticado com área vazia dentro, nada se mexe parado e nada rola na horizontal.
    const vazio = await maiorVazioNosCartoes(page, '[data-testid^="preferencias-"] [data-testid="cartao"]');
    expect(vazio.vazio, `vazio dentro de "${vazio.cartao}" · ${resumo}`).toBeLessThan(VAZIO_MAXIMO_NO_CARTAO);
    await conferirLayoutEstavel(page, 'preferencias-');
    expect(await page.evaluate(() => [...document.querySelectorAll('div')].some((d) => d.scrollWidth > d.clientWidth + 1
      && ['auto', 'scroll'].includes(getComputedStyle(d).overflowX)) || document.documentElement.scrollWidth > window.innerWidth), 'rolagem horizontal').toBe(false);
    expect(errosDaPagina).toEqual([]);
  });
}

test('1280: instalar troca o botão por "✓ App instalado neste aparelho" sem mudar a altura do cartão', async ({ page }) => {
  const errosDaPagina = await abrir(page, 1280, 720, 'prompt');
  await colunasEstaveis(page, 'preferencias');
  const antes = (await caixaParada(cartao(page)))!.height;
  await cartao(page).getByRole('button', { name: 'Instalar app' }).click();
  await expect(cartao(page).getByText('App instalado neste aparelho', { exact: true })).toBeVisible();
  await expect(cartao(page).getByRole('heading', { name: 'Instalar o app', level: 3 })).toBeVisible();
  expect(Math.abs((await caixaParada(cartao(page)))!.height - antes)).toBeLessThanOrEqual(1);
  expect(errosDaPagina).toEqual([]);
});
