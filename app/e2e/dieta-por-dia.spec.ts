import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe, Refeicao, VariacaoDaDieta, VersaoDetalhe } from '../src/api/tipos';
import { ALUNO, erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { fixarHoje, sessaoDeAluno, sessaoDeAlunoComTreino, SESSOES_COM_DIAS } from './aluno';
import { tocarNaBarra } from './barra-do-editor-apoio';
import { esperarAssentar } from './layoutEstavel';
/**
 * Dieta por dia da semana (passos 3 e 4 do plano `dieta-por-dia-da-semana`; abas e faixa da semana em 25/11): no editor,
 * as abas das variações e a faixa dos dias (o nome da variação de cada um; tocar passa o dia para a aberta), duplicar,
 * nova variação, excluir com confirmação (tudo no ⋯ da aba desde 22/12), criar a partir da dieta sem variação e voltar; no aluno, a dieta abre na
 * variação de hoje (relógio em segunda-feira, 19/10/2026, Brasília) com troca à mão, o Início conta as refeições de hoje e
 * a prévia do rascunho com segunda descoberta avisa. Só dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000c1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000c2';

const item = (uid: string, nome: string, kcal: number): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal, proteina: 10, carboidrato: 20, gordura: 5, manual: true });
const refeicao = (uid: string, nome: string, kcal: number): Refeicao =>
  ({ uid, nome, horario: null, observacao: null, modoDePreparo: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens: [item(`${uid}-i`, `${nome} fictício`, kcal)] }] });

const VAZIA: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: null, aguaLitros: null,
  refeicoes: [], variacoes: [],
};
const TREINO: VariacaoDaDieta = { uid: 'v-treino', rotulo: 'Dia de treino', dias: [1, 3, 5], refeicoes: [refeicao('cafe', 'Café', 400), refeicao('almoco', 'Almoço', 700)] };
const DESCANSO: VariacaoDaDieta = { uid: 'v-descanso', rotulo: 'Descanso', dias: [2, 4, 6, 7], refeicoes: [refeicao('jantar', 'Jantar', 500)] };
const COM_VARIACOES: ConteudoDieta = { ...VAZIA, variacoes: [TREINO, DESCANSO] };
const SEM_VARIACAO: ConteudoDieta = { ...VAZIA, refeicoes: [refeicao('cafe', 'Café', 400)] };

const detalhe = (rascunho: ConteudoDieta): PlanoDetalhe<ConteudoDieta> => ({
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-10-01', fim: '2026-10-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-10-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000c3', numero: 1, publicadoEm: '2026-10-01T12:00:00Z' }],
});

const versaoDoAluno = (conteudo: ConteudoDieta): VersaoDetalhe<ConteudoDieta> => ({
  id: 'd0000000-0000-4000-8000-0000000000c4', planoId: PLANO_ID, numero: 1, titulo: 'Dieta fictícia',
  inicio: '2026-10-01', fim: '2026-10-31', publicadoEm: '2026-10-01T12:00:00Z', conteudo,
});

async function abrirEditor(page: Page, rascunho: ConteudoDieta | 'erro', extra: RespostasApi = {}) {
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: rascunho === 'erro' ? erroApi(503, 'Servidor fora do ar.') : { corpo: detalhe(rascunho) },
    [`PUT /planos-dieta/${PLANO_ID}/rascunho`]: { corpo: { ...detalhe(VAZIA), plano: { ...detalhe(VAZIA).plano, versao: 2 } } },
    ...extra,
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  // O "Resumo da semana" nasce em 1 coluna e encolhe quando mede a largura, subindo a faixa dos dias: um toque dado antes se perde.
  if (rascunho !== 'erro' && rascunho.variacoes.length) await esperarAssentar(page, 'css:[aria-label="Dias da semana e a variação de cada um"] [role="button"]', 7);
  return api;
}

/** A água e a leitura dos dias moram na "Configuração do plano", que nasce recolhida; as variações mudam só nas abas (22/12). */
const abrirConfiguracao = (page: Page) => page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
const faixa = (page: Page) => page.getByRole('group', { name: 'Dias da semana e a variação de cada um' });
const menuDa = async (page: Page, nome: string, acao: string) => {
  await page.getByRole('button', { name: `Mais ações da variação ${nome}`, exact: true }).click();
  await page.getByRole('dialog', { name: nome, exact: true }).getByRole('button', { name: new RegExp(`^${acao}`) }).click();
};
/** O último aviso rápido (os de antes podem ainda estar à vista). */
const desfazer = (page: Page) => page.getByRole('button', { name: 'Desfazer', exact: true }).last().click();

/** O conteúdo do último "Salvar rascunho". */
async function salvarERetornar(page: Page, pedidos: { metodo: string; caminho: string; corpo: unknown }[]): Promise<ConteudoDieta> {
  const antes = pedidos.filter((p) => p.metodo === 'PUT').length;
  await page.getByRole('button', { name: 'Salvar rascunho' }).click();
  await expect.poll(() => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.endsWith('/rascunho')).length).toBe(antes + 1);
  const put = pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.endsWith('/rascunho')).at(-1);
  return (put?.corpo as { conteudo: ConteudoDieta }).conteudo;
}

for (const largura of [390, 1280]) {
  test(`editor: troca de variação, total da aberta, dia que sai da outra, duplicar e desfazer (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const { pedidos, naoTratadas, errosDaPagina } = await abrirEditor(page, COM_VARIACOES);

    const abas = page.getByRole('tablist', { name: 'Variações da dieta' });
    await expect(abas.getByRole('tab')).toHaveCount(2);
    await expect(abas.getByRole('tab', { name: /^Dia de treino, Seg, Qua e Sex/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { name: 'Total do dia · Dia de treino' })).toBeVisible();
    await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)2 refeiç/ })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`editor-variacoes-${largura}.png`), fullPage: true });

    // Outra variação: total e refeições são os dela.
    await abas.getByRole('tab', { name: /^Descanso,/ }).click();
    await expect(page.getByRole('heading', { name: 'Total do dia · Descanso' })).toBeVisible();
    await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)1 refeiç/ })).toBeVisible();

    // Segunda está no "Dia de treino": tocar aqui tira de lá.
    await faixa(page).getByRole('button', { name: 'Segunda: Dia de treino' }).click();
    await expect(faixa(page).getByRole('button', { name: 'Segunda: Descanso' })).toHaveAttribute('aria-pressed', 'true');
    await expect(abas.getByRole('tab', { name: /^Dia de treino, Qua e Sex/ })).toBeVisible();

    // Duplicar (no ⋯ da aba, 22/12): a cópia abre, sem dia marcado, e o aviso diz o que falta para publicar.
    await menuDa(page, 'Descanso', 'Duplicar');
    await expect(abas.getByRole('tab')).toHaveCount(3);
    await expect(abas.getByRole('tab', { name: /^Descanso \(cópia\), Sem dias/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Descanso (cópia) ainda não tem dia.', { exact: false })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`editor-duplicada-${largura}.png`), fullPage: true });
    await desfazer(page);
    await expect(abas.getByRole('tab')).toHaveCount(2);

    // Nome vazio não grava: fica o de antes.
    await menuDa(page, 'Descanso', 'Renomear');
    await page.getByRole('textbox', { name: 'Nome da variação' }).fill('');
    await page.getByRole('textbox', { name: 'Nome da variação' }).press('Enter');
    await expect(abas.getByRole('tab', { name: /^Descanso,/ })).toBeVisible();
    await menuDa(page, 'Descanso', 'Renomear');
    await page.getByRole('textbox', { name: 'Nome da variação' }).fill('Fim de semana');
    await page.getByRole('textbox', { name: 'Nome da variação' }).press('Enter');

    const salvo = await salvarERetornar(page, pedidos);
    expect(salvo.refeicoes).toEqual([]);
    expect(salvo.variacoes.map((v) => [v.rotulo, v.dias])).toEqual([['Dia de treino', [3, 5]], ['Fim de semana', [1, 2, 4, 6, 7]]]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`editor: abas, faixa com o nome em cada dia, nova variação e excluir (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const { pedidos, naoTratadas, errosDaPagina } = await abrirEditor(page, COM_VARIACOES);
    const abas = page.getByRole('tablist', { name: 'Variações da dieta' });
    await expect(abas.getByRole('tab', { name: 'Dia de treino, Seg, Qua e Sex, 1.100 kcal' })).toContainText('Seg, Qua e Sex · 1.100 kcal');
    await expect(abas.getByRole('tab', { name: 'Descanso, Ter, Qui, Sáb e Dom, 500 kcal' })).toContainText('2');
    await expect(page.getByTestId('resumo-da-configuracao')).toHaveText('Tudo2 variações por dia');

    // Cada dia com o nome da variação dele (22/12, no lugar do número); os da aberta, pressionados.
    const dias = faixa(page).getByRole('button');
    await expect(dias).toHaveText(['SegDia de treino', 'TerDescanso', 'QuaDia de treino', 'QuiDescanso', 'SexDia de treino', 'SábDescanso', 'DomDescanso']);
    await expect(faixa(page).getByRole('button', { pressed: true })).toHaveCount(3);

    await faixa(page).getByRole('button', { name: 'Terça: Descanso' }).click();
    await expect(dias.nth(1)).toHaveText('TerDia de treino');
    await expect(abas.getByRole('tab', { name: /^Descanso, Qui, Sáb e Dom,/ })).toBeVisible();

    // "+ Nova variação": vazia, aberta, sem dia e sem refeição.
    await page.getByRole('button', { name: 'Nova variação' }).click();
    await expect(abas.getByRole('tab', { name: /^Variação 3, Sem dias/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)0 refeiç/ })).toBeVisible();
    await desfazer(page);
    await expect(abas.getByRole('tab')).toHaveCount(2);

    // Excluir pede confirmação e diz para quem vão os dias; cancelar não muda nada.
    await menuDa(page, 'Descanso', 'Excluir');
    const painel = page.getByRole('alertdialog', { name: 'Excluir “Descanso”?' });
    await expect(painel).toContainText('Os dias dela (Qui, Sáb e Dom) passam para “Dia de treino”.');
    await painel.getByRole('button', { name: 'Cancelar' }).click();
    await expect(abas.getByRole('tab')).toHaveCount(2);
    await menuDa(page, 'Descanso', 'Excluir');
    await painel.getByRole('button', { name: 'Excluir variação' }).click();
    await expect(abas.getByRole('tab')).toHaveCount(1);
    await expect(abas.getByRole('tab', { name: /^Dia de treino, Seg a Dom,/ })).toBeVisible();
    await desfazer(page);
    await expect(abas.getByRole('tab')).toHaveCount(2);

    const salvo = await salvarERetornar(page, pedidos);
    expect(salvo.variacoes.map((v) => [v.rotulo, v.dias])).toEqual([['Dia de treino', [1, 2, 3, 5]], ['Descanso', [4, 6, 7]]]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`editor: dieta sem variação vira duas e volta a ser uma só (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const { pedidos, naoTratadas, errosDaPagina } = await abrirEditor(page, SEM_VARIACAO);
    await expect(page.getByRole('heading', { name: 'Total do dia' })).toBeVisible();
    await expect(page.getByRole('tablist', { name: 'Variações da dieta' })).toHaveCount(0);
    // Recolhida, a configuração já diz como está a semana e a água.
    await expect(page.getByTestId('resumo-da-configuracao')).toHaveText('TudoMesma dieta todos os dias');
    await expect(page.getByRole('button', { name: 'Criar variação por dia' })).toHaveCount(0);
    await abrirConfiguracao(page);

    await page.getByRole('button', { name: 'Criar variação por dia' }).click();
    const abas = page.getByRole('tablist', { name: 'Variações da dieta' });
    await expect(abas.getByRole('tab', { name: /^Variação 1, Seg a Dom/ })).toBeVisible();
    await expect(abas.getByRole('tab', { name: /^Variação 2, Sem dias/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { name: 'Total do dia · Variação 2' })).toBeVisible();
    await expect(page.getByTestId('bloco-da-configuracao').getByText('2 variações', { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`editor-criada-${largura}.png`), fullPage: true });
    const dividida = await salvarERetornar(page, pedidos);
    expect(dividida.refeicoes).toEqual([]);
    expect(dividida.variacoes).toHaveLength(2);
    expect(dividida.variacoes[1].refeicoes[0].uid).not.toBe(dividida.variacoes[0].refeicoes[0].uid);

    await menuDa(page, 'Variação 2', 'Usar em todos os dias');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Usar em todos os dias' }).click();
    await expect(page.getByRole('button', { name: 'Criar variação por dia' })).toBeVisible();
    const uma = await salvarERetornar(page, pedidos);
    expect(uma.variacoes).toEqual([]);
    expect(uma.refeicoes.map((r) => r.nome)).toEqual(['Café']);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`editor: água por dia na Configuração do plano, fora do Total do dia, e o resumo mostra o valor (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const { pedidos, naoTratadas, errosDaPagina } = await abrirEditor(page, SEM_VARIACAO);
    await expect(page.getByRole('heading', { name: 'Total do dia' })).toBeVisible();
    const agua = page.getByLabel('Água por dia (opcional), em litros');
    // Fechada, nem o campo nem o resto da configuração aparecem; o Total do dia não tem mais a água.
    await expect(agua).toHaveCount(0);
    await expect(page.getByLabel('Objetivo (opcional)')).toHaveCount(0);
    await abrirConfiguracao(page);
    await expect(page.getByRole('button', { name: 'Configuração do plano, expandido', exact: true })).toBeVisible();
    await agua.fill('2,5');
    await page.screenshot({ path: testInfo.outputPath(`editor-configuracao-${largura}.png`), fullPage: true });
    const salvo = await salvarERetornar(page, pedidos);
    expect(salvo.aguaLitros).toBe(2.5);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`editor: variação sem refeição mostra o vazio dela (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const { naoTratadas, errosDaPagina } = await abrirEditor(page, { ...VAZIA, variacoes: [TREINO, { ...DESCANSO, refeicoes: [] }] });
    await page.getByRole('tablist', { name: 'Variações da dieta' }).getByRole('tab', { name: /^Descanso,/ }).click();
    await expect(page.getByText('Nenhuma refeição nesta variação ainda.', { exact: false })).toBeVisible();
    await expect(page.getByTestId('titulo-das-refeicoes').filter({ hasText: /(^|\D)0 refeiç/ })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`editor: falha ao abrir oferece tentar de novo (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const { naoTratadas } = await abrirEditor(page, 'erro');
    await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    expect(naoTratadas).toEqual([]);
  });

  test(`aluno: abre na variação de hoje, troca à mão e o Início conta as de hoje (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    await fixarHoje(page);
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS)),
      'GET /aluno/dieta': { corpo: { dieta: versaoDoAluno(COM_VARIACOES) } },
      'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
      'GET /aluno/pesos': { corpo: [] },
      'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    });
    await page.goto('/aluno');
    // Celular: a linha "Dieta," conta as refeições de hoje; computador (27/11): a "Dieta de hoje" diz a variação e lista as de hoje.
    if (largura < 768) {
      await expect(page.getByRole('link', { name: /^Dieta,/ })).toContainText('Hoje: Dia de treino · 2 refeições');
    } else {
      await expect(page.getByText('Hoje: Dia de treino', { exact: true })).toBeVisible();
      await expect(page.getByRole('list', { name: 'Refeições de hoje' }).getByRole('listitem')).toHaveCount(2);
    }
    await page.screenshot({ path: testInfo.outputPath(`aluno-inicio-${largura}.png`), fullPage: true });

    await page.goto('/aluno/dieta');
    await expect(page.getByRole('heading', { name: 'Hoje: Dia de treino' })).toBeVisible();
    await expect(page.getByText('Café', { exact: true })).toBeVisible();
    await expect(page.getByRole('radio', { name: 'Dia de treino · hoje' })).toHaveAttribute('aria-checked', 'true');
    await page.screenshot({ path: testInfo.outputPath(`aluno-hoje-${largura}.png`), fullPage: true });

    await page.getByRole('radio', { name: 'Descanso' }).click();
    await expect(page.getByRole('heading', { name: 'Descanso' })).toBeVisible();
    await expect(page.getByText('Vale em Ter, Qui, Sáb e Dom. Hoje é dia de Dia de treino.')).toBeVisible();
    await expect(page.getByText('Jantar', { exact: true })).toBeVisible();
    await expect(page.getByText('Café', { exact: true })).toHaveCount(0);

    // Tocar na de hoje volta a seguir o dia.
    await page.getByRole('radio', { name: 'Dia de treino · hoje' }).click();
    await expect(page.getByRole('heading', { name: 'Hoje: Dia de treino' })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`aluno: dieta sem variação continua igual (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    await fixarHoje(page);
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/dieta': { corpo: { dieta: versaoDoAluno(SEM_VARIACAO) } },
      'GET /aluno/pesos': { corpo: [] },
    });
    await page.goto('/aluno/dieta');
    await expect(page.getByRole('heading', { name: 'Total do dia' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Hoje:/ })).toHaveCount(0);
    // Sem variação não há escolha de dia da dieta (os dias do cartão de água são outra coisa).
    await expect(page.getByRole('radio', { name: /^(?!Água)/ })).toHaveCount(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`prévia: segunda sem dieta marcada diz isso, não mostra refeições e deixa escolher a variação (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const { naoTratadas, errosDaPagina } = await abrirEditor(page, { ...VAZIA, variacoes: [{ ...TREINO, dias: [3, 5] }, DESCANSO] });
    await expect(page.getByText('Seg: o aluno vê "Sem dieta marcada para hoje"', { exact: false })).toBeVisible();
    await tocarNaBarra(page, 'Ver como o aluno');
    const folha = page.getByRole('dialog', { name: 'Ver como o aluno' });
    await expect(folha.getByRole('heading', { name: 'Sem dieta marcada para hoje' })).toBeVisible();
    // Nada de refeições de outro dia como se fossem as de hoje.
    await expect(folha.getByRole('heading', { name: 'Total do dia' })).toHaveCount(0);
    await expect(folha.getByText('Café', { exact: true })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath(`previa-descoberta-${largura}.png`) });
    await folha.getByRole('radio', { name: 'Dia de treino' }).click();
    await expect(folha.getByRole('heading', { name: 'Dia de treino' })).toBeVisible();
    await expect(folha.getByText('Sem dieta marcada para hoje. Esta é a dieta de outro dia.')).toBeVisible();
    await expect(folha.getByText('Café', { exact: true })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`editor: dia sem variação publica depois de o aviso ser confirmado (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const semSegunda: ConteudoDieta = { ...VAZIA, variacoes: [{ ...TREINO, dias: [3, 5] }, DESCANSO] };
    const alterado = { ...detalhe(semSegunda), plano: { ...detalhe(semSegunda).plano, rascunhoAlteradoDepoisDePublicar: true } };
    const { pedidos, naoTratadas, errosDaPagina } = await abrirEditor(page, semSegunda, {
      [`GET /planos-dieta/${PLANO_ID}`]: { corpo: alterado },
      // O servidor devolve só aviso (nunca erro) para o dia que nenhuma variação cobre; confirmando, publica.
      [`POST /planos-dieta/${PLANO_ID}/publicar`]: (pedido, route) => {
        if ((pedido.corpo as { confirmarAvisos?: boolean }).confirmarAvisos) {
          return json(route, { ...alterado, plano: { ...alterado.plano, versaoPublicada: 2, rascunhoAlteradoDepoisDePublicar: false } });
        }
        const e = erroApi(422, 'Confira os avisos antes de publicar. Nada foi publicado.', 'CONFIRMAR_AVISOS',
          [{ field: 'variacoes', message: 'Dia sem dieta marcada: segunda.' }]);
        return json(route, e.corpo, e.status);
      },
    });
    await page.getByRole('button', { name: 'Publicar dieta' }).click();
    await page.getByRole('dialog', { name: 'Publicar dieta' }).getByRole('button', { name: 'Publicar agora' }).click();
    const painel = page.getByRole('alertdialog', { name: 'Publicar com avisos?' });
    await expect(painel.getByText('Dia sem dieta marcada: segunda.')).toBeVisible();
    await painel.getByRole('button', { name: 'Publicar mesmo assim' }).click();
    await expect.poll(() => pedidos.filter((p) => p.caminho.endsWith('/publicar')).map((p) => (p.corpo as { confirmarAvisos: boolean }).confirmarAvisos)).toEqual([false, true]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`aluno: o PDF escolhe "Todas as variações" ou uma só, e a lista diz qual (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    await fixarHoje(page);
    await page.addInitScript(() => { window.print = () => undefined; });
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)),
      'GET /aluno/dieta': { corpo: { dieta: versaoDoAluno(COM_VARIACOES) } },
      'GET /aluno/pesos': { corpo: [] },
    });
    await page.goto('/aluno/dieta');
    await page.getByRole('button', { name: 'Baixar PDF da dieta' }).click();
    const folha = page.getByRole('dialog', { name: 'PDF da dieta' });
    await expect(folha.getByRole('radio', { name: 'Todas as variações' })).toHaveAttribute('aria-checked', 'true');

    // Todas: as duas seções no documento.
    await folha.getByRole('button', { name: 'Baixar PDF', exact: true }).click();
    const bloco = page.locator('#treinos-impressao');
    await expect(bloco).toContainText('Variação · Dia de treino');
    await expect(bloco).toContainText('Variação · Descanso');

    // Uma só: o documento leva só ela; no detalhado a lista diz de qual variação é.
    await page.getByRole('button', { name: 'Baixar PDF da dieta' }).click();
    await folha.getByRole('radio', { name: 'Descanso' }).click();
    await folha.getByRole('radio', { name: 'Detalhado' }).click();
    await expect(folha.getByText('Lista da variação Descanso, que vale em Ter, Qui, Sáb e Dom.')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`aluno-pdf-uma-variacao-${largura}.png`) });
    await folha.getByRole('button', { name: 'Baixar PDF', exact: true }).click();
    await expect(bloco).toContainText('Variação · Descanso');
    await expect(bloco).not.toContainText('Dia de treino');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`aluno: dia sem dieta marcada (dieta publicada com dia descoberto) no Início e na Dieta (${largura}px)`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    await fixarHoje(page);
    // Segunda (o "hoje" fixo) não está em nenhuma variação: o "dia de descanso" publicável.
    const semSegunda: ConteudoDieta = { ...VAZIA, variacoes: [{ ...TREINO, dias: [3, 5] }, DESCANSO] };
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAlunoComTreino(page, SESSOES_COM_DIAS)),
      'GET /aluno/dieta': { corpo: { dieta: versaoDoAluno(semSegunda) } },
      'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
      'GET /aluno/pesos': { corpo: [] },
      'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    });
    await page.goto('/aluno');
    if (largura < 768) await expect(page.getByRole('link', { name: /^Dieta,/ })).toContainText('Sem dieta marcada para hoje');
    else await expect(page.getByText('Sem dieta marcada para hoje.', { exact: true })).toBeVisible();

    await page.goto('/aluno/dieta');
    await expect(page.getByRole('heading', { name: 'Sem dieta marcada para hoje' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Total do dia' })).toHaveCount(0);
    await expect(page.getByText('Café', { exact: true })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath(`aluno-sem-dieta-hoje-${largura}.png`), fullPage: true });
    await page.getByRole('radio', { name: 'Descanso' }).click();
    await expect(page.getByText('Jantar', { exact: true })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

/** Capturas do editor nos três temas (claro, areia, escuro): as abas das variações, a faixa da semana com ✓ e o aviso. */
for (const tema of ['CLARO', 'AREIA', 'ESCURO'] as const) {
  for (const largura of [390, 1280]) {
    test(`capturas: editor com variações (${largura}px, ${tema.toLowerCase()})`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: largura, height: 1000 });
      await page.addInitScript(([ids, t]) => {
        for (const id of ids) localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t }));
      }, [[TREINADOR.id, ALUNO.id], tema] as const);
      await abrirEditor(page, { ...VAZIA, variacoes: [TREINO, { ...DESCANSO, dias: [2, 4, 6] }] }, {
        [`POST /planos-dieta/${PLANO_ID}/validar`]: { corpo: { erros: [{ caminho: 'variacoes[1].dias', mensagem: 'Dia em mais de uma variação ou repetido: domingo.' }], avisos: [] } },
      });
      await expect(page.getByText('Dom: o aluno vê "Sem dieta marcada para hoje"', { exact: false })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`editor-${largura}-${tema}.png`), fullPage: true });
      // O ícone de erro na aba da variação com problema (contraste nos três temas).
      await tocarNaBarra(page, 'Validar');
      await expect(page.getByRole('tab', { name: /^Descanso, .*precisa corrigir$/ })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath(`editor-erro-${largura}-${tema}.png`) });
    });
  }
}
