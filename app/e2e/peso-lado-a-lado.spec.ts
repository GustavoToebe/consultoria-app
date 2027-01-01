import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import type { AlunoDetalhe, RegistroPeso } from '../src/api/tipos';
import { ALUNO, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { API_DA_REVISAO, ID_DA_REVISAO } from './sem-faixa-vazia/dados-a/revisao';

/**
 * Cartão Peso (23/12): no cartão largo a lista e o gráfico ficam lado a lado, sem abas, no mesmo topo e na mesma base; quem
 * decide é a largura do cartão. No estreito e no celular, as abas de sempre. Dados fictícios.
 */
const ID = 'a0000000-0000-4000-8000-000000000002';
const FICHA: AlunoDetalhe = {
  id: ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

/** `n` registros semanais, do mais recente ao mais antigo; `observacoes`: em quais (0 = o mais recente). */
function registros(n: number, observacoes: number[] = []): RegistroPeso[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${n - i}`, data: new Date(Date.UTC(2026, 11, 14 - i * 7)).toISOString().slice(0, 10), pesoKg: 80 + ((n - i) % 5) * 0.6,
    variacao: i === n - 1 ? null : 0.6, observacao: observacoes.includes(i) ? 'Observação fictícia do dia' : null, metaDoPeso: 'REDUZIR',
  }));
}

async function preparar(page: Page, largura: number, usuarioId: string, preferencias: object) {
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00-03:00'));
  await page.setViewportSize({ width: largura, height: 1000 });
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [usuarioId, JSON.stringify(preferencias)]);
}

async function abrirFicha(page: Page, largura: number, inicial: RegistroPeso[], preferencias: object = {}, extra: RespostasApi = {}, cicloHabilitado = false) {
  await preparar(page, largura, TREINADOR.id, preferencias);
  let pesos = [...inicial];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { cicloHabilitado })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ID}`]: { corpo: FICHA },
    [`GET /alunos/${ID}/pesos`]: (_p, route) => json(route, pesos),
    [`DELETE /alunos/${ID}/pesos/{id}`]: (p, route) => {
      pesos = pesos.filter((r) => r.id !== p.caminho.split('/').pop());
      return route.fulfill({ status: 204 });
    },
    [`POST /alunos/${ID}/pesos`]: (p, route) => {
      const c = p.corpo as { data: string; pesoKg: number };
      pesos = [{ id: 'novo', data: c.data, pesoKg: c.pesoKg, variacao: null, observacao: null }, ...pesos];
      return json(route, pesos);
    },
    ...extra,
  });
  await page.goto(`/treinador/alunos/${ID}?aba=evolucao`);
  await expect(page.getByLabel('Registros de peso').getByText('Mais recente').or(page.getByLabel('Registros de peso').getByText('14/12/2026')).first()).toBeVisible();
  return api;
}

const cartaoDoPeso = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Peso', exact: true }) }).first();
const abaDoGrafico = (page: Page) => cartaoDoPeso(page).getByRole('tab', { name: 'Gráfico', exact: true });
const imagem = (page: Page) => page.getByRole('img', { name: /^Gráfico de peso/ });

/** Topo, base e bordas da coluna da lista e da do gráfico, pelo que está desenhado nelas (caixa da tabela, botão, legenda). */
async function medir(page: Page) {
  return page.getByTestId('peso-lado-a-lado').evaluate((linha) => {
    const [lista, grafico] = [...linha.children];
    const fundo = (e: Element) => Math.max(...[...e.querySelectorAll('*')].filter((n) => !n.closest('[aria-hidden="true"]') && getComputedStyle(n).position !== 'absolute' && !n.parentElement?.closest('[tabindex="0"]')).map((n) => n.getBoundingClientRect().bottom));
    const cartao = linha.closest('[data-testid="cartao"]') as HTMLElement;
    const caixa = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, largura: r.width, altura: r.height, fim: r.right }; };
    return {
      lista: { ...caixa(lista), base: fundo(lista), topo: lista.firstElementChild!.getBoundingClientRect().top },
      grafico: { ...caixa(grafico), base: fundo(grafico), topo: grafico.firstElementChild!.getBoundingClientRect().top },
      linha: linha.getBoundingClientRect().height,
      cartao: { ...caixa(cartao), base: cartao.getBoundingClientRect().bottom },
    };
  });
}

/** Sem abas, mesmo topo, mesma base (até 1 px), o gráfico até a borda do cartão e nada sobrando embaixo. */
async function conferirLadoALado(page: Page, larguraDaLista = 500) {
  await expect(page.getByLabel('Registros de peso')).toBeVisible();
  await expect(imagem(page)).toBeVisible();
  await expect(imagem(page)).toHaveAttribute('aria-label', /na lista ao lado\.$/);
  await expect(abaDoGrafico(page)).toHaveCount(0);
  const m = await medir(page);
  expect(Math.abs(m.lista.topo - m.grafico.topo)).toBeLessThanOrEqual(1);
  expect(Math.abs(m.lista.base - m.grafico.base)).toBeLessThanOrEqual(1);
  expect(m.lista.largura).toBe(larguraDaLista);
  expect(m.grafico.largura).toBeGreaterThanOrEqual(360);
  // O recuo do cartão (20) e a borda.
  expect(m.cartao.fim - m.grafico.fim).toBeLessThanOrEqual(22);
  expect(m.cartao.base - m.grafico.base).toBeLessThanOrEqual(22);
  await semEstourar(page);
  return m;
}

const semEstourar = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

async function capturar(page: Page, nome: string) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  mkdirSync(pasta, { recursive: true });
  await cartaoDoPeso(page).screenshot({ path: join(pasta, `${nome}.png`) });
}

for (const largura of [1280, 1366, 1920, 2560, 3440]) {
  test(`ficha ${largura}px: lista e gráfico juntos, na mesma base, com 1, 2, 5 e 30 registros`, async ({ page }) => {
    const { errosDaPagina } = await abrirFicha(page, largura, registros(5));
    const cinco = await conferirLadoALado(page);
    await capturar(page, `ficha-${largura}-5`);
    for (const n of [1, 2, 30]) {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await abrirFicha(page, largura, registros(n));
      const m = await conferirLadoALado(page);
      await expect(imagem(page).locator('circle')).toHaveCount(n);
      // Poucos registros: a altura mínima do gráfico; as linhas da lista não esticam.
      if (n < 5) {
        expect(m.grafico.altura).toBeGreaterThanOrEqual(240);
        // De 2560 em diante a Evolução tem duas colunas e o cartão sozinho numa delas estica até a base da outra.
        if (largura < 2560) expect(m.grafico.altura).toBeLessThanOrEqual(cinco.grafico.altura);
        const linha = await page.getByLabel('Registros de peso').getByRole('row').nth(1).boundingBox();
        expect(linha?.height ?? 0).toBeLessThan(70);
      }
      await capturar(page, `ficha-${largura}-${n}`);
    }
    expect(errosDaPagina).toEqual([]);
  });
}

test('"Mostrar todos" rola dentro da lista, com o cabeçalho fixo, sem crescer o cartão nem o gráfico', async ({ page }) => {
  // A observação está só num registro escondido: mostrar todos não pode mudar a altura das linhas de antes.
  await abrirFicha(page, 1280, registros(30, [20]));
  const antes = await conferirLadoALado(page);
  await page.getByRole('button', { name: 'Mostrar todos (30)' }).click();
  await expect(page.getByRole('button', { name: 'Mostrar só os últimos' })).toBeVisible();
  const depois = await conferirLadoALado(page);
  expect(depois.cartao.altura).toBe(antes.cartao.altura);
  expect(depois.grafico.altura).toBe(antes.grafico.altura);
  const tabela = page.getByRole('table', { name: 'Registros de peso' });
  const titulo = tabela.getByRole('columnheader', { name: 'Data' });
  const ultima = tabela.getByRole('button', { name: /^Excluir peso de/ }).last();
  await ultima.scrollIntoViewIfNeeded();
  await expect(ultima).toBeInViewport();
  const caixa = (await tabela.boundingBox())!;
  const linha = (await ultima.boundingBox())!;
  expect(linha.y + linha.height).toBeLessThanOrEqual(caixa.y + caixa.height + 1);
  expect(Math.abs((await titulo.boundingBox())!.y - caixa.y)).toBeLessThan(40);
  await capturar(page, 'ficha-1280-30-todos');
  await page.getByRole('button', { name: 'Mostrar só os últimos' }).click();
  expect((await conferirLadoALado(page)).cartao.altura).toBe(antes.cartao.altura);
});

test('observação cresce a lista e o gráfico acompanha', async ({ page }) => {
  await abrirFicha(page, 1280, registros(5));
  const sem = await conferirLadoALado(page);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await abrirFicha(page, 1280, registros(5, [1, 2, 3]));
  await expect(page.getByText('Observação: Observação fictícia do dia').first()).toBeVisible();
  const com = await conferirLadoALado(page);
  expect(com.lista.altura).toBeGreaterThan(sem.lista.altura);
  await capturar(page, 'ficha-1280-observacao');
});

test('gráficos desligados: a lista ocupa o cartão, com o aviso, e "Mostrar todos" não cresce o cartão', async ({ page }) => {
  await abrirFicha(page, 1920, registros(30), { graficos: false });
  await expect(cartaoDoPeso(page).getByText(/gráficos estão desligados/)).toBeVisible();
  await expect(imagem(page)).toHaveCount(0);
  await expect(abaDoGrafico(page)).toHaveCount(0);
  const cartao = (await cartaoDoPeso(page).boundingBox())!;
  const tabela = (await page.getByRole('table', { name: 'Registros de peso' }).boundingBox())!;
  expect(cartao.width - tabela.width).toBeLessThanOrEqual(44);
  await capturar(page, 'ficha-1920-sem-graficos');
  await page.getByRole('button', { name: 'Mostrar todos (30)' }).click();
  expect((await cartaoDoPeso(page).boundingBox())!.height).toBe(cartao.height);
  await semEstourar(page);
});

test('registrar e excluir atualizam a lista e o gráfico na hora, sem o cartão mudar de lugar', async ({ page }) => {
  const { errosDaPagina } = await abrirFicha(page, 1280, registros(2));
  await expect(imagem(page).locator('circle')).toHaveCount(2);
  const antes = await conferirLadoALado(page);
  // O gráfico remonta com o conjunto novo: nenhum quadro sem ele nem com o cartão em outra altura.
  await page.getByTestId('peso-lado-a-lado').evaluate((c) => {
    const w = window as unknown as { alturas: Set<number>; semGrafico: number };
    w.alturas = new Set(); w.semGrafico = 0;
    const olhar = () => {
      w.alturas.add(Math.round(c.getBoundingClientRect().height));
      if (!c.querySelector('[role="img"] circle')) w.semGrafico++;
      requestAnimationFrame(olhar);
    };
    olhar();
  });
  await page.getByRole('button', { name: 'Registrar peso' }).click();
  const folha = page.getByRole('dialog', { name: 'Registrar peso' });
  await folha.getByLabel('Data', { exact: true }).fill('18/12/2026');
  await folha.getByRole('textbox', { name: 'Peso (kg)', exact: true }).fill('79,9');
  await folha.getByRole('button', { name: 'Registrar', exact: true }).click();
  // O botão fica por cima do gráfico: com o mouse parado ali, fechar a folha destaca um ponto (um círculo a mais).
  await page.mouse.move(0, 0);
  await expect(imagem(page).locator('circle')).toHaveCount(3);
  await expect(page.getByLabel('Registros de peso').getByText('79,9 kg', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Excluir peso de 18/12/2026', exact: true }).click();
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await page.mouse.move(0, 0);
  await expect(imagem(page).locator('circle')).toHaveCount(2);
  await expect(page.getByLabel('Registros de peso').getByText('79,9 kg', { exact: true })).toHaveCount(0);
  const visto = await page.evaluate(() => { const w = window as unknown as { alturas: Set<number>; semGrafico: number }; return { alturas: [...w.alturas], semGrafico: w.semGrafico }; });
  expect(visto).toEqual({ alturas: [Math.round(antes.linha)], semGrafico: 0 });
  expect(errosDaPagina).toEqual([]);
});

test('o balão abre no ponto certo com o gráfico mais alto que o de sempre, pelo mouse e pelo teclado', async ({ page }) => {
  await abrirFicha(page, 1920, registros(12), { tema: 'ESCURO' });
  const m = await conferirLadoALado(page);
  expect(m.grafico.altura).toBeGreaterThan(400);
  const ponto = page.getByRole('button', { name: /^14\/12: / });
  await ponto.hover();
  const balao = page.getByText(/^14\/12\/2026 · /);
  await expect(balao).toBeVisible();
  // O ponto em foco (raio 6) está no meio do alvo, e o balão, encostado nele.
  const centro = async (l: ReturnType<Page['locator']>) => { const c = (await l.boundingBox())!; return { x: c.x + c.width / 2, y: c.y + c.height / 2 }; };
  const foco = await centro(imagem(page).locator('circle[r="6"]'));
  const caixa = (await balao.locator('..').boundingBox())!;
  const distancia = Math.min(Math.abs(caixa.y + caixa.height - foco.y), Math.abs(caixa.y - foco.y));
  expect(distancia).toBeLessThanOrEqual(14);
  const alvo = (await ponto.boundingBox())!;
  expect(foco.y).toBeGreaterThanOrEqual(alvo.y);
  expect(foco.y).toBeLessThanOrEqual(alvo.y + alvo.height);
  await capturar(page, 'ficha-1920-balao-escuro');
  await page.mouse.move(0, 0);
  await ponto.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByText(/^07\/12\/2026 · /)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText(/^07\/12\/2026 · /)).toHaveCount(0);
});

test('fases do ciclo: o botão fica em cima dos dois e vale para os dois', async ({ page }) => {
  await abrirFicha(page, 1280, registros(5), {}, {
    [`GET /alunos/${ID}/ciclo`]: { corpo: { situacao: 'COMPARTILHA', momento: null, duracaoHabitual: 28, mostrarFases: true, registros: [{ inicio: '2026-11-16', fim: '2026-11-20' }] } },
  }, true);
  const botao = page.getByRole('switch', { name: 'Mostrar fases do ciclo' });
  const lista = page.getByLabel('Registros de peso');
  await expect(botao).toBeVisible();
  if (!(await botao.isChecked())) await botao.click();
  const m = await conferirLadoALado(page);
  const caixa = (await botao.boundingBox())!;
  expect(caixa.y + caixa.height).toBeLessThanOrEqual(m.lista.topo);
  const fases = /^(Menstrual|Folicular|Ovulatória|Lútea)/;
  await expect(lista.getByText(fases).first()).toBeVisible();
  await expect(imagem(page).locator('rect').first()).toBeAttached();
  await capturar(page, 'ficha-1280-ciclo');
  await botao.click();
  await expect(lista.getByText(fases)).toHaveCount(0);
  await expect(imagem(page).locator('rect')).toHaveCount(0);
  await conferirLadoALado(page);
});

for (const largura of [360, 390, 430, 900]) {
  test(`cartão estreito (${largura}px): as abas de sempre, uma visão por vez`, async ({ page }) => {
    await abrirFicha(page, largura, registros(5));
    await expect(page.getByTestId('peso-lado-a-lado')).toHaveCount(0);
    await expect(imagem(page)).toHaveCount(0);
    await abaDoGrafico(page).click();
    await expect(imagem(page)).toHaveAttribute('aria-label', /na visão Lista\.$/);
    await expect(page.getByLabel('Registros de peso')).toHaveCount(0);
    // A altura de sempre do desenho.
    expect((await imagem(page).boundingBox())!.height).toBe(240);
    await semEstourar(page);
  });
}

test('quem decide é a largura do cartão: a mesma página troca de arranjo ao estreitar e volta', async ({ page }) => {
  await abrirFicha(page, 1920, registros(5));
  await conferirLadoALado(page);
  await page.setViewportSize({ width: 800, height: 1000 });
  await expect(abaDoGrafico(page)).toBeVisible();
  await expect(page.getByTestId('peso-lado-a-lado')).toHaveCount(0);
  await page.setViewportSize({ width: 1920, height: 1000 });
  await expect(page.getByTestId('peso-lado-a-lado')).toBeVisible();
  await conferirLadoALado(page);
});

for (const largura of [1280, 1920, 2560, 3440]) {
  test(`Histórico do aluno ${largura}px: sem corte nem vazio embaixo`, async ({ page }) => {
    await preparar(page, largura, ALUNO.id, {});
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/pesos': { corpo: registros(5) },
      'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
      'GET /aluno/avaliacoes-fisicas': { corpo: [] },
    });
    await page.goto('/aluno/historico?aba=corpo');
    await expect(page.getByLabel('Registros de peso').getByText('14/12/2026')).toBeVisible();
    await semEstourar(page);
    const lado = await page.getByTestId('peso-lado-a-lado').count();
    if (lado) await conferirLadoALado(page, 428);
    else {
      const cartao = (await cartaoDoPeso(page).boundingBox())!;
      const tabela = (await page.getByRole('table', { name: 'Registros de peso' }).boundingBox())!;
      expect(cartao.width - tabela.width).toBeLessThanOrEqual(44);
      expect(cartao.y + cartao.height - tabela.y - tabela.height).toBeLessThanOrEqual(22);
    }
    await capturar(page, `historico-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Evolução da revisão ${largura}px: sem corte nem vazio ao lado`, async ({ page }) => {
    await preparar(page, largura, TREINADOR.id, {});
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER', 'TREINO_LER', 'DIETA_LER'] })),
      ...API_DA_REVISAO,
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      ...Object.fromEntries(Object.keys(API_DA_REVISAO).filter((r) => r.endsWith('/pesos')).map((r) => [r, { corpo: registros(5) }])),
    });
    await page.goto(`/treinador/atualizacoes/${ID_DA_REVISAO}?aba=evolucao`);
    await expect(page.getByLabel('Registros de peso').getByText('14/12/2026')).toBeVisible();
    await semEstourar(page);
    const lado = await page.getByTestId('peso-lado-a-lado').count();
    const cartao = (await cartaoDoPeso(page).boundingBox())!;
    if (lado) await conferirLadoALado(page);
    else {
      const tabela = (await page.getByRole('table', { name: 'Registros de peso' }).boundingBox())!;
      expect(cartao.width - tabela.width).toBeLessThanOrEqual(44);
    }
    await capturar(page, `revisao-${largura}`);
  });
}
