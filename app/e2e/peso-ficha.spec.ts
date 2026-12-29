import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, RegistroPeso } from '../src/api/tipos';
import { CLARO, ESCURO } from '../src/tema/tokens';
import { ALUNO, json, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Peso na ficha da equipe (peso-visual C2): resumo, histórico com observação como detalhe e coluna Ações, excluir pelo
 * `PainelConfirmacao` (data e valor) atualizando resumo, gráfico e diferenças, e a visão escolhida mantida. O Histórico do
 * aluno (só leitura) está em `peso-historico-aluno.spec.ts`; a cor pela meta, em `cor-da-variacao-do-peso.spec.ts`.
 * Dados fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

const PESOS: RegistroPeso[] = [
  { id: 'p3', data: '2026-10-26', pesoKg: 80.5, variacao: -0.7, observacao: null },
  { id: 'p2', data: '2026-10-19', pesoKg: 81.2, variacao: 1.2, observacao: 'Depois do feriado' },
  { id: 'p1', data: '2026-10-12', pesoKg: 80, variacao: null, observacao: null },
];

const semEstourar = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

async function abrirFicha(page: Page, inicial: RegistroPeso[]) {
  // A Evolução abre nos últimos 12 meses: sem fixar o dia, os pesos do teste sairiam da lista com o tempo.
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00-03:00'));
  let pesos = [...inicial];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/pesos`]: (_p, route) => json(route, pesos),
    [`DELETE /alunos/${ALUNO_ID}/pesos/{id}`]: (p, route) => {
      const id = p.caminho.split('/').pop();
      // O servidor recalcula a variação do que fica (aqui, à mão): sem o p3, o p2 continua com +1,2 desde o p1.
      pesos = pesos.filter((r) => r.id !== id);
      return route.fulfill({ status: 204 });
    },
    [`POST /alunos/${ALUNO_ID}/pesos`]: (p, route) => {
      const c = p.corpo as { data: string; pesoKg: number };
      const anterior = [...pesos].sort((a, b) => b.data.localeCompare(a.data)).find((r) => r.data < c.data);
      const novo: RegistroPeso = { id: 'p4', data: c.data, pesoKg: c.pesoKg, variacao: anterior ? Math.round((c.pesoKg - anterior.pesoKg) * 100) / 100 : null, observacao: null };
      pesos = [novo, ...pesos];
      return json(route, pesos);
    },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
  return api;
}

/** Em 1280 o cartão da ficha é largo: lista e gráfico juntos, sem abas (23/12). No celular, a aba. */
async function verVisao(page: Page, largura: number, visao: 'Lista' | 'Gráfico') {
  if (largura < 1280) await page.getByRole('tab', { name: visao }).click();
  else await expect(page.getByRole('tab', { name: 'Gráfico' })).toHaveCount(0);
}

for (const largura of [390, 1280]) {
  test(`ficha: resumo, observação como detalhe, Ações e excluir pelo painel atualizam tudo em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrirFicha(page, PESOS);
    const lista = page.getByLabel('Registros de peso');
    await expect(lista.getByText('80,5 kg', { exact: true })).toBeVisible();
    await lista.scrollIntoViewIfNeeded();
    await expect(page.getByLabel('Último registro: 80,5 kg em 26/10/2026', { exact: true })).toBeVisible();
    // Um "Registrar peso" só (o do cabeçalho do cartão).
    await expect(page.getByRole('button', { name: 'Registrar peso' })).toHaveCount(1);
    // A observação é detalhe do registro que a tem; nada de coluna "Obs" com "—".
    await expect(lista.getByText('Observação: Depois do feriado', { exact: true })).toBeVisible();
    await expect(lista.getByText('—', { exact: true })).toHaveCount(0);
    await expect(lista.getByText('Obs', { exact: true })).toHaveCount(0);
    if (largura >= 1280) await expect(lista.getByText('Ações', { exact: true })).toBeVisible();
    else await expect(page.getByRole('list', { name: 'Registros de peso' })).toBeVisible();

    // A lixeira tem alvo de 44 px nos dois modos.
    const lixeira = page.getByRole('button', { name: 'Excluir peso de 26/10/2026', exact: true });
    const caixa = await lixeira.boundingBox();
    expect(caixa?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(44);
    await semEstourar(page);

    // Gráfico com 3 pontos; no celular, volta à Lista para excluir.
    await verVisao(page, largura, 'Gráfico');
    await expect(page.getByRole('img', { name: /^Gráfico de peso com 3 registros/ }).locator('circle')).toHaveCount(3);
    await verVisao(page, largura, 'Lista');

    // Excluir: o painel diz data e valor; cancelar não apaga nada.
    await page.getByRole('button', { name: 'Excluir peso de 26/10/2026', exact: true }).click();
    await expect(page.getByText('Excluir este registro de peso?', { exact: true })).toBeVisible();
    await expect(page.getByText('26/10/2026 · 80,5 kg', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    expect(pedidos.filter((p) => p.metodo === 'DELETE')).toEqual([]);
    await page.getByRole('button', { name: 'Excluir peso de 26/10/2026', exact: true }).click();
    await page.getByRole('button', { name: 'Excluir', exact: true }).click();

    // Depois: resumo, diferenças e gráfico saem da lista nova (a visão mantida está no teste do Gráfico, abaixo).
    await expect(page.getByLabel('Último registro: 81,2 kg em 19/10/2026', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Desde o registro anterior: subiu 1,2 kg, comparado a 80,0 kg em 12/10/2026', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Excluir peso de 26/10/2026', exact: true })).toHaveCount(0);
    // A lixeira saiu da tela: o foco não cai no body, vai ao "Registrar peso" do cartão.
    await expect(page.getByRole('button', { name: 'Registrar peso' })).toBeFocused();
    expect(pedidos.filter((p) => p.metodo === 'DELETE').map((p) => p.caminho)).toEqual([`/alunos/${ALUNO_ID}/pesos/p3`]);
    await verVisao(page, largura, 'Gráfico');
    await expect(page.getByRole('img', { name: /^Gráfico de peso com 2 registros/ }).locator('circle')).toHaveCount(2);
    await semEstourar(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`ficha: registrar com o Gráfico aberto mantém o Gráfico e mostra o ponto novo em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await abrirFicha(page, PESOS);
    await verVisao(page, largura, 'Gráfico');
    await expect(page.getByRole('img', { name: /^Gráfico de peso com 3 registros/ }).locator('circle')).toHaveCount(3);

    await page.getByRole('button', { name: 'Registrar peso' }).click();
    const folha = page.getByRole('dialog', { name: 'Registrar peso' });
    await folha.getByLabel('Data', { exact: true }).fill('02/11/2026');
    await folha.getByRole('textbox', { name: 'Peso (kg)', exact: true }).fill('79,9');
    await folha.getByRole('button', { name: 'Registrar', exact: true }).click();
    await expect(folha).toHaveCount(0);

    await expect(page.getByRole('img', { name: /^Gráfico de peso com 4 registros/ }).locator('circle')).toHaveCount(4);
    if (largura < 1280) {
      // A visão não volta sozinha para a Lista: o Gráfico continua e já tem o ponto novo.
      await expect(page.getByRole('tab', { name: 'Gráfico' })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('tab', { name: 'Lista' })).toHaveAttribute('aria-selected', 'false');
      await expect(page.getByLabel('Registros de peso')).toHaveCount(0);
    } else {
      // Lado a lado, a lista também já tem o registro novo.
      await expect(page.getByLabel('Registros de peso').getByText('79,9 kg', { exact: true })).toBeVisible();
    }
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/alunos/${ALUNO_ID}/pesos`).map((p) => p.corpo)).toEqual([{ data: '2026-11-02', pesoKg: 79.9, observacao: null }]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`ficha sem registro: vazio compacto e um só "Registrar peso" em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { errosDaPagina } = await abrirFicha(page, []);
    await expect(page.getByText('Nenhum registro de peso.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Registrar peso' })).toHaveCount(1);
    await expect(page.getByLabel(/^Último registro/)).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Gráfico' })).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });
}

// "Desde o começo" (peso-visual D8): quatro registros, com o primeiro fora dos últimos 30 dias. Meta: reduzir.
const QUATRO: RegistroPeso[] = ([
  ['a4', '2026-12-16', 108.5, -1.5], ['a3', '2026-12-02', 110, -1], ['a2', '2026-11-25', 111, 0.1], ['a1', '2026-10-01', 110.9, null],
] as const).map(([id, data, pesoKg, variacao]) => ({ id, data, pesoKg, variacao, observacao: null, metaDoPeso: 'REDUZIR' }));
const TOTAL = 'Desde o começo: desceu 2,4 kg, comparado a 110,9 kg em 01/10/2026';

/** As três caixas do resumo, com o número de cada uma numa linha só e nada passando da largura da caixa. */
async function caixas(page: Page) {
  const tres = [page.getByLabel(/^Último registro:/), page.getByLabel(/^Desde o registro anterior:/), page.getByLabel(/^Desde o começo:/)];
  await tres[0].scrollIntoViewIfNeeded();
  for (const caixa of tres) {
    expect(await caixa.evaluate((e) => [e, ...e.querySelectorAll('*')].every((n) => n.scrollWidth <= n.clientWidth + 1))).toBe(true);
  }
  const numeros = [tres[0].getByText('108,5 kg', { exact: true }), tres[1].getByText('▼ −1,5 kg', { exact: true }), tres[2].getByText('▼ −2,4 kg', { exact: true })];
  const alturas = await Promise.all(numeros.map(async (n) => (await n.boundingBox())!.height));
  expect(Math.max(...alturas) - Math.min(...alturas)).toBeLessThan(6);
  return Promise.all(tres.map(async (c) => (await c.boundingBox())!));
}

for (const [largura, altura] of [[390, 844], [1280, 900], [1920, 1080], [2560, 1080]]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`ficha: "Desde o começo" no resumo, em terços no computador e embaixo no celular (${largura}, ${tema})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
      const { errosDaPagina } = await abrirFicha(page, QUATRO);
      await expect(page.getByLabel(TOTAL, { exact: true })).toBeVisible();
      await expect(page.getByText('110,9 kg em 01/10/2026', { exact: true })).toBeVisible();
      const [ultimo, anterior, comeco] = await caixas(page);
      expect(Math.abs(anterior.y - comeco.y)).toBeLessThan(1);
      if (largura === 390) {
        expect(anterior.y).toBeGreaterThanOrEqual(ultimo.y + ultimo.height);
        expect(Math.abs(anterior.width - comeco.width)).toBeLessThan(1);
      } else {
        expect(Math.abs(ultimo.y - anterior.y)).toBeLessThan(1);
        expect(Math.abs(ultimo.width - comeco.width)).toBeLessThan(2);
      }
      const cor = await page.getByLabel(TOTAL, { exact: true }).getByText('▼ −2,4 kg', { exact: true }).evaluate((e) => getComputedStyle(e).color);
      const sucesso = (tema === 'CLARO' ? CLARO : ESCURO).sucesso;
      expect(cor).toBe(`rgb(${[1, 3, 5].map((i) => parseInt(sucesso.slice(i, i + 2), 16)).join(', ')})`);
      await semEstourar(page);
      if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/ficha-${largura}-${tema}.png` });
      expect(errosDaPagina).toEqual([]);
    });
  }
}

for (const tamanho of ['GRANDE', 'EXTRA'] as const) {
  test(`ficha: "Desde o começo" no celular com texto ${tamanho}, sem cortar número nem data`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tamanhoTexto: t })), [TREINADOR.id, tamanho]);
    const { errosDaPagina } = await abrirFicha(page, QUATRO);
    await expect(page.getByLabel(TOTAL, { exact: true })).toBeVisible();
    const [ultimo, anterior, comeco] = await caixas(page);
    expect(anterior.y).toBeGreaterThanOrEqual(ultimo.y + ultimo.height);
    expect(comeco.y).toBeGreaterThanOrEqual(ultimo.y + ultimo.height);
    await semEstourar(page);
    if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/ficha-390-${tamanho}.png` });
    expect(errosDaPagina).toEqual([]);
  });
}

test('ficha: o total ignora o período, e excluir o primeiro ou registrar atualiza na hora; com 2 registros some (1280px)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const { errosDaPagina } = await abrirFicha(page, QUATRO);
  const total = page.getByLabel(/^Desde o começo:/);
  await page.getByRole('radiogroup', { name: 'Período da Evolução' }).getByRole('radio', { name: '30 dias', exact: true }).click();
  await expect(page.getByLabel('Registros de peso').getByText('01/10/2026', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel(TOTAL, { exact: true })).toBeVisible();
  await page.getByRole('radiogroup', { name: 'Período da Evolução' }).getByRole('radio', { name: 'Tudo', exact: true }).click();

  const excluir = async (data: string) => {
    await page.getByRole('button', { name: `Excluir peso de ${data}`, exact: true }).click();
    await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  };
  await excluir('01/10/2026');
  await expect(total).toHaveAccessibleName('Desde o começo: desceu 2,5 kg, comparado a 111,0 kg em 25/11/2026');

  await page.getByRole('button', { name: 'Registrar peso' }).click();
  const folha = page.getByRole('dialog', { name: 'Registrar peso' });
  await folha.getByLabel('Data', { exact: true }).fill('17/12/2026');
  await folha.getByRole('textbox', { name: 'Peso (kg)', exact: true }).fill('112');
  await folha.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(total).toHaveAccessibleName('Desde o começo: subiu 1,0 kg, comparado a 111,0 kg em 25/11/2026');

  await excluir('17/12/2026');
  await excluir('16/12/2026');
  await expect(page.getByLabel('Último registro: 110,0 kg em 02/12/2026', { exact: true })).toBeVisible();
  await expect(total).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});
