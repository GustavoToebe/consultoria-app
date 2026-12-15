import { expect, test, type Page } from '@playwright/test';

import type { InscricaoDetalhe } from '../src/api/inscricoesTipos';
import { json, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { detalheCheio, idDe, resumoFalso, rotasDaTela } from './inscricoes-falsas';

/**
 * Detalhe do interessado em modal largo (pedido de 14/12, `docs/planos/interessado-modal-largo-14-12.md`): duas colunas no
 * largo e uma no estreito, link direto, barra de etapas, salvar andamento, duplicidade, contato, respostas, proposta,
 * retornos, notas, linha do tempo e as decisões do cabeçalho. A API é simulada; só dados fictícios.
 */

const ID = idDe(1);
const NOME = 'Pessoa Fictícia 1';

async function abrir(page: Page, { largura = 1280, caminho = '/treinador/interessados', extra = {}, detalhe }: {
  largura?: number; caminho?: string; extra?: RespostasApi; detalhe?: InscricaoDetalhe;
} = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  const estado = { atual: detalhe ?? detalheCheio(1) };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...rotasDaTela(),
    'GET /questionarios/opcoes': { corpo: [] },
    'GET /inscricoes': { corpo: { itens: [resumoFalso(1, { situacao: 'EM_NEGOCIACAO' })], total: 1 } },
    [`GET /inscricoes/${ID}`]: (_p, route) => json(route, estado.atual),
    ...extra,
  });
  await page.goto(caminho);
  await expect(page.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();
  return { ...api, estado };
}

async function abrirDetalhe(page: Page) {
  await page.getByRole('button', { name: `Abrir inscrição de ${NOME}` }).click();
  const modal = page.getByRole('dialog', { name: new RegExp(`^${NOME}, Inscrição em`) });
  await expect(modal.getByRole('region', { name: 'Atendimento' })).toBeVisible();
  return modal;
}

test('largo: duas colunas lado a lado, cabeçalho com data, selos e decisões; estreito: uma coluna, Inscrição antes de Atendimento', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, { largura: 1440 });
  const modal = await abrirDetalhe(page);
  await expect(modal.getByText('Pagamento confirmado · manual', { exact: true })).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Aprovar aluno' })).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Encerrar', exact: true })).toBeVisible();
  const inscricao = await modal.getByRole('region', { name: 'Inscrição' }).boundingBox();
  const atendimento = await modal.getByRole('region', { name: 'Atendimento' }).boundingBox();
  expect(Math.abs(inscricao!.y - atendimento!.y)).toBeLessThan(2);
  expect(atendimento!.x).toBeGreaterThan(inscricao!.x + inscricao!.width - 1);
  // O rodapé saiu: as decisões estão no cabeçalho, acima do corpo.
  expect((await modal.getByRole('button', { name: 'Aprovar aluno' }).boundingBox())!.y).toBeLessThan(inscricao!.y);

  await page.setViewportSize({ width: 900, height: 900 });
  const i2 = await modal.getByRole('region', { name: 'Inscrição' }).boundingBox();
  const a2 = await modal.getByRole('region', { name: 'Atendimento' }).boundingBox();
  expect(a2!.y).toBeGreaterThan(i2!.y + i2!.height - 1);
  // O fim da coluna Inscrição (a proposta) fica acima do começo de Atendimento: nada passa por baixo da outra.
  const fimDaInscricao = await modal.getByRole('button', { name: 'Editar proposta' }).boundingBox();
  expect(a2!.y).toBeGreaterThanOrEqual(fimDaInscricao!.y + fimDaInscricao!.height);
  expect(errosDaPagina).toEqual([]);
});

test('celular: tela cheia, selos e decisões na primeira linha do corpo', async ({ page }) => {
  await abrir(page, { largura: 390 });
  const modal = await abrirDetalhe(page);
  const caixa = await modal.boundingBox();
  expect(caixa!.width).toBeGreaterThan(385);
  await expect(modal.getByRole('button', { name: 'Aprovar aluno' })).toBeVisible();
  const inscricao = await modal.getByRole('region', { name: 'Inscrição' }).boundingBox();
  expect((await modal.getByRole('button', { name: 'Aprovar aluno' }).boundingBox())!.y).toBeLessThan(inscricao!.y);
  const atendimento = await modal.getByRole('region', { name: 'Atendimento' }).boundingBox();
  const fimDaInscricao = await modal.getByRole('button', { name: 'Editar proposta' }).boundingBox();
  expect(atendimento!.y).toBeGreaterThanOrEqual(fimDaInscricao!.y + fimDaInscricao!.height);
});

test('link direto abre a lista com o modal; fechar volta para a lista', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, { caminho: `/treinador/interessados/${ID}` });
  const modal = page.getByRole('dialog', { name: new RegExp(`^${NOME}, Inscrição em`) });
  await expect(modal.getByRole('region', { name: 'Inscrição' })).toBeVisible();
  await modal.getByRole('button', { name: 'Fechar' }).click();
  await expect(modal).toHaveCount(0);
  await expect(page).toHaveURL(/\/treinador\/interessados$/);
  await expect(page.getByRole('button', { name: `Abrir inscrição de ${NOME}` })).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('barra de etapas escolhe a etapa no Andamento; salvar só com mudança e só grava no "Salvar andamento"', async ({ page }) => {
  const { pedidos, estado } = await abrir(page, {
    extra: { [`PUT /inscricoes/${ID}`]: (p, route) => {
      estado.atual = { ...estado.atual, situacao: (p.corpo as { situacao: InscricaoDetalhe['situacao'] }).situacao, versao: 4 };
      return json(route, estado.atual);
    } },
  });
  const modal = await abrirDetalhe(page);
  const salvar = modal.getByRole('button', { name: 'Salvar andamento' }).last();
  // Sem mudança: apagado, sem a linha "Nada mudou" (o motivo fica na dica).
  await expect(modal.getByRole('button', { name: 'Salvar andamento', disabled: true })).toHaveCount(1);
  await expect(modal.getByText('Nada mudou no andamento.').filter({ visible: true })).toHaveCount(0);
  await expect(modal.getByText('● Alterações não salvas')).toHaveCount(0);
  await expect(modal.getByRole('radio', { name: 'Em negociação', exact: true })).toBeChecked();

  await modal.getByRole('button', { name: /^Etapa Em contato/ }).click();
  await expect(modal.getByRole('radio', { name: 'Em contato', exact: true })).toBeChecked();
  await expect(modal.getByText('● Alterações não salvas')).toBeVisible();
  expect(pedidos.some((p) => p.metodo === 'PUT' && p.caminho.endsWith(ID))).toBe(false);

  await salvar.click();
  await expect(page.getByText('Andamento salvo.')).toBeVisible();
  expect(pedidos.find((p) => p.metodo === 'PUT' && p.caminho.endsWith(ID))?.corpo).toMatchObject({ situacao: 'EM_CONTATO', versao: 3 });
  await expect(modal.getByText('● Alterações não salvas')).toHaveCount(0);
});

test('duplicidade numa faixa: aviso, "Abrir ficha do aluno" e "Ver inscrições semelhantes" na mesma linha', async ({ page }) => {
  await abrir(page);
  const modal = await abrirDetalhe(page);
  const texto = modal.getByText(/^Possível duplicidade: Já existe um aluno com este e-mail\.$/);
  const ficha = modal.getByRole('button', { name: 'Abrir ficha do aluno' });
  const semelhantes = modal.getByRole('button', { name: 'Ver inscrições semelhantes' });
  const [t, f, s] = await Promise.all([texto.boundingBox(), ficha.boundingBox(), semelhantes.boundingBox()]);
  const meio = (c: { y: number; height: number }) => c.y + c.height / 2;
  expect(Math.abs(meio(t!) - meio(f!))).toBeLessThan(12);
  expect(Math.abs(meio(f!) - meio(s!))).toBeLessThan(2);
  const aviso = 'Só um aviso: nada é juntado sozinho.';
  await expect(modal.getByText(aviso).filter({ visible: true })).toHaveCount(0);
  const sobre = modal.getByRole('button', { name: 'Sobre a possível duplicidade' });
  await expect(sobre).toHaveAccessibleDescription(aviso);
  await sobre.hover();
  await expect(modal.getByText(aviso).filter({ visible: true })).toBeVisible();
});

test('contato: copiar cada um, abrir WhatsApp e Instagram fora do app', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await context.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  await context.route('https://www.instagram.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  await abrir(page);
  const modal = await abrirDetalhe(page);
  for (const [botao, esperado, aviso] of [
    ['Copiar WhatsApp', '(11) 98765-4321', 'WhatsApp copiado.'],
    ['Copiar e-mail', 'pessoa1@exemplo.invalid', 'E-mail copiado.'],
    ['Copiar Instagram', '@pessoa.ficticia', 'Instagram copiado.'],
  ] as const) {
    await modal.getByRole('button', { name: botao }).click();
    await expect(page.getByText(aviso)).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(esperado);
  }
  const [whats] = await Promise.all([page.waitForEvent('popup'), modal.getByRole('button', { name: 'Abrir WhatsApp' }).click()]);
  expect(new URL(whats.url()).origin).toBe('https://wa.me');
  const [insta] = await Promise.all([page.waitForEvent('popup'), modal.getByRole('button', { name: 'Abrir Instagram' }).click()]);
  expect(insta.url()).toContain('instagram.com/pessoa.ficticia');
});

test('responder com modelo abre a escolha do modelo', async ({ page }) => {
  await abrir(page, { extra: { 'GET /layouts/ativos': { corpo: [] } } });
  const modal = await abrirDetalhe(page);
  await modal.getByRole('button', { name: 'Responder com modelo' }).click();
  await expect(page.getByRole('dialog', { name: /Responder/ })).toBeVisible();
});

test('respostas em linhas por grupo, com "Não respondeu"', async ({ page }) => {
  await abrir(page);
  const modal = await abrirDetalhe(page);
  const respostas = modal.getByRole('region', { name: 'Inscrição' });
  await expect(respostas.getByText('Plano combinado', { exact: true })).toBeVisible();
  const pergunta = await respostas.getByText('Qual plano combinou?', { exact: true }).boundingBox();
  const resposta = await respostas.getByText('Plano mensal', { exact: true }).boundingBox();
  expect(Math.abs(pergunta!.y - resposta!.y)).toBeLessThan(4);
  expect(resposta!.x).toBeGreaterThan(pergunta!.x);
  await expect(respostas.getByText('Alguma condição especial?', { exact: true })).toBeVisible();
  const semResposta = respostas.locator('div', { has: page.getByText('Alguma condição especial?', { exact: true }) }).filter({ hasText: 'Não respondeu' }).last();
  await expect(semResposta).toBeVisible();
});

test('registrar proposta e marcar retorno pela coluna certa', async ({ page }) => {
  const { pedidos, estado } = await abrir(page, {
    detalhe: detalheCheio(1, { proposta: { planoId: null, planoNome: null, modalidade: null, periodicidade: null, valorReferenciaCentavos: null,
      valorCentavos: null, condicoes: null, atualizadaEm: null, atualizadaPorNome: null } }),
    extra: {
      'GET /inscricoes/planos-de-referencia': { corpo: [] },
      [`PUT /inscricoes/${ID}/proposta`]: (_p, route) => json(route, { ...estado.atual, versao: 4 }),
      [`POST /inscricoes/${ID}/retornos`]: (_p, route) => json(route, { ...estado.atual, versao: 4 }),
    },
  });
  const modal = await abrirDetalhe(page);
  await modal.getByRole('region', { name: 'Inscrição' }).getByRole('button', { name: 'Registrar proposta' }).click();
  await modal.getByLabel('Plano', { exact: true }).fill('Consultoria online');
  await modal.getByLabel('Valor proposto (R$)').fill('180');
  await modal.getByRole('button', { name: 'Salvar proposta' }).click();
  await expect(page.getByText('Proposta salva.')).toBeVisible();
  expect(pedidos.find((p) => p.metodo === 'PUT' && p.caminho.endsWith('/proposta'))?.corpo).toMatchObject({ planoNome: 'Consultoria online', valorCentavos: 18000 });

  await modal.getByRole('region', { name: 'Atendimento' }).getByRole('button', { name: 'Marcar retorno' }).click();
  await modal.getByLabel('O que fazer').fill('Mandar o contrato');
  await modal.getByLabel('Data do retorno').fill('30/10/2030');
  await modal.getByRole('button', { name: 'Marcar', exact: true }).click();
  await expect(page.getByText('Retorno marcado.')).toBeVisible();
  expect(pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/retornos'))?.corpo).toMatchObject({ descricao: 'Mandar o contrato', data: '2030-10-30' });
});

test('linha do tempo: nota nova em cima e a inscrição recebida vem da "Página de inscrição"', async ({ page }) => {
  const { estado } = await abrir(page, {
    extra: { [`POST /inscricoes/${ID}/notas`]: (p, route) => {
      const texto = (p.corpo as { texto: string }).texto;
      estado.atual = { ...estado.atual, versao: 4, notas: [...estado.atual.notas, { id: 'n2', texto, autorId: TREINADOR.id, autorNome: TREINADOR.nome, criadaEm: '2026-10-19T12:00:00Z' }] };
      return json(route, estado.atual);
    } },
  });
  const modal = await abrirDetalhe(page);
  const linha = modal.getByRole('list', { name: 'Linha do tempo do atendimento' });
  await expect(linha.getByRole('listitem').last()).toContainText('Página de inscrição');
  await expect(linha.getByRole('listitem').last()).toContainText('Inscrição recebida');
  // "Só a equipe vê" e "fica guardado" são duas ideias: no ⓘ, em lista com ícones; a descrição acessível as junta.
  const sobre = modal.getByRole('button', { name: 'Sobre o histórico' });
  await expect(sobre).toHaveAccessibleDescription('Só a equipe vê. Fica guardado junto com a inscrição.');
  await sobre.hover();
  for (const frase of ['Só a equipe vê.', 'Fica guardado junto com a inscrição.']) await expect(modal.getByText(frase, { exact: true }).filter({ visible: true })).toBeVisible();
  await page.mouse.move(0, 0);
  const acrescentar = modal.getByRole('button', { name: 'Acrescentar nota' });
  await expect(modal.getByText('Escreva a nota antes.').filter({ visible: true })).toHaveCount(0);
  await modal.getByLabel('Nova nota').fill('Combinou de pagar na sexta.');
  await acrescentar.last().click();
  await expect(page.getByText('Nota acrescentada.')).toBeVisible();
  await expect(linha.getByRole('listitem').first()).toContainText('Combinou de pagar na sexta.');
  await expect(linha.getByRole('listitem').first()).toContainText(`Nota · ${TREINADOR.nome}`);
});

test('aprovar e encerrar pelo cabeçalho abrem as confirmações de hoje', async ({ page }) => {
  const { pedidos } = await abrir(page);
  const modal = await abrirDetalhe(page);
  await modal.getByRole('button', { name: 'Encerrar', exact: true }).click();
  await expect(page.getByText('Encerrar atendimento?')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Recusar/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(page.getByText('Encerrar atendimento?')).toHaveCount(0);

  await modal.getByRole('button', { name: 'Aprovar aluno' }).click();
  const aprovar = page.getByRole('dialog', { name: 'Aprovar aluno' });
  await expect(aprovar.getByText('Ao aprovar')).toBeVisible();
  expect(pedidos.some((p) => p.caminho.endsWith('/aprovar') || p.caminho.endsWith('/encerrar'))).toBe(false);
});
