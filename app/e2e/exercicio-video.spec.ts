import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ConteudoTreino, Exercicio, PlanoDetalhe, VideoProprio } from '../src/api/tipos';
import { exercicio, serie, sessao as sessaoDeTreino } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, erroApi, json, paginaDeExerciciosFalsa, PERMISSOES_TREINADOR, semInternet, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { tocarNaBarra } from './barra-do-editor-apoio';
import { resumoDoMp4 } from './mp4';

/**
 * Vídeo próprio do exercício: o treinador envia, troca e remove na folha da biblioteca (comprimido no navegador, direto ao
 * bucket, aqui falso) e o aluno assiste no treino, com a cópia no aparelho. Os vídeos são gerados (nada de pessoa).
 *
 * Nem todo Chromium codifica H.264 (o da CI, no Linux, não): o corte confere o que vale no navegador em que roda, e o caminho sem
 * codificador (regravar sem som nem metadados, sem cortar) tem o próprio teste, com o codificador tirado da página.
 */
const COM_LOCALIZACAO = readFileSync(join(__dirname, '../../api/src/test/resources/video-do-exercicio/com-localizacao.mp4'));
const LONGO = readFileSync(join(__dirname, 'videos/ficticio-35s.webm'));
/** O que o bucket devolve: a mesma duração que a API falsa diz. */
const DE_12S = readFileSync(join(__dirname, 'videos/ficticio-12s.webm'));
const BUCKET = 'https://bucket.exemplo.invalid';
const ID = 'e0000000-0000-4000-8000-000000000001';
const V1 = 'd0000000-0000-4000-8000-0000000000a1';
const V2 = 'd0000000-0000-4000-8000-0000000000a2';
const MB = 1_048_576;
const PASTA = process.env.CAPTURAS_PASTA;

const video = (videoId: string): VideoProprio => ({ videoId, tamanho: 3.4 * MB, duracaoSegundos: 12, enviadoEm: '2026-10-19T12:30:00Z' });
const REMADA: Exercicio = {
  id: ID, nome: 'Remada baixa', grupoMuscular: 'Costas', equipamento: 'Cabo', modalidade: 'LIVRE',
  videoUrl: null, observacoes: null, origem: 'MANUAL', imagens: [], imagemPropriaEm: null, videoProprio: null,
};

const codificaH264 = (page: Page) => page.evaluate(async () => typeof VideoEncoder !== 'undefined'
  && (await VideoEncoder.isConfigSupported({ codec: 'avc1.64001f', width: 1280, height: 720, bitrate: 1_500_000, framerate: 30 })).supported === true);

/** O navegador que não codifica H.264 (o da CI e alguns celulares), em qualquer máquina. */
const semCodificador = (page: Page) => page.addInitScript(() => { Reflect.deleteProperty(window, 'VideoEncoder'); });

type Tema = 'CLARO' | 'ESCURO';
const comTema = (page: Page, id: string, tema: Tema) =>
  page.addInitScript(([u, t]) => localStorage.setItem(`treinos:${u}:preferencias`, JSON.stringify({ tema: t })), [id, tema] as const);
const foto = async (page: Page, nome: string) => {
  if (PASTA) await page.screenshot({ path: join(PASTA, `${nome}.png`) });
};

/**
 * O bucket falso (chame depois de `simularApi`, que aborta o que sai da origem). `cors` falso = sem o GET liberado: o `fetch`
 * falha e só o `<video src>` lê (outra origem no cabeçalho: sem ele, o Playwright libera sozinho). O corpo do PUT é copiado na
 * página: o Playwright não entrega o corpo que é `Blob`.
 */
async function bucket(page: Page, { cors = true }: { cors?: boolean } = {}) {
  const visto = { cabecalhos: [] as Record<string, string>[], leituras: 0, statusDoPut: 200 };
  await page.route(`${BUCKET}/**`, (route: Route) => {
    const req = route.request();
    if (req.method() === 'PUT') {
      visto.cabecalhos.push(req.headers());
      return route.fulfill({ status: visto.statusDoPut, headers: { 'access-control-allow-origin': '*' } });
    }
    visto.leituras++;
    return route.fulfill({ status: 200, contentType: 'video/webm', body: DE_12S, headers: { 'access-control-allow-origin': cors ? '*' : 'https://outra.exemplo.invalid' } });
  });
  return visto;
}
const copiarOsPuts = (page: Page) => page.addInitScript((destino) => {
  const original = window.fetch;
  const puts: string[] = [];
  Object.assign(window, { putsDoTeste: puts });
  window.fetch = async (alvo, opcoes) => {
    if (typeof alvo === 'string' && alvo.startsWith(destino) && opcoes?.body instanceof Blob) {
      const bytes = new Uint8Array(await opcoes.body.arrayBuffer());
      let texto = '';
      for (let i = 0; i < bytes.length; i += 32_768) texto += String.fromCharCode(...bytes.subarray(i, i + 32_768));
      puts.push(btoa(texto));
    }
    return original(alvo, opcoes);
  };
}, BUCKET);
const puts = async (page: Page) => (await page.evaluate(() => (window as unknown as { putsDoTeste: string[] }).putsDoTeste)).map((b) => Buffer.from(b, 'base64'));

interface Cena { inicial?: Partial<Exercicio>; permissoes?: string[]; respostas?: RespostasApi; tema?: Tema }

async function abrirFolha(page: Page, { inicial = {}, permissoes = ['BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'], respostas = {}, tema = 'CLARO' }: Cena = {}) {
  let atual: Exercicio = { ...REMADA, ...inicial };
  await comTema(page, TREINADOR.id, tema);
  await copiarOsPuts(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, ...permissoes] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /exercicios/pagina': (p, route) => (paginaDeExerciciosFalsa([atual]) as (a: typeof p, b: Route) => Promise<void>)(p, route),
    'GET /exercicios': (_p, route) => json(route, [atual]),
    'GET /exercicios/videos/uso': (_p, route) => json(route, { usadoBytes: atual.videoProprio ? 212 * MB : 208 * MB, limiteBytes: 1024 * MB, habilitado: true }),
    [`POST /exercicios/${ID}/video/iniciar`]: { corpo: { videoId: V2, urlPut: `${BUCKET}/envio?assinatura=ficticia`, cabecalhos: { 'Content-Type': 'video/mp4' }, expiraEm: '2026-10-19T12:35:00Z' } },
    [`POST /exercicios/${ID}/video/${V2}/confirmar`]: (_p, route) => { atual = { ...atual, videoProprio: video(V2) }; return json(route, atual); },
    [`DELETE /exercicios/${ID}/video`]: (_p, route) => { atual = { ...atual, videoProprio: null }; return json(route, atual); },
    [`GET /exercicios/${ID}/video/link`]: { corpo: { videoId: V2, url: `${BUCKET}/leitura?assinatura=ficticia`, expiraEm: '2026-10-19T12:35:00Z' } },
    ...respostas,
  });
  const visto = await bucket(page);
  await page.goto('/treinador/biblioteca');
  await page.getByRole('button', { name: 'Editar Remada baixa' }).click();
  const folha = page.getByRole('dialog', { name: 'Editar exercício' });
  await expect(folha).toBeVisible();
  return { ...api, folha, visto };
}

async function escolher(page: Page, botao: string, arquivo: { name: string; mimeType: string; buffer: Buffer }) {
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: botao, exact: true }).click()]);
  await seletor.setFiles(arquivo);
}
const CURTO = { name: 'IMG_0001.mp4', mimeType: 'video/mp4', buffer: COM_LOCALIZACAO };
const DE_35S = { name: 'longo.webm', mimeType: 'video/webm', buffer: LONGO };
const chamadas = (pedidos: { metodo: string; caminho: string }[], metodo: string, fim: string) =>
  pedidos.filter((p) => p.metodo === metodo && p.caminho.endsWith(fim)).length;

for (const [largura, altura] of [[390, 844], [1366, 768]] as const) {
  test(`treinador (${largura}): envia sem som nem localização, assiste, e remove com confirmação`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const { folha, visto, pedidos, naoTratadas, errosDaPagina } = await abrirFolha(page, { inicial: { videoUrl: 'https://youtu.be/abcdefghijk' } });
    await expect(folha.getByText('Envie só vídeo seu ou com autorização de quem aparece.')).toBeVisible();
    await expect(folha.getByText('Vídeos da consultoria: 208 MB de 1 GB.')).toBeVisible();

    // O conversor (quase 1 MB) só é baixado depois de escolher o arquivo.
    const baixou = page.waitForResponse(async (r) => r.url().includes('/_expo/static/js/') && (await r.text()).includes('"Mp4OutputFormat",{enumerable'));
    const antes = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name));
    await escolher(page, 'Enviar vídeo', CURTO);
    expect(antes).not.toContain((await baixou).url());
    await expect(page.getByText('Vídeo salvo.')).toBeVisible({ timeout: 30_000 });
    const [corpo, ...outros] = await puts(page);
    expect(outros).toEqual([]);
    const [cabecalhos] = visto.cabecalhos;
    expect(cabecalhos!['content-type']).toBe('video/mp4');
    expect(cabecalhos!['authorization']).toBeUndefined();
    expect(cabecalhos!['cookie']).toBeUndefined();
    const mp4 = resumoDoMp4(corpo!);
    expect(mp4.recusadas).toEqual([]);
    expect(mp4.trilhas).toEqual(['vide']);
    expect(mp4.segundos).toBeGreaterThan(3.5);
    const iniciar = pedidos.find((p) => p.caminho.endsWith('/video/iniciar'))!.corpo as { tamanho: number; contentType: string; duracaoSegundos: number };
    expect(iniciar).toEqual({ tamanho: corpo!.length, contentType: 'video/mp4', duracaoSegundos: 4 });

    // O endereço de leitura só é pedido no toque.
    await expect(folha.getByText('Vídeos da consultoria: 212 MB de 1 GB.')).toBeVisible();
    expect(chamadas(pedidos, 'GET', '/video/link')).toBe(0);
    await folha.getByRole('button', { name: 'Assistir vídeo' }).click();
    await tocandoMudo(page);
    expect(chamadas(pedidos, 'GET', '/video/link')).toBe(1);

    await folha.getByRole('button', { name: 'Remover vídeo' }).click();
    const painel = page.getByRole('alertdialog', { name: 'Remover o vídeo?' });
    await expect(painel).toContainText('O link do YouTube volta a aparecer.');
    expect(chamadas(pedidos, 'DELETE', '/video')).toBe(0);
    await painel.getByRole('button', { name: 'Remover', exact: true }).click();
    await expect(page.getByText('Vídeo removido.')).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Enviar vídeo' })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

async function tocandoMudo(page: Page) {
  await expect.poll(() => page.locator('video').last().evaluate((v: HTMLVideoElement) => ({ mudo: v.muted, repete: v.loop, anda: v.currentTime > 0 && !v.paused })), { timeout: 15_000 })
    .toEqual({ mudo: true, repete: true, anda: true });
}

test('treinador: vídeo de mais de 20 s abre o corte e só o trecho sai do aparelho', async ({ page }) => {
  await abrirFolha(page);
  const corta = await codificaH264(page);
  await escolher(page, 'Enviar vídeo', DE_35S);
  test.skip(!corta, 'Este navegador não codifica H.264');
  const corte = page.getByRole('dialog', { name: 'Cortar o vídeo' });
  await expect(corte.getByText('O vídeo tem 0:35. Escolha um trecho de até 20 s para enviar.')).toBeVisible({ timeout: 20_000 });
  await expect(corte.getByText('0:00 – 0:20')).toBeVisible();
  for (let i = 0; i < 5; i++) await corte.getByRole('button', { name: 'Fim +1 s' }).click();
  await expect(corte.getByText('0:05 – 0:25')).toBeVisible();
  await corte.getByRole('button', { name: 'Usar trecho' }).click();
  await expect(page.getByText('Vídeo salvo.')).toBeVisible({ timeout: 40_000 });
  const mp4 = resumoDoMp4((await puts(page))[0]!);
  expect(mp4.recusadas).toEqual([]);
  expect(mp4.trilhas).toEqual(['vide']);
  expect(mp4.segundos).toBeGreaterThan(19.5);
  expect(mp4.segundos).toBeLessThanOrEqual(20.5);
});

test('treinador sem codificador no navegador: o vídeo curto vai sem som nem localização, o longo pede outro', async ({ page }) => {
  await semCodificador(page);
  const { folha, visto } = await abrirFolha(page);
  await escolher(page, 'Enviar vídeo', DE_35S);
  await expect(folha.getByText(/^Este navegador não corta vídeo\. Envie um de até 20 s\./)).toBeVisible({ timeout: 20_000 });
  expect(visto.cabecalhos).toEqual([]);
  await escolher(page, 'Enviar vídeo', CURTO);
  await expect(page.getByText('Vídeo salvo.')).toBeVisible({ timeout: 20_000 });
  const mp4 = resumoDoMp4((await puts(page))[0]!);
  expect(mp4.recusadas).toEqual([]);
  expect(mp4.trilhas).toEqual(['vide']);
  expect(mp4.segundos).toBeGreaterThan(3.5);
});

test('treinador: arquivo que não é vídeo, espaço cheio e conferência fora do ar, cada um com a saída certa', async ({ page }) => {
  let foraDoAr = true;
  let cheio = true;
  const { folha, pedidos } = await abrirFolha(page, {
    respostas: {
      [`POST /exercicios/${ID}/video/iniciar`]: (_p, route) => (cheio
        ? json(route, erroApi(422, 'O espaço de vídeos da consultoria acabou. Remova um vídeo para enviar outro.', 'VIDEO_ESPACO_CHEIO').corpo, 422)
        : json(route, { videoId: V2, urlPut: `${BUCKET}/envio`, cabecalhos: { 'Content-Type': 'video/mp4' }, expiraEm: '2026-10-19T12:35:00Z' })),
      [`POST /exercicios/${ID}/video/${V2}/confirmar`]: (_p, route) => (foraDoAr
        ? json(route, erroApi(503, 'O armazenamento está fora do ar. Tente de novo em instantes.', 'FOTOS_INDISPONIVEIS').corpo, 503)
        : json(route, { ...REMADA, videoProprio: video(V2) })),
    },
  });
  await escolher(page, 'Enviar vídeo', { name: 'quebrado.mp4', mimeType: 'video/mp4', buffer: Buffer.from('nada de vídeo aqui') });
  await expect(folha.getByText('Não deu para ler este vídeo. Escolha outro arquivo, de preferência MP4.')).toBeVisible({ timeout: 20_000 });
  await expect(folha.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);

  await escolher(page, 'Enviar vídeo', CURTO);
  await expect(folha.getByText('O espaço de vídeos da consultoria acabou. Remova um vídeo para enviar outro.')).toBeVisible({ timeout: 20_000 });

  // Com espaço de novo: o mesmo vídeo, sem escolher outra vez. A conferência cai: repete só ela, sem outro PUT.
  cheio = false;
  await folha.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(folha.getByText('O armazenamento está fora do ar. Tente de novo em instantes.')).toBeVisible();
  expect(await puts(page)).toHaveLength(1);
  foraDoAr = false;
  await folha.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByText('Vídeo salvo.')).toBeVisible();
  expect(await puts(page)).toHaveLength(1);
  expect(chamadas(pedidos, 'POST', '/confirmar')).toBe(2);
});

test('treinador: envio desligado some; exercício novo e quem não altera não enviam', async ({ page }) => {
  const desligado = { 'GET /exercicios/videos/uso': { corpo: { usadoBytes: 0, limiteBytes: 1024 * MB, habilitado: false } } };
  const { folha } = await abrirFolha(page, { respostas: desligado });
  await expect(folha.getByText('Imagem ou GIF', { exact: true })).toBeVisible();
  await expect(folha.getByText('Vídeo próprio', { exact: true })).toHaveCount(0);
  await page.unrouteAll();
  await abrirFolha(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Novo exercício' }).click();
  await expect(page.getByText('Depois de salvar, você pode enviar um vídeo deste exercício.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar vídeo' })).toHaveCount(0);
});

test('treinador: "Ver como o aluno" mostra o vídeo pelo endereço da equipe', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const alunoId = 'a0000000-0000-4000-8000-000000000002';
  const planoId = 'p0000000-0000-4000-8000-0000000000a1';
  const plano: PlanoDetalhe<ConteudoTreino> = {
    plano: { id: planoId, alunoId, pastaId: null, titulo: 'Treino de teste', inicio: '2026-11-01', fim: '2026-11-30', ativo: true, versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1 },
    rascunho: { objetivo: null, orientacoes: null, sessoes: [sessaoDeTreino('sa', [exercicio('remada', { exercicioId: ID, nome: 'Remada baixa', series: [serie('m1')] })], [], { nome: 'Costas' })] },
    versoes: [{ id: 'v0000000-0000-4000-8000-0000000000a1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
  };
  const { pedidos } = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'TREINO_LER', 'TREINO_ALTERAR'] })),
    [`GET /alunos/${alunoId}`]: { corpo: { id: alunoId, nome: 'Aluno Teste' } },
    [`GET /alunos/${alunoId}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: [{ ...REMADA, videoProprio: video(V1) }] },
    'GET /alimentos': { corpo: [] },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${planoId}`]: { corpo: plano },
    [`GET /exercicios/${ID}/video/link`]: { corpo: { videoId: V1, url: `${BUCKET}/leitura?assinatura=ficticia`, expiraEm: '2026-10-19T12:35:00Z' } },
  });
  await bucket(page);
  await page.goto(`/treinador/treinos/${planoId}/editar`);
  await tocarNaBarra(page, 'Ver como o aluno');
  const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
  await folha.getByRole('button', { name: /Costas/ }).first().click();
  await folha.getByRole('link', { name: /Remada baixa/ }).click();
  await page.getByRole('button', { name: 'Vídeo de Remada baixa' }).click();
  await tocandoMudo(page);
  expect(pedidos.filter((p) => p.caminho.startsWith('/aluno/'))).toEqual([]);
});

const SESSOES = (() => {
  const base = sessaoFalsa('sa', 'Costas', 1, 1);
  return [{ ...base, exercicios: [{ ...base.exercicios[0]!, nome: 'Remada baixa', exercicioId: ID }] }];
})();
const NO_TREINO = `/aluno/sessao/sa/${SESSOES[0]!.exercicios[0]!.uid}?data=2026-10-19`;

async function abrirNoAluno(page: Page, { cors = true, tema = 'CLARO', link, lista = () => 'ok', noServidor = () => video(V1), sessoes = SESSOES }: {
  cors?: boolean; tema?: Tema; link?: () => 'ok' | 'semInternet' | 404; lista?: () => 'ok' | 'semInternet'; noServidor?: () => VideoProprio | null; sessoes?: typeof SESSOES;
} = {}) {
  await fixarHoje(page);
  await comTema(page, ALUNO.id, tema);
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessoes)),
    'GET /aluno/exercicios/demonstracoes': (_p, route) => (lista() === 'ok'
      ? json(route, [{ exercicioId: ID, imagens: [], imagemPropriaEm: null, videoProprio: noServidor() }]) : semInternet(page, route)),
    [`GET /aluno/exercicios/${ID}/video/link`]: (_p, route) => {
      const como = link?.() ?? 'ok';
      if (como === 'semInternet') return semInternet(page, route);
      if (como === 404) return json(route, erroApi(404, 'Não encontrado.', 'NAO_ENCONTRADO').corpo, 404);
      return json(route, { videoId: V1, url: `${BUCKET}/leitura?assinatura=ficticia`, expiraEm: '2026-10-19T12:35:00Z' });
    },
  });
  const visto = await bucket(page, { cors });
  await page.goto(NO_TREINO);
  await expect(page.getByRole('heading', { name: 'Remada baixa', level: 1 })).toBeVisible();
  return { ...api, visto };
}
const links = (pedidos: { metodo: string; caminho: string }[]) => chamadas(pedidos, 'GET', '/video/link');

/** As chaves da cópia no aparelho (só depois de o app abrir o banco). */
const guardados = (page: Page) => page.evaluate(() => new Promise<string[]>((pronto, falha) => {
  const abrir = indexedDB.open('treinos-videos');
  abrir.onerror = () => falha(abrir.error);
  abrir.onsuccess = () => {
    const chaves = abrir.result.transaction('videos').objectStore('videos').getAllKeys();
    chaves.onsuccess = () => { abrir.result.close(); pronto(chaves.result.map(String)); };
  };
}));

test('aluno no celular: o botão aparece sem link, baixa só no toque e depois toca sem internet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let rede: 'ok' | 'semInternet' = 'ok';
  const { pedidos, visto, naoTratadas, errosDaPagina } = await abrirNoAluno(page, { link: () => rede, lista: () => rede });
  // Só com vídeo próprio o Guia existe pelo texto de execução, sem moldura de imagem vazia.
  await expect(page.getByRole('button', { name: 'Vídeo de Remada baixa' })).toBeVisible();
  expect(links(pedidos)).toBe(0);
  await page.getByRole('button', { name: 'Vídeo de Remada baixa' }).click();
  await tocandoMudo(page);
  expect(links(pedidos)).toBe(1);
  expect(visto.leituras).toBe(1);

  await expect.poll(() => guardados(page)).toEqual([`${ALUNO.id}|${V1}`]);

  // Sem internet nem para a lista dos exercícios: o botão vem do que ficou no aparelho.
  rede = 'semInternet';
  await page.reload();
  await page.getByRole('button', { name: 'Vídeo de Remada baixa' }).click();
  await tocandoMudo(page);
  expect(links(pedidos)).toBe(1);
  expect(visto.leituras).toBe(1);
  expect(await guardados(page)).toEqual([`${ALUNO.id}|${V1}`]);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('aluno: o vídeo trocado pelo treinador tira a cópia antiga do aparelho', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let atual = V1;
  await abrirNoAluno(page, { noServidor: () => video(atual) });
  await page.getByRole('button', { name: 'Vídeo de Remada baixa' }).click();
  await tocandoMudo(page);
  await expect.poll(() => guardados(page)).toEqual([`${ALUNO.id}|${V1}`]);
  atual = V2;
  await page.reload();
  await expect(page.getByRole('button', { name: 'Vídeo de Remada baixa' })).toBeVisible();
  await expect.poll(() => guardados(page)).toEqual([]);
});

test('aluno com link do YouTube e vídeo do treinador: vale o do treinador; removido, volta o do YouTube', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const comLink = SESSOES.map((s) => ({ ...s, exercicios: s.exercicios.map((e) => ({ ...e, videoUrl: 'https://youtu.be/abcdefghijk' })) }));
  let atual: VideoProprio | null = video(V1);
  await abrirNoAluno(page, { sessoes: comLink, noServidor: () => atual });
  await page.getByRole('button', { name: 'Vídeo de Remada baixa' }).click();
  await tocandoMudo(page);
  await expect(page.getByRole('button', { name: 'Assistir aqui' })).toHaveCount(0);
  atual = null;
  await page.reload();
  await page.getByRole('button', { name: 'Vídeo de Remada baixa' }).click();
  await expect(page.getByRole('button', { name: /Assistir aqui/ })).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);
});

test('aluno no computador compartilhado: o vídeo toca e nada fica no aparelho', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('overtraining:desktop:computador_compartilhado', 'true'));
  await abrirNoAluno(page);
  await page.getByRole('button', { name: 'Assistir vídeo' }).click();
  await tocandoMudo(page);
  expect(await guardados(page)).toEqual([]);
});

test('aluno: sem o GET liberado no bucket o vídeo toca do mesmo jeito, só não fica no aparelho', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { pedidos } = await abrirNoAluno(page, { cors: false });
  await page.getByRole('button', { name: 'Vídeo de Remada baixa' }).click();
  await tocandoMudo(page);
  await page.reload();
  await page.getByRole('button', { name: 'Vídeo de Remada baixa' }).click();
  await tocandoMudo(page);
  expect(links(pedidos)).toBe(2);
});

test('aluno: sem internet e sem cópia diz o porquê; vídeo removido não oferece repetir', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let como: 'ok' | 'semInternet' | 404 = 'semInternet';
  await abrirNoAluno(page, { link: () => como });
  await page.getByRole('button', { name: 'Vídeo de Remada baixa' }).click();
  await expect(page.getByText('Sem internet. Este vídeo ainda não foi guardado neste aparelho.')).toBeVisible();
  como = 404;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByText('Este vídeo não está mais disponível.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
});

test('aluno na tela larga: a seção Vídeo pede o toque e toca ali mesmo', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const { pedidos } = await abrirNoAluno(page);
  const botao = page.getByRole('button', { name: 'Assistir vídeo' });
  await expect(botao).toBeVisible();
  expect(links(pedidos)).toBe(0);
  await botao.click();
  await tocandoMudo(page);
});

test.describe('capturas', () => {
  test.skip(!PASTA, 'Só com CAPTURAS_PASTA');
  for (const [largura, altura] of [[390, 844], [1366, 768]] as const) {
    for (const tema of ['CLARO', 'ESCURO'] as const) {
      const nome = (n: string) => `${n}-${largura}-${tema.toLowerCase()}`;
      const ateOCartao = (page: Page) => page.getByText('Vídeo próprio', { exact: true }).evaluate((e) => e.scrollIntoView({ block: 'start' }));

      test(`treinador ${largura} ${tema}`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: altura });
        const { folha } = await abrirFolha(page, { tema });
        await expect(folha.getByRole('button', { name: 'Enviar vídeo' })).toBeVisible();
        await ateOCartao(page);
        await foto(page, nome('treinador-1-vazio'));
        await escolher(page, 'Enviar vídeo', { name: 'quebrado.mp4', mimeType: 'video/mp4', buffer: Buffer.from('nada') });
        await expect(folha.getByText(/^Não deu para ler/)).toBeVisible({ timeout: 20_000 });
        await foto(page, nome('treinador-2-erro'));
        await escolher(page, 'Enviar vídeo', DE_35S);
        const corte = page.getByRole('dialog', { name: 'Cortar o vídeo' });
        await expect(corte).toBeVisible({ timeout: 20_000 });
        await page.waitForTimeout(1000);
        await foto(page, nome('treinador-3-corte'));
        await corte.getByRole('button', { name: 'Usar trecho' }).click();
        await expect(corte.getByText(/^Preparando o vídeo/)).toBeVisible();
        await foto(page, nome('treinador-4-preparando-o-trecho'));
        await expect(page.getByText('Vídeo salvo.')).toBeVisible({ timeout: 40_000 });
        await ateOCartao(page);
        await folha.getByRole('button', { name: 'Assistir vídeo' }).click();
        await tocandoMudo(page);
        await foto(page, nome('treinador-6-com-video'));
        await folha.getByRole('button', { name: 'Remover vídeo' }).click();
        await page.waitForTimeout(400);
        await foto(page, nome('treinador-7-remover'));
      });

      test(`treinador enviando ${largura} ${tema}`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: altura });
        const { folha } = await abrirFolha(page, { tema, respostas: { [`POST /exercicios/${ID}/video/${V2}/confirmar`]: () => new Promise<void>(() => undefined) } });
        await escolher(page, 'Enviar vídeo', CURTO);
        await expect(folha.getByText('Enviando o vídeo…')).toBeVisible({ timeout: 20_000 });
        await ateOCartao(page);
        await foto(page, nome('treinador-5-enviando'));
      });

      test(`aluno ${largura} ${tema}`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: altura });
        let como: 'ok' | 'semInternet' = 'semInternet';
        await abrirNoAluno(page, { tema, link: () => como });
        await foto(page, nome('aluno-1-treino'));
        await page.getByRole('button', { name: largura === 390 ? 'Vídeo de Remada baixa' : 'Assistir vídeo' }).click();
        await expect(page.getByText(/^Sem internet\. Este vídeo/)).toBeVisible();
        await page.waitForTimeout(400);
        await foto(page, nome('aluno-2-sem-internet'));
        como = 'ok';
        await page.getByRole('button', { name: 'Tentar de novo' }).click();
        await tocandoMudo(page);
        await foto(page, nome('aluno-3-tocando'));
      });
    }
  }
});
