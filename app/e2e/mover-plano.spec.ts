import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, PastaResumo, PlanoResumo } from '../src/api/tipos';
import { ALUNO, erroApi, json, MARCA, PERMISSOES_TREINADOR, rotasDaPasta, sessao, simularApi, TREINADOR, type PlanoDaPastaFalsa } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * "Mover para outra pasta" (menu ⋯ do plano na folha da pasta): destinos abertos com o que cada um já tem e o selo
 * "Vigente", confirmação em painel com o período novo e o aviso do mesmo tipo, oferta de excluir a pasta que ficou sem
 * plano (nunca automática) e as recusas. Só dados fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const ORIGEM_ID = 'f0000000-0000-4000-8000-000000000017';
const DESTINO_ID = 'f0000000-0000-4000-8000-000000000019';
const captura = (nome: string) => (process.env.E2E_CAPTURAS ? `${process.env.E2E_CAPTURAS}/${nome}` : test.info().outputPath(nome));

const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: 15, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};
const pasta = (id: string, titulo: string, inicio: string, fim: string, concluidaEm: string | null = null): PastaResumo =>
  ({ id, alunoId: ALUNO_ID, titulo, inicio, fim, concluidaEm, liberarEm: null, atualizacoes: [] });
const ORIGEM = pasta(ORIGEM_ID, 'Bloco de novembro', '2026-11-16', '2026-11-30');
const NOME_COMPRIDO = 'Bloco de dezembro com nome bem comprido para conferir a quebra de linha no celular';
const DESTINO = pasta(DESTINO_ID, NOME_COMPRIDO, '2026-12-01', '2026-12-15');
const FINALIZADA = pasta('f0000000-0000-4000-8000-000000000020', 'Bloco finalizado', '2026-10-01', '2026-10-15', '2026-10-16T12:00:00Z');

const plano = (id: string, titulo: string, p: PastaResumo, extra: Partial<PlanoResumo> = {}): PlanoResumo => ({
  id, alunoId: ALUNO_ID, pastaId: p.id, titulo, inicio: p.inicio, fim: p.fim, ativo: false, versaoPublicada: 0,
  publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1, ...extra,
});
const PUBLICADO = { ativo: true, versaoPublicada: 2, publicadoEm: '2026-11-16T12:00:00Z', versao: 4 };
const TREINO = plano('b0000000-0000-4000-8000-000000000001', 'Treino de novembro', ORIGEM, PUBLICADO);
const DIETA_DESTINO = plano('d0000000-0000-4000-8000-000000000002', 'Dieta de dezembro', DESTINO);
const TREINO_DESTINO = plano('b0000000-0000-4000-8000-000000000003', 'Treino de dezembro', DESTINO);

const AVISO_DA_ORIGEM = 'As atualizações já respondidas e os Números desta pasta deixam de contar este plano.';

const PERMISSOES = [...PERMISSOES_TREINADOR, 'PASTA_ALTERAR', 'TREINO_LER', 'TREINO_ALTERAR', 'DIETA_LER', 'DIETA_ALTERAR'];

async function abrir(page: Page, opcoes: { pastas?: PastaResumo[]; planos?: PlanoDaPastaFalsa[]; permissoes?: string[]; recusa?: ReturnType<typeof erroApi>; vigente?: PastaResumo; exclusao?: ReturnType<typeof erroApi> } = {}) {
  const pastas = opcoes.pastas ?? [ORIGEM, DESTINO, FINALIZADA];
  const planos = (opcoes.planos ?? [{ tipo: 'treino', plano: TREINO }, { tipo: 'treino', plano: TREINO_DESTINO }, { tipo: 'dieta', plano: DIETA_DESTINO }])
    .map((p) => ({ ...p, plano: { ...p.plano } }));
  const permissoes = opcoes.permissoes ?? PERMISSOES;
  await page.clock.setFixedTime(new Date('2026-11-27T12:00:00-03:00'));
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: pastas },
    [`GET /alunos/${ALUNO_ID}/pastas/vigente`]: { corpo: { pasta: opcoes.vigente ?? ORIGEM } },
    [`GET /alunos/${ALUNO_ID}/atualizacao`]: erroApi(404, 'Sem atualização.', 'NAO_ENCONTRADO'),
    ...rotasDaPasta({ alunoId: ALUNO_ID, pastaId: ORIGEM_ID, planos, permissoes }),
    [`POST /planos-treino/${TREINO.id}/mover`]: (pedido, route) => {
      if (opcoes.recusa) return json(route, opcoes.recusa.corpo, opcoes.recusa.status);
      const destino = pastas.find((p) => p.id === (pedido.corpo as { pastaId: string }).pastaId)!;
      const movido = planos.find((p) => p.plano.id === TREINO.id)!;
      movido.plano = { ...movido.plano, pastaId: destino.id, inicio: destino.inicio, fim: destino.fim, versao: movido.plano.versao + 1 };
      return json(route, { plano: movido.plano, origemVazia: !planos.some((p) => p.plano.pastaId === ORIGEM_ID) });
    },
    [`DELETE /pastas/${ORIGEM_ID}`]: opcoes.exclusao ?? { status: 204 },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?pastaId=${ORIGEM_ID}`);
  const folha = page.getByRole('dialog', { name: 'Pasta de 16/11 a 30/11' });
  await expect(folha.getByText('Treino de novembro', { exact: true })).toBeVisible();
  return { ...api, folha };
}

const abrirMenu = (page: Page) => page.getByRole('button', { name: 'Mais ações de Treino de novembro' }).click();
const itemMover = (page: Page) => page.getByRole('button', { name: /^Mover para outra pasta/ });

async function abrirMover(page: Page) {
  await abrirMenu(page);
  await itemMover(page).click();
  return page.getByRole('dialog', { name: 'Mover “Treino de novembro”' });
}

for (const largura of [390, 1366]) {
  test.describe(`${largura}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 }); });

    test('move com confirmação (período novo e aviso do mesmo tipo) e oferece excluir a pasta vazia', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page);
      const mover = await abrirMover(page);
      const destino = mover.getByRole('radio', { name: new RegExp(NOME_COMPRIDO) });
      await expect(mover.getByRole('radio')).toHaveCount(1);
      await expect(mover.getByText('01/12 a 15/12 · Tem treino e dieta', { exact: true })).toBeVisible();
      await expect(mover.getByRole('button', { name: 'Mover plano' })).toBeDisabled();
      await destino.click();
      // O nome comprido quebra dentro da folha, sem sair pela lateral.
      const [cartao, caixa] = [await caixaParada(destino), await caixaParada(mover)];
      expect(cartao!.x + cartao!.width).toBeLessThanOrEqual(caixa!.x + caixa!.width + 1);
      await page.screenshot({ path: captura(`mover-escolha-${largura}.png`) });
      await mover.getByRole('button', { name: 'Mover plano' }).click();
      const painel = page.getByRole('alertdialog', { name: 'Mover para a pasta de 01/12 a 15/12?' });
      await expect(painel.getByText(/O período passa de 16\/11 a 30\/11 para 01\/12 a 15\/12\./)).toBeVisible();
      await expect(painel.getByText('A pasta de destino já tem treino. Os dois ficam nela, e o aluno vê o publicado por último.')).toBeVisible();
      await expect(painel.getByText(AVISO_DA_ORIGEM)).toHaveCount(0);
      expect(pedidos.filter((p) => p.caminho.endsWith('/mover'))).toHaveLength(0);
      await page.screenshot({ path: captura(`mover-confirmacao-${largura}.png`) });
      await painel.getByRole('button', { name: 'Mover', exact: true }).click();
      const vazia = page.getByRole('alertdialog', { name: 'A pasta ficou sem plano' });
      await expect(vazia).toBeVisible();
      expect(pedidos.find((p) => p.caminho.endsWith('/mover'))?.corpo).toEqual({ pastaId: DESTINO_ID, versao: 4, inicio: DESTINO.inicio, fim: DESTINO.fim });
      expect(pedidos.filter((p) => p.metodo === 'DELETE')).toHaveLength(0);
      await page.screenshot({ path: captura(`mover-pasta-vazia-${largura}.png`) });
      await vazia.getByRole('button', { name: 'Excluir pasta' }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'DELETE')?.busca.get('somenteVazia')).toBe('true');
      expect(errosDaPagina).toEqual([]);
    });

    test('o destino vigente leva o selo, cada um diz o que tem, e a vigente é relida depois de mover', async ({ page }) => {
      const semNada = pasta('f0000000-0000-4000-8000-000000000021', 'Bloco de janeiro', '2027-01-02', '2027-01-16');
      const { pedidos, errosDaPagina } = await abrir(page, {
        pastas: [ORIGEM, DESTINO, semNada], vigente: DESTINO, planos: [{ tipo: 'treino', plano: TREINO }, { tipo: 'dieta', plano: DIETA_DESTINO }],
      });
      const mover = await abrirMover(page);
      const comSelo = mover.getByRole('radio', { name: new RegExp(NOME_COMPRIDO) });
      await expect(comSelo.getByText('Vigente', { exact: true })).toBeVisible();
      await expect(mover.getByText('Vigente', { exact: true })).toHaveCount(1);
      await expect(mover.getByText('01/12 a 15/12 · Tem dieta, sem treino', { exact: true })).toBeVisible();
      await expect(mover.getByText('02/01/2027 a 16/01/2027 · Sem treino e dieta', { exact: true })).toBeVisible();
      const [cartao, selo] = [await caixaParada(comSelo), await caixaParada(comSelo.getByText('Vigente', { exact: true }))];
      expect(selo!.x + selo!.width).toBeLessThanOrEqual(cartao!.x + cartao!.width);
      await page.screenshot({ path: captura(`mover-vigente-${largura}.png`) });
      await comSelo.click();
      await mover.getByRole('button', { name: 'Mover plano' }).click();
      const lidas = (fim: string) => pedidos.filter((p) => p.metodo === 'GET' && p.caminho.endsWith(fim)).length;
      const antes = [lidas(`/${ALUNO_ID}/pastas`), lidas('/pastas/vigente')];
      await page.getByRole('alertdialog').getByRole('button', { name: 'Mover', exact: true }).click();
      await expect.poll(() => lidas(`/${ALUNO_ID}/pastas`)).toBeGreaterThan(antes[0]);
      await expect.poll(() => lidas('/pastas/vigente')).toBeGreaterThan(antes[1]);
      expect(errosDaPagina).toEqual([]);
    });

    test('entrou plano na origem antes de excluir: avisa e busca de novo', async ({ page }) => {
      const mensagem = 'A pasta tem plano.';
      const { pedidos, errosDaPagina } = await abrir(page, { exclusao: erroApi(409, mensagem, 'PASTA_COM_PLANOS') });
      const mover = await abrirMover(page);
      await mover.getByRole('radio', { name: new RegExp(NOME_COMPRIDO) }).click();
      await mover.getByRole('button', { name: 'Mover plano' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Mover', exact: true }).click();
      const vazia = page.getByRole('alertdialog', { name: 'A pasta ficou sem plano' });
      await expect(vazia).toBeVisible();
      const listas = () => pedidos.filter((p) => p.metodo === 'GET' && p.caminho.endsWith('/planos-treino')).length;
      const antes = listas();
      await vazia.getByRole('button', { name: 'Excluir pasta' }).click();
      await expect(page.getByText(mensagem)).toBeVisible();
      await expect.poll(listas).toBeGreaterThan(antes);
      expect(errosDaPagina).toEqual([]);
    });

    test('sem outra pasta aberta: diz o que fazer e não tem o botão de mover', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, { pastas: [ORIGEM, FINALIZADA], planos: [{ tipo: 'treino', plano: TREINO }] });
      const mover = await abrirMover(page);
      await expect(mover.getByText('Nenhuma outra pasta aberta')).toBeVisible();
      await expect(mover.getByRole('button', { name: 'Mover plano' })).toHaveCount(0);
      await page.screenshot({ path: captura(`mover-sem-destino-${largura}.png`) });
      expect(errosDaPagina).toEqual([]);
    });

    test('recusa da API: a mensagem fica na folha e as listas buscam de novo', async ({ page }) => {
      const mensagem = 'Este plano mudou em outra aba. Recarregue e tente de novo.';
      const { pedidos, errosDaPagina } = await abrir(page, { recusa: erroApi(409, mensagem, 'CONFLITO_EDICAO') });
      const mover = await abrirMover(page);
      await mover.getByRole('radio', { name: new RegExp(NOME_COMPRIDO) }).click();
      await mover.getByRole('button', { name: 'Mover plano' }).click();
      const listas = () => pedidos.filter((p) => p.metodo === 'GET' && p.caminho.endsWith('/planos-treino')).length;
      const antes = listas();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Mover', exact: true }).click();
      await expect(mover.getByText(mensagem)).toBeVisible();
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
      await expect.poll(listas).toBeGreaterThan(antes);
      await page.screenshot({ path: captura(`mover-erro-${largura}.png`) });
      expect(errosDaPagina).toEqual([]);
    });
  });
}

for (const [nome, origem] of [['finalizada', { ...ORIGEM, concluidaEm: '2026-11-26T12:00:00Z' }], ['respondida', { ...ORIGEM, atualizacaoRespondida: true }]] as const) {
  for (const largura of [390, 1366]) {
    for (const tema of ['CLARO', 'ESCURO'] as const) {
      test(`origem ${nome}: a confirmação avisa o que deixa de contar (${largura}px, ${tema})`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: largura === 390 ? 844 : 900 });
        await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
        const { errosDaPagina } = await abrir(page, { pastas: [origem, DESTINO], vigente: DESTINO, planos: [{ tipo: 'treino', plano: TREINO }, { tipo: 'dieta', plano: DIETA_DESTINO }] });
        const mover = await abrirMover(page);
        await mover.getByRole('radio', { name: new RegExp(NOME_COMPRIDO) }).click();
        await mover.getByRole('button', { name: 'Mover plano' }).click();
        const painel = page.getByRole('alertdialog', { name: 'Mover para a pasta de 01/12 a 15/12?' });
        await expect(painel.getByText(AVISO_DA_ORIGEM)).toBeVisible();
        await page.screenshot({ path: captura(`mover-aviso-${nome}-${largura}-${tema.toLowerCase()}.png`), animations: 'disabled' });
        expect(errosDaPagina).toEqual([]);
      });
    }
  }
}

test('plano com liberação agendada: o item fica desabilitado e diz o motivo', async ({ page }) => {
  const agendado = { ...TREINO, ativo: false, liberarEm: '2026-12-05' };
  await abrir(page, { planos: [{ tipo: 'treino', plano: agendado }] });
  await abrirMenu(page);
  await expect(page.getByText(/Agendado para 05\/12: use “Liberar agora” ou mova depois dessa data\./)).toBeVisible();
  await expect(itemMover(page)).toBeDisabled();
});

test('sem PASTA_ALTERAR o menu não oferece mover', async ({ page }) => {
  await abrir(page, { permissoes: PERMISSOES.filter((p) => p !== 'PASTA_ALTERAR') });
  await abrirMenu(page);
  await expect(page.getByRole('button', { name: /^Duplicar nesta pasta/ })).toBeVisible();
  await expect(itemMover(page)).toHaveCount(0);
});
