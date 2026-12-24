import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe } from '../src/api/tipos';
import type { RespostasApi } from './api-falsa';
import { fixarHoje } from './aluno';
import { abrirRota, ACESSO_TOTAL } from './sem-faixa-vazia/base';
import { apiDaFicha, ID_DA_FICHA } from './sem-faixa-vazia/dados-a/ficha';
import { maiorVazioNosCartoes, VAZIO_MAXIMO_NO_CARTAO } from './sem-faixa-vazia/vazio-nos-cartoes';
import { caixaParada } from './layoutEstavel';

/**
 * O cartão Identificação do formulário da ficha em grade (21/12: Nome; Data de nascimento · CPF; Sexo na largura toda), a idade ao lado da data, o selo de dado sensível no rótulo do CPF e o cartão sem área vazia. Relógio de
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
    pronta: 'Atualização a cada', api: apiComNascimento(nascimento),
  }, { largura, altura: 900, nome: String(largura) }, false);
}

const caixa = async (page: Page, rotulo: string) => (await caixaParada(page.getByLabel(rotulo, { exact: true }).first()))!;

for (const largura of [1280, 1920]) {
  test(`grade de 2 colunas: data de nascimento e CPF na mesma linha, sexo na largura toda em ${largura}px`, async ({ page }) => {
    await abrirEdicao(page, largura);
    // A grade decide as colunas pela largura medida dela: espera o primeiro desenho assentar.
    await expect.poll(async () => (await caixa(page, 'Data de nascimento (opcional)')).width < (await caixa(page, 'Nome')).width * 0.6).toBe(true);
    const nome = await caixa(page, 'Nome');
    const data = await caixa(page, 'Data de nascimento (opcional)');
    const sexo = (await caixaParada(page.getByRole('radiogroup', { name: 'Sexo' }).or(page.getByLabel('Sexo', { exact: true })).first()))!;
    const cpf = await caixa(page, 'CPF (opcional)');
    // Nome na largura toda; data e CPF lado a lado, na mesma altura e largura; sexo embaixo, na largura toda.
    expect(nome.width).toBeGreaterThan(data.width * 1.6);
    expect(Math.abs(cpf.y - data.y)).toBeLessThan(1);
    expect(cpf.x).toBeGreaterThan(data.x + data.width - 1);
    expect(Math.abs(cpf.width - data.width)).toBeLessThan(2);
    expect(sexo.y).toBeGreaterThan(data.y + data.height);
    expect(Math.abs(sexo.width - nome.width)).toBeLessThan(2);
  });
}

test('em 390 px a grade vira uma coluna', async ({ page }) => {
  await abrirEdicao(page, 390);
  const data = await caixa(page, 'Data de nascimento (opcional)');
  const sexo = (await caixaParada(page.getByText('Sexo', { exact: true }).first()))!;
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

test('dado sensível sem repetir (21/12): um selo no CPF e um no título do Objetivo, com a dica, e nenhuma frase embaixo', async ({ page }) => {
  await abrirEdicao(page, 1280);
  const selos = page.getByRole('button', { name: 'Dado sensível', exact: true });
  await expect(selos).toHaveCount(2);
  for (const selo of await selos.all()) await expect(selo).toHaveAccessibleDescription('Só membros com permissão de dados sensíveis veem.');
  await expect(page.getByText(/só membros com permissão de dados sensíveis veem/i).filter({ visible: true })).toHaveCount(0);
  // O selo abre a dica no toque.
  await selos.first().click();
  await expect(page.getByText('Só membros com permissão de dados sensíveis veem.', { exact: true }).filter({ visible: true })).toHaveCount(1);
  // A data: uma frase só, sobre o que os colegas veem; a consequência no ⓘ.
  await expect(page.getByText('Não aparece para outros alunos.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sobre Data de nascimento' })).toHaveAccessibleDescription('Menor de 18 anos, ou sem data, começa com o perfil reservado na comunidade.');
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
