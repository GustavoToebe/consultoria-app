import { expect, test, type Page } from '@playwright/test';

import type { MensagemDaConversa } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ANA, BRUNO, PERMISSOES_DAS_MENSAGENS, servidorDeConversas } from './sem-faixa-vazia/dados-b/mensagens';

/**
 * Mensagem de voz (Mensagens, T-003): gravar, ouvir, descartar e enviar, com o microfone de mentira do Chromium. O arquivo que sai é
 * conferido: Ogg com OPUS de um canal. API e bucket simulados, só dados fictícios. `E2E_CAPTURAS=<pasta>` grava as capturas.
 */
test.use({
  contextOptions: { reducedMotion: 'reduce' },
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
    ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
  },
});

const BUCKET = 'https://bucket.exemplo.invalid';
const MENSAGEM = 'e0000000-0000-4000-8000-000000000900';
const INICIAR = `/whatsapp/conversas/${ANA.id}/midias`;

const foto = async (page: Page, nome: string) => {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/voz-${nome}.png` });
};
const painel = (page: Page) => page.getByRole('group', { name: 'Mensagem de voz' });
const microfone = (page: Page) => page.getByRole('button', { name: 'Gravar áudio' });
const botao = (page: Page, nome: string) => painel(page).getByRole('button', { name: nome });
/** Quantas trilhas de microfone seguem abertas. */
const abertas = (page: Page) => page.evaluate(() => (window as unknown as { trilhas: MediaStreamTrack[] }).trilhas.filter((t) => t.readyState === 'live').length);

interface Opcoes { largura?: number; tema?: 'CLARO' | 'ESCURO'; rotas?: RespostasApi; antes?: () => void }
async function abrirAna(page: Page, { largura = 1280, tema, rotas, antes }: Opcoes = {}) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 800 });
  await fixarHoje(page);
  if (tema) await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  await page.addInitScript(() => {
    const w = window as unknown as { trilhas: MediaStreamTrack[] };
    w.trilhas = [];
    const pedir = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (o) => { const s = await pedir(o); w.trilhas.push(...s.getTracks()); return s; };
  });
  if (antes) await page.addInitScript(antes);
  const subidos: Buffer[] = [];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, ...PERMISSOES_DAS_MENSAGENS], whatsappConversasHabilitado: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...servidorDeConversas().rotas,
    [`POST ${INICIAR}`]: { corpo: { mensagemId: MENSAGEM, urlDeEnvio: `${BUCKET}/envio` } },
    [`POST ${INICIAR}/${MENSAGEM}/concluir`]: (_p, route) => json(route, {
      id: MENSAGEM, idDoAparelho: null, origem: 'APP', tipo: 'AUDIO', situacao: 'ENVIANDO', motivo: null, texto: null, autorId: TREINADOR.id, autorNome: 'Treinadora Teste', respondeA: null,
      importada: false, enviadaEm: '2026-10-19T15:00:01Z', editadaEm: null, apagadaEm: null, midia: { conversaId: ANA.id, tipoMime: 'audio/ogg', bytes: 9000, nome: null, pronta: true },
    } satisfies MensagemDaConversa),
    ...rotas,
  });
  // Depois do `simularApi`, que aborta todo host de fora: no Playwright o último `route` vence.
  await page.route(`${BUCKET}/**`, (route) => {
    if (route.request().method() === 'PUT') subidos.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'PUT', 'access-control-allow-headers': '*' } });
  });
  await page.goto('/treinador/mensagens');
  await page.getByRole('list', { name: 'Conversas' }).getByRole('button', { name: /^Ana Fictícia/ }).click();
  await expect(page.getByTestId('mensagens-da-conversa')).toBeVisible();
  return { api, subidos };
}
async function gravarUmPouco(page: Page) {
  await microfone(page).click();
  await expect(painel(page).getByText('Gravando')).toBeVisible();
  await expect(painel(page).getByText('0:02 de 4:00')).toBeVisible();
  await botao(page, 'Parar e ouvir').click();
  await expect(painel(page).getByText('Áudio gravado')).toBeVisible();
}

for (const [largura, tema] of [[390, 'CLARO'], [390, 'ESCURO'], [1280, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`${largura} px (${tema}): grava, ouve e envia em Ogg com OPUS de um canal`, async ({ page }) => {
    const { api, subidos } = await abrirAna(page, { largura, tema });
    await expect(microfone(page)).toBeVisible();
    await foto(page, `campo-${largura}-${tema}`);
    await microfone(page).click();
    await expect(painel(page).getByText('0:02 de 4:00')).toBeVisible();
    expect(await abertas(page)).toBe(1);
    await foto(page, `gravando-${largura}-${tema}`);
    await botao(page, 'Parar e ouvir').click();
    await expect(painel(page).getByText('Áudio gravado')).toBeVisible();
    expect(await abertas(page)).toBe(0);

    await botao(page, 'Ouvir a gravação').click();
    await expect(botao(page, 'Pausar')).toBeVisible();
    await expect(botao(page, 'Ouvir a gravação')).toBeVisible();
    await expect(page.getByText('não conseguiu tocar')).toHaveCount(0);
    await foto(page, `pronta-${largura}-${tema}`);

    await botao(page, 'Enviar áudio').click();
    await expect(page.getByRole('textbox', { name: 'Mensagem para Ana Fictícia' })).toBeVisible();
    await expect(page.getByTestId('mensagens-da-conversa').getByRole('button', { name: 'Ouvir áudio' })).toBeInViewport();
    await foto(page, `enviada-${largura}-${tema}`);

    expect(subidos).toHaveLength(1);
    const cabecalho = 27 + subidos[0][26];
    expect(subidos[0].toString('latin1', 0, 4)).toBe('OggS');
    expect(subidos[0].toString('latin1', cabecalho, cabecalho + 8)).toBe('OpusHead');
    expect(subidos[0][cabecalho + 9]).toBe(1);
    expect(api.pedidos.find((p) => p.metodo === 'POST' && p.caminho === INICIAR)?.corpo)
      .toEqual({ idDoAparelho: expect.stringMatching(/^[0-9a-f-]{36}$/), tipoMime: 'audio/ogg', bytes: subidos[0].length, nome: 'mensagem-de-voz.ogg' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`${largura} px (${tema}): o envio falha, a gravação fica e a nova tentativa usa o mesmo id`, async ({ page }) => {
    let vezes = 0;
    const { api, subidos } = await abrirAna(page, {
      largura, tema, rotas: {
        [`POST ${INICIAR}`]: (_p, route) => (vezes++ ? json(route, { mensagemId: MENSAGEM, urlDeEnvio: `${BUCKET}/envio` })
          : json(route, erroApi(503, 'O envio de arquivos não está disponível no momento.', 'WHATSAPP_MIDIA_INDISPONIVEL').corpo, 503)),
      },
    });
    await gravarUmPouco(page);
    await botao(page, 'Enviar áudio').click();
    await expect(painel(page).getByText('O envio de arquivos não está disponível no momento.')).toBeVisible();
    await foto(page, `erro-${largura}-${tema}`);
    await botao(page, 'Tentar de novo').click();
    await expect(painel(page)).toHaveCount(0);
    expect(subidos).toHaveLength(1);
    const ids = api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho === INICIAR).map((p) => (p.corpo as { idDoAparelho: string }).idDoAparelho);
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
  });
}

test('descartar solta o microfone, e dá para desfazer', async ({ page }) => {
  const { api } = await abrirAna(page);
  await microfone(page).click();
  await expect(painel(page).getByText('0:02 de 4:00')).toBeVisible();
  await botao(page, 'Descartar').click();
  await expect(painel(page)).toHaveCount(0);
  expect(await abertas(page)).toBe(0);
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(painel(page).getByText('Áudio gravado')).toBeVisible();
  await botao(page, 'Descartar').click();
  await expect(microfone(page)).toBeVisible();
  expect(api.pedidos.filter((p) => p.caminho.includes('/midias'))).toEqual([]);
});

test('fechar a conversa gravando solta o microfone e guarda o que foi gravado', async ({ page }) => {
  await abrirAna(page, { largura: 390 });
  await microfone(page).click();
  await expect(painel(page).getByText('0:02 de 4:00')).toBeVisible();
  await page.goBack();
  await expect(painel(page)).toHaveCount(0);
  await expect.poll(() => abertas(page)).toBe(0);
  await page.getByRole('list', { name: 'Conversas' }).getByRole('button', { name: /^Ana Fictícia/ }).click();
  await expect(painel(page).getByText('Áudio gravado')).toBeVisible();
});

test('microfone bloqueado, sem microfone e navegador sem OPUS: o texto explica e dá para escrever', async ({ page }) => {
  await abrirAna(page, { largura: 390, antes: () => {
    const w = window as unknown as { erroDoMicrofone: string };
    w.erroDoMicrofone = 'NotAllowedError';
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('ficticio', w.erroDoMicrofone));
  } });
  const campo = page.getByRole('textbox', { name: 'Mensagem para Ana Fictícia' });
  await microfone(page).click();
  await expect(page.getByText('O microfone está bloqueado para este site.')).toBeVisible();
  await expect(campo).toBeVisible();
  await foto(page, 'bloqueado-390');
  await page.evaluate(() => { (window as unknown as { erroDoMicrofone: string }).erroDoMicrofone = 'NotFoundError'; });
  await microfone(page).click();
  await expect(page.getByText('Nenhum microfone encontrado.')).toBeVisible();
  await page.evaluate(() => { MediaRecorder.isTypeSupported = () => false; });
  await microfone(page).click();
  await expect(page.getByText('Este navegador não grava áudio no formato do WhatsApp.')).toBeVisible();
  await campo.fill('Escrevendo mesmo assim');
  await expect(page.getByRole('button', { name: 'Enviar', exact: true })).toBeEnabled();
});

test('passadas as 24 horas não há microfone; se vencem na hora do envio, a gravação fica guardada', async ({ page }) => {
  await abrirAna(page, { rotas: { [`POST ${INICIAR}`]: erroApi(409, 'Passaram 24 horas da última mensagem desta pessoa.', 'WHATSAPP_FORA_DA_JANELA') } });
  await gravarUmPouco(page);
  await botao(page, 'Enviar áudio').click();
  await expect(page.getByText('O áudio que você gravou fica guardado aqui')).toBeVisible();
  await expect(microfone(page)).toHaveCount(0);
  await foto(page, 'vencida-1280');
  await page.getByRole('list', { name: 'Conversas' }).getByRole('button', { name: new RegExp(`^${BRUNO.nome}`) }).click();
  await expect(page.getByText('Passaram 24 horas da última mensagem desta pessoa.')).toBeVisible();
  await expect(microfone(page)).toHaveCount(0);
});
