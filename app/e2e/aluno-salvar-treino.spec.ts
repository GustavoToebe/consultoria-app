import { readFileSync } from 'node:fs';

import { expect, test, type Locator, type Page } from '@playwright/test';

import type { RegistroEnvio, RegistroSessaoConcluidaEnvio, SessoesConcluidasResponse } from '../src/api/tipos';
import { abrirSerie, fazerSerie, fixarHoje, sessaoComTecnicas, sessaoDeAlunoComTreino, sessaoFalsa } from './aluno';
import { ALUNO, erroApi, json, sessao, simularApi } from './api-falsa';

/**
 * "Salvar treino" (F3 de `docs/planos/execucao-e-fim-do-treino-30-11.md`): a tela cheia que o "Concluir treino" abre.
 * Treino fictício de um exercício com três séries, relógio em segunda, 19/10/2026, 12:00 (Brasília). Só dados fictícios.
 * Capturas com `E2E_CAPTURAS`: `<base>/salvar-treino-<caso>-<largura>-<tema>.png`.
 */
const EXERCICIO = '/aluno/sessao/sx/sxe1?data=2026-10-19';
const SALVAR = /\/aluno\/sessao\/sx\/salvar\?data=2026-10-19$/;
const CONCLUIDO = /\/aluno\/sessao\/sx\/concluido\?data=2026-10-19$/;
/** O endereço do "Salvar treino": sem série marcada o "Concluir treino" fica desabilitado (D1, 21/12) e só ele abre a tela vazia. */
const SALVAR_DIRETO = '/aluno/sessao/sx/salvar?data=2026-10-19';
const ROTA = '/aluno/sessoes-concluidas';
const BASE = process.env.E2E_CAPTURAS;
/** PNG de 1 × 1 px (a tela reduz e reencoda em JPEG, como a foto da atualização). */
const FOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

type Tema = 'CLARO' | 'ESCURO';

/** `recusarFoto`: o servidor recusa (422) o n-ésimo envio de foto e o início do vídeo, e a nota não sobe (fica no aparelho). */
async function abrir(page: Page, { tema = 'CLARO' as Tema, fotos = true, recusarFoto = 0, semInternet = false, sessoes = [sessaoFalsa('sx', 'Treino curto', 1, 1)] } = {}) {
  await fixarHoje(page);
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema]);
  let envios = 0;
  const recusa = erroApi(422, 'Arquivo recusado.', 'MIDIA_INVALIDA');
  const conclusoes: RegistroSessaoConcluidaEnvio[] = [];
  const series: RegistroEnvio[] = [];
  const mensagens: string[] = [];
  page.on('console', (m) => mensagens.push(m.text()));
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessoes)),
    ...(await sessao(page, ALUNO, { retornoHabilitado: true })),
    'POST /aluno/execucoes/lote': (p, route) => {
      if (semInternet) return route.abort('internetdisconnected');
      const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
      series.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    [`GET ${ROTA}`]: { corpo: { totalConcluidos: 4, sessoes: [] } satisfies SessoesConcluidasResponse },
    [`POST ${ROTA}`]: (p, route) => {
      if (semInternet) return route.abort('internetdisconnected');
      const lote = (p.corpo as { registros: RegistroSessaoConcluidaEnvio[] }).registros;
      conclusoes.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: fotos, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    'PUT /aluno/sessoes-concluidas/{sessao}/midias/{midia}': (p, route) =>
      ++envios === recusarFoto ? json(route, recusa.corpo, recusa.status) : json(route, { id: p.caminho.split('/').at(-1), tipo: 'FOTO', ordem: 1, tamanho: 900 }),
    'POST /aluno/sessoes-concluidas/{sessao}/midias/{midia}/video/iniciar': recusa,
    // Rota que o servidor ainda não tem (404): a nota fica no aparelho sem travar o resto da fila (D13).
    ...(recusarFoto ? { 'POST /aluno/notas-de-exercicio': erroApi(404, 'Não encontrado.', 'NAO_ENCONTRADO') } : {}),
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
  });
  return { ...api, conclusoes, series, mensagens };
}

const titulo = (page: Page) => page.getByRole('heading', { name: 'Salvar treino' });
const salvar = (page: Page) => page.getByRole('button', { name: 'Salvar treino', exact: true });
const campo = (page: Page, nome: string) => page.getByRole('textbox', { name: nome, exact: true });
const deslizante = (page: Page) => page.getByRole('slider', { name: /^Esforço da sessão/ });
/** Esforço pelo teclado no deslizante (toque e arraste: `salvar-treino-esforco-01-12.spec.ts`). */
const esforco = async (page: Page, n: number) => {
  await deslizante(page).press('Home');
  for (let i = 0; i < n; i++) await deslizante(page).press('ArrowRight');
  await expect(deslizante(page)).toHaveAttribute('aria-valuenow', String(n));
};
const capturar = async (page: Page, caso: string, largura: number, tema: Tema) => {
  if (BASE) await page.screenshot({ path: `${BASE}/salvar-treino-${caso}-${largura}-${tema.toLowerCase()}.png`, fullPage: true });
};
const semEstourar = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

async function escolherFoto(page: Page) {
  const seletor = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Escolher fotos' }).click();
  await (await seletor).setFiles({ name: 'foto-ficticia.png', mimeType: 'image/png', buffer: FOTO });
}

for (const largura of [390, 1280]) {
  test(`sem internet: o selo "aguardando envio" aparece no Salvar treino e no Mandou bem (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await abrir(page, { semInternet: true });
    const selo = page.getByText(/aguardando envio|salvos? no aparelho/);
    await page.goto(EXERCICIO);
    await fazerSerie(page, 1, '40', '8');
    // A fila fica no aparelho: o selo já aparece no topo do exercício, no Salvar e depois no Mandou bem.
    await expect(selo).toBeVisible({ timeout: 15_000 });
    await page.clock.setFixedTime(new Date('2026-10-19T12:40:00-03:00'));
    await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();
    await expect(page).toHaveURL(SALVAR);
    await expect(titulo(page)).toBeVisible();
    await expect(selo).toBeVisible();
    await salvar(page).click();
    await expect(page).toHaveURL(CONCLUIDO);
    await expect(page.getByRole('heading', { name: 'Mandou bem!' })).toBeVisible();
    await expect(selo).toBeVisible();
    await semEstourar(page);
  });
}

for (const [largura, tema] of [[390, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`preencher tudo e salvar com a pergunta das séries sem marcar (${largura}px, ${tema})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, { tema });
    await page.goto(EXERCICIO);
    await fazerSerie(page, 1, '20', '8');
    // Série 2 só com o peso: não se salva sozinha (28/12), a pergunta do fim cuida dela.
    await page.getByRole('textbox', { name: /^Carga da série 2, em / }).fill('42');
    // Sem cronômetro, a duração vem dos horários da primeira e da última série marcadas (12:00 e 12:40).
    await page.clock.setFixedTime(new Date('2026-10-19T12:40:00-03:00'));
    await fazerSerie(page, 3, '20', '8');
    await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();

    await expect(page).toHaveURL(SALVAR);
    await expect(titulo(page)).toBeVisible();
    await expect(salvar(page)).toBeVisible();
    // Resumo: duração estimada pelas séries, volume e séries marcadas.
    await expect(page.getByLabel('Duração: 40 minutos', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Volume: 320 kg', { exact: true })).toBeVisible();
    await expect(page.getByLabel(/^2 séries · \d+ de trabalho$/)).toBeVisible();
    await expect(page.getByLabel('Fiz em parte', { exact: true })).toHaveAttribute('aria-checked', 'true');
    // Início e duração do aparelho, com o fim estimado.
    await expect(campo(page, 'Hora do início')).toHaveValue('12:00');
    await expect(campo(page, 'Duração')).toHaveValue('40');
    await expect(page.getByText('estimada pelos horários das séries')).toBeVisible();
    await expect(page.getByText('Fim estimado: 12:40', { exact: true })).toBeVisible();
    await expect(campo(page, 'Nome do treino')).toHaveValue('Treino curto');
    await capturar(page, 'aberta', largura, tema);

    await campo(page, 'Nome do treino').fill('Treino curto pesado');
    await campo(page, 'Comentário (opcional)').fill('Comentario-ficticio do treino.');
    await expect(page.getByText('30/1.000', { exact: true })).toBeVisible();
    // Esforço: escolher, "Limpar" volta a ficar sem nota, escolher de novo.
    await esforco(page, 8);
    await page.getByRole('button', { name: 'Limpar esforço da sessão' }).click();
    await expect(deslizante(page)).toHaveAttribute('aria-valuetext', 'sem nota');
    await esforco(page, 8);

    // Mídia: foto fictícia entra; vídeo sem duração legível é recusado com a mensagem.
    await escolherFoto(page);
    await expect(page.getByLabel('1 de 4 fotos, 0 de 1 vídeo de até 30 segundos', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Foto 1' })).toBeVisible();
    const seletorDoVideo = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Escolher vídeo' }).click();
    await (await seletorDoVideo).setFiles({ name: 'video-ficticio.mp4', mimeType: 'video/mp4', buffer: Buffer.from('nao e um video') });
    await expect(page.getByText('Não deu para saber a duração do vídeo. Escolha outro.')).toBeVisible();
    await expect(page.getByLabel('1 de 4 fotos, 0 de 1 vídeo de até 30 segundos', { exact: true })).toBeVisible();
    await semEstourar(page);
    await capturar(page, 'preenchida', largura, tema);

    await salvar(page).click();
    const pergunta = page.getByRole('alertdialog', { name: 'Séries sem marcar' });
    await expect(pergunta.getByText('1 série preenchida não foi marcada. 1 tem só o peso e fica sem repetições. Marcar como feita?')).toBeVisible();
    await expect(pergunta.getByRole('button', { name: 'Salvar sem elas' })).toBeVisible();
    await capturar(page, 'pergunta-series', largura, tema);
    await pergunta.getByRole('button', { name: 'Marcar e salvar' }).click();

    await expect(page).toHaveURL(CONCLUIDO);
    await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
    expect(api.conclusoes[0]).toMatchObject({
      // Com a série 2 marcada na mesma ação são as três: o resultado sugerido conta as marcadas agora.
      sessaoUid: 'sx', data: '2026-10-19', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 2400,
      comentario: 'Comentario-ficticio do treino.', nome: 'Treino curto pesado', esforco: 8, inicioEm: '2026-10-19T15:00:00.000Z',
    });
    // A série preenchida foi marcada pela mesma gravação do ✓.
    await expect.poll(() => api.series.some((r) => r.serieUid === 'sxe1-s2' && r.concluida && r.carga === 42 && r.repeticoes === null), { timeout: 15_000 }).toBe(true);
    // A foto sobe depois de a conclusão ser aceita.
    await expect.poll(() => api.pedidos.some((p) => p.metodo === 'PUT' && /\/midias\//.test(p.caminho)), { timeout: 20_000 }).toBe(true);
    expect(api.mensagens.filter((m) => m.includes('Comentario-ficticio'))).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('sem internet: salva no aparelho, avisa que a mídia sobe depois e envia quando a conexão volta', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const api = await abrir(page);
  // Série 1 só com o peso: não se salva sozinha, mas o treino já começou no primeiro número (28/12); o "Salvar" a marca no fim.
  await page.goto(EXERCICIO);
  await page.getByRole('textbox', { name: /^Carga da série 1, em / }).fill('40');
  await page.clock.setFixedTime(new Date('2026-10-19T12:20:00-03:00'));
  await page.goto(SALVAR_DIRETO);
  await expect(titulo(page)).toBeVisible();
  // O início é o do primeiro número; a duração conta dele até agora.
  await expect(campo(page, 'Hora do início')).toHaveValue('12:00');
  await expect(campo(page, 'Duração')).toHaveValue('20');
  await escolherFoto(page);
  await page.context().setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(page.getByText('As fotos e o vídeo sobem quando houver conexão.')).toBeVisible();
  await campo(page, 'Hora do início').fill('1115');
  await expect(campo(page, 'Hora do início')).toHaveValue('11:15');
  await campo(page, 'Duração').fill('40');
  await expect(page.getByText('Fim estimado: 11:55', { exact: true })).toBeVisible();
  await capturar(page, 'offline', 390, 'CLARO');
  await salvar(page).click();
  const pergunta = page.getByRole('alertdialog', { name: 'Séries sem marcar' });
  // Sem nenhuma marcada não há "Salvar sem elas".
  await expect(pergunta.getByRole('button', { name: 'Salvar sem elas' })).toHaveCount(0);
  await pergunta.getByRole('button', { name: 'Marcar e salvar' }).click();
  await expect(page).toHaveURL(CONCLUIDO);
  expect(api.conclusoes).toEqual([]);

  await page.context().setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => api.conclusoes.length, { timeout: 30_000 }).toBeGreaterThan(0);
  expect(api.conclusoes[0]).toMatchObject({ duracaoSegundos: 2400, inicioEm: '2026-10-19T14:15:00.000Z', esforco: null, nome: null });
  await expect.poll(() => api.series.some((r) => r.serieUid === 'sxe1-s1' && r.concluida && r.carga === 40 && r.repeticoes === null), { timeout: 30_000 }).toBe(true);
  await expect.poll(() => api.pedidos.some((p) => p.metodo === 'PUT' && /\/midias\//.test(p.caminho)), { timeout: 30_000 }).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
});

test('erros por campo: hora torta, fim depois de agora; "Salvar sem elas" não marca a série', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await fazerSerie(page, 1, '40', '8');
  await page.getByRole('textbox', { name: /^Carga da série 2, em / }).fill('42');
  await page.clock.setFixedTime(new Date('2026-10-19T12:30:00-03:00'));
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();
  await expect(titulo(page)).toBeVisible();

  await campo(page, 'Hora do início').fill('25:00');
  await salvar(page).click();
  await expect(page.getByText('Informe uma hora de 00:00 a 23:59, como 18:30.')).toBeVisible();
  await expect(campo(page, 'Hora do início')).toBeFocused();
  await capturar(page, 'erro', 1280, 'CLARO');

  // 12:00 + 90 min passaria das 12:30 de agora.
  await campo(page, 'Hora do início').fill('12:00');
  await campo(page, 'Duração').fill('90');
  await salvar(page).click();
  await expect(page.getByText('Com esse início, o treino terminaria depois de agora. Ajuste o início ou a duração.')).toBeVisible();
  await expect(campo(page, 'Duração')).toBeFocused();

  await campo(page, 'Duração').fill('30');
  await salvar(page).click();
  const pergunta = page.getByRole('alertdialog', { name: 'Séries sem marcar' });
  await pergunta.getByRole('button', { name: 'Salvar sem elas' }).click();
  await expect(page).toHaveURL(CONCLUIDO);
  await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
  expect(api.series.some((r) => r.serieUid === 'sxe1-s2' && r.concluida)).toBe(false);
  expect(api.errosDaPagina).toEqual([]);
});

for (const [largura, tema] of [[390, 'ESCURO'], [1280, 'CLARO']] as const) {
  test(`rascunho volta ao reabrir; descartar pede confirmação e desmarca as séries (${largura}px, ${tema})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, { tema, fotos: false });
    await page.goto(EXERCICIO);
    await fazerSerie(page, 1, '40', '8');
    await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();
    await expect(titulo(page)).toBeVisible();
    // Fotos desligadas no servidor: o bloco de mídia some.
    await expect(page.getByRole('button', { name: 'Escolher fotos' })).toHaveCount(0);
    await campo(page, 'Comentário (opcional)').fill('Rascunho ficticio');
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/sxe1\?data=2026-10-19$/);
    await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();
    await expect(campo(page, 'Comentário (opcional)')).toHaveValue('Rascunho ficticio');

    await page.getByRole('button', { name: 'Descartar treino', exact: true }).click();
    const painel = page.getByRole('alertdialog', { name: 'Descartar treino?' });
    // Diz que TODAS as séries marcadas saem, com o número (15/12); o confirmar é de perigo.
    await expect(painel.getByText('A série marcada neste treino será apagada. Não dá para desfazer.', { exact: true })).toBeVisible();
    await capturar(page, 'descartar', largura, tema);
    await painel.getByRole('button', { name: 'Cancelar' }).click();
    await expect(painel).toHaveCount(0);
    await expect(titulo(page)).toBeVisible();

    await page.getByRole('button', { name: 'Descartar treino', exact: true }).click();
    await page.getByRole('alertdialog', { name: 'Descartar treino?' }).getByRole('button', { name: 'Descartar treino' }).click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\?data=2026-10-19$/);
    await expect.poll(() => api.series.some((r) => r.serieUid === 'sxe1-s1' && !r.concluida), { timeout: 15_000 }).toBe(true);
    expect(api.conclusoes).toEqual([]);
    await semEstourar(page);
    expect(api.errosDaPagina).toEqual([]);
  });
}

/** JPEG fictício de 480 × 640 com faixas de cor (gerado no navegador), para as miniaturas aparecerem nas capturas. */
async function jpegFicticio(page: Page, matiz: number): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const base64 = await page.evaluate((h) => {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 640;
    const x = c.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      x.fillStyle = `hsl(${h + i * 12}, 60%, ${30 + i * 5}%)`;
      x.fillRect(0, i * 80, 480, 80);
    }
    return c.toDataURL('image/jpeg', 0.8).split(',')[1]!;
  }, matiz);
  return { name: `foto-ficticia-${matiz}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}

/** Captura da vista (390 × 844) com o alvo no meio: a rolagem é de uma caixa interna, então a "página inteira" não pega o resto. */
async function vista(page: Page, alvo: Locator, caso: string, tema: Tema) {
  if (!BASE) return;
  await alvo.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${BASE}/salvar-treino-celular-${caso}-${tema.toLowerCase()}.png` });
}

/** Vídeo fictício de verdade (VP9 em MP4, 12 s), só quando a máquina fornece: o Chromium do teste não lê H.264. */
const VIDEO = process.env.E2E_VIDEO_FICTICIO;

for (const tema of ['ESCURO', 'CLARO'] as const) {
  test(`celular: vazia, preenchida com mídia, descartar, a falha da mídia uma vez só e o aviso ao sair (390px, ${tema})`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 390, height: 844 });
    const api = await abrir(page, { tema, recusarFoto: 2 });
    await page.goto(SALVAR_DIRETO);
    await expect(titulo(page)).toBeVisible();
    await vista(page, titulo(page), 'vazia-1-topo', tema);
    await vista(page, campo(page, 'Comentário (opcional)'), 'vazia-2-comentario', tema);
    await vista(page, page.getByRole('button', { name: 'Escolher fotos' }), 'vazia-3-midia', tema);
    await vista(page, page.getByRole('button', { name: 'Descartar treino', exact: true }), 'vazia-4-fim', tema);
    await titulo(page).evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();

    await page.goto(EXERCICIO);
    await fazerSerie(page, 1, '40', '8');
    await fazerSerie(page, 2, '42', '7');
    const nota = page.getByRole('textbox', { name: 'Adicione uma nota sobre este exercício' });
    await page.getByRole('button', { name: /^Adicionar nota de / }).click();
    await nota.fill('Nota ficticia do exercicio.');
    await nota.blur();
    await page.clock.setFixedTime(new Date('2026-10-19T12:48:00-03:00'));
    await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();
    await expect(titulo(page)).toBeVisible();

    await campo(page, 'Nome do treino').fill('Treino curto pesado com cadência controlada e pausa');
    await campo(page, 'Comentário (opcional)').fill(`Comentario-ficticio longo. ${'Treino bom e cansativo, mantive a tecnica. '.repeat(30)}`);
    await expect(page.getByText('1.000/1.000', { exact: true })).toBeVisible();
    await esforco(page, 8);
    const fotos = await Promise.all([20, 120, 200, 300].map((h) => jpegFicticio(page, h)));
    const seletor = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Escolher fotos' }).click();
    await (await seletor).setFiles(fotos);
    await expect(page.getByRole('img', { name: 'Foto 4' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('button', { name: 'Escolher fotos' })).toBeDisabled();
    if (VIDEO) {
      const seletorDoVideo = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Escolher vídeo' }).click();
      await (await seletorDoVideo).setFiles({ name: 'video-ficticio.mp4', mimeType: 'video/mp4', buffer: readFileSync(VIDEO) });
      await expect(page.getByLabel('4 de 4 fotos, 1 de 1 vídeo de até 30 segundos', { exact: true })).toBeVisible({ timeout: 20_000 });
    }
    await campo(page, 'Hora do início').fill('11:50');
    await campo(page, 'Duração').fill('55');
    await expect(page.getByText('Fim estimado: 12:45', { exact: true })).toBeVisible();
    await semEstourar(page);
    await vista(page, titulo(page), 'preenchida-1-topo', tema);
    await vista(page, campo(page, 'Comentário (opcional)'), 'preenchida-2-comentario', tema);
    await vista(page, page.getByRole('img', { name: 'Foto 1' }), 'preenchida-3-midia', tema);
    await vista(page, campo(page, 'Hora do início'), 'preenchida-4-inicio', tema);
    await vista(page, page.getByRole('button', { name: 'Descartar treino', exact: true }), 'preenchida-5-fim', tema);

    await page.getByRole('button', { name: 'Descartar treino', exact: true }).click();
    const painel = page.getByRole('alertdialog', { name: 'Descartar treino?' });
    await expect(painel.getByText('Todas as 2 séries marcadas neste treino serão apagadas. A nota do exercício também sai. As fotos e o vídeo escolhidos também saem. Não dá para desfazer.', { exact: true })).toBeVisible();
    if (BASE) await page.screenshot({ path: `${BASE}/salvar-treino-celular-descartar-${tema.toLowerCase()}.png` });
    await painel.getByRole('button', { name: 'Cancelar' }).click();

    await salvar(page).click();
    await expect(page).toHaveURL(CONCLUIDO);
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'PUT' && /\/midias\//.test(p.caminho)).length, { timeout: 30_000 }).toBe(4);
    // A falha aparece num ponto só da lista do dia (o "Concluir treino" do topo e do fim leem a mesma fila).
    await page.getByRole('button', { name: 'Voltar', exact: true }).click();
    const falha = page.getByText(VIDEO ? '1 foto e 1 vídeo não foram enviados.' : '1 foto não foi enviada.', { exact: true });
    await expect(falha).toHaveCount(1, { timeout: 30_000 });
    await expect(page.getByText(/não (foi|foram) enviad/)).toHaveCount(1);
    await expect(page.getByRole('button', { name: /^Remover / })).toHaveCount(VIDEO ? 2 : 1);
    await vista(page, falha, 'falha-da-midia', tema);

    // A lista do dia desenha o "Concluir treino" no topo e no fim: a falha continua num ponto só.
    await page.getByRole('button', { name: 'Lista do dia', exact: true }).click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\?data=2026-10-19$/);
    await expect(falha).toHaveCount(1, { timeout: 15_000 });
    await vista(page, falha, 'falha-da-midia-na-lista', tema);

    // "Sair" avisa da nota e da mídia que ainda não subiram (no celular a Conta abre pela foto do Início).
    await page.mouse.move(195, 420);
    await page.mouse.wheel(0, -3000);
    await page.getByRole('link', { name: 'Início', exact: true }).click();
    await page.getByRole('link', { name: 'Minha conta', exact: true }).click();
    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    const sair = page.getByRole('alertdialog');
    await expect(sair.getByText(VIDEO ? /1 nota de exercício, 1 foto e 1 vídeo ainda não enviados/ : /1 nota de exercício e 1 foto ainda não enviadas/)).toBeVisible();
    if (BASE) await page.screenshot({ path: `${BASE}/salvar-treino-celular-aviso-ao-sair-${tema.toLowerCase()}.png` });
    expect(api.mensagens.filter((m) => m.includes('Comentario-ficticio') || m.includes('Nota ficticia'))).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

const pesoDaSerie = (page: Page, n: number) => page.getByRole('textbox', { name: new RegExp(`^Carga da série ${n}, em `) });
const repsDaSerie = (page: Page, n: number) => campo(page, `Repetições da série ${n}`);
async function digitar(page: Page, n: number, carga: string, reps = '') {
  await abrirSerie(page, n);
  await pesoDaSerie(page, n).fill(carga);
  if (reps) await repsDaSerie(page, n).fill(reps);
}

for (const escolha of [null, 'Fiz em parte'] as const) {
  test(`só o peso em todas as séries e "Marcar e salvar": ${escolha ? `vale a escolha "${escolha}"` : 'o treino sai completo'}`, async ({ page }) => {
    await page.setViewportSize({ width: escolha ? 1280 : 390, height: 900 });
    const api = await abrir(page);
    await page.goto(EXERCICIO);
    for (const n of [1, 2, 3]) await digitar(page, n, '40');
    await page.clock.setFixedTime(new Date('2026-10-19T12:40:00-03:00'));
    await page.goto(SALVAR_DIRETO);
    await expect(titulo(page)).toBeVisible();
    await expect(page.getByLabel('Fiz em parte', { exact: true })).toHaveAttribute('aria-checked', 'true');
    if (escolha) await page.getByLabel(escolha, { exact: true }).click();
    await salvar(page).click();
    await page.getByRole('alertdialog', { name: 'Séries sem marcar' }).getByRole('button', { name: 'Marcar e salvar' }).click();
    await expect(page).toHaveURL(CONCLUIDO);
    await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
    expect(api.conclusoes[0]).toMatchObject({ resultado: escolha ? 'PARCIAL' : 'COMPLETA' });
    expect(api.errosDaPagina).toEqual([]);
  });
}

const invalidas = (page: Page) => page.getByRole('alertdialog', { name: 'Número inválido' });

for (const [largura, tema] of [[390, 'CLARO'], [1280, 'ESCURO']] as const) {
  test(`número inválido: o Salvar diz quais séries e deixa corrigir sem perder nada (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, { tema });
    await page.goto(EXERCICIO);
    await fazerSerie(page, 1, '40', '8');
    await digitar(page, 2, '2001', '8');
    await digitar(page, 3, '30', 'abc');
    await page.clock.setFixedTime(new Date('2026-10-19T12:40:00-03:00'));
    await page.goto(SALVAR_DIRETO);
    await salvar(page).click();
    await expect(invalidas(page)).toContainText('Exercício sxe1, série 2: A carga passa do limite de 2000 kg.');
    await expect(invalidas(page)).toContainText('Exercício sxe1, série 3: há um campo com texto que não é número.');
    await semEstourar(page);
    await capturar(page, 'numero-invalido', largura, tema);
    await invalidas(page).getByRole('button', { name: 'Voltar' }).click();
    await expect(page).toHaveURL(SALVAR);

    await salvar(page).click();
    await invalidas(page).getByRole('button', { name: 'Corrigir' }).click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/sx\/sxe1\?data=2026-10-19$/);
    // O digitado continua lá, com o motivo na própria série.
    await abrirSerie(page, 2);
    await expect(pesoDaSerie(page, 2)).toHaveValue('2001');
    await expect(page.getByText('A carga passa do limite de 2000 kg.').last()).toBeVisible();
    await expect(page.getByText('Confira o número').last()).toBeVisible();
    await capturar(page, 'numero-invalido-na-serie', largura, tema);
    await pesoDaSerie(page, 2).fill('42');
    await abrirSerie(page, 3);
    await repsDaSerie(page, 3).fill('8');

    await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();
    await expect(page.getByLabel(/^3 séries · /)).toBeVisible();
    await salvar(page).click();
    await expect(page).toHaveURL(CONCLUIDO);
    await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
    expect(api.conclusoes[0]).toMatchObject({ resultado: 'COMPLETA' });
    await expect.poll(() => ['sxe1-s2', 'sxe1-s3'].every((uid) => api.series.some((r) => r.serieUid === uid && r.concluida)), { timeout: 15_000 }).toBe(true);
    expect(api.series.some((r) => (r.carga ?? 0) > 2000)).toBe(false);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('número inválido: "Salvar sem elas" não marca a série e guarda o digitado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await fazerSerie(page, 1, '40', '8');
  await digitar(page, 2, '2001', '8');
  await page.clock.setFixedTime(new Date('2026-10-19T12:40:00-03:00'));
  await page.goto(SALVAR_DIRETO);
  await salvar(page).click();
  await invalidas(page).getByRole('button', { name: 'Salvar sem elas' }).click();
  await expect(page).toHaveURL(CONCLUIDO);
  await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
  expect(api.conclusoes[0]).toMatchObject({ resultado: 'PARCIAL' });
  expect(api.series.some((r) => r.serieUid === 'sxe1-s2')).toBe(false);
  await page.goto(EXERCICIO);
  await abrirSerie(page, 2);
  await expect(pesoDaSerie(page, 2)).toHaveValue('2001');
  expect(api.errosDaPagina).toEqual([]);
});

test('número inválido em série já feita: só dá para corrigir, e o corrigido é o que vai', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await fazerSerie(page, 1, '40', '8');
  await page.getByRole('button', { name: 'Editar série 1' }).click();
  await pesoDaSerie(page, 1).fill('2001');
  await page.clock.setFixedTime(new Date('2026-10-19T12:40:00-03:00'));
  await page.goto(SALVAR_DIRETO);
  await salvar(page).click();
  await expect(invalidas(page)).toContainText('série 1: A carga passa do limite de 2000 kg.');
  await expect(invalidas(page).getByRole('button', { name: 'Salvar sem elas' })).toHaveCount(0);
  await invalidas(page).getByRole('button', { name: 'Corrigir' }).click();
  await page.getByRole('button', { name: 'Editar série 1' }).click();
  await pesoDaSerie(page, 1).fill('42');
  await page.getByRole('button', { name: 'Salvar série 1', exact: true }).click();
  await page.getByRole('button', { name: 'Concluir treino', exact: true }).last().click();
  await salvar(page).click();
  await expect(page).toHaveURL(CONCLUIDO);
  await expect.poll(() => api.conclusoes.length, { timeout: 15_000 }).toBe(1);
  await expect.poll(() => api.series.filter((r) => r.serieUid === 'sxe1-s1').at(-1)?.carga, { timeout: 15_000 }).toBe(42);
  expect(api.errosDaPagina).toEqual([]);
});

test('número inválido sem nenhuma série marcada: o Salvar abre a pergunta, só para corrigir', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const api = await abrir(page);
  await page.goto(EXERCICIO);
  await digitar(page, 1, '2001', '8');
  await page.clock.setFixedTime(new Date('2026-10-19T12:40:00-03:00'));
  await page.goto(SALVAR_DIRETO);
  await salvar(page).click();
  await expect(invalidas(page)).toContainText('série 1: A carga passa do limite de 2000 kg.');
  await expect(invalidas(page).getByRole('button', { name: 'Salvar sem elas' })).toHaveCount(0);
  await expect(invalidas(page).getByRole('button', { name: 'Corrigir' })).toBeVisible();
  expect(api.conclusoes).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});

test('etapa acima do limite: o ✓ da etapa trava e diz o motivo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const api = await abrir(page, { sessoes: sessaoComTecnicas() });
  await page.goto('/aluno/sessao/tecnicas/exemplo?data=2026-10-19');
  await abrirSerie(page, 3);
  await page.getByRole('textbox', { name: 'Repetições feitas, bloco 1 da série 3' }).fill('600');
  await expect(page.getByText('Use até 500 repetições.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /corrija o número antes de marcar/ })).toBeDisabled();
  expect(api.series).toEqual([]);
  expect(api.errosDaPagina).toEqual([]);
});
