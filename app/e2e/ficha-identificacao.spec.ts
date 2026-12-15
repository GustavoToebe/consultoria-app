import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe } from '../src/api/tipos';
import type { RespostasApi } from './api-falsa';
import { fixarHoje } from './aluno';
import { abrirRota, ACESSO_TOTAL } from './sem-faixa-vazia/base';
import { apiDaFicha, ID_DA_FICHA } from './sem-faixa-vazia/dados-a/ficha';
import { maiorVazioNosCartoes, VAZIO_MAXIMO_NO_CARTAO } from './sem-faixa-vazia/vazio-nos-cartoes';

/**
 * Lote E (15/12): o cartão Identificação do formulário da ficha em grade de 2 colunas (Nome; Data de nascimento · Sexo;
 * CPF), a idade ao lado da data, o selo de dado sensível no rótulo do CPF e o cartão sem área vazia. Relógio de
 * `fixarHoje` (19/10/2026, Brasília). Só dados fictícios.
 */
const EU = { permissoes: [...ACESSO_TOTAL] };
const SEM_SENSIVEL = { permissoes: ACESSO_TOTAL.filter((p) => p !== 'ALUNO_SENSIVEL_LER' && p !== 'ALUNO_SENSIVEL_ALTERAR') };

function apiComNascimento(dataNascimento: string | null): RespostasApi {
  const api = apiDaFicha();
  const chave = `GET /alunos/${ID_DA_FICHA}`;
  const ficha = (api[chave] as { corpo: AlunoDetalhe }).corpo;
  return { ...api, [chave]: { corpo: { ...ficha, dataNascimento } } };
}

async function abrirEdicao(page: Page, largura: number, { nascimento = '2002-06-10' as string | null, eu = EU } = {}) {
  await abrirRota(page, {
    arquivo: 'treinador/alunos/[id]', nome: 'identificacao', caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=ficha&editar=1`, preparar: fixarHoje, eu,
    pronta: 'Dias para nova atualização (opcional)', api: apiComNascimento(nascimento),
  }, { largura, altura: 900, nome: String(largura) }, false);
}

const caixa = async (page: Page, rotulo: string) => (await page.getByLabel(rotulo, { exact: true }).first().boundingBox())!;

for (const largura of [1280, 1920]) {
  test(`grade de 2 colunas: data de nascimento e sexo na mesma linha, CPF à esquerda em ${largura}px`, async ({ page }) => {
    await abrirEdicao(page, largura);
    // A grade assenta um frame depois do primeiro desenho (o `onLayout` da identificação precisa de mais uma passada, mais lenta
    // com o endereço em grade ao lado, 15/12): mede de novo até assentar, com as mesmas condições.
    await expect(async () => {
      const nome = await caixa(page, 'Nome');
      const data = await caixa(page, 'Data de nascimento (opcional)');
      const sexo = (await page.getByRole('radiogroup', { name: 'Sexo' }).or(page.getByLabel('Sexo', { exact: true })).first().boundingBox())!;
      const cpf = await caixa(page, 'CPF (opcional)');
      // Nome na largura toda; data e sexo lado a lado; CPF embaixo da data, na mesma coluna e sem esticar.
      expect(nome.width).toBeGreaterThan(data.width * 1.6);
      expect(Math.abs(sexo.y - data.y)).toBeLessThan(40);
      expect(sexo.x).toBeGreaterThan(data.x + data.width - 1);
      expect(cpf.y).toBeGreaterThan(data.y + data.height);
      expect(Math.abs(cpf.x - data.x)).toBeLessThan(2);
      expect(Math.abs(cpf.width - data.width)).toBeLessThan(2);
    }).toPass();
  });
}

test('em 390 px a grade vira uma coluna', async ({ page }) => {
  await abrirEdicao(page, 390);
  const data = await caixa(page, 'Data de nascimento (opcional)');
  const sexo = (await page.getByText('Sexo', { exact: true }).first().boundingBox())!;
  expect(sexo.y).toBeGreaterThan(data.y + data.height);
});

test('a idade aparece ao lado da data (24 anos), conta o aniversário de hoje e some sem data', async ({ page }) => {
  await abrirEdicao(page, 1280);
  await expect(page.getByTestId('idade-do-aluno')).toHaveText('24 anos');
  const campo = page.getByLabel('Data de nascimento (opcional)', { exact: true }).first();
  // Aniversário hoje (19/10, Brasília): já fez.
  await campo.fill('19/10/2000');
  await expect(page.getByTestId('idade-do-aluno')).toHaveText('26 anos');
  await campo.fill('20/10/2000');
  await expect(page.getByTestId('idade-do-aluno')).toHaveText('25 anos');
  await campo.fill('');
  await expect(page.getByTestId('idade-do-aluno')).toHaveCount(0);
  // Data pela metade: sem idade.
  await campo.fill('10/06');
  await expect(page.getByTestId('idade-do-aluno')).toHaveCount(0);
});

test('aluno sem data de nascimento: sem idade', async ({ page }) => {
  await abrirEdicao(page, 1280, { nascimento: null });
  await expect(page.getByLabel('Data de nascimento (opcional)', { exact: true }).first()).toHaveValue('');
  await expect(page.getByTestId('idade-do-aluno')).toHaveCount(0);
});

test('o CPF tem o selo de dado sensível no rótulo (com a explicação no ⓘ) e não tem mais o parágrafo embaixo', async ({ page }) => {
  await abrirEdicao(page, 1280);
  await expect(page.getByText('Dado sensível', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Dado sensível' }).first()).toBeVisible();
  await expect(page.getByText('Dado sensível: só membros com permissão de dados sensíveis veem.', { exact: true })).toHaveCount(2);
  // As duas ocorrências são as de Objetivo e Observações (o parágrafo do CPF saiu); a da data virou a linha curta.
  await expect(page.getByText('Para o perfil na comunidade · só a equipe vê.', { exact: true })).toBeVisible();
  // O texto inteiro agora é a descrição do ⓘ do rótulo (fica no DOM para o leitor de tela), não um parágrafo à vista.
  await expect(page.getByText('Ajuda a definir o perfil do aluno na comunidade. Só a equipe vê.', { exact: true }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sobre Data de nascimento' })).toBeVisible();
});

test('perfil sem permissão de dados sensíveis não vê o CPF (como antes)', async ({ page }) => {
  await abrirEdicao(page, 1280, { eu: SEM_SENSIVEL });
  await expect(page.getByLabel('Data de nascimento (opcional)', { exact: true }).first()).toBeVisible();
  await expect(page.getByLabel('CPF (opcional)', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Dado sensível', { exact: true })).toHaveCount(0);
});

for (const largura of [1280, 1366, 1920, 2560, 3440]) {
  test(`o cartão Identificação fica na altura do conteúdo em ${largura}px`, async ({ page }) => {
    await abrirEdicao(page, largura);
    await page.evaluate(() => {
      const titulo = [...document.querySelectorAll('[data-testid="cartao"]')].find((c) => c.textContent?.startsWith('Identificação'));
      titulo?.setAttribute('data-e2e-identificacao', '');
    });
    const { vazio } = await maiorVazioNosCartoes(page, '[data-e2e-identificacao]');
    expect(vazio).toBeLessThanOrEqual(VAZIO_MAXIMO_NO_CARTAO);
  });
}
