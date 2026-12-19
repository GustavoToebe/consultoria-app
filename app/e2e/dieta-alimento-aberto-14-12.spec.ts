import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Alimento, ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, erroApi } from './api-falsa';

/**
 * Hotfix de 14/12 (pedido do Gustavo): o alimento aberto no editor de dieta e a janela "Medida caseira". Só arrumação: no
 * cabeçalho, o nome com o "Trocar" ao lado; duas colunas no largo ("Quanto": quantidade com a medida na mesma linha e a
 * observação; "Substitutos": uma linha compacta por substituto), uma embaixo da outra no estreito; a janela com a lista de
 * regras, as medidas da Biblioteca, a grade dos campos e o resultado ao vivo. Contas e gravação, as de antes.
 * Só dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000c1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000c2';

const alimento = (id: string, nome: string, kcal: number, p: number, c: number, g: number, medidas?: Alimento['medidasCaseiras']): Alimento =>
  ({ id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g, gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: null, medidasCaseiras: medidas });
const ARROZ = alimento('f0000000-0000-4000-8000-0000000000c3', 'Arroz fictício', 128, 2.5, 28, 0.2, [{ nome: 'concha', quantidade: 100 }]);
const FEIJAO = alimento('f0000000-0000-4000-8000-0000000000c4', 'Feijão fictício', 76, 4.8, 13.6, 0.5);
const BATATA = alimento('f0000000-0000-4000-8000-0000000000c5', 'Batata fictícia', 52, 1.2, 11.9, 0);
const NOME_LONGO = 'Macarrão fictício integral cozido sem sal com azeite e ervas finas da casa';

const item = (uid: string, a: Alimento, quantidade: number, extra: Partial<ItemDieta> = {}): ItemDieta => {
  const v = (x: number | null) => (x === null ? null : Math.round(x * quantidade / 10) / 10);
  return { uid, alimentoId: a.id, nome: a.nome, quantidade, unidade: 'g', kcal: v(a.kcal), proteina: v(a.proteina), carboidrato: v(a.carboidrato), gordura: v(a.gordura), manual: false, ...extra };
};
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [{ uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [
    item('arroz', ARROZ, 150, { substitutos: [
      { alimentoId: FEIJAO.id, nome: FEIJAO.nome, quantidade: 200, unidade: 'g' },
      { alimentoId: null, nome: NOME_LONGO, quantidade: 120, unidade: 'g' },
    ] }),
    item('feijao', FEIJAO, 100),
  ] }] }],
};
const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000c6', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

async function abrir(page: Page, largura: number, tema?: 'ESCURO' | 'AREIA') {
  await page.setViewportSize({ width: largura, height: 1000 });
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p), [TREINADOR.id, JSON.stringify(tema ? { tema } : {})]);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [ARROZ, FEIJAO, BATATA] },
    'GET /alimentos/fatores': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  const fechada = page.getByRole('button', { name: '12:00 · Almoço, fechado' });
  await expect(linha(page, ARROZ.nome)).toBeVisible();
  if (await fechada.count()) await fechada.click();
  return api;
}

const linha = (page: Page, nome: string) => page.getByRole('button', { name: new RegExp(`^${nome}, (quantidade|falta a quantidade)`) });
const editor = (page: Page, nome: string) => page.getByRole('region', { name: `Editando ${nome}` });
const caixa = async (l: Locator) => (await l.boundingBox())!;
async function abrirAlimento(page: Page, nome: string) {
  await linha(page, nome).click();
  await expect(linha(page, nome)).toHaveAttribute('aria-expanded', 'true');
  return editor(page, nome);
}

// Largo = 1920 (em 1280 com o menu aberto o item mede ~630 px e as colunas empilham, como no estreito).
for (const largura of [1920, 390]) {
  test(`${largura}: colunas, cabeçalho com "Trocar", quantidade e medida na mesma linha e substitutos compactos`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    const aberto = await abrirAlimento(page, ARROZ.nome);
    const quanto = await caixa(aberto.getByTestId('quanto-do-alimento'));
    const lista = await caixa(aberto.getByTestId('substitutos-do-editor'));
    const largo = largura >= 1920;
    // 18/12: lado a lado só quando os substitutos cabem numa linha por substituto (`substitutos-multiselect.spec.ts`); em 1920
    // o item mede ~900 px e "Substitutos" fica embaixo de "Quanto", com a largura toda.
    expect(lista.y).toBeGreaterThanOrEqual(quanto.y + quanto.height);
    expect(Math.abs(lista.x - quanto.x)).toBeLessThan(2);
    await expect(aberto.getByText('Substitutos · 2 de 6', { exact: true })).toBeVisible();
    // Some a linha "Alimento": o "Trocar" fica logo ao lado do nome, no cabeçalho.
    await expect(aberto.getByText('Alimento', { exact: true })).toHaveCount(0);
    const cabecalho = aberto.getByTestId('cabecalho-do-alimento');
    const nome = await caixa(cabecalho.getByText(ARROZ.nome, { exact: true }));
    const trocar = await caixa(cabecalho.getByRole('button', { name: `Trocar alimento: ${ARROZ.nome}` }));
    expect(trocar.x - (nome.x + nome.width)).toBeLessThan(24);
    expect(Math.abs(trocar.y + trocar.height / 2 - (nome.y + nome.height / 2))).toBeLessThan(6);

    // Sem medida, o botão "+ Medida caseira" na mesma linha do campo da quantidade (no celular, quebra para baixo).
    const campo = await caixa(aberto.getByRole('textbox', { name: 'Quantidade', exact: true }));
    const medida = await caixa(aberto.getByRole('button', { name: `Usar medida caseira em ${ARROZ.nome}` }));
    if (largo) {
      expect(medida.x).toBeGreaterThan(campo.x + campo.width);
      expect(Math.abs(medida.y + medida.height / 2 - (campo.y + campo.height / 2))).toBeLessThan(8);
    }

    // Substitutos em colunas (18/12, `substitutos-multiselect.spec.ts`): o campo numa coluna fixa, nunca por cima do nome
    // (ao lado, ou na linha de baixo no estreito), também com o nome longo, que quebra linha.
    for (const s of [FEIJAO.nome, NOME_LONGO]) {
      const nomeDoSubstituto = await caixa(aberto.getByText(s, { exact: true }));
      const quantidade = await caixa(aberto.getByRole('textbox', { name: `Quantidade de ${s} (g)` }));
      expect(quantidade.x >= nomeDoSubstituto.x + nomeDoSubstituto.width || quantidade.y >= nomeDoSubstituto.y + nomeDoSubstituto.height).toBe(true);
      expect(quantidade.x + quantidade.width).toBeLessThanOrEqual(lista.x + lista.width);
    }
    const longo = await caixa(aberto.getByText(NOME_LONGO, { exact: true }));
    expect(longo.height).toBeGreaterThan(30);

    // Observação: a caixa com a largura da coluna e o contador embaixo, à direita DA CAIXA.
    const observacao = aberto.getByRole('textbox', { name: `Observação de ${ARROZ.nome} (opcional)` });
    const caixaDaObservacao = await caixa(observacao);
    const contador = await caixa(aberto.getByLabel('0 de 300 caracteres'));
    expect(Math.abs(contador.x + contador.width - (caixaDaObservacao.x + caixaDaObservacao.width))).toBeLessThan(2);
    expect(contador.y).toBeGreaterThanOrEqual(caixaDaObservacao.y + caixaDaObservacao.height - 1);
    expect(caixaDaObservacao.width).toBeLessThanOrEqual(quanto.width + 1);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('trocar alimento pelo botão do cabeçalho', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920);
  const aberto = await abrirAlimento(page, FEIJAO.nome);
  await aberto.getByTestId('cabecalho-do-alimento').getByRole('button', { name: `Trocar alimento: ${FEIJAO.nome}` }).click();
  await page.getByRole('option', { name: new RegExp(`^${BATATA.nome},`) }).click();
  await expect(linha(page, BATATA.nome)).toHaveAttribute('aria-expanded', 'true');
  await expect(editor(page, BATATA.nome).getByRole('button', { name: `Trocar alimento: ${BATATA.nome}` })).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('substituto antigo fica como está até o "Recalcular pelas calorias"; depois sai pelas calorias, com a kcal e o que sobra', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920);
  const aberto = await abrirAlimento(page, ARROZ.nome);
  const feijao = aberto.getByRole('textbox', { name: `Quantidade de ${FEIJAO.nome} (g)` });
  await expect(feijao).toHaveValue('200');
  // Sem a kcal gravada (substituto de antes), a linha não mostra kcal.
  await expect(aberto.getByText(/ kcal · /)).toHaveCount(0);
  // 150 g de arroz = 192 kcal; o feijão (76 kcal por 100 g) pede 252,6 g → 255 g.
  const esperado = 255;
  const recalcular = aberto.getByRole('button', { name: `Recalcular os substitutos de ${ARROZ.nome} pelas calorias` });
  await recalcular.click();
  await expect(feijao).toHaveValue(String(esperado).replace('.', ','));
  // A kcal e o que sobra na coluna da kcal, uma embaixo da outra (18/12).
  await expect(aberto.getByTestId('kcal-do-substituto').first().getByText(/^\d+ kcal$/)).toBeVisible();
  await expect(aberto.getByTestId('kcal-do-substituto').first().getByText(/^(≈ mesmas calorias|diferença de [+−]\d+ kcal)$/)).toBeVisible();
  await expect(recalcular).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('substitutos: adicionar, editar e remover; mudar a quantidade recalcula como antes', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920);
  const aberto = await abrirAlimento(page, ARROZ.nome);
  await aberto.getByRole('button', { name: `Adicionar substituto de ${ARROZ.nome}` }).click();
  // A folha marca vários (18/12): marcar e "Adicionar 1 substituto".
  await page.getByRole('option', { name: new RegExp(`^${BATATA.nome},`) }).click();
  await page.getByRole('dialog', { name: 'Adicionar substituto' }).getByRole('button', { name: 'Adicionar 1 substituto' }).click();
  await expect(aberto.getByText('Substitutos · 3 de 6', { exact: true })).toBeVisible();
  const batata = aberto.getByRole('textbox', { name: `Quantidade de ${BATATA.nome} (g)` });
  await batata.fill('300');
  await batata.blur();
  await expect(batata).toHaveValue('300');
  await aberto.getByRole('button', { name: `Tirar o substituto ${NOME_LONGO}` }).click();
  await expect(aberto.getByText(NOME_LONGO, { exact: true })).toHaveCount(0);
  await expect(aberto.getByText('Substitutos · 2 de 6', { exact: true })).toBeVisible();

  // Quantidade 150 → 300: kcal e proteína da linha dobram (128 × 3 = 384; 2,5 × 3 = 7,5) e os substitutos acompanham.
  await aberto.getByRole('textbox', { name: 'Quantidade', exact: true }).fill('300');
  await expect(linha(page, ARROZ.nome).getByText('384', { exact: true })).toBeVisible();
  await expect(linha(page, ARROZ.nome).getByText('7,5', { exact: true })).toBeVisible();
  await expect(aberto.getByRole('textbox', { name: `Quantidade de ${FEIJAO.nome} (g)` })).toHaveValue('400');
  await expect(batata).toHaveValue('600');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('janela da medida: cadastrada da Biblioteca, resultado ao vivo, usar e tirar', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920);
  const aberto = await abrirAlimento(page, ARROZ.nome);
  await aberto.getByRole('button', { name: `Usar medida caseira em ${ARROZ.nome}` }).click();
  const janela = page.getByRole('dialog', { name: 'Medida caseira' });
  await expect(janela.getByRole('listitem')).toHaveCount(3);
  await expect(janela.getByRole('radio', { name: 'concha (100 g)' })).toHaveAttribute('aria-checked', 'true');
  await expect(janela.getByRole('radio', { name: 'Outra medida' })).toBeVisible();
  await expect(janela.getByText('Este alimento não tem medidas na Biblioteca.')).toHaveCount(0);
  const resultado = janela.getByTestId('resultado-da-medida');
  await expect(resultado).toHaveText('O aluno vê: 1 concha (100 g)');
  await janela.getByRole('textbox', { name: 'Quantas medidas' }).fill('2');
  await expect(resultado).toHaveText('O aluno vê: 2 conchas (200 g)');
  await expect(janela.getByRole('button', { name: 'Tirar medida' })).toHaveCount(0);
  await janela.getByRole('button', { name: 'Usar medida', exact: true }).click();
  await expect(janela).toHaveCount(0);
  // A medida vira o chip na linha da quantidade; a linha recalcula pelo peso (200 g: 256 kcal).
  const chip = aberto.getByTestId('medida-do-alimento');
  await expect(chip).toHaveText('2 conchas (200 g)');
  const campo = await caixa(aberto.getByRole('textbox', { name: 'Quantidade', exact: true }));
  const caixaDoChip = await caixa(chip);
  expect(caixaDoChip.x).toBeGreaterThan(campo.x + campo.width);
  expect(Math.abs(caixaDoChip.y + caixaDoChip.height / 2 - (campo.y + campo.height / 2))).toBeLessThan(8);
  await expect(linha(page, ARROZ.nome).getByText('256', { exact: true })).toBeVisible();

  // Tirar: some o chip e volta o "+ Medida caseira"; o peso fica.
  await aberto.getByRole('button', { name: `Alterar a medida caseira de ${ARROZ.nome}` }).click();
  const tirar = janela.getByRole('button', { name: 'Tirar medida' });
  const usar = janela.getByRole('button', { name: 'Usar medida', exact: true });
  expect((await caixa(tirar)).x).toBeLessThan((await caixa(janela.getByRole('button', { name: 'Cancelar' }))).x);
  expect((await caixa(usar)).x).toBeGreaterThan((await caixa(janela.getByRole('button', { name: 'Cancelar' }))).x);
  await tirar.click();
  await expect(chip).toHaveCount(0);
  await expect(aberto.getByRole('button', { name: `Usar medida caseira em ${ARROZ.nome}` })).toBeVisible();
  await expect(aberto.getByRole('textbox', { name: 'Quantidade', exact: true })).toHaveValue('200');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('janela da medida: sem medidas na Biblioteca, "Outra medida" com o link e a grade; cancelar não grava', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920);
  const aberto = await abrirAlimento(page, FEIJAO.nome);
  await aberto.getByRole('button', { name: `Usar medida caseira em ${FEIJAO.nome}` }).click();
  const janela = page.getByRole('dialog', { name: 'Medida caseira' });
  await expect(janela.getByRole('radio')).toHaveCount(1);
  await expect(janela.getByRole('radio', { name: 'Outra medida' })).toHaveAttribute('aria-checked', 'true');
  await expect(janela.getByText('Este alimento não tem medidas na Biblioteca.')).toBeVisible();
  const link = janela.getByRole('link', { name: `Cadastrar medidas de ${FEIJAO.nome} na Biblioteca (abre em outra aba)` });
  await expect(link).toHaveAttribute('href', '/treinador/biblioteca?aba=alimentos');
  await expect(link).toHaveAttribute('target', '_blank');
  // A grade: nome (metade), peso (1/4) e quantas (1/4) na mesma linha.
  const botaoDoNome = janela.getByRole('button', { name: 'Nome da medida: —. Escolher.', exact: true });
  const nome = await caixa(botaoDoNome);
  const peso = await caixa(janela.getByRole('textbox', { name: 'Peso de 1 medida (g)' }));
  const quantas = await caixa(janela.getByRole('textbox', { name: 'Quantas medidas' }));
  expect(Math.abs(nome.y + nome.height - (peso.y + peso.height))).toBeLessThan(2);
  expect(Math.abs(peso.y - quantas.y)).toBeLessThan(2);
  expect(nome.width).toBeGreaterThan(peso.width * 1.6);
  expect(Math.abs(peso.width - quantas.width)).toBeLessThan(2);
  const resultado = janela.getByTestId('resultado-da-medida');
  await expect(resultado).toHaveText('O aluno vê: —');
  // O nome com as sugestões da Biblioteca (a mesma peça da Biblioteca › Alimentos): "concha" vem da medida do arroz.
  await botaoDoNome.click();
  await page.getByRole('listbox', { name: 'Nome da medida' }).getByRole('option', { name: 'concha', exact: true }).click();
  await expect(janela.getByRole('button', { name: 'Nome da medida: concha. Escolher.', exact: true })).toBeVisible();
  await janela.getByRole('textbox', { name: 'Peso de 1 medida (g)' }).fill('80');
  await janela.getByRole('textbox', { name: 'Quantas medidas' }).fill('2');
  await expect(resultado).toHaveText('O aluno vê: 2 conchas (160 g)');
  await janela.getByRole('button', { name: 'Cancelar' }).click();
  await expect(janela).toHaveCount(0);
  await expect(aberto.getByTestId('medida-do-alimento')).toHaveCount(0);
  await expect(aberto.getByRole('textbox', { name: 'Quantidade', exact: true })).toHaveValue('100');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

for (const tema of ['ESCURO', 'AREIA'] as const) {
  test(`tema ${tema}: o alimento aberto em duas colunas com o chip da medida legível`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, 1920, tema);
    const aberto = await abrirAlimento(page, ARROZ.nome);
    await aberto.getByRole('button', { name: `Usar medida caseira em ${ARROZ.nome}` }).click();
    await page.getByRole('dialog', { name: 'Medida caseira' }).getByRole('button', { name: 'Usar medida', exact: true }).click();
    const chip = aberto.getByTestId('medida-do-alimento');
    await expect(chip).toHaveText('1 concha (100 g)');
    const cores = await chip.evaluate((el) => ({ fundo: getComputedStyle(el).backgroundColor, borda: getComputedStyle(el).borderTopColor }));
    expect(cores.fundo).not.toBe(cores.borda);
    const [quanto, lista] = [await caixa(aberto.getByTestId('quanto-do-alimento')), await caixa(aberto.getByTestId('substitutos-do-editor'))];
    // Em 1920, uma embaixo da outra (18/12: os substitutos numa linha só pedem a largura toda).
    expect(lista.y).toBeGreaterThanOrEqual(quanto.y + quanto.height);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
