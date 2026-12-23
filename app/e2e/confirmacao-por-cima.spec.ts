import { expect, test, type Locator, type Page } from '@playwright/test';

import type { AlunoDetalhe, FotoDaLinha } from '../src/api/tipos';
import { ALUNO, erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { pngDeTeste } from './fotoDeTeste';

/**
 * A confirmação (`ui/PainelConfirmacao`) por cima da janela que a abriu, mesmo desenhada fora dela no JSX (22/12: "Sair sem
 * salvar?" das fotos antigas abria atrás, escurecida, e a pessoa ficava presa): no topo da pilha, centralizada na tela, com o
 * véu entre as duas e o foco dentro. Esc e voltar fecham só a de cima. Nas outras janelas quem confere é a guarda de
 * `simularApi` (toda confirmação de todo spec); aqui, as duas em que ela abre fora da Folha. Quadrados coloridos, dados fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';
const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
};

/** No topo em todos os cantos, centralizada na janela, com o véu sobre a folha e o foco dentro. */
async function conferirPorCima(page: Page, folha: string, confirmacao: Locator) {
  await expect(confirmacao).toBeVisible();
  await expect.poll(() => confirmacao.evaluate((no) => no.contains(document.activeElement))).toBe(true);
  const medida = await confirmacao.evaluate((no) => {
    // `pintadoEm` vem da guarda (`confirmacaoPorCima.ts`): o que se vê no ponto, não o que recebe o toque.
    const { pintadoEm } = window as unknown as { pintadoEm: (x: number, y: number) => Element | null };
    const r = no.getBoundingClientRect();
    const pontos = [[r.x + 12, r.y + 12], [r.right - 12, r.y + 12], [r.x + r.width / 2, r.y + r.height / 2], [r.x + 12, r.bottom - 12], [r.right - 12, r.bottom - 12]];
    return {
      noTopo: pontos.every(([x, y]) => no.contains(pintadoEm(x, y))),
      foraDoCentro: Math.max(Math.abs(r.x + r.width / 2 - innerWidth / 2), Math.abs(r.y + r.height / 2 - innerHeight / 2)),
    };
  });
  expect(medida.noTopo).toBe(true);
  expect(medida.foraDoCentro).toBeLessThanOrEqual(2);
  // O X da folha está debaixo do véu (por seletor: com a pergunta aberta ela sai da árvore de acessibilidade).
  const coberta = await page.locator(`[role="dialog"][aria-label="${folha}"] [aria-label="Fechar"]`).first().evaluate((x) => {
    const { pintadoEm } = window as unknown as { pintadoEm: (x: number, y: number) => Element | null };
    const r = x.getBoundingClientRect();
    return !x.contains(pintadoEm(r.x + r.width / 2, r.y + r.height / 2));
  });
  expect(coberta).toBe(true);
}

async function abrirFotosAntigas(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: 900 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER', 'FOTO_HISTORICA_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { ...FICHA, usoDeImagemAutorizadoEm: null } },
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/atualizacao`]: erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/atualizacoes/evolucao`]: { corpo: { limite: 24, atualizacoes: 0, series: [] } },
    [`GET /alunos/${ALUNO_ID}/fotos`]: { corpo: [] satisfies FotoDaLinha[] },
  });
  await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=evolucao`);
  const folha = page.getByRole('dialog', { name: 'Adicionar fotos antigas' });
  const abrir = async () => {
    await page.getByRole('button', { name: 'Adicionar fotos antigas' }).click();
    await expect(folha).toBeVisible();
  };
  await abrir();
  return { ...api, folha, abrir };
}

async function escolherFotos(page: Page, folha: Locator, quantas: number) {
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), folha.getByRole('button', { name: 'Escolher fotos da galeria' }).click()]);
  await seletor.setFiles(Array.from({ length: quantas }, (_, i) => ({ name: `foto-${i}.png`, mimeType: 'image/png', buffer: pngDeTeste() })));
  await expect(folha.getByText('Aguardando envio')).toHaveCount(quantas);
}

for (const largura of [390, 1280]) {
  test(`fotos antigas: X, Cancelar, Esc e voltar perguntam por cima da janela (${largura}px)`, async ({ page }) => {
    const { folha, abrir, pedidos, errosDaPagina } = await abrirFotosAntigas(page, largura);
    const pergunta = page.getByRole('alertdialog', { name: 'Sair sem enviar?' });
    const x = folha.getByRole('button', { name: 'Fechar', exact: true });
    const cancelar = folha.getByRole('button', { name: 'Cancelar', exact: true });
    const saidas = { x: () => x.click(), cancelar: () => cancelar.click(), esc: () => page.keyboard.press('Escape'), voltar: () => page.goBack() };

    // Sem nenhuma foto na lista, fecha direto.
    for (const sair of Object.values(saidas)) {
      await sair();
      await expect(folha).toHaveCount(0);
      await expect(pergunta).toHaveCount(0);
      await abrir();
    }

    await escolherFotos(page, folha, 4);
    for (const [nome, sair] of Object.entries(saidas)) {
      await sair();
      await conferirPorCima(page, 'Adicionar fotos antigas', pergunta);
      await expect(pergunta.getByText('As 4 fotos escolhidas ainda não foram enviadas.')).toBeVisible();
      if (nome === 'x') await page.screenshot({ path: `test-results/confirmacao-por-cima/fotos-${largura}.png` });
      // Fecha só a de cima, cada vez por um caminho.
      if (nome === 'x') await page.keyboard.press('Escape');
      else if (nome === 'cancelar') await page.goBack();
      else await pergunta.getByRole('button', { name: 'Continuar', exact: true }).click();
      await expect(pergunta).toHaveCount(0);
      await page.waitForTimeout(300);
      await expect(folha.getByText('Aguardando envio')).toHaveCount(4);
    }

    await cancelar.click();
    await pergunta.getByRole('button', { name: 'Descartar fotos', exact: true }).click();
    await expect(folha).toHaveCount(0);
    await expect(pergunta).toHaveCount(0);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.endsWith('/fotos/historicas'))).toHaveLength(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Editar membro: "Desativar membro?" por cima da janela (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const membro = {
      id: 'm0000000-0000-4000-8000-000000000002', nome: 'Bia Exemplo', email: 'bia@exemplo.test', perfilId: 'p-tre', perfilNome: 'Treinador',
      ativo: true, convitePendente: false, conviteExpiraEm: null, ultimoAcesso: null, limiteDeAlunos: null,
    };
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { perfil: { id: 'p-adm', nome: 'Administrador', acessoTotal: true }, permissoes: [...PERMISSOES_TREINADOR, 'EQUIPE_LER', 'USUARIO_ALTERAR'] })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /perfis': { corpo: [{ id: 'p-tre', nome: 'Treinador', descricao: null, acessoTotal: false, sistema: false, ativo: true, permissoes: ['ALUNO_LER'], usuarios: 1, versao: 1 }] },
      'GET /permissoes/catalogo': { corpo: [] },
      'GET /alunos': { corpo: { itens: [], total: 12 } },
      'GET /usuarios': { corpo: [membro] },
    });
    await page.goto('/treinador/equipe');
    await page.getByRole('button', { name: 'Editar Bia Exemplo' }).click();
    const folha = page.getByRole('dialog', { name: 'Editar membro' });
    await folha.getByRole('switch', { name: 'Membro ativo' }).click();
    const pergunta = page.getByRole('alertdialog', { name: 'Desativar membro?' });
    for (const fechar of [() => page.keyboard.press('Escape'), () => page.goBack(), () => pergunta.getByRole('button', { name: 'Cancelar', exact: true }).click()]) {
      await folha.getByRole('button', { name: 'Salvar membro' }).click();
      await conferirPorCima(page, 'Editar membro', pergunta);
      await fechar();
      await expect(pergunta).toHaveCount(0);
      await page.waitForTimeout(300);
      await expect(folha).toBeVisible();
    }
    expect(pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(0);
    expect(errosDaPagina).toEqual([]);
  });
}
