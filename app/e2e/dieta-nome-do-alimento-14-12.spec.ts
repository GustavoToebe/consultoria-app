import { expect, test, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso, erroApi } from './api-falsa';

/**
 * Editor de dieta, "Alterar nome de exibição" do alimento (D2, 14/12): no ⋯ do item da biblioteca, a folha muda só o nome
 * (o `alimentoId`, a quantidade e os valores ficam); a linha mostra o nome novo e, discreto, o da biblioteca; "Restaurar
 * nome da biblioteca" volta ao original; trocar o alimento leva o nome do novo; o item manual não tem a ação. Nome vazio
 * trava o "Salvar nome" com a mensagem no campo. Em 390 e 1280 px, nos temas claro e escuro. Só dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000e1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000e2';

const alimento = (id: string, nome: string, kcal: number, p: number, c: number, g: number): Alimento =>
  ({ id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g, gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: null });
const ARROZ: Alimento = { ...alimento('arroz', 'Arroz fictício', 128, 2.5, 28, 0.2), fibra: 1.6 };
const PAO = alimento('pao', 'Pão fictício', 266, 8.4, 49.6, 3.2);

// Valores do item "defasados" de propósito (a biblioteca mudou depois, e o item é de antes da fibra): renomear não pode
// recalcular, então depois do "Salvar nome" a kcal segue 190 e a fibra segue nula.
const ITEM_ARROZ: ItemDieta = { uid: 'almoco-arroz', alimentoId: 'arroz', nome: 'Arroz fictício', quantidade: 150, unidade: 'g', kcal: 190, proteina: 3.75, carboidrato: 42, gordura: 0.3, fibra: null, manual: false };
const ITEM_MANUAL: ItemDieta = { uid: 'almoco-manual', alimentoId: null, nome: 'Item manual fictício', quantidade: 1, unidade: 'un', kcal: 80, proteina: 2, carboidrato: 15, gordura: 1, manual: true };

const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: null, aguaLitros: null, variacoes: [],
  refeicoes: [{ uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'almoco-a', rotulo: 'A', itens: [ITEM_ARROZ, ITEM_MANUAL] }] }],
};

const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000e3', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

async function abrirEditor(page: Page, largura: number, tema: 'CLARO' | 'ESCURO') {
  await page.setViewportSize({ width: largura, height: 1000 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'BIBLIOTECA_LER'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    // A mesma rota serve os alimentos e os suplementos (`?tipo=SUPLEMENTO`): estes ficam vazios.
    'GET /alimentos': (pedido: PedidoFalso, route) => route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify(pedido.busca.get('tipo') === 'SUPLEMENTO' ? [] : [ARROZ, PAO]) }),
    'GET /alimentos/fatores': { corpo: [] },
    'GET /catalogo/alimentos': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    [`PUT /planos-dieta/${PLANO_ID}/rascunho`]: { corpo: { ...DETALHE, plano: { ...DETALHE.plano, versao: 2 } } },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByTestId('titulo-das-refeicoes')).toBeVisible();
  // A única refeição já abre (no celular, empilhada e aberta; no PC, no inspetor): os itens estão à vista.
  if (largura < 1280) await expect(page.getByRole('button', { name: 'Fechar 12:00 · Almoço' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mais ações de Arroz fictício' })).toBeVisible();
  return api;
}

async function salvarERetornar(page: Page, pedidos: PedidoFalso[]): Promise<ConteudoDieta> {
  const doRascunho = () => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.endsWith('/rascunho'));
  const antes = doRascunho().length;
  await page.getByRole('button', { name: 'Salvar rascunho' }).click();
  await expect.poll(() => doRascunho().length).toBe(antes + 1);
  return (doRascunho().at(-1)?.corpo as { conteudo: ConteudoDieta }).conteudo;
}

const linha = (page: Page, inicio: RegExp) => page.getByRole('button', { name: inicio });

async function renomear(page: Page, de: string, para: string) {
  await page.getByRole('button', { name: `Mais ações de ${de}` }).click();
  await page.getByRole('button', { name: /^Alterar nome de exibição/ }).click();
  const folha = page.getByRole('dialog', { name: 'Nome de exibição' });
  await expect(folha.getByRole('textbox', { name: 'Nome de exibição' })).toHaveValue(de);
  await folha.getByRole('textbox', { name: 'Nome de exibição' }).fill(para);
  await folha.getByRole('button', { name: 'Salvar nome' }).click();
  await expect(folha).toHaveCount(0);
}

for (const tema of ['CLARO', 'ESCURO'] as const) {
  for (const largura of [390, 1280]) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;
    test(`alterar nome de exibição, restaurar e trocar o alimento (${sufixo})`, async ({ page }, testInfo) => {
      const { pedidos, naoTratadas, errosDaPagina } = await abrirEditor(page, largura, tema);

      // O item manual não tem a ação (o nome dele já se digita no editor).
      await page.getByRole('button', { name: 'Mais ações de Item manual fictício' }).click();
      await expect(page.getByRole('button', { name: /^Alterar nome de exibição/ })).toHaveCount(0);
      await page.keyboard.press('Escape');

      // A folha: nome vazio trava o salvar com a mensagem; o original aparece como apoio.
      await page.getByRole('button', { name: 'Mais ações de Arroz fictício' }).click();
      await page.getByRole('button', { name: /^Alterar nome de exibição/ }).click();
      const folha = page.getByRole('dialog', { name: 'Nome de exibição' });
      const campo = folha.getByRole('textbox', { name: 'Nome de exibição' });
      await expect(campo).toHaveValue('Arroz fictício');
      await expect(folha.getByText('Na biblioteca: Arroz fictício', { exact: true })).toBeVisible();
      await expect(folha.getByRole('button', { name: 'Restaurar nome da biblioteca' })).toHaveCount(0);
      await campo.fill('   ');
      await expect(folha.getByText('Informe o nome que o aluno vai ver.').first()).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`folha-erro-${sufixo}.png`) });
      await campo.fill('Arroz soltinho');
      await expect(folha.getByRole('button', { name: 'Restaurar nome da biblioteca' })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`folha-${sufixo}.png`) });
      await folha.getByRole('button', { name: 'Salvar nome' }).click();
      await expect(folha).toHaveCount(0);

      // A linha: o nome de exibição e, discreto, o da biblioteca; o leitor ouve os dois na frase da linha.
      await expect(linha(page, /^Arroz soltinho, na biblioteca: Arroz fictício, quantidade 150 g/)).toBeVisible();
      await expect(page.getByText('Na biblioteca: Arroz fictício', { exact: true })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`linha-renomeada-${sufixo}.png`), fullPage: true });

      // Gravado: só o nome mudou; o vínculo, a quantidade e os valores continuam.
      const salvo = await salvarERetornar(page, pedidos);
      expect(salvo.refeicoes[0].opcoes[0].itens[0]).toMatchObject({ uid: 'almoco-arroz', alimentoId: 'arroz', nome: 'Arroz soltinho', quantidade: 150, unidade: 'g', manual: false, kcal: 190, proteina: 3.75, fibra: null });

      // Restaurar pelo ⋯ volta ao nome da biblioteca e tira a indicação.
      await page.getByRole('button', { name: 'Mais ações de Arroz soltinho' }).click();
      await page.getByRole('button', { name: /^Restaurar nome da biblioteca/ }).click();
      await expect(linha(page, /^Arroz fictício, quantidade 150 g/)).toBeVisible();
      await expect(page.getByText('Na biblioteca: Arroz fictício', { exact: true })).toHaveCount(0);

      // Trocar o alimento de um item renomeado leva o nome do novo (o de exibição antigo não fica).
      await renomear(page, 'Arroz fictício', 'Arroz da casa');
      await linha(page, /^Arroz da casa, na biblioteca/).click();
      await page.getByRole('button', { name: 'Trocar alimento: Arroz da casa' }).click();
      await page.getByRole('dialog', { name: 'Trocar alimento' }).getByRole('radiogroup', { name: 'Manter' }).getByRole('radio', { name: 'Quantidade', exact: true }).click();
      await page.getByRole('textbox', { name: 'Buscar alimento' }).fill('pão');
      await page.getByRole('option', { name: /^Pão fictício,/ }).click();
      await expect(linha(page, /^Pão fictício, quantidade 150 g/)).toBeVisible();
      await expect(page.getByText(/^Na biblioteca:/)).toHaveCount(0);
      const trocado = await salvarERetornar(page, pedidos);
      expect(trocado.refeicoes[0].opcoes[0].itens[0]).toMatchObject({ alimentoId: 'pao', nome: 'Pão fictício', quantidade: 150 });

      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}
