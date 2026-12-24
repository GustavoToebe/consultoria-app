import { expect, test, type Page } from '@playwright/test';

import type { AvisoDePausa, FinanceiroDoAluno } from '../src/api/financeiroTipos';
import { CLARO } from '../src/tema/tokens';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, json, sessao, simularApi } from './api-falsa';
import { estadoFinanceiro, rotasDoFinanceiro } from './financeiro-falso';
import { caixaParada } from './layoutEstavel';

/**
 * Aviso prévio da pausa automática (30/11, `docs/planos/inadimplencia.md`, item 4 do aluno): com `avisoDePausa` no `GET
 * /aluno/financeiro`, o Início mostra "Pausa do acesso" em "Suas pendências" (antes do "Pagamento em aberto", levando à Conta)
 * e o "Meu plano" traz o mesmo texto no topo, em atenção (âmbar, não erro). Só informa: sem botão de pagar no aviso. Sem
 * aviso, nada. Hoje fixo em 19/10/2026. Só dados fictícios.
 */

const VENCIDA = {
  id: 'c0000000-0000-4000-8000-000000000031',
  tipo: 'MENSALIDADE' as const,
  competencia: '2026-10-05',
  vencimento: '2026-10-05',
  valorCentavos: 25_000,
  situacao: 'ABERTA' as const,
  vencida: true,
  pagoEm: null,
  forma: null,
  descricao: null,
};

const financeiroComAviso = (avisoDePausa: AvisoDePausa | null): FinanceiroDoAluno => ({
  plano: {
    contratacaoId: 'ct-31',
    planoNome: 'Consultoria Mensal',
    valorCentavos: 25_000,
    periodicidade: 'MENSAL',
    situacao: 'ATIVA',
    proximoVencimento: '2026-11-05',
    terminoVigencia: null,
    diasRestantesVigencia: null,
    linkDePagamento: null,
  },
  abertas: [VENCIDA],
  historico: [],
  pagamentoOnline: false,
  formasDePagamento: ['MANUAL'],
  avisoDePausa,
});

const rgbCss = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;

async function capturar(page: Page, nome: string) {
  const pasta = process.env.SWARM_CAPTURAS_DIR;
  if (pasta) await page.screenshot({ path: `${pasta}/${nome}.png`, fullPage: false });
}

async function abrirComAviso(page: Page, largura: number, aviso: AvisoDePausa | null) {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  return simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO, { pagamentosHabilitados: true })),
    ...rotasDoFinanceiro(estadoFinanceiro()),
    'GET /aluno/financeiro': (_p, route) => json(route, financeiroComAviso(aviso)),
  });
}

const CASOS: { aviso: AvisoDePausa; texto: string; selo: string }[] = [
  { aviso: { pausaEm: '2026-10-22', diasRestantes: 3, valorCentavos: 25_000 }, texto: 'Seu acesso será pausado em 3 dias se a mensalidade de R$ 250,00 não for paga', selo: 'Pausa em 22/10' },
  { aviso: { pausaEm: '2026-10-20', diasRestantes: 1, valorCentavos: 25_000 }, texto: 'Seu acesso será pausado em 1 dia se a mensalidade de R$ 250,00 não for paga', selo: 'Pausa em 20/10' },
  { aviso: { pausaEm: '2026-10-19', diasRestantes: 0, valorCentavos: 25_000 }, texto: 'Seu acesso será pausado hoje se a mensalidade de R$ 250,00 não for paga', selo: 'Pausa hoje' },
];

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    for (const { aviso, texto, selo } of CASOS) {
      test(`faltando ${aviso.diasRestantes} dia(s): pendência no Início (antes do pagamento) e o aviso em atenção no topo do "Meu plano"`, async ({ page }) => {
        const { errosDaPagina } = await abrirComAviso(page, largura, aviso);
        await page.goto('/aluno');

        const pendencias = page.getByRole('link', { name: /Pausa do acesso|Pagamento em aberto/ });
        await expect(pendencias).toHaveCount(2);
        const pausa = pendencias.first();
        await expect(pausa).toContainText('Pausa do acesso');
        await expect(pausa).toContainText(texto);
        await expect(pausa).toContainText(selo);
        await expect(pendencias.nth(1)).toContainText('Pagamento em aberto');
        await expect(page.getByRole('button', { name: /pagar/i })).toHaveCount(0);
        if (largura === 390 && aviso.diasRestantes === 3) await capturar(page, 'aviso-previo-de-pausa-inicio-390');

        // A pendência leva à Conta, onde o "Meu plano" repete o aviso no topo, em âmbar (texto em `atencao`, tema claro).
        await pausa.click();
        await expect(page).toHaveURL(/\/aluno\/conta/);
        // O Início pode continuar montado (escondido) atrás da Conta, com o mesmo texto na pendência: só o visível.
        const alerta = page.getByText(texto, { exact: true }).filter({ visible: true });
        await expect(alerta).toHaveCount(1);
        await expect(alerta).toBeVisible();
        await expect.poll(() => alerta.evaluate((e) => getComputedStyle(e).color)).toBe(rgbCss(CLARO.atencao));
        const topoDoAlerta = (await caixaParada(alerta))!.y;
        const topoDoPlano = (await caixaParada(page.getByText('Consultoria Mensal', { exact: true }).filter({ visible: true })))!.y;
        expect(topoDoAlerta).toBeLessThan(topoDoPlano);
        if (largura === 390 && aviso.diasRestantes === 3) await capturar(page, 'aviso-previo-de-pausa-meu-plano-390');
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
        expect(errosDaPagina).toEqual([]);
      });
    }

    test('sem aviso: nem pendência de pausa nem aviso no "Meu plano"', async ({ page }) => {
      const { errosDaPagina } = await abrirComAviso(page, largura, null);
      await page.goto('/aluno');
      await expect(page.getByRole('link', { name: /Pagamento em aberto/ })).toBeVisible();
      await expect(page.getByRole('link', { name: /Pausa do acesso/ })).toHaveCount(0);
      await page.goto('/aluno/conta');
      await expect(page.getByText('Consultoria Mensal', { exact: true }).filter({ visible: true })).toBeVisible();
      await expect(page.getByText(/Seu acesso será pausado/)).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });
  });
}
