import { expect, test, type Page } from '@playwright/test';

import type { FormasDeRecebimento, RecebimentoOnline } from '../src/api/financeiroTipos';
import { TEXTO_COMBINE_COM_O_TREINADOR } from '../src/dominio/financeiro';
import { estadoDasFormas } from '../src/dominio/formasDeRecebimento';
import {
  FALTA_SALVAR_A_INFINITETAG, financeiroDeExemplo, SITUACOES_DA_PREVIA, WHATSAPP_DE_EXEMPLO, type SituacaoDaPrevia,
} from '../src/dominio/previaDoRecebimento';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, simularApi, TREINADOR } from './api-falsa';
import {
  ALUNO_FINANCEIRO_ID, estadoFinanceiro, FORMAS_COM_PIX, FORMAS_PADRAO, RECEBIMENTO_CONFIGURADO, RECEBIMENTO_NAO_CONFIGURADO, rotasDoFinanceiro, sessaoComFinanceiro,
} from './financeiro-falso';

/**
 * "O que o aluno vê" da aba Recebimento, refeita em 22/12 (`docs/planos/previa-do-recebimento-22-12.md`): as peças reais do aluno
 * nas quatro situações, seguindo as formas da tela antes de salvar, sem abrir link nem chamar a API. Capturas em `E2E_CAPTURAS`
 * (fora do repositório) ou na pasta do teste. Relógio em 19/10/2026; só dados fictícios, API simulada.
 */
const CAPTURAS = process.env.E2E_CAPTURAS;
const HOJE = '2026-10-19';
const SEM_FORMA: FormasDeRecebimento = { ...FORMAS_PADRAO, infinitePay: false };
const SO_PIX: FormasDeRecebimento = { ...FORMAS_COM_PIX, infinitePay: false, linkProprio: false };

async function capturar(page: Page, nome: string) {
  await page.screenshot({ path: CAPTURAS ? `${CAPTURAS}/${nome}.png` : test.info().outputPath(`${nome}.png`), fullPage: true });
}

async function abrir(page: Page, formas: FormasDeRecebimento, recebimento: RecebimentoOnline = RECEBIMENTO_CONFIGURADO, tema: 'CLARO' | 'ESCURO' = 'CLARO') {
  await fixarHoje(page);
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  const api = await simularApi(page, {
    ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estadoFinanceiro({ formas: { ...formas }, recebimento: { ...recebimento } })),
  });
  await page.goto('/treinador/financeiro?aba=recebimento');
  await expect(desenho(page)).toBeVisible();
  return api;
}

const cartao = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'O que o aluno vê', exact: true }) });
const desenho = (page: Page) => page.getByRole('img', { name: /^Prévia, / });
const tela = (page: Page) => page.getByTestId('tela-da-previa');
const escolher = (page: Page, rotulo: string) => cartao(page).getByRole('radio', { name: rotulo, exact: true }).click();
const campoDaTag = (page: Page) => page.getByLabel('InfiniteTag', { exact: true });
const linhas = (texto: string) => texto.split('\n').map((l) => l.trim()).filter(Boolean).join('\n');

test('as quatro situações têm o mesmo texto, na mesma ordem, da tela real do aluno com os mesmos dados', async ({ page, browser }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const { errosDaPagina } = await abrir(page, FORMAS_COM_PIX);
  const naPrevia = {} as Record<SituacaoDaPrevia, string>;
  for (const { valor, rotulo } of SITUACOES_DA_PREVIA) {
    await escolher(page, rotulo);
    await expect(desenho(page)).toHaveAccessibleName(new RegExp(`^Prévia, ${rotulo}:`));
    naPrevia[valor] = linhas(await tela(page).innerText());
  }
  expect(new Set(Object.values(naPrevia)).size).toBe(4);
  expect(errosDaPagina).toEqual([]);

  const formas = {
    estado: estadoDasFormas(FORMAS_COM_PIX), infinitePay: { naInstalacao: true, configurada: true }, overtrainingPay: { naInstalacao: false, ativa: false },
  };
  for (const { valor } of SITUACOES_DA_PREVIA) {
    const contexto = await browser.newContext({ viewport: { width: 390, height: 900 } });
    const aluno = await contexto.newPage();
    await fixarHoje(aluno);
    const sessao = await sessaoDeAluno(aluno);
    const eu = (sessao['GET /eu'] as { corpo: Record<string, unknown> }).corpo;
    await simularApi(aluno, {
      ...sessao, ...rotasDoFinanceiro(estadoFinanceiro()),
      'GET /eu': { corpo: {
        ...eu, pagamentosHabilitados: true, whatsappDaConsultoria: WHATSAPP_DE_EXEMPLO,
        aluno: { id: ALUNO_FINANCEIRO_ID, nome: ALUNO.nome, acessoDesativadoMotivo: valor === 'PAUSADO' ? 'ATRASO' : null },
      } },
      'GET /aluno/financeiro': { corpo: financeiroDeExemplo(valor, formas, HOJE) },
    });
    await aluno.goto('/aluno/conta');
    await expect(aluno.getByText(valor === 'PAUSADO' ? 'Seu acesso está pausado' : 'Plano mensal').first()).toBeVisible();
    await expect.poll(async () => linhas(await aluno.locator('body').innerText()), { message: valor }).toContain(naPrevia[valor]);
    await contexto.close();
  }
});

test('a forma de pagamento segue o que está ao lado: InfinitePay, só Pix e nenhuma', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const { errosDaPagina } = await abrir(page, FORMAS_PADRAO);
  await expect(tela(page).getByText('Pagar', { exact: true })).toBeVisible();
  await expect(cartao(page).getByText('Ainda não salvo')).toHaveCount(0);
  await expect(cartao(page).getByRole('button', { name: 'Ver como ficaria' })).toHaveCount(0);

  // Desligar muda na hora, sem salvar, com o selo.
  await page.getByRole('switch', { name: 'InfinitePay' }).click();
  await expect(tela(page).getByText(TEXTO_COMBINE_COM_O_TREINADOR)).toBeVisible();
  await expect(tela(page).getByText('Pagar', { exact: true })).toHaveCount(0);
  await expect(cartao(page).getByText('Ainda não salvo')).toBeVisible();
  // Voltar ao salvo tira o selo.
  await page.getByRole('switch', { name: 'InfinitePay' }).click();
  await expect(cartao(page).getByText('Ainda não salvo')).toHaveCount(0);
  expect(errosDaPagina).toEqual([]);
});

test('só Pix: o aluno vê o "Copiar código Pix", e a chave não aparece na prévia', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await abrir(page, SO_PIX);
  await expect(tela(page).getByText('Copiar código Pix')).toBeVisible();
  await expect(tela(page).getByText(/exemplo\.invalid/)).toHaveCount(0);
  await expect(tela(page).getByText(TEXTO_COMBINE_COM_O_TREINADOR)).toHaveCount(0);
});

test('falta a InfiniteTag: aviso com link que leva ao campo; digitada e não salva, o botão já aparece com o selo', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const { pedidos } = await abrir(page, FORMAS_PADRAO, RECEBIMENTO_NAO_CONFIGURADO);
  await expect(cartao(page).getByText(FALTA_SALVAR_A_INFINITETAG)).toBeVisible();
  await expect(tela(page).getByText('Pagar', { exact: true })).toHaveCount(0);

  await cartao(page).getByRole('link', { name: 'Ir para a InfiniteTag' }).click();
  await expect(campoDaTag(page)).toBeFocused();
  await campoDaTag(page).fill('treino.exemplo');
  await expect(tela(page).getByText('Pagar', { exact: true })).toBeVisible();
  await expect(cartao(page).getByText('Ainda não salvo')).toBeVisible();
  await expect(cartao(page).getByText(FALTA_SALVAR_A_INFINITETAG)).toHaveCount(0);
  await campoDaTag(page).fill('');
  await expect(cartao(page).getByText(FALTA_SALVAR_A_INFINITETAG)).toBeVisible();
  expect(pedidos.filter((p) => p.metodo !== 'GET' && p.caminho !== '/auth/refresh')).toEqual([]);
});

test('"Ver como ficaria" mostra o botão de pagar só como exemplo: não liga nem salva nada', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const { pedidos } = await abrir(page, SEM_FORMA, RECEBIMENTO_NAO_CONFIGURADO);
  await expect(cartao(page).getByText('Com a InfinitePay, o aluno paga direto por aqui')).toBeVisible();
  await cartao(page).getByRole('button', { name: 'Ver como ficaria' }).click();
  await expect(tela(page).getByText('Pagar', { exact: true })).toBeVisible();
  await expect(cartao(page).getByText('Exemplo com a InfinitePay')).toBeVisible();
  await expect(page.getByRole('switch', { name: 'InfinitePay' })).not.toBeChecked();
  await cartao(page).getByRole('button', { name: 'Voltar ao que está configurado' }).click();
  await expect(tela(page).getByText(TEXTO_COMBINE_COM_O_TREINADOR)).toBeVisible();
  expect(pedidos.filter((p) => p.metodo !== 'GET' && p.caminho !== '/auth/refresh')).toEqual([]);
});

test('nada da prévia abre link, chama a API ou entra no Tab, nas quatro situações', async ({ page, context }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  const { pedidos, errosDaPagina } = await abrir(page, FORMAS_COM_PIX);
  const antes = pedidos.length;
  const endereco = page.url();
  for (const { rotulo } of SITUACOES_DA_PREVIA) {
    await escolher(page, rotulo);
    // `inert` já barra o ponteiro e o foco; o clique do DOM passa por cima dele e prova que o toque não faz nada.
    const alvos = await tela(page).evaluate((no) => {
      const botoes = [...no.querySelectorAll<HTMLElement>('button, a, [role="button"], [role="link"]')];
      botoes.forEach((b) => { b.focus(); b.click(); });
      return { quantos: botoes.length, focou: no.contains(document.activeElement), inerte: !!no.closest('[inert]') };
    });
    expect(alvos.inerte).toBe(true);
    expect(alvos.focou).toBe(false);
    if (rotulo !== 'Paga') expect(alvos.quantos).toBeGreaterThan(0);
  }
  // Do segmento o Tab sai da prévia sem parar dentro dela.
  await cartao(page).getByRole('radio', { name: 'Paga', exact: true }).focus();
  await page.keyboard.press('Tab');
  expect(await tela(page).evaluate((no) => no.contains(document.activeElement))).toBe(false);
  await page.waitForTimeout(300);
  expect(pedidos.slice(antes)).toEqual([]);
  expect(context.pages()).toHaveLength(1);
  expect(page.url()).toBe(endereco);
  expect(errosDaPagina).toEqual([]);
});

test('trocar de situação não pisca: em nenhum quadro a prévia some ou fica vazia', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await abrir(page, FORMAS_PADRAO);
  await page.evaluate(() => {
    const w = window as unknown as { __vazios: number; __quadros: number };
    w.__vazios = 0; w.__quadros = 0;
    const olhar = () => {
      const no = document.querySelector<HTMLElement>('[data-testid="tela-da-previa"]');
      w.__quadros += 1;
      if (!no || no.offsetHeight < 80 || !no.innerText.trim()) w.__vazios += 1;
      requestAnimationFrame(olhar);
    };
    requestAnimationFrame(olhar);
  });
  for (const { rotulo } of [...SITUACOES_DA_PREVIA].reverse()) {
    await escolher(page, rotulo);
    await expect(desenho(page)).toHaveAccessibleName(new RegExp(`^Prévia, ${rotulo}:`));
  }
  const { vazios, quadros } = await page.evaluate(() => {
    const w = window as unknown as { __vazios: number; __quadros: number };
    return { vazios: w.__vazios, quadros: w.__quadros };
  });
  expect(quadros).toBeGreaterThan(3);
  expect(vazios).toBe(0);
});

for (const [largura, altura] of [[390, 844], [1280, 800], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440]] as const) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`guarda em ${largura}px (${tema.toLowerCase()}): altura pelo conteúdo, sem rolagem lateral nem corte nas quatro situações`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      const { errosDaPagina } = await abrir(page, SEM_FORMA, RECEBIMENTO_NAO_CONFIGURADO, tema);
      for (const { valor, rotulo } of SITUACOES_DA_PREVIA) {
        await escolher(page, rotulo);
        await expect(desenho(page)).toHaveAccessibleName(new RegExp(`^Prévia, ${rotulo}:`));
        const medidas = await cartao(page).evaluate((no) => {
          const base = (e: Element) => e.getBoundingClientRect().bottom;
          const dentro = no.querySelector('[data-testid="tela-da-previa"]')!;
          const moldura = dentro.closest('[role="img"]')!.parentElement!;
          const textos = [...no.querySelectorAll('*')].filter((e) => e.childElementCount === 0 && e.textContent?.trim());
          return {
            sobraNoCartao: base(no) - Math.max(base(moldura), ...textos.map(base)),
            sobraNaMoldura: base(moldura) - base(dentro),
            larguraDaMoldura: moldura.getBoundingClientRect().width,
            corte: dentro.scrollWidth - dentro.clientWidth,
            rolagem: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });
        expect(medidas.sobraNoCartao).toBeLessThanOrEqual(32);
        expect(medidas.sobraNaMoldura).toBeLessThanOrEqual(4);
        expect(medidas.larguraDaMoldura).toBeGreaterThan(240);
        expect(medidas.corte).toBeLessThanOrEqual(0);
        expect(medidas.rolagem).toBeLessThanOrEqual(0);
        if (valor === 'A_VENCER' || valor === 'PAUSADO') {
          await cartao(page).scrollIntoViewIfNeeded();
          await capturar(page, `previa-${largura}-${tema.toLowerCase()}-${valor.toLowerCase()}`);
        }
      }
      expect(errosDaPagina).toEqual([]);
    });
  }
}
