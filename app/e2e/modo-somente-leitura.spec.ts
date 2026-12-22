import { expect, test, type Page } from '@playwright/test';

import type { ConteudoTreino, PlanoDetalhe } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';

/**
 * Visualização do treino do aluno em `/treinador/treinos/:id` = o próprio editor em leitura (14/12,
 * `docs/planos/leitura-pelo-editor-e-mobilidade-14-12.md`): a mesma estrutura do editor (Configuração do plano recolhida,
 * Resumo da semana, abas das sessões, cabeçalho da sessão, lista de exercícios à esquerda, exercício no centro com a tabela
 * de séries e o Resumo da sessão à direita), sem campos nem ações de escrita. A linha da série abre com os valores nas linhas
 * da série aberta (Tipo, Técnica, Volume…), nunca a linha crua "1x10 a 15 - Aquecimento". O rascunho atual (D10), o selo
 * "Somente leitura" para quem vê e para quem edita, "Editar" só com TREINO_ALTERAR, e o PDF do rascunho sem salvar (R1).
 * Só dados fictícios (o plano do `editor-inspetor.dados`).
 */

const SO_VER = [...PERMISSOES_TREINADOR, 'TREINO_LER', 'BIBLIOTECA_LER'];
const EDITA = [...SO_VER, 'TREINO_ALTERAR', 'TREINO_PUBLICAR'];

// Fora o refresh da sessão (a API falsa o recusa ao abrir).
const escritas = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/')).map((p) => `${p.metodo} ${p.caminho}`);

async function abrir(page: Page, permissoes: string[], plano: PlanoDetalhe<ConteudoTreino> = planoDetalhe(false)) {
  // `window.print` só conta: o diálogo do navegador não abre no teste.
  await page.addInitScript(() => {
    (window as unknown as { __impressoes: number }).__impressoes = 0;
    window.print = () => { (window as unknown as { __impressoes: number }).__impressoes += 1; };
  });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, plano),
  });
  await page.goto(`/treinador/treinos/${PLANO_ID}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Treino de Aluna Fictícia' })).toBeVisible();
  return api;
}

for (const largura of [390, 1280]) {
  test.describe(`visualização do treino em ${largura}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: 900 }); });

    test('quem só vê: o rascunho inteiro na estrutura do editor, com o selo "Somente leitura" e nenhum controle de escrita', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, SO_VER);
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await expect(page.getByText('O aluno ainda não vê', { exact: true })).toBeVisible();
      // A Configuração do plano do editor, recolhida, com o resumo na faixa.
      await expect(page.getByText(/Metodologia: Metodologia de teste/)).toBeVisible();
      // O Resumo da semana do editor e as abas das sessões.
      await expect(page.getByRole('tab', { name: /Peito e tríceps/ })).toHaveAttribute('aria-selected', 'true');
      // A grade de cartões saiu: nada de cartão por exercício lado a lado.
      await expect(page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Supino reto com barra', exact: true }) })).toHaveCount(0);
      if (largura >= 1024) {
        // Duas colunas: a lista à esquerda e o exercício escolhido no centro, os mesmos testIDs do editor.
        await expect(page.getByTestId('lista-de-exercicios')).toBeVisible();
        await expect(page.getByTestId('inspetor-do-exercicio')).toBeVisible();
      } else {
        await page.getByRole('button', { name: 'Ver Supino reto com barra' }).click();
      }
      const ws = page.getByRole('button', { name: /^Série 2 · WS/ });
      await expect(ws).toBeVisible();
      // Abrir a linha mostra os valores nas linhas da série aberta (com o RIR), sem a linha crua.
      await ws.click();
      const aberta = page.getByTestId('serie-aberta-leitura');
      await expect(aberta.getByRole('group', { name: 'Esforço' }).getByText(/\b1 RIR\b/)).toBeVisible();
      await expect(aberta.getByRole('group', { name: 'Tipo' })).toBeVisible();
      await expect(page.getByText(/^\d+x[\d ]+(a \d+ )?- /)).toHaveCount(0);
      await expect(page.getByText('2 exercícios · 90 s depois do grupo', { exact: true })).toBeVisible();

      // Trocar de sessão é leitura também.
      await page.getByRole('tab', { name: /Costas e bíceps/ }).click();
      await expect(page.getByText('Remada curvada', { exact: true }).first()).toBeVisible();

      // Nada de escrita: nem Editar, nem campo, alça, ⋯, adicionar, excluir, trocar, salvar ou publicar.
      await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
      await expect(page.getByRole('textbox')).toHaveCount(0);
      await expect(page.getByTestId('alca-de-arraste')).toHaveCount(0);
      for (const nome of [/^Adicionar/, /^Excluir/, /^Mais ações/, /^Arrastar/, /^Trocar/, /^Editar sessão/, /^Salvar/, /^Publicar/, /^Validar/, /^Desfazer/, /Sessão$/]) {
        await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
      }
      await expect(page.getByText('Editando', { exact: true })).toHaveCount(0);
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('quem edita: o mesmo selo, "Editar" leva ao …/editar e a visualização não grava nada', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, EDITA);
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await expect(page.getByText('Supino reto com barra', { exact: true }).first()).toBeVisible();
      // Recarregar continua na visualização (link direto, nada de troca automática para o editor).
      await page.reload();
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/treinador/treinos/${PLANO_ID}$`));
      expect(escritas(pedidos)).toEqual([]);
      await page.getByRole('button', { name: 'Editar', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/treinos/${PLANO_ID}/editar$`));
      await expect(page.getByRole('button', { name: /^Editar sessão/ })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('D10: mostra o rascunho atual, com "Alterações não publicadas"', async ({ page }) => {
      const base = planoDetalhe(false);
      const plano: PlanoDetalhe<ConteudoTreino> = {
        ...base,
        plano: { ...base.plano, versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: true },
        versoes: [{ id: 'v0000000-0000-4000-8000-0000000000e1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
        rascunho: { ...base.rascunho, sessoes: [{ ...base.rascunho.sessoes[0], nome: 'Sessão só do rascunho' }, ...base.rascunho.sessoes.slice(1)] },
      };
      const { pedidos, errosDaPagina } = await abrir(page, SO_VER, plano);
      await expect(page.getByText('Alterações não publicadas', { exact: true })).toBeVisible();
      await expect(page.getByRole('tab', { name: /Sessão só do rascunho/ })).toBeVisible();
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('"Ver como o aluno" abre a prévia e o PDF do rascunho sai sem salvar (R1)', async ({ page }) => {
      const { pedidos, errosDaPagina, naoTratadas } = await abrir(page, [...EDITA]);
      await page.getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
      const previa = page.getByRole('dialog', { name: 'Ver como o aluno' });
      await expect(previa).toBeVisible();
      await previa.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(previa).toHaveCount(0);
      // O nome acessível contém o texto visível (WCAG 2.5.3): "PDF (rascunho)" no PC, "PDF do rascunho" no ícone do celular.
      await page.getByRole('button', { name: largura < 768 ? 'PDF do rascunho' : 'PDF (rascunho)', exact: true }).click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { __impressoes: number }).__impressoes)).toBe(1);
      expect(escritas(pedidos)).toEqual([]);
      // O PDF lê a marca da consultoria: nenhum pedido ficou sem resposta simulada (404 calado).
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}

test('1920: o Resumo da sessão à direita e a lista recolhem como no editor (trilho)', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  const { errosDaPagina } = await abrir(page, SO_VER);
  await expect(page.getByTestId('coluna-resumo-sessao').getByText('Séries por tipo', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Recolher resumo da sessão' }).click();
  await expect(page.getByRole('button', { name: 'Expandir resumo da sessão' })).toBeVisible();
  await page.getByRole('button', { name: 'Expandir resumo da sessão' }).click();
  await page.getByRole('button', { name: 'Recolher lista de exercícios' }).click();
  // O trilho da lista recolhida tem os números, mas não o "+" de adicionar (só leitura).
  await expect(page.getByRole('button', { name: 'Expandir lista de exercícios' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Adicionar à sessão' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Expandir lista de exercícios' }).click();
  expect(errosDaPagina).toEqual([]);
});

test('sem o TREINO_LER: o aviso de sem acesso, sem pedir o plano', async ({ page }) => {
  const api = await simularApi(page, { ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR })) });
  await page.goto(`/treinador/treinos/${PLANO_ID}`);
  await expect(page.getByText('Sem acesso a esta tela', { exact: true })).toBeVisible();
  expect(api.pedidos.some((p) => p.caminho === `/planos-treino/${PLANO_ID}`)).toBe(false);
});

for (const largura of [390, 1280]) {
  test(`a API devolvendo 404: a mensagem de não encontrado, com "Voltar à lista" (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: SO_VER })),
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      [`GET /planos-treino/${PLANO_ID}`]: erroApi(404, 'Plano não encontrado.', 'NAO_ENCONTRADO'),
    });
    await page.goto(`/treinador/treinos/${PLANO_ID}`);
    await expect(page.getByText('Plano não encontrado.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Voltar à lista' })).toBeVisible();
  });
}
