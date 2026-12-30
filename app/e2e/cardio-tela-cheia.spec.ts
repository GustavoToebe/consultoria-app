import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, RegistroCardio, RegistroEnvio, Sessao, VersaoDetalhe } from '../src/api/tipos';
import { fixarHoje, sessaoComCardio, sessaoDeAlunoComTreino, sessaoFalsa, SESSOES_COM_DIAS } from './aluno';
import { ALUNO, json, simularApi, type RespostasApi } from './api-falsa';

/**
 * Cardio do aluno em tela cheia (docs/planos/cardio-tela-cheia.md): a casa, a escolha com meta, o cronômetro que sobrevive a sair,
 * o intervalado interrompido, o "Salvou" (recorde, primeiro, sem internet) e o topo da aba Treino. Dados fictícios.
 * `E2E_CAPTURAS=<pasta>` grava as capturas.
 */
const HOJE = '2026-10-19';
let proximo = 0;
const cardio = (extra: Partial<RegistroCardio>): RegistroCardio => ({
  id: `c0000000-0000-4000-8000-${String(++proximo).padStart(12, '0')}`, data: HOJE, tipo: 'ESTEIRA', planoVersaoId: null, sessaoUid: null, exercicioUid: null, serieUid: null,
  exercicioId: null, duracaoSeg: 1680, distanciaM: 4200, inclinacao: null, nivel: null, andares: null, batimentoMedio: null, calorias: null, esforco: null, removido: false,
  alteradoNoAparelhoEm: '2026-10-19T12:00:00.000Z', ...extra,
});

async function abrir(page: Page, caminho: string, { largura = 390, altura = 844, cardios = [], sessoes = SESSOES_COM_DIAS, tema = 'CLARO', relogio = false, extras = {} }: {
  largura?: number; altura?: number; cardios?: RegistroCardio[]; sessoes?: Sessao[] | null; tema?: string; relogio?: boolean; extras?: RespostasApi;
} = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  if (relogio) await page.clock.install({ time: new Date('2026-10-19T12:00:00-03:00') });
  else await fixarHoje(page);
  await page.addInitScript(([id, t]) => { if (!localStorage.getItem(`treinos:${id}:preferencias`)) localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })); }, [ALUNO.id, tema] as const);
  const enviados: RegistroCardio[] = [];
  const series: RegistroEnvio[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, sessoes)),
    'GET /aluno/cardios': { corpo: cardios },
    'POST /aluno/cardios': (p, route) => {
      const lote = (p.corpo as { registros: RegistroCardio[] }).registros;
      enviados.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
      series.push(...lote);
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    ...extras,
  });
  await page.goto(caminho);
  return { ...api, enviados, series };
}

const janela = (page: Page) => page.getByTestId('janela-do-cardio');
const botao = (page: Page, nome: string | RegExp) => page.getByRole('button', { name: nome, exact: typeof nome === 'string' });
const titulo = (page: Page, nome: string) => page.getByRole('heading', { name: nome, exact: true, level: 1 });
const relogioDo = (page: Page) => janela(page).getByRole('timer');
/** Relógio parado: só o `fastForward` move o tempo. */
const parar = async (page: Page) => page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await page.screenshot({ path: path.join(pasta, `cardio-${nome}.png`) });
}

const HIIT = (): Sessao[] => {
  const [sessao] = sessaoComCardio();
  sessao.exercicios[1].series = [{ ...sessao.exercicios[1].series[0], uid: 'tiros', cardio: { duracaoMin: null, distanciaKm: null, ritmo: null, zona: 5, intervalos: { trabalhoSeg: 30, descansoSeg: 30, voltas: 10 } } }];
  return [sessao];
};

for (const largura of [390, 1280]) {
  test(`casa: os de hoje com um botão cheio só, a semana por tipo e o detalhe do cardio (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, '/aluno/cardio', { largura, sessoes: sessaoComCardio(), cardios: [
      cardio({}), cardio({ data: '2026-10-19', tipo: 'BIKE', duracaoSeg: 1800, distanciaM: 12000 }), cardio({ data: '2026-10-17', tipo: 'ESCADA', duracaoSeg: 600, distanciaM: null, andares: 40 }),
    ] });
    await expect(titulo(page, 'Cardio')).toBeVisible();
    await expect(page.getByText('Do treino de hoje', { exact: true })).toBeVisible();
    // Dois blocos na esteira de hoje, um embaixo do outro.
    await expect(botao(page, /^Começar Esteira de teste · /)).toHaveCount(2);
    // Bike e esteira na mesma semana: os minutos somam, a distância nunca.
    await expect(page.getByText('58 min', { exact: true })).toBeVisible();
    await expect(page.getByText('Bike · 30 min · 12 km', { exact: true })).toBeVisible();
    await expect(page.getByText('Esteira · 28 min · 4,2 km', { exact: true })).toBeVisible();
    await expect(page.getByText(/16,2/)).toHaveCount(0);
    await expect(page.getByRole('img', { name: 'Minutos por dia: segunda 58 minutos' })).toBeVisible();
    expect(await semRolagemDeLado(page)).toBe(true);
    await capturar(page, `casa-${largura}`);

    await botao(page, /^Escada, 10:00, sáb 17/).click();
    const detalhe = page.getByRole('dialog', { name: /^Escada/ });
    await expect(detalhe.getByLabel('Andares: 40', { exact: true })).toBeVisible();
    // Tipo sem distância não mostra o campo.
    await expect(detalhe.getByText('Distância', { exact: true })).toHaveCount(0);
    await detalhe.getByRole('button', { name: 'Editar cardio', exact: true }).click();
    // Corrigir um antigo só avisa: nada de recorde nem de "Seu primeiro".
    await page.getByLabel('Tempo', { exact: true }).fill('50');
    await botao(page, 'Salvar cardio').click();
    await expect(page.getByText('Cardio salvo.', { exact: true })).toBeVisible();
    await expect(janela(page)).toHaveCount(0);
    await expect.poll(() => api.enviados.at(-1)).toMatchObject({ tipo: 'ESCADA', data: '2026-10-17', duracaoSeg: 3000 });

    await botao(page, /^Escada, 50:00/).click();
    await page.getByRole('dialog', { name: /^Escada/ }).getByRole('button', { name: 'Excluir cardio', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir cardio', exact: true }).click();
    await expect(botao(page, /^Escada,/)).toHaveCount(0);
    await expect.poll(() => api.enviados.at(-1)).toMatchObject({ tipo: 'ESCADA', removido: true });

    await botao(page, 'Ver evolução do cardio').click();
    await expect(page.getByRole('dialog', { name: 'Evolução do cardio' }).getByRole('heading', { name: /^Recordes/ }).first()).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog', { name: 'Evolução do cardio' })).toHaveCount(0);
    await expect(titulo(page, 'Cardio')).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`outro cardio com meta: pausar, sair, voltar, meta concluída, mais de 1 hora e finalizar (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, '/aluno/cardio', { largura, relogio: true });
    await expect(page.getByText('Nenhum cardio registrado', { exact: true })).toBeVisible();
    // Sem cardio hoje, o cartão some.
    await expect(page.getByText('Do treino de hoje', { exact: true })).toHaveCount(0);
    await botao(page, 'Outro cardio').click();
    await expect(titulo(page, 'Outro cardio')).toBeVisible();
    // Primeira vez: nenhum tipo marcado, meta livre.
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(1);
    await expect(page.getByRole('radio', { name: 'Livre', exact: true })).toBeChecked();
    await botao(page, 'Começar').click();
    await expect(page.getByText('Escolha o que você vai fazer.', { exact: true })).toBeVisible();
    await page.getByRole('radio', { name: 'Esteira', exact: true }).click();
    await page.getByRole('radio', { name: '40 min', exact: true }).click();
    await capturar(page, `escolher-${largura}`);
    await parar(page);
    await botao(page, 'Começar esteira').click();
    await expect(janela(page).getByText('de 40 min', { exact: true })).toBeVisible();
    // Tela cheia: cobre a janela inteira, inclusive a barra de baixo.
    expect(await janela(page).boundingBox()).toMatchObject({ x: 0, y: 0, width: largura, height: 844 });
    await page.clock.fastForward('12:00');
    await expect(relogioDo(page)).toHaveText('12:00');
    await expect(janela(page).getByText('Faltam', { exact: true })).toBeVisible();
    await expect(janela(page).getByText('28:00', { exact: true })).toBeVisible();
    await capturar(page, `durante-${largura}`);

    await botao(page, 'Pausar cardio').click();
    await page.clock.fastForward('05:00');
    await expect(relogioDo(page)).toHaveText('12:00');
    await expect(janela(page).getByText('Pausado', { exact: true })).toBeVisible();
    await botao(page, 'Retomar cardio').click();

    // Fechar não para: volta à casa, que oferece continuar.
    await botao(page, 'Sair da tela, o tempo continua').click();
    await page.clock.fastForward('20:00');
    await expect(page).toHaveURL(/\/aluno\/cardio$/);
    await expect(page.getByText('32:00', { exact: true })).toBeVisible();
    await expect(botao(page, 'Outro cardio')).toHaveCount(0);
    await capturar(page, `casa-andamento-${largura}`);
    await botao(page, 'Continuar cardio: Esteira').click();
    await expect(relogioDo(page)).toHaveText('32:00');

    await page.clock.fastForward('08:05');
    await expect(janela(page).getByText('Meta concluída', { exact: true })).toBeVisible();
    await expect(relogioDo(page)).toHaveText('40:05');
    await page.clock.fastForward('22:10');
    await expect(relogioDo(page)).toHaveText('1:02:15');
    await expect(janela(page).getByText('Além da meta', { exact: true })).toBeVisible();
    await capturar(page, `durante-hora-${largura}`);

    await botao(page, 'Finalizar cardio').click();
    // O tempo já parou: daqui em diante o relógio anda sozinho.
    await page.clock.resume();
    await expect(titulo(page, 'Como foi?')).toBeVisible();
    await expect(page.getByLabel('Tempo', { exact: true })).toHaveValue('1:02:15');
    // Vazio até o aluno informar; o + parte de zero.
    await expect(page.getByLabel('Distância (opcional)', { exact: true })).toHaveValue('');
    await page.getByLabel('Distância (opcional)', { exact: true }).fill('8,3');
    await expect(page.getByText('7:30 min/km', { exact: true })).toBeVisible();
    await botao(page, 'Aumentar distância').click();
    await expect(page.getByLabel('Distância (opcional)', { exact: true })).toHaveValue('8,4');
    await botao(page, 'Esforço 6').click();
    await capturar(page, `como-foi-${largura}`);
    // Voltar sem salvar não perde o tempo: pergunta e volta ao cronômetro, pausado.
    await botao(page, 'Fechar').click();
    await botao(page, 'Sair sem salvar').click();
    await expect(relogioDo(page)).toHaveText('1:02:15');
    await botao(page, 'Finalizar cardio').click();
    await botao(page, 'Salvar cardio').click();
    await expect(titulo(page, 'Seu primeiro na esteira')).toBeVisible();
    await capturar(page, `salvou-${largura}`);
    await botao(page, 'Pronto').click();
    await expect(page).toHaveURL(/\/aluno\/cardio$/);
    await expect.poll(() => api.enviados.at(-1)).toMatchObject({ data: HOJE, tipo: 'ESTEIRA', duracaoSeg: 3735, distanciaM: null, esforco: null, serieUid: null });
    expect(api.series).toEqual([]);
    // Da próxima vez, o último usado já vem marcado.
    await botao(page, 'Outro cardio').click();
    await expect(page.getByRole('radio', { name: 'Esteira', exact: true })).toBeChecked();
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`o do treino pela casa: "Última vez" só no toque, recorde na hora, ✓ no bloco e volta ao treino (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, '/aluno/cardio', { largura, relogio: true, sessoes: sessaoComCardio(), cardios: [cardio({ data: '2026-10-16', duracaoSeg: 1500, distanciaM: 3900 }), cardio({ data: '2026-10-12', duracaoSeg: 1200, distanciaM: 3000 })] });
    await expect(botao(page, /^Esteira, 3,9.km · 25:00/)).toBeVisible();
    await parar(page);
    await botao(page, /^Começar Esteira de teste · 30 min/).click();
    await page.clock.fastForward('28:00');
    await botao(page, 'Finalizar cardio').click();
    await page.clock.resume();
    await page.getByRole('button', { name: /^Tipo de cardio/ }).click();
    await page.getByRole('option', { name: 'Esteira', exact: true }).or(page.getByRole('radio', { name: 'Esteira', exact: true })).first().click();
    await expect(page.getByLabel('Distância (opcional)', { exact: true })).toHaveValue('');
    await botao(page, /^Usar em distância\. Última vez: 3,9.km/).click();
    await expect(page.getByLabel('Distância (opcional)', { exact: true })).toHaveValue('3,9');
    for (let i = 0; i < 3; i++) await botao(page, 'Aumentar distância').click();
    await botao(page, 'Salvar cardio').click();
    await expect(titulo(page, 'Sua maior distância')).toBeVisible();
    await expect(janela(page).getByText('na esteira, 0,3 km a mais que antes', { exact: true })).toBeVisible();
    await expect(botao(page, 'Criar imagem')).toBeVisible();
    await capturar(page, `recorde-${largura}`);
    await botao(page, 'Voltar ao treino').click();
    await expect(page).toHaveURL(/\/aluno\/sessao\/cardio\/esteira/);
    await expect(page.getByRole('checkbox', { name: 'Marcar cardio da série 1 como feito', exact: true })).toBeChecked();
    await expect.poll(() => api.enviados.at(-1)).toMatchObject({ tipo: 'ESTEIRA', distanciaM: 4200, duracaoSeg: 1680, serieUid: 'esteira-s1' });
    await expect.poll(() => api.series.at(-1)).toMatchObject({ serieUid: 'esteira-s1', concluida: true });
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`intervalado interrompido: pergunta antes e leva o tempo feito, sem marcar o bloco (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, '/aluno/sessao/cardio/esteira?data=2026-10-19', { largura, relogio: true, sessoes: HIIT(), tema: 'ESCURO' });
    await expect(botao(page, 'Começar cardio do bloco 1')).toBeVisible();
    await parar(page);
    await botao(page, 'Começar cardio do bloco 1').click();
    await page.clock.fastForward('03:12');
    await expect(titulo(page, 'Intervalo 4 de 10')).toBeVisible();
    await expect(page.getByTestId('fase-do-cardio').getByText('Tiro', { exact: true })).toBeVisible();
    await expect(relogioDo(page)).toHaveText('18');
    await capturar(page, `intervalado-tiro-${largura}`);
    await page.clock.fastForward('00:30');
    await capturar(page, `intervalado-recuperacao-${largura}`);
    // "Pausar" é o maior botão; os outros dois, lado a lado, com pelo menos 56 de altura.
    const [pausar, pular, finalizar] = await Promise.all(['Pausar cardio', 'Pular fase', 'Finalizar cardio'].map((n) => botao(page, n).boundingBox()));
    expect(pausar!.height).toBeGreaterThan(pular!.height);
    expect(pausar!.width).toBeGreaterThan(pular!.width);
    expect(Math.min(pular!.height, finalizar!.height)).toBeGreaterThanOrEqual(56);
    expect(pular!.y).toBe(finalizar!.y);

    await botao(page, 'Finalizar cardio').click();
    await expect(page.getByRole('alertdialog', { name: /Finalizar antes do fim\?/ })).toContainText('Faltam 7 intervalos.');
    await botao(page, 'Continuar o cardio').click();
    await botao(page, 'Finalizar cardio').click();
    await botao(page, 'Finalizar agora').click();
    await expect(page.getByLabel('Tempo', { exact: true })).toHaveValue('3:42');
    await botao(page, 'Fechar').click();
    // Dá para continuar: volta ao cronômetro, pausado; descartar apaga o tempo, com a pergunta.
    await expect(page.getByTestId('fase-do-cardio').getByText('Pausado', { exact: true })).toBeVisible();
    await botao(page, 'Mais opções do cardio').click();
    await botao(page, /^Descartar cardio/).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Descartar cardio', exact: true }).click();
    await expect(janela(page)).toHaveCount(0);
    await page.clock.resume();
    await expect(botao(page, 'Começar cardio do bloco 1')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /como feito$/ })).not.toBeChecked();
    expect(api.series).toEqual([]);
    expect(api.enviados).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('sem internet: salva, comemora sem falar de recorde e fica "Aguardando envio" até a conexão voltar', async ({ page }) => {
  const api = await abrir(page, '/aluno/cardio', { cardios: [cardio({ data: '2026-10-16' })] });
  await expect(botao(page, /^Esteira,/)).toBeVisible();
  await page.context().setOffline(true);
  await expect(page.getByText('Sem internet: aparecem só os cardios guardados neste aparelho.', { exact: true })).toBeVisible();
  await botao(page, 'Já fiz: digitar um cardio').click();
  await page.getByRole('button', { name: /^Tipo de cardio/ }).click();
  await page.getByRole('option', { name: 'Bike', exact: true }).or(page.getByRole('radio', { name: 'Bike', exact: true })).first().click();
  await page.getByLabel('Tempo', { exact: true }).fill('45');
  await botao(page, 'Salvar cardio').click();
  // Sem o histórico inteiro não dá para dizer que é o primeiro nem que bateu recorde.
  await expect(titulo(page, 'Cardio salvo')).toBeVisible();
  await expect(page.getByLabel('Tempo: 45:00', { exact: true })).toBeVisible();
  await botao(page, 'Pronto').click();
  await expect(botao(page, /^Bike, 45:00, hoje, aguardando envio/)).toBeVisible();
  expect(api.enviados).toEqual([]);
  await page.context().setOffline(false);
  await expect.poll(() => api.enviados.length).toBe(1);
  expect(api.errosDaPagina).toEqual([]);
});

test('recarregar com o cronômetro correndo: "Outro cardio" abre direto nele, e o voltar do navegador só fecha a tela cheia', async ({ page }) => {
  await abrir(page, '/aluno/cardio/registrar?modo=agora', { relogio: true });
  await page.getByRole('radio', { name: 'Bike', exact: true }).click();
  await page.getByRole('radio', { name: 'Outro', exact: true }).click();
  await botao(page, 'Começar bike').click();
  await expect(page.getByText('Digite de 1 a 600 minutos.', { exact: true })).toBeVisible();
  await page.getByLabel('Minutos', { exact: true }).fill('25');
  await botao(page, 'Começar bike').click();
  await expect(janela(page).getByText('de 25 min', { exact: true })).toBeVisible();
  await page.clock.fastForward('10:00');
  await page.reload();
  await expect(relogioDo(page)).toHaveText(/^10:\d\d$/);
  await page.goBack();
  await expect(janela(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/aluno\/cardio$/);
  await expect(botao(page, 'Continuar cardio: Bike')).toBeVisible();
});

test('o descanso do treino e o cronômetro do cardio não apagam um ao outro', async ({ page }) => {
  await abrir(page, '/aluno/sessao/cardio/esteira?data=2026-10-19', { relogio: true, sessoes: sessaoComCardio() });
  await botao(page, 'Começar cardio do bloco 1').click();
  await botao(page, 'Sair da tela, o tempo continua').click();
  await expect(botao(page, 'Continuar cardio do bloco 1')).toBeVisible();
  const guardado = () => page.evaluate((id) => Object.keys(localStorage).filter((k) => k.startsWith(`treinos:${id}:`) && /cardio/i.test(k)).map((k) => localStorage.getItem(k)).join(), ALUNO.id);
  const antes = await guardado();
  expect(antes).toContain('inicioEm');
  await page.goto('/aluno/sessao/cardio/cardioe1?data=2026-10-19');
  await botao(page, /: iniciar descanso$/).click();
  await page.getByRole('dialog', { name: 'Iniciar descanso' }).getByRole('button').filter({ hasText: /min|s$/ }).last().click();
  await expect(page.getByRole('dialog', { name: 'Iniciar descanso' })).toHaveCount(0);
  expect(await guardado()).toBe(antes);
  // Fechar a folha volta no histórico depois; abrir outra página antes disso aborta o goto.
  await page.waitForFunction(() => !(window.history.state as { folhaNivel?: number } | null)?.folhaNivel);
  await page.goto('/aluno/cardio');
  await expect(botao(page, 'Continuar cardio: Cardio')).toBeVisible();
});

test('aba Treino em 390 x 844: mobilidade e cardio juntos no topo e a primeira divisão inteira acima da barra', async ({ page }) => {
  const mobilidade: VersaoDetalhe<ConteudoMobilidadeApi> = {
    id: 'm0000000-0000-4000-8000-0000000000c1', planoId: 'm0000000-0000-4000-8000-0000000000c2', numero: 1, titulo: 'Mobilidade fictícia',
    inicio: '2026-10-05', fim: '2026-11-01', publicadoEm: '2026-10-05T12:00:00Z',
    conteudo: { orientacoes: null, secoes: [{ uid: 's', titulo: 'Soltura', itens: [{ uid: 'i', nome: 'Gato e vaca', prescricao: null, videoUrl: null }] }] },
  };
  await abrir(page, '/aluno/treino', { cardios: [cardio({})], extras: {
    'GET /aluno/mobilidade': { corpo: { mobilidade } }, 'GET /aluno/mobilidade/registros': { corpo: [] },
  } });
  await expect(page.getByTestId('cartao-mobilidade')).toBeVisible();
  const linha = page.getByRole('link', { name: 'Cardio, 1 cardio · 28 min nesta semana', exact: true });
  await expect(linha).toBeVisible();
  const primeira = (await page.getByRole('link', { name: /^Divisão A/ }).boundingBox())!;
  const barra = (await page.getByRole('link', { name: 'Dieta', exact: true }).or(page.getByRole('tab', { name: 'Dieta', exact: true })).first().boundingBox())!;
  expect(primeira.y + primeira.height).toBeLessThan(barra.y);
  await capturar(page, 'treino-390');
  await linha.click();
  await expect(titulo(page, 'Cardio')).toBeVisible();
  await botao(page, 'Voltar').click();
  await expect(page).toHaveURL(/\/aluno\/treino$/);
});

test('da tela de 360 à ultralarga: nada vaza de lado, o tempo de 1:02:15 cabe e o cronômetro fica no meio', async ({ page }) => {
  await abrir(page, '/aluno/cardio', { relogio: true, cardios: [cardio({}), cardio({ tipo: 'BIKE', distanciaM: 9000 })], sessoes: [sessaoFalsa('sa', 'Peito e tríceps', 1, 5)] });
  await expect(botao(page, /^Bike,/)).toBeVisible();
  const TAMANHOS = [[360, 640], [390, 844], [768, 1024], [1280, 800], [1920, 1080], [2560, 1080], [740, 360]] as const;
  for (const [width, height] of TAMANHOS) {
    await page.setViewportSize({ width, height });
    expect(await semRolagemDeLado(page), `casa ${width}`).toBe(true);
    await capturar(page, `casa-${width}x${height}`);
  }
  await botao(page, 'Outro cardio').click();
  await parar(page);
  await botao(page, /^Começar/).click();
  await page.clock.fastForward('01:02:15');
  await expect(relogioDo(page)).toHaveText('1:02:15');
  for (const [width, height] of TAMANHOS) {
    await page.setViewportSize({ width, height });
    await page.clock.fastForward(1000);
    const caixa = (await relogioDo(page).boundingBox())!;
    expect(caixa.x, `${width}`).toBeGreaterThanOrEqual(0);
    expect(caixa.x + caixa.width, `${width}`).toBeLessThanOrEqual(width);
    expect(Math.abs(caixa.x + caixa.width / 2 - width / 2), `${width}`).toBeLessThan(2);
    expect(await relogioDo(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `corte em ${width}`).toBe(true);
    await expect(botao(page, 'Finalizar cardio')).toBeInViewport({ ratio: 1 });
    await capturar(page, `tempo-${width}x${height}`);
  }
});
