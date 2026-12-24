import { expect, test, type Page } from '@playwright/test';

import { fixarHoje } from './aluno';
import { abrirRota, ACESSO_TOTAL } from './sem-faixa-vazia/base';
import { apiDaFicha, ID_DA_FICHA } from './sem-faixa-vazia/dados-a/ficha';
import { caixaParada } from './layoutEstavel';

/** Texto D2 (15/12): o sublinhado da aba ativa desliza até a nova. */
const eu = { permissoes: [...ACESSO_TOTAL] };
const abrir = (page: Page) => abrirRota(page, {
  arquivo: 'treinador/alunos/[id]', nome: 'd2', caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=resumo`, preparar: fixarHoje, eu, pronta: /./, api: apiDaFicha(),
}, { largura: 1280, altura: 800, nome: '1280' }, false);

/** Onde está o sublinhado e onde está a aba (em px da página). */
/** As abas da ficha (dentro de uma aba pode haver outras `Abas`, cada uma com o seu traço). */
const abasDaFicha = (page: Page) => page.getByRole('tablist').filter({ has: page.getByRole('tab', { name: 'Resumo', exact: true }) });

async function indicadorEAba(page: Page, rotulo: string) {
  const ind = await caixaParada(abasDaFicha(page).getByTestId('indicador-das-abas'));
  const aba = await caixaParada(page.getByRole('tab', { name: rotulo, exact: true }));
  return { ind, aba };
}

/**
 * Amostra a posição do traço a cada quadro desde antes do toque (um intervalo fixo depois do clique dependia da máquina:
 * no Actions o deslize já tinha acabado ou nem tinha começado aos 60 ms).
 */
const amostrarTraco = (page: Page) => abasDaFicha(page).getByTestId('indicador-das-abas').evaluate((el) => {
  const amostras: number[] = [];
  (window as unknown as { amostrasDoTraco: number[] }).amostrasDoTraco = amostras;
  const fim = performance.now() + 1500;
  const quadro = () => { amostras.push(el.getBoundingClientRect().x); if (performance.now() < fim) requestAnimationFrame(quadro); };
  requestAnimationFrame(quadro);
});
const amostrasDoTraco = (page: Page) => page.evaluate(() => (window as unknown as { amostrasDoTraco: number[] }).amostrasDoTraco);

test('o sublinhado fica sob a aba ativa e desliza até a nova (e só há um)', async ({ page }) => {
  await abrir(page);
  await expect(abasDaFicha(page).getByTestId('indicador-das-abas')).toHaveCount(1);
  const confere = async (rotulo: string) => expect.poll(async () => {
    const { ind, aba } = await indicadorEAba(page, rotulo);
    return !!ind && !!aba && Math.abs(ind.x - aba.x) < 1.5 && Math.abs(ind.width - aba.width) < 1.5 && Math.abs(ind.y + ind.height - (aba.y + aba.height)) < 2;
  }).toBe(true);
  await confere('Resumo');
  const antes = (await indicadorEAba(page, 'Resumo')).ind!;
  const destino = (await caixaParada(page.getByRole('tab', { name: 'Evolução', exact: true })))!;
  await amostrarTraco(page);
  await page.getByRole('tab', { name: 'Evolução', exact: true }).click();
  await confere('Evolução');
  // No meio do deslize o traço passou entre as duas abas (não pulou de uma vez).
  const amostras = await amostrasDoTraco(page);
  expect(amostras.some((x) => x > antes.x + 1 && x < destino.x - 1)).toBe(true);
});

test('com movimento reduzido o sublinhado vai direto, sem deslizar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page);
  await expect.poll(async () => { const { ind, aba } = await indicadorEAba(page, 'Resumo'); return !!ind && !!aba && Math.abs(ind.x - aba.x) < 1.5; }).toBe(true);
  const antes = (await indicadorEAba(page, 'Resumo')).ind!;
  await amostrarTraco(page);
  await page.getByRole('tab', { name: 'Evolução', exact: true }).click();
  await expect.poll(async () => {
    const { ind, aba } = await indicadorEAba(page, 'Evolução');
    return Math.abs(ind!.x - aba!.x);
  }).toBeLessThan(1.5);
  // Nenhum quadro no meio do caminho: saiu de uma aba e apareceu na outra (a folga cobre a aba que muda de peso).
  const depois = (await indicadorEAba(page, 'Evolução')).ind!;
  expect((await amostrasDoTraco(page)).filter((x) => Math.abs(x - antes.x) > 8 && Math.abs(x - depois.x) > 8)).toEqual([]);
});

// O atraso do esqueleto está no `src/ui/Esqueleto.test.tsx` (na ficha o pré-carregamento já enche o cache antes do toque).
