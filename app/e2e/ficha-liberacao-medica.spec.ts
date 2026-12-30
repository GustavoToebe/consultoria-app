import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

import type { LiberacaoMedica } from '../src/api/tipos';
import { abrirCuidados, ID, liberacao } from './cuidados-falsos';
import { erroApi, json, PERMISSOES_TREINADOR } from './api-falsa';

/**
 * Liberação médica, no pé do cartão "Cuidados de saúde" (A1), e o segundo download da privacidade, "Anotações internas (só
 * equipe)". Data ou anexo, validade com selo de prazo, baixar com nome fixo, excluir com confirmação. É só registro: nenhum
 * texto diz que o aluno está liberado. Relógio em 19/10/2026. API simulada, só dados fictícios.
 */
const PDF = Buffer.from('%PDF-1.4\n%ficticio\n');
const LISTA = [
  liberacao('l1', { validade: '2027-03-10', arquivoTipo: 'PDF' }), liberacao('l2', { data: '2026-04-01', validade: '2026-10-31' }),
  liberacao('l3', { data: null, validade: '2026-09-01', arquivoTipo: 'JPEG' }), liberacao('l4', { data: '2026-02-01' }),
];
const registrar = async (page: Page) => {
  await page.getByRole('button', { name: 'Registrar liberação' }).click();
  return page.getByRole('dialog', { name: 'Registrar liberação médica' });
};

for (const largura of [390, 1280]) {
  test(`${largura}px: selos de validade, baixar com nome fixo e excluir só depois de confirmar`, async ({ page }) => {
    let lista: LiberacaoMedica[] = LISTA;
    const { pedidos, errosDaPagina } = await abrirCuidados(page, {
      largura, rotas: {
        [`GET /alunos/${ID}/liberacoes-medicas`]: (_p, route) => json(route, { arquivoHabilitado: true, liberacoes: lista }),
        [`GET /alunos/${ID}/liberacoes-medicas/{id}/arquivo`]: (_p, route) => route.fulfill({ status: 200, contentType: 'application/pdf', body: PDF }),
        [`DELETE /alunos/${ID}/liberacoes-medicas/{id}`]: (_p, route) => { lista = lista.slice(1); return route.fulfill({ status: 204 }); },
      },
    });
    const itens = page.getByRole('list', { name: 'Liberações médicas' }).getByRole('listitem');
    await expect(itens).toHaveCount(4);
    for (const [i, texto] of ['Válida até 10/03/2027', 'Vence em 12 dias', 'Vencida', 'Sem validade informada'].entries()) await expect(itens.nth(i)).toContainText(texto);
    await expect(page.getByText(/aluno (está )?liberado|\bseguro\b/i)).toHaveCount(0);
    if (process.env.CAPTURAS) {
      await page.getByRole('heading', { name: 'Liberação médica' }).evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: `${process.env.CAPTURAS}/liberacoes-${largura}.png` });
    }
    const baixado = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Baixar PDF: Liberação de 01/10/2026' }).click();
    expect((await baixado).suggestedFilename()).toBe('liberacao-medica.pdf');
    await page.getByRole('button', { name: 'Excluir: Liberação de 01/10/2026' }).click();
    const painel = page.getByRole('alertdialog', { name: 'Excluir esta liberação?' });
    await expect(painel).toContainText('O registro e o anexo são apagados.');
    expect(pedidos.filter((p) => p.metodo === 'DELETE')).toEqual([]);
    await painel.getByRole('button', { name: 'Excluir liberação' }).click();
    await expect(itens).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: registrar só com a data, e só com o anexo (sem mandar o nome do arquivo nem campo vazio)`, async ({ page }) => {
    const corpos: string[] = [];
    const { errosDaPagina } = await abrirCuidados(page, {
      largura, rotas: { [`POST /alunos/${ID}/liberacoes-medicas`]: (_p, route) => { corpos.push(route.request().postDataBuffer()?.toString('latin1') ?? ''); return json(route, liberacao('nova')); } },
    });
    await expect(page.getByText('Nenhuma liberação registrada.', { exact: true })).toBeVisible();
    let folha = await registrar(page);
    const salvar = folha.getByRole('button', { name: 'Salvar', exact: true });
    await expect(salvar).toBeDisabled();
    await folha.getByRole('button', { name: 'Usar hoje na Data' }).click();
    await folha.getByLabel('Validade (opcional)').fill('01/10/2026');
    await expect(salvar).toBeDisabled();
    await folha.getByLabel('Validade (opcional)').fill('10/03/2027');
    if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/folha-liberacao-${largura}.png` });
    await salvar.click();
    await expect(folha).toHaveCount(0);
    folha = await registrar(page);
    const seletor = page.waitForEvent('filechooser');
    await folha.getByRole('button', { name: 'Escolher arquivo' }).click();
    await (await seletor).setFiles({ name: 'nome-da-pessoa.pdf', mimeType: 'application/pdf', buffer: PDF });
    await expect(folha.getByText('nome-da-pessoa.pdf')).toBeVisible();
    await salvar.click();
    await expect(folha).toHaveCount(0);
    expect(corpos).toHaveLength(2);
    expect(corpos[0]).toMatch(/name="data"\r\n\r\n2026-10-19/);
    expect(corpos[0]).toMatch(/name="validade"\r\n\r\n2027-03-10/);
    expect(corpos[0]).not.toContain('name="arquivo"');
    expect(corpos[1]).toContain('filename="liberacao-medica.pdf"');
    expect(corpos[1]).not.toMatch(/nome-da-pessoa|name="(data|validade)"|null/);
    expect(errosDaPagina).toEqual([]);
  });
}

test('anexo desligado: só a data, com o aviso; o erro da API fica na folha', async ({ page }) => {
  await abrirCuidados(page, {
    largura: 1280, rotas: {
      [`GET /alunos/${ID}/liberacoes-medicas`]: { corpo: { arquivoHabilitado: false, liberacoes: [] } },
      [`POST /alunos/${ID}/liberacoes-medicas`]: erroApi(422, 'Revise os dados.', 'LIBERACAO_INVALIDA', [{ field: 'validade', message: 'Mensagem fictícia da validade.' }]),
    },
  });
  const folha = await registrar(page);
  await expect(folha.getByText('O envio de anexo está desligado agora. Registre pela data.', { exact: true })).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Escolher arquivo' })).toHaveCount(0);
  await folha.getByRole('button', { name: 'Usar hoje na Data' }).click();
  await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(folha.getByText('Mensagem fictícia da validade.')).toBeVisible();
  await expect(folha.getByLabel('Data', { exact: true })).toHaveValue('19/10/2026');
});

test('resposta perdida: salvar a liberação de novo manda a mesma chave; a seguinte, outra', async ({ page }) => {
  const chaves: (string | undefined)[] = [];
  await abrirCuidados(page, {
    largura: 1280, rotas: {
      [`POST /alunos/${ID}/liberacoes-medicas`]: (_p, route) => {
        chaves.push(/name="pedidoId"\r\n\r\n([0-9a-f-]{36})/.exec(route.request().postDataBuffer()?.toString('latin1') ?? '')?.[1]);
        return chaves.length === 1 ? json(route, erroApi(500, 'Falha fictícia.').corpo, 500) : json(route, liberacao('nova'));
      },
    },
  });
  let folha = await registrar(page);
  await folha.getByRole('button', { name: 'Usar hoje na Data' }).click();
  await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(folha.getByText('Falha fictícia.')).toBeVisible();
  await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(folha).toHaveCount(0);
  folha = await registrar(page);
  await folha.getByRole('button', { name: 'Usar hoje na Data' }).click();
  await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(folha).toHaveCount(0);
  expect(chaves[0]).toBeDefined();
  expect(chaves[1]).toBe(chaves[0]);
  expect(chaves[2]).not.toBe(chaves[0]);
});

test('anexo: acima de 10 MB o app avisa antes de enviar; abaixo envia, e o 413 do proxy (sem corpo) vira mensagem clara', async ({ page }) => {
  const pdf = (bytes: number) => { const b = Buffer.alloc(bytes, 0x20); b.write('%PDF-1.4\n'); return b; };
  const limite = 10 * 1024 * 1024;
  await abrirCuidados(page, { largura: 390, rotas: { [`POST /alunos/${ID}/liberacoes-medicas`]: (_p, route) => route.fulfill({ status: 413 }) } });
  const folha = await registrar(page);
  const escolher = async (nome: string, bytes: number) => {
    const seletor = page.waitForEvent('filechooser');
    await folha.getByRole('button', { name: 'Escolher arquivo' }).click();
    await (await seletor).setFiles({ name: nome, mimeType: 'application/pdf', buffer: pdf(bytes) });
  };
  await escolher('grande.pdf', limite + 1);
  await expect(folha.getByText('“grande.pdf” passa de 10 MB. Envie um PDF menor ou uma foto do documento.')).toBeVisible();
  await expect(folha.getByText('enviado ao salvar')).toHaveCount(0);
  await escolher('cabe.pdf', limite - 1);
  await expect(folha.getByText('cabe.pdf')).toBeVisible();
  await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(folha.getByText('O arquivo é grande demais. O limite é de 10 MB.')).toBeVisible();
});

test('erro só nas liberações: os cuidados seguem de pé e "Tentar de novo" recupera', async ({ page }) => {
  let falhar = true;
  await abrirCuidados(page, {
    largura: 1280, rotas: { [`GET /alunos/${ID}/liberacoes-medicas`]: (_p, route) => (falhar ? json(route, erroApi(500, 'Falha fictícia.').corpo, 500) : json(route, { arquivoHabilitado: true, liberacoes: [] })) },
  });
  await expect(page.getByText('Falha fictícia.')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Nenhum cuidado cadastrado', { exact: true })).toBeVisible();
  falhar = false;
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByText('Nenhuma liberação registrada.', { exact: true })).toBeVisible();
});

const ANOTACOES = {
  alunoId: ID, geradoEm: '2026-10-19T15:00:00Z',
  anotacoes: [{ cuidadoId: 'c1', tipo: 'LESAO', titulo: 'Tendinite', situacao: 'CONFIRMADO', anotacaoInterna: 'Anotação fictícia.' }],
};
const abrirMenu = async (page: Page, permissoes: string[], corpo: unknown = ANOTACOES, largura = 1280) => {
  const api = await abrirCuidados(page, { largura, permissoes, rotas: { [`GET /alunos/${ID}/exportacao/anotacoes-internas`]: { corpo } } });
  await page.getByRole('button', { name: 'Mais ações do aluno' }).click();
  return api;
};

for (const largura of [390, 1280]) test(`${largura}px: Anotações internas (só equipe): confirma, avisa que não é para o aluno e baixa em arquivo separado`, async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrirMenu(page, [...PERMISSOES_TREINADOR, 'ALUNO_EXPORTAR'], ANOTACOES, largura);
  await expect(page.getByRole('button', { name: 'Exportar dados' })).toBeVisible();
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/menu-anotacoes-${largura}.png` });
  await page.getByRole('button', { name: 'Anotações internas (só equipe)' }).click();
  const painel = page.getByRole('alertdialog', { name: 'Baixar as anotações internas?' });
  await expect(painel).toContainText('não entregue ao aluno');
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/anotacoes-internas-${largura}.png` });
  expect(pedidos.filter((p) => p.caminho.includes('/exportacao'))).toEqual([]);
  const baixado = page.waitForEvent('download');
  await painel.getByRole('button', { name: 'Baixar só para a equipe' }).click();
  const arquivo = await baixado;
  expect(arquivo.suggestedFilename()).toMatch(/^so-equipe-anotacoes-internas-\d{4}-\d{2}-\d{2}\.json$/);
  expect(JSON.parse(await readFile(await arquivo.path(), 'utf8'))).toEqual(ANOTACOES);
  await expect(page.getByText('Arquivo gerado. É só da equipe: não entregue ao aluno.')).toBeVisible();
  expect(pedidos.filter((p) => p.caminho.includes('/exportacao')).map((p) => p.caminho)).toEqual([`/alunos/${ID}/exportacao/anotacoes-internas`]);
  expect(errosDaPagina).toEqual([]);
});

test('Anotações internas: sem nenhuma, avisa e não gera arquivo; sem ler dado sensível, o botão não existe', async ({ page }) => {
  await abrirMenu(page, [...PERMISSOES_TREINADOR, 'ALUNO_EXPORTAR'], { ...ANOTACOES, anotacoes: [] });
  let baixou = false;
  page.on('download', () => { baixou = true; });
  await page.getByRole('button', { name: 'Anotações internas (só equipe)' }).click();
  await page.getByRole('button', { name: 'Baixar só para a equipe' }).click();
  await expect(page.getByText('Este aluno não tem anotação interna. Nenhum arquivo foi gerado.')).toBeVisible();
  expect(baixou).toBe(false);
  await abrirMenu(page, [...PERMISSOES_TREINADOR.filter((p) => !p.startsWith('ALUNO_SENSIVEL_')), 'ALUNO_EXPORTAR']);
  await expect(page.getByRole('button', { name: 'Exportar dados' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anotações internas (só equipe)' })).toHaveCount(0);
});
