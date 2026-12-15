import { expect, test, type Page } from '@playwright/test';

import type { AlunoDetalhe, ConteudoMobilidadeApi, PlanoDetalhe, Receita } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, type RespostasApi } from './api-falsa';

/**
 * Modo somente leitura (Frente 4, `docs/planos/modo-somente-leitura.md`), passo 5: a visualização da mobilidade do aluno
 * (`/treinador/mobilidades/:id`), do modelo de mobilidade e do pacote de planos (`/treinador/planejamento/modelo/:id`). O
 * rascunho no próprio editor em leitura (14/12: abas, lista, item aberto, Resumo), o selo "Somente leitura" e nenhum controle de escrita; "Editar"
 * só com a permissão de alterar, e leva ao `…/editar`; o PDF do rascunho sai sem salvar (R1). No pacote, cada plano abre a
 * leitura dele. Só dados fictícios.
 */

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000m5';
const MOB_ID = 'p0000000-0000-4000-8000-0000000000m5';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000000m5';
const PACOTE_ID = 'r0000000-0000-4000-8000-0000000000k5';

const MOBILIDADE: ConteudoMobilidadeApi = {
  orientacoes: 'Faça antes do treino, sem pressa.',
  secoes: [
    { uid: 's1', titulo: 'Aquecimento', itens: [
      { uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: 'https://www.youtube.com/watch?v=abcdefghijk', observacao: 'Respire fundo em cada volta.' },
      { uid: 'i2', nome: 'Rotação torácica', prescricao: null, videoUrl: null },
    ] },
    { uid: 's2', titulo: 'Quadril', itens: [{ uid: 'i3', nome: 'Abertura de quadril', prescricao: '3 x 30s cada lado', videoUrl: null }] },
  ],
};
const PLANO: PlanoDetalhe<ConteudoMobilidadeApi> = {
  plano: { id: MOB_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Mobilidade de teste', inicio: '2026-11-02', fim: '2026-11-29', ativo: true,
    versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1 },
  rascunho: MOBILIDADE,
  versoes: [],
};
const PUBLICADO: PlanoDetalhe<ConteudoMobilidadeApi> = {
  ...PLANO,
  plano: { ...PLANO.plano, versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z' },
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000m5', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
};
const MODELO: Receita = { id: MODELO_ID, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Mobilidade de quadril', descricao: 'Modelo fictício para o aquecimento.', conteudo: MOBILIDADE, ordem: 0, pastaId: null, versao: 1 };
const PACOTE: Receita = {
  id: PACOTE_ID, tipo: 'PASTA_PLANO', origem: 'CONSULTORIA', nome: 'Pacote de início', descricao: null, ordem: 1, pastaId: null, versao: 1,
  conteudo: { planos: [
    { titulo: 'Semana A', treino: { sessoes: [{ uid: 't1', nome: 'Treino A', exercicios: [] }] }, dieta: null },
    { titulo: 'Dieta base', treino: null, dieta: { refeicoes: [{ uid: 'r1', nome: 'Café da manhã', itens: [] }] } },
    { titulo: 'Mobilidade geral', treino: null, dieta: null, mobilidade: MOBILIDADE },
  ] },
};
const FICHA: AlunoDetalhe = {
  id: ALUNO_ID, nome: 'Aluna Fictícia', email: 'aluna@exemplo.test', telefone: null, objetivo: null,
  ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 1, diasAtualizacao: null, anonimizado: false,
  emailDeAcesso: 'aluna@exemplo.test', aguardandoPrimeiroAcesso: false,
};

const SO_VER = [...PERMISSOES_TREINADOR, 'TREINO_LER', 'MODELO_LER'];
const EDITA = [...SO_VER, 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'MODELO_ALTERAR'];

// Fora a renovação da sessão (a API falsa a recusa ao abrir).
const escritas = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/')).map((p) => `${p.metodo} ${p.caminho}`);

async function abrir(page: Page, permissoes: string[], caminho: string, extra: RespostasApi = {}) {
  // `window.print` só conta: o diálogo do navegador não abre no teste.
  await page.addInitScript(() => {
    (window as unknown as { __impressoes: number }).__impressoes = 0;
    window.print = () => { (window as unknown as { __impressoes: number }).__impressoes += 1; };
  });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /receitas': { corpo: [MODELO, PACOTE] },
    'GET /pastas-modelos': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: { corpo: MODELO },
    [`GET /receitas/${PACOTE_ID}`]: { corpo: PACOTE },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: FICHA },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-mobilidade/${MOB_ID}`]: (_p, route) => json(route, PLANO),
    ...extra,
  });
  await page.goto(caminho);
  return api;
}

/** Nenhum controle de escrita na tela: nem campo, alça, ⋯, adicionar, excluir, salvar, publicar ou colar. */
async function semEscrita(page: Page) {
  await expect(page.getByRole('textbox')).toHaveCount(0);
  for (const nome of [/^Adicionar/, /^Excluir/, /^Remover/, /^Mais ações/, /^Arrastar/, /^Salvar/, /^Publicar/, /^Validar/, /^Desfazer/, /^Novo item/, /^Modelos$/, /^Colar/, /^Aplicar/, /^Editar nome/]) {
    await expect(page.getByRole('button', { name: nome })).toHaveCount(0);
  }
}

for (const largura of [390, 1280]) {
  test.describe(`visualização da mobilidade em ${largura}px`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: largura, height: 900 }); });

    test('plano do aluno, quem só vê: seções e itens no arranjo do editor, o selo e nenhum controle de escrita', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, SO_VER, `/treinador/mobilidades/${MOB_ID}`);
      await expect(page.getByRole('heading', { level: 1, name: 'Mobilidade de Aluna Fictícia' })).toBeVisible();
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await expect(page.getByText('O aluno ainda não vê', { exact: true })).toBeVisible();
      // As orientações na Configuração do plano (recolhida, como no editor).
      await page.getByRole('button', { name: /^Configuração do plano/ }).click();
      await expect(page.getByText('Faça antes do treino, sem pressa.', { exact: true })).toBeVisible();
      // O editor em leitura (14/12): a seção pela aba, os itens na lista e o escolhido com os valores no lugar dos campos.
      await expect(page.getByRole('tab', { name: /^Aquecimento, 2 itens/ })).toHaveAttribute('aria-selected', 'true');
      const item = page.getByTestId('item-aberto');
      const linha = (n: number, nome: string) => page.getByRole('button', { name: new RegExp(`^Item ${n} de 2: ${nome}`) });
      // Em uma coluna nada vem aberto; em duas, o 1º item fica no centro.
      if (largura < 768) await linha(1, 'Gato-vaca').click();
      await expect(item).toContainText('Item 1 de 2 · Aquecimento');
      await expect(item.getByText('2 x 10', { exact: true })).toBeVisible();
      await expect(item.getByText('Respire fundo em cada volta.', { exact: true })).toBeVisible();
      await expect(item.getByText('Vídeo adicionado', { exact: true })).toBeVisible();
      await expect(item.getByRole('button', { name: 'Abrir vídeo do item 1 (nova aba)' })).toBeVisible();
      // Vazio dito em tom suave (15/12, no lugar do "—"): sem prescrição, sem vídeo (sem miniatura) e sem observação.
      await linha(2, 'Rotação torácica').click();
      await expect(item).toContainText('Item 2 de 2 · Aquecimento');
      for (const vazio of ['Sem prescrição', 'Sem vídeo', 'Sem observação']) await expect(item.getByText(vazio, { exact: true })).toBeVisible();
      await expect(item.getByText('—', { exact: true })).toHaveCount(0);
      await expect(item.getByTestId('miniatura-do-video')).toHaveCount(0);
      // A aba escolhe a seção, também na leitura.
      await expect(page.getByText('Abertura de quadril', { exact: true })).toHaveCount(0);
      await page.getByRole('tab', { name: /^Quadril, / }).click();
      await expect(page.getByText('Abertura de quadril', { exact: true }).first()).toBeVisible();
      await expect(page.getByTestId('alca-de-arraste')).toHaveCount(0);
      // Sem pendências nem "Corrigir" na leitura (o item sem prescrição é pendência só no editor).
      await expect(page.getByText(/pendência/)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
      await semEscrita(page);
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('plano do aluno, quem edita: o mesmo selo, "Editar" leva ao …/editar e a visualização não grava nada', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, EDITA, `/treinador/mobilidades/${MOB_ID}`);
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await expect(page.getByText('Gato-vaca', { exact: true }).first()).toBeVisible();
      await semEscrita(page);
      // Recarregar continua na visualização (link direto).
      await page.reload();
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/treinador/mobilidades/${MOB_ID}$`));
      expect(escritas(pedidos)).toEqual([]);
      await page.getByRole('button', { name: 'Editar', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/mobilidades/${MOB_ID}/editar$`));
      await expect(page.getByRole('button', { name: 'Adicionar seção' })).toBeVisible();
      expect(errosDaPagina).toEqual([]);
    });

    test('"Ver como o aluno vê" abre a prévia e o PDF do rascunho sai sem salvar (R1)', async ({ page }) => {
      const { pedidos, errosDaPagina, naoTratadas } = await abrir(page, EDITA, `/treinador/mobilidades/${MOB_ID}`);
      await page.getByRole('button', { name: 'Ver como o aluno vê', exact: true }).first().click();
      const previa = page.getByRole('dialog', { name: 'Como o aluno vê' });
      await expect(previa.getByText('Abertura de quadril')).toBeVisible();
      await previa.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(previa).toHaveCount(0);
      await page.getByRole('button', { name: largura < 768 ? 'PDF do rascunho' : 'PDF (rascunho)', exact: true }).click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { __impressoes: number }).__impressoes)).toBe(1);
      expect(escritas(pedidos)).toEqual([]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('publicado: o selo do que o aluno vê e o PDF da versão, sem salvar', async ({ page }) => {
      const { pedidos, errosDaPagina, naoTratadas } = await abrir(page, SO_VER, `/treinador/mobilidades/${MOB_ID}`, {
        [`GET /planos-mobilidade/${MOB_ID}`]: (_p, route) => json(route, PUBLICADO),
        [`GET /planos-mobilidade/${MOB_ID}/versoes/1`]: { corpo: { id: PUBLICADO.versoes[0].id, numero: 1, titulo: 'Mobilidade de teste', inicio: '2026-11-02', fim: '2026-11-29', publicadoEm: '2026-11-01T12:00:00Z', conteudo: MOBILIDADE } },
      });
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await expect(page.getByText(/^Publicado/).first()).toBeVisible();
      await page.getByRole('button', { name: largura < 768 ? 'PDF da versão 1' : 'PDF v1', exact: true }).click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { __impressoes: number }).__impressoes)).toBe(1);
      expect(pedidos.some((p) => p.caminho === `/planos-mobilidade/${MOB_ID}/versoes/1`)).toBe(true);
      expect(escritas(pedidos)).toEqual([]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('plano sem itens: o vazio, sem a seção em branco do editor', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, SO_VER, `/treinador/mobilidades/${MOB_ID}`, {
        [`GET /planos-mobilidade/${MOB_ID}`]: (_p, route) => json(route, { ...PLANO, rascunho: { orientacoes: null, secoes: [] } }),
      });
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      // O vazio da leitura ("Sem itens"), nunca a seção em branco que o editor cria para começar.
      await expect(page.getByText('Sem itens', { exact: true })).toBeVisible();
      await expect(page.getByRole('tab', { name: /^Seção 1, / })).toHaveCount(0);
      expect(errosDaPagina).toEqual([]);
    });

    test('modelo de mobilidade: só MODELO_LER vê tudo sem "Editar"; com MODELO_ALTERAR, "Editar" leva ao …/editar', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, SO_VER, `/treinador/planejamento/modelo/${MODELO_ID}`);
      await expect(page.getByRole('heading', { level: 1, name: MODELO.nome })).toBeVisible();
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      // "Sobre o modelo" recolhido, como no editor: aberto, nome, descrição e orientações.
      await page.getByRole('button', { name: /^Sobre o modelo/ }).click();
      await expect(page.getByText('Modelo fictício para o aquecimento.', { exact: true })).toBeVisible();
      await expect(page.getByText('Gato-vaca', { exact: true }).first()).toBeVisible();
      await expect(page.getByText(/^PDF/)).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
      await semEscrita(page);
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('modelo de mobilidade, quem edita: "Editar" leva ao editor do modelo', async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, EDITA, `/treinador/planejamento/modelo/${MODELO_ID}`);
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      await semEscrita(page);
      await page.getByRole('button', { name: 'Editar', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/planejamento/modelo/${MODELO_ID}/editar$`));
      await expect(page.getByRole('button', { name: 'Salvar modelo' }).first()).toBeVisible();
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('pacote: cada plano abre a leitura dele, sem nenhum controle de escrita', async ({ page }) => {
      const { pedidos, errosDaPagina, naoTratadas } = await abrir(page, SO_VER, `/treinador/planejamento/modelo/${PACOTE_ID}`);
      await expect(page.getByRole('heading', { level: 1, name: PACOTE.nome })).toBeVisible();
      await expect(page.getByText('Somente leitura', { exact: true })).toBeVisible();
      const lista = page.getByRole('list', { name: 'Planos do pacote' });
      await expect(lista.getByRole('listitem')).toHaveCount(3);
      await expect(lista.getByText('Semana de treino · 1 sessão · sem exercícios', { exact: true })).toBeVisible();
      await expect(lista.getByText('Mobilidade · 2 seções · 3 itens', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
      await semEscrita(page);

      await lista.getByRole('button', { name: 'Ver como o aluno vê: Semana A' }).click();
      const doTreino = page.getByRole('dialog', { name: 'Ver como o aluno' });
      await expect(doTreino.getByText('Treino A').first()).toBeVisible();
      await doTreino.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(doTreino).toHaveCount(0);

      await lista.getByRole('button', { name: 'Ver como o aluno vê: Dieta base' }).click();
      const daDieta = page.getByRole('dialog', { name: 'Ver como o aluno' });
      await expect(daDieta.getByText('Café da manhã').first()).toBeVisible();
      await daDieta.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(daDieta).toHaveCount(0);

      await lista.getByRole('button', { name: 'Ver como o aluno vê: Mobilidade geral' }).click();
      const daMobilidade = page.getByRole('dialog', { name: 'Como o aluno vê' });
      await expect(daMobilidade.getByText('Abertura de quadril')).toBeVisible();
      await daMobilidade.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(daMobilidade).toHaveCount(0);

      expect(escritas(pedidos)).toEqual([]);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('pacote vazio, quem edita: o vazio dito e "Editar" leva ao editor', async ({ page }) => {
      const { errosDaPagina } = await abrir(page, EDITA, `/treinador/planejamento/modelo/${PACOTE_ID}`, {
        [`GET /receitas/${PACOTE_ID}`]: { corpo: { ...PACOTE, conteudo: { planos: [] } } },
      });
      await expect(page.getByText(/^Pacote vazio/)).toBeVisible();
      await page.getByRole('button', { name: 'Editar', exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/treinador/planejamento/modelo/${PACOTE_ID}/editar$`));
      expect(errosDaPagina).toEqual([]);
    });

    test('a API devolvendo 404: a mensagem de não encontrado, com "Voltar à lista"', async ({ page }) => {
      await abrir(page, SO_VER, `/treinador/mobilidades/${MOB_ID}`, {
        [`GET /planos-mobilidade/${MOB_ID}`]: erroApi(404, 'Plano não encontrado.', 'NAO_ENCONTRADO'),
      });
      await expect(page.getByText('Plano não encontrado.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Voltar à lista' })).toBeVisible();
    });
  });
}

test('1920: o Resumo da 3ª coluna recolhe num trilho e volta, com o foco no botão', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const { errosDaPagina } = await abrir(page, SO_VER, `/treinador/mobilidades/${MOB_ID}`);
  const coluna = page.getByTestId('coluna-resumo-mobilidade');
  await expect(coluna.getByText('Itens por seção', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Recolher resumo da mobilidade' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Expandir resumo da mobilidade' })).toBeFocused();
  await expect(coluna.getByText('Itens por seção', { exact: true })).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Recolher resumo da mobilidade' })).toBeFocused();
  await expect(coluna.getByText('Itens por seção', { exact: true })).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

test('sem o TREINO_LER: o aviso de sem acesso, sem pedir o plano', async ({ page }) => {
  const api = await simularApi(page, { ...(await sessao(page, TREINADOR, { permissoes: PERMISSOES_TREINADOR })) });
  await page.goto(`/treinador/mobilidades/${MOB_ID}`);
  await expect(page.getByText('Sem acesso a esta tela', { exact: true })).toBeVisible();
  expect(api.pedidos.some((p) => p.caminho === `/planos-mobilidade/${MOB_ID}`)).toBe(false);
});
