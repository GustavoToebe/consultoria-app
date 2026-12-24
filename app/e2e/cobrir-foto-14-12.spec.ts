import { expect, test, type Page } from '@playwright/test';

import type { AnamneseDetalhe, ConteudoQuestionario, PerguntaAtualizacao } from '../src/api/tipos';
import { json, simularApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { caixaParada } from './layoutEstavel';

/**
 * "Cobrir área" no "Ajustar foto" (docs/planos/cobrir-foto-14-12.md; pedido 18 de 15/12): a pessoa desenha a tarja com o
 * dedo (várias), move, muda o tamanho pelo canto, tira pelo "×" e o desfazer traz de volta; a tarja é pintada nos pixels no
 * aparelho antes do envio. O JPEG que sobe tem a área coberta (conferida decodificando no canvas do navegador), sem o
 * contorno da seleção, sem EXIF, e nenhum pedido leva a foto sem tarja. A foto fica à vista e nada rola em 320, 360 e 412.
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

async function abrirAnamnese(page: Page, largura: number, altura = 900) {
  await page.setViewportSize({ width: largura, height: altura });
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

const TARJAS = '[data-testid^="tarja-"]';

/** Arrasta o mouse de um ponto a outro (frações da caixa `c`). */
async function arrastar(page: Page, c: { x: number; y: number; width: number; height: number }, de: [number, number], ate: [number, number]) {
  await page.mouse.move(c.x + c.width * de[0], c.y + c.height * de[1]);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width * ate[0], c.y + c.height * ate[1], { steps: 8 });
  await page.mouse.up();
}

async function caixaDe(locator: import('@playwright/test').Locator) {
  const c = await caixaParada(locator);
  expect(c).not.toBeNull();
  return c!;
}

/** Bordas e contorno computados de um elemento (a foto e a tarja não podem ter borda branca em volta). */
async function bordas(locator: import('@playwright/test').Locator) {
  return locator.evaluate((no) => {
    const e = getComputedStyle(no);
    return { borda: [e.borderTopWidth, e.borderRightWidth, e.borderBottomWidth, e.borderLeftWidth].join(' '), contorno: e.outlineStyle === 'none' ? '0' : e.outlineWidth };
  });
}

/** Na linha do meio da tarja (frações da imagem), as cores logo antes e logo depois da faixa escura. */
async function vizinhancaDaTarja(page: Page, jpeg: Buffer, linhaY: number) {
  return page.evaluate(async ({ b64, fy }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const imagem = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
    const canvas = document.createElement('canvas');
    canvas.width = imagem.width;
    canvas.height = imagem.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(imagem, 0, 0);
    const y = Math.floor(imagem.height * fy);
    const linha = ctx.getImageData(0, y, imagem.width, 1).data;
    const escuro = (x: number) => linha[x * 4] < 40 && linha[x * 4 + 1] < 40 && linha[x * 4 + 2] < 40;
    let inicio = -1;
    let fim = -1;
    for (let x = 0; x < imagem.width; x += 1) if (escuro(x)) { if (inicio < 0) inicio = x; fim = x; }
    // A faixa logo fora do escuro (onde o contorno tracejado da seleção fica na tela): só a cor da foto, nunca branco nem
    // a cor de ação, do 1º ao 6º pixel (o contorno da tela, a 1,5–3 px, cairia aqui; o borrão do JPEG só escurece o laranja).
    const anel: number[][] = [];
    for (const x of [inicio - 6, inicio - 5, inicio - 4, inicio - 3, inicio - 2, inicio - 1, fim + 1, fim + 2, fim + 3, fim + 4, fim + 5, fim + 6]) {
      if (x >= 0 && x < imagem.width) anel.push([linha[x * 4], linha[x * 4 + 1], linha[x * 4 + 2]]);
    }
    return { inicio, fim, largura: imagem.width, anel };
  }, { b64: jpeg.toString('base64'), fy: linhaY });
}

for (const largura of [360, 1280]) {
  test(`"Cobrir área": desenha duas, move, muda o tamanho, tira pelo "×", desfaz e sobe só a foto pintada, sem contorno nem EXIF (${largura}px)`, async ({ page }) => {
    const { subidas, corposComImagem, naoTratadas, errosDaPagina } = await abrirAnamnese(page, largura, largura < 768 ? 740 : 900);
    const original = comExif(await jpegEmDuasCores(page));
    await escolher(page, original);

    const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
    await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled();
    // Saíram os botões de cobrir por tipo e a detecção: um botão só.
    await expect(folha.getByRole('button', { name: 'Cobrir rosto' })).toHaveCount(0);
    await expect(folha.getByRole('button', { name: 'Cobrir partes íntimas' })).toHaveCount(0);
    await expect(folha.getByText('A tarja é pintada aqui no aparelho e não é enviada.')).toBeVisible();
    const desfazerBotao = folha.getByRole('button', { name: 'Desfazer a última mudança da tarja' });
    await expect(desfazerBotao).toBeDisabled();

    const cobrir = folha.getByRole('button', { name: 'Cobrir área' });
    await cobrir.click();
    await expect(cobrir).toHaveAttribute('aria-pressed', 'true');
    // No modo de cobertura a linha do zoom vira a da tarja.
    await expect(folha.getByRole('slider', { name: 'Zoom' })).toHaveCount(0);
    await expect(folha.getByRole('button', { name: 'Adicionar tarja' })).toBeVisible();

    const quadro = await caixaDe(folha.getByRole('img', { name: 'Foto: Frente' }));
    // Duas tarjas: uma na metade de cima (laranja), outra na de baixo (azul).
    await arrastar(page, quadro, [0.3, 0.1], [0.7, 0.3]);
    await expect(page.locator(TARJAS)).toHaveCount(1);
    await expect(folha.getByTestId('contorno-da-tarja')).toHaveCount(1);
    await arrastar(page, quadro, [0.2, 0.6], [0.5, 0.8]);
    await expect(page.locator(TARJAS)).toHaveCount(2);
    const t1 = page.locator(TARJAS).nth(0);
    const t2 = page.locator(TARJAS).nth(1);
    const a0 = await caixaDe(t1);
    const b0 = await caixaDe(t2);
    expect(Math.abs(a0.x - (quadro.x + quadro.width * 0.3))).toBeLessThanOrEqual(3);
    expect(Math.abs(a0.width - quadro.width * 0.4)).toBeLessThanOrEqual(3);
    // Com seleção, os controles da tarja (sem gesto) aparecem; só a selecionada tem contorno.
    await expect(folha.getByRole('button', { name: 'Mover a tarja para a direita' })).toBeVisible();
    await expect(folha.getByTestId('contorno-da-tarja')).toHaveCount(1);

    // Move a segunda arrastando por dentro dela.
    await arrastar(page, b0, [0.5, 0.5], [0.5 + 20 / b0.width, 0.5]);
    await expect.poll(async () => (await caixaDe(t2)).x).toBeGreaterThan(b0.x + 10);
    // Muda o tamanho pelo canto de baixo à direita.
    const b1 = await caixaDe(t2);
    await page.mouse.move(b1.x + b1.width - 1, b1.y + b1.height - 1);
    await page.mouse.down();
    await page.mouse.move(b1.x + b1.width + 15, b1.y + b1.height + 10, { steps: 6 });
    await page.mouse.up();
    await expect.poll(async () => (await caixaDe(t2)).width).toBeGreaterThan(b1.width + 8);

    // Tira a primeira pelo "×" e o desfazer a traz de volta.
    await t1.click();
    await folha.getByRole('button', { name: 'Remover tarja 1' }).click();
    await expect(page.locator(TARJAS)).toHaveCount(1);
    await desfazerBotao.click();
    await expect(page.locator(TARJAS)).toHaveCount(2);
    expect(Math.round((await caixaDe(t1)).x)).toBe(Math.round(a0.x));

    // Tocar fora tira a seleção (e o contorno); ao sair do modo, a tarja é só o preenchimento.
    await page.mouse.click(quadro.x + quadro.width * 0.9, quadro.y + quadro.height * 0.45);
    await expect(folha.getByTestId('contorno-da-tarja')).toHaveCount(0);
    await expect(folha.getByRole('button', { name: 'Mover a tarja para a direita' })).toHaveCount(0);
    await t1.click();
    await expect(folha.getByTestId('contorno-da-tarja')).toHaveCount(1);
    await cobrir.click();
    await expect(cobrir).toHaveAttribute('aria-pressed', 'false');
    await expect(folha.getByTestId('contorno-da-tarja')).toHaveCount(0);
    expect((await bordas(t1)).borda).toBe('0px 0px 0px 0px');
    await expect(folha.getByRole('slider', { name: 'Zoom' })).toBeVisible();

    // Liga de novo e deixa a primeira selecionada: o contorno está na tela na hora de usar, e não pode ir para os pixels.
    await cobrir.click();
    await t1.click();
    await expect(folha.getByTestId('contorno-da-tarja')).toHaveCount(1);
    const naTela = await caixaDe(t1);
    const fx = { x0: (naTela.x - quadro.x) / quadro.width, x1: (naTela.x + naTela.width - quadro.x) / quadro.width, cy: (naTela.y + naTela.height / 2 - quadro.y) / quadro.height };
    const tela2 = await caixaDe(t2);
    const centro2: [number, number] = [(tela2.x + tela2.width / 2 - quadro.x) / quadro.width, (tela2.y + tela2.height / 2 - quadro.y) / quadro.height];

    expect(subidas).toHaveLength(0);
    expect(corposComImagem).toHaveLength(0);
    await folha.getByRole('button', { name: 'Usar foto' }).click();
    await expect(folha).toHaveCount(0);
    await expect.poll(() => subidas.length).toBe(1);

    const enviado = jpegDoCorpo(subidas[0]);
    const cores = await coresDoJpeg(page, enviado, {
      tarja1: [(fx.x0 + fx.x1) / 2, fx.cy], tarja2: centro2, cantoCima: [0.05, 0.05], cantoBaixo: [0.95, 0.95], direitaDoMeio: [0.9, 0.45],
    });
    expect(cores).toMatchObject({ largura: '300', altura: '400', tarja1: 'tarja', tarja2: 'tarja', cantoCima: 'laranja', cantoBaixo: 'azul', direitaDoMeio: 'laranja' });
    // A faixa escura bate com a tarja da tela (±3 px) e, logo fora dela, só o laranja da foto: o contorno não foi pintado.
    const v = await vizinhancaDaTarja(page, enviado, fx.cy);
    expect(Math.abs(v.inicio - fx.x0 * v.largura)).toBeLessThanOrEqual(3);
    expect(Math.abs(v.fim + 1 - fx.x1 * v.largura)).toBeLessThanOrEqual(3);
    expect(v.anel.length).toBeGreaterThan(0);
    for (const [r, g, b] of v.anel) {
      expect(b).toBeLessThan(100);
      expect(r).toBeGreaterThan(g);
      expect(g).toBeLessThan(200);
    }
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

for (const largura of [320, 360, 412]) {
  test(`a foto fica à vista, sem borda em volta, e nada rola (${largura}×740)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirAnamnese(page, largura, 740);
    await escolher(page, await jpegEmDuasCores(page));
    const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
    await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled();
    // A dica do gesto aparece na primeira vez e some depois do primeiro gesto.
    await expect(folha.getByText('Arraste para enquadrar · pinça para aproximar')).toBeVisible();
    await expect(folha.getByText(/Já está no (enquadramento )?original/)).toHaveCount(0);
    await expect(folha.getByRole('button', { name: 'Restaurar enquadramento' })).toBeDisabled();

    const conferir = async () => {
      const foto = await caixaDe(folha.getByRole('img', { name: 'Foto: Frente' }));
      const usar = await caixaDe(folha.getByRole('button', { name: 'Usar foto' }));
      const trocar = await caixaDe(folha.getByRole('button', { name: 'Trocar foto' }));
      // Tudo dentro da tela; as duas ações lado a lado no rodapé, abaixo das ferramentas.
      expect(foto.y).toBeGreaterThanOrEqual(0);
      expect(foto.height).toBeGreaterThan(250);
      for (const c of [usar, trocar]) {
        expect(c.y + c.height).toBeLessThanOrEqual(740);
        expect(c.x + c.width).toBeLessThanOrEqual(largura);
      }
      expect(Math.abs(usar.y - trocar.y)).toBeLessThanOrEqual(1);
      expect(trocar.x + trocar.width).toBeLessThanOrEqual(usar.x);
      const desfazer = await caixaDe(folha.getByRole('button', { name: 'Desfazer a última mudança da tarja' }));
      expect(desfazer.y + desfazer.height).toBeLessThanOrEqual(usar.y);
      expect(foto.y + foto.height).toBeLessThanOrEqual(desfazer.y);
      // Nenhuma rolagem: nem no corpo da folha nem na página, nem de lado.
      const rolagens = await folha.evaluate((no) => {
        const fora: string[] = [];
        for (const e of [no, ...Array.from(no.querySelectorAll<HTMLElement>('*'))]) {
          const s = getComputedStyle(e);
          if (/(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1) fora.push(`y:${e.scrollHeight}>${e.clientHeight}`);
          if (/(auto|scroll)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1) fora.push(`x:${e.scrollWidth}>${e.clientWidth}`);
        }
        return fora;
      });
      expect(rolagens).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      // Sem borda branca em volta da foto: nem na moldura nem no quadro, em repouso.
      expect(await bordas(folha.getByTestId('moldura-da-foto'))).toEqual({ borda: '0px 0px 0px 0px', contorno: '0' });
      expect((await bordas(folha.getByRole('application', { name: /^Enquadrar a foto: Frente/ }))).borda).toBe('0px 0px 0px 0px');
    };
    await conferir();
    // Modo de cobertura, com uma tarja selecionada (a linha das setas no lugar do zoom): continua cabendo.
    await folha.getByRole('button', { name: 'Cobrir área' }).click();
    await folha.getByRole('button', { name: 'Adicionar tarja' }).click();
    await expect(folha.getByRole('button', { name: 'Aumentar a tarja' })).toBeVisible();
    await expect(folha.getByText('Arraste para enquadrar · pinça para aproximar')).toHaveCount(0);
    await conferir();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('falha ao subir a foto coberta: o erro fica embaixo da foto, a folha continua aberta com as tarjas e a foto sem tarja não sobe', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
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
  await folha.getByRole('button', { name: 'Cobrir área' }).click();
  await folha.getByRole('button', { name: 'Adicionar tarja' }).click();
  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect.poll(() => tentativas.length).toBeGreaterThanOrEqual(1);
  // O erro aparece na folha, entre a foto e as ferramentas (o 500 vira o texto padrão do app).
  const erro = folha.getByRole('alert').filter({ hasText: 'O servidor teve um problema. Tente de novo.' });
  await expect(erro).toBeVisible();
  const foto = await caixaDe(folha.getByRole('img', { name: 'Foto: Frente' }));
  const caixaDoErro = await caixaDe(erro);
  const ferramenta = await caixaDe(folha.getByRole('button', { name: 'Cobrir área' }));
  expect(caixaDoErro.y).toBeGreaterThanOrEqual(foto.y + foto.height - 1);
  expect(caixaDoErro.y + caixaDoErro.height).toBeLessThanOrEqual(ferramenta.y);
  // Continua no ajuste, com a tarja, para tentar de novo.
  await expect(page.locator(TARJAS)).toHaveCount(1);
  await expect(folha.getByRole('button', { name: 'Usar foto' })).toBeEnabled();
  // O que tentou subir já estava coberto (a tarja de "Adicionar" fica no centro).
  const cores = await coresDoJpeg(page, jpegDoCorpo(tentativas[0]), { centro: [0.5, 0.5], canto: [0.1, 0.1] });
  expect(cores).toMatchObject({ centro: 'tarja', canto: 'laranja' });
  expect(api.errosDaPagina).toEqual([]);
});

test('reabrir a foto já enviada, cobrir e reenviar: sobe a coberta no lugar e a antiga é apagada (a remoção que falhou é tentada de novo no envio)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const FOTO_2 = 'f0000000-0000-4000-8000-000000000042';
  const subidas: Buffer[] = [];
  let remocoes = 0;
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: true, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    'GET /aluno/anamnese': { corpo: PENDENTE },
    'POST /aluno/fotos': (_p, route) => {
      subidas.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
      return json(route, { id: subidas.length === 1 ? FOTO_1 : FOTO_2 });
    },
    [`GET /aluno/fotos/${FOTO_1}`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpegDoCorpo(subidas[0]) }),
    [`GET /aluno/fotos/${FOTO_2}`]: (_p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpegDoCorpo(subidas[1]) }),
    // A primeira remoção falha (servidor fora do ar); a segunda, no envio, dá certo.
    [`DELETE /aluno/fotos/${FOTO_1}`]: (_p, route) => {
      remocoes += 1;
      return remocoes === 1 ? json(route, { codigo: 'ERRO_INTERNO', mensagem: 'Falha.' }, 500) : route.fulfill({ status: 204 });
    },
    [`POST /aluno/anamnese/${ANAMNESE_ID}/enviar`]: (p, route) => {
      const corpo = p.corpo as { respostas: AnamneseDetalhe['respostas'] };
      return json(route, { ...PENDENTE, situacao: 'ENVIADA', respostas: corpo.respostas, enviadaEm: '2026-12-14T12:00:00Z', versao: 2 });
    },
  });
  await page.goto('/aluno/anamnese');
  await expect(page.getByText('Próxima foto: Frente')).toBeVisible();

  // Primeiro envio sem tarja.
  await escolher(page, comExif(await jpegEmDuasCores(page)));
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
  await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled();
  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect(folha).toHaveCount(0);
  await expect.poll(() => subidas.length).toBe(1);
  expect(await coresDoJpeg(page, jpegDoCorpo(subidas[0]), { centro: [0.5, 0.4] })).toMatchObject({ centro: 'laranja' });

  // Reabre a enviada, cobre o centro e usa: a coberta sobe e a antiga é removida (a remoção falha desta vez).
  await page.getByRole('button', { name: 'Ajustar a foto: Frente' }).click();
  await expect(folha.getByRole('button', { name: 'Cobrir área' })).toBeEnabled();
  await folha.getByRole('button', { name: 'Cobrir área' }).click();
  await folha.getByRole('button', { name: 'Adicionar tarja' }).click();
  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect(folha).toHaveCount(0);
  await expect.poll(() => subidas.length).toBe(2);
  expect(await coresDoJpeg(page, jpegDoCorpo(subidas[1]), { centro: [0.5, 0.45], canto: [0.1, 0.1], pe: [0.5, 0.9] }))
    .toMatchObject({ centro: 'tarja', canto: 'laranja', pe: 'azul' });
  await expect.poll(() => remocoes).toBe(1);

  // No envio, a antiga é tentada de novo antes de enviar; a resposta leva só a coberta.
  await page.getByRole('button', { name: 'Enviar anamnese' }).click();
  await expect(page.getByText('Anamnese enviada. Seu treinador vai ver as respostas.')).toBeVisible();
  expect(remocoes).toBe(2);
  const envio = api.pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/enviar'));
  expect(JSON.stringify(envio?.corpo)).toContain(FOTO_2);
  expect(JSON.stringify(envio?.corpo)).not.toContain(FOTO_1);
  const ordem = api.pedidos.map((p) => `${p.metodo} ${p.caminho}`);
  expect(ordem.lastIndexOf(`DELETE /aluno/fotos/${FOTO_1}`)).toBeLessThan(ordem.indexOf(`POST /aluno/anamnese/${ANAMNESE_ID}/enviar`));
  await expect(page.getByText(/ainda não foi apagada/)).toHaveCount(0);
  expect(api.naoTratadas).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('com zoom, a tarja sai na foto onde estava na prévia (frações do quadro de saída)', async ({ page }) => {
  const { subidas, naoTratadas, errosDaPagina } = await abrirAnamnese(page, 390);
  await escolher(page, await jpegEmDuasCores(page));
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
  const aproximar = folha.getByRole('button', { name: 'Aproximar' });
  await expect(aproximar).toBeEnabled();
  await aproximar.click();
  await aproximar.click();
  await expect(folha.getByRole('slider', { name: 'Zoom' })).toHaveAttribute('aria-valuetext', '150%');
  await folha.getByRole('button', { name: 'Cobrir área' }).click();
  const previa = folha.getByRole('img', { name: 'Foto: Frente' });
  const q = await caixaDe(previa);
  // Desenha à direita, na metade de cima (laranja) da janela do zoom.
  await arrastar(page, q, [0.55, 0.1], [0.85, 0.3]);
  await expect(page.locator(TARJAS)).toHaveCount(1);
  const t = await caixaDe(page.locator(TARJAS).first());
  const f = { x: (t.x - q.x) / q.width, y: (t.y - q.y) / q.height, l: t.width / q.width, a: t.height / q.height };
  expect(f.y + f.a).toBeLessThan(0.44);

  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect(folha).toHaveCount(0);
  await expect.poll(() => subidas.length).toBe(1);
  const m = 0.04;
  const cores = await coresDoJpeg(page, jpegDoCorpo(subidas[0]), {
    centro: [f.x + f.l / 2, f.y + f.a / 2],
    dentroEsq: [f.x + m, f.y + f.a / 2], dentroDir: [f.x + f.l - m, f.y + f.a / 2],
    foraEsq: [f.x - m, f.y + f.a / 2], foraDir: [Math.min(f.x + f.l + m, 0.99), f.y + f.a / 2],
    foraBaixo: [f.x + f.l / 2, f.y + f.a + m], pe: [0.5, 0.9],
  });
  // 300×400 com zoom de 150% = a janela de 200×267 do centro.
  expect(Number(cores.largura)).toBe(200);
  expect(Math.abs(Number(cores.altura) - 267)).toBeLessThanOrEqual(1);
  expect(cores).toMatchObject({
    centro: 'tarja', dentroEsq: 'tarja', dentroDir: 'tarja', foraEsq: 'laranja', foraDir: 'laranja', foraBaixo: 'laranja', pe: 'azul',
  });
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('no PC o "Restaurar" desabilitado diz na dica "Já está no original" (1280)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirAnamnese(page, 1280, 900);
  await escolher(page, await jpegEmDuasCores(page));
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
  const restaurar = folha.getByRole('button', { name: 'Restaurar enquadramento' });
  await expect(folha.getByRole('button', { name: 'Aproximar' })).toBeEnabled();
  await expect(restaurar).toBeDisabled();
  // Gustavo, 15/12: texto curto, só na dica do PC; nunca escrito solto na tela.
  // A descrição acessível do botão (aria-describedby) existe escondida; na tela não há a frase.
  await expect(page.getByText('Já está no original', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await restaurar.hover();
  // A dica mora num portal fora do painel da folha (`ui/Balao`, PR #360): a busca é na página.
  await expect(page.getByTestId('dica-do-botao')).toHaveText('Já está no original');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});
