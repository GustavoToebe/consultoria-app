import { expect, test, type Page } from '@playwright/test';

import type { CicloDaAluna, DiaDeCicloApi, MomentoDoCicloApi } from '../src/api/tipos';
import { ALUNO, erroApi, simularApi, type RespostasApi } from './api-falsa';
import { sessaoDeAlunoComTreino, SESSOES_COM_DIAS } from './aluno';
import { cicloInicial, rotasDaAluna, rotasDoCiclo } from './cicloFalso';

/**
 * A tela do ciclo da aluna e o ciclo no Início e na Conta (`docs/planos/ciclo-refeito.md`, E3), no exemplo do plano: hoje é 03/01/2027,
 * inícios em 01/10, 29/10, 28/11 e 26/12, dia 9, Folicular, próxima entre 23 e 25/01.
 */
const REGISTROS = [['2026-12-26', '2026-12-30'], ['2026-11-28', '2026-12-02'], ['2026-10-29', '2026-11-02'], ['2026-10-01', '2026-10-05']]
  .map(([inicio, fim], i) => ({ id: `r${i}`, inicio, fim }));
const NATURAL: MomentoDoCicloApi = { id: 'm1', tipo: 'CICLO_NATURAL', inicio: '2026-09-01' };

function ligada(mais: Partial<CicloDaAluna> = {}): { atual: CicloDaAluna } {
  return {
    atual: {
      ...cicloInicial(), ativo: true, consentimentoVersao: 2, compartilhamento: 'MOMENTO_E_FASE', momentos: [NATURAL], registros: REGISTROS, mostrarConvite: false, ...mais,
    },
  };
}

async function abrir(page: Page, ciclo: { atual: CicloDaAluna }, { largura = 390, altura = 900, rotas = {}, caminho = '/aluno/ciclo' }: {
  largura?: number; altura?: number; rotas?: RespostasApi; caminho?: string;
} = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  await page.clock.setFixedTime(new Date('2027-01-03T12:00:00-03:00'));
  const api = await simularApi(page, { ...(await rotasDaAluna(page, 'FEMININO')), ...rotasDoCiclo(ciclo), ...rotas });
  await page.goto(caminho);
  return { ...api, dias: () => api.pedidos.filter((p) => p.caminho.startsWith('/aluno/ciclo/dias')) };
}

const opcao = (page: Page, grupo: string, nome: string) => page.getByRole('radiogroup', { name: grupo }).getByRole('radio', { name: nome, exact: true });
/** `E2E_CAPTURAS=<pasta>` grava as telas para a crítica visual. */
async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png`, animations: 'disabled' });
}
const dia = (page: Page, nome: string) => page.getByRole('button', { name: new RegExp(`^${nome} de janeiro de 2027`) });
const situacao = (page: Page, texto: string) => page.getByTestId('ciclo-registro').getByText(texto, { exact: true });

for (const largura of [390, 1280]) {
  test(`marcar salva sozinho, com os campos novos, e Desfazer volta um passo (${largura})`, async ({ page }) => {
    const ciclo = ligada();
    const { dias, errosDaPagina } = await abrir(page, ciclo, { largura });
    await expect(page.getByRole('heading', { name: 'Hoje, 03/01' })).toBeVisible();
    await opcao(page, 'Fluxo', 'Leve').click();
    await expect(situacao(page, 'Salvo')).toBeVisible();
    await opcao(page, 'Energia', 'Alta').click();
    await opcao(page, 'Sono', 'Bom').click();
    await opcao(page, 'Humor', 'Estável').click();
    await page.getByRole('checkbox', { name: 'Inchaço' }).click();
    await expect.poll(() => ciclo.atual.dias?.[0]).toMatchObject({ fluxo: 'LEVE', energia: 'ALTA', sono: 'BOM', humor: 'ESTAVEL', sintomas: ['INCHACO'] });
    // A data vai no corpo: o endereço não leva o dia do registro.
    expect(new Set(dias().map((p) => `${p.caminho} ${(p.corpo as { data: string }).data}`))).toEqual(new Set(['/aluno/ciclo/dias 2027-01-03']));
    await page.getByRole('button', { name: 'Desfazer a última marcação' }).click();
    await expect.poll(() => ciclo.atual.dias?.[0]?.sintomas).toEqual([]);
    await expect(page.getByRole('checkbox', { name: 'Inchaço' })).not.toBeChecked();

    // A observação vai ao sair do campo, uma vez, com o resto do dia.
    const antes = dias().length;
    await page.getByLabel('Observação (opcional)').fill('Texto fictício');
    expect(dias()).toHaveLength(antes);
    await page.getByLabel('Observação (opcional)').blur();
    await expect.poll(() => ciclo.atual.dias?.[0]).toMatchObject({ observacao: 'Texto fictício', energia: 'ALTA' });
    expect(dias()).toHaveLength(antes + 1);

    // Nada do ciclo fica no navegador.
    const guardado = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(guardado).not.toMatch(/ESTAVEL|INCHACO|fict[ií]cio|2026-12-26|CICLO_NATURAL/);
    expect(page.url()).toMatch(/\/aluno\/ciclo$/);
    expect(errosDaPagina).toEqual([]);
  });

  test(`falha ao salvar: a marcação fica, sair pergunta e Tentar de novo grava (${largura})`, async ({ page }) => {
    const ciclo = ligada();
    let falhar = true;
    const normal = rotasDoCiclo(ciclo)['PUT /aluno/ciclo/dias'];
    const { errosDaPagina } = await abrir(page, ciclo, {
      largura,
      rotas: {
        'PUT /aluno/ciclo/dias': (p, route) => (falhar
          ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify(erroApi(500, 'Erro interno.').corpo) }) : normal(p, route)),
      },
    });
    await opcao(page, 'Cólica', 'Forte').click();
    await expect(situacao(page, 'Não salvou.')).toBeVisible();
    await expect(opcao(page, 'Cólica', 'Forte')).toBeChecked();
    await page.getByRole('link', { name: 'Início', exact: true }).first().click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('button', { name: 'Continuar editando' }).click();
    falhar = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(situacao(page, 'Salvo')).toBeVisible();
    expect(ciclo.atual.dias?.[0]).toMatchObject({ colica: 'FORTE' });
    expect(errosDaPagina).toEqual([]);
  });
}

test('fluxo fora de um período registrado: sugere marcar o início e só grava no toque', async ({ page }) => {
  const ciclo = ligada({ registros: REGISTROS.slice(1) });
  const { pedidos } = await abrir(page, ciclo);
  await expect(page.getByText('Sua menstruação começou neste dia?')).toHaveCount(0);
  await opcao(page, 'Fluxo', 'Médio').click();
  await expect(page.getByText('Sua menstruação começou neste dia?')).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/aluno/ciclo/registros')).toEqual([]);
  await page.getByRole('button', { name: 'Marcar o início da menstruação neste dia' }).click();
  await expect.poll(() => ciclo.atual.registros?.[0]).toMatchObject({ inicio: '2027-01-03', fim: null });
});

test('período por toque: primeiro e último dia, com o motivo quando não pode', async ({ page }) => {
  const ciclo = ligada({ registros: REGISTROS.slice(1) });
  await abrir(page, ciclo);
  await page.getByRole('button', { name: 'Marcar período' }).click();
  const salvar = page.getByRole('button', { name: /^Salvar período/ });
  await expect(salvar).toBeDisabled();
  await dia(page, '1').click();
  await dia(page, '2').click();
  await expect(page.getByText('01/01 a 02/01 · 2 dias')).toBeVisible();
  await salvar.click();
  await expect(page.getByText('Período registrado.')).toBeVisible();
  expect(ciclo.atual.registros?.[0]).toMatchObject({ inicio: '2027-01-01', fim: '2027-01-02' });

  // Em cima do que já existe: não salva e diz o porquê.
  await page.getByRole('button', { name: 'Marcar período' }).click();
  await dia(page, '2').click();
  await dia(page, '3').click();
  await expect(page.getByText('Este período cruza outro já registrado.')).toBeVisible();
  await expect(salvar).toBeDisabled();
});

test('período arrastando com o mouse, sem trocar o mês; e a previsão do mês', async ({ page }) => {
  const ciclo = ligada({ registros: REGISTROS.slice(1) });
  await abrir(page, ciclo, { largura: 1280 });
  await expect(dia(page, '3')).toHaveAttribute('aria-label', /, hoje/);
  await expect(dia(page, '4')).toBeDisabled();
  await expect(dia(page, '4')).toHaveAttribute('aria-label', /Este dia ainda não chegou/);
  await page.getByRole('button', { name: 'Mês anterior' }).click();
  const celula = (n: string) => page.getByRole('button', { name: new RegExp(`^${n} de dezembro de 2026`) });
  await celula('20').scrollIntoViewIfNeeded();
  const [de, ate] = [(await celula('15').boundingBox())!, (await celula('18').boundingBox())!];
  await page.mouse.move(de.x + de.width / 2, de.y + de.height / 2);
  await page.mouse.down();
  await page.mouse.move(ate.x + ate.width / 2, ate.y + ate.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByText('15/12 a 18/12 · 4 dias')).toBeVisible();
  await expect(celula('16')).toBeVisible();
  await page.getByRole('button', { name: /^Salvar período/ }).click();
  await expect.poll(() => ciclo.atual.registros?.[0]).toMatchObject({ inicio: '2026-12-15', fim: '2026-12-18' });
});

test('Voltar para hoje traz o calendário de volta ao mês de hoje', async ({ page }) => {
  await abrir(page, ligada(), { largura: 1280 });
  const calendario = page.getByTestId('ciclo-calendario');
  await expect(calendario.getByText('janeiro 2027')).toBeVisible();
  await calendario.getByRole('button', { name: /anterior/i }).click();
  await page.getByRole('button', { name: /^15 de dezembro de 2026/ }).click();
  await expect(calendario.getByText('dezembro 2026')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar para hoje' }).click();
  await expect(calendario.getByText('janeiro 2027')).toBeVisible();
  await expect(dia(page, '3')).toHaveAttribute('aria-pressed', 'true');
});

test('calendário pelo teclado: as setas andam pelos dias e trocam o registro', async ({ page }) => {
  await abrir(page, ligada(), { largura: 1280 });
  await page.getByLabel('Calendário do ciclo: janeiro de 2027').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { name: 'Hoje, 03/01' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('heading', { name: '02/01', exact: true })).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('heading', { name: '26/12', exact: true })).toBeVisible();
  await expect(page.getByText('Dezembro 2026')).toBeVisible();
});

for (const [tipo, nome] of [
  ['ANTICONCEPCIONAL_HORMONAL', 'Anticoncepcional hormonal'], ['GESTANTE', 'Gestante'], ['POS_PARTO', 'Pós-parto'], ['MENOPAUSA', 'Menopausa'],
  ['SEM_MENSTRUAR', 'Sem menstruar'], ['PREFIRO_NAO_DIZER', 'Prefiro não dizer'],
] as const) {
  test(`em outro momento não há dia, fase nem previsão, e o registro continua: ${nome}`, async ({ page }) => {
    const ciclo = ligada({ momentos: [{ id: 'm2', tipo: tipo as MomentoDoCicloApi['tipo'], inicio: '2026-12-31' }, NATURAL] });
    const { errosDaPagina } = await abrir(page, ciclo);
    await expect(page.getByTestId('ciclo-anel').getByRole('heading', { name: nome })).toBeVisible();
    await expect(page.getByText(/^Dia \d+$|Próxima menstruação|^Previsão$|estimativa/)).toHaveCount(0);
    await opcao(page, 'Humor', 'Bem').click();
    await expect(situacao(page, 'Salvo')).toBeVisible();
    expect(errosDaPagina).toEqual([]);
  });
}

test('sem revisar o consentimento: energia, sono e humor não aparecem nem vão no pedido', async ({ page }) => {
  const antigo: DiaDeCicloApi = { id: 'd1', data: '2027-01-02', fluxo: null, colica: null, sintomas: ['CANSACO'], observacao: null };
  const ciclo = ligada({ revisaoPendente: true, avisoDeRevisaoNoInicio: true, consentimentoVersao: 1, compartilhamento: 'NADA', momentos: [], dias: [antigo] });
  const { dias } = await abrir(page, ciclo);
  await expect(page.getByText('Agora você escolhe o que o seu treinador vê.')).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: /Energia|Sono|Humor/ })).toHaveCount(0);
  await opcao(page, 'Fluxo', 'Leve').click();
  await expect(situacao(page, 'Salvo')).toBeVisible();
  expect(Object.keys(dias()[0].corpo as object)).not.toEqual(expect.arrayContaining(['energia']));
  // O sintoma que saiu da lista continua visível no dia antigo, e dá para tirar.
  await dia(page, '2').click();
  await expect(page.getByRole('checkbox', { name: 'Cansaço' })).toBeChecked();
});

test('Desligar guarda os registros: na Conta dá para baixar e apagar', async ({ page }) => {
  const ciclo = ligada({ ativo: false });
  const { errosDaPagina } = await abrir(page, ciclo, { caminho: '/aluno/conta' });
  await expect(page.getByText('Seus registros continuam guardados, e o seu treinador não vê.')).toBeVisible();
  const baixou = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar meus registros' }).click();
  expect((await baixou).suggestedFilename()).toBe('meu-ciclo-2027-01-03.json');
  await page.getByRole('button', { name: 'Apagar todos os registros' }).click();
  await page.getByRole('button', { name: 'Apagar tudo' }).click();
  await expect(page.getByText('Registros apagados.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Baixar meus registros' })).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('outro sexo no cadastro: linha neutra, nada consultado antes do toque, e dá para apagar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const ciclo = ligada({ ativo: false });
  const { pedidos, errosDaPagina } = await simularApi(page, { ...(await rotasDaAluna(page, 'MASCULINO')), ...rotasDoCiclo(ciclo) });
  await page.goto('/aluno');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('/aluno/conta');
  const linha = page.getByRole('button', { name: /^Registros de recursos desligados/ });
  await expect(linha).toBeVisible();
  await expect(page.getByText(/ciclo|menstrua/i)).toHaveCount(0);
  expect(pedidos.filter((p) => p.caminho.includes('/ciclo'))).toEqual([]);
  await linha.click();
  const folha = page.getByRole('dialog', { name: 'Registros guardados' });
  await expect(folha.getByText('Você tem registros do ciclo menstrual. Seu treinador não vê.')).toBeVisible();
  await folha.getByRole('button', { name: 'Apagar todos os registros' }).click();
  await page.getByRole('button', { name: 'Apagar tudo' }).click();
  await expect(folha.getByText('Não há nada guardado.')).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('módulo desligado: ela ainda baixa e apaga o que guardou, mesmo sem nenhum dia registrado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const ciclo = ligada({ momentos: [], registros: [] });
  const { pedidos, errosDaPagina } = await simularApi(page, { ...(await rotasDaAluna(page, 'FEMININO', false)), ...rotasDoCiclo(ciclo) });
  await page.goto('/aluno/conta');
  const linha = page.getByRole('button', { name: /^Registros de recursos desligados/ });
  await expect(linha).toBeVisible();
  expect(pedidos.filter((p) => p.caminho.includes('/ciclo'))).toEqual([]);
  await linha.click();
  const folha = page.getByRole('dialog', { name: 'Registros guardados' });
  const baixou = page.waitForEvent('download');
  await folha.getByRole('button', { name: 'Baixar meus registros' }).click();
  expect((await baixou).suggestedFilename()).toMatch(/^meu-ciclo-.*\.json$/);
  await folha.getByRole('button', { name: 'Apagar todos os registros' }).click();
  await page.getByRole('button', { name: 'Apagar tudo' }).click();
  await expect(folha.getByText('Não há nada guardado.')).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

// ---- Início ----

for (const largura of [390, 1280]) {
  test(`Início: o convite aparece uma vez e "Agora não" o tira (${largura})`, async ({ page }) => {
    const ciclo = { atual: cicloInicial() };
    const { pedidos } = await abrir(page, ciclo, { largura, caminho: '/aluno' });
    const convite = page.getByTestId('convite-do-ciclo');
    await expect(convite.getByText('É opcional e você decide o que o treinador vê.')).toBeVisible();
    await convite.getByRole('button', { name: 'Agora não' }).click();
    await expect(convite).toHaveCount(0);
    await expect.poll(() => pedidos.filter((p) => p.caminho === '/aluno/ciclo/convite/dispensar')).toHaveLength(1);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(convite).toHaveCount(0);
  });

  test(`Início: o atalho diz o dia e a previsão e abre o ciclo (${largura})`, async ({ page }) => {
    await abrir(page, ligada(), { largura, caminho: '/aluno' });
    await page.getByRole('link', { name: 'Ciclo menstrual, dia 9, Folicular (estimativa), Próxima entre 23 e 25/01' }).click();
    await expect(page).toHaveURL(/\/aluno\/ciclo$/);
    await expect(page.getByText('Dia 9', { exact: true })).toBeVisible();
  });
}

test('Início: o aviso de revisão abre a revisão e não volta', async ({ page }) => {
  const ciclo = ligada({ revisaoPendente: true, avisoDeRevisaoNoInicio: true, consentimentoVersao: 1, compartilhamento: 'NADA', momentos: [] });
  await abrir(page, ciclo, { caminho: '/aluno' });
  await expect(page.getByTestId('aviso-revisao-do-ciclo').getByText('Hoje: Nada')).toBeVisible();
  await page.getByRole('button', { name: 'Revisar o que o treinador vê do ciclo' }).click();
  await expect(page.getByRole('dialog', { name: 'Revisar o acompanhamento' })).toBeVisible();
  expect(ciclo.atual.avisoDeRevisaoNoInicio).toBe(false);
  await page.goto('/aluno');
  await expect(page.getByTestId('atalho-do-ciclo')).toBeVisible();
  await expect(page.getByTestId('aviso-revisao-do-ciclo')).toHaveCount(0);
});

// ---- Resumo (E4) ----

for (const largura of [390, 1366]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`resumo: durações, os últimos ciclos e o que mais marcou por fase (${largura}, ${tema})`, async ({ page }) => {
      const dias: DiaDeCicloApi[] = [
        { id: 'd1', data: '2026-10-01', fluxo: 'MEDIO', colica: 'FORTE', sintomas: ['INCHACO'], observacao: null },
        { id: 'd2', data: '2026-10-29', fluxo: null, colica: 'LEVE', sintomas: [], observacao: null },
        { id: 'd3', data: '2026-11-25', fluxo: null, colica: null, sintomas: ['INCHACO', 'SENSIBILIDADE_NAS_MAMAS', 'DOR_DE_CABECA', 'MAIS_FOME', 'DOR_LOMBAR'], observacao: null },
      ];
      await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [ALUNO.id, JSON.stringify({ tema })]);
      const ciclo = ligada({ compartilhamento: 'TUDO', compartilhamentoEm: '2027-01-02T15:00:00Z', dias });
      const { errosDaPagina } = await abrir(page, ciclo, { largura, altura: largura < 800 ? 844 : 900 });
      const cartao = page.getByTestId('ciclo-resumo');
      await expect(cartao.getByText('Últimos 3 ciclos')).toBeVisible();
      await expect(cartao.getByText('29 dias')).toBeVisible();
      await expect(cartao.getByText('de 28 a 30')).toBeVisible();
      await expect(cartao.getByRole('img', { name: 'Ciclo iniciado em 29/10: 30 dias, menstruação de 5 dias' })).toBeVisible();
      await expect(cartao.getByText('Cólica: 2 dias · Inchaço: 1 dia')).toBeVisible();
      await expect(cartao.getByText('Lútea', { exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      await cartao.scrollIntoViewIfNeeded();
      await capturar(page, `item25-aluna-resumo-${largura}-${tema}`);

      await page.getByRole('button', { name: 'Configurações do ciclo' }).click();
      const folha = page.getByRole('dialog', { name: 'Configurações do ciclo' });
      await folha.getByText('Escolhido em 02/01/2027.').scrollIntoViewIfNeeded();
      await capturar(page, `item25-aluna-autorizacao-${largura}-${tema}`);
      expect(errosDaPagina).toEqual([]);
    });
  }

  test(`resumo com menos de três ciclos pede mais registros (${largura})`, async ({ page }) => {
    await abrir(page, ligada({ registros: REGISTROS.slice(0, 2) }), { largura });
    const cartao = page.getByTestId('ciclo-resumo');
    await expect(cartao.getByText('Registre mais ciclos para ver.')).toBeVisible();
    await expect(cartao.getByText(/Últimos|mais marcou/)).toHaveCount(0);
    await cartao.scrollIntoViewIfNeeded();
    await capturar(page, `item25-aluna-resumo-vazio-${largura}`);
  });
}

// ---- Larguras e temas ----

const COM_REGISTRO: DiaDeCicloApi[] = [
  { id: 'd1', data: '2027-01-03', fluxo: null, colica: 'LEVE', sintomas: ['INCHACO'], observacao: null, energia: 'ALTA', sono: 'BOM', humor: 'ESTAVEL' },
  { id: 'd2', data: '2027-01-01', fluxo: null, colica: null, sintomas: ['MAIS_FOME'], observacao: null },
];
const PASTA = process.env.CICLO_CAPTURAS;

async function semSobreposicao(page: Page) {
  await expect(async () => {
    const caixas = (await Promise.all(['anel', 'registro', 'aviso', 'calendario', 'resumo', 'historico'].map((c) => page.getByTestId(`ciclo-${c}`).boundingBox()))).filter((c) => c !== null);
    for (const a of caixas) for (const b of caixas) if (a !== b && Math.round(a.x) === Math.round(b.x) && a.y <= b.y) expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
  }).toPass({ timeout: 5000 });
}

for (const [largura, colunas] of [[360, 1], [390, 1], [430, 1], [1280, 2], [1366, 2], [1920, 3], [2560, 3], [3440, 3]] as const) {
  test(`a tela cabe sem rolar de lado, em ${colunas} coluna(s) (${largura})`, async ({ page }) => {
    await abrir(page, ligada({ dias: COM_REGISTRO }), { largura, altura: largura < 800 ? 844 : 900 });
    await expect(page.getByText('Dia 9', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    const caixas = async () => Promise.all(['anel', 'registro', 'aviso', 'calendario', 'resumo', 'historico'].map(async (c) => (await page.getByTestId(`ciclo-${c}`).boundingBox())!));
    await expect.poll(async () => new Set((await caixas()).map((c) => Math.round(c.x))).size).toBe(colunas);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    // Os cartões da mesma coluna não se sobrepõem, depois de a peça medir as alturas.
    await semSobreposicao(page);
    if (PASTA) await page.screenshot({ path: `${PASTA}/ciclo-${largura}.png` });
  });
}

// Capturas à mão (`CICLO_CAPTURAS=<pasta>`), para conferir a tela; na CI não rodam.
for (const largura of PASTA ? [390, 1280] : []) {
  for (const tema of ['ESCURO', 'CLARO'] as const) {
    test(`capturas ${largura} ${tema}`, async ({ page }) => {
      const altura = largura === 390 ? 2300 : 1500;
      await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);
      const foto = async (nome: string) => {
        if (nome !== 'inicio') await semSobreposicao(page);
        await page.screenshot({ path: `${PASTA}/${nome}-${largura}-${tema}.png`, animations: 'disabled' });
      };
      await abrir(page, ligada({ dias: COM_REGISTRO }), { largura, altura });
      await expect(page.getByText('Dia 9', { exact: true })).toBeVisible();
      await opcao(page, 'Fluxo', 'Leve').click();
      await expect(situacao(page, 'Salvo')).toBeVisible();
      await foto('tela');
      await page.getByRole('button', { name: 'Marcar período' }).click();
      await dia(page, '2').click();
      await dia(page, '3').click();
      await foto('periodo');
      await page.goto('/aluno');
      await expect(page.getByTestId('atalho-do-ciclo')).toBeVisible();
      await foto('inicio');
    });

    test(`capturas de erro, de outro momento e da primeira data ${largura} ${tema}`, async ({ page }) => {
      await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);
      const foto = async (nome: string) => {
        // Antes de medir, as colunas têm opacidade zero, e isso o `toBeVisible` não vê.
        await expect(page.getByTestId('ciclo-anel').locator('..')).toHaveCSS('opacity', '1');
        await page.screenshot({ path: `${PASTA}/${nome}-${largura}-${tema}.png`, animations: 'disabled' });
      };
      const ciclo = ligada({ registros: REGISTROS.slice(1) });
      await abrir(page, ciclo, { largura, altura: 1000, rotas: { 'PUT /aluno/ciclo/dias': erroApi(500, 'Erro interno.') } });
      await opcao(page, 'Fluxo', 'Médio').click();
      await expect(situacao(page, 'Não salvou.')).toBeVisible();
      await semSobreposicao(page);
      await foto('erro');
      ciclo.atual = { ...ciclo.atual, momentos: [NATURAL, { id: 'm2', tipo: 'GESTANTE', inicio: '2026-12-20' }] };
      await abrir(page, ciclo, { largura, altura: 1000 });
      await expect(page.getByTestId('ciclo-anel')).toBeVisible();
      await foto('momento');
      ciclo.atual = { ...ciclo.atual, momentos: [NATURAL], registros: [] };
      await abrir(page, ciclo, { largura, altura: 1000 });
      await expect(page.getByRole('heading', { name: 'Quando começou sua última menstruação?' })).toBeVisible();
      await foto('primeira');
    });
  }
}

test('Início em 390: com o atalho, o botão do treino de hoje continua na primeira tela', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2026-10-19T12:00:00-03:00'));
  const base = await rotasDaAluna(page, 'FEMININO');
  const comTreino = await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS);
  const ciclo = ligada({ registros: [{ id: 'r', inicio: '2026-10-10', fim: '2026-10-14' }] });
  await simularApi(page, { ...comTreino, 'GET /eu': base['GET /eu'], ...rotasDoCiclo(ciclo) });
  await page.goto('/aluno');
  await expect(page.getByTestId('atalho-do-ciclo')).toBeVisible();
  await expect(page.getByText('Começar treino', { exact: true })).toBeInViewport({ ratio: 1 });
});

// ---- Roteiro com a consultoria fictícia (`docs/planos/ciclo-refeito.md`) ----

type Pedidos = Awaited<ReturnType<typeof abrir>>['pedidos'];
const escritasDoCiclo = (pedidos: Pedidos) => pedidos.filter((p) => p.metodo !== 'GET' && p.caminho.startsWith('/aluno/ciclo'));

/** Data do ciclo é dado sensível: vai no corpo, nunca no caminho nem na consulta de um pedido do ciclo, nem no endereço da tela. */
function semDataNoEndereco(page: Page, pedidos: Pedidos) {
  const enderecos = [page.url(), ...pedidos.filter((p) => p.caminho.includes('/ciclo')).map((p) => `${p.caminho}?${p.busca}`)].join(' ');
  expect(enderecos).not.toMatch(/\d{4}-\d{2}-\d{2}|\d{2}(\/|%2F)\d{2}/);
}

async function abrirConfiguracoes(page: Page) {
  await page.getByRole('button', { name: 'Configurações do ciclo' }).click();
  return page.getByRole('dialog', { name: 'Configurações do ciclo' });
}

for (const largura of [390, 1366]) {
  test(`ligar escolhendo Nada (${largura})`, async ({ page }) => {
    const ciclo = { atual: cicloInicial() };
    const { pedidos, errosDaPagina } = await abrir(page, ciclo, { largura, caminho: '/aluno/conta' });
    await page.getByRole('button', { name: 'Ativar acompanhamento' }).click();
    const folha = page.getByRole('dialog', { name: 'Acompanhar meu ciclo' });
    await folha.getByRole('button', { name: /^Meu momento:/ }).click();
    await page.getByRole('option', { name: 'Ciclo natural', exact: true }).click();
    await folha.getByRole('radio', { name: /^Nada/ }).click();
    await folha.getByRole('button', { name: 'Aceitar e ligar' }).click();
    await expect(page.getByText('Acompanhamento ligado.')).toBeVisible();
    await expect(folha).toHaveCount(0);
    expect(escritasDoCiclo(pedidos).map((p) => [p.metodo, p.caminho, p.corpo])).toEqual([['POST', '/aluno/ciclo/ativar', {
      consentimentoVersao: 2, duracaoHabitual: null, compartilhamento: 'NADA',
      momento: { id: expect.any(String), tipo: 'CICLO_NATURAL', inicio: '2027-01-03' },
    }]]);

    await page.getByRole('button', { name: 'Abrir' }).click();
    await expect(page.getByRole('heading', { name: 'Quando começou sua última menstruação?' })).toBeVisible();
    const configuracoes = await abrirConfiguracoes(page);
    await expect(configuracoes.getByRole('radio', { name: /^Nada/ })).toBeChecked();
    await expect(configuracoes.getByRole('button', { name: 'Salvar o que ele vê' })).toBeDisabled();
    semDataNoEndereco(page, pedidos);
    expect(errosDaPagina).toEqual([]);
  });

  test(`menstruação salva por "Registrar outra data" (${largura})`, async ({ page }) => {
    const ciclo = ligada({ registros: REGISTROS.slice(1) });
    const { pedidos, errosDaPagina } = await abrir(page, ciclo, { largura });
    // No Ciclo natural a folha abre pelo "Outra data" do anel.
    await page.getByRole('button', { name: /^Outra data/ }).click();
    const folha = page.getByRole('dialog', { name: 'Registrar outra data' });
    await folha.getByLabel('Início').fill('26122026');
    await folha.getByLabel('Fim (opcional)').fill('30122026');
    await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Ciclo registrado.')).toBeVisible();
    await expect(folha).toHaveCount(0);
    expect(escritasDoCiclo(pedidos).map((p) => [p.metodo, p.caminho, p.corpo])).toEqual([
      ['POST', '/aluno/ciclo/registros', { id: expect.any(String), inicio: '2026-12-26', fim: '2026-12-30' }],
    ]);
    const historico = page.getByTestId('ciclo-historico');
    await expect(historico.getByRole('button', { name: 'Editar 26/12/2026 a 30/12/2026' })).toBeVisible();
    await expect(historico.getByText('5 dias', { exact: true })).toHaveCount(4);
    await expect(page.getByText('Dia 9', { exact: true })).toBeVisible();
    semDataNoEndereco(page, pedidos);
    expect(errosDaPagina).toEqual([]);
  });

  test(`trocar o que o treinador vê só grava em "Salvar o que ele vê" (${largura})`, async ({ page }) => {
    const ciclo = ligada({ compartilhamento: 'NADA' });
    const { pedidos, errosDaPagina } = await abrir(page, ciclo, {
      largura,
      rotas: {
        // A API devolve a data da escolha, que a falsa compartilhada não guarda.
        'PUT /aluno/ciclo/compartilhamento': (p, route) => {
          ciclo.atual = { ...ciclo.atual, ...(p.corpo as Pick<CicloDaAluna, 'compartilhamento'>), compartilhamentoEm: '2027-01-03T15:00:00Z' };
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ciclo.atual) });
        },
      },
    });
    const folha = await abrirConfiguracoes(page);
    const salvar = folha.getByRole('button', { name: 'Salvar o que ele vê' });
    const enviados: unknown[] = [];
    for (const [nome, valor] of [[/^Só o momento e a fase/, 'MOMENTO_E_FASE'], [/^Tudo/, 'TUDO'], [/^Nada/, 'NADA']] as const) {
      await expect(salvar).toBeDisabled();
      await folha.getByRole('radio', { name: nome }).click();
      await expect(salvar).toBeEnabled();
      expect(escritasDoCiclo(pedidos).map((p) => p.corpo)).toEqual(enviados);
      await salvar.click();
      enviados.push({ compartilhamento: valor });
      await expect.poll(() => escritasDoCiclo(pedidos).map((p) => p.corpo)).toEqual(enviados);
      await expect(page.getByText('Escolha salva.').last()).toBeVisible();
      await expect(salvar).toBeDisabled();
      await expect(folha.getByRole('radio', { name: nome })).toBeChecked();
      await expect(folha.getByText('Escolhido em 03/01/2027.')).toBeVisible();
    }
    expect(new Set(escritasDoCiclo(pedidos).map((p) => `${p.metodo} ${p.caminho}`))).toEqual(new Set(['PUT /aluno/ciclo/compartilhamento']));
    semDataNoEndereco(page, pedidos);
    expect(errosDaPagina).toEqual([]);
  });

  test(`desligar pede confirmação e não apaga (${largura})`, async ({ page }) => {
    const ciclo = ligada({ compartilhamento: 'TUDO', dias: COM_REGISTRO });
    const { pedidos, errosDaPagina } = await abrir(page, ciclo, { largura });
    const folha = await abrirConfiguracoes(page);
    const confirmacao = page.getByRole('alertdialog');
    await folha.getByRole('button', { name: 'Desligar acompanhamento' }).click();
    await expect(confirmacao.getByText('Desligar o acompanhamento?')).toBeVisible();
    await confirmacao.getByRole('button', { name: 'Cancelar' }).click();
    await expect(confirmacao).toHaveCount(0);
    expect(escritasDoCiclo(pedidos)).toEqual([]);

    await folha.getByRole('button', { name: 'Desligar acompanhamento' }).click();
    await confirmacao.getByRole('button', { name: 'Desligar', exact: true }).click();
    await expect(page.getByText('Acompanhamento desligado.', { exact: true })).toBeVisible();
    await expect(folha).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ativar acompanhamento' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Configurações do ciclo' })).toHaveCount(0);
    await expect(page.getByTestId('ciclo-registro')).toHaveCount(0);
    expect(escritasDoCiclo(pedidos).map((p) => [p.metodo, p.caminho, p.corpo])).toEqual([['POST', '/aluno/ciclo/desativar', null]]);

    await page.goto('/aluno/conta');
    await expect(page.getByText('Seus registros continuam guardados, e o seu treinador não vê.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Baixar meus registros' })).toBeVisible();
    semDataNoEndereco(page, pedidos);
    expect(errosDaPagina).toEqual([]);
  });
}
