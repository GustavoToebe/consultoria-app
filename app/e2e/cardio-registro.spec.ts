import { expect, test, type Page } from '@playwright/test';

import type { RegistroCardio, RegistroEnvio } from '../src/api/tipos';
import { fixarHoje, sessaoComCardio, sessaoDeAlunoComTreino, SESSOES_COM_DIAS } from './aluno';
import { json, simularApi, type RespostasApi } from './api-falsa';

/**
 * Registro de cardio do aluno (docs/planos/cardio-registro-e-imagem.md, C1-05, na tela cheia de docs/planos/cardio-tela-cheia.md):
 * avulso digitado e cronometrado, "Como foi?" do bloco do plano (que marca o ✓), um cronômetro por vez, desmarcar que apaga o registro e a lista do Histórico. Dados fictícios.
 */
const EXERCICIO = '/aluno/sessao/cardio/esteira?data=2026-10-19';
const HOJE = '2026-10-19';

const gravado = (extra: Partial<RegistroCardio>): RegistroCardio => ({
  id: 'c0000000-0000-4000-8000-000000000001', data: '2026-10-18', tipo: 'BIKE', planoVersaoId: null, sessaoUid: null, exercicioUid: null, serieUid: null, exercicioId: null,
  duracaoSeg: 1800, distanciaM: 12000, inclinacao: null, nivel: null, andares: null, batimentoMedio: null, calorias: null, esforco: 5, removido: false,
  alteradoNoAparelhoEm: '2026-10-18T12:00:00.000Z', ...extra,
});

async function abrir(page: Page, caminho: string, { cardios = [], extras = {}, comDias = false }: { cardios?: RegistroCardio[]; extras?: RespostasApi; comDias?: boolean } = {}) {
  const enviados: RegistroCardio[] = [];
  const series: RegistroEnvio[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, comDias ? SESSOES_COM_DIAS : sessaoComCardio())),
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

const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const janela = (page: Page) => page.getByTestId('janela-do-cardio');
const botao = (page: Page, nome: string | RegExp) => page.getByRole('button', { name: nome, exact: typeof nome === 'string' });
async function escolherTipo(page: Page, tipo: string) {
  await page.getByRole('button', { name: /^Tipo de cardio/ }).click();
  await page.getByRole('option', { name: tipo, exact: true }).or(page.getByRole('radio', { name: tipo, exact: true })).first().click();
}

for (const largura of [390, 1280]) {
  test(`avulso digitado: abre pelo Início, mostra o que falta, calcula o ritmo e envia (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await fixarHoje(page);
    const api = await abrir(page, '/aluno', { comDias: true });
    await botao(page, 'Cardio').click();
    await expect(page.getByRole('heading', { name: 'Cardio', level: 1 })).toBeVisible();
    await botao(page, 'Já fiz: digitar um cardio').click();
    await expect(page.getByRole('heading', { name: 'Como foi?', level: 1 })).toBeVisible();
    await botao(page, 'Salvar cardio').click();
    await expect(page.getByText('Escolha o tipo de cardio.', { exact: true })).toBeVisible();
    await expect(page.getByText('Informe o tempo.', { exact: true })).toBeVisible();
    await escolherTipo(page, 'Corrida ao ar livre');
    await page.getByLabel('Tempo', { exact: true }).fill('40');
    await page.getByLabel('Distância (opcional)', { exact: true }).fill('200');
    await expect(page.getByText('A distância não combina com o tempo. Confira.', { exact: true })).toBeVisible();
    await page.getByLabel('Distância (opcional)', { exact: true }).fill('8');
    await expect(page.getByText('5:00 min/km', { exact: true })).toBeVisible();
    // Batimento e calorias só com o texto de privacidade publicado (D15).
    await expect(page.getByText(/Batimento|Calorias/)).toHaveCount(0);
    expect(await semRolagemDeLado(page)).toBe(true);
    await botao(page, 'Salvar cardio').click();
    await expect(page.getByRole('heading', { name: 'Seu primeiro na corrida ao ar livre', level: 1 })).toBeVisible();
    await expect(page.getByLabel('Distância: 8 km', { exact: true })).toBeVisible();
    await botao(page, 'Pronto').click();
    await expect(janela(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/aluno\/cardio$/);
    await expect(botao(page, /^Corrida ao ar livre, 8.km · 40:00 · 5:00.min\/km, hoje/)).toBeVisible();
    await expect.poll(() => api.enviados.length).toBe(1);
    expect(api.enviados[0]).toMatchObject({ data: HOJE, tipo: 'CORRIDA_AO_AR_LIVRE', duracaoSeg: 2400, distanciaM: 8000, removido: false });
    expect(api.enviados[0].serieUid ?? null).toBeNull();
    expect(api.series).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
    // O Início chama outras rotas que esta conferência não simula.
    expect(api.naoTratadas.filter((r) => r.includes('cardio'))).toEqual([]);
  });

  test(`bloco do plano: registrar o que fiz usa o pedido, marca o ✓ e desmarcar apaga com aviso (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await fixarHoje(page);
    const api = await abrir(page, EXERCICIO);
    await botao(page, 'Registrar o que fiz no bloco 1').click();
    const folha = page.getByRole('dialog', { name: 'Como foi o cardio' });
    await expect(folha.getByText('Pedido: 30 min', { exact: true })).toBeVisible();
    // O pedido é sugestão: o campo nasce vazio e salvar sem tocar não grava nada.
    await expect(folha.getByLabel('Tempo', { exact: true })).toHaveValue('');
    await escolherTipo(page, 'Esteira');
    await folha.getByRole('button', { name: 'Salvar cardio', exact: true }).click();
    await expect(folha.getByText('Informe o tempo.', { exact: true })).toBeVisible();
    await folha.getByRole('button', { name: 'Usar em tempo. Pedido: 30 min', exact: true }).click();
    await expect(folha.getByLabel('Tempo', { exact: true })).toHaveValue('30:00');
    await folha.getByRole('button', { name: 'Salvar cardio', exact: true }).click();
    // Do treino: o principal volta ao mesmo exercício, com o ✓ feito.
    await botao(page, 'Voltar ao treino').click();
    await expect(janela(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/aluno\/sessao\/cardio\/esteira/);
    const feito = page.getByRole('checkbox', { name: 'Marcar cardio da série 1 como feito', exact: true });
    await expect(feito).toBeChecked();
    await expect.poll(() => api.enviados.at(-1)).toMatchObject({ data: HOJE, tipo: 'ESTEIRA', duracaoSeg: 1800, serieUid: 'esteira-s1', exercicioUid: 'esteira', sessaoUid: 'cardio' });
    await expect.poll(() => api.series.at(-1)).toMatchObject({ serieUid: 'esteira-s1', concluida: true, carga: null });

    await feito.click();
    const painel = page.getByRole('alertdialog', { name: /Desmarcar apaga o que você registrou/ });
    await painel.getByRole('button', { name: 'Manter', exact: true }).click();
    await expect(feito).toBeChecked();
    await feito.click();
    await painel.getByRole('button', { name: 'Desmarcar e apagar', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Marcar cardio da série 1 como feito', exact: true })).not.toBeChecked();
    await expect.poll(() => api.enviados.at(-1)).toMatchObject({ serieUid: 'esteira-s1', removido: true });
    await expect.poll(() => api.series.at(-1)).toMatchObject({ serieUid: 'esteira-s1', concluida: false });
    expect(api.errosDaPagina).toEqual([]);
    expect(api.naoTratadas).toEqual([]);
  });

  test(`cronômetro: continua ao recarregar, aparece no Início e no Treino, um por vez, e vira a noite no dia certo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await page.clock.install({ time: new Date('2026-10-19T23:50:00-03:00') });
    const api = await abrir(page, '/aluno/cardio/registrar?modo=agora');
    await botao(page, 'Ver todos').click();
    await page.getByRole('radio', { name: 'Caminhada', exact: true }).click();
    await botao(page, 'Começar caminhada').click();
    await expect(janela(page).getByText('Contando', { exact: true })).toBeVisible();
    await page.clock.fastForward('20:00');
    await page.reload();
    await expect(page.getByRole('timer')).toHaveText(/^20:\d\d$/);

    for (const tela of ['/aluno', '/aluno/treino']) {
      await page.goto(tela);
      await expect(page.getByText('Cardio em andamento', { exact: true })).toBeVisible();
    }
    // Um por vez (D7): começar o do plano pergunta o que fazer com o atual.
    await page.goto(EXERCICIO);
    await botao(page, 'Começar cardio do bloco 1').click();
    const painel = page.getByRole('alertdialog', { name: /Você já tem um cardio em andamento/ });
    await expect(painel).toBeVisible();
    await painel.getByRole('button', { name: 'Finalizar o atual', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Como foi o cardio' });
    await expect(folha.getByLabel('Tempo', { exact: true })).toHaveValue(/^20:\d\d$/);
    await expect(folha.getByText(/^Caminhada · ontem, 23:5\d$/)).toBeVisible();
    await folha.getByRole('button', { name: 'Salvar cardio', exact: true }).click();
    await expect.poll(() => api.enviados.at(-1)).toMatchObject({ data: HOJE, tipo: 'CAMINHADA' });
    await page.goto('/aluno');
    await expect(botao(page, 'Cardio')).toBeVisible();
    await expect(page.getByText('Cardio em andamento', { exact: true })).toHaveCount(0);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`Histórico: excluir o cardio do plano avisa e desmarca o ✓ no treino (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await fixarHoje(page);
    // Só o servidor tem o registro e a série dele não está carregada no aparelho: vai só a remoção, e o servidor desmarca.
    const doPlano = gravado({ planoVersaoId: 'v-antiga', sessaoUid: 'cardio', exercicioUid: 'esteira', serieUid: 'esteira-s1' });
    const api = await abrir(page, '/aluno/historico', { cardios: [doPlano], extras: {
      'GET /aluno/historico': { corpo: [] }, 'GET /aluno/progresso/exercicios': { corpo: [] }, 'GET /aluno/peso': { corpo: [] },
    } });
    await botao(page, /^Excluir cardio: Bike/).click();
    const painel = page.getByRole('alertdialog');
    await expect(painel.getByText(/O ✓ deste bloco no treino desse dia também é desmarcado\./)).toBeVisible();
    expect(api.series).toEqual([]);
    await painel.getByRole('button', { name: 'Excluir cardio', exact: true }).click();
    await expect(page.getByText('Nenhum cardio registrado', { exact: true })).toBeVisible();
    await expect.poll(() => api.enviados.at(-1)).toMatchObject({ planoVersaoId: 'v-antiga', serieUid: 'esteira-s1', data: '2026-10-18', removido: true });
    // Nenhum registro de série inventado, que apagaria a observação guardada no servidor.
    expect(api.series).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });

  test(`Histórico: vazio, recusado pelo servidor com motivo, editar e excluir (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    await fixarHoje(page);
    const recusar: RespostasApi = {
      'POST /aluno/cardios': (p, route) => json(route, { resultados: (p.corpo as { registros: RegistroCardio[] }).registros.map((r) => ({ id: r.id, situacao: 'RECUSADO', motivo: 'Plano encerrado.' })) }),
      'GET /aluno/historico': { corpo: [] },
      'GET /aluno/progresso/exercicios': { corpo: [] },
      'GET /aluno/peso': { corpo: [] },
    };
    await abrir(page, '/aluno/historico', { cardios: [gravado({})], extras: recusar });
    await expect(page.getByText('30:00 · 12 km · 24 km/h · Esforço 5', { exact: true })).toBeVisible();
    await expect(page.getByText('Por conta própria · 18/10/2026', { exact: true })).toBeVisible();
    await botao(page, /^Editar cardio: Bike/).click();
    const folha = page.getByRole('dialog', { name: 'Editar cardio' });
    await folha.getByLabel('Tempo', { exact: true }).fill('36:00');
    // Fechar com alteração pergunta antes.
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    await botao(page, 'Continuar editando').click();
    await folha.getByRole('button', { name: 'Salvar cardio', exact: true }).click();
    await expect(page.getByText('36:00 · 12 km · 20 km/h · Esforço 5', { exact: true })).toBeVisible();
    await expect(page.getByText('Não enviado', { exact: true })).toBeVisible();
    await expect(page.getByText('Plano encerrado.', { exact: true })).toBeVisible();
    await expect(botao(page, 'Tentar enviar de novo os cardios')).toBeVisible();
    await botao(page, /^Excluir cardio: Bike/).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir cardio', exact: true }).click();
    await expect(page.getByText('Nenhum cardio registrado', { exact: true })).toBeVisible();
    expect(await semRolagemDeLado(page)).toBe(true);
  });
}

test('sem plano publicado, o cardio por conta própria continua ao alcance', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fixarHoje(page);
  await simularApi(page, { ...(await sessaoDeAlunoComTreino(page, null)), 'GET /aluno/cardios': { corpo: [] } });
  await page.goto('/aluno/treino');
  await expect(page.getByText('Sem treino', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: /^Cardio,/ }).click();
  await botao(page, 'Já fiz: digitar um cardio').click();
  await page.getByLabel('Tempo', { exact: true }).fill('25');
  await botao(page, 'Fechar').click();
  await expect(botao(page, 'Sair sem salvar')).toBeVisible();
  await botao(page, 'Continuar editando').click();
  await expect(page.getByLabel('Tempo', { exact: true })).toHaveValue('25');
});
