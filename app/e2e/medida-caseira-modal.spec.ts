import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Alimento, CatalogoAlimento, ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Janela "Medida caseira" do editor da dieta (19/12): números que só aceitam algarismos e uma vírgula, "Quantas medidas"
 * com `[−]`/`[+]` de meia em meia, os três campos numa linha no largo e empilhados no celular, chips das medidas do
 * alimento, prévia com a conta, "Salvar esta medida no alimento" (biblioteca da consultoria e ajuste da TACO) e o que falta
 * escrito embaixo de "Usar medida". Só dados fictícios.
 */
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000d1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000d2';

const alimento = (id: string, nome: string, kcal: number, p: number, c: number, g: number, medidas?: Alimento['medidasCaseiras']): Alimento =>
  ({ id, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g, gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: null, medidasCaseiras: medidas });
const ARROZ = alimento('f0000000-0000-4000-8000-0000000000d3', 'Arroz fictício', 128, 2.5, 28, 0.2,
  [{ nome: 'concha', quantidade: 100 }, { nome: 'colher de servir cheia', quantidade: 45 }]);
const FEIJAO = alimento('f0000000-0000-4000-8000-0000000000d4', 'Feijão fictício', 76, 4.8, 13.6, 0.5);
const DA_TACO: CatalogoAlimento = {
  id: 'c0000000-0000-4000-8000-0000000000d5', nome: 'Batata da TACO fictícia', baseQuantidade: 100, baseUnidade: 'g', kcal: 52, proteina: 1.2,
  carboidrato: 11.9, gordura: 0, fonte: 'TACO 4ª ed. (2011), fictícia', grupo: null, codigoFonte: '999', tracos: [], fatorCorrecao: null,
  fatorCoccao: null, versaoDasMedidas: 'v-1',
  medidasCaseiras: [{ nome: 'unidade', quantidade: 130, padrao: true }, { nome: 'porção', quantidade: 37.25, descricao: '3 rodelas' }],
};

const item = (uid: string, a: { id: string; nome: string; kcal: number | null; proteina: number | null; carboidrato: number | null; gordura: number | null }, quantidade: number): ItemDieta => {
  const v = (x: number | null) => (x === null ? null : Math.round(x * quantidade / 10) / 10);
  return { uid, alimentoId: a.id, nome: a.nome, quantidade, unidade: 'g', kcal: v(a.kcal), proteina: v(a.proteina), carboidrato: v(a.carboidrato), gordura: v(a.gordura), manual: false };
};
const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, orientacoes: [], observacoes: null, aguaLitros: null, variacoes: [], suplementacao: [], ergogenicos: null,
  refeicoes: [{ uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'aa', rotulo: 'A', itens: [
    item('arroz', ARROZ, 150), item('feijao', FEIJAO, 100), item('batata', DA_TACO, 100),
  ] }] }],
};
const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-12-01', fim: '2026-12-31', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000d6', numero: 1, publicadoEm: '2026-12-01T12:00:00Z' }],
};

async function abrir(page: Page, largura: number, extra: Parameters<typeof simularApi>[1] = {}, altura = 1000) {
  await page.setViewportSize({ width: largura, height: altura });
  await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, '{}'), TREINADOR.id);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR', 'DIETA_PUBLICAR', 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': (pedido, route) => json(route, pedido.busca.get('tipo') === 'SUPLEMENTO' ? [] : [ARROZ, FEIJAO]),
    'GET /alimentos/fatores': { corpo: [] },
    'GET /catalogo/alimentos/por-ids': { corpo: [DA_TACO] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
    ...extra,
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
  const fechada = page.getByRole('button', { name: '12:00 · Almoço, fechado' });
  await expect(linha(page, ARROZ.nome)).toBeVisible();
  if (await fechada.count()) await fechada.click();
  return api;
}

const linha = (page: Page, nome: string) => page.getByRole('button', { name: new RegExp(`^${nome}, (quantidade|falta a quantidade)`) });
const caixa = async (l: Locator) => (await caixaParada(l))!;
async function abrirJanela(page: Page, nome: string) {
  await linha(page, nome).click();
  await expect(linha(page, nome)).toHaveAttribute('aria-expanded', 'true');
  const aberto = page.getByRole('region', { name: `Editando ${nome}` });
  await aberto.getByRole('button', { name: `Usar medida caseira em ${nome}` }).click();
  const janela = page.getByRole('dialog', { name: 'Medida caseira' });
  await expect(janela).toBeVisible();
  return { aberto, janela };
}
const campos = (janela: Locator) => ({
  nome: janela.getByRole('button', { name: /^Nome da medida: .*\. Escolher\.$/ }),
  peso: janela.getByRole('textbox', { name: 'Peso de 1 medida (g)' }),
  quantas: janela.getByRole('textbox', { name: 'Quantas medidas' }),
  usar: janela.getByRole('button', { name: 'Usar medida', exact: true }),
  salvar: janela.getByRole('checkbox', { name: 'Salvar esta medida no alimento (vale para outras dietas)' }),
});
async function escolherNome(page: Page, janela: Locator, nome: string) {
  await campos(janela).nome.click();
  await page.getByRole('listbox', { name: 'Nome da medida' }).getByRole('option', { name: nome, exact: true }).click();
}

test('números: letra não entra, uma vírgula só (e "1," sem erro), e o [−]/[+] de meia em meia', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920);
  const { janela } = await abrirJanela(page, FEIJAO.nome);
  const { peso, quantas } = campos(janela);
  // Logo depois de abrir a janela ainda assenta e pode limpar o que acabou de ser digitado: repete a digitação inteira.
  await expect(async () => {
    await peso.fill('');
    await peso.pressSequentially('4a5,5,3x');
    await expect(peso).toHaveValue('45,53', { timeout: 1000 });
  }).toPass();
  await peso.fill('');
  await peso.pressSequentially('abc');
  await expect(peso).toHaveValue('');
  await peso.pressSequentially('1,');
  await expect(peso).toHaveValue('1,');
  await expect(janela.getByText(/inválido/)).toHaveCount(0);
  await peso.pressSequentially('5');
  await expect(peso).toHaveValue('1,5');
  await expect(peso).toHaveAttribute('inputmode', 'decimal');

  await expect(quantas).toHaveValue('1');
  const mais = janela.getByRole('button', { name: 'Aumentar meia medida' });
  const menos = janela.getByRole('button', { name: 'Diminuir meia medida' });
  await mais.click();
  await expect(quantas).toHaveValue('1,5');
  await mais.click();
  await expect(quantas).toHaveValue('2');
  for (let i = 0; i < 3; i++) await menos.click();
  await expect(quantas).toHaveValue('0,5');
  await expect(menos).toHaveAttribute('aria-disabled', 'true');
  await quantas.fill('1,5');
  await expect(quantas).toHaveValue('1,5');
  await quantas.fill('2x');
  await expect(quantas).toHaveValue('2');
  await expect(quantas).toHaveAttribute('inputmode', 'decimal');
  await expect(janela.getByText(/inválido/)).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('sem medidas: a linha em vez do chip, o que falta embaixo do botão, e "Usar medida" salva no alimento da biblioteca', async ({ page }) => {
  let salvo: Alimento | null = null;
  const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, 1920, {
    [`PUT /alimentos/${FEIJAO.id}`]: (pedido, route) => { salvo = { ...FEIJAO, ...(pedido.corpo as Alimento) }; return json(route, salvo); },
  });
  const { aberto, janela } = await abrirJanela(page, FEIJAO.nome);
  const { peso, quantas, usar, salvar } = campos(janela);
  await expect(janela.getByRole('radio')).toHaveCount(0);
  await expect(janela.getByText('Este alimento ainda não tem medidas cadastradas.', { exact: true })).toBeVisible();
  await expect(janela.getByRole('link')).toHaveCount(0);
  await expect(usar).toHaveAttribute('aria-disabled', 'true');
  await expect(janela.getByText('Falta: nome e peso da medida', { exact: true })).toBeVisible();
  // A mensagem colada sob o botão principal, alinhada à direita dele.
  const [b, m] = [await caixa(usar), await caixa(janela.getByText('Falta: nome e peso da medida', { exact: true }))];
  expect(m.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
  expect(Math.abs(m.x + m.width - (b.x + b.width))).toBeLessThan(3);
  await peso.fill('45');
  await expect(janela.getByText('Falta: nome da medida', { exact: true })).toBeVisible();
  await peso.fill('');
  await escolherNome(page, janela, 'colher de servir cheia');
  await expect(janela.getByText('Falta: peso da medida', { exact: true })).toBeVisible();
  await peso.fill('45');
  await quantas.fill('');
  await expect(janela.getByText('Falta: quantas medidas', { exact: true })).toBeVisible();
  await quantas.fill('2');
  await expect(janela.getByText(/^Falta:/)).toHaveCount(0);
  await expect(janela.getByTestId('resultado-da-medida')).toHaveText('O aluno vê: 2 colheres de servir cheias (90 g)');
  await expect(janela.getByTestId('conta-da-medida')).toHaveText('2 × 45 g = 90 g');
  await expect(salvar).toHaveAttribute('aria-checked', 'true');
  await usar.click();
  await expect(janela).toHaveCount(0);
  const put = pedidos.filter((p) => p.metodo === 'PUT');
  expect(put).toHaveLength(1);
  expect(put[0]!.corpo).toMatchObject({ nome: FEIJAO.nome, proteina: FEIJAO.proteina, medidasCaseiras: [{ nome: 'colher de servir cheia', quantidade: 45 }] });
  expect(put[0]!.corpo).not.toHaveProperty('id');
  // O item da dieta grava o total em gramas.
  await expect(aberto.getByTestId('medida-do-alimento')).toHaveText('2 colheres de servir cheias (90 g)');
  await expect(aberto.getByRole('textbox', { name: 'Quantidade', exact: true })).toHaveValue('90');
  // A medida salva volta como chip ao reabrir (o cache da sessão foi atualizado).
  await aberto.getByRole('button', { name: `Alterar a medida caseira de ${FEIJAO.nome}` }).click();
  await expect(janela.getByRole('radio', { name: '1 colher de servir cheia · 45 g' })).toHaveAttribute('aria-checked', 'true');
  await expect(salvar).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('medidas cadastradas: o chip preenche nome e peso, "Usar medida" não mexe no alimento; "Tirar medida" tira', async ({ page }) => {
  const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, 1920);
  const { aberto, janela } = await abrirJanela(page, ARROZ.nome);
  const { nome, peso, quantas, usar, salvar } = campos(janela);
  await expect(janela.getByRole('radio', { name: '1 concha · 100 g' })).toHaveAttribute('aria-checked', 'true');
  await expect(nome).toHaveAccessibleName('Nome da medida: concha. Escolher.');
  await expect(peso).toHaveValue('100');
  await janela.getByRole('radio', { name: '1 colher de servir cheia · 45 g' }).click();
  await expect(nome).toHaveAccessibleName('Nome da medida: colher de servir cheia. Escolher.');
  await expect(peso).toHaveValue('45');
  await expect(salvar).toHaveCount(0);
  await expect(janela.getByText('Este alimento ainda não tem medidas cadastradas.')).toHaveCount(0);
  await janela.getByRole('button', { name: 'Aumentar meia medida' }).click();
  await expect(quantas).toHaveValue('1,5');
  await expect(janela.getByTestId('resultado-da-medida')).toHaveText('O aluno vê: 1,5 colheres de servir cheias (67,5 g)');
  await expect(janela.getByTestId('conta-da-medida')).toHaveText('1,5 × 45 g = 67,5 g');
  // Outro peso tira a escolha do chip (a medida é desta linha; o nome já existe no alimento, então nada a salvar).
  await peso.fill('50');
  await expect(janela.getByRole('radio', { name: '1 colher de servir cheia · 45 g' })).toHaveAttribute('aria-checked', 'false');
  await expect(salvar).toHaveCount(0);
  await peso.fill('45');
  await usar.click();
  await expect(janela).toHaveCount(0);
  // Nenhuma escrita no alimento (o POST do refresh do login é da sessão).
  expect(pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
  await expect(aberto.getByTestId('medida-do-alimento')).toHaveText('1,5 colheres de servir cheias (67,5 g)');
  await aberto.getByRole('button', { name: `Alterar a medida caseira de ${ARROZ.nome}` }).click();
  await expect(quantas).toHaveValue('1,5');
  const tirar = janela.getByRole('button', { name: 'Tirar medida' });
  expect((await caixa(tirar)).x).toBeLessThan((await caixa(janela.getByRole('button', { name: 'Cancelar' }))).x);
  expect((await caixa(usar)).x).toBeGreaterThan((await caixa(janela.getByRole('button', { name: 'Cancelar' }))).x);
  await tirar.click();
  await expect(aberto.getByTestId('medida-do-alimento')).toHaveCount(0);
  await expect(aberto.getByRole('textbox', { name: 'Quantidade', exact: true })).toHaveValue('67,5');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('"Usar medida": o chip ao lado da quantidade e a linha recalcula pelo peso; "Cancelar" não grava nada', async ({ page }) => {
  const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, 1920);
  const { aberto, janela } = await abrirJanela(page, ARROZ.nome);
  const { quantas, usar } = campos(janela);
  await quantas.fill('3');
  await janela.getByRole('button', { name: 'Cancelar' }).click();
  await expect(janela).toHaveCount(0);
  await expect(aberto.getByTestId('medida-do-alimento')).toHaveCount(0);
  await expect(aberto.getByRole('textbox', { name: 'Quantidade', exact: true })).toHaveValue('150');
  await aberto.getByRole('button', { name: `Usar medida caseira em ${ARROZ.nome}` }).click();
  await expect(quantas).toHaveValue('1');
  await quantas.fill('2');
  await usar.click();
  await expect(janela).toHaveCount(0);
  // 2 conchas de 100 g = 200 g: 256 kcal na linha; o chip na mesma linha do campo da quantidade, depois dele.
  const chip = aberto.getByTestId('medida-do-alimento');
  await expect(chip).toHaveText('2 conchas (200 g)');
  const campo = await caixa(aberto.getByRole('textbox', { name: 'Quantidade', exact: true }));
  const caixaDoChip = await caixa(chip);
  expect(caixaDoChip.x).toBeGreaterThan(campo.x + campo.width);
  expect(Math.abs(caixaDoChip.y + caixaDoChip.height / 2 - (campo.y + campo.height / 2))).toBeLessThan(8);
  await expect(linha(page, ARROZ.nome).getByText('256', { exact: true })).toBeVisible();
  expect(pedidos.filter((p) => p.metodo === 'PUT')).toEqual([]);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('item da TACO: a medida nova vai como ajuste da consultoria, com as medidas e a versão lidas na hora', async ({ page }) => {
  const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, 1920, {
    [`PUT /catalogo/alimentos/${DA_TACO.id}/medidas`]: (pedido, route) =>
      json(route, { ...DA_TACO, medidasCaseiras: (pedido.corpo as { medidas: unknown }).medidas, medidasAjustadas: true, versaoDasMedidas: 'v-2' }),
  });
  const { aberto, janela } = await abrirJanela(page, DA_TACO.nome);
  const { peso, quantas, usar, salvar } = campos(janela);
  await expect(janela.getByRole('radio', { name: '1 unidade · 130 g' })).toHaveAttribute('aria-checked', 'true');
  // A porção da fonte aparece pela descrição.
  await expect(janela.getByRole('radio', { name: '3 rodelas · 37,25 g' })).toHaveAttribute('aria-checked', 'false');
  await escolherNome(page, janela, 'concha');
  await peso.fill('80');
  await quantas.fill('2');
  await expect(salvar).toHaveAttribute('aria-checked', 'true');
  await usar.click();
  await expect(janela).toHaveCount(0);
  const put = pedidos.filter((p) => p.metodo === 'PUT');
  expect(put.map((p) => p.caminho)).toEqual([`/catalogo/alimentos/${DA_TACO.id}/medidas`]);
  expect(put[0]!.corpo).toEqual({ medidas: [...DA_TACO.medidasCaseiras!, { nome: 'concha', quantidade: 80 }], versao: 'v-1' });
  await expect(aberto.getByTestId('medida-do-alimento')).toHaveText('2 conchas (160 g)');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('falha ao salvar no alimento: o erro fica na janela, que não fecha nem perde o rascunho; desmarcada, só usa', async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrir(page, 1920, {
    [`PUT /alimentos/${FEIJAO.id}`]: erroApi(500, 'Erro interno.', 'ERRO_INTERNO'),
  });
  const { aberto, janela } = await abrirJanela(page, FEIJAO.nome);
  const { peso, usar, salvar } = campos(janela);
  await escolherNome(page, janela, 'concha');
  await peso.fill('80');
  await usar.click();
  await expect(janela.getByText(/^A medida não foi salva no alimento\./)).toBeVisible();
  await expect(janela).toBeVisible();
  await expect(peso).toHaveValue('80');
  await expect(aberto.getByTestId('medida-do-alimento')).toHaveCount(0);
  await salvar.click();
  await expect(salvar).toHaveAttribute('aria-checked', 'false');
  await usar.click();
  await expect(janela).toHaveCount(0);
  expect(pedidos.filter((p) => p.metodo === 'PUT')).toHaveLength(1);
  await expect(aberto.getByTestId('medida-do-alimento')).toHaveText('1 concha (80 g)');
  expect(errosDaPagina).toEqual([]);
});

// Teste-guarda do layout: os três campos no mesmo feitio (mesmo topo e altura) numa linha no largo e empilhados no
// celular, tudo dentro da janela e sem rolagem para o lado.
for (const [largura, altura] of [[1280, 800], [1366, 768], [1920, 1080], [2560, 1440], [3440, 1440], [390, 844]] as const) {
  test(`guarda ${largura}: os três campos ${largura < 600 ? 'empilhados' : 'numa linha'}, sem corte nem rolagem lateral`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, {}, altura);
    const { janela } = await abrirJanela(page, FEIJAO.nome);
    const { nome, peso, quantas } = campos(janela);
    const [n, p, q, j] = [await caixa(nome), await caixa(peso), await caixa(quantas), await caixa(janela)];
    for (const c of [n, p, q]) {
      expect(c.x).toBeGreaterThanOrEqual(j.x - 1);
      expect(c.x + c.width).toBeLessThanOrEqual(j.x + j.width + 1);
      expect(c.width).toBeGreaterThan(40);
    }
    expect(Math.abs(n.height - p.height)).toBeLessThan(2);
    expect(Math.abs(p.height - q.height)).toBeLessThan(2);
    if (largura < 600) {
      expect(p.y).toBeGreaterThanOrEqual(n.y + n.height);
      expect(q.y).toBeGreaterThanOrEqual(p.y + p.height);
    } else {
      expect(Math.abs(n.y - p.y)).toBeLessThan(2);
      expect(Math.abs(p.y - q.y)).toBeLessThan(2);
      expect(p.x).toBeGreaterThan(n.x + n.width);
      expect(q.x).toBeGreaterThan(p.x + p.width);
    }
    // Os rótulos também numa linha no largo.
    const rotulos = await Promise.all(['Nome da medida', 'Peso de 1 medida', 'Quantas medidas'].map((t) => caixa(janela.getByText(t, { exact: true }).first())));
    if (largura >= 600) expect(Math.max(...rotulos.map((r) => r.y)) - Math.min(...rotulos.map((r) => r.y))).toBeLessThan(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await janela.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
