import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe } from '../src/api/tipos';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';

/**
 * Modal "Foto de perfil" da ficha (pedido de 11/12, docs/planos/foto-de-perfil-modal-11-12.md): o avatar ao lado do nome é
 * o botão "Ver foto de perfil" e abre a foto grande (sem ampliar além do tamanho dela) com as ações de sempre para quem
 * edita: "Trocar foto" passa pelo ajuste no formato do avatar (sobe um quadrado), "Remover foto" pede a confirmação de
 * antes. Sem foto, as iniciais e só "Escolher da galeria"; quem só vê abre só a foto. Esc e o fundo fecham e o foco volta
 * ao avatar. Só imagens fictícias (blocos de cor gerados no navegador) e nada da foto no console.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const CAMINHO = `/alunos/${ALUNO_ID}/foto-perfil`;
const AVATAR = 'Ver foto de perfil';
const ARQUIVO = 'retrato-ficticio-modal.jpg';

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

/** JPEG fictício: metade esquerda laranja, direita azul (sem pessoa nenhuma). */
async function jpegFicticio(page: Page, largura: number, altura: number): Promise<Buffer> {
  const base64 = await page.evaluate(([l, a]) => {
    const canvas = document.createElement('canvas');
    canvas.width = l;
    canvas.height = a;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ff8000';
    ctx.fillRect(0, 0, l / 2, a);
    ctx.fillStyle = '#0040ff';
    ctx.fillRect(l / 2, 0, l / 2, a);
    return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  }, [largura, altura]);
  return Buffer.from(base64, 'base64');
}

/** O JPEG de dentro do multipart (do FFD8 ao último FFD9). */
function jpegDoCorpo(corpo: Buffer): Buffer {
  const inicio = corpo.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
  const fim = corpo.lastIndexOf(Buffer.from([0xff, 0xd9]));
  expect(inicio).toBeGreaterThanOrEqual(0);
  return corpo.subarray(inicio, fim + 2);
}

async function medidasDoJpeg(page: Page, jpeg: Buffer) {
  return page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const imagem = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
    return { largura: imagem.width, altura: imagem.height };
  }, jpeg.toString('base64'));
}

/** A API da foto com estado: começa com ou sem foto (400×400 por padrão); o PUT guarda o que subiu e devolve depois. */
async function abrirFicha(page: Page, o: { largura: number; comFoto: boolean; soLeitura?: boolean; ladoDaFoto?: number }) {
  await page.setViewportSize({ width: o.largura, height: 900 });
  const console: string[] = [];
  page.on('console', (m) => console.push(m.text()));
  // Gerada antes de abrir o app (na página em branco): a ficha já abre com a foto, sem recarregar.
  let foto: Buffer | null = o.comFoto ? await jpegFicticio(page, o.ladoDaFoto ?? 400, o.ladoDaFoto ?? 400) : null;
  const subidas: Buffer[] = [];
  const permissoes = o.soLeitura ? PERMISSOES_TREINADOR.filter((p) => p !== 'ALUNO_ALTERAR') : PERMISSOES_TREINADOR;
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: (_p, route) => json(route, FICHA),
    [`GET ${CAMINHO}`]: (_p, route) => (foto
      ? route.fulfill({ status: 200, contentType: 'image/jpeg', body: foto })
      : json(route, erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO').corpo, 404)),
    [`PUT ${CAMINHO}`]: (_p, route) => {
      const corpo = route.request().postDataBuffer() ?? Buffer.alloc(0);
      subidas.push(corpo);
      foto = jpegDoCorpo(corpo);
      return json(route, { atualizadaEm: '2026-12-11T12:00:00Z' });
    },
    [`DELETE ${CAMINHO}`]: (_p, route) => {
      foto = null;
      return route.fulfill({ status: 204 });
    },
  });
  await page.goto('/treinador/alunos/' + ALUNO_ID);
  await expect(page.getByRole('heading', { level: 1, name: ALUNO.nome })).toBeVisible();
  return { ...api, console, subidas };
}

const avatar = (page: Page) => page.getByRole('button', { name: AVATAR, exact: true });
const modal = (page: Page) => page.getByRole('dialog', { name: 'Foto de perfil' });
const fotoDoModal = (page: Page) => modal(page).getByRole('img', { name: `Foto de perfil de ${ALUNO.nome}` });
const pedidosDaFoto = (pedidos: PedidoFalso[], metodo: string) => pedidos.filter((p) => p.metodo === metodo && p.caminho === CAMINHO);

/** Nada da foto no console: nem o endereço (`blob:`/`data:`) nem o nome do arquivo escolhido. */
function semFotoNoConsole(linhas: string[]) {
  expect(linhas.filter((l) => /blob:|data:image|retrato-ficticio|foto-perfil/.test(l))).toEqual([]);
}

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test('clicar no avatar abre a foto grande; Esc e o fundo fecham e o foco volta ao avatar', async ({ page }) => {
      const { errosDaPagina, console } = await abrirFicha(page, { largura, comFoto: true });
      await expect(avatar(page)).toHaveCSS('cursor', 'pointer');
      await avatar(page).click();
      await expect(modal(page)).toBeVisible();
      await expect(fotoDoModal(page)).toBeVisible();
      // Grande e redonda, no maior tamanho que cabe sem passar dos 400 px da foto.
      const caixa = (await fotoDoModal(page).boundingBox())!;
      expect(Math.round(caixa.width)).toBe(Math.round(caixa.height));
      expect(caixa.width).toBeLessThanOrEqual(400.5);
      // No PC cabe inteira: o círculo de 400 px, menos a borda de 1 px de cada lado (a imagem medida fica dentro dela).
      if (largura === 1280) expect(Math.round(caixa.width)).toBeGreaterThanOrEqual(398);
      else expect(caixa.width).toBeGreaterThan(300);
      // Com foto e quem edita: "Trocar foto" e "Remover foto".
      await expect(modal(page).getByRole('button', { name: 'Trocar foto', exact: true })).toBeVisible();
      await expect(modal(page).getByRole('button', { name: 'Remover foto', exact: true })).toBeVisible();

      await page.keyboard.press('Escape');
      await expect(modal(page)).toHaveCount(0);
      await expect(avatar(page)).toBeFocused();

      // Clique fora (no véu, no canto de cima) também fecha.
      await avatar(page).click();
      await expect(modal(page)).toBeVisible();
      await page.mouse.click(5, 5);
      await expect(modal(page)).toHaveCount(0);
      semFotoNoConsole(console);
      expect(errosDaPagina).toEqual([]);
    });

    test('trocar foto passa pelo ajuste no formato do avatar e o avatar atualiza', async ({ page }) => {
      const { pedidos, errosDaPagina, console, subidas } = await abrirFicha(page, { largura, comFoto: true });
      const paisagem = await jpegFicticio(page, 320, 240);
      await avatar(page).click();
      const baixadas = pedidosDaFoto(pedidos, 'GET').length;
      const [seletor] = await Promise.all([page.waitForEvent('filechooser'), modal(page).getByRole('button', { name: 'Trocar foto', exact: true }).click()]);
      await seletor.setFiles({ name: ARQUIVO, mimeType: 'image/jpeg', buffer: paisagem });
      const ajuste = page.getByRole('dialog', { name: 'Ajustar foto de perfil' });
      await expect(ajuste).toBeVisible();
      // Nada sobe antes do "Usar foto"; a prévia é o círculo do avatar.
      expect(subidas).toHaveLength(0);
      await ajuste.getByRole('button', { name: 'Aproximar' }).click();
      await ajuste.getByRole('button', { name: 'Usar foto', exact: true }).click();
      await expect(ajuste).toHaveCount(0);
      await expect.poll(() => subidas.length, { timeout: 15_000 }).toBe(1);
      // Sobe um quadrado (o formato do avatar), com nome fixo: o nome original não sai do aparelho.
      const corpo = subidas[0].toString('latin1');
      expect(corpo).toContain('filename="foto.jpg"');
      expect(corpo).not.toContain('retrato-ficticio');
      const medidas = await medidasDoJpeg(page, jpegDoCorpo(subidas[0]));
      expect(medidas.largura).toBe(medidas.altura);
      expect(medidas.largura).toBeLessThanOrEqual(240);
      await expect(page.getByText('Foto de perfil salva.')).toBeVisible();
      // O avatar e a foto do modal baixam de novo.
      await expect.poll(() => pedidosDaFoto(pedidos, 'GET').length).toBeGreaterThanOrEqual(baixadas + 2);
      await expect(fotoDoModal(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('img', { name: `Foto de perfil de ${ALUNO.nome}` })).toBeVisible();
      semFotoNoConsole(console);
      expect(errosDaPagina).toEqual([]);
    });

    test('remover pede a confirmação de antes e volta às iniciais', async ({ page }) => {
      const { pedidos, errosDaPagina, console } = await abrirFicha(page, { largura, comFoto: true });
      await avatar(page).click();
      await expect(fotoDoModal(page)).toBeVisible();
      await modal(page).getByRole('button', { name: 'Remover foto', exact: true }).click();
      await expect(page.getByText('Remover a foto de perfil?')).toBeVisible();
      expect(pedidosDaFoto(pedidos, 'DELETE')).toHaveLength(0);
      await page.getByRole('button', { name: 'Remover', exact: true }).click();
      await expect.poll(() => pedidosDaFoto(pedidos, 'DELETE').length).toBe(1);
      await expect(page.getByText('Foto de perfil removida.')).toBeVisible();
      // O modal continua, agora com as iniciais e só "Escolher da galeria".
      await expect(fotoDoModal(page)).toHaveCount(0);
      await expect(modal(page).getByText('AT', { exact: true })).toBeVisible();
      await expect(modal(page).getByRole('button', { name: 'Escolher da galeria', exact: true })).toBeVisible();
      await expect(modal(page).getByRole('button', { name: /^(Remover|Trocar) foto$/ })).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('img', { name: `Foto de perfil de ${ALUNO.nome}` })).toHaveCount(0);
      semFotoNoConsole(console);
      expect(errosDaPagina).toEqual([]);
    });

    test('aluno sem foto: iniciais grandes e só "Escolher da galeria"', async ({ page }) => {
      const { errosDaPagina } = await abrirFicha(page, { largura, comFoto: false });
      await avatar(page).click();
      await expect(modal(page).getByText('AT', { exact: true })).toBeVisible();
      const caixa = (await modal(page).getByText('AT', { exact: true }).locator('..').boundingBox())!;
      expect(caixa.width).toBeGreaterThan(200);
      await expect(fotoDoModal(page)).toHaveCount(0);
      await expect(modal(page).getByRole('button', { name: 'Escolher da galeria', exact: true })).toBeVisible();
      await expect(modal(page).getByRole('button', { name: /^(Remover|Trocar|Tirar) foto$/ })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('perfil só leitura vê a foto sem ações', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrirFicha(page, { largura, comFoto: true, soLeitura: true });
      // O círculo só vira botão depois de saber que há foto: a foto não pode ser montada (e baixada) de novo nessa hora.
      await expect(page.getByRole('img', { name: `Foto de perfil de ${ALUNO.nome}` })).toBeVisible();
      await page.waitForTimeout(1000);
      expect(pedidosDaFoto(pedidos, 'GET')).toHaveLength(1);
      await avatar(page).click();
      await expect(fotoDoModal(page)).toBeVisible();
      await expect(modal(page).getByRole('button', { name: /foto|galeria/i })).toHaveCount(0);
      await expect(page.getByTestId('selo-da-camera')).toHaveCount(0);
      await page.keyboard.press('Escape');
      expect(pedidos.filter((p) => p.metodo !== 'GET' && p.caminho === CAMINHO)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('teclado: Tab até o avatar e Enter abre', async ({ page }) => {
      const { errosDaPagina } = await abrirFicha(page, { largura, comFoto: true });
      await page.locator('body').focus();
      let achou = false;
      for (let i = 0; i < 40 && !achou; i++) {
        await page.keyboard.press('Tab');
        achou = await avatar(page).evaluate((el) => el === document.activeElement);
      }
      expect(achou).toBe(true);
      // O selo da câmera aparece com o foco (dica de quem edita).
      await expect(page.getByTestId('selo-da-camera')).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(fotoDoModal(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(avatar(page)).toBeFocused();
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('quem só vê e o aluno sem foto: o avatar não abre nada', async ({ page }) => {
  const { errosDaPagina } = await abrirFicha(page, { largura: 1280, comFoto: false, soLeitura: true });
  await expect(page.getByRole('heading', { level: 1, name: ALUNO.nome })).toBeVisible();
  await expect(avatar(page)).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('foto recusada (422) mostra a mensagem de hoje e o modal continua', async ({ page }) => {
  const { errosDaPagina } = await abrirFicha(page, { largura: 1280, comFoto: true });
  await page.route(`**${CAMINHO}`, (route) => (route.request().method() === 'PUT'
    ? json(route, erroApi(422, 'A foto passa do tamanho permitido.', 'FOTO_GRANDE_DEMAIS').corpo, 422)
    : route.fallback()));
  const quadrada = await jpegFicticio(page, 200, 200);
  await avatar(page).click();
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), modal(page).getByRole('button', { name: 'Trocar foto', exact: true }).click()]);
  await seletor.setFiles({ name: ARQUIVO, mimeType: 'image/jpeg', buffer: quadrada });
  await page.getByRole('dialog', { name: 'Ajustar foto de perfil' }).getByRole('button', { name: 'Usar foto', exact: true }).click();
  await expect(page.getByText('A foto passa do tamanho permitido.')).toBeVisible();
  await expect(modal(page).getByRole('button', { name: 'Trocar foto', exact: true })).toBeEnabled();
  expect(errosDaPagina).toEqual([]);
});
