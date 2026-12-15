import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, TagDaConsultoria, TagDeAluno } from '../src/api/tipos';
import { json, type RespostasApi } from './api-falsa';
import { fixarHoje } from './aluno';
import { abrirRota, ACESSO_TOTAL } from './sem-faixa-vazia/base';
import { apiDaFicha, ID_DA_FICHA } from './sem-faixa-vazia/dados-a/ficha';
import { maiorVazioNosCartoes, VAZIO_MAXIMO_NO_CARTAO } from './sem-faixa-vazia/vazio-nos-cartoes';

/**
 * Lote F (15/12): o cartão "Configuração do acompanhamento" do formulário da ficha. Grade (Responsável · Questionário; Tags;
 * Dias · próxima data), rótulos todos em cima, "Salva na hora" só no que grava na hora (com o "✓ Salvo" ao gravar), o
 * responsável e os dias só no Salvar, o selo de privacidade das tags e o padrão no placeholder. Relógio de `fixarHoje`
 * (19/10/2026, Brasília); padrão da consultoria de 30 dias. Só dados fictícios.
 */
const EU = { permissoes: [...ACESSO_TOTAL] };
const CONSULTORIA: TagDaConsultoria[] = [{ id: 't1', nome: 'Online', cor: 'AZUL', totalAlunos: 1, versao: 0 }];

interface Pedido { metodo: string; caminho: string; corpo: unknown }

async function abrirEdicao(page: Page, largura: number, { dias = 30 as number | null } = {}) {
  const api = apiDaFicha();
  const chave = `GET /alunos/${ID_DA_FICHA}`;
  const ficha: AlunoDetalhe = { ...(api[chave] as { corpo: AlunoDetalhe }).corpo, diasAtualizacao: dias, questionarioId: null, tags: [] };
  const pedidos: Pedido[] = [];
  const anota = (p: { corpo?: unknown; caminho: string }, metodo: string) => pedidos.push({ metodo, caminho: p.caminho, corpo: p.corpo });
  const rotas: RespostasApi = {
    ...api,
    [chave]: { corpo: ficha },
    'GET /responsaveis': { corpo: [{ id: 'u0000000-0000-4000-8000-0000000000a1', nome: 'Saraiva Fictício' }, { id: 'u0000000-0000-4000-8000-0000000000a2', nome: 'Bia Fictícia' }] },
    'GET /questionarios/opcoes': { corpo: [{ id: 'q1', nome: 'Padrão da consultoria', padrao: true }, { id: 'q2', nome: 'Atualização quinzenal', padrao: false }] },
    'GET /tags-de-alunos': { corpo: CONSULTORIA },
    [`PUT /alunos/${ID_DA_FICHA}/questionario`]: (p, r) => { anota(p, 'PUT'); return json(r, { ...ficha, questionarioId: (p.corpo as { questionarioId: string }).questionarioId }); },
    [`PUT /alunos/${ID_DA_FICHA}/tags`]: (p, r) => {
      anota(p, 'PUT');
      const tags: TagDeAluno[] = (p.corpo as { tagIds: string[] }).tagIds.map((id) => CONSULTORIA.find((t) => t.id === id)!).map(({ id, nome, cor }) => ({ id, nome, cor }));
      return json(r, tags);
    },
    [`PUT /alunos/${ID_DA_FICHA}`]: (p, r) => { anota(p, 'PUT'); return json(r, { ...ficha, ...(p.corpo as object) }); },
  };
  await abrirRota(page, {
    arquivo: 'treinador/alunos/[id]', nome: 'acompanhamento', caminho: `/treinador/alunos/${ID_DA_FICHA}?aba=ficha&editar=1`, preparar: fixarHoje, eu: EU,
    pronta: 'Dias para nova atualização (opcional)', api: rotas,
  }, { largura, altura: 900, nome: String(largura) }, false);
  return { pedidos };
}

const responsavel = (page: Page) => page.getByRole('button', { name: /^Treinador responsável: / });
const questionario = (page: Page) => page.getByRole('button', { name: /^Questionário de atualização: / });
const dias = (page: Page) => page.getByLabel('Dias para nova atualização (opcional)', { exact: true });
/** O cartão do formulário (a leitura dos Dados continua desenhada ao lado e repete os rótulos). */
const cartao = (page: Page) => page.getByTestId('cartao').filter({ has: page.getByRole('button', { name: /^Questionário de atualização: / }) }).last();

for (const largura of [1280, 1920, 2560]) {
  test(`grade: responsável e questionário na mesma linha (com o cartão largo), tags embaixo e dias com a próxima data em ${largura}px`, async ({ page }) => {
    await abrirEdicao(page, largura);
    // A grade tem duas colunas a partir de 480 px dela (`LARGURA_DA_GRADE_DUPLA`).
    const largo = (await page.getByTestId('grade-do-acompanhamento').boundingBox())!.width >= 480;
    // A grade decide as colunas pela largura medida dela: espera o primeiro desenho assentar.
    if (largo) await expect.poll(async () => Math.abs((await responsavel(page).boundingBox())!.y - (await questionario(page).boundingBox())!.y)).toBeLessThan(2);
    const r = (await responsavel(page).boundingBox())!;
    const q = (await questionario(page).boundingBox())!;
    const d = (await dias(page).boundingBox())!;
    const proxima = (await page.getByTestId('proxima-atualizacao').boundingBox())!;
    // Os três campos com a mesma altura, em qualquer arranjo.
    expect(Math.abs(r.height - q.height)).toBeLessThan(2);
    expect(Math.abs(r.height - d.height)).toBeLessThan(2);
    if (largo) {
      expect(Math.abs(r.y - q.y)).toBeLessThan(2);
      expect(q.x).toBeGreaterThan(r.x + r.width - 1);
      expect(proxima.x).toBeGreaterThan(d.x + d.width - 1);
    } else {
      // Estreito: uma coluna (o questionário embaixo do responsável).
      expect(q.y).toBeGreaterThan(r.y + r.height);
    }
    expect(d.y).toBeGreaterThan(q.y + q.height);
  });
}

test('rótulos todos em cima dos campos (nenhum embutido)', async ({ page }) => {
  await abrirEdicao(page, 1280);
  for (const [rotulo, campo] of [
    ['Treinador responsável', responsavel(page)], ['Questionário de atualização', questionario(page)], ['Dias para nova atualização (opcional)', dias(page)],
  ] as const) {
    const texto = (await cartao(page).getByText(rotulo, { exact: true }).first().boundingBox())!;
    const caixa = (await campo.boundingBox())!;
    expect(texto.y + texto.height).toBeLessThanOrEqual(caixa.y + 1);
    await expect(campo).not.toContainText(`${rotulo}:`);
  }
  const tags = (await cartao(page).getByText('Tags', { exact: true }).first().boundingBox())!;
  const busca = (await page.getByLabel('Adicionar tag ao aluno').boundingBox())!;
  expect(tags.y + tags.height).toBeLessThanOrEqual(busca.y + 1);
});

test('"Salva na hora" só no questionário e nas tags; ao trocar o questionário, "✓ Salvo" no rótulo e grava na hora', async ({ page }) => {
  const { pedidos } = await abrirEdicao(page, 1280);
  await expect(page.getByTestId('salva-na-hora')).toHaveCount(2);
  await expect(page.getByText('Troca na hora, sem esperar o Salvar.')).toHaveCount(0);
  await expect(page.getByText('Grava na hora, sem esperar o Salvar.')).toHaveCount(0);
  await questionario(page).click();
  await page.getByRole('option', { name: 'Atualização quinzenal' }).click();
  await expect(page.getByTestId('salvo-agora')).toHaveCount(1);
  await expect(page.getByTestId('salvo-agora')).toContainText('Salvo');
  expect(pedidos.filter((p) => p.caminho.endsWith('/questionario'))).toHaveLength(1);
  // Volta ao "Salva na hora" depois de um instante.
  await expect(page.getByTestId('salva-na-hora')).toHaveCount(2, { timeout: 5000 });
});

test('a tag nova grava na hora com o "✓ Salvo"', async ({ page }) => {
  const { pedidos } = await abrirEdicao(page, 1280);
  await page.getByLabel('Adicionar tag ao aluno').click();
  await page.getByRole('option', { name: /Online/ }).first().click();
  await expect(page.getByTestId('salvo-agora')).toHaveCount(1);
  expect(pedidos.filter((p) => p.caminho.endsWith('/tags'))).toHaveLength(1);
});

test('responsável e dias não têm selo e só gravam no Salvar', async ({ page }) => {
  const { pedidos } = await abrirEdicao(page, 1280);
  await responsavel(page).click();
  await page.getByRole('radio', { name: 'Bia Fictícia' }).click();
  await dias(page).fill('14');
  expect(pedidos).toHaveLength(0);
  await expect(page.getByTestId('salvo-agora')).toHaveCount(0);
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect.poll(() => pedidos.filter((p) => p.caminho === `/alunos/${ID_DA_FICHA}`).length).toBe(1);
  const corpo = pedidos.find((p) => p.caminho === `/alunos/${ID_DA_FICHA}`)!.corpo as { responsavelId: string; diasAtualizacao: number };
  expect(corpo.responsavelId).toBe('u0000000-0000-4000-8000-0000000000a2');
  expect(corpo.diasAtualizacao).toBe(14);
});

test('tags com o selo de privacidade no rótulo e a explicação inteira no ⓘ', async ({ page }) => {
  await abrirEdicao(page, 1280);
  await expect(page.getByText('Só a equipe vê', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Só a equipe vê' })).toBeVisible();
  await expect(page.getByText('Rótulos só da equipe: o aluno não vê. Não use para saúde.', { exact: true }).filter({ visible: true })).toHaveCount(0);
});

test('dias: o padrão no placeholder e a próxima data calculada, vazio e com valor', async ({ page }) => {
  await abrirEdicao(page, 1280, { dias: null });
  await expect(dias(page)).toHaveValue('');
  await expect(dias(page)).toHaveAttribute('placeholder', 'Padrão: 30 dias');
  // 19/10 + 30 dias contando o primeiro = 17/11.
  await expect(page.getByTestId('proxima-atualizacao')).toHaveText('Próxima atualização sugerida: 17/11');
  await dias(page).fill('10');
  await expect(page.getByTestId('proxima-atualizacao')).toHaveText('Próxima atualização sugerida: 28/10');
  await dias(page).fill('999');
  await expect(page.getByTestId('proxima-atualizacao')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sobre Dias para nova atualização' })).toBeVisible();
});

for (const largura of [1280, 1366, 1920, 2560, 3440]) {
  test(`o cartão fica na altura do conteúdo em ${largura}px`, async ({ page }) => {
    await abrirEdicao(page, largura);
    await page.evaluate(() => {
      const c = [...document.querySelectorAll('[data-testid="cartao"]')].find((x) => x.textContent?.startsWith('Configuração do acompanhamento'));
      c?.setAttribute('data-e2e-acompanhamento', '');
    });
    const { vazio } = await maiorVazioNosCartoes(page, '[data-e2e-acompanhamento]');
    expect(vazio).toBeLessThanOrEqual(VAZIO_MAXIMO_NO_CARTAO);
  });
}
