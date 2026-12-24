import { expect, test, type Page } from '@playwright/test';

import type { AnamneseDetalhe, AnamneseResumo, ConteudoQuestionario } from '../src/api/tipos';
import { ALUNO, json, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Modal da anamnese aguardando (pedido do Gustavo, 15/12; `docs/planos/anamnese-cartao-e-modal-15-12.md`): selos na faixa
 * do título, "Como o aluno responde" em lista com ícones, "Copiar link" e "Enviar no WhatsApp" lado a lado com o aviso,
 * "O que foi enviado" recolhido, a linha do tempo e "Dispensar anamnese" à esquerda do "Fechar". Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000c2';
const ID = 'n0000000-0000-4000-8000-0000000000c1';
const LINK_NOVO = 'https://overtraining.app/anamnese#codigo=Modal7Codigo_Ficticio-Qw2Er4';
const AVISO = 'Link novo gerado · o anterior deixou de valer';

const MODELO: ConteudoQuestionario = {
  formato: 2, instrucoes: ['Responda com calma.'], secoes: [
    { uid: 's1', titulo: 'Histórico', perguntas: [
      { id: 'p1', tipo: 'TEXTO', rotulo: 'Qual é o seu objetivo?', obrigatoria: true },
      { id: 'p2', tipo: 'SIM_NAO', rotulo: 'Tem alguma lesão?', obrigatoria: false },
    ] },
    { uid: 's2', titulo: 'Rotina', perguntas: [{ id: 'p3', tipo: 'TEXTO', rotulo: 'Quantas horas dorme?', obrigatoria: true }] },
  ],
};
const RESUMO: AnamneseResumo = {
  id: ID, situacao: 'PENDENTE', questionarioNome: 'Anamnese Saraiva Team', questionarioVersaoNumero: 1, atribuidaEm: '2026-12-05T19:55:00Z',
  enviadaEm: null, revisadaEm: null, dispensadaEm: null, dispensaMotivo: null, alteracoesParaRevisar: 0, versao: 2,
};
const DETALHE: AnamneseDetalhe = {
  id: ID, alunoId: ALUNO_ID, nomeAluno: ALUNO.nome, situacao: 'PENDENTE', questionarioVersaoId: 'v1', questionarioVersaoNumero: 1,
  questionarioNome: 'Anamnese Saraiva Team', modelo: MODELO, respostas: {}, atribuidaEm: '2026-12-05T19:55:00Z', atribuidaPorNome: 'Gustavo Toebe',
  enviadaEm: null, revisadaEm: null, revisadaPorNome: null, dispensadaEm: null, dispensadaPorNome: null, alteracoes: [], dispensaMotivo: null, versao: 2,
};

async function abrirModal(page: Page, largura: number, telefone: string | null, rotas: RespostasApi = {}) {
  await page.setViewportSize({ width: largura, height: 1000 });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: {
      corpo: {
        id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone, ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1,
        diasAtualizacao: null, anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
      },
    },
    [`GET /alunos/${ALUNO_ID}/anamneses`]: { corpo: [RESUMO] },
    [`GET /anamneses/${ID}`]: { corpo: DETALHE },
    [`POST /anamneses/${ID}/link`]: { corpo: { link: LINK_NOVO } },
    ...rotas,
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
  await page.getByTestId(`anamnese-${ID}`).getByRole('button', { name: /^Anamnese Saraiva Team/ }).click();
  const modal = page.getByRole('dialog');
  await expect(modal.getByRole('heading', { name: 'Anamnese Saraiva Team' })).toBeVisible();
  return { api, modal };
}

for (const largura of [390, 1280]) {
  test(`modal da aguardando: selos, lista com ícones, ações com o aviso, o que foi enviado e a linha do tempo (${largura} px)`, async ({ page }) => {
    const { api, modal } = await abrirModal(page, largura, '(11) 98765-4321');

    // Cabeçalho: selos na faixa do título ("Aguardando o aluno" e "v1", os dois neutros) e quem enviou, embaixo.
    const selos = modal.getByTestId('selos-da-anamnese');
    await expect(selos.getByText('Aguardando o aluno', { exact: true })).toBeVisible();
    await expect(selos.getByText('v1', { exact: true })).toBeVisible();
    const titulo = await caixaParada(modal.getByRole('heading', { name: 'Anamnese Saraiva Team' }));
    const caixaDosSelos = await caixaParada(selos);
    expect(caixaDosSelos!.y).toBeLessThan(titulo!.y + titulo!.height);
    await expect(modal.getByText(/^Enviada em 05\/12\/2026 às \d{2}:55 por Gustavo Toebe · há \d+ dias$/)).toBeVisible();

    // "Como o aluno responde": lista com ícones, sem as frases soltas de antes.
    const como = modal.getByRole('group', { name: 'Como o aluno responde' });
    const itens = como.getByRole('listitem');
    await expect(itens).toHaveText(['No início do app, quando entrar', 'Ou pelo link, sem precisar entrar', 'Copiar ou enviar gera um link novo, e o anterior deixa de valer']);
    for (const item of await itens.all()) await expect(item.locator('svg')).toHaveCount(1);
    await expect(modal.getByText('O aluno responde no início do app ou pelo link, sem entrar.')).toHaveCount(0);

    // Ações lado a lado, do mesmo tamanho.
    const copiar = modal.getByRole('button', { name: /^Copiar link/ });
    const whatsapp = modal.getByRole('button', { name: /^Enviar no WhatsApp/ });
    const bCopiar = (await caixaParada(copiar))!;
    const bWhats = (await caixaParada(whatsapp))!;
    expect(Math.abs(bCopiar.y - bWhats.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(bCopiar.width - bWhats.width)).toBeLessThanOrEqual(1);

    // "O que foi enviado": recolhido; "Ver perguntas" mostra as seções da versão enviada.
    const enviado = modal.getByTestId('o-que-foi-enviado');
    await expect(enviado.getByText('2 seções · 3 perguntas · 2 obrigatórias')).toBeVisible();
    await expect(enviado.getByTestId('secao-enviada')).toHaveCount(0);
    await enviado.getByRole('button', { name: 'Ver perguntas' }).click();
    const secoes = enviado.getByTestId('secao-enviada');
    await expect(secoes).toHaveCount(2);
    await expect(secoes.nth(0)).toContainText('Histórico');
    await expect(secoes.nth(0)).toContainText('2 perguntas · 1 obrigatória');
    await expect(secoes.nth(0)).toContainText('Tem alguma lesão?');
    await expect(secoes.nth(1)).toContainText('Rotina');
    await expect(secoes.nth(1)).toContainText('1 pergunta · 1 obrigatória');
    await enviado.getByRole('button', { name: 'Ocultar perguntas' }).click();
    await expect(secoes).toHaveCount(0);

    // Linha do tempo: Enviada (feito) → Respondida (pendente).
    await expect(modal.getByTestId('marco-enviada')).toContainText('Enviada');
    await expect(modal.getByTestId('marco-respondida')).toContainText('Aguardando o aluno');

    // Copiar: o aviso confirma e o modal continua aberto.
    await copiar.click();
    await expect(page.getByText(AVISO)).toBeVisible();
    await expect(modal.getByRole('heading', { name: 'Anamnese Saraiva Team' })).toBeVisible();
    expect(api.pedidos.filter((p) => p.caminho === `/anamneses/${ID}/link`)).toHaveLength(1);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('modal: Enviar no WhatsApp gera o link novo com o aviso e abre a folha do link na web', async ({ page }) => {
  const { api, modal } = await abrirModal(page, 1280, '(11) 98765-4321');
  await modal.getByRole('button', { name: /^Enviar no WhatsApp/ }).click();
  await expect(page.getByText(AVISO)).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Link da anamnese' })).toBeVisible();
  expect(api.pedidos.filter((p) => p.caminho === `/anamneses/${ID}/link`)).toHaveLength(1);
  expect(api.errosDaPagina).toEqual([]);
});

test('modal: sem telefone, "Enviar no WhatsApp" fica desabilitado com o motivo na dica', async ({ page }) => {
  const { modal } = await abrirModal(page, 1280, null);
  const whatsapp = modal.getByRole('button', { name: 'Enviar no WhatsApp', exact: true });
  await expect(whatsapp).toHaveAttribute('aria-disabled', 'true');
  await whatsapp.hover();
  await expect(page.getByTestId('dica-do-botao')).toHaveText('Cadastre o telefone do aluno para abrir o WhatsApp. Você ainda pode copiar o link.');
});

test('modal: "Dispensar anamnese" à esquerda do "Fechar", com a confirmação de hoje', async ({ page }) => {
  let dispensada = false;
  const { api, modal } = await abrirModal(page, 1280, '(11) 98765-4321', {
    [`POST /anamneses/${ID}/dispensar`]: (_p, r) => {
      dispensada = true;
      return json(r, { ...DETALHE, situacao: 'DISPENSADA', dispensadaEm: '2026-12-15T12:00:00Z', dispensadaPorNome: 'Gustavo Toebe', dispensaMotivo: 'Repetida', versao: 3 });
    },
  });
  const dispensar = modal.getByRole('button', { name: 'Dispensar anamnese' });
  // O X da faixa também se chama "Fechar": o do rodapé é o último.
  const fechar = modal.getByRole('button', { name: 'Fechar', exact: true }).last();
  const bDispensar = (await caixaParada(dispensar))!;
  const bFechar = (await caixaParada(fechar))!;
  expect(bDispensar.x + bDispensar.width).toBeLessThan(bFechar.x);

  await dispensar.click();
  const painel = page.getByRole('alertdialog');
  await expect(painel.getByText('Dispensar esta anamnese?')).toBeVisible();
  await painel.getByRole('textbox', { name: 'Motivo' }).fill('Repetida');
  await painel.getByRole('button', { name: /^Dispensar/ }).click();
  await expect(page.getByText('Anamnese dispensada.')).toBeVisible();
  expect(dispensada).toBe(true);
  expect(api.pedidos.find((p) => p.caminho === `/anamneses/${ID}/dispensar`)?.corpo).toEqual({ motivo: 'Repetida', versao: 2 });
  await expect(modal.getByTestId('selos-da-anamnese').getByText('Dispensada', { exact: true })).toBeVisible();
  await expect(modal.getByTestId('marco-dispensada')).toContainText('Motivo: Repetida');
  expect(api.errosDaPagina).toEqual([]);
});
