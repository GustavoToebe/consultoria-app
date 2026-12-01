import { expect, test } from '@playwright/test';

import { PERMISSOES_TREINADOR } from './api-falsa';
import { abrirAssistente, enviarPlanilha, prepararCobrancas } from './importacao-cobrancas-falsa';

/**
 * Importação de cobranças por planilha (R1128-C54, 01/12): o destino "Cobranças" só com FINANCEIRO_ALTERAR e o financeiro
 * ligado; a etapa 2 explica como o aluno é reconhecido (chave e regra fixas); a prévia traz as três contagens (casaram, não
 * casaram, com outro erro) e o motivo das linhas recusadas; o resultado diz quantas cobranças foram criadas e leva ao
 * Financeiro › Cobranças. API falsa e planilha fictícia; 390 e 1280, claro e escuro.
 */
for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`cobranças: do arquivo ao resultado em ${largura}px, tema ${tema.toLowerCase()}`, async ({ page }) => {
      const { naoTratadas, errosDaPagina, pedidos } = await prepararCobrancas(page, largura, { tema });
      await page.goto('/treinador/importacao');
      await abrirAssistente(page);
      const tela = page.locator('body');

      // Etapa 1: o arquivo reconhecido já marca o destino Cobranças, com os modelos para baixar.
      await enviarPlanilha(page);
      await expect(tela.getByText('Reconhecido: Cobranças, na aba “Dados”. Se não for, escolha outro destino.')).toBeVisible();
      await expect(tela.getByRole('radio', { name: 'Cobranças' })).toHaveAttribute('aria-checked', 'true');
      await expect(tela.getByRole('button', { name: 'Baixar modelo CSV' })).toBeVisible();
      await tela.getByRole('button', { name: 'Continuar' }).click();

      // Etapa 2: sem "Reconhecer pelo" nem "Se já existir": a regra é fixa e explicada.
      await expect(tela.getByText('Como o aluno é reconhecido')).toBeVisible();
      await expect(tela.getByText(/pelo e-mail e pelo CPF, só entre os alunos ativos/)).toBeVisible();
      await expect(tela.getByRole('button', { name: /^Reconhecer pelo/ })).toHaveCount(0);
      await tela.getByRole('button', { name: 'Continuar' }).click();

      // Etapa 3: o campo de cada coluna veio da API; tirar o e-mail e o CPF trava a validação com o motivo.
      await expect(tela.getByRole('button', { name: /Campo: E-mail do aluno/ })).toBeVisible();
      await expect(tela.getByRole('button', { name: /Campo: Valor/ })).toBeVisible();
      await tela.getByRole('button', { name: 'Validar' }).click();

      // Etapa 4: as três contagens e os motivos das recusadas, sem nada gravado.
      await expect(tela.getByLabel('Total: 15')).toBeVisible();
      await expect(tela.getByLabel('Casaram com um aluno: 12')).toBeVisible();
      await expect(tela.getByLabel('Não casaram (ficam de fora): 2')).toBeVisible();
      await expect(tela.getByLabel('Com outro erro (ficam de fora): 1')).toBeVisible();
      await expect(tela.getByText('Ao confirmar, a importação vai criar 10 cobranças (8 abertas e 2 pagas). 2 já foram importadas antes e ficam como estão.')).toBeVisible();
      await expect(tela.getByText(/^3 abertas já vencidas; 5 dentro da janela dos lembretes .*pausar o acesso dele ao app\.$/)).toBeVisible();
      await expect(tela.getByText('Linha 5 · E-mail do aluno (coluna “E-mail do aluno”): Aluno não encontrado entre os ativos.')).toBeVisible();
      await expect(tela.getByText(/Linha 12 · Valor \(coluna “Valor”\): Valor ambíguo/)).toBeVisible();
      expect(pedidos.confirmacoes).toBe(0);
      expect(pedidos.configuracao).toMatchObject({ chave: 'email_cpf', existentes: 'IGNORAR',
        mapeamento: { email: 0, cpf: 1, valor: 2, vencimento: 3, descricao: 4, situacao: 5, pagamento: 6, forma: 7 } });

      // Resultado: a frase, os números e o atalho para o Financeiro › Cobranças.
      await tela.getByRole('button', { name: 'Confirmar importação' }).click();
      await expect(tela.getByText('12 cobranças criadas, 3 linhas não importadas.')).toBeVisible();
      await expect(tela.getByLabel('Cobranças criadas: 12')).toBeVisible();
      await expect(tela.getByRole('link', { name: 'Ver em Financeiro › Cobranças' })).toHaveAttribute('href', /\/treinador\/financeiro\?aba=cobrancas/);
      expect(pedidos.confirmacoes).toBe(1);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('sem FINANCEIRO_ALTERAR, o destino Cobranças não aparece', async ({ page }) => {
  const { naoTratadas } = await prepararCobrancas(page, 1280, { permissoes: [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER'] });
  await page.goto('/treinador/importacao');
  await abrirAssistente(page);
  await enviarPlanilha(page);
  await expect(page.getByRole('radio', { name: 'Alunos' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Cobranças' })).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
});

test('com o financeiro desligado, o destino Cobranças não aparece', async ({ page }) => {
  await prepararCobrancas(page, 1280, { pagamentosHabilitados: false });
  await page.goto('/treinador/importacao');
  await abrirAssistente(page);
  await enviarPlanilha(page);
  await expect(page.getByRole('radio', { name: 'Alunos' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Cobranças' })).toHaveCount(0);
});
