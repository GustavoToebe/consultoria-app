import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { abrirSerie, sessaoComCardio, sessaoDeAlunoComTreino } from './aluno';
import { ALUNO, json, simularApi } from './api-falsa';
import type { Cardio, RegistroEnvio, Sessao } from '../src/api/tipos';

/**
 * Cardio no app do aluno (pedido 27, passo P3 de docs/planos/cardio-e-hiit.md): o timer do intervalado conta cada fase
 * em tela cheia, pelo relógio de parede ("Intervalo 3 de 10", pausar, pular) e marca o bloco como feito no fim pelo mesmo registro do ✓; o
 * pacote com as chaves novas é aceito pelo aparelho (D16); o bloco novo mostra o protocolo no cabeçalho e a prévia do
 * treinador. Relógio falso do Playwright, com o `Date.now` andando (o `fixarHoje` congelaria o timer); dados fictícios.
 */
const PASTA = process.env.E2E_CAPTURAS ?? 'test-results/capturas-cardio-aluno';
const CAMINHO = '/aluno/sessao/cardio/esteira?data=2026-10-19';

/**
 * Intervalado de antes (sem `modo`): o timer vale para ele e ele chega inteiro à tela hoje. O bloco novo (SIT, com
 * `modo`, `protocolo`, aquecimento…) só chega inteiro à tela quando `normalizarTreino` (dominio/editorTreino.ts,
 * `copiarCardio`) copiar as chaves novas (passo P2, aceite comum do plano); por isso o teste do protocolo fica à parte.
 */
const INTERVALADO_ANTIGO: Cardio = { duracaoMin: null, distanciaKm: null, ritmo: null, zona: 5, intervalos: { trabalhoSeg: 30, descansoSeg: 30, voltas: 10 } };
const SIT: Cardio = {
  modo: 'INTERVALADO', protocolo: 'SIT', duracaoMin: null, distanciaKm: null, ritmo: null, zona: null, esforcoMaximo: true,
  aquecimentoSeg: 240, desaquecimentoSeg: 180, recuperacaoTipo: 'PASSIVA', intervalos: { trabalhoSeg: 30, descansoSeg: 180, voltas: 6 },
};

/** A esteira de `sessaoComCardio` com três blocos: o intervalado de antes, o SIT novo e o contínuo de antes. */
function sessaoComHiit(): Sessao[] {
  const [sessao] = sessaoComCardio();
  const esteira = sessao.exercicios[1];
  const [s1, s2] = esteira.series;
  esteira.series = [
    { ...s1, uid: 'esteira-intervalado', cardio: INTERVALADO_ANTIGO },
    { ...s1, uid: 'esteira-sit', cardio: SIT },
    { ...s2, uid: 'esteira-continuo' },
  ];
  return [sessao];
}

async function abrir(page: Page, tema: 'CLARO' | 'ESCURO') {
  await page.clock.install({ time: new Date('2026-10-19T12:00:00-03:00') });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);
  const enviados: RegistroEnvio[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessaoComHiit())),
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
      enviados.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
  });
  await page.goto(CAMINHO);
  return { ...api, enviados };
}

async function capturar(page: Page, nome: string) {
  mkdirSync(PASTA, { recursive: true });
  await page.screenshot({ path: `${PASTA}/${nome}.png`, fullPage: true });
}

const fase = (page: Page) => page.getByTestId('fase-do-cardio');
const botao = (page: Page, nome: string) => page.getByRole('button', { name: nome, exact: true });
const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const largura of [390, 1280]) {
  test(`aluno: o timer do intervalado conta as fases, pausa, pula e marca o bloco no fim (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, 'CLARO');
    await expect(page.getByText('Bloco 1 · Intervalado', { exact: true })).toBeVisible();
    await expect(page.getByText('Cardio · 3 blocos', { exact: true })).toBeVisible();
    await expect(page.getByText('Blocos 0 de 3 feitos', { exact: true })).toBeVisible();
    // Sanfona (15/12): só o bloco aberto (o 1) tem o Começar; os outros são linhas fechadas.
    await expect(page.getByRole('button', { name: /^Começar cardio do bloco/ })).toHaveCount(1);
    // O contínuo de antes (sem modo), aberto, segue com as linhas de sempre; começar abre o cronômetro dele.
    await expect(page.getByText('Bloco 3 · Contínuo', { exact: true })).toBeVisible();
    await abrirSerie(page, 3, 'Bloco');
    await expect(page.getByText('Duração: 10 min', { exact: true }).first()).toBeVisible();
    await expect(botao(page, 'Começar cardio do bloco 3')).toBeVisible();
    await abrirSerie(page, 1, 'Bloco');
    expect(await semRolagemDeLado(page)).toBe(true);
    await capturar(page, `cardio-blocos-claro-${largura}`);

    // Relógio parado antes de iniciar: com o tempo correndo, a captura e a carga do worker gastam segundos reais entre as
    // conferências e o timer mostra "0:19" onde se espera "0:20" (falha de 30/11). Parado, só o fastForward move o tempo.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await botao(page, 'Começar cardio do bloco 1').click();
    const janela = page.getByTestId('janela-do-cardio');
    await expect(fase(page).getByText('Tiro', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Intervalo 1 de 10', exact: true })).toBeVisible();
    await expect(fase(page).getByRole('timer')).toHaveText('30');
    // 2 min no relógio de parede sem tique no meio (aba escondida): 2 intervalos de 1 min, e o timer acerta a fase.
    await page.clock.fastForward('02:00');
    await expect(page.getByRole('heading', { name: 'Intervalo 3 de 10', exact: true })).toBeVisible();
    await expect(fase(page).getByText('Tiro', { exact: true })).toBeVisible();
    await expect(fase(page).getByText('Zona 5', { exact: true })).toBeVisible();
    await expect(fase(page).getByRole('timer')).toHaveText('30');
    await expect(janela.getByText('Depois', { exact: true })).toBeVisible();
    await expect(janela.getByText('Recuperação', { exact: true })).toBeVisible();
    await expect(janela.getByText('de 30 segundos', { exact: true })).toBeVisible();
    expect(await semRolagemDeLado(page)).toBe(true);
    await capturar(page, `cardio-timer-estimulo-claro-${largura}`);

    // Pausado, o tempo não anda; retomar continua de onde parou.
    await page.clock.fastForward('00:10');
    await expect(fase(page).getByRole('timer')).toHaveText('20');
    await botao(page, 'Pausar cardio').click();
    await page.clock.fastForward('02:00');
    await expect(fase(page).getByRole('timer')).toHaveText('20');
    await expect(fase(page).getByText('Pausado', { exact: true })).toBeVisible();
    await capturar(page, `cardio-timer-pausado-claro-${largura}`);
    await botao(page, 'Retomar cardio').click();
    await botao(page, 'Pular fase').click();
    await expect(fase(page).getByText('Recuperação', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Intervalo 3 de 10', exact: true })).toBeVisible();

    // No fim, o bloco é marcado como feito pelo mesmo registro do ✓ (carga e repetições nulas), uma vez.
    expect(api.enviados).toEqual([]);
    await page.clock.fastForward('20:00');
    // O envio do registro espera um timer do app (`ESPERA_APOS_GRAVAR_MS`): com o relógio parado ele nunca dispara.
    await page.clock.resume();
    await expect.poll(() => api.enviados.filter((r) => r.serieUid === 'esteira-intervalado').length).toBe(1);
    expect(api.enviados[0]).toMatchObject({ serieUid: 'esteira-intervalado', exercicioUid: 'esteira', carga: null, repeticoes: null, concluida: true });
    // O fim abre o "Como foi?" com o tempo feito; fechar sem salvar deixa o tempo guardado e o ✓ do bloco.
    await expect(page.getByRole('heading', { name: 'Como foi?', level: 1 })).toBeVisible();
    await botao(page, 'Fechar').click();
    // Com um bloco novo (com modo) o exercício conta em blocos: o ✓ é do bloco.
    await expect(page.getByRole('checkbox', { name: 'Marcar bloco 1 como feito', exact: true })).toBeChecked();
    await expect(page.getByText('Blocos 1 de 3 feitos', { exact: true })).toBeVisible();
    await expect(page.getByRole('timer')).toHaveCount(0);
    await capturar(page, `cardio-bloco-feito-claro-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`aluno: timer do intervalado no tema escuro (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, 'ESCURO');
    await expect(page.getByText('Bloco 1 · Intervalado', { exact: true })).toBeVisible();
    await capturar(page, `cardio-blocos-escuro-${largura}`);
    // Relógio parado antes de iniciar (ver o primeiro teste): o tempo só anda pelo fastForward.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await botao(page, 'Começar cardio do bloco 1').click();
    // 2 intervalos (2 min) + o 3º tiro (30 s) + 10 s da recuperação do intervalo 3.
    await page.clock.fastForward('02:40');
    const janela = page.getByTestId('janela-do-cardio');
    await expect(fase(page).getByText('Recuperação', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Intervalo 3 de 10', exact: true })).toBeVisible();
    await expect(fase(page).getByRole('timer')).toHaveText('20');
    await expect(janela.getByText('Tiro', { exact: true })).toBeVisible();
    expect(await semRolagemDeLado(page)).toBe(true);
    await capturar(page, `cardio-timer-recuperacao-escuro-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}

test('aluno: o pacote com o cardio intervalado novo é aceito pelo aparelho e lido de novo (D16)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const api = await abrir(page, 'CLARO');
  await expect(page.getByText('Bloco 3 · Contínuo', { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate((id) => localStorage.getItem(`treinos:${id}:pacote`), ALUNO.id)).toContain('"protocolo":"SIT"');
  // Recarregar lê o pacote salvo (`lerPacote` → `pacoteNoFormatoAtual`): fora do formato ele seria apagado e marcado recusado.
  await page.reload();
  await expect(page.getByText('Bloco 3 · Contínuo', { exact: true })).toBeVisible();
  expect(await page.evaluate((id) => localStorage.getItem(`treinos:${id}:pacoteRecusado`), ALUNO.id)).toBeNull();
  expect(await page.evaluate((id) => localStorage.getItem(`treinos:${id}:pacote`), ALUNO.id)).toContain('"aquecimentoSeg":240');
  expect(api.errosDaPagina).toEqual([]);
  expect(api.naoTratadas).toEqual([]);
});

for (const largura of [390, 1280]) {
  // Depende de `copiarCardio` (dominio/editorTreino.ts, passo P2) levar as chaves novas: hoje `normalizarTreino` as tira.
  test(`aluno: bloco novo mostra o protocolo e a prévia do treinador, com o timer do SIT (${largura}px) [depende do P2]`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const api = await abrir(page, 'ESCURO');
    await expect(page.getByText('Bloco 2 · SIT', { exact: true })).toBeVisible();
    // Sanfona (15/12): com o bloco 1 pendente o 2 é uma linha fechada; aberto, mostra o protocolo e o timer.
    await abrirSerie(page, 2, 'Bloco');
    await expect(page.getByText('6 × 30 s all-out / 3 min (passiva) · ~25 min', { exact: true })).toBeVisible();
    await expect(page.getByText('Aquecimento 4 min · Desaquecimento 3 min', { exact: true })).toBeVisible();
    await capturar(page, `cardio-sit-escuro-${largura}`);
    // Relógio parado: com o tempo correndo, o laço de tempo real do relógio falso pode voltar o Date.now depois de um
    // fastForward e congelar o timer (falha intermitente de 30/11 sob 8 workers; trace: tela parada em "2:00" por 10 s).
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await botao(page, 'Começar cardio do bloco 2').click();
    // 4 min de aquecimento + o 1º tiro (30 s) + 1 min da recuperação passiva da volta 1.
    await page.clock.fastForward('05:30');
    await expect(fase(page).getByText('Recuperação passiva', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Intervalo 1 de 6', exact: true })).toBeVisible();
    await expect(fase(page).getByRole('timer')).toHaveText('2:00');
    await page.clock.fastForward('02:00');
    await expect(fase(page).getByText('All-out', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Intervalo 2 de 6', exact: true })).toBeVisible();
    await capturar(page, `cardio-sit-timer-escuro-${largura}`);
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });
}
