import { expect, test } from '@playwright/test';

import type { ConsultoriaResponse } from '../../../src/api/tipos';
import { json } from '../../api-falsa';
import { MARCA_AURORA, prepararTreinadoraAurora } from '../seed-base-aurora';
import { estado } from './estado';
import { COR_NOVA_P15 } from './gestao-b-dados';
import { GravadorFluxo, prepararPaginaParaVideo } from './gravador-fluxo';

/**
 * P15b · Fonte do nome: tela Marca no estado do quadro 04 do P15 (cor #3B5BDB digitada, sem salvar), mas sem logo, porque
 * com logo a prévia mostra a imagem no lugar do nome. Painel 1920×1080 @2, escuro; API simulada, nada sai da máquina.
 * `P15B_SONDA=1` só confere (capturas de tela na pasta TEMP) sem abrir o gravador, que apagaria a pasta do fluxo.
 */
test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, colorScheme: 'dark', contextOptions: { reducedMotion: 'reduce' } });

test('P15b - Fonte do nome', async ({ page }) => {
  const consultoria = estado<ConsultoriaResponse>({
    marca: { ...MARCA_AURORA }, versao: 4, diasAtualizacaoPadrao: 14, metaDoPeso: 'REDUZIR',
    whatsapp: '(11) 90000-0000', emailRemetenteNome: 'Consultoria Aurora', emailResponderPara: 'contato@exemplo.com',
  });
  await prepararPaginaParaVideo(page);
  const api = await prepararTreinadoraAurora(page, { rotasExtras: { 'GET /consultoria': (_p, route) => json(route, consultoria.valor) } });
  // Depois do seed (vale mais que a rota do logo fixo): o DELETE tira o logo da consultoria em memória.
  await page.route((url) => url.pathname.endsWith('/consultoria/marca/logo'), async (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback();
    consultoria.valor = { ...consultoria.valor, marca: { ...consultoria.valor.marca, logoUrl: null } };
    return json(route, consultoria.valor.marca);
  });

  await page.goto('/treinador/marca');
  expect(await page.evaluate(() => ({ l: window.innerWidth, a: window.innerHeight, e: window.devicePixelRatio }))).toEqual({ l: 1920, a: 1080, e: 2 });
  const previa = page.getByTestId('previa-da-paleta');
  await expect(previa).toBeVisible();

  // Preparação fora dos quadros: tira o logo (o nome volta ao menu e à prévia) e digita a cor do P15, como no quadro 04 dele.
  await page.getByRole('button', { name: 'Remover logo' }).click();
  await page.getByRole('alertdialog', { name: 'Remover a logo?' }).getByRole('button', { name: 'Remover logo' }).click();
  await expect(page.getByText('Logo removida. O nome da consultoria aparece no lugar.')).toBeVisible();
  await expect(page.getByText('Logo removida. O nome da consultoria aparece no lugar.')).toBeHidden({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Enviar logo' })).toBeVisible();
  await page.getByRole('radio', { name: /^Cor personalizada/ }).click();
  const seletor = page.getByRole('dialog', { name: 'Cor personalizada' });
  const campoCor = seletor.getByRole('textbox', { name: 'Código HEX' });
  await campoCor.fill(COR_NOVA_P15);
  await expect(campoCor).toHaveValue(COR_NOVA_P15);
  await seletor.getByRole('button', { name: /^Usar a cor / }).click();
  await expect(seletor).toHaveCount(0);
  await page.mouse.move(1900, 1070);

  const fontes = page.getByRole('radiogroup', { name: 'Fonte do nome' });
  const padrao = fontes.getByRole('radio', { name: /fonte Padrão$/ });
  const esportiva = fontes.getByRole('radio', { name: /fonte Alta$/ });
  await expect(padrao).toHaveAttribute('aria-checked', 'true');
  // O nome da prévia: o texto "Consultoria Aurora" dentro da prévia (topo do Início do aluno e da tela de entrar).
  const nomesNaPrevia = previa.getByText('Consultoria Aurora', { exact: true });
  await expect(nomesNaPrevia.first()).toBeVisible();
  const familiaDoNome = () => nomesNaPrevia.first().evaluate((n) => getComputedStyle(n).fontFamily);
  await page.evaluate(() => document.fonts.ready);

  if (process.env.P15B_SONDA) {
    const pasta = process.env.TEMP ?? '.';
    console.log('nomes na prévia:', await nomesNaPrevia.count(), 'família antes:', await familiaDoNome());
    await page.screenshot({ path: `${pasta}/p15b-sonda-01.png` });
    await esportiva.click();
    await expect(esportiva).toHaveAttribute('aria-checked', 'true');
    await page.evaluate(() => document.fonts.ready);
    const familia = await familiaDoNome();
    console.log('família depois:', familia, 'carregada:', await page.evaluate((f) => document.fonts.check(`24px ${f}`), familia));
    await page.screenshot({ path: `${pasta}/p15b-sonda-02.png` });
    return;
  }

  const g = new GravadorFluxo(page, { id: 'P15b', nomeCurto: 'fonte-do-nome', titulo: 'Fonte do nome', superficie: 'painel', api });
  await g.quadro({
    passo: 'fonte-padrao', descricao: 'Marca sem logo e com a cor #3B5BDB: "Fonte do nome" no padrão (Geist), o nome aparece na prévia',
    foco: [fontes, previa], toque: esportiva,
  });
  await esportiva.click();
  await expect(esportiva).toHaveAttribute('aria-checked', 'true');
  await expect.poll(familiaDoNome).toContain('BebasNeue');
  await page.evaluate(() => document.fonts.ready);
  await g.quadro({
    passo: 'fonte-esportiva', descricao: 'Fonte "Esportiva, alta" escolhida: a prévia mostra o nome da consultoria na fonte nova',
    foco: [esportiva, previa],
  });
  await g.finalizar();
});
