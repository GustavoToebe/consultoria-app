import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { DiaDeTreino, PainelAluno, RecordesDoPacote, SessaoConcluidaDoServidor, SessoesConcluidasResponse } from '../src/api/tipos';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, sessao, simularApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * "Mandou bem!" e o cartão para compartilhar (Engajamento 0.4 refeito com a D10, 30/11). Abre direto no endereço da
 * comemoração com o treino já concluído no servidor (sem passar pelo Salvar treino): dois exercícios fictícios da
 * biblioteca com três séries cada, feitas hoje (19/10/2026), o servidor com 5 treinos concluídos e uma foto no treino.
 * O pacote diz que o melhor de antes é 60 kg na mesa e 50 kg na cadeira: hoje há um recorde em cada.
 */
const VERSAO = 't0000000-0000-4000-8000-000000000002';
const CONCLUIDO = '/aluno/sessao/sx/concluido?data=2026-10-19';
const SESSAO_ID = 'c0000000-0000-4000-8000-0000000000aa';
const RECORDES: RecordesDoPacote = {
  ate: '2026-10-19',
  exercicios: {
    x1: { maiorCarga: 60, maiorVolume: 600, repeticoesPorCarga: [{ carga: 60, repeticoes: 10 }] },
    x2: { maiorCarga: 50, maiorVolume: 500, repeticoesPorCarga: [{ carga: 50, repeticoes: 10 }] },
  },
};

const serie = (uid: string, carga: number | null, repeticoes: number) => ({
  id: `id-${uid}`, serieUid: uid, tipo: 'WORKING', trabalho: true, carga, unidade: 'kg', repeticoes, concluida: true, observacao: null,
});

interface Opcoes {
  tema?: 'CLARO' | 'ESCURO';
  reduzido?: boolean;
  comFoto?: boolean;
  semVia?: boolean;
  /** Celular: o navegador compartilha arquivo (Stories e "Mais" aparecem). */
  compartilha?: boolean;
  /** Foto em faixas de cor (para ver o recorte nas capturas) no lugar da verde. */
  listrada?: boolean;
  /** Séries feitas sem carga: não há "Melhores séries". */
  semCarga?: boolean;
  /** Outros dias com treino concluído, além de hoje. */
  diasAntes?: string[];
}

/** Um JPEG verde de verdade (gerado no próprio navegador), para conferir que a foto entra no PNG. */
async function jpegVerde(page: Page, listrada = false): Promise<Buffer> {
  const base64 = await page.evaluate((faixas) => {
    const c = document.createElement('canvas');
    c.width = faixas ? 600 : 120;
    c.height = faixas ? 800 : 160;
    const x = c.getContext('2d')!;
    x.fillStyle = '#00FF00';
    x.fillRect(0, 0, c.width, c.height);
    for (let i = 0; faixas && i < 10; i++) {
      x.fillStyle = `hsl(${i * 36}, 55%, 45%)`;
      x.fillRect(0, i * 80, c.width, 80);
    }
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  }, listrada);
  return Buffer.from(base64, 'base64');
}

/** Escolhe o layout do cartão pela miniatura. */
async function layout(page: Page, nome: string) {
  await page.getByRole('radio', { name: nome, exact: true }).click();
  await expect(cartao(page)).toHaveAttribute('aria-label', new RegExp(`layout ${nome},`));
}

async function abrir(page: Page, o: Opcoes = {}) {
  const kg = (carga: number) => (o.semCarga ? null : carga);
  const jpeg = o.comFoto ? await jpegVerde(page, o.listrada) : null;
  if (o.compartilha) {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
      Object.defineProperty(navigator, 'share', { value: async () => undefined, configurable: true });
    });
  }
  await page.addInitScript(
    ({ id, tema, reduzido }) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema, ...(reduzido ? { movimento: 'REDUZIDO' } : {}) })),
    { id: ALUNO.id, tema: o.tema ?? 'CLARO', reduzido: !!o.reduzido },
  );
  await fixarHoje(page);
  const sx = sessaoFalsa('sx', 'Posterior de coxa', 1, 2);
  sx.exercicios[0] = { ...sx.exercicios[0]!, exercicioId: 'x1', nome: 'Mesa flexora' };
  sx.exercicios[1] = { ...sx.exercicios[1]!, exercicioId: 'x2', nome: 'Cadeira flexora' };
  const base = await sessaoDeAlunoComTreino(page, [sx]);
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  const execucoes: DiaDeTreino[] = [{
    data: '2026-10-19',
    sessoes: [{
      sessaoUid: 'sx', sessao: 'Posterior de coxa', planoVersaoId: VERSAO,
      exercicios: [
        { exercicioUid: 'sxe1', exercicioId: 'x1', nome: 'Mesa flexora', series: [serie('sxe1-s1', kg(70), 9), serie('sxe1-s2', kg(60), 8), serie('sxe1-s3', kg(60), 8)] },
        { exercicioUid: 'sxe2', exercicioId: 'x2', nome: 'Cadeira flexora', series: [serie('sxe2-s1', kg(55), 8), serie('sxe2-s2', kg(45), 10), serie('sxe2-s3', kg(45), 10)] },
      ],
    }],
  }];
  const api = await simularApi(page, {
    ...base,
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/painel': {
      corpo: { ...painel, marca: { ...painel.marca, corPrimaria: '#C62828', ...(o.semVia ? { mostrarViaOvertraining: false } : {}) }, recordes: RECORDES },
    },
    'GET /aluno/execucoes': { corpo: execucoes },
    'GET /aluno/sessoes-concluidas': {
      corpo: {
        totalConcluidos: 5,
        sessoes: ['2026-10-19', ...(o.diasAntes ?? [])].map((data, i): SessaoConcluidaDoServidor => ({
          id: i ? `c0000000-0000-4000-8000-0000000000b${i}` : SESSAO_ID, planoVersaoId: VERSAO, sessaoUid: 'sx', data, concluida: true, resultado: 'COMPLETA',
          duracaoSegundos: 3120, comentario: null, ...(o.comFoto && !i ? { midias: 1 } : {}),
        })),
      } satisfies SessoesConcluidasResponse,
    },
    'GET /aluno/sessoes-concluidas/{id}/midias': { corpo: { midias: [{ id: 'm0000000-0000-4000-8000-000000000001', tipo: 'FOTO', ordem: 0, tamanho: jpeg?.length ?? 0 }] } },
    'GET /aluno/sessoes-concluidas/{id}/midias/{m}/arquivo': (_p, route) => route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg ?? Buffer.alloc(0) }),
  });
  await page.goto(CONCLUIDO);
  await expect(page.getByRole('heading', { name: 'Mandou bem!' })).toBeVisible();
  // A tela ainda anda depois de abrir (os recordes chegam do servidor e ficam acima do cartão; as colunas, depois da medida):
  // um clique no meio da mudança se perde.
  if (!o.semCarga) await expect(page.getByText(/^2 recordes: /)).toBeVisible();
  await caixaParada(page.getByRole('button', { name: 'Copiar texto' }));
  return api;
}

const cartao = (page: Page) => page.getByRole('img', { name: /^Cartão do treino/ });

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.screenshot({ path: path.join(pasta, `mandou-bem-${nome}.png`) });
}

/** O PNG baixado sobre branco, preto e uma foto clara de faixas, lado a lado: o que a pessoa vê ao pôr por cima. */
async function capturarPng(page: Page, id: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  const baixando = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar imagem' }).click();
  const png = readFileSync((await (await baixando).path())!).toString('base64');
  const junto = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 1620;
    c.height = 960;
    const x = c.getContext('2d')!;
    ['#FFFFFF', '#000000', ''].forEach((fundo, i) => {
      for (let y = 0; y < 960; y += 96) {
        x.fillStyle = fundo || `hsl(${y / 3}, 70%, 75%)`;
        x.fillRect(i * 540, y, 540, 96);
      }
      x.drawImage(img, i * 540, 0, 540, 960);
    });
    return c.toDataURL('image/png').split(',')[1]!;
  }, png);
  writeFileSync(path.join(pasta, `png-transparente-${id}.png`), Buffer.from(junto, 'base64'));
}

/** Baixa o PNG e devolve largura, altura e a cor de um ponto (lida num canvas da página). */
async function baixar(page: Page, x: number, y: number) {
  const baixando = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar imagem' }).click();
  const arquivo = await baixando;
  const bytes = readFileSync((await arquivo.path())!);
  expect(bytes.subarray(1, 4).toString('ascii')).toBe('PNG');
  const pixel = await page.evaluate(async ({ b64, x, y }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return Array.from(ctx.getImageData(x, y, 1, 1).data);
  }, { b64: bytes.toString('base64'), x, y });
  return { nome: arquivo.suggestedFilename(), largura: bytes.readUInt32BE(16), altura: bytes.readUInt32BE(20), pixel };
}

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`"Mandou bem!": número, números do treino, recordes e cartão (${largura} px, ${tema.toLowerCase()})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      const api = await abrir(page, { tema });
      await expect(page.getByText('Esse é o seu 5º treino', { exact: true })).toBeVisible();
      // Um selo só (21/12): as seis séries feitas = "Treino completo"; nem "Treino concluído" nem "Fiz em parte" ao lado.
      await expect(page.getByText('Treino completo', { exact: true })).toBeVisible();
      await expect(page.getByText(/^Fiz em parte/)).toHaveCount(0);
      // "Treino concluído" só no próprio cartão (o rótulo do desenho), nunca como selo da tela.
      await expect(page.getByText('Treino concluído', { exact: true })).toHaveCount(1);
      await expect(cartao(page).getByText('Treino concluído', { exact: true })).toHaveCount(1);
      await expect(page.getByLabel('Duração: 52 min', { exact: true })).toBeVisible();
      // 70×9 + 60×8 + 60×8 + 55×8 + 45×10 + 45×10 = 2.930 kg; seis séries marcadas.
      await expect(page.getByLabel('Volume: 2.930 kg', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Séries: 6', { exact: true })).toBeVisible();
      await expect(page.getByText('2 recordes: Mesa flexora 70 kg × 9 · Cadeira flexora 55 kg × 8', { exact: true })).toBeVisible();
      // Sem foto, o cartão abre na cor da marca, Stories; com o "Overtraining" (padrão) e a contagem acessível.
      await expect(cartao(page)).toHaveAttribute('aria-label',
        'Cartão do treino, layout Clássico, fundo Cor da marca, Stories 9:16: 5º treino, Segunda · Posterior de coxa · 19/10. Duração 52 minutos, volume 2.930 kg, 6 séries. Equipe Teste.');
      await expect(page.getByRole('tab')).toHaveCount(4);
      await expect(page.getByRole('tab', { name: 'Fundo 1 de 4: Cor da marca' })).toHaveAttribute('aria-selected', 'true');
      await expect(cartao(page).getByText('Overtraining', { exact: true })).toHaveCount(1);
      // O interruptor do volume saiu (D10); a privacidade virou a lista com ícones (21/12), um item por ideia.
      await expect(page.getByRole('switch', { name: 'Mostrar o volume no cartão' })).toHaveCount(0);
      await expect(page.getByRole('listitem').filter({ hasText: 'O cartão não mostra peso, medidas nem dieta.' })).toHaveCount(1);
      await expect(page.getByRole('listitem').filter({ hasText: 'Sua foto fica só neste aparelho até você compartilhar.' })).toHaveCount(1);
      // Stories e "Mais" só onde o navegador compartilha arquivo (recurso que não existe não aparece); "Baixar" sempre.
      const compartilha = await page.evaluate(() => !!navigator.canShare?.({ files: [new File([''], 't.png', { type: 'image/png' })] }));
      await expect(page.getByRole('button', { name: 'Compartilhar nos Stories' })).toHaveCount(compartilha ? 1 : 0);
      await expect(page.getByRole('button', { name: 'Mais opções de compartilhar' })).toHaveCount(compartilha ? 1 : 0);
      await expect(page.getByRole('button', { name: 'Baixar imagem' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await capturar(page, `comemoracao-${largura}-${tema.toLowerCase()}`);
      await page.getByRole('button', { name: 'Copiar texto' }).scrollIntoViewIfNeeded();
      await capturar(page, `comemoracao-cartao-${largura}-${tema.toLowerCase()}`);

      // Botões e pontinhos trocam o fundo; o "próximo" do último volta ao primeiro.
      await page.getByRole('button', { name: 'Próximo fundo' }).click();
      await expect(cartao(page)).toHaveAttribute('aria-label', /fundo Escuro, Stories 9:16/);
      await page.getByRole('button', { name: 'Fundo anterior' }).click();
      await page.getByRole('button', { name: 'Fundo anterior' }).click();
      await expect(cartao(page)).toHaveAttribute('aria-label', /fundo Transparente/);
      await page.getByRole('tab', { name: 'Fundo 2 de 4: Escuro' }).click();
      await expect(page.getByRole('tab', { name: 'Fundo 2 de 4: Escuro' })).toHaveAttribute('aria-selected', 'true');

      // Deslizar para a esquerda vai ao próximo (Escuro → Claro).
      const area = (await caixaParada(page.getByTestId('area-de-deslizar')))!;
      await page.mouse.move(area.x + area.width * 0.8, area.y + area.height / 2);
      await page.mouse.down();
      await page.mouse.move(area.x + area.width * 0.2, area.y + area.height / 2 + 5, { steps: 10 });
      await page.mouse.up();
      await expect(cartao(page)).toHaveAttribute('aria-label', /fundo Claro/);

      // O layout não muda o fundo. Lista: cada exercício com o nome e, embaixo, as séries feitas por tipo.
      await expect(page.getByRole('radio', { name: 'Clássico', exact: true })).toBeChecked();
      await layout(page, 'Lista do treino');
      await expect(cartao(page)).toHaveAttribute('aria-label', /fundo Claro.*Exercícios: Mesa flexora: 3 WS; Cadeira flexora: 3 WS\./);
      await expect(cartao(page).getByText('Mesa flexora', { exact: true })).toHaveCount(1);
      await expect(cartao(page).getByText('WS 3×', { exact: true })).toHaveCount(2);
      // Melhores séries: os recordes, com quanto passaram do melhor de antes (60 e 50 kg).
      await layout(page, 'Melhores séries');
      for (const x of ['70 kg × 9', '+10', '55 kg × 8', '+5']) await expect(cartao(page).getByText(x, { exact: true })).toHaveCount(1);
      await layout(page, 'Semana');
      await expect(cartao(page)).toHaveAttribute('aria-label', /Treinos em 1 dos últimos 7 dias, 1 semana seguida\./);
      await capturar(page, `layouts-${largura}-${tema.toLowerCase()}`);

      // Feed 4:5: prévia e arquivo na proporção escolhida.
      await page.getByRole('radio', { name: 'Feed 4:5' }).click();
      await expect(cartao(page)).toHaveAttribute('aria-label', /Feed 4:5/);
      const caixa = (await caixaParada(cartao(page).locator('svg')))!;
      expect(Math.abs(caixa.width / caixa.height - 0.8)).toBeLessThan(0.02);
      const feed = await baixar(page, 10, 10);
      expect(feed.nome).toBe('treino-2026-10-19-feed.png');
      expect([feed.largura, feed.altura]).toEqual([1080, 1350]);
      await page.getByRole('button', { name: 'Copiar texto' }).scrollIntoViewIfNeeded();
      await capturar(page, `comemoracao-feed-semana-${largura}-${tema.toLowerCase()}`);
      await page.getByRole('radio', { name: 'Stories 9:16' }).click();
      const stories = await baixar(page, 10, 10);
      expect([stories.nome, stories.largura, stories.altura]).toEqual(['treino-2026-10-19-stories.png', 1080, 1920]);
      expect(api.errosDaPagina).toEqual([]);
    });
  }
}

for (const largura of [390, 1280]) {
  test(`fundo transparente nos quatro layouts: PNG sem fundo, quadriculado só na tela e publicar desligado (${largura} px)`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, { diasAntes: ['2026-10-17', '2026-10-15', '2026-10-07'] });
    const publicar = page.getByRole('button', { name: 'Publicar na comunidade' });
    await expect(publicar).toBeEnabled();
    await page.getByRole('tab', { name: 'Fundo 4 de 4: Transparente' }).click();
    await expect(cartao(page)).toHaveAttribute('aria-label', /fundo Transparente, Stories 9:16/);
    // A publicação vira JPEG, sem transparência: o botão fica apagado e diz por quê.
    await expect(publicar).toBeDisabled();
    await expect(page.getByText('A comunidade não aceita fundo transparente: escolha outro fundo.', { exact: true })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'Fundo transparente: baixe a imagem' })).toHaveCount(1);
    for (const [nome, id] of LAYOUTS) {
      await layout(page, nome);
      await cartao(page).evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await capturar(page, `transparente-${largura}-${id}`);
      const png = await baixar(page, 10, 10);
      expect([png.largura, png.altura, png.pixel[3]], nome).toEqual([1080, 1920, 0]);
      if (largura === 390) await capturarPng(page, id);
    }
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('com foto: o cartão não abre na foto (privada); escolhida, ela vai para dentro do PNG baixado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const api = await abrir(page, { comFoto: true });
  await expect(page.getByRole('tab')).toHaveCount(5);
  await expect(cartao(page)).toHaveAttribute('aria-label', /fundo Cor da marca, Stories 9:16/);
  await page.getByRole('tab', { name: 'Fundo 5 de 5: Com foto' }).click();
  await expect(cartao(page)).toHaveAttribute('aria-label', /fundo Com foto, Stories 9:16/);
  await page.getByRole('button', { name: 'Copiar texto' }).scrollIntoViewIfNeeded();
  await capturar(page, 'comemoracao-com-foto-390');
  // No meio da imagem (faixa da foto, pouco escurecida) o verde domina.
  const { pixel, largura, altura } = await baixar(page, 540, 900);
  expect([largura, altura]).toEqual([1080, 1920]);
  const [r, g, b] = pixel as [number, number, number];
  expect(g).toBeGreaterThan(150);
  expect(g).toBeGreaterThan(r + 80);
  expect(g).toBeGreaterThan(b + 80);
  expect(api.errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  test(`"Usar minha foto": entra no cartão sem trocar o layout, ajusta, cobre, vai no PNG, sai e nada é enviado (${largura} px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    const api = await abrir(page, { tema: 'ESCURO' });
    const enviados: string[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET' && r.url().includes('/api/')) enviados.push(`${r.method()} ${r.url()}`); });
    await expect(page.getByRole('tab')).toHaveCount(4);
    await layout(page, 'Lista do treino');
    // No computador não há câmera para abrir: só "Usar minha foto".
    await expect(page.getByRole('button', { name: 'Tirar foto para o cartão' })).toHaveCount(0);
    const usar = page.getByRole('button', { name: 'Usar minha foto', exact: true });
    await usar.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await capturar(page, `minha-foto-antes-${largura}`);
    const jpeg = await jpegVerde(page);
    const escolher = async (nome: string) => {
      const seletor = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: nome, exact: true }).click();
      await (await seletor).setFiles({ name: 'espelho-ficticio.jpg', mimeType: 'image/jpeg', buffer: jpeg });
    };
    await escolher('Usar minha foto');
    // Vai direto ao cartão com a foto, no layout escolhido.
    await expect(cartao(page)).toHaveAttribute('aria-label', /layout Lista do treino, fundo Com foto, Stories 9:16.*Exercícios: Mesa flexora: 3 WS; Cadeira flexora: 3 WS\./);
    await expect(page.getByRole('tab')).toHaveCount(5);
    await cartao(page).evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await capturar(page, `minha-foto-cartao-${largura}`);
    const verde = (p: number[]) => p[1]! > 120 && p[1]! > p[0]! + 80 && p[1]! > p[2]! + 80;
    const antes = await baixar(page, 540, 800);
    expect([antes.largura, antes.altura]).toEqual([1080, 1920]);
    expect(verde(antes.pixel)).toBe(true);

    // Ajustar: zoom e uma tarja no centro; o que ela cobre sai preto no arquivo.
    await page.getByRole('button', { name: 'Ajustar a foto do cartão' }).click();
    const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
    await expect(folha.getByText('Textos do cartão')).toBeVisible();
    await folha.getByRole('button', { name: 'Aproximar', exact: true }).click();
    await folha.getByTestId('cobrir-area').click();
    await folha.getByRole('button', { name: 'Adicionar tarja' }).click();
    await capturar(page, `minha-foto-ajuste-${largura}`);
    const caixa = (await caixaParada(folha.getByTestId('moldura-da-foto')))!;
    expect(Math.abs(caixa.width / caixa.height - 9 / 16)).toBeLessThan(0.02);
    await folha.getByRole('button', { name: 'Usar foto' }).click();
    await expect(folha).toHaveCount(0);
    const coberta = await baixar(page, 540, 950);
    expect(Math.max(...coberta.pixel.slice(0, 3))).toBeLessThan(60);
    // No feed a tarja continua: o que foi coberto não volta por trocar o formato.
    await page.getByRole('radio', { name: 'Feed 4:5' }).click();
    await expect(cartao(page)).toHaveAttribute('aria-label', /fundo Com foto, Feed 4:5/);
    const feed = await baixar(page, 540, 660);
    expect(Math.max(...feed.pixel.slice(0, 3))).toBeLessThan(60);
    await capturar(page, `minha-foto-feed-${largura}`);

    await escolher('Trocar foto');
    await page.getByRole('radio', { name: 'Stories 9:16' }).click();
    await expect.poll(async () => verde((await baixar(page, 540, 800)).pixel)).toBe(true);
    await page.getByRole('button', { name: 'Remover foto' }).click();
    await expect(page.getByRole('tab')).toHaveCount(4);
    await expect(cartao(page)).toHaveAttribute('aria-label', /fundo Cor da marca/);
    await expect(usar).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(enviados).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test.describe('navegador do celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('"Câmera" pede a câmera direto e a foto entra no cartão', async ({ page }) => {
    const api = await abrir(page, { tema: 'ESCURO' });
    const jpeg = await jpegVerde(page);
    const camera = page.getByRole('button', { name: 'Tirar foto para o cartão' });
    await camera.scrollIntoViewIfNeeded();
    const seletor = page.waitForEvent('filechooser');
    await camera.click();
    const aberto = await seletor;
    expect(await aberto.element().getAttribute('capture')).not.toBeNull();
    await aberto.setFiles({ name: 'camera-ficticia.jpg', mimeType: 'image/jpeg', buffer: jpeg });
    await expect(cartao(page)).toHaveAttribute('aria-label', /fundo Com foto/);
    await expect(page.getByRole('button', { name: 'Trocar foto' })).toBeVisible();
    await capturar(page, 'camera-no-navegador-390');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });
});

test('copiar texto põe o resumo na área de transferência e avisa; "Overtraining" desligado some do cartão', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await abrir(page, { semVia: true });
  await expect(cartao(page).getByText('Overtraining', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Copiar texto' }).click();
  await expect(page.getByText('Texto copiado', { exact: true })).toBeVisible();
  // A área de transferência do Windows devolve as quebras como CRLF.
  const texto = (await page.evaluate(() => navigator.clipboard.readText())).split('\r\n').join('\n');
  expect(texto).toBe(
    'Treino concluído: Posterior de coxa · 19/10\nDuração: 52 min\nVolume: 2.930 kg\nSéries: 6\nMesa flexora: 3 WS\nCadeira flexora: 3 WS\n2 recordes: Mesa flexora 70 kg × 9 · Cadeira flexora 55 kg × 8',
  );
});

test('"Fechar" volta ao Início (saiu o "✓ Concluído"); com "Reduzir animações" o 🎉 fica parado', async ({ page }) => {
  await abrir(page, { reduzido: true });
  await expect(page.getByTestId('emoji-da-comemoracao')).toBeVisible();
  await expect(page.getByTestId('emoji-animado')).toHaveCount(0);
  await capturar(page, 'comemoracao-reduzido-1280');
  await expect(page.getByRole('button', { name: 'Concluído', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Fechar e voltar ao Início', exact: true }).click();
  await expect(page).toHaveURL(/\/aluno$/);
});

test('sem "Reduzir animações" o 🎉 anima', async ({ page }) => {
  await abrir(page);
  await expect(page.getByTestId('emoji-animado')).toHaveCount(1);
});

test('o último layout fica lembrado no aparelho; sem carga, "Melhores séries" fica desabilitado com o motivo e o cartão abre no clássico', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  await layout(page, 'Melhores séries');
  await page.reload();
  await expect(cartao(page)).toHaveAttribute('aria-label', /layout Melhores séries/);

  await abrir(page, { semCarga: true });
  const melhores = page.getByRole('radio', { name: 'Melhores séries. Precisa de séries com carga', exact: true });
  await expect(melhores).toBeDisabled();
  await expect(cartao(page)).toHaveAttribute('aria-label', /layout Clássico/);
  await expect(page.getByText('Precisa de séries com carga', { exact: true })).toBeVisible();
  await melhores.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await capturar(page, 'layout-desabilitado-390');
});

/** A diferença média (0 a 255) entre a imagem baixada e a prévia fotografada na tela, na resolução da prévia. */
async function diferencaDaPrevia(page: Page): Promise<number> {
  const previa = (await cartao(page).locator('svg').screenshot()).toString('base64');
  const baixando = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar imagem' }).click();
  const baixada = readFileSync((await (await baixando).path())!).toString('base64');
  return page.evaluate(async (imagens) => {
    const lidas = await Promise.all(imagens.map(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      return img;
    }));
    const [l, a] = [lidas[0]!.width, lidas[0]!.height];
    const [x, y] = lidas.map((img) => {
      const c = document.createElement('canvas');
      c.width = l;
      c.height = a;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, l, a);
      return ctx.getImageData(0, 0, l, a).data;
    });
    let soma = 0;
    for (let i = 0; i < x!.length; i++) soma += Math.abs(x![i]! - y![i]!);
    return soma / x!.length;
  }, [previa, baixada]);
}

test('a imagem baixada é igual à prévia nos quatro layouts e nos dois formatos, com foto e sem', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const api = await abrir(page, { comFoto: true, listrada: true, diasAntes: ['2026-10-17', '2026-10-15', '2026-10-07'] });
  await expect(page.getByRole('tab')).toHaveCount(5);
  for (const fundo of ['Escuro', 'Com foto']) {
    await page.getByRole('tab', { name: new RegExp(`: ${fundo}$`) }).click();
    for (const formato of ['Stories 9:16', 'Feed 4:5']) {
      await page.getByRole('radio', { name: formato }).click();
      for (const nome of ['Clássico', 'Lista do treino', 'Melhores séries', 'Semana']) {
        await layout(page, nome);
        expect(await diferencaDaPrevia(page), `${nome}, ${fundo}, ${formato}`).toBeLessThan(6);
      }
    }
  }
  await expect(cartao(page)).toHaveAttribute('aria-label', /Treinos em 3 dos últimos 7 dias, 3 semanas seguidas\./);
  expect(api.errosDaPagina).toEqual([]);
});

const LAYOUTS = [['Clássico', 'classico'], ['Lista do treino', 'lista'], ['Melhores séries', 'melhores'], ['Semana', 'semana']] as const;

for (const tema of ['ESCURO', 'CLARO'] as const) {
  const t = tema.toLowerCase();
  test(`celular: cada layout em 9:16 e 4:5 com foto e as quatro ações (390px, ${t})`, async ({ page, context }) => {
    test.setTimeout(120_000);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width: 390, height: 844 });
    const api = await abrir(page, { tema, comFoto: true, listrada: true, compartilha: true });
    await expect(page.getByRole('tab')).toHaveCount(5);
    // As abas aparecem com a tela ainda se medindo (prévia e "O que mostrar"): um toque no meio do rearranjo se perde.
    const comFoto = page.getByRole('tab', { name: /: Com foto$/ });
    await expect(async () => {
      await comFoto.click();
      await expect(comFoto).toHaveAttribute('aria-selected', 'true', { timeout: 1000 });
    }).toPass();
    await page.waitForTimeout(1000); // o 🎉 termina de entrar
    await capturar(page, `celular-topo-${t}`);
    for (const [formato, sufixo] of [['Stories 9:16', '9x16'], ['Feed 4:5', '4x5']] as const) {
      await page.getByRole('radio', { name: formato }).click();
      for (const [rotulo, id] of LAYOUTS) {
        await layout(page, rotulo);
        await expect(cartao(page)).toHaveAttribute('aria-label', new RegExp(`fundo Com foto, ${formato}`));
        await cartao(page).evaluate((e) => e.scrollIntoView({ block: 'center' }));
        await capturar(page, `celular-cartao-${sufixo}-${id}-${t}`);
      }
    }
    // As quatro ações onde o navegador compartilha arquivo; "Copiar texto" confirma com o aviso.
    for (const nome of ['Compartilhar nos Stories', 'Mais opções de compartilhar', 'Copiar texto', 'Baixar imagem']) {
      await expect(page.getByRole('button', { name: nome, exact: true })).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Baixar imagem' }).scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Copiar texto' }).click();
    await expect(page.getByText('Texto copiado', { exact: true })).toBeVisible();
    await capturar(page, `celular-acoes-${t}`);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`celular: sem "Overtraining" (390px, ${t})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await abrir(page, { tema, semVia: true });
    await expect(cartao(page).getByText('Overtraining', { exact: true })).toHaveCount(0);
    await cartao(page).evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await capturar(page, `celular-cartao-9x16-marca-sem-via-${t}`);
  });
}

/** Caixa de um botão pelo nome acessível. */
const caixaDe = async (page: Page, nome: string) => (await caixaParada(page.getByRole('button', { name: nome, exact: true })))!;

test.describe('celular: grades de botões (21/12)', () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const largura of [360, 390, 430]) {
    test(`foto e compartilhar em colunas iguais, Stories largo e sem rolagem horizontal (${largura} px)`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 844 });
      const api = await abrir(page, { compartilha: true });
      // Ordem: prévia → O que mostrar → Formato → foto → Stories → grade → privacidade.
      const y = async (nome: string) => (await caixaDe(page, nome)).y;
      // A prévia nasce com 300 e encolhe ao medir a tela, empurrando o resto: repete a medida.
      await expect(async () => {
        const previa = (await cartao(page).boundingBox())!;
        expect(previa.width).toBeLessThan(300);
        const formato = (await page.getByRole('radio', { name: 'Stories 9:16' }).boundingBox())!.y;
        const classico = (await page.getByRole('radio', { name: 'Clássico', exact: true }).boundingBox())!;
        expect(previa.y + previa.height).toBeLessThan(classico.y);
        expect(classico.y).toBeLessThan(formato);
        expect(classico.height).toBeGreaterThanOrEqual(44);
        expect(formato).toBeLessThan(await y('Usar minha foto'));
        expect(await y('Usar minha foto')).toBeLessThan(await y('Compartilhar nos Stories'));
        expect(await y('Compartilhar nos Stories')).toBeLessThan(await y('Baixar imagem'));
      }).toPass();
      const lista = (await caixaParada(page.getByRole('listitem').filter({ hasText: 'O cartão não mostra peso' })))!;
      expect(await y('Publicar na comunidade')).toBeLessThan(lista.y);

      // "Usar minha foto" e "Câmera": mesma largura e altura, lado a lado.
      const usar = await caixaDe(page, 'Usar minha foto');
      const camera = await caixaDe(page, 'Tirar foto para o cartão');
      expect(Math.abs(usar.width - camera.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(usar.height - camera.height)).toBeLessThanOrEqual(1);
      expect(Math.abs(usar.y - camera.y)).toBeLessThanOrEqual(1);
      // Rótulo numa linha só (22/12): o botão fica com a altura mínima; duas linhas passariam de 50.
      await expect(page.getByText('Galeria', { exact: true })).toBeVisible();
      expect(usar.height).toBeLessThan(50);

      // Grade 2 × 2: quatro células da mesma largura e altura, duas colunas alinhadas.
      const celulas = await Promise.all(['Baixar imagem', 'Copiar texto', 'Publicar na comunidade', 'Mais opções de compartilhar'].map((n) => caixaDe(page, n)));
      for (const c of celulas) {
        expect(Math.abs(c.width - celulas[0]!.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(c.height - celulas[0]!.height)).toBeLessThanOrEqual(1);
        expect(c.height).toBeGreaterThanOrEqual(44);
      }
      expect(Math.abs(celulas[0]!.x - celulas[2]!.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(celulas[1]!.x - celulas[3]!.x)).toBeLessThanOrEqual(1);
      expect(celulas[1]!.x).toBeGreaterThan(celulas[0]!.x + celulas[0]!.width - 1);
      // O principal ocupa a largura das duas colunas.
      const stories = await caixaDe(page, 'Compartilhar nos Stories');
      expect(Math.abs(stories.x - celulas[0]!.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(stories.x + stories.width - (celulas[1]!.x + celulas[1]!.width))).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await capturar(page, `grade-${largura}`);
      expect(api.errosDaPagina).toEqual([]);
    });
  }

  test('com foto escolhida: "Trocar foto" e "Remover foto" no mesmo lugar, em duas colunas; a foto da câmera sai sem EXIF', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 844 });
    const api = await abrir(page, { compartilha: true });
    // JPEG com um bloco EXIF fictício (APP1 "Exif" logo depois do início do arquivo).
    const limpo = await jpegVerde(page);
    const tiff = Buffer.from([0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    const corpo = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
    const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, (corpo.length + 2) >> 8, (corpo.length + 2) & 0xff]), corpo]);
    const comExif = Buffer.concat([limpo.subarray(0, 2), app1, limpo.subarray(2)]);
    expect(comExif.includes(Buffer.from('Exif', 'latin1'))).toBe(true);
    const seletor = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Tirar foto para o cartão' }).click();
    await (await seletor).setFiles({ name: 'camera-ficticia.jpg', mimeType: 'image/jpeg', buffer: comExif });
    await expect(cartao(page)).toHaveAttribute('aria-label', /fundo Com foto/);
    const trocar = await caixaDe(page, 'Trocar foto');
    const remover = await caixaDe(page, 'Remover foto');
    expect(Math.abs(trocar.width - remover.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(trocar.y - remover.y)).toBeLessThanOrEqual(1);
    expect(trocar.height).toBeLessThan(50);
    expect(remover.height).toBeLessThan(50);
    await expect(page.getByRole('button', { name: 'Usar minha foto', exact: true })).toHaveCount(0);
    // A foto que o cartão desenha foi reencodada: o JPEG dentro do SVG não traz o bloco EXIF.
    const href = await cartao(page).locator('image').evaluateAll((els) =>
      els.map((e) => e.getAttribute('href') ?? e.getAttribute('xlink:href') ?? '').find((h) => h.startsWith('data:image/jpeg')) ?? '');
    expect(href).toMatch(/^data:image\/jpeg;base64,/);
    const bytes = Buffer.from(href.split(',')[1]!, 'base64');
    expect([...bytes.subarray(0, 2)]).toEqual([0xff, 0xd8]);
    expect(bytes.includes(Buffer.from('Exif', 'latin1'))).toBe(false);
    await page.getByRole('button', { name: 'Remover foto' }).click();
    await expect(page.getByRole('button', { name: 'Usar minha foto', exact: true })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
});
