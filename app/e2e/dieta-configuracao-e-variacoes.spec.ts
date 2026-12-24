import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe, Refeicao, VariacaoDaDieta } from '../src/api/tipos';
import { erroApi, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { caixaParada, esperarAssentar } from './layoutEstavel';

/**
 * "Configuração do plano" em blocos e as variações num lugar só (22/12): as larguras do guarda (1280 a 3440 e celular), os campos
 * do bloco Plano, a água, o que o aluno vê, os dias que passam de uma variação para outra, o ⋯ de cada aba e o resumo da semana.
 * Só dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000d1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000d2';
const PASTA_ID = 'f0000000-0000-4000-8000-0000000000d3';
const RESPONSAVEL = 'u0000000-0000-4000-8000-0000000000d4';
const LARGURAS = [390, 1280, 1366, 1920, 2560, 3440];

const item = (uid: string, kcal: number, fibra: number | null = null): ItemDieta =>
  ({ uid, alimentoId: null, nome: `Alimento ${uid}`, quantidade: 100, unidade: 'g', kcal, proteina: 10.4, carboidrato: 20.4, gordura: 5.4, fibra, manual: true });
const refeicao = (uid: string, nome: string, itens: ItemDieta[]): Refeicao =>
  ({ uid, nome, horario: null, observacao: null, modoDePreparo: null, opcoes: [{ uid: `${uid}-a`, rotulo: 'A', itens }] });
const VAZIA: ConteudoDieta = {
  objetivo: null, dataInicio: '2026-09-15', profissional: null, orientacoes: [], observacoes: null, suplementacao: [], ergogenicos: null, aguaLitros: null,
  refeicoes: [], variacoes: [],
};
const V1: VariacaoDaDieta = { uid: 'v1', rotulo: 'Variação 1', dias: [3, 4, 5], refeicoes: [refeicao('r1', 'Café', [item('i1', 1000, 5), item('i2', 1122)]), refeicao('r2', 'Almoço', [item('i3', 400)])] };
const V2: VariacaoDaDieta = { uid: 'v2', rotulo: 'Variação 2', dias: [1, 2, 6, 7], refeicoes: [refeicao('r3', 'Jantar', [item('i4', 1800)])] };
const COM_VARIACOES: ConteudoDieta = { ...VAZIA, variacoes: [V1, V2] };
const SEM_VARIACAO: ConteudoDieta = { ...VAZIA, refeicoes: V1.refeicoes };

const detalhe = (rascunho: ConteudoDieta): PlanoDetalhe<ConteudoDieta> => ({
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: PASTA_ID, titulo: 'Dieta fictícia', inicio: '2026-10-31', fim: '2026-11-14', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-10-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000d5', numero: 1, publicadoEm: '2026-10-01T12:00:00Z' }],
});

async function abrir(page: Page, rascunho: ConteudoDieta, { largura = 1280, tema, extra = {} }: { largura?: number; tema?: string; extra?: RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: 1000 });
  if (tema) await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
  await fixarHoje(page);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'ALUNO_LER', 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    'GET /responsaveis': { corpo: [{ id: RESPONSAVEL, nome: 'Treinadora Responsável Fictícia' }, { id: 'outro', nome: 'Nutricionista Fictício' }] },
    'GET /objetivos-de-dieta': { corpo: ['Emagrecer', 'Ganhar massa', 'Manter o peso'] },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia', responsavelId: RESPONSAVEL } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/planos-dieta`]: { corpo: [detalhe(rascunho).plano] },
    [`GET /alunos/${ALUNO_ID}/planos-treino`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/planos-mobilidade`]: { corpo: [] },
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: detalhe(rascunho) },
    [`PUT /planos-dieta/${PLANO_ID}/rascunho`]: { corpo: { ...detalhe(rascunho), plano: { ...detalhe(rascunho).plano, versao: 2 } } },
    ...extra,
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  await expect(page.getByRole('heading', { name: /^Total do dia/ }).first()).toBeVisible();
  // As medidas da tela larga chegam depois do primeiro desenho e sobem os cartões (~60 px em 3440): o clique dado antes cai no vazio.
  await esperarAssentar(page, 'css:[data-testid="cartao"]');
  return api;
}

const abrirConfiguracao = (page: Page) => page.getByRole('button', { name: 'Configuração do plano, recolhido', exact: true }).click();
const abas = (page: Page) => page.getByRole('tablist', { name: 'Variações da dieta' });
const faixa = (page: Page) => page.getByRole('group', { name: 'Dias da semana e a variação de cada um' });
const menuDa = async (page: Page, nome: string, acao: string) => {
  await page.getByRole('button', { name: `Mais ações da variação ${nome}` }).click();
  await page.getByRole('dialog', { name: nome }).getByRole('button', { name: new RegExp(`^${acao}`) }).click();
};
const desfazer = (page: Page) => page.getByRole('button', { name: 'Desfazer', exact: true }).last().click();

async function salvo(page: Page, pedidos: { metodo: string; caminho: string; corpo: unknown }[]): Promise<ConteudoDieta> {
  const dos = () => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho.endsWith('/rascunho'));
  const antes = dos().length;
  await page.getByRole('button', { name: 'Salvar rascunho' }).click();
  await expect.poll(() => dos().length).toBe(antes + 1);
  return (dos().at(-1)?.corpo as { conteudo: ConteudoDieta }).conteudo;
}

/** O guarda do layout: colunas, teto de 640 px dos campos, nenhum vão interno grande e nada saindo pela lateral. */
async function conferirBlocos(blocos: Locator, colunas: number) {
  const medidas = await blocos.evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    const filhos = [...el.children].map((f) => f.getBoundingClientRect()).filter((f) => f.height > 0);
    const vaos = filhos.slice(1).map((f, i) => f.top - filhos[i].bottom);
    const campos = [...el.querySelectorAll('input')].map((c) => c.getBoundingClientRect().width);
    return { x: Math.round(r.x), largura: r.width, vaoInterno: Math.max(0, ...vaos, r.bottom - filhos[filhos.length - 1].bottom), campo: Math.max(0, ...campos) };
  }));
  expect(new Set(medidas.map((m) => m.x)).size).toBe(colunas);
  for (const m of medidas) {
    expect(m.vaoInterno).toBeLessThanOrEqual(120);
    expect(m.campo).toBeLessThanOrEqual(640);
  }
  expect(await blocos.first().evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

for (const largura of LARGURAS) {
  test(`blocos da configuração, abas e dias em ${largura}px`, async ({ page }, testInfo) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, { ...SEM_VARIACAO, objetivo: 'Emagrecer', aguaLitros: 5 }, { largura });
    // Recolhida: os chips no lugar da frase dos campos.
    const chips = page.getByTestId('resumo-da-configuracao');
    await expect(chips).toHaveText('Emagrecer5 LTudoMesma dieta todos os dias');
    await expect(page.getByTestId('bloco-da-configuracao')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath(`recolhida-${largura}.png`) });
    await abrirConfiguracao(page);
    await expect(chips).toHaveCount(0);
    const blocos = page.getByTestId('bloco-da-configuracao');
    await expect(blocos).toHaveCount(3);
    await conferirBlocos(blocos, largura < 768 ? 1 : 3);

    // O botão de criar logo abaixo do texto.
    const texto = await caixaParada(blocos.nth(2).getByText('Mesma dieta todos os dias'));
    const criar = page.getByRole('button', { name: 'Criar variação por dia' });
    const botao = await caixaParada(criar);
    expect(botao!.y - (texto!.y + texto!.height)).toBeLessThanOrEqual(24);
    expect(Math.abs(botao!.x - texto!.x)).toBeLessThanOrEqual(2);
    await page.screenshot({ path: testInfo.outputPath(`aberta-${largura}.png`) });

    // Criada: as abas aparecem à vista, com o aviso rápido no lugar da barra de largura total.
    await criar.click();
    await expect(page.getByText('Variação criada. A dieta de antes virou a Variação 1.')).toBeVisible();
    await expect(abas(page)).toBeInViewport();
    await expect(page.getByText('Sem dias: o aluno não vê')).toBeVisible();
    const dias = faixa(page).getByRole('button');
    await expect(dias).toHaveCount(7);
    const caixas = await dias.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ y: Math.round(r.y), w: r.width, h: r.height })));
    expect(new Set(caixas.map((c) => c.y)).size).toBe(largura < 768 ? 2 : 1);
    for (const c of caixas) { expect(c.w).toBeGreaterThanOrEqual(44); expect(c.h).toBeGreaterThanOrEqual(44); }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`criada-${largura}.png`) });
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`bloco Plano: sugestões do objetivo, profissional da equipe ou outro nome, período só leitura (${largura}px)`, async ({ page }) => {
    const { pedidos, naoTratadas } = await abrir(page, SEM_VARIACAO, { largura });
    await abrirConfiguracao(page);
    const objetivo = page.getByLabel('Objetivo (opcional)');
    const sugestoes = page.getByRole('group', { name: 'Objetivos já usados' });
    await expect(sugestoes.getByRole('button')).toHaveCount(3);
    await objetivo.fill('mas');
    await sugestoes.getByRole('button', { name: /^Ganhar massa/ }).click();
    await expect(objetivo).toHaveValue('Ganhar massa');
    await expect(sugestoes).toHaveCount(0);

    // Vazio: o responsável é só sugestão; nada vai preenchido sozinho.
    const profissional = page.getByRole('button', { name: /^Profissional \(opcional\): / });
    await expect(profissional).toHaveAccessibleName(/Não informado/);
    await page.getByRole('button', { name: /^Usar Treinadora Responsável Fictícia/ }).click();
    await expect(profissional).toHaveAccessibleName(/Treinadora Responsável Fictícia/);
    await profissional.click();
    await page.getByRole('option', { name: 'Outro nome' }).click();
    await page.getByLabel('Nome do profissional').fill('Profissional de Fora Fictício');

    await expect(page.getByText('Período da pasta: 31/10 a 14/11')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Editar pasta' })).toHaveAttribute('href', new RegExp(PASTA_ID));
    await expect(page.getByText(/Data de início/)).toHaveCount(0);

    const c = await salvo(page, pedidos);
    expect(c).toMatchObject({ objetivo: 'Ganhar massa', profissional: 'Profissional de Fora Fictício', dataInicio: '2026-09-15' });
    expect(naoTratadas).toEqual([]);
  });

  test(`O que o aluno vê: a linha muda com a escolha; água com vírgula, vazia, pelos atalhos e fora da faixa (${largura}px)`, async ({ page }) => {
    const { pedidos } = await abrir(page, SEM_VARIACAO, { largura });
    await abrirConfiguracao(page);
    await expect(page.getByText('Kcal, macros e fibra. Vale também no PDF.')).toBeVisible();
    await page.getByRole('radio', { name: 'Só quantidades' }).click();
    await expect(page.getByText('Só os alimentos e as quantidades. Vale também no PDF.')).toBeVisible();
    await page.getByRole('radio', { name: 'Sem kcal' }).click();
    await expect(page.getByText('Macros e fibra, sem kcal. Vale também no PDF.')).toBeVisible();

    const agua = page.getByLabel('Água por dia (opcional), em litros');
    await expect(page.getByText('Vazio não aparece para o aluno.')).toBeVisible();
    await page.getByRole('button', { name: '3 L por dia' }).click();
    await expect(agua).toHaveValue('3');
    await page.getByRole('button', { name: 'Aumentar 0,25 L' }).click();
    await expect(agua).toHaveValue('3,25');
    await agua.fill('25');
    await expect(page.getByText('De 0,1 a 20 L, com até duas casas decimais.')).toBeVisible();
    await agua.fill('2,5');
    expect(await salvo(page, pedidos)).toMatchObject({ aguaLitros: 2.5, exibicaoValores: 'SEM_KCAL' });
    await agua.fill('');
    expect((await salvo(page, pedidos)).aguaLitros).toBeNull();
  });

  test(`variações: todas as abas com ⠿ e ⋯, dia que passa e volta, renomear no lugar e mover sem mudar os dias (${largura}px)`, async ({ page }, testInfo) => {
    const { pedidos, errosDaPagina } = await abrir(page, COM_VARIACOES, { largura });
    await expect(abas(page).getByRole('tab', { name: 'Variação 1, Qua a Sex, 2.522 kcal' })).toHaveAttribute('aria-selected', 'true');
    await expect(abas(page).getByRole('tab', { name: 'Variação 2, Seg, Ter, Sáb e Dom, 1.800 kcal' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Mais ações da variação/ })).toHaveCount(2);
    await expect(faixa(page).getByRole('button', { name: 'Segunda: Variação 2' })).toHaveAttribute('aria-pressed', 'false');
    await expect(faixa(page).getByRole('button', { name: 'Quarta: Variação 1' })).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ path: testInfo.outputPath(`variacoes-${largura}.png`), fullPage: true });

    // Passar e desfazer: nenhum dia fica sem variação.
    await faixa(page).getByRole('button', { name: 'Segunda: Variação 2' }).click();
    await expect(page.getByText('Seg saiu da Variação 2.')).toBeVisible();
    await expect(faixa(page).getByRole('button', { name: 'Segunda: Variação 1' })).toBeVisible();
    await expect(faixa(page).getByText('Sem variação')).toHaveCount(0);
    await desfazer(page);
    await expect(faixa(page).getByRole('button', { name: 'Segunda: Variação 2' })).toBeVisible();
    // O dia que já é da aberta não sai de lá para ficar sem ninguém.
    await faixa(page).getByRole('button', { name: 'Quarta: Variação 1' }).click();
    await expect(page.getByText(/^Qua já é da Variação 1\./)).toBeVisible();

    // Renomear pelo ⋯ e por dois cliques; Esc desiste e o vazio mantém o nome.
    await menuDa(page, 'Variação 2', 'Renomear');
    const nome = page.getByRole('textbox', { name: 'Nome da variação' });
    await expect(nome).toBeFocused();
    await nome.fill('Fim de semana');
    await nome.press('Enter');
    await expect(abas(page).getByRole('tab', { name: /^Fim de semana,/ })).toBeFocused();
    if (largura >= 768) {
      await abas(page).getByRole('tab', { name: /^Fim de semana,/ }).dblclick();
      await nome.fill('Outro');
      await nome.press('Escape');
      await expect(abas(page).getByRole('tab', { name: /^Fim de semana,/ })).toBeVisible();
    }

    await menuDa(page, 'Fim de semana', 'Mover para a esquerda');
    await expect(abas(page).getByRole('tab').first()).toHaveAccessibleName(/^Fim de semana, Seg, Ter, Sáb e Dom/);
    // O nome maior empurra a aba seguinte, e o ⋯ dela vai junto (fica dentro da ponta direita da aba).
    await menuDa(page, 'Fim de semana', 'Renomear');
    await nome.fill('Fim de semana e feriados');
    await nome.press('Enter');
    await expect.poll(async () => {
      const aba = (await abas(page).getByRole('tab').nth(1).boundingBox())!;
      const mais = (await page.getByRole('button', { name: 'Mais ações da variação Variação 2' }).boundingBox())!;
      return mais.x >= aba.x + aba.width - 45 && mais.x + mais.width <= aba.x + aba.width + 1;
    }).toBe(true);
    await menuDa(page, 'Fim de semana e feriados', 'Escolher dias');
    await expect(faixa(page).getByRole('button').first()).toBeFocused();
    const c = await salvo(page, pedidos);
    expect(c.variacoes.map((v) => [v.rotulo, v.dias])).toEqual([['Fim de semana e feriados', [1, 2, 6, 7]], ['Variação 2', [3, 4, 5]]]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`variações: excluir devolve os dias, usar em todos confirma o que sai e a configuração só lê (${largura}px)`, async ({ page }, testInfo) => {
    const { pedidos } = await abrir(page, COM_VARIACOES, { largura });
    await abrirConfiguracao(page);
    const dias = page.getByTestId('bloco-da-configuracao').nth(2);
    await expect(dias).toContainText('2 variações');
    await expect(dias.getByRole('listitem')).toContainText(['Qua a Sex: Variação 1', 'Seg, Ter, Sáb e Dom: Variação 2']);
    await expect(dias.getByRole('textbox')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath(`configuracao-com-variacoes-${largura}.png`) });
    await dias.getByRole('button', { name: 'Editar variações' }).click();
    await expect(abas(page)).toBeInViewport();

    await menuDa(page, 'Variação 2', 'Excluir');
    const excluir = page.getByRole('alertdialog', { name: 'Excluir “Variação 2”?' });
    await expect(excluir).toContainText('Os dias dela (Seg, Ter, Sáb e Dom) passam para “Variação 1”.');
    await page.screenshot({ path: testInfo.outputPath(`excluir-${largura}.png`) });
    await excluir.getByRole('button', { name: 'Excluir variação' }).click();
    await expect(faixa(page).getByRole('button', { name: /: Variação 1$/ })).toHaveCount(7);
    // Uma só: sem ⠿ e com o Excluir desabilitado.
    await expect(page.getByRole('button', { name: /^Mais ações da variação/ })).toHaveCount(1);
    await desfazer(page);
    await expect(abas(page).getByRole('tab')).toHaveCount(2);

    await menuDa(page, 'Variação 1', 'Usar em todos os dias');
    const todos = page.getByRole('alertdialog', { name: 'Usar “Variação 1” em todos os dias?' });
    await expect(todos).toContainText('“Variação 2” é apagada, com as refeições dela.');
    await todos.getByRole('button', { name: 'Usar em todos os dias' }).click();
    await expect(abas(page)).toHaveCount(0);
    const c = await salvo(page, pedidos);
    expect(c.variacoes).toEqual([]);
    expect(c.refeicoes.map((r) => r.nome)).toEqual(['Café', 'Almoço']);
  });

  test(`resumo da semana com variações: média em destaque, total embaixo e uma linha por variação (${largura}px)`, async ({ page }, testInfo) => {
    await abrir(page, COM_VARIACOES, { largura });
    // (3 × 2.522 + 4 × 1.800) = 14.766 na semana; 2.109 por dia.
    const cartoes = page.getByTestId('cartoes-da-semana');
    await expect(cartoes.getByRole('listitem').first()).toHaveText('Calorias/dia2.109kcal14.766 kcal na semana');
    await expect(cartoes.getByRole('listitem').last()).toContainText('parcial');
    await expect(page.getByText('Fibra parcial. Sem dado de fibra em 3 itens.')).toBeVisible();
    const linhas = page.getByTestId('semana-por-variacao').getByRole('listitem');
    await expect(linhas).toHaveCount(2);
    await expect(linhas.first()).toContainText('Variação 1 · 3 dias · 2.522 kcal · P 31 · C 61 · G 16');
    await expect(linhas.first()).toContainText('2 refeições · 3 itens');
    await expect(linhas.last()).toContainText('1 refeição · 1 item');
    await page.getByTestId('semana-por-variacao').scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath(`semana-${largura}.png`) });
  });
}

for (const tema of ['CLARO', 'ESCURO']) {
  test(`capturas: configuração e variações, tema ${tema.toLowerCase()}`, async ({ page }, testInfo) => {
    await abrir(page, { ...COM_VARIACOES, objetivo: 'Emagrecer', aguaLitros: 2.25 }, { largura: 1366, tema });
    await page.screenshot({ path: testInfo.outputPath(`recolhida-${tema}.png`) });
    await abrirConfiguracao(page);
    await page.screenshot({ path: testInfo.outputPath(`aberta-${tema}.png`) });
  });
}

test('sem a equipe e sem os objetivos (falha da API), os campos continuam servindo', async ({ page }) => {
  await abrir(page, SEM_VARIACAO, { extra: { 'GET /responsaveis': erroApi(503, 'Fora do ar.'), 'GET /objetivos-de-dieta': erroApi(503, 'Fora do ar.') } });
  await abrirConfiguracao(page);
  await page.getByLabel('Objetivo (opcional)').fill('Texto livre fictício');
  await page.getByRole('button', { name: /^Profissional \(opcional\): / }).click();
  await expect(page.getByRole('option')).toHaveText(['Não informado', 'Outro nome']);
});

test('aluno: o topo da dieta mostra o início do período da pasta, não a data de início antiga', async ({ page }) => {
  await fixarHoje(page);
  const versao = (inicio: string | null) => ({ corpo: { dieta: { id: 'd1', planoId: PLANO_ID, numero: 1, titulo: 'Dieta fictícia', inicio, fim: null, publicadoEm: '2026-10-01T12:00:00Z', conteudo: { ...SEM_VARIACAO, profissional: 'Profissional Fictício' } } } });
  await simularApi(page, { ...(await sessaoDeAluno(page)), 'GET /aluno/dieta': versao('2026-10-31'), 'GET /aluno/pesos': { corpo: [] } });
  await page.goto('/aluno/dieta');
  await expect(page.getByText('Início: 31/10/2026 · Profissional Fictício')).toBeVisible();
  await expect(page.getByText(/15\/09\/2026/)).toHaveCount(0);
});
