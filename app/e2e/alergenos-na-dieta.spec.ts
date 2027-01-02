import { expect, test, type Page } from '@playwright/test';

import type { AlergenosDaDieta, ConteudoDieta, ItemDieta, PlanoDetalhe, VersaoDetalhe } from '../src/api/tipos';
import { sessaoDeAluno } from './aluno';
import { MARCA, PERMISSOES_TREINADOR, semInternet, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Alerta de alérgeno na dieta (`docs/planos/alergenos-na-dieta.md`): no aluno e no editor, no alimento, no prato e na troca,
 * e a dieta guardada continua avisando sem internet. Só dados fictícios. Com `CAPTURAS=<pasta>`, guarda as telas.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-000000000261';
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000262';
const QUEIJO = 'f0000000-0000-4000-8000-000000000263';
const PAO = 'f0000000-0000-4000-8000-000000000264';

const item = (uid: string, alimentoId: string | null, nome: string): ItemDieta => ({
  uid, alimentoId, nome, quantidade: 100, unidade: 'g', kcal: 100, proteina: 5, carboidrato: 10, gordura: 2, manual: alimentoId === null,
});
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], ergogenicos: null,
  suplementacao: [{ uid: 's1', nome: 'Suplemento fictício', dose: '1 scoop', horario: '08:00', observacao: '', link: null }],
  refeicoes: [{ uid: 'cafe', nome: 'Café', horario: '07:00', observacao: null, opcoes: [{ uid: 'a', rotulo: 'A', itens: [
    { ...item('i1', PAO, 'Pão fictício'), substitutos: [{ alimentoId: QUEIJO, nome: 'Queijo fictício', quantidade: 30, unidade: 'g' }] },
    item('i2', QUEIJO, 'Queijo fictício'),
  ] }] }],
};
const ALERGENOS: AlergenosDaDieta = {
  restrito: false, alergias: ['Leite'], semAlerta: ['corante fictício'],
  alimentos: [{ alimentoId: QUEIJO, nome: 'Queijo fictício', contem: ['Leite'], sempre: [], naoUsar: true }],
};
const CONTEM = 'Contém leite';
const NAO_CONFERIDO = 'Não conferido para leite, veja o rótulo';
const SEM_CONFERIR = 'Não foi possível conferir os alérgenos desta dieta. Conecte à internet para atualizar e veja os rótulos.';
const NO_ALTO = 'Cuidado sem alerta automático: corante fictício. Veja o rótulo.';

const versao: VersaoDetalhe<ConteudoDieta> = {
  id: 'd0000000-0000-4000-8000-000000000265', planoId: PLANO_ID, numero: 1, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31',
  publicadoEm: '2026-12-01T12:00:00Z', conteudo: CONTEUDO,
};

const semRolagemDeLado = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const capturar = async (page: Page, nome: string) => {
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nome}.png`, fullPage: true });
};

for (const largura of [390, 1366]) {
  test(`dieta do aluno avisa no alimento, no prato e na troca, também sem internet (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let semRede = false;
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/dieta': (_pedido, route) => (semRede ? semInternet(page, route)
        : route.fulfill({ json: { dieta: versao, pastaConcluidaEm: null, pastaAtual: true, alergenos: ALERGENOS } })),
      'GET /aluno/pesos': { corpo: [] },
    });
    await page.goto('/aluno/dieta');
    // "Contém": o queijo e o prato. "Não conferido": o pão e o cartão do suplemento escrito (no prato, o contém vence).
    await expect(page.getByText(CONTEM, { exact: true })).toHaveCount(2);
    await expect(page.getByText(NAO_CONFERIDO, { exact: true })).toHaveCount(2);
    await expect(page.getByText(NO_ALTO, { exact: true })).toBeVisible();
    await expect(page.getByText(/não contém|liberado|seguro para/i)).toHaveCount(0);
    await page.getByRole('button', { name: /^Pode trocar por 1 opção/ }).click();
    await expect(page.getByTestId('substitutos-do-alimento').getByText(CONTEM, { exact: true })).toBeVisible();
    expect(await semRolagemDeLado(page)).toBe(true);
    await capturar(page, `aluno-${largura}`);

    semRede = true;
    await page.reload();
    await expect(page.getByText('Sem conexão — mostrando a última versão salva', { exact: true })).toBeVisible();
    await expect(page.getByText(CONTEM, { exact: true })).toHaveCount(2);
    await expect(page.getByText(NAO_CONFERIDO, { exact: true })).toHaveCount(2);
    expect(errosDaPagina).toEqual([]);
  });

  test(`dieta guardada sem a informação de alérgenos diz que não conferiu (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    let semRede = false;
    // Sem o campo, como a cópia que ficou no aparelho antes dos alertas (`route.fulfill` direto: a API falsa o completaria).
    await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/dieta': (_pedido, route) => (semRede ? semInternet(page, route)
        : route.fulfill({ json: { dieta: versao, pastaConcluidaEm: null, pastaAtual: true } })),
      'GET /aluno/pesos': { corpo: [] },
    });
    await page.goto('/aluno/dieta');
    await expect(page.getByText(SEM_CONFERIR, { exact: true })).toBeVisible();
    semRede = true;
    await page.reload();
    await expect(page.getByText(SEM_CONFERIR, { exact: true })).toBeVisible();
    expect(await semRolagemDeLado(page)).toBe(true);
  });

  test(`editor da dieta avisa o treinador no alimento e no prato (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const detalhe = {
      plano: {
        id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
        versaoPublicada: null, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
      },
      rascunho: CONTEUDO,
      versoes: [],
    } as unknown as PlanoDetalhe<ConteudoDieta>;
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR'] })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /alimentos': { corpo: [] },
      'GET /alimentos/fatores': { corpo: [] },
      'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
      [`GET /alunos/${ALUNO_ID}/cuidados/alimentos`]: { corpo: ALERGENOS },
      [`GET /planos-dieta/${PLANO_ID}`]: { corpo: detalhe },
    });
    await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
    await expect(page.getByText(NO_ALTO, { exact: true })).toBeVisible();
    const fechada = page.getByRole('button', { name: '07:00 · Café, fechado' });
    if (await fechada.count()) await fechada.click();
    // "Contém": o queijo e o prato; o pão, não conferido.
    await expect(page.getByText(CONTEM, { exact: true }).filter({ visible: true })).toHaveCount(2);
    await expect(page.getByText(NAO_CONFERIDO, { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await page.getByRole('button', { name: /^Pão fictício, / }).click();
    await expect(page.getByRole('region', { name: 'Editando Pão fictício' }).getByText(CONTEM, { exact: true })).toBeVisible();
    expect(await semRolagemDeLado(page)).toBe(true);
    await capturar(page, `editor-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });
}
