import { expect, test, type Page } from '@playwright/test';

import type { AnamneseDetalhe, ConteudoQuestionario, PerguntaAtualizacao } from '../src/api/tipos';
import { erroApi, json, simularApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { caixaParada } from './layoutEstavel';

/**
 * "Ajustar foto" no envio (pedido de 10/12, parte B; docs/planos/ajuste-de-foto-10-12.md): depois de escolher, a foto
 * abre no ajuste; o giro e o recorte são aplicados no aparelho, antes de subir, e o arquivo que sobe não leva EXIF. A
 * enviada pode ser reaberta pelo "Ajustar": sobe a nova no mesmo lugar e a antiga é removida. Só imagens fictícias (blocos
 * de cor gerados no navegador).
 */
const ANAMNESE_ID = 'n0000000-0000-4000-8000-000000000031';
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const FOTO_1 = 'f0000000-0000-4000-8000-000000000031';
const FOTO_2 = 'f0000000-0000-4000-8000-000000000032';
const FOTO_3 = 'f0000000-0000-4000-8000-000000000033';

const FOTOS: PerguntaAtualizacao = { id: 'corpo', tipo: 'FOTOS', rotulo: 'Fotos do período', obrigatoria: false, max: 2, lugares: ['Frente', 'Costas'] };
const MODELO: ConteudoQuestionario = { formato: 2, instrucoes: [], secoes: [{ uid: 's1', titulo: 'Fotos', perguntas: [FOTOS] }] };
const PENDENTE: AnamneseDetalhe = {
  id: ANAMNESE_ID, alunoId: ALUNO_ID, nomeAluno: null, situacao: 'PENDENTE',
  questionarioVersaoId: 'v0000000-0000-4000-8000-000000000031', questionarioVersaoNumero: 1, questionarioNome: null,
  modelo: MODELO, respostas: {}, atribuidaEm: '2026-11-10T12:00:00Z', atribuidaPorNome: null, enviadaEm: null,
  revisadaEm: null, revisadaPorNome: null, dispensadaEm: null, dispensadaPorNome: null, alteracoes: [], dispensaMotivo: null, versao: 1,
};

/** JPEG fictício 300×400: metade de cima laranja, metade de baixo azul (dá para ver o giro pelo canto). */
async function jpegEmDuasCores(page: Page, largura = 300, altura = 400): Promise<Buffer> {
  const base64 = await page.evaluate(({ largura, altura }) => {
    const canvas = document.createElement('canvas');
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ff8000';
    ctx.fillRect(0, 0, largura, altura / 2);
    ctx.fillStyle = '#0040ff';
    ctx.fillRect(0, altura / 2, largura, altura / 2);
    return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
  }, { largura, altura });
  return Buffer.from(base64, 'base64');
}

/** O mesmo JPEG com um bloco APP1 "Exif" logo depois do FFD8, com um marcador de GPS fictício dentro. */
function comExif(jpeg: Buffer): Buffer {
  const dados = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), Buffer.from('MM\0*\0\0\0\x08', 'latin1'), Buffer.from('GPSLatitude-ficticia', 'latin1')]);
  const tamanho = Buffer.alloc(2);
  tamanho.writeUInt16BE(dados.length + 2);
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1]), tamanho, dados, jpeg.subarray(2)]);
}

/** O JPEG de dentro do multipart (do FFD8 ao último FFD9). */
function jpegDoCorpo(corpo: Buffer): Buffer {
  const inicio = corpo.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
  const fim = corpo.lastIndexOf(Buffer.from([0xff, 0xd9]));
  expect(inicio).toBeGreaterThanOrEqual(0);
  return corpo.subarray(inicio, fim + 2);
}

/** Lê no navegador o tamanho e a cor de três pontos (proporções da imagem) do JPEG que subiu. */
async function lerJpeg(page: Page, jpeg: Buffer) {
  return page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const imagem = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
    const canvas = document.createElement('canvas');
    canvas.width = imagem.width;
    canvas.height = imagem.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(imagem, 0, 0);
    const cor = (fx: number, fy: number) => {
      const [r, , b] = ctx.getImageData(Math.floor(imagem.width * fx), Math.floor(imagem.height * fy), 1, 1).data;
      return r > 180 && b < 90 ? 'laranja' : b > 180 && r < 90 ? 'azul' : `outra(${r},${b})`;
    };
    return {
      largura: imagem.width,
      altura: imagem.height,
      supEsq: cor(0.1, 0.1),
      supDir: cor(0.9, 0.1),
      infEsq: cor(0.1, 0.9),
    };
  }, jpeg.toString('base64'));
}

/** `falharNa`: o servidor recusa (422) a n-ésima subida. */
async function abrirAnamnese(page: Page, largura: number, altura = 900, falharNa = 0) {
  await page.setViewportSize({ width: largura, height: altura });
  const subidas: Buffer[] = [];
  const ids = [FOTO_1, FOTO_2, FOTO_3];
  let tentativas = 0;
  const recusa = erroApi(422, 'Foto recusada.', 'FOTO_INVALIDA');
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: true, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    'GET /aluno/anamnese': { corpo: PENDENTE },
    'POST /aluno/fotos': (_p, route) => {
      if (++tentativas === falharNa) return json(route, recusa.corpo, recusa.status);
      subidas.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
      return json(route, { id: ids[subidas.length - 1] });
    },
    // A foto enviada volta como subiu (o "Ajustar" da lista baixa a original).
    [`GET /aluno/fotos/${FOTO_1}`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpegDoCorpo(subidas[0]) }),
    [`GET /aluno/fotos/${FOTO_2}`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpegDoCorpo(subidas[1]) }),
    [`GET /aluno/fotos/${FOTO_3}`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpegDoCorpo(subidas[2]) }),
    [`DELETE /aluno/fotos/${FOTO_1}`]: (_p, route) => route.fulfill({ status: 204 }),
  });
  await page.goto('/aluno/anamnese');
  await expect(page.getByText('Próxima foto: Frente')).toBeVisible();
  return { ...api, subidas };
}

async function escolher(page: Page, jpeg: Buffer, botao = 'Adicionar foto') {
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: botao, exact: true }).click()]);
  await seletor.setFiles({ name: 'foto-ficticia.jpg', mimeType: 'image/jpeg', buffer: jpeg });
}

for (const largura of [390, 1280]) {
  test(`aproxima e gira no ajuste: sobe só o recorte, girado e sem EXIF; "Ajustar" troca a enviada no lugar (${largura}px)`, async ({ page }) => {
    const { subidas, pedidos, naoTratadas, errosDaPagina } = await abrirAnamnese(page, largura);
    await escolher(page, comExif(await jpegEmDuasCores(page)));

    const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
    await expect(folha).toBeVisible();
    // Nada sobe antes do "Usar foto".
    expect(subidas).toHaveLength(0);
    await expect(folha.getByRole('button', { name: 'Trocar foto' })).toBeVisible();
    const aproximar = folha.getByRole('button', { name: 'Aproximar' });
    await expect(aproximar).toBeEnabled();
    await expect(folha.getByRole('button', { name: 'Restaurar enquadramento' })).toBeDisabled();
    await aproximar.click();
    await aproximar.click();
    await expect(folha.getByRole('slider', { name: 'Zoom' })).toHaveAttribute('aria-valuetext', '150%');
    await folha.getByRole('button', { name: 'Girar à direita' }).click();
    // A grade de terços só aparece enquanto mexe.
    await expect(folha.getByTestId('guias-do-enquadramento')).toHaveCount(0);
    await folha.getByRole('button', { name: 'Usar foto' }).click();
    await expect(folha).toHaveCount(0);

    await expect.poll(() => subidas.length).toBe(1);
    const enviado = jpegDoCorpo(subidas[0]);
    // Foto 300×400 girada à direita = 400×300; zoom 150% = a janela de 267×200 no centro. O topo laranja foi para a
    // direita: o canto de cima à esquerda é azul e o da direita, laranja.
    const lida = await lerJpeg(page, enviado);
    expect(Math.abs(lida.largura - 267)).toBeLessThanOrEqual(1);
    expect(lida.altura).toBe(200);
    expect(lida).toMatchObject({ supEsq: 'azul', supDir: 'laranja', infEsq: 'azul' });
    expect(enviado.includes(Buffer.from('Exif', 'latin1'))).toBe(false);
    expect(enviado.includes(Buffer.from('GPS', 'latin1'))).toBe(false);

    // Reabrir a enviada: baixa, ajusta, sobe a nova no mesmo lugar (Frente) e só então remove a antiga.
    await expect(page.getByText('Próxima foto: Costas')).toBeVisible();
    await page.getByRole('button', { name: 'Ajustar a foto: Frente' }).click();
    await expect(folha).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Trocar foto' })).toHaveCount(0);
    await expect(folha.getByRole('button', { name: 'Girar à esquerda' })).toBeEnabled();
    await folha.getByRole('button', { name: 'Girar à esquerda' }).click();
    await folha.getByRole('button', { name: 'Usar foto' }).click();
    await expect(folha).toHaveCount(0);
    await expect.poll(() => pedidos.some((p) => p.metodo === 'DELETE' && p.caminho === `/aluno/fotos/${FOTO_1}`)).toBe(true);
    expect(subidas).toHaveLength(2);
    const reajustada = await lerJpeg(page, jpegDoCorpo(subidas[1]));
    // 267×200 girada à esquerda = 200×267, de volta ao laranja em cima.
    expect(Math.abs(reajustada.altura - 267)).toBeLessThanOrEqual(1);
    expect(reajustada).toMatchObject({ supEsq: 'laranja', infEsq: 'azul' });
    // A foto continua na Frente e a Costas segue como a próxima.
    await expect(page.getByLabel('Foto: Frente', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Próxima foto: Costas')).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1366]) {
  // Antes eram 8 toques (por leitura, não medidos): remover Costas e Frente (2 cada) e anexar as duas de novo (2 cada).
  test(`"Trocar" põe outra foto no lugar da primeira em 2 toques, sem mexer na segunda; a subida que falha deixa a antiga (${largura}px)`, async ({ page }) => {
    const { subidas, pedidos, naoTratadas, errosDaPagina } = await abrirAnamnese(page, largura, 900, 3);
    const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
    const usar = folha.getByRole('button', { name: 'Usar foto' });
    const apagadas = () => pedidos.filter((p) => p.metodo === 'DELETE').map((p) => p.caminho);
    for (const lugar of ['Frente', 'Costas']) {
      await escolher(page, await jpegEmDuasCores(page));
      await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled();
      await usar.click();
      await expect(page.getByRole('button', { name: `Trocar a foto: ${lugar}`, exact: true })).toBeVisible();
    }
    await expect(page.getByText(/^Para refazer uma foto/)).toHaveCount(0);

    await escolher(page, await jpegEmDuasCores(page, 400, 300), 'Trocar a foto: Frente');
    await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled();
    await usar.click();
    await expect(folha.getByRole('alert')).toBeVisible();
    expect(apagadas()).toEqual([]);
    // A foto escolhida continua na folha: tentar de novo não pede o arquivo outra vez.
    await usar.click();
    await expect(folha).toHaveCount(0);
    await expect.poll(apagadas).toEqual([`/aluno/fotos/${FOTO_1}`]);
    expect(await lerJpeg(page, jpegDoCorpo(subidas[2]))).toMatchObject({ largura: 400, altura: 300 });
    for (const lugar of ['Frente', 'Costas']) await expect(page.getByLabel(`Foto: ${lugar}`, { exact: true }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('sem mexer, "Usar foto" sobe a foto como no envio de hoje, sem EXIF; fechar descarta a escolhida', async ({ page }) => {
  const { subidas, naoTratadas, errosDaPagina } = await abrirAnamnese(page, 390);
  const jpeg = comExif(await jpegEmDuasCores(page));

  // Fechar (Esc) descarta: nada sobe e o lugar continua vazio.
  await escolher(page, jpeg);
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
  await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(folha).toHaveCount(0);
  await expect(page.getByText('Próxima foto: Frente')).toBeVisible();
  expect(subidas).toHaveLength(0);

  await escolher(page, jpeg);
  await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled();
  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect.poll(() => subidas.length).toBe(1);
  const enviado = jpegDoCorpo(subidas[0]);
  const lida = await lerJpeg(page, enviado);
  expect(lida).toMatchObject({ largura: 300, altura: 400, supEsq: 'laranja', infEsq: 'azul' });
  expect(enviado.includes(Buffer.from('Exif', 'latin1'))).toBe(false);
  expect(enviado.includes(Buffer.from('GPS', 'latin1'))).toBe(false);
  await expect(page.getByText('Próxima foto: Costas')).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});


for (const [largura, altura] of [[360, 640], [360, 740], [390, 844], [430, 932]]) {
  for (const retrato of [true, false]) {
    test(`palco centralizado em ${largura}x${altura} e foto em ${retrato ? 'retrato' : 'paisagem'}`, async ({ page }) => {
      const { subidas } = await abrirAnamnese(page, largura, altura);
      await escolher(page, await jpegEmDuasCores(page, retrato ? 300 : 400, retrato ? 400 : 300));
      const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
      const girar = folha.getByRole('button', { name: 'Girar à direita' });
      await expect(girar).toBeEnabled();
      await expect(folha.getByText('A tarja é pintada aqui no aparelho e não é enviada.')).toBeVisible();
      const palco = folha.getByTestId('palco-da-foto');
      const moldura = palco.getByTestId('moldura-da-foto');
      const checarCaixas = async () => {
        const p = (await caixaParada(palco))!;
        const m = (await caixaParada(moldura))!;
        expect(p.height).toBeGreaterThan(150);
        expect(Math.abs((p.x + p.width / 2) - (m.x + m.width / 2))).toBeLessThanOrEqual(2);
        expect(Math.abs((p.y + p.height / 2) - (m.y + m.height / 2))).toBeLessThanOrEqual(2);
        expect(Math.min(p.width - m.width, p.height - m.height)).toBeLessThanOrEqual(2);
        const usar = (await caixaParada(folha.getByRole('button', { name: 'Usar foto' })))!;
        expect(usar.y + usar.height).toBeLessThanOrEqual(page.viewportSize()!.height);
        await expect(folha.getByRole('button', { name: 'Trocar foto' })).toBeInViewport();
        await expect(folha.getByRole('button', { name: 'Usar foto' })).toBeInViewport();
      };
      await checarCaixas();

      const elemento = await moldura.elementHandle();
      await girar.click();
      await page.setViewportSize({ width: largura + 12, height: altura - 28 });
      await expect.poll(async () => {
        const m = (await moldura.boundingBox())!;
        return m.width > m.height;
      }).toBe(retrato);
      await checarCaixas();
      expect(await elemento?.evaluate((no) => no.isConnected)).toBe(true);
      expect(subidas).toHaveLength(0);
    });
  }
}


test('girar o aparelho de 390×844 para 844×390 mantém a foto e as ações no lugar', async ({ page }) => {
  await abrirAnamnese(page, 390, 844);
  await escolher(page, await jpegEmDuasCores(page));
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
  const moldura = folha.getByTestId('moldura-da-foto');
  await expect(folha.getByRole('button', { name: 'Girar à direita' })).toBeEnabled();
  await folha.getByRole('button', { name: 'Cobrir área' }).click();
  await folha.getByRole('button', { name: 'Adicionar tarja' }).click();
  const tarja = moldura.locator('[data-testid^="tarja-"]').first();
  await expect(tarja).toBeVisible();
  const posicaoDaTarja = async () => {
    const m = (await caixaParada(moldura))!;
    const t = (await caixaParada(tarja))!;
    return [(t.x - m.x) / m.width, (t.y - m.y) / m.height, t.width / m.width, t.height / m.height];
  };
  const antes = await posicaoDaTarja();
  const foto = await moldura.elementHandle();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(folha.getByRole('button', { name: 'Usar foto' })).toBeInViewport();
  await expect(folha.getByRole('button', { name: 'Trocar foto' })).toBeInViewport();
  const ficouVisivel = await foto?.evaluate((no) => new Promise<boolean>((resolver) => {
    const inicio = performance.now();
    const medir = () => {
      const caixa = no.getBoundingClientRect();
      if (!no.isConnected || caixa.width < 1 || caixa.height < 1) return resolver(false);
      if (performance.now() - inicio >= 2000) return resolver(true);
      requestAnimationFrame(medir);
    };
    medir();
  }));
  expect(ficouVisivel).toBe(true);
  const palco = (await caixaParada(folha.getByTestId('palco-da-foto')))!;
  const caixa = (await caixaParada(moldura))!;
  expect(Math.abs(palco.y + palco.height / 2 - caixa.y - caixa.height / 2)).toBeLessThanOrEqual(2);
  const depois = await posicaoDaTarja();
  depois.forEach((posicao, i) => expect(Math.abs(posicao - antes[i])).toBeLessThanOrEqual(0.03));
});
