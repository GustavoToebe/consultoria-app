import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AnamneseDetalhe, AnamneseResumo, ConteudoQuestionario } from '../src/api/tipos';
import { ALUNO, json, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Cartão "Anamnese" da ficha (pedido do Gustavo, 15/12; `docs/planos/anamnese-cartao-e-modal-15-12.md`): "Enviar anamnese"
 * centralizado com o título e, com uma aguardando, desabilitado com o motivo na dica e "Dispensar a atual" ao lado; uma linha
 * por anamnese com o selo, as ações do link e a seta na mesma linha (no estreito, as ações numa segunda linha dentro dela);
 * copiar e enviar confirmam com o aviso. Só dados fictícios; o link nunca vai a log.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000b2';
const PENDENTE = 'n0000000-0000-4000-8000-0000000000b1';
const REVISADA = 'n0000000-0000-4000-8000-0000000000b2';
const DISPENSADA = 'n0000000-0000-4000-8000-0000000000b3';
const ENVIADA = 'n0000000-0000-4000-8000-0000000000b4';
const LINK_NOVO = 'https://overtraining.app/anamnese#codigo=Novo7Codigo_Ficticio-Qw2Er4';
const AVISO = 'Link novo gerado · o anterior deixou de valer';

const resumo = (id: string, r: Partial<AnamneseResumo>): AnamneseResumo => ({
  id, situacao: 'PENDENTE', questionarioNome: 'Anamnese Saraiva Team', questionarioVersaoNumero: 1, atribuidaEm: '2026-12-05T19:55:00Z',
  enviadaEm: null, revisadaEm: null, dispensadaEm: null, dispensaMotivo: null, alteracoesParaRevisar: 0, versao: 3, ...r,
});
const LISTA: AnamneseResumo[] = [
  resumo(PENDENTE, {}),
  resumo(ENVIADA, { situacao: 'ENVIADA', questionarioNome: 'Anamnese curta', atribuidaEm: '2026-11-20T12:00:00Z', enviadaEm: '2026-11-22T12:00:00Z' }),
  resumo(REVISADA, { situacao: 'REVISADA', questionarioNome: 'Anamnese antiga', atribuidaEm: '2026-10-01T12:00:00Z', enviadaEm: '2026-10-03T12:00:00Z', revisadaEm: '2026-10-04T12:00:00Z' }),
  resumo(DISPENSADA, { situacao: 'DISPENSADA', questionarioNome: 'Anamnese dispensada', atribuidaEm: '2026-09-01T12:00:00Z', dispensadaEm: '2026-09-02T12:00:00Z', dispensaMotivo: 'Repetida' }),
];
const MODELO: ConteudoQuestionario = { formato: 2, instrucoes: [], secoes: [{ uid: 's1', titulo: 'Histórico', perguntas: [{ id: 'p', tipo: 'TEXTO', rotulo: 'Objetivo?', obrigatoria: true }] }] };
const DISPENSADO: AnamneseDetalhe = {
  id: PENDENTE, alunoId: ALUNO_ID, nomeAluno: ALUNO.nome, situacao: 'DISPENSADA', questionarioVersaoId: 'v1', questionarioVersaoNumero: 1,
  questionarioNome: 'Anamnese Saraiva Team', modelo: MODELO, respostas: {}, atribuidaEm: '2026-12-05T19:55:00Z', atribuidaPorNome: TREINADOR.nome,
  enviadaEm: null, revisadaEm: null, revisadaPorNome: null, dispensadaEm: '2026-12-15T12:00:00Z', dispensadaPorNome: TREINADOR.nome, alteracoes: [],
  dispensaMotivo: 'Mudou de plano', versao: 4,
};

async function ficha(page: Page, largura: number, rotas: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 1000 });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: {
      corpo: {
        id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: '(11) 98765-4321', ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1,
        diasAtualizacao: null, anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
      },
    },
    [`GET /alunos/${ALUNO_ID}/anamneses`]: { corpo: LISTA },
    [`POST /anamneses/${PENDENTE}/link`]: { corpo: { link: LINK_NOVO } },
    ...rotas,
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await expect(page.getByTestId(`anamnese-${PENDENTE}`)).toBeVisible();
  return api;
}

const caixa = async (l: Locator) => {
  const b = await l.boundingBox();
  expect(b).not.toBeNull();
  return b!;
};
const centroY = (b: { y: number; height: number }) => b.y + b.height / 2;
const dentro = (de: { x: number; y: number; width: number; height: number }, em: { x: number; y: number; width: number; height: number }) =>
  de.x >= em.x - 0.5 && de.y >= em.y - 0.5 && de.x + de.width <= em.x + em.width + 0.5 && de.y + de.height <= em.y + em.height + 0.5;

test('cartão largo: selo, ações e seta na mesma linha, centralizados; Enviar anamnese com a dica e "Dispensar a atual"', async ({ page }) => {
  // Viewport em que o cartão da anamnese tem largura para a linha inteira (ela mede a si mesma; abaixo de 760 px desce as ações).
  const api = await ficha(page, 3440);
  const linha = page.getByTestId(`anamnese-${PENDENTE}`);
  expect((await caixa(linha)).width).toBeGreaterThanOrEqual(760);

  // Cabeçalho: "Enviar anamnese" desabilitado, o motivo só na dica (sem frase solta), "Dispensar a atual" ao lado.
  const enviar = page.getByRole('button', { name: 'Enviar anamnese', exact: true });
  await expect(page.getByText('Já há uma anamnese aguardando o aluno').filter({ visible: true })).toHaveCount(0);
  await enviar.hover();
  await expect(page.getByTestId('dica-do-botao')).toHaveText('Já há uma anamnese aguardando o aluno');
  await expect(enviar).toHaveAttribute('aria-disabled', 'true');
  const dispensarAtual = page.getByRole('button', { name: 'Dispensar a atual' });
  await expect(dispensarAtual).toBeVisible();
  const titulo = await caixa(page.getByRole('heading', { name: 'Anamnese', exact: true }));
  const botaoEnviar = await caixa(enviar);
  expect(Math.abs(centroY(botaoEnviar) - centroY(await caixa(dispensarAtual)))).toBeLessThanOrEqual(2);
  expect(botaoEnviar.y).toBeLessThan(titulo.y + titulo.height + 40);

  // A linha: selo âmbar "Aguardando o aluno" centralizado com o bloco do nome (2 px), ações e seta na mesma linha, dentro dela.
  await expect(linha.getByRole('button', { name: /^Anamnese Saraiva Team, Enviada em 05\/12\/2026 · há \d+ dias · v1/ })).toBeVisible();
  const selo = await caixa(linha.getByTestId('selo-da-anamnese'));
  const abrir = await caixa(linha.getByRole('button', { name: /^Anamnese Saraiva Team/ }));
  expect(Math.abs(centroY(selo) - centroY(abrir))).toBeLessThanOrEqual(2);
  const copiar = linha.getByRole('button', { name: /^Copiar link/ });
  const whatsapp = linha.getByRole('button', { name: /^Enviar no WhatsApp/ });
  const bCopiar = await caixa(copiar);
  const bWhats = await caixa(whatsapp);
  const bLinha = await caixa(linha);
  expect(dentro(bCopiar, bLinha) && dentro(bWhats, bLinha)).toBe(true);
  expect(Math.abs(centroY(bCopiar) - centroY(selo))).toBeLessThanOrEqual(2);
  expect(Math.abs(bCopiar.width - bWhats.width)).toBeLessThanOrEqual(1);
  expect(bCopiar.x).toBeGreaterThan(selo.x);
  await expect(page.getByText('Copiar ou enviar gera um link novo e o anterior deixa de valer', { exact: false }).filter({ visible: true })).toHaveCount(0);

  // A dica dos dois botões e o aviso depois do toque.
  // A dica é só visual: o aviso do link novo está no nome acessível dos dois botões.
  await expect(copiar).toHaveAccessibleName('Copiar link: copiar ou enviar gera um link novo e o anterior deixa de valer');
  await expect(whatsapp).toHaveAccessibleName('Enviar no WhatsApp: copiar ou enviar gera um link novo e o anterior deixa de valer');
  await copiar.hover();
  await expect(linha.getByTestId('dica-do-link')).toHaveText('Copiar ou enviar gera um link novo e o anterior deixa de valer');
  await copiar.click();
  await expect(page.getByText(AVISO)).toBeVisible();
  expect(api.pedidos.filter((p) => p.caminho === `/anamneses/${PENDENTE}/link`)).toHaveLength(1);
  // Copiou: nenhuma folha; se o navegador recusou a cópia, a folha do link abre para copiar à mão.
  if (await page.getByRole('dialog').count()) await expect(page.getByRole('dialog').getByText(/Não foi possível copiar/)).toBeVisible();
  else expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(LINK_NOVO);

  expect(api.errosDaPagina).toEqual([]);
});

test('Enviar no WhatsApp gera o link novo com o aviso; na web abre a folha com o botão do WhatsApp', async ({ page }) => {
  const api = await ficha(page, 1280);
  await page.getByTestId(`anamnese-${PENDENTE}`).getByRole('button', { name: /^Enviar no WhatsApp/ }).click();
  await expect(page.getByText(AVISO)).toBeVisible();
  const folha = page.getByRole('dialog');
  await expect(folha.getByRole('heading', { name: 'Link da anamnese' })).toBeVisible();
  await expect(folha.getByRole('button', { name: /^Enviar no WhatsApp/ })).toBeEnabled();
  expect(api.pedidos.filter((p) => p.caminho === `/anamneses/${PENDENTE}/link`)).toHaveLength(1);
  expect(api.errosDaPagina).toEqual([]);
});

test('"Dispensar a atual" pede a confirmação com o motivo e dispensa a aguardando', async ({ page }) => {
  let dispensada = false;
  const api = await ficha(page, 1280, {
    [`GET /alunos/${ALUNO_ID}/anamneses`]: (_p, r) => json(r, dispensada ? [{ ...LISTA[0], situacao: 'DISPENSADA', dispensadaEm: '2026-12-15T12:00:00Z' }, ...LISTA.slice(1)] : LISTA),
    [`POST /anamneses/${PENDENTE}/dispensar`]: (_p, r) => { dispensada = true; return json(r, DISPENSADO); },
  });
  // CENTRALIZADO: "Enviar anamnese" no meio do bloco do título com a descrição (2 px), a 1280 px.
  const titulo = await caixa(page.getByRole('heading', { name: 'Anamnese', exact: true }));
  const descricao = await caixa(page.getByText('Questionário inicial que o aluno responde no app ou por um link, sem entrar.', { exact: false }));
  const meioDoBloco = (titulo.y + descricao.y + descricao.height) / 2;
  expect(Math.abs(centroY(await caixa(page.getByRole('button', { name: 'Enviar anamnese', exact: true }))) - meioDoBloco)).toBeLessThanOrEqual(2);
  await page.getByRole('button', { name: 'Dispensar a atual' }).click();
  const painel = page.getByRole('alertdialog');
  await expect(painel.getByText('Dispensar esta anamnese?')).toBeVisible();
  const confirmar = painel.getByRole('button', { name: /^Dispensar/ });
  await expect(confirmar).toBeDisabled();
  await painel.getByRole('textbox', { name: 'Motivo' }).fill('Mudou de plano');
  await confirmar.click();
  await expect(page.getByText('Anamnese dispensada.')).toBeVisible();
  expect(api.pedidos.find((p) => p.caminho === `/anamneses/${PENDENTE}/dispensar`)?.corpo).toEqual({ motivo: 'Mudou de plano', versao: 3 });
  // Sem aguardando: "Enviar anamnese" volta e "Dispensar a atual" some.
  await expect(page.getByRole('button', { name: 'Dispensar a atual' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Enviar anamnese', exact: true })).toBeEnabled();
  expect(api.errosDaPagina).toEqual([]);
});

test('estados: Respondida verde com a data, Para revisar e Dispensada, sem ações do link', async ({ page }) => {
  const api = await ficha(page, 1280);
  const selo = (id: string) => page.getByTestId(`anamnese-${id}`).getByTestId('selo-da-anamnese');
  await expect(selo(PENDENTE)).toHaveText('Aguardando o aluno');
  await expect(selo(REVISADA)).toHaveText('Respondida em 03/10');
  await expect(selo(ENVIADA)).toHaveText('Para revisar');
  await expect(selo(DISPENSADA)).toHaveText('Dispensada');
  for (const id of [REVISADA, ENVIADA, DISPENSADA]) await expect(page.getByTestId(`anamnese-${id}`).getByRole('button', { name: /^Copiar link/ })).toHaveCount(0);
  // A cor: âmbar na aguardando e na para revisar, verde na respondida e neutra na dispensada (cada selo com uma cor diferente).
  const corDo = (id: string) => selo(id).locator('div').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  const [aguardando, revisar, respondida, dispensada] = await Promise.all([corDo(PENDENTE), corDo(ENVIADA), corDo(REVISADA), corDo(DISPENSADA)]);
  expect(aguardando).toBe(revisar);
  expect(new Set([aguardando, respondida, dispensada]).size).toBe(3);
  // A seta abre a respondida, como hoje.
  await page.getByTestId(`anamnese-${REVISADA}`).getByRole('button', { name: /^Anamnese antiga/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(api.errosDaPagina).toEqual([]);
});

test('estreito (390): as ações descem para uma segunda linha dentro do cartão', async ({ page }) => {
  const api = await ficha(page, 390);
  const linha = page.getByTestId(`anamnese-${PENDENTE}`);
  const selo = await caixa(linha.getByTestId('selo-da-anamnese'));
  const bLinha = await caixa(linha);
  const bCopiar = await caixa(linha.getByRole('button', { name: /^Copiar link/ }));
  const bWhats = await caixa(linha.getByRole('button', { name: /^Enviar no WhatsApp/ }));
  expect(bCopiar.y).toBeGreaterThanOrEqual(selo.y + selo.height);
  expect(dentro(bCopiar, bLinha) && dentro(bWhats, bLinha)).toBe(true);
  expect(Math.abs(bCopiar.width - bWhats.width)).toBeLessThanOrEqual(1);
  expect(api.errosDaPagina).toEqual([]);
});
