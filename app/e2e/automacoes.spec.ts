import { expect, test, type Page } from '@playwright/test';

import type { EuResponse } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { ALUNO, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { MENSAGENS, PARA_REVISAR, REGRAS, ROTAS_AUTOMACOES } from './sem-faixa-vazia/dados-b/automacoes';

/**
 * Automações (passo 3A, `docs/planos/registro-e-acompanhamento-21-12.md`): a caixa da equipe, as regras (nada ligado sem confirmar)
 * e as mensagens do aluno. API simulada, só dados fictícios. `E2E_CAPTURAS=<pasta>` grava as capturas.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PERMISSOES = [...PERMISSOES_TREINADOR, 'REGISTRO_LER', 'REGISTRO_REAGIR', 'MARCA_ALTERAR'];
const ADMIN = { id: 'p-adm', nome: 'Administrador', acessoTotal: true } as EuResponse['perfil'];
const LARGURAS = [390, 1280, 1366, 1920, 2560, 3440];

const foto = async (page: Page, nome: string) => {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/${nome}.png`, fullPage: true });
};
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const gravacoes = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.metodo !== 'GET' && p.caminho.startsWith('/automacoes'));

async function abrirEquipe(page: Page, largura: number, caminho = '/treinador/automacoes') {
  await page.setViewportSize({ width: largura, height: 900 });
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES, perfil: ADMIN })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...ROTAS_AUTOMACOES,
    'POST /automacoes/entregas/en1/enviar': { corpo: { ...PARA_REVISAR[1], situacao: 'ENVIADA' } },
    'POST /automacoes/regras/rg2/ativar': { corpo: { ...REGRAS[1], ativa: true } },
    'POST /automacoes/regras': { corpo: { ...REGRAS[1], id: 'rg9' } },
    'PUT /automacoes/regras/rg1': { corpo: { ...REGRAS[0], ativa: false, versao: 2 } },
  });
  await page.goto(caminho);
  await expect(page.getByRole('heading', { level: 1, name: 'Automações' })).toBeVisible();
  return api;
}

for (const largura of LARGURAS) {
  test(`Automações em ${largura} px: caixa, regras e prévia sem rolagem lateral`, async ({ page }) => {
    const api = await abrirEquipe(page, largura);
    await expect(page.getByText('Consegui treinar três vezes.')).toBeVisible();
    await expect(page.getByText('Resposta nova')).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `automacoes-revisar-${largura}`);
    await page.goto('/treinador/automacoes?aba=regras');
    await expect(page.getByText('Pergunta da semana').first()).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `automacoes-regras-${largura}`);
    await page.getByRole('button', { name: 'Nova automação' }).click();
    await page.getByRole('radio', { name: 'Boas-vindas' }).or(page.getByRole('button', { name: 'Boas-vindas', exact: true })).first().click();
    await expect(page.getByText(/^Oi, Ana! Que bom ter você aqui na /)).toBeVisible();
    await foto(page, `automacoes-nova-${largura}`);
    expect(gravacoes(api.pedidos)).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

test('enviar o aviso revisado e ligar uma regra só com confirmação', async ({ page }) => {
  const api = await abrirEquipe(page, 1280);
  await page.getByRole('button', { name: 'Enviar no app' }).first().click();
  await expect.poll(() => gravacoes(api.pedidos).map((p) => p.caminho)).toEqual(['/automacoes/entregas/en1/enviar']);
  await page.goto('/treinador/automacoes?aba=regras');
  await page.getByRole('button', { name: 'Ligar Boas-vindas' }).click();
  const dialogo = page.getByRole('alertdialog', { name: 'Ligar a automação?' });
  await expect(dialogo).toBeVisible();
  expect(gravacoes(api.pedidos)).toHaveLength(1);
  await dialogo.getByRole('button', { name: 'Ligar' }).click();
  await expect.poll(() => gravacoes(api.pedidos).at(-1)?.caminho).toBe('/automacoes/regras/rg2/ativar');
});

for (const largura of [390, 1280]) {
  test(`editar uma regra ligada em ${largura} px avisa que ela desliga`, async ({ page }) => {
    const api = await abrirEquipe(page, largura, '/treinador/automacoes?aba=regras');
    await page.getByRole('button', { name: 'Editar Aluno sem treinar' }).click();
    const aviso = page.getByText(/^Salvar desliga esta automação/);
    await expect(page.getByRole('textbox', { name: 'Mensagem' })).toBeVisible();
    await expect(aviso).toHaveCount(0);
    await page.getByRole('textbox', { name: 'Mensagem' }).fill('Oi, {primeiro_nome}! Outro texto.');
    await expect(aviso).toBeVisible();
    expect(await semRolagemLateral(page)).toBe(true);
    await foto(page, `automacoes-editar-ligada-${largura}`);
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Automação salva e desligada. Ligue de novo para voltar a valer.')).toBeVisible();
    expect(gravacoes(api.pedidos).map((p) => p.caminho)).toEqual(['/automacoes/regras/rg1']);
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`Mensagens do aluno em ${largura} px: abre como lida e responde`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await fixarHoje(page);
    const api = await simularApi(page, {
      ...(await sessao(page, ALUNO)),
      'GET /aluno/mensagens': { corpo: MENSAGENS },
      'POST /aluno/mensagens/en3/lida': { status: 204 },
      'POST /aluno/mensagens/en3/respostas': { corpo: MENSAGENS[0] },
    });
    await page.goto('/aluno/mensagens');
    await expect(page.getByRole('heading', { level: 1, name: 'Mensagens' })).toBeVisible();
    await expect(page.getByText('Como foi sua semana de treino?')).toBeVisible();
    await foto(page, `mensagens-do-aluno-${largura}`);
    await page.getByRole('textbox', { name: 'Sua resposta' }).first().fill('Volto amanhã.');
    await page.getByRole('button', { name: 'Responder' }).first().click();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/aluno/mensagens')).map((p) => p.caminho))
      .toEqual(['/aluno/mensagens/en3/lida', '/aluno/mensagens/en3/respostas']);
    expect(api.errosDaPagina).toEqual([]);
  });
}
