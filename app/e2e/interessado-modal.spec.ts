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
  // A troca para uma coluna chega depois do redimensionar: repete a medida.
  await expect(async () => {
    const i2 = await modal.getByRole('region', { name: 'Inscrição' }).boundingBox();
    const a2 = await modal.getByRole('region', { name: 'Atendimento' }).boundingBox();
    expect(a2!.y).toBeGreaterThan(i2!.y + i2!.height - 1);
    // O fim da coluna Inscrição (a proposta) fica acima do começo de Atendimento: nada passa por baixo da outra.
    const fimDaInscricao = await modal.getByRole('button', { name: 'Editar proposta' }).boundingBox();
    expect(a2!.y).toBeGreaterThanOrEqual(fimDaInscricao!.y + fimDaInscricao!.height);
  }).toPass();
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
  // O balão mora num portal fora do painel do modal (15/12): a busca é na página.
  await expect(page.getByText(aviso).filter({ visible: true })).toBeVisible();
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
  // A janela nasce sem endereço; espera ele chegar.
  await expect.poll(() => whats.url()).toMatch(/^https:\/\/wa\.me\//);
  const [insta] = await Promise.all([page.waitForEvent('popup'), modal.getByRole('button', { name: 'Abrir Instagram' }).click()]);
  await expect.poll(() => insta.url()).toContain('instagram.com/pessoa.ficticia');
});

test('contato: uma linha por contato com as ações à direita, sem os botões grandes de abrir', async ({ page }) => {
  await abrir(page);
  const modal = await abrirDetalhe(page);
  const contato = modal.getByRole('region', { name: 'Inscrição' }).getByRole('list').first();
  const linha = (rotulo: string) => contato.getByRole('listitem').filter({ has: page.getByText(rotulo, { exact: true }) });
  await expect(contato.getByRole('listitem')).toHaveCount(3);
  await expect(linha('WhatsApp').getByRole('button')).toHaveCount(2);
  await expect(linha('WhatsApp').getByRole('button', { name: 'Abrir WhatsApp' })).toBeVisible();
  await expect(linha('WhatsApp').getByRole('button', { name: 'Copiar WhatsApp' })).toBeVisible();
  await expect(linha('E-mail').getByRole('button')).toHaveCount(1);
  await expect(linha('E-mail').getByRole('button', { name: 'Copiar e-mail' })).toBeVisible();
  await expect(linha('Instagram').getByRole('button', { name: 'Abrir Instagram' })).toBeVisible();
  await expect(linha('Instagram').getByRole('button', { name: 'Copiar Instagram' })).toBeVisible();
  // As ações ficam à direita do valor, na mesma linha.
  const valor = await linha('WhatsApp').getByText('(11) 98765-4321', { exact: true }).boundingBox();
  const abrirW = await linha('WhatsApp').getByRole('button', { name: 'Abrir WhatsApp' }).boundingBox();
  expect(abrirW!.x).toBeGreaterThan(valor!.x + valor!.width);
  expect(Math.abs((abrirW!.y + abrirW!.height / 2) - (valor!.y + valor!.height / 2))).toBeLessThan(12);
  // Um "Abrir" de cada, só nas linhas: os botões grandes de baixo saíram, e o ⓘ do WhatsApp também.
  await expect(modal.getByRole('button', { name: 'Abrir WhatsApp' })).toHaveCount(1);
  await expect(modal.getByRole('button', { name: 'Abrir Instagram' })).toHaveCount(1);
  await expect(modal.getByRole('button', { name: 'Sobre abrir o WhatsApp' })).toHaveCount(0);
  // O telefone na fonte do app, com algarismos tabulares (não na mono).
  const fonte = await linha('WhatsApp').getByText('(11) 98765-4321', { exact: true }).evaluate((el) => {
    const cs = getComputedStyle(el);
    return { familia: cs.fontFamily, variante: cs.fontVariantNumeric };
  });
  expect(fonte.familia.toLowerCase()).not.toContain('mono');
  expect(fonte.variante).toContain('tabular-nums');
  // "Responder com modelo" sozinho embaixo das linhas, com a largura do conteúdo.
  const responder = await modal.getByRole('button', { name: 'Responder com modelo' }).boundingBox();
  const lista = await contato.boundingBox();
  expect(responder!.y).toBeGreaterThanOrEqual(lista!.y + lista!.height - 1);
  expect(responder!.width).toBeLessThan(lista!.width / 2);
});

for (const largura of [390, 1280]) {
  test(`contato: e-mail longo numa linha só, cortado com reticências e inteiro na dica (${largura}px)`, async ({ page }) => {
    const email = 'nome.sobrenome.muito.comprido.de.teste.ficticio@exemplo-de-dominio-longo.invalid';
    await abrir(page, { largura, detalhe: { ...detalheCheio(1), email } });
    const modal = await abrirDetalhe(page);
    const texto = modal.getByText(email, { exact: true });
    await expect(texto).toBeVisible();
    const medida = await texto.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { alto: el.getBoundingClientRect().height, linha: parseFloat(cs.lineHeight), cortado: el.scrollWidth > el.clientWidth, reticencias: cs.textOverflow, dica: el.closest('[title]')?.getAttribute('title') };
    });
    expect(medida.alto).toBeLessThan(medida.linha * 1.5);
    expect(medida.cortado).toBe(true);
    expect(medida.reticencias).toBe('ellipsis');
    expect(medida.dica).toBe(email);
    await expect(page.getByLabel(`E-mail: ${email}`)).toBeVisible();
  });
}

test('nova nota: caixa na largura toda (3 linhas no mínimo), botão embaixo à direita e Ctrl+Enter acrescenta no topo', async ({ page }) => {
  const { estado, pedidos } = await abrir(page, {
    extra: { [`POST /inscricoes/${ID}/notas`]: (p, route) => {
      const texto = (p.corpo as { texto: string }).texto;
      estado.atual = { ...estado.atual, versao: 4, notas: [...estado.atual.notas, { id: 'n9', texto, autorId: TREINADOR.id, autorNome: TREINADOR.nome, criadaEm: '2026-10-19T12:00:00Z' }] };
      return json(route, estado.atual);
    } },
  });
  const modal = await abrirDetalhe(page);
  const cartao = modal.getByRole('region', { name: 'Atendimento' });
  const campo = modal.getByLabel('Nova nota');
  const linhaDoTempo = modal.getByRole('list', { name: 'Linha do tempo do atendimento' });
  const caixa = await campo.boundingBox();
  const lista = await linhaDoTempo.boundingBox();
  // Na largura toda do cartão: o mesmo começo e fim da linha do tempo, logo abaixo.
  expect(Math.abs(caixa!.x - lista!.x)).toBeLessThan(2);
  expect(Math.abs((caixa!.x + caixa!.width) - (lista!.x + lista!.width))).toBeLessThan(2);
  const linhaDoCampo = await campo.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
  expect(caixa!.height).toBeGreaterThanOrEqual(linhaDoCampo * 3);
  // Cresce com o texto.
  await campo.fill('Linha 1\nLinha 2\nLinha 3\nLinha 4\nLinha 5');
  expect((await campo.boundingBox())!.height).toBeGreaterThan(caixa!.height);
  await campo.fill('');
  const acrescentar = cartao.getByRole('button', { name: 'Acrescentar nota' }).last();
  // Medidos juntos: o "fill" pode ter rolado o modal desde a primeira medida.
  const [botao, caixaVazia] = [await acrescentar.boundingBox(), await campo.boundingBox()];
  expect(botao!.y).toBeGreaterThanOrEqual(caixaVazia!.y + caixaVazia!.height - 1);
  expect(Math.abs((botao!.x + botao!.width) - (caixaVazia!.x + caixaVazia!.width))).toBeLessThan(2);
  // Vazia, o Ctrl+Enter não acrescenta nada.
  await campo.focus();
  await page.keyboard.press('Control+Enter');
  expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/notas'))).toHaveLength(0);
  await campo.fill('Mandou o comprovante.');
  await page.keyboard.press('Control+Enter');
  await expect(page.getByText('Nota acrescentada.')).toBeVisible();
  await expect(campo).toHaveValue('');
  expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/notas'))).toHaveLength(1);
  await expect(linhaDoTempo.getByRole('listitem').first()).toContainText('Mandou o comprovante.');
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
  // "Só a equipe vê" e "fica guardado" são duas ideias: no ⓘ, em lista com ícones; a descrição acessível as junta. Lista não
  // vai em dica de passar o mouse (15/12): é popover, que abre no clique, com título, num portal fora do modal; o Esc o fecha.
  const sobre = modal.getByRole('button', { name: 'Sobre o histórico' });
  await expect(sobre).toHaveAccessibleDescription('Só a equipe vê. Fica guardado junto com a inscrição.');
  await sobre.click();
  const popover = page.getByRole('dialog', { name: 'Sobre o histórico' });
  for (const frase of ['Só a equipe vê.', 'Fica guardado junto com a inscrição.']) await expect(popover.getByText(frase, { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(popover).toHaveCount(0);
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
