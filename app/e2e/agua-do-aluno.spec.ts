import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, AguaRegistrada, PlanoResumo, RegistroAguaEnvio } from '../src/api/tipos';
import { dietaFalsa, fixarHoje, sessaoDeAluno } from './aluno';
import { PALETA_DA_AGUA } from '../src/tema/tokens';
import { ALUNO, erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Água do dia (docs/planos/agua-do-aluno.md; desde 18/12 com recipientes, lista e meta do aluno,
 * docs/planos/agua-recipientes-18-12.md, e o spec `agua-recipientes.spec.ts`): o aluno soma pelos recipientes contra a
 * "Água por dia" da dieta, na mesma fila de envio das séries; sem meta na dieta o cartão aparece sem barra; o treinador vê
 * os últimos 7 dias na ficha. O relógio fica em segunda-feira, 19/10/2026 (meio-dia em Brasília). Dados fictícios.
 */

async function abrirComoAluno(page: Page, largura: number, extra: RespostasApi, caminho: string, agua = 3 as number | null) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const enviados: RegistroAguaEnvio[] = [];
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/dieta': { corpo: dietaFalsa(4, agua) },
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'POST /aluno/agua': async (pedido, route) => {
      const lote = (pedido.corpo as { registros: RegistroAguaEnvio[] }).registros;
      enviados.push(...lote);
      await json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    ...extra,
  });
  await page.goto(caminho);
  return { ...api, enviados };
}

const COPO = 'Somar Copo, 250 ml';
const GARRAFA = 'Somar Garrafa, 500 ml';

/** "Água de hoje" sempre empilhada (25/11): título, números, barra e botões em coluna, os botões embaixo dos números. */
async function esperarEmpilhada(page: Page) {
  const caixa = async (l: import('@playwright/test').Locator) => (await l.boundingBox())!;
  const titulo = await caixa(page.getByRole('heading', { name: 'Água de hoje' }));
  const numeros = await caixa(page.getByText(/ de 3,00 L$/));
  const copo = await caixa(page.getByRole('button', { name: COPO }));
  const garrafa = await caixa(page.getByRole('button', { name: GARRAFA }));
  expect(titulo.y + titulo.height).toBeLessThanOrEqual(numeros.y);
  expect(copo.y).toBeGreaterThanOrEqual(numeros.y + numeros.height);
  expect(garrafa.y).toBeGreaterThanOrEqual(numeros.y + numeros.height);
}

for (const largura of [390, 1280]) {
  test(`aluno soma pelos recipientes e remove um registro, hoje e em outro dia, e vai na fila (${largura}px)`, async ({ page }) => {
    const { enviados, naoTratadas, errosDaPagina } = await abrirComoAluno(page, largura, {}, '/aluno/dieta');
    const cartao = page.getByRole('heading', { name: 'Água de hoje' });
    await expect(cartao).toBeVisible();
    await expect(page.getByText('Nenhum registro neste dia.')).toBeVisible();
    await expect(page.getByText('0 ml de 3,00 L')).toBeVisible();
    await esperarEmpilhada(page);

    await page.getByRole('button', { name: COPO }).click();
    await expect(page.getByText('250 ml de 3,00 L')).toBeVisible();
    await page.getByRole('button', { name: GARRAFA }).click();
    await expect(page.getByText('750 ml de 3,00 L')).toBeVisible();
    // Errou: tocar no registro pergunta na própria linha e remove (sem "desfazer").
    await page.getByRole('button', { name: '12:00, 250 ml. Remover' }).click();
    await expect(page.getByText('Remover 250 ml das 12:00?')).toBeVisible();
    await page.getByRole('button', { name: 'Remover', exact: true }).click();
    await expect(page.getByText('500 ml de 3,00 L')).toBeVisible();
    await expect(page.getByRole('button', { name: '12:00, 250 ml. Remover' })).toHaveCount(0);

    // Vai na fila 2 s depois da última marcação, com o dia inteiro (um registro só, um id; o total é a soma da lista).
    await expect.poll(() => enviados.length, { timeout: 15_000 }).toBeGreaterThan(0);
    await expect.poll(() => enviados[enviados.length - 1].aguaMl, { timeout: 15_000 }).toBe(500);
    expect(enviados[enviados.length - 1].registros?.map((r) => r.ml)).toEqual([500]);
    expect(new Set(enviados.map((r) => r.id)).size).toBe(1);
    expect(enviados[enviados.length - 1].data).toBe('2026-10-19');

    // Outro dia: o chip do dia abre a água dele, que é outro registro.
    await page.getByRole('radio', { name: 'Água, 18/10' }).click();
    await expect(page.getByRole('heading', { name: 'Água em 18/10' })).toBeVisible();
    await page.getByRole('button', { name: COPO }).click();
    await expect(page.getByText('250 ml de 3,00 L')).toBeVisible();
    await expect.poll(() => enviados.some((r) => r.data === '2026-10-18'), { timeout: 15_000 }).toBe(true);
    expect(enviados.find((r) => r.data === '2026-10-18')?.id).not.toBe(enviados[0].id);
    // O ✓ do chip diz que o dia tem registro.
    await expect(page.getByRole('radio', { name: 'Água, 19/10, hoje, com registro' })).toBeVisible();

    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('Início: cartão compacto de hoje com o que já está no servidor', async ({ page }) => {
  const servidor: AguaRegistrada[] = [{ data: '2026-10-19', aguaMl: 1500, registros: [] }];
  const { errosDaPagina } = await abrirComoAluno(page, 390, { 'GET /aluno/agua': { corpo: servidor } }, '/aluno');
  await expect(page.getByRole('heading', { name: 'Água de hoje' })).toBeVisible();
  await expect(page.getByText('1,50 L de 3,00 L')).toBeVisible();
  await expect(page.getByText('Meta definida pelo seu treinador')).toBeVisible();
  // Mesmo no Início os botões ficam embaixo dos números (nunca ao lado).
  await esperarEmpilhada(page);
  // Compacto: sem os outros dias, sem "Outro valor" e sem a lista do dia.
  await expect(page.getByRole('radio', { name: /Água, 18\/10/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Outro valor' })).toHaveCount(0);
  // O botão do treino de hoje continua à vista na primeira tela do celular.
  expect(errosDaPagina).toEqual([]);
});

// Mudou de propósito em 18/12 (docs/planos/agua-recipientes-18-12.md): sem "Água por dia" o cartão aparece (a meta do
// aluno pode valer); sem nenhuma meta, sem barra e com o convite para definir a dele.
test('sem "Água por dia" na dieta o cartão aparece sem barra e convida a definir a meta', async ({ page }) => {
  await abrirComoAluno(page, 390, {}, '/aluno', null);
  await expect(page.getByText('Seu treinador ainda não publicou um plano alimentar.')).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Dieta, 4 refeições/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Água de hoje' })).toBeVisible();
  await expect(page.getByText('0 ml', { exact: true })).toBeVisible();
  await page.goto('/aluno/dieta');
  await expect(page.getByRole('heading', { name: 'Dieta', level: 1 })).toBeVisible();
  const cartao = cartaoDaAgua(page);
  await expect(cartao.getByText('Sem meta de água')).toBeVisible();
  await expect(cartao.getByRole('progressbar')).toHaveCount(0);
  await expect(cartao.getByRole('link', { name: 'Definir minha meta' })).toBeVisible();
});

test('sem internet a água fica na fila e a Conta mostra que está aguardando envio', async ({ page }) => {
  await abrirComoAluno(page, 1280, { 'POST /aluno/agua': erroApi(503, 'Servidor fora do ar.') }, '/aluno/dieta');
  await page.getByRole('button', { name: COPO }).click();
  await expect(page.getByText('250 ml de 3,00 L')).toBeVisible();
  await page.getByRole('link', { name: 'Conta' }).first().click();
  // Conta (04/12): o estado vem no selo da Sincronização ("Sem conexão — 1 salvo no aparelho"), sem a frase de antes.
  await expect(page.getByText(/aguardando envio|salvo no aparelho/).first()).toBeVisible({ timeout: 15_000 });
});

const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 15, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const DIETA_ATIVA = {
  id: 'd0000000-0000-4000-8000-000000000002', alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta', inicio: '2026-10-05', fim: '2026-11-01',
  ativo: true, versaoPublicada: 1, publicadoEm: '2026-10-05T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
} as unknown as PlanoResumo;

for (const largura of [390, 1280]) {
  test(`treinador vê a água dos últimos 7 dias na ficha (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await fixarHoje(page);
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'DIETA_LER'] })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
      [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
      [`GET /alunos/${ALUNO_ID}/agua`]: { corpo: [{ data: '2026-10-19', aguaMl: 1500 }, { data: '2026-10-17', aguaMl: 0 }] },
      [`GET /alunos/${ALUNO_ID}/planos-dieta`]: { corpo: [DIETA_ATIVA] },
      [`GET /planos-dieta/${DIETA_ATIVA.id}/versoes/1`]: { corpo: dietaFalsa(4, 3).dieta },
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=acompanhamento`);
    await expect(page.getByRole('heading', { name: 'Água', exact: true })).toBeVisible();
    await expect(page.getByText('Registrou 2 de 7 dias')).toBeVisible();
    await expect(page.getByRole('img', { name: '19/10 · 1,5 L de 3,0 L (6 copos)' })).toBeVisible();
    await expect(page.getByRole('img', { name: '17/10 · 0,0 L de 3,0 L (nenhum copo)' })).toBeVisible();
    // Dia sem registro é coluna vazia tracejada, nunca zero.
    await expect(page.getByRole('img', { name: /· sem registro$/ })).toHaveCount(5);
    const pedido = pedidos.find((p) => p.caminho === `/alunos/${ALUNO_ID}/agua`);
    expect(pedido?.busca.get('de')).toBe('2026-10-13');
    expect(pedido?.busca.get('ate')).toBe('2026-10-19');
    expect(errosDaPagina).toEqual([]);
  });
}

// Guia de 11/11, pág. 33: sem nenhuma marcação na semana, uma frase no lugar de sete linhas de "—"; com a meta da
// dieta, ela é dita; sem dieta publicada em uso, a frase diz isso (e nunca soa como "não cumpriu").
for (const largura of [390, 1280]) {
  for (const comDieta of [true, false]) {
    test(`treinador: água sem registro vira uma frase ${comDieta ? 'com a meta da dieta' : 'sem dieta em uso'} (${largura}px)`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await fixarHoje(page);
      const { errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'DIETA_LER'] })),
        'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
        'GET /inscricoes': { corpo: { itens: [], total: 0 } },
        [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
        [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
        [`GET /alunos/${ALUNO_ID}/agua`]: { corpo: [] },
        [`GET /alunos/${ALUNO_ID}/planos-dieta`]: { corpo: comDieta ? [DIETA_ATIVA] : [] },
        [`GET /planos-dieta/${DIETA_ATIVA.id}/versoes/1`]: { corpo: dietaFalsa(4, 3).dieta },
      });
      await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=acompanhamento`);
      await expect(page.getByRole('heading', { name: 'Água', exact: true })).toBeVisible();
      if (comDieta) await expect(page.getByText('Nenhum registro nos últimos 7 dias · meta 3,0 L', { exact: true })).toBeVisible();
      else {
        await expect(page.getByText('Nenhum registro nos últimos 7 dias', { exact: true })).toBeVisible();
        await expect(page.getByText(/^Sem dieta publicada em uso/)).toBeVisible();
      }
      // As sete linhas de dia somem: nem "Hoje · 19/10" nem os traços.
      await expect(page.getByText('Hoje · 19/10')).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

// Item 7 da Água (27/11): o cartão "Água de hoje" do aluno usa o azul-água do token (`PALETA_DA_AGUA`, o mesmo do gráfico da
// ficha) na gota, na barra e na borda dos botões de somar; o número fica na cor do texto.
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const cartaoDaAgua = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Água de hoje' }) });
const comTema = (page: Page, tema: 'ESCURO' | 'CLARO') =>
  page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [ALUNO.id, tema] as const);

for (const [tema, variante] of [['ESCURO', 'escuro'], ['CLARO', 'claro']] as const) {
  for (const caminho of ['/aluno', '/aluno/dieta']) {
    test(`"Água de hoje" em ${caminho} (1280, ${variante}): gota, barra e borda do "+" na cor da água, o número na do texto`, async ({ page }) => {
      await comTema(page, tema);
      const { errosDaPagina } = await abrirComoAluno(page, 1280, { 'GET /aluno/agua': { corpo: [{ data: '2026-10-19', aguaMl: 1500 }] } }, caminho);
      const cartao = cartaoDaAgua(page);
      await expect(cartao.getByText('1,50 L de 3,00 L')).toBeVisible();
      const lido = await cartao.evaluate((el) => {
        const gota = Array.from(el.querySelectorAll('svg')).find((s) => !s.closest('[role="button"], button'))!;
        const traco = gota.querySelector('path, circle, line') ?? gota;
        return {
          gota: getComputedStyle(traco).stroke,
          barra: getComputedStyle(el.querySelector('[role="progressbar"] > div')!).backgroundColor,
          numero: getComputedStyle(el.querySelector('[aria-live="polite"] > div')!).color,
        };
      });
      const borda = await cartao.getByRole('button', { name: COPO }).evaluate((b) => getComputedStyle(b).borderTopColor);
      const agua = rgb(PALETA_DA_AGUA[variante]);
      expect(lido).toEqual({ gota: agua, barra: agua, numero: lido.numero });
      expect(borda).toBe(agua);
      expect(lido.numero).not.toBe(agua);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

// Capturas do cartão (item 7), só com `E2E_CAPTURAS` (fora do git): nada marcado (o "−" desabilitado), 1 dia e 5 dias (hoje na meta).
const CENARIOS_DA_AGUA: [string, AguaRegistrada[]][] = [
  ['vazio', []],
  ['1-dia', [{ data: '2026-10-19', aguaMl: 750 }]],
  ['5-dias', [['2026-10-19', 3000], ['2026-10-18', 2000], ['2026-10-17', 1250], ['2026-10-16', 3250], ['2026-10-15', 500]].map(([data, aguaMl]) => ({ data: String(data), aguaMl: Number(aguaMl) }))],
];
for (const largura of [1280, 1920]) {
  for (const tema of ['ESCURO', 'CLARO'] as const) {
    test(`capturas do "Água de hoje" (${largura}, ${tema.toLowerCase()})`, async ({ browser, baseURL }) => {
      const pasta = process.env.E2E_CAPTURAS;
      test.skip(!pasta, 'só com E2E_CAPTURAS');
      test.setTimeout(120_000);
      for (const [nome, registros] of CENARIOS_DA_AGUA) {
        for (const [aba, caminho] of [['inicio', '/aluno'], ['dieta', '/aluno/dieta']]) {
          // Um contexto por cenário: a água marcada fica no aparelho e misturaria os cenários.
          const contexto = await browser.newContext({ baseURL, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
          const page = await contexto.newPage();
          await comTema(page, tema);
          await abrirComoAluno(page, largura, { 'GET /aluno/agua': { corpo: registros } }, caminho);
          await expect(cartaoDaAgua(page).getByText(/ de 3,00 L$/)).toBeVisible();
          if (registros.length) await expect(cartaoDaAgua(page).getByText('0 ml de 3,00 L')).toHaveCount(0);
          await page.waitForTimeout(500);
          await cartaoDaAgua(page).screenshot({ path: `${pasta}/agua-${aba}-${nome}-${largura}-${tema.toLowerCase()}.png` });
          await contexto.close();
        }
      }
    });
  }
}
