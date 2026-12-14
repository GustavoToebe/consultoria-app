import { expect, test, type Page } from '@playwright/test';

import type { AnamneseDetalhe, ConteudoQuestionario, PerguntaAtualizacao } from '../src/api/tipos';
import { json, simularApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';

/**
 * "Cobrir rosto" e "Cobrir partes íntimas" no "Ajustar foto" (docs/planos/cobrir-foto-14-12.md): a tarja nasce no lugar
 * sugerido, arrasta, sai e volta pelo desfazer, e é pintada nos pixels no aparelho antes do envio. O JPEG que sobe tem a
 * área coberta (conferida decodificando no canvas do navegador), não leva EXIF, e nenhum pedido leva a foto sem tarja.
 * Só imagens fictícias (blocos de cor gerados no navegador). Mesma anamnese do `ajustar-foto.spec.ts`: a atualização usa
 * a mesma folha (`CampoFotos` + `useFotosDoFormulario`).
 */
const ANAMNESE_ID = 'n0000000-0000-4000-8000-000000000041';
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const FOTO_1 = 'f0000000-0000-4000-8000-000000000041';

const FOTOS: PerguntaAtualizacao = { id: 'corpo', tipo: 'FOTOS', rotulo: 'Fotos do período', obrigatoria: false, max: 2, lugares: ['Frente', 'Costas'] };
const MODELO: ConteudoQuestionario = { formato: 2, instrucoes: [], secoes: [{ uid: 's1', titulo: 'Fotos', perguntas: [FOTOS] }] };
const PENDENTE: AnamneseDetalhe = {
  id: ANAMNESE_ID, alunoId: ALUNO_ID, nomeAluno: null, situacao: 'PENDENTE',
  questionarioVersaoId: 'v0000000-0000-4000-8000-000000000041', questionarioVersaoNumero: 1, questionarioNome: null,
  modelo: MODELO, respostas: {}, atribuidaEm: '2026-11-10T12:00:00Z', atribuidaPorNome: null, enviadaEm: null,
  revisadaEm: null, revisadaPorNome: null, dispensadaEm: null, dispensadaPorNome: null, alteracoes: [], dispensaMotivo: null, versao: 1,
};

/** JPEG fictício 300×400: metade de cima laranja, metade de baixo azul. */
async function jpegEmDuasCores(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 400;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ff8000';
    ctx.fillRect(0, 0, 300, 200);
    ctx.fillStyle = '#0040ff';
    ctx.fillRect(0, 200, 300, 200);
    return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
  });
  return Buffer.from(base64, 'base64');
}

/** O mesmo JPEG com um bloco APP1 "Exif" logo depois do FFD8, com um marcador de GPS fictício dentro. */
function comExif(jpeg: Buffer): Buffer {
  const dados = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), Buffer.from('MM\0*\0\0\0\x08', 'latin1'), Buffer.from('GPSLatitude-ficticia', 'latin1')]);
  const tamanho = Buffer.alloc(2);
  tamanho.writeUInt16BE(dados.length + 2);
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1]), tamanho, dados, jpeg.subarray(2)]);
}

const INICIO_JPEG = Buffer.from([0xff, 0xd8, 0xff]);

/** O JPEG de dentro do multipart (do FFD8 ao último FFD9). */
function jpegDoCorpo(corpo: Buffer): Buffer {
  const inicio = corpo.indexOf(INICIO_JPEG);
  const fim = corpo.lastIndexOf(Buffer.from([0xff, 0xd9]));
  expect(inicio).toBeGreaterThanOrEqual(0);
  return corpo.subarray(inicio, fim + 2);
}

type Cor = 'laranja' | 'azul' | 'tarja' | string;

/** Decodifica no canvas do navegador e diz a cor de cada ponto (frações da imagem). */
async function coresDoJpeg(page: Page, jpeg: Buffer, pontos: Record<string, [number, number]>) {
  return page.evaluate(async ({ b64, pontos: ps }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const imagem = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
    const canvas = document.createElement('canvas');
    canvas.width = imagem.width;
    canvas.height = imagem.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(imagem, 0, 0);
    const cores: Record<string, string> = { largura: String(imagem.width), altura: String(imagem.height) };
    for (const [nome, [fx, fy]] of Object.entries(ps)) {
      const [r, g, b] = ctx.getImageData(Math.floor(imagem.width * fx), Math.floor(imagem.height * fy), 1, 1).data;
      cores[nome] = r < 40 && g < 40 && b < 40 ? 'tarja' : r > 180 && b < 90 ? 'laranja' : b > 180 && r < 90 ? 'azul' : `outra(${r},${g},${b})`;
    }
    return cores as Record<string, Cor>;
  }, { b64: jpeg.toString('base64'), pontos });
}

async function abrirAnamnese(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  const subidas: Buffer[] = [];
  // Todo pedido que sai da página com uma imagem no corpo (API ou não): só o JPEG coberto pode aparecer aqui.
  const corposComImagem: Buffer[] = [];
  page.on('request', (pedido) => {
    const corpo = pedido.postDataBuffer();
    if (corpo && corpo.includes(INICIO_JPEG)) corposComImagem.push(corpo);
  });
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: true, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    'GET /aluno/anamnese': { corpo: PENDENTE },
    'POST /aluno/fotos': (_p, route) => {
      subidas.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
      return json(route, { id: FOTO_1 });
    },
    // A miniatura da enviada volta como subiu (a lista mostra a foto coberta).
    [`GET /aluno/fotos/${FOTO_1}`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpegDoCorpo(subidas[0]) }),
  });
  await page.goto('/aluno/anamnese');
  await expect(page.getByText('Próxima foto: Frente')).toBeVisible();
  return { ...api, subidas, corposComImagem };
}

async function escolher(page: Page, jpeg: Buffer) {
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Adicionar foto' }).click()]);
  await seletor.setFiles({ name: 'foto-ficticia.jpg', mimeType: 'image/jpeg', buffer: jpeg });
}

async function caixa(page: Page, testId: string) {
  const c = await page.getByTestId(testId).boundingBox();
  expect(c).not.toBeNull();
  return c!;
}

for (const largura of [390, 1280]) {
  test(`cobre rosto e partes íntimas: arrasta, remove, desfaz e sobe só a foto pintada, sem EXIF (${largura}px)`, async ({ page }) => {
    const { subidas, corposComImagem, naoTratadas, errosDaPagina } = await abrirAnamnese(page, largura);
    const original = comExif(await jpegEmDuasCores(page));
    await escolher(page, original);

    const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
    await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled();
    // Sem tarja ainda: nem "Remover" nem "Desfazer".
    await expect(folha.getByRole('button', { name: /Remover/ })).toHaveCount(0);

    await folha.getByRole('button', { name: 'Cobrir rosto' }).click();
    await folha.getByRole('button', { name: 'Cobrir partes íntimas' }).click();
    const rosto = folha.getByRole('application', { name: 'Tarja do rosto' });
    const intimas = folha.getByRole('application', { name: 'Tarja das partes íntimas' });
    await expect(rosto).toBeVisible();
    await expect(intimas).toBeVisible();

    // Nasce no lugar sugerido: o rosto em cima ao centro, as partes íntimas no meio. No celular o corpo da folha rola
    // (os botões ficam embaixo da prévia): a prévia volta para a vista antes de medir e arrastar.
    const previa = folha.getByRole('img', { name: 'Foto: Frente' });
    await previa.scrollIntoViewIfNeeded();
    const quadro = (await previa.boundingBox())!;
    const r0 = await caixa(page, 'tarja-rosto');
    const i0 = await caixa(page, 'tarja-intimas');
    expect(Math.abs(r0.x + r0.width / 2 - (quadro.x + quadro.width / 2))).toBeLessThanOrEqual(2);
    expect(r0.y - quadro.y).toBeLessThan(quadro.height * 0.1);
    expect(Math.abs(i0.y + i0.height / 2 - (quadro.y + quadro.height / 2))).toBeLessThanOrEqual(2);

    // Arrastar move a tarja; Ctrl+Z desfaz o arrasto.
    await page.mouse.move(r0.x + r0.width / 2, r0.y + r0.height / 2);
    await page.mouse.down();
    await page.mouse.move(r0.x + r0.width / 2 + 30, r0.y + r0.height / 2 + 40, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await caixa(page, 'tarja-rosto')).y).toBeGreaterThan(r0.y + 20);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => Math.round((await caixa(page, 'tarja-rosto')).y)).toBe(Math.round(r0.y));

    // Alça do canto: aumenta a tarja; Ctrl+Z volta ao tamanho sugerido.
    await page.mouse.move(r0.x + r0.width, r0.y + r0.height);
    await page.mouse.down();
    await page.mouse.move(r0.x + r0.width + 20, r0.y + r0.height + 20, { steps: 6 });
    await page.mouse.up();
    await expect.poll(async () => (await caixa(page, 'tarja-rosto')).width).toBeGreaterThan(r0.width + 10);
    await page.keyboard.press('Control+z');
    await expect.poll(async () => Math.round((await caixa(page, 'tarja-rosto')).width)).toBe(Math.round(r0.width));

    // Teclado: foco na tarja, seta move, Delete remove, Ctrl+Z traz de volta (duas vezes: volta também a seta).
    await intimas.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await caixa(page, 'tarja-intimas')).x).toBeGreaterThan(i0.x + 2);
    await page.keyboard.press('Delete');
    await expect(intimas).toHaveCount(0);
    await expect(folha.getByText('Tarja removida')).toBeAttached();
    await page.keyboard.press('Control+z');
    await expect(intimas).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect.poll(async () => Math.round((await caixa(page, 'tarja-intimas')).x)).toBe(Math.round(i0.x));

    // "Remover tarja" pelo botão (tarja escolhida = a última tocada) e "Desfazer" pelo botão.
    await rosto.click();
    await folha.getByRole('button', { name: 'Remover tarja do rosto' }).click();
    await expect(rosto).toHaveCount(0);
    await folha.getByRole('button', { name: 'Desfazer a última mudança da tarja' }).click();
    await expect(rosto).toBeVisible();

    // Sem arrastar: os botões de um toque movem e mudam o tamanho da tarja escolhida; o desfazer volta.
    await rosto.click();
    await folha.getByRole('button', { name: 'Aumentar a tarja' }).click();
    await expect.poll(async () => (await caixa(page, 'tarja-rosto')).width).toBeGreaterThan(r0.width + 2);
    await folha.getByRole('button', { name: 'Desfazer a última mudança da tarja' }).click();
    await expect.poll(async () => Math.round((await caixa(page, 'tarja-rosto')).width)).toBe(Math.round(r0.width));

    // Nada sobe antes do "Usar foto".
    expect(subidas).toHaveLength(0);
    expect(corposComImagem).toHaveLength(0);
    await folha.getByRole('button', { name: 'Usar foto' }).click();
    await expect(folha).toHaveCount(0);
    await expect.poll(() => subidas.length).toBe(1);

    const enviado = jpegDoCorpo(subidas[0]);
    const cores = await coresDoJpeg(page, enviado, {
      rosto: [0.5, 0.2], intimas: [0.5, 0.5], esquerdaDoRosto: [0.1, 0.1], direitaDoRosto: [0.9, 0.1],
      cimaDoMeio: [0.1, 0.45], baixoDoMeio: [0.1, 0.55], pe: [0.5, 0.9],
    });
    expect(cores).toMatchObject({
      largura: '300', altura: '400',
      rosto: 'tarja', intimas: 'tarja',
      esquerdaDoRosto: 'laranja', direitaDoRosto: 'laranja', cimaDoMeio: 'laranja', baixoDoMeio: 'azul', pe: 'azul',
    });
    expect(enviado.includes(Buffer.from('Exif', 'latin1'))).toBe(false);
    expect(enviado.includes(Buffer.from('GPS', 'latin1'))).toBe(false);
    expect(enviado.equals(original)).toBe(false);
    // A original (nem a reduzida sem tarja) nunca sai: um único pedido com imagem, o da foto coberta.
    expect(corposComImagem).toHaveLength(1);
    expect(corposComImagem[0].includes(Buffer.from('GPSLatitude', 'latin1'))).toBe(false);
    expect(jpegDoCorpo(corposComImagem[0]).equals(enviado)).toBe(true);
    await expect(page.getByText('Próxima foto: Costas')).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('falha ao subir a foto coberta: avisa, a folha continua aberta com as tarjas e a foto sem tarja não sobe', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const tentativas: Buffer[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: true, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    'GET /aluno/anamnese': { corpo: PENDENTE },
    'POST /aluno/fotos': (_p, route) => {
      tentativas.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
      return json(route, { codigo: 'ERRO_INTERNO', mensagem: 'Falha ao guardar a foto.' }, 500);
    },
  });
  await page.goto('/aluno/anamnese');
  await expect(page.getByText('Próxima foto: Frente')).toBeVisible();
  await escolher(page, comExif(await jpegEmDuasCores(page)));
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
  await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled();
  await folha.getByRole('button', { name: 'Cobrir rosto' }).click();
  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect.poll(() => tentativas.length).toBeGreaterThanOrEqual(1);
  // Continua no ajuste, com a tarja, para tentar de novo.
  await expect(folha.getByRole('application', { name: 'Tarja do rosto' })).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Usar foto' })).toBeEnabled();
  // O que tentou subir já estava coberto.
  const cores = await coresDoJpeg(page, jpegDoCorpo(tentativas[0]), { rosto: [0.5, 0.2], canto: [0.1, 0.1] });
  expect(cores).toMatchObject({ rosto: 'tarja', canto: 'laranja' });
  expect(api.errosDaPagina).toEqual([]);
});
