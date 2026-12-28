import { expect, test } from '@playwright/test';

import type { AlunoDetalhe } from '../src/api/tipos';
import type { PlanoResponse } from '../src/api/financeiroTipos';
import { ALUNO, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { ALUNO_FINANCEIRO_ID, estadoDoResponsavel, estadoFinanceiro, rotasDoFinanceiro, rotasDoResponsavel, sessaoComFinanceiro } from './financeiro-falso';

/**
 * Capturas da folha de contratar (R1128-C47 e C51, 01/12; `docs/planos/financeiro-contratacao-01-12.md`): recorrente,
 * entrada + parcelas fixas (2.997,00 com 350,00 de entrada) e entrada + saldo livre, nos temas claro e escuro, em 390,
 * 1366, 1920 e 2560. Só roda com `CAPTURAS_PASTA` (pasta das imagens): é para olhar, não para conferir regra (isso é o
 * `financeiro-contrato-fechado.spec.ts`). Relógio em 19/10/2026; só dados fictícios.
 */

const PASTA = process.env.CAPTURAS_PASTA;
test.skip(!PASTA, 'Só com CAPTURAS_PASTA.');
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const FICHA: AlunoDetalhe = {
  id: ALUNO_FINANCEIRO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null, cpf: null, endereco: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

const PLANO: PlanoResponse = {
  id: 'b0000000-0000-4000-8000-0000000000d1', nome: 'Trimestral 2997', valorCentavos: 299_700, periodicidade: 'TRIMESTRAL', arquivado: false,
  criadoEm: '2026-10-01T12:00:00Z', versao: 0, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null, incluiTreino: true, incluiDieta: true,
};

for (const tema of ['CLARO', 'ESCURO'] as const) {
  for (const largura of [390, 1366, 1920, 2560]) {
    test(`folha de contratar em ${largura} ${tema.toLowerCase()}: recorrente, parcelas fixas e saldo livre`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 1000 });
      await fixarHoje(page);
      await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
      await simularApi(page, {
        ...(await sessaoComFinanceiro(page)), ...rotasDoFinanceiro(estadoFinanceiro({ planos: [{ ...PLANO }] })), ...rotasDoResponsavel(estadoDoResponsavel()),
        'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } }, [`GET /alunos/${ALUNO_FINANCEIRO_ID}`]: { corpo: FICHA },
      });
      await page.goto(`/treinador/alunos/${ALUNO_FINANCEIRO_ID}?aba=ficha`);
      await page.getByRole('button', { name: 'Contratar plano' }).click();
      const folha = page.getByRole('dialog', { name: 'Contratar plano' });
      await folha.getByRole('button', { name: /^Plano:/ }).click();
      await page.getByRole('radio', { name: /^Trimestral 2997/ }).click();
      const nome = (caso: string) => `${PASTA}/contratar-${caso}-${largura}-${tema.toLowerCase()}.png`;
      await expect(folha.getByLabel('Valor', { exact: true })).toHaveValue('R$\u00a02.997,00');
      await page.screenshot({ path: nome('recorrente') });

      const comoCobrar = folha.getByRole('radiogroup', { name: 'Como cobrar' });
      await comoCobrar.getByRole('radio', { name: /^Entrada \+ parcelas fixas/ }).click();
      await folha.getByLabel('Entrada', { exact: true }).fill('350,00');
      await expect(folha.getByText('A soma fecha com o valor total')).toBeVisible();
      await page.screenshot({ path: nome('parcelado') });
      await folha.getByText('A soma fecha com o valor total').scrollIntoViewIfNeeded();
      await page.screenshot({ path: nome('parcelado-fim') });

      await comoCobrar.getByRole('radio', { name: /^Entrada \+ saldo livre/ }).click();
      await expect(folha.getByText('A entrada cabe no valor total')).toBeVisible();
      await folha.getByRole('switch', { name: 'A entrada já foi paga' }).click();
      await folha.getByLabel('Total', { exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: nome('saldo-livre') });
    });
  }
}
