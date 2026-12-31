import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { MidiaDaSessao } from '../src/api/tipos';
import { fazerSerie, fixarHoje, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, erroApi, json, sessao, simularApi } from './api-falsa';

/**
 * O aluno apaga a foto ou o vídeo do próprio treino já salvo, na tela "Mandou bem!" (o "Ver resumo"). API simulada e só
 * dados fictícios; relógio em segunda, 19/10/2026. Capturas só com `E2E_CAPTURAS=<pasta fora do git>`.
 */
const CONCLUIDO = '/aluno/sessao/sx/concluido?data=2026-10-19';
const SESSAO = 'c0000000-0000-4000-8000-0000000000f1';
const FOTO = 'm0000000-0000-4000-8000-0000000000f1';
const VIDEO = 'm0000000-0000-4000-8000-0000000000f2';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const DOS_MIDIAS: MidiaDaSessao[] = [
  { id: FOTO, tipo: 'FOTO', ordem: 0, tamanho: 900 },
  { id: VIDEO, tipo: 'VIDEO', ordem: 1, tamanho: 5000, duracaoSegundos: 12 },
];

/** `falhas`: quantos apagamentos respondem 500 antes de o servidor aceitar. `demora`: segura a resposta do DELETE. */
async function abrir(page: Page, { largura = 390, falhas = 0, demora = 0 } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'CLARO' })), ALUNO.id);
  let midias = [...DOS_MIDIAS];
  let restantes = falhas;
  const apagados: string[] = [];
  const base = await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Treino curto', 1, 1)]);
  const api = await simularApi(page, {
    ...base,
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'GET /aluno/sessoes-concluidas': (_p, route) => json(route, {
      totalConcluidos: 1,
      sessoes: [{ id: SESSAO, planoVersaoId: 't0000000-0000-4000-8000-000000000002', sessaoUid: 'sx', data: '2026-10-19', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 1800, comentario: null, midias: midias.length }],
    }),
    'GET /aluno/sessoes-concluidas/{s}/midias': (_p, route) => json(route, { midias }),
    'GET /aluno/sessoes-concluidas/{s}/midias/{m}/arquivo': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    'DELETE /aluno/sessoes-concluidas/{s}/midias/{m}': async (p, route) => {
      apagados.push(p.caminho.split('/').at(-1)!);
      if (demora) await new Promise((ok) => setTimeout(ok, demora));
      if (restantes-- > 0) {
        const falha = erroApi(500, 'Falhou.', 'ERRO_INTERNO');
        return json(route, falha.corpo, falha.status);
      }
      midias = midias.filter((m) => m.id !== apagados.at(-1));
      return route.fulfill({ status: 204 });
    },
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
  });
  await page.goto(CONCLUIDO);
  await expect(page.getByRole('heading', { name: 'Fotos e vídeo enviados' })).toBeVisible();
  return { ...api, apagados };
}

const botao = (page: Page, nome: string) => page.getByRole('button', { name: `Apagar ${nome}`, exact: true });
const painel = (page: Page, nome: string) => page.getByRole('alertdialog', { name: `Apagar ${nome}?` });
const comFoto = (page: Page) => page.getByRole('tab', { name: /: Com foto$/ });
async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(pasta, `apagar-midia-${nome}.png`) });
}
/** O `NetInfo` na web ouve `navigator.connection` quando existe, e o Chromium do teste nem sempre avisa sozinho na volta. */
async function rede(page: Page, ligada: boolean) {
  await page.context().setOffline(!ligada);
  await page.evaluate((evento) => {
    window.dispatchEvent(new Event(evento));
    (navigator as { connection?: EventTarget }).connection?.dispatchEvent(new Event('change'));
  }, ligada ? 'online' : 'offline');
}
const semEstourar = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

for (const largura of [390, 1366]) {
  test(`apaga a foto e o vídeo, um por vez, com confirmação (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, { largura, demora: 500 });
    await expect(comFoto(page)).toHaveCount(1);
    await botao(page, 'foto 1').scrollIntoViewIfNeeded();
    await capturar(page, `lista-${largura}`);
    await semEstourar(page);

    // Cancelar não apaga nada.
    await botao(page, 'foto 1').click();
    await expect(painel(page, 'foto 1')).toContainText('Se você publicou uma cópia na comunidade, ela continua lá.');
    await capturar(page, `confirmar-${largura}`);
    await painel(page, 'foto 1').getByRole('button', { name: 'Cancelar' }).click();
    expect(api.apagados).toEqual([]);

    // Toque duplo no confirmar manda um apagamento só.
    await botao(page, 'foto 1').click();
    await painel(page, 'foto 1').getByRole('button', { name: 'Apagar', exact: true }).dblclick();
    await expect(botao(page, 'foto 1')).toHaveCount(0);
    expect(api.apagados).toEqual([FOTO]);
    // A foto apagada sai também do cartão de compartilhar.
    await expect(comFoto(page)).toHaveCount(0);

    await botao(page, 'vídeo').click();
    await painel(page, 'vídeo').getByRole('button', { name: 'Apagar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Fotos e vídeo enviados' })).toHaveCount(0);
    expect(api.apagados).toEqual([FOTO, VIDEO]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('a foto ajustada no cartão sai junto quando a do treino é apagada', async ({ page }) => {
  const api = await abrir(page);
  await page.getByRole('button', { name: 'Ajustar a foto do cartão' }).click();
  const folha = page.getByRole('dialog', { name: 'Ajustar foto' });
  await folha.getByRole('button', { name: 'Girar à direita' }).click();
  await folha.getByRole('button', { name: 'Usar foto' }).click();
  await expect(folha).toHaveCount(0);
  await expect(comFoto(page)).toHaveCount(1);

  await botao(page, 'foto 1').click();
  await painel(page, 'foto 1').getByRole('button', { name: 'Apagar', exact: true }).click();
  await expect(botao(page, 'foto 1')).toHaveCount(0);
  await expect(comFoto(page)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});

// O caminho do dia a dia: salva com a foto, ela sobe e o apagar aparece na própria tela, sem a contagem do servidor ainda.
test('logo depois de salvar: a foto sobe, aparece sem recarregar e é apagada pelo mesmo id', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await fixarHoje(page);
  const aceitar = (p: { corpo: unknown }) => ({ resultados: (p.corpo as { registros: { id: string }[] }).registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
  let midias: MidiaDaSessao[] = [];
  let enviada = '';
  const apagados: string[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, [sessaoFalsa('sx', 'Treino curto', 1, 1)])),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'POST /aluno/execucoes/lote': (p, route) => json(route, aceitar(p)),
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
    'POST /aluno/sessoes-concluidas': (p, route) => json(route, aceitar(p)),
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: true, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    'PUT /aluno/sessoes-concluidas/{s}/midias/{m}': (p, route) => {
      enviada = p.caminho.split('/').at(-1)!;
      midias = [{ id: enviada, tipo: 'FOTO', ordem: 0, tamanho: 900 }];
      return json(route, midias[0]);
    },
    'GET /aluno/sessoes-concluidas/{s}/midias': (_p, route) => json(route, { midias }),
    'GET /aluno/sessoes-concluidas/{s}/midias/{m}/arquivo': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    'DELETE /aluno/sessoes-concluidas/{s}/midias/{m}': (p, route) => {
      apagados.push(p.caminho.split('/').at(-1)!);
      midias = [];
      return route.fulfill({ status: 204 });
    },
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
  });
  await page.goto('/aluno/sessao/sx/sxe1?data=2026-10-19');
  await fazerSerie(page, 1, '40', '8');
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();
  const seletor = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Galeria: escolher fotos' }).click();
  await (await seletor).setFiles({ name: 'foto-ficticia.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByRole('button', { name: 'Tirar foto 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Salvar treino', exact: true }).click();

  await expect(botao(page, 'foto 1')).toBeVisible({ timeout: 30_000 });
  await botao(page, 'foto 1').click();
  await painel(page, 'foto 1').getByRole('button', { name: 'Apagar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Fotos e vídeo enviados' })).toHaveCount(0);
  await expect(comFoto(page)).toHaveCount(0);
  expect(enviada).not.toBe('');
  expect(apagados).toEqual([enviada]);
  expect(api.errosDaPagina).toEqual([]);
});

test('o servidor falha: o item continua, a mensagem aparece no painel e repetir apaga', async ({ page }) => {
  const api = await abrir(page, { falhas: 1 });
  await botao(page, 'vídeo').click();
  const confirmar = painel(page, 'vídeo').getByRole('button', { name: 'Apagar', exact: true });
  await confirmar.click();
  await expect(painel(page, 'vídeo').getByText('Falhou.')).toBeVisible();
  await capturar(page, 'falha-390');
  await confirmar.click();
  await expect(painel(page, 'vídeo')).toHaveCount(0);
  await expect(botao(page, 'vídeo')).toHaveCount(0);
  await expect(botao(page, 'foto 1')).toBeVisible();
  expect(api.apagados).toEqual([VIDEO, VIDEO]);
});

test('sem internet: não apaga nem enfileira, e diz que precisa de conexão', async ({ page }) => {
  const api = await abrir(page);
  await expect(botao(page, 'foto 1')).toBeEnabled();
  await rede(page, false);
  await expect(page.getByText('Para apagar, conecte à internet.')).toBeVisible();
  await expect(botao(page, 'foto 1')).toBeDisabled();
  await expect(botao(page, 'vídeo')).toBeDisabled();
  await botao(page, 'vídeo').scrollIntoViewIfNeeded();
  await capturar(page, 'sem-internet-390');
  await rede(page, true);
  await expect(botao(page, 'foto 1')).toBeEnabled();
  expect(api.apagados).toEqual([]);
});
