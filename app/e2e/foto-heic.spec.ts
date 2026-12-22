import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { AnamneseDetalhe, ConteudoQuestionario, PerguntaAtualizacao } from '../src/api/tipos';
import { json, simularApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';

/**
 * Foto HEIC (padrão das câmeras da Samsung e do iPhone) escolhida na web, onde o Chrome não a lê: é decodificada no
 * aparelho, já reduzida, girada pela orientação gravada nela, e sobe em JPEG sem EXIF (sem o GPS), com a tarja nos
 * pixels. Também JPEG grande girado, PNG e as mensagens de formato, foto grande e foto estragada. A página roda com a
 * CSP de produção (`script-src 'self'`, sem `eval` nem WebAssembly). As fotos são blocos de cor gerados por
 * `scripts/fotos/gerar-fotos-ficticias.py` (metade de cima laranja, de baixo azul, depois de girada).
 */
const CSP = "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self'; frame-src https://challenges.cloudflare.com https://www.youtube-nocookie.com; worker-src 'self' blob:";
const ANAMNESE_ID = 'n0000000-0000-4000-8000-000000000051';
const FOTO_1 = 'f0000000-0000-4000-8000-000000000051';
const FOTOS: PerguntaAtualizacao = { id: 'corpo', tipo: 'FOTOS', rotulo: 'Fotos do período', obrigatoria: false, max: 2, lugares: ['Frente', 'Costas'] };
const MODELO: ConteudoQuestionario = { formato: 2, instrucoes: [], secoes: [{ uid: 's1', titulo: 'Fotos', perguntas: [FOTOS] }] };
const PENDENTE: AnamneseDetalhe = {
  id: ANAMNESE_ID, alunoId: 'a0000000-0000-4000-8000-000000000002', nomeAluno: null, situacao: 'PENDENTE',
  questionarioVersaoId: 'v0000000-0000-4000-8000-000000000051', questionarioVersaoNumero: 1, questionarioNome: null,
  modelo: MODELO, respostas: {}, atribuidaEm: '2026-11-10T12:00:00Z', atribuidaPorNome: null, enviadaEm: null,
  revisadaEm: null, revisadaPorNome: null, dispensadaEm: null, dispensadaPorNome: null, alteracoes: [], dispensaMotivo: null, versao: 1,
};
const ficticia = (nome: string) => readFileSync(join(__dirname, 'fotos-ficticias', nome));
const INICIO_JPEG = Buffer.from([0xff, 0xd8, 0xff]);

function jpegDoCorpo(corpo: Buffer): Buffer {
  const inicio = corpo.indexOf(INICIO_JPEG);
  expect(inicio).toBeGreaterThanOrEqual(0);
  return corpo.subarray(inicio, corpo.lastIndexOf(Buffer.from([0xff, 0xd9])) + 2);
}

/** Decodifica no canvas e diz a cor de cada ponto (frações da imagem). */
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
    return cores;
  }, { b64: jpeg.toString('base64'), pontos });
}

async function abrirAnamnese(page: Page, largura = 390) {
  await page.setViewportSize({ width: largura, height: 900 });
  const subidas: Buffer[] = [];
  const pedacosDoLibheif: string[] = [];
  const violacoes: string[] = [];
  // Nenhum pedido pode levar a HEIC original (a caixa ftyp dela): só o JPEG feito no aparelho sai.
  const originaisEnviadas: string[] = [];
  page.on('request', (p) => {
    if (p.postDataBuffer()?.includes(Buffer.from('ftypheic', 'latin1'))) originaisEnviadas.push(p.url());
  });
  page.on('console', (m) => {
    if (/Content Security Policy|unsafe-eval|WebAssembly/i.test(m.text())) violacoes.push(m.text());
  });
  page.on('request', (p) => {
    if (/\/_expo\/static\/js\/web\/index-/.test(p.url())) pedacosDoLibheif.push(p.url());
  });
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: true, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    'GET /aluno/anamnese': { corpo: PENDENTE },
    'POST /aluno/fotos': (_p, route) => {
      subidas.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
      return json(route, { id: FOTO_1 });
    },
    [`GET /aluno/fotos/${FOTO_1}`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpegDoCorpo(subidas[0]) }),
  });
  // O documento sai com a CSP de produção: um `eval` ou WebAssembly no decodificador falharia aqui.
  await page.route((url) => url.pathname === '/aluno/anamnese', async (route) => {
    const resposta = await route.fetch();
    await route.fulfill({ response: resposta, headers: { ...resposta.headers(), 'content-security-policy': CSP } });
  });
  const documento = await page.goto('/aluno/anamnese');
  expect(documento?.headers()['content-security-policy']).toBe(CSP);
  await expect(page.getByText('Próxima foto: Frente')).toBeVisible();
  return { ...api, subidas, pedacosDoLibheif, violacoes, originaisEnviadas };
}

async function escolher(page: Page, arquivo: { name: string; mimeType: string; buffer: Buffer }) {
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Adicionar foto' }).click()]);
  await seletor.setFiles(arquivo);
}

/** Há um segmento APP1 (onde mora o EXIF) entre o início do JPEG e o começo da imagem (SOS)? */
function temApp1(jpeg: Buffer) {
  for (let i = 2; i + 4 <= jpeg.length && jpeg[i] === 0xff; i += 2 + jpeg.readUInt16BE(i + 2)) {
    if (jpeg[i + 1] === 0xda) return false;
    if (jpeg[i + 1] === 0xe1) return true;
  }
  return false;
}

/** EXIF com a etiqueta do GPS (0x8825, em qualquer ordem de bytes). */
const temGps = (b: Buffer) => b.includes(Buffer.from('Exif', 'latin1')) && (b.includes(Buffer.from([0x88, 0x25])) || b.includes(Buffer.from([0x25, 0x88])));

/** O JPEG enviado: começa como JPEG e não tem EXIF (nem a etiqueta do GPS). */
function semMetadados(jpeg: Buffer) {
  expect(jpeg.subarray(0, 3).equals(INICIO_JPEG)).toBe(true);
  expect(temApp1(jpeg)).toBe(false);
  expect(jpeg.includes(Buffer.from('Exif', 'latin1'))).toBe(false);
}

test('as fotos fictícias levam EXIF com GPS (controle: sem isso o "sem EXIF" do envio não provaria nada)', () => {
  expect(temApp1(ficticia('grande-girada-com-gps.jpg'))).toBe(true);
  expect(temGps(ficticia('grande-girada-com-gps.jpg'))).toBe(true);
  expect(temGps(ficticia('grande-girada-com-gps.heic'))).toBe(true);
  expect(temGps(ficticia('girada-com-gps.heic'))).toBe(true);
});

test('HEIC 3000×4000 girada com GPS: abre no ajuste já reduzida e em pé, aceita recorte e tarja e sobe em JPEG sem EXIF', async ({ page }) => {
  const { subidas, pedacosDoLibheif, violacoes, originaisEnviadas, naoTratadas, errosDaPagina } = await abrirAnamnese(page);
  const inicio = Date.now();
  // O Chrome do Android informa o tipo assim; o nome é o que a Samsung grava.
  await escolher(page, { name: '20260804_072133.heic', mimeType: 'image/heic', buffer: ficticia('grande-girada-com-gps.heic') });
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
  await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled({ timeout: 45_000 });
  console.log(`HEIC 3000×4000 decodificada e aberta no ajuste em ${Date.now() - inicio} ms`);
  expect(pedacosDoLibheif).toHaveLength(1);

  await folha.getByRole('button', { name: 'Aproximar' }).click();
  await folha.getByRole('button', { name: 'Cobrir área' }).click();
  await folha.getByRole('button', { name: 'Adicionar tarja' }).click();
  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect(folha).toHaveCount(0, { timeout: 20_000 });
  await expect.poll(() => subidas.length).toBe(1);

  const enviado = jpegDoCorpo(subidas[0]);
  semMetadados(enviado);
  // "Adicionar tarja" põe a tarja no centro do quadro.
  const cores = await coresDoJpeg(page, enviado, { tarja: [0.5, 0.5], cima: [0.1, 0.1], baixo: [0.1, 0.9] });
  // Em pé (a orientação da foto vale), laranja em cima e azul embaixo, e a tarja pintada nos pixels.
  expect(cores).toMatchObject({ tarja: 'tarja', cima: 'laranja', baixo: 'azul' });
  const [largura, altura] = [Number(cores.largura), Number(cores.altura)];
  expect(altura).toBeGreaterThan(largura);
  expect(Math.max(largura, altura)).toBeLessThanOrEqual(1600);
  expect(Math.abs(largura / altura - 3 / 4)).toBeLessThan(0.01);
  expect(violacoes).toEqual([]);
  expect(originaisEnviadas).toEqual([]);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('HEIC de 50 MP em blocos (modo de 50 MP da Samsung): abre sem montar a imagem inteira na memória', async ({ page }) => {
  // O celular nega a memória da foto inteira (22/12): aqui, um ImageData acima de 20 MP falha como lá.
  await page.addInitScript(() => {
    const Original = window.ImageData;
    window.ImageData = new Proxy(Original, {
      construct(alvo, args: ConstructorParameters<typeof ImageData>) {
        if (typeof args[0] === 'number' && args[0] * args[1] > 20_000_000) throw new RangeError('Array buffer allocation failed');
        return new alvo(...args);
      },
    });
  });
  const { subidas, violacoes, originaisEnviadas, errosDaPagina } = await abrirAnamnese(page);
  await escolher(page, { name: '20260804_072134.heic', mimeType: 'image/heic', buffer: ficticia('cinquenta-megapixels-em-blocos.heic') });
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
  await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled({ timeout: 45_000 });
  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect.poll(() => subidas.length).toBe(1);
  const enviado = jpegDoCorpo(subidas[0]);
  semMetadados(enviado);
  // Em pé, com as cores encostando nas quatro bordas: a sobra preta da grade de blocos ficou de fora.
  expect(await coresDoJpeg(page, enviado, {
    cimaEsquerda: [0, 0], cimaDireita: [0.999, 0], baixoEsquerda: [0, 0.999], baixoDireita: [0.999, 0.999], antesDoMeio: [0.5, 0.49], depoisDoMeio: [0.5, 0.51],
  })).toEqual({
    largura: '1200', altura: '1600', cimaEsquerda: 'laranja', cimaDireita: 'laranja', baixoEsquerda: 'azul', baixoDireita: 'azul', antesDoMeio: 'laranja', depoisDoMeio: 'azul',
  });
  expect(violacoes).toEqual([]);
  expect(originaisEnviadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('HEIC pequena girada: sobe em pé, no tamanho dela, sem EXIF', async ({ page }) => {
  const { subidas, violacoes, errosDaPagina } = await abrirAnamnese(page, 1280);
  await escolher(page, { name: 'foto.HEIC', mimeType: '', buffer: ficticia('girada-com-gps.heic') });
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
  await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled({ timeout: 30_000 });
  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect.poll(() => subidas.length).toBe(1);
  const enviado = jpegDoCorpo(subidas[0]);
  semMetadados(enviado);
  expect(await coresDoJpeg(page, enviado, { cima: [0.5, 0.25], baixo: [0.5, 0.75] })).toEqual({ largura: '300', altura: '400', cima: 'laranja', baixo: 'azul' });
  expect(violacoes).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('JPEG 3000×4000 com orientação e GPS e PNG: o navegador abre sozinho (sem baixar o decodificador), sobem reduzidos e sem EXIF', async ({ page }) => {
  const { subidas, pedacosDoLibheif, violacoes, errosDaPagina } = await abrirAnamnese(page);
  await escolher(page, { name: 'grande.jpg', mimeType: 'image/jpeg', buffer: ficticia('grande-girada-com-gps.jpg') });
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
  await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled({ timeout: 20_000 });
  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect.poll(() => subidas.length).toBe(1);
  const jpeg = jpegDoCorpo(subidas[0]);
  semMetadados(jpeg);
  expect(await coresDoJpeg(page, jpeg, { cima: [0.5, 0.1], baixo: [0.5, 0.9] })).toEqual({ largura: '1200', altura: '1600', cima: 'laranja', baixo: 'azul' });

  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 200;
    canvas.height = 300;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ff8000';
    ctx.fillRect(0, 0, 200, 150);
    ctx.fillStyle = '#0040ff';
    ctx.fillRect(0, 150, 200, 150);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await expect(page.getByText('Próxima foto: Costas')).toBeVisible();
  await escolher(page, { name: 'print.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled();
  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect.poll(() => subidas.length).toBe(2);
  const dePng = jpegDoCorpo(subidas[1]);
  semMetadados(dePng);
  expect(await coresDoJpeg(page, dePng, { cima: [0.5, 0.25], baixo: [0.5, 0.75] })).toEqual({ largura: '200', altura: '300', cima: 'laranja', baixo: 'azul' });
  expect(pedacosDoLibheif).toEqual([]);
  expect(violacoes).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('mensagens específicas: formato não aceito, foto grande demais para abrir e foto estragada; nada sobe', async ({ page }) => {
  const { subidas, errosDaPagina } = await abrirAnamnese(page);
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });

  await escolher(page, { name: 'scan.tif', mimeType: 'image/tiff', buffer: Buffer.concat([Buffer.from('II*\0', 'latin1'), Buffer.alloc(200)]) });
  await expect(page.getByText('Este formato de foto não é aceito. Tente uma foto em JPG ou PNG.')).toBeVisible();

  await escolher(page, { name: 'modo-200mp.heic', mimeType: 'image/heic', buffer: ficticia('acima-de-50-megapixels.heic') });
  await expect(page.getByText('Esta foto passa de 50 megapixels e não dá para abrir aqui. Use o modo padrão da câmera ou escolha outra.')).toBeVisible({ timeout: 30_000 });

  await escolher(page, { name: 'estragada.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([INICIO_JPEG, Buffer.alloc(300, 7)]) });
  await expect(page.getByText('Não foi possível ler esta foto. Escolha outra.')).toBeVisible();

  await expect(folha).toHaveCount(0);
  expect(subidas).toHaveLength(0);
  expect(errosDaPagina).toEqual([]);
});

test('HEIC de 10 bits (as HDR da Samsung) também abre e sobe em JPEG', async ({ page }) => {
  const { subidas, originaisEnviadas, errosDaPagina } = await abrirAnamnese(page);
  await escolher(page, { name: 'hdr.heic', mimeType: 'image/heic', buffer: ficticia('dez-bits.heic') });
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
  await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled({ timeout: 30_000 });
  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect.poll(() => subidas.length).toBe(1);
  const enviado = jpegDoCorpo(subidas[0]);
  semMetadados(enviado);
  expect(await coresDoJpeg(page, enviado, { cima: [0.5, 0.25], baixo: [0.5, 0.75] })).toEqual({ largura: '300', altura: '400', cima: 'laranja', baixo: 'azul' });
  expect(originaisEnviadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('arquivo sem tipo nenhum: o seletor da Expo o recusa antes de nós, e a pessoa vê a mensagem de formato (não um erro em inglês)', async ({ page }) => {
  const { subidas, errosDaPagina } = await abrirAnamnese(page);
  await escolher(page, { name: 'foto-sem-extensao', mimeType: '', buffer: ficticia('girada-com-gps.heic') });
  await expect(page.getByText('Este formato de foto não é aceito. Tente uma foto em JPG ou PNG.')).toBeVisible();
  expect(subidas).toHaveLength(0);
  expect(errosDaPagina).toEqual([]);
});
