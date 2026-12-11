import { expect, test, type Page } from '@playwright/test';

import type { ConteudoTreino, PlanoDetalhe, Receita } from '../src/api/tipos';
import { carga, exercicio, rir, serie, sessao as sessaoDeTreino } from '../src/dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../src/dominio/metodologiaPadrao';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';
import { linhaDaSerie } from './linhaDaSerie';

/**
 * R1128-C03 (reuniões de 28/11 e 30/11): no editor de séries uma série "sumia" ou outra "tomava o lugar dela". A causa (01/12)
 * era trocar o tipo de um bloco para o do vizinho: as séries ficavam iguais, o agrupamento as juntava e a troca de volta
 * reescrevia as do vizinho; "sair sem salvar e entrar de novo" era o contorno. Agora o bloco aberto fica congelado
 * (`dominio/blocoAberto`). Aqui: a troca e a volta; sair pela guarda (as três opções) e voltar ao editor (pelo menu, pelo
 * voltar e avançar do navegador, pela lista do Planejamento, com a leitura lenta), no modelo de dia e no treino do aluno; e
 * o "Desfazer: <rótulo>" com Ctrl+Z. Só dados fictícios.
 */

const MODELO_ID = 'd0000000-0000-4000-8000-0000000c0301';
const PC = { width: 1440, height: 1000 };

/** Dia de treino com Aquecimento, FS e WS (as séries da A-03) e um segundo exercício com duas WS iguais. */
function diaFicticio(): ConteudoTreino {
  const supino = exercicio('ex-supino', {
    nome: 'Supino de teste', modalidade: 'LIVRE', series: [
      serie('s-aq', { tipo: 'WARM_UP', repsMin: 12, repsMax: 15, carga: carga('PERCENTUAL_WS', 40), descansoSegundos: 60 }),
      serie('s-fs', { tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: carga('PERCENTUAL_WS', 70), descansoSegundos: 90 }),
      // A WS como o "+ WS" a cria (o padrão da metodologia: 3 a 6, carga de trabalho, RIR 0), como nos modelos do Bruce.
      serie('s-ws1', { repsMin: 3, repsMax: 6, esforco: rir(0), descansoSegundos: 120 }),
      serie('s-ws2', { repsMin: 3, repsMax: 6, esforco: rir(0), descansoSegundos: 120 }),
    ],
  });
  const remada = exercicio('ex-remada', {
    nome: 'Remada de teste', modalidade: 'LIVRE', series: [
      serie('r-ws1', { repsMin: 8, repsMax: 10, esforco: rir(1), descansoSegundos: 90 }),
      serie('r-ws2', { repsMin: 8, repsMax: 10, esforco: rir(1), descansoSegundos: 90 }),
    ],
  });
  return {
    metodologia: { id: 'r0000000-0000-4000-8000-0000000c0301', nome: 'Metodologia de teste', configuracao: CONFIGURACAO_PADRAO },
    objetivo: null, orientacoes: null, sessoes: [sessaoDeTreino('dia', [supino, remada], [], { nome: 'Dia de teste' })],
  };
}

const modeloSalvo = (): Receita => ({
  id: MODELO_ID, tipo: 'SESSAO_TREINO', origem: 'CONSULTORIA', nome: 'Dia fictício', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: diaFicticio(),
});

/** "Série N · Tipo" de cada bloco, na ordem da tabela (o nome acessível da linha começa assim). */
async function blocos(page: Page): Promise<string[]> {
  const nomes = await linhaDaSerie(page, /^Série \d/).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.textContent ?? ''));
  return nomes.map((n) => /^Série \d+(?: · [^,]+)?/.exec(n)?.[0] ?? n);
}

const leituras = (pedidos: PedidoFalso[], caminho: string) => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === caminho).length;
const escritas = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.metodo !== 'GET' && !p.caminho.startsWith('/auth/')).map((p) => `${p.metodo} ${p.caminho}`);

async function escolher(page: Page, rotulo: string, opcao: string) {
  await page.getByRole('button', { name: new RegExp(`^${rotulo}: .*\\. Escolher\\.$`) }).click();
  await page.getByRole('option', { name: opcao, exact: true }).click();
}

/** Abre o bloco `n` (se não estiver aberto). */
async function abrirBloco(page: Page, n: number) {
  const linha = linhaDaSerie(page, new RegExp(`^Série ${n}( ·|,)`));
  if ((await linha.getAttribute('aria-expanded')) !== 'true') await linha.click();
  await expect(page.getByRole('region', { name: new RegExp(`^Editando série ${n}(,|$)`) })).toBeVisible();
}

/** A pergunta da guarda ("Sair sem salvar?"), com "Salvar e sair", "Sair sem salvar" e "Continuar editando". */
const pergunta = (page: Page) => page.getByRole('alertdialog', { name: 'Sair sem salvar?' });

/** Sai pela guarda (menu lateral) e confirma o "Sair sem salvar". */
async function sairSemSalvarPeloMenu(page: Page, item: string, destino: RegExp) {
  await page.getByRole('link', { name: item, exact: true }).click();
  await expect(pergunta(page)).toBeVisible();
  await pergunta(page).getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
  await expect(page).toHaveURL(destino);
}

async function abrirModelo(page: Page, opcoes: { atrasarLeitura?: () => Promise<void>; comecarEm?: string } = {}) {
  await page.setViewportSize(PC);
  const salvo = modeloSalvo();
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'BIBLIOTECA_LER', 'TREINO_LER'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /exercicios': { corpo: [] },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [{ ...salvo, id: 'r0000000-0000-4000-8000-0000000c0301', tipo: 'METODOLOGIA', nome: 'Metodologia de teste', conteudo: CONFIGURACAO_PADRAO }, salvo] },
    // Ninguém salva fora do teste do "Salvar e sair": cada leitura devolve uma cópia nova do rascunho salvo.
    [`GET /receitas/${MODELO_ID}`]: async (_p, route) => { await opcoes.atrasarLeitura?.(); return json(route, modeloSalvo()); },
    [`PUT /receitas/${MODELO_ID}/conteudo`]: (p, route) => json(route, { ...modeloSalvo(), ...(p.corpo as object), versao: 2 }),
  });
  if (opcoes.comecarEm) {
    await page.goto(opcoes.comecarEm);
    await expect(page.getByRole('link', { name: 'Biblioteca', exact: true })).toBeVisible();
  }
  await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
  await expect(linhaDaSerie(page, /^Série 1/)).toHaveCount(1);
  return api;
}

const ORIGINAL_DO_SUPINO = ['Série 1 · Aquecimento', 'Série 2 · FS', 'Série 3 · WS'];
const DEPOIS_DE_FS_PARA_WS = ['Série 1 · Aquecimento', 'Série 2 · WS', 'Série 3 · WS'];

/**
 * O defeito visto na hora (A-03): trocar o tipo de um bloco para o do vizinho, com os valores que o tipo traz, deixava as
 * duas séries iguais e seguidas; o agrupamento as juntava (a linha sumia e a outra "tomava o lugar") e a troca de volta valia
 * para o bloco juntado inteiro (a WS que já existia virava FS). Com o bloco aberto congelado, nada disso acontece.
 */
async function trocarEDesfazerOTipo(page: Page) {
  await abrirBloco(page, 2);
  await escolher(page, 'Tipo da série', 'WS');
  const juntou = await blocos(page);
  console.log('[C03] depois de FS → WS:', JSON.stringify(juntou));
  await escolher(page, 'Tipo da série', 'FS');
  const voltou = await blocos(page);
  console.log('[C03] depois de WS → FS (de volta):', JSON.stringify(voltou));
  return { juntou, voltou };
}

test.describe('R1128-C03: séries do modelo de dia', () => {
  test('mapa: os nomes dos blocos do rascunho salvo', async ({ page }) => {
    const api = await abrirModelo(page);
    expect(await blocos(page)).toEqual(ORIGINAL_DO_SUPINO);
    expect(api.naoTratadas).toEqual([]);
  });

  test('REPRODUZ (corrigido): trocar o tipo (FS → WS) e voltar (WS → FS) não junta nem some com a WS', async ({ page }) => {
    const api = await abrirModelo(page);
    const { juntou, voltou } = await trocarEDesfazerOTipo(page);
    expect(escritas(api.pedidos)).toEqual([]);
    expect(juntou, 'FS → WS: a Série 2 não some nem a WS toma o lugar dela').toEqual(DEPOIS_DE_FS_PARA_WS);
    expect(voltou, 'FS → WS → FS devolve as séries de antes').toEqual(ORIGINAL_DO_SUPINO);
  });

  test('fechado o bloco, vale de novo o agrupamento (séries iguais e seguidas formam um grupo)', async ({ page }) => {
    await abrirModelo(page);
    await abrirBloco(page, 2);
    await escolher(page, 'Tipo da série', 'WS');
    expect(await blocos(page)).toEqual(DEPOIS_DE_FS_PARA_WS);
    await page.getByRole('button', { name: 'Fechar edição da série 2', exact: true }).click();
    expect(await blocos(page)).toEqual(['Série 1 · Aquecimento', 'Série 2 · WS']);
  });

  test('"Desfazer: <rótulo>" ao lado do selo, "Refazer" e Ctrl+Z; desfazer tudo tira o "não salvo"', async ({ page }) => {
    await abrirModelo(page);
    await abrirBloco(page, 2);
    await escolher(page, 'Tipo da série', 'WS');
    await expect(page.getByText('Alterações não salvas').first()).toBeVisible();
    const desfazer = page.getByRole('button', { name: 'Desfazer: Tipo da série trocado', exact: true });
    await expect(desfazer).toBeVisible();
    await desfazer.click();
    expect(await blocos(page)).toEqual(ORIGINAL_DO_SUPINO);
    await expect(page.getByText('Alterações não salvas')).toHaveCount(0);
    await page.getByRole('button', { name: 'Refazer: Tipo da série trocado', exact: true }).click();
    expect(await blocos(page)).toEqual(DEPOIS_DE_FS_PARA_WS);
    // Ctrl+Z com o foco fora de campo de texto (dentro de um campo, o atalho é do campo).
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('Control+z');
    expect(await blocos(page)).toEqual(ORIGINAL_DO_SUPINO);
    await page.keyboard.press('Control+Shift+z');
    expect(await blocos(page)).toEqual(DEPOIS_DE_FS_PARA_WS);
  });

  test('sair pela guarda: "Continuar editando" fica na tela; "Salvar e sair" salva e sai', async ({ page }) => {
    const api = await abrirModelo(page);
    await abrirBloco(page, 2);
    await escolher(page, 'Tipo da série', 'WS');
    await page.getByRole('link', { name: 'Biblioteca', exact: true }).click();
    await expect(pergunta(page).getByRole('button', { name: 'Salvar e sair', exact: true })).toBeVisible();
    await pergunta(page).getByRole('button', { name: 'Continuar editando', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/modelo/${MODELO_ID}`));
    expect(await blocos(page)).toEqual(DEPOIS_DE_FS_PARA_WS);
    await page.getByRole('link', { name: 'Biblioteca', exact: true }).click();
    await pergunta(page).getByRole('button', { name: 'Salvar e sair', exact: true }).click();
    await expect(page).toHaveURL(/\/treinador\/biblioteca/);
    expect(escritas(api.pedidos)).toEqual([`PUT /receitas/${MODELO_ID}/conteudo`]);
  });

  test('trocar o tipo (FS → WS), sair pelo menu e voltar pelo voltar do navegador', async ({ page }) => {
    const api = await abrirModelo(page);
    await abrirBloco(page, 2);
    await escolher(page, 'Tipo da série', 'WS');
    await sairSemSalvarPeloMenu(page, 'Biblioteca', /\/treinador\/biblioteca/);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/modelo/${MODELO_ID}`));
    await expect(linhaDaSerie(page, /^Série 1/)).toHaveCount(1);
    console.log('[C03] leituras do modelo:', leituras(api.pedidos, `/receitas/${MODELO_ID}`), 'escritas:', JSON.stringify(escritas(api.pedidos)));
    expect(escritas(api.pedidos)).toEqual([]);
    expect(await blocos(page)).toEqual(ORIGINAL_DO_SUPINO);
  });

  test('remover a série 1 e somar uma nova, sair pelo voltar do navegador e voltar com o avançar', async ({ page }) => {
    // A Biblioteca antes do editor no histórico, para o voltar do navegador ter para onde ir.
    const api = await abrirModelo(page, { comecarEm: '/treinador/biblioteca' });
    await abrirBloco(page, 1);
    await page.getByRole('button', { name: 'Remover série 1', exact: true }).click();
    await page.getByRole('button', { name: 'Nova série', exact: true }).first().click();
    console.log('[C03] depois de remover e somar:', JSON.stringify(await blocos(page)));
    await page.goBack();
    await expect(pergunta(page)).toBeVisible();
    await pergunta(page).getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
    await expect(page).toHaveURL(/\/treinador\/biblioteca/);
    await page.goForward();
    await expect(page).toHaveURL(new RegExp(`/modelo/${MODELO_ID}`));
    await expect(linhaDaSerie(page, /^Série 1/)).toHaveCount(1);
    expect(escritas(api.pedidos)).toEqual([]);
    expect(await blocos(page)).toEqual(ORIGINAL_DO_SUPINO);
  });

  test('série aberta com número digitado (sem sair do campo), sair pela trilha e voltar pela lista do Planejamento', async ({ page }) => {
    const api = await abrirModelo(page);
    await abrirBloco(page, 3);
    // Digita sem sair do campo: a guarda pergunta com o foco ainda nele.
    const reps = page.getByRole('textbox', { name: /^Reps mín/ }).first();
    if (await reps.count()) await reps.fill('5');
    await page.getByRole('link', { name: 'Planejamento', exact: true }).first().click();
    await expect(pergunta(page)).toBeVisible();
    await pergunta(page).getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
    await expect(page).toHaveURL(/\/treinador\/planejamento(\?.*)?$/);
    // Volta pela lista, como o Bruce: o chip "Dias de treino" e o "Editar" da linha do modelo (o nome não é link).
    await page.getByText('Dias de treino', { exact: true }).first().click();
    await page.getByRole('button', { name: 'Editar', exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/modelo/${MODELO_ID}`));
    await expect(linhaDaSerie(page, /^Série 1/)).toHaveCount(1);
    expect(escritas(api.pedidos)).toEqual([]);
    expect(await blocos(page)).toEqual(ORIGINAL_DO_SUPINO);
  });

  test('reabrir antes de o GET terminar (leitura lenta na volta)', async ({ page }) => {
    let lenta = false;
    const api = await abrirModelo(page, { atrasarLeitura: () => (lenta ? new Promise((r) => setTimeout(r, 1500)) : Promise.resolve()) });
    await abrirBloco(page, 2);
    await escolher(page, 'Tipo da série', 'Aquecimento');
    lenta = true;
    await sairSemSalvarPeloMenu(page, 'Biblioteca', /\/treinador\/biblioteca/);
    await page.goBack();
    // Antes de a leitura chegar, o editor não pode mostrar as séries editadas.
    await page.waitForTimeout(300);
    const cedo = await blocos(page);
    expect(cedo.length === 0 || JSON.stringify(cedo) === JSON.stringify(ORIGINAL_DO_SUPINO)).toBe(true);
    await expect(linhaDaSerie(page, /^Série 1/)).toHaveCount(1);
    expect(escritas(api.pedidos)).toEqual([]);
    expect(await blocos(page)).toEqual(ORIGINAL_DO_SUPINO);
  });
});

test.describe('R1128-C03: séries do treino do aluno', () => {
  test('REPRODUZ (corrigido): FS → WS → FS mantém as séries; o desfazer fica na barra; sair sem salvar e voltar devolve o rascunho', async ({ page }) => {
    await page.setViewportSize(PC);
    const api = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'BIBLIOTECA_LER'] })),
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
      [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      'GET /exercicios': { corpo: BIBLIOTECA },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, { ...planoDetalhe(false), rascunho: diaFicticio() } as PlanoDetalhe<ConteudoTreino>),
    });
    await page.goto(`/treinador/treinos/${PLANO_ID}/editar`);
    await expect(page.getByRole('button', { name: 'Salvar rascunho', exact: true }).first()).toBeVisible();
    await expect(linhaDaSerie(page, /^Série 1/)).toHaveCount(1);
    const original = await blocos(page);
    const { juntou, voltou } = await trocarEDesfazerOTipo(page);
    expect(juntou).toEqual(DEPOIS_DE_FS_PARA_WS);
    expect(voltou, 'aluno: FS → WS → FS devolve as séries de antes').toEqual(ORIGINAL_DO_SUPINO);
    await expect(page.getByRole('button', { name: 'Desfazer: Tipo da série trocado', exact: true })).toBeVisible();
    await sairSemSalvarPeloMenu(page, 'Biblioteca', /\/treinador\/biblioteca/);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/treinos/${PLANO_ID}`));
    await expect(linhaDaSerie(page, /^Série 1/)).toHaveCount(1);
    expect(escritas(api.pedidos)).toEqual([]);
    expect(await blocos(page)).toEqual(original);
  });
});
