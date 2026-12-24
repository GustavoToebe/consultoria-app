import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PainelAluno, PlanoDetalhe, Receita, VersaoDetalhe } from '../src/api/tipos';
import { ALUNO, erroApi, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { tocarNaBarra } from './barra-do-editor-apoio';
import { caixaParada } from './layoutEstavel';

function item(uid: string, nome: string, quantidade: number, unidade: ItemDieta['unidade'], fatores: Partial<ItemDieta> = {}): ItemDieta {
  return {
    uid, alimentoId: uid, nome, quantidade, unidade, kcal: null, proteina: null, carboidrato: null, gordura: null, manual: false,
    fatorCorrecao: null, fatorCoccao: null, ...fatores,
  };
}

/** Os títulos dos grupos aparecem de cima para baixo nesta ordem (os cartões ficam empilhados nas duas larguras). */
async function emOrdemNaTela(page: Page, textos: string[]) {
  const alturas: number[] = [];
  for (const texto of textos) {
    const caixa = await caixaParada(page.getByText(texto, { exact: true }).first());
    expect(caixa, texto).not.toBeNull();
    alturas.push(caixa?.y ?? 0);
  }
  expect(alturas).toEqual([...alturas].sort((a, b) => a - b));
}

/**
 * Almoço com duas opções (A: arroz cozido com fator de cocção 2,5 e frango sem fator; B: batata com fator de correção
 * 1,25) e café com opção única (ovos em unidade). Arroz e frango têm grupo (copiado na publicação); ovo e batata não.
 * Números fictícios, só para conferir a conta da tela.
 */
const CONTEUDO: ConteudoDieta = {
  objetivo: null,
  dataInicio: null,
  profissional: null,
  refeicoes: [
    {
      uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null,
      opcoes: [{ uid: 'cafe-a', rotulo: 'A', itens: [item('ovo', 'Ovo', 2, 'un')] }],
    },
    {
      uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null,
      opcoes: [
        { uid: 'almoco-a', rotulo: 'A', itens: [item('arroz', 'Arroz branco cozido', 150, 'g', { fatorCoccao: 2.5, grupo: 'Cereais e derivados' }), item('frango', 'Frango grelhado', 100, 'g', { grupo: 'Carnes e derivados' })] },
        { uid: 'almoco-b', rotulo: 'B', itens: [item('batata', 'Batata cozida', 200, 'g', { fatorCorrecao: 1.25, fatorCoccao: 1 })] },
      ],
    },
  ],
  orientacoes: [],
  observacoes: null,
  suplementacao: [],
  ergogenicos: null,
  aguaLitros: null,
  variacoes: [],
};

const DIETA: VersaoDetalhe<ConteudoDieta> = {
  id: 'd0000000-0000-4000-8000-000000000001',
  planoId: 'p0000000-0000-4000-8000-000000000001',
  numero: 2,
  titulo: 'Dieta de teste',
  inicio: '2026-10-01',
  fim: '2026-10-31',
  publicadoEm: '2026-10-01T12:00:00Z',
  conteudo: CONTEUDO,
};

test('lista de compras: 7 e 30 dias, quantidade crua pelo fator de cocção e opção por refeição', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/dieta': { corpo: { dieta: DIETA } },
  });
  await page.goto('/aluno/lista-de-compras');
  await expect(page.getByRole('heading', { name: 'Lista de compras', level: 1 })).toBeVisible();
  await expect(page.getByText('Dieta de teste', { exact: true })).toBeVisible();

  // 7 dias: arroz 150 g ÷ 2,5 = 60 g cru por dia (420 g). Frango grelhado sem fator gravado: FCc 0,78 e FC 1,12.
  await expect(page.getByText('Lista de 7 dias')).toBeVisible();
  await expect(page.getByText('420 g cru')).toBeVisible();
  await expect(page.getByText('1,01 kg cru')).toBeVisible();
  await expect(page.getByText('14 un')).toBeVisible();

  // Agrupada pelo grupo do alimento, na ordem do mercado (carnes antes de cereais), "Outros itens" (sem grupo) por último, com a contagem.
  await emOrdemNaTela(page, ['Carnes e derivados', 'Frango grelhado', 'Cereais e derivados', 'Arroz branco cozido', 'Outros itens', 'Ovo']);
  await expect(page.getByText('1 item')).toHaveCount(3);

  // 30 dias: passa de 1.000 g vira kg, arredondado para cima.
  await page.getByRole('radiogroup', { name: 'Período da lista' }).getByRole('radio', { name: '30 dias', exact: true }).click();
  await expect(page.getByText('Lista de 30 dias')).toBeVisible();
  await expect(page.getByText('1,80 kg cru')).toBeVisible();
  await expect(page.getByText('4,31 kg cru')).toBeVisible();
  await expect(page.getByText('60 un')).toBeVisible();

  // Opção B do almoço: sai o arroz e o frango, entra a batata com o fator de correção (200 × 1,25 × 30 = 7,5 kg).
  await page.getByRole('radiogroup', { name: '12:00 · Almoço' }).getByRole('radio', { name: 'Opção B' }).click();
  await expect(page.getByText('Batata cozida')).toBeVisible();
  await expect(page.getByText('7,50 kg', { exact: true })).toBeVisible();
  await expect(page.getByText('Arroz branco cozido')).toHaveCount(0);
  await expect(page.getByText('cru')).toHaveCount(0);
  // Sem arroz e frango, os grupos deles somem; batata e ovo ficam em "Outros itens".
  await expect(page.getByText('Carnes e derivados')).toHaveCount(0);
  await expect(page.getByText('Cereais e derivados')).toHaveCount(0);
  await expect(page.getByText('2 itens')).toBeVisible();

  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('lista de compras: grupos do catálogo na ordem do mercado, grupo do treinador depois e "Outros itens" no fim', async ({ page }) => {
  // Em ordem alfabética sairia Carnes, Cereais, Frutas, Ovos, Verduras: a ordem do mercado é outra.
  const conteudo: ConteudoDieta = {
    ...CONTEUDO,
    refeicoes: [{
      uid: 'unica', nome: 'Refeição', horario: '12:00', observacao: null,
      opcoes: [{
        uid: 'unica-a', rotulo: 'A',
        itens: [
          item('arroz', 'Arroz branco cozido', 100, 'g', { grupo: 'Cereais e derivados' }),
          item('whey', 'Proteína em pó', 30, 'g', { grupo: 'Suplementos' }),
          item('frango', 'Frango grelhado', 100, 'g', { grupo: 'Carnes e derivados' }),
          item('sal', 'Sal', 2, 'g'),
          item('maca', 'Maçã', 100, 'g', { grupo: 'Frutas e derivados' }),
          item('ovo', 'Ovo', 2, 'un', { grupo: 'Ovos e derivados' }),
          item('alface', 'Alface', 50, 'g', { grupo: 'Verduras, hortaliças e derivados' }),
        ],
      }],
    }],
  };
  const { naoTratadas, errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/dieta': { corpo: { dieta: { ...DIETA, conteudo } } },
  });
  await page.goto('/aluno/lista-de-compras');
  await expect(page.getByRole('heading', { name: 'Lista de compras', level: 1 })).toBeVisible();
  await emOrdemNaTela(page, [
    'Verduras, hortaliças e derivados', 'Alface',
    'Frutas e derivados', 'Maçã',
    'Carnes e derivados', 'Frango grelhado',
    'Ovos e derivados', 'Ovo',
    'Cereais e derivados', 'Arroz branco cozido',
    'Suplementos', 'Proteína em pó',
    'Outros itens', 'Sal',
  ]);

  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
test(`lista de compras do aluno: 14 dias, comprado, limpar, ajustar, voltar ao calculado e item avulso, guardados no aparelho, em ${largura}px`, async ({ page }) => {
  await page.setViewportSize({ width: largura, height: 900 });
  const { naoTratadas, errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/dieta': { corpo: { dieta: DIETA } },
  });
  await page.goto('/aluno/lista-de-compras');
  await expect(page.getByText('Lista de 7 dias')).toBeVisible();

  // 14 dias: arroz 60 g cru por dia = 840 g; frango 100 g = 1,40 kg; ovos 2 por dia = 28.
  await page.getByRole('radiogroup', { name: 'Período da lista' }).getByRole('radio', { name: '14 dias', exact: true }).click();
  await expect(page.getByText('Lista de 14 dias')).toBeVisible();
  await expect(page.getByText('840 g cru', { exact: true })).toBeVisible();
  await expect(page.getByText('2,02 kg cru', { exact: true })).toBeVisible();
  await expect(page.getByText('28 un', { exact: true })).toBeVisible();
  await expect(page.getByText('0 de 3 comprados')).toBeVisible();

  // Comprado: a caixa redonda marca e a contagem sobe; fica no aparelho (recarregar mantém) e vale só para este período.
  await page.getByRole('checkbox', { name: 'Ovo, marcar como comprado' }).click();
  await expect(page.getByText('1 de 3 comprados')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Ovo, marcar como comprado' })).toBeChecked();
  await page.reload();
  await expect(page.getByText('Lista de 14 dias')).toBeVisible();
  await expect(page.getByText('1 de 3 comprados')).toBeVisible();
  await page.getByRole('radiogroup', { name: 'Período da lista' }).getByRole('radio', { name: '7 dias', exact: true }).click();
  await expect(page.getByText('0 de 3 comprados')).toBeVisible();
  await page.getByRole('radiogroup', { name: 'Período da lista' }).getByRole('radio', { name: '14 dias', exact: true }).click();
  await expect(page.getByText('1 de 3 comprados')).toBeVisible();

  // Limpar marcações, com desfazer no aviso.
  await page.getByRole('button', { name: 'Limpar marcações' }).click();
  await expect(page.getByText('0 de 3 comprados')).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByText('1 de 3 comprados')).toBeVisible();

  // Ajustar a quantidade de um item calculado e voltar ao calculado.
  await page.getByRole('button', { name: 'Ajustar lista' }).click();
  await page.getByRole('button', { name: 'Ajustar Arroz branco cozido' }).click();
  let folha = page.getByRole('dialog', { name: 'Ajustar quantidade' });
  await expect(folha.getByLabel('Quantidade', { exact: true })).toHaveValue('840');
  await folha.getByLabel('Quantidade', { exact: true }).fill('1');
  await folha.getByLabel('Unidade (opcional)').fill('pacote de 1 kg');
  await folha.getByRole('button', { name: 'Salvar' }).click();
  await expect(folha).toHaveCount(0);
  await expect(page.getByText('1 pacote de 1 kg', { exact: true })).toBeVisible();
  await expect(page.getByText('Ajustado por você')).toBeVisible();
  await expect(page.getByText('Calculado: 840 g cru')).toBeVisible();
  await page.getByRole('button', { name: 'Ajustar Arroz branco cozido' }).click();
  folha = page.getByRole('dialog', { name: 'Ajustar quantidade' });
  await folha.getByRole('button', { name: 'Voltar ao calculado' }).click();
  await expect(page.getByText('Ajustado por você')).toHaveCount(0);
  await expect(page.getByText('840 g cru', { exact: true })).toBeVisible();

  // Item avulso: entra no fim da lista, conta no total e sai com desfazer.
  await page.getByRole('button', { name: 'Adicionar item' }).click();
  folha = page.getByRole('dialog', { name: 'Adicionar item' });
  await folha.getByRole('button', { name: 'Adicionar' }).click();
  await expect(folha.getByText('Informe o nome do item.')).toBeVisible();
  await folha.getByLabel('Nome').fill('Café');
  await folha.getByLabel('Quantidade (opcional)').fill('2');
  await folha.getByLabel('Unidade (opcional)').fill('pacotes');
  await folha.getByRole('button', { name: 'Adicionar' }).click();
  await expect(folha).toHaveCount(0);
  await expect(page.getByText('2 pacotes', { exact: true })).toBeVisible();
  await expect(page.getByText('Adicionado por você')).toBeVisible();
  await expect(page.getByText('1 de 4 comprados')).toBeVisible();
  // O item avulso vai para o último grupo, "Adicionados por você", depois de "Outros itens".
  await emOrdemNaTela(page, ['Cereais e derivados', 'Outros itens', 'Adicionados por você', 'Café']);
  await page.getByRole('button', { name: 'Remover Café' }).click();
  await expect(page.getByText('Adicionado por você')).toHaveCount(0);
  await expect(page.getByText('1 de 3 comprados')).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByText('Adicionado por você')).toBeVisible();
  await page.getByRole('button', { name: 'Concluir ajustes' }).click();
  await page.getByRole('checkbox', { name: 'Café, marcar como comprado' }).click();
  await expect(page.getByText('2 de 4 comprados')).toBeVisible();
  await page.screenshot({ path: `test-results-e2e/lista-de-compras-${largura}.png`, fullPage: true });

  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});
}

/** Um grupo com vários itens (cereais) e um sozinho (ovo), para conferir a ordem dos comprados dentro do grupo. */
const COM_GRUPO_CHEIO: ConteudoDieta = {
  ...CONTEUDO,
  refeicoes: [{
    uid: 'unica', nome: 'Refeição', horario: '12:00', observacao: null,
    opcoes: [{
      uid: 'unica-a', rotulo: 'A',
      itens: [
        item('arroz', 'Arroz branco cozido', 100, 'g', { grupo: 'Cereais e derivados', fatorCorrecao: 1, fatorCoccao: 1 }),
        item('aveia', 'Aveia em flocos', 30, 'g', { grupo: 'Cereais e derivados', fatorCorrecao: 1, fatorCoccao: 1 }),
        item('pao', 'Pão francês', 50, 'g', { grupo: 'Cereais e derivados', fatorCorrecao: 1, fatorCoccao: 1 }),
        item('ovo', 'Ovo', 2, 'un'),
      ],
    }],
  }],
};

for (const largura of [390, 1280]) {
test(`lista de compras do aluno: linhas com caixa redonda, períodos em dias, comprado riscado no fim do grupo e teclado, em ${largura}px`, async ({ page }) => {
  await page.setViewportSize({ width: largura, height: 900 });
  const { naoTratadas, errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/dieta': { corpo: { dieta: { ...DIETA, conteudo: COM_GRUPO_CHEIO } } },
  });
  await page.goto('/aluno/lista-de-compras');
  await expect(page.getByText('Lista de 7 dias')).toBeVisible();

  // Períodos: exatamente "7 dias · 14 dias · 30 dias", lado a lado e dentro da tela (390 px sem quebrar).
  const periodos = page.getByRole('radiogroup', { name: 'Período da lista' }).getByRole('radio');
  await expect(periodos).toHaveText(['7 dias', '14 dias', '30 dias']);
  const caixas = await Promise.all([0, 1, 2].map((i) => caixaParada(periodos.nth(i))));
  for (const c of caixas) {
    expect(c).not.toBeNull();
    expect((c?.x ?? 0) + (c?.width ?? 0)).toBeLessThanOrEqual(largura);
    expect(Math.round(c?.y ?? 0)).toBe(Math.round(caixas[0]?.y ?? 0));
  }

  // Caixa redonda: alvo de pelo menos 44 px e o círculo com largura = altura e raio = metade.
  const arroz = page.getByRole('checkbox', { name: 'Arroz branco cozido, marcar como comprado' });
  const alvo = await caixaParada(arroz);
  expect(alvo?.width ?? 0).toBeGreaterThanOrEqual(44);
  expect(alvo?.height ?? 0).toBeGreaterThanOrEqual(44);
  const circulo = await arroz.getByTestId('caixa-redonda').evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { largura: r.width, altura: r.height, raio: parseFloat(getComputedStyle(el).borderTopLeftRadius) };
  });
  expect(circulo.largura).toBe(circulo.altura);
  expect(circulo.raio).toBeCloseTo(circulo.largura / 2, 0);

  // Teclado antes de qualquer clique: foco visível, Espaço marca e Enter desmarca, com o foco acompanhando o item.
  await arroz.focus();
  expect(await arroz.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
  await page.keyboard.press('Space');
  await expect(arroz).toBeChecked();
  await expect(page.getByText('1 de 4 comprados')).toBeVisible();
  // O item desce para o fim do grupo e o foco vai junto com ele.
  await expect(arroz).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(arroz).not.toBeChecked();
  await expect(page.getByText('0 de 4 comprados')).toBeVisible();

  // Comprado: riscado, sem o selo "Comprado", e vai para o fim do grupo; os outros mantêm a ordem.
  await emOrdemNaTela(page, ['Cereais e derivados', 'Arroz branco cozido', 'Aveia em flocos', 'Pão francês', 'Outros itens', 'Ovo']);
  // Tocar no nome também marca.
  await page.getByText('Arroz branco cozido', { exact: true }).click();
  await expect(arroz).toBeChecked();
  await expect(page.getByText('Comprado', { exact: true })).toHaveCount(0);
  const riscado = (texto: string) => page.getByText(texto, { exact: true }).evaluate((el) => getComputedStyle(el).textDecorationLine);
  expect(await riscado('Arroz branco cozido')).toContain('line-through');
  expect(await riscado('Aveia em flocos')).not.toContain('line-through');
  await emOrdemNaTela(page, ['Cereais e derivados', 'Aveia em flocos', 'Pão francês', 'Arroz branco cozido', 'Outros itens', 'Ovo']);
  // O segundo comprado desce para depois do primeiro (a ordem da lista, não a de marcar).
  await page.getByRole('checkbox', { name: 'Aveia em flocos, marcar como comprado' }).click();
  await emOrdemNaTela(page, ['Cereais e derivados', 'Pão francês', 'Arroz branco cozido', 'Aveia em flocos', 'Outros itens', 'Ovo']);
  // Desmarcar devolve ao lugar.
  await arroz.click();
  await emOrdemNaTela(page, ['Cereais e derivados', 'Arroz branco cozido', 'Pão francês', 'Aveia em flocos', 'Outros itens', 'Ovo']);
  await expect(page.getByText('1 de 4 comprados')).toBeVisible();
  await page.screenshot({ path: `test-results-e2e/lista-de-compras-linhas-${largura}.png`, fullPage: true });

  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});
}

async function baixarDietaDetalhada(page: Page) {
  await page.addInitScript(() => { window.print = () => undefined; });
  const { naoTratadas, errosDaPagina } = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/dieta': { corpo: { dieta: DIETA } },
    'GET /aluno/pesos': { corpo: [] },
  });
  await page.goto('/aluno/dieta');
  await page.getByRole('button', { name: 'Baixar PDF da dieta' }).click();
  const folha = page.getByRole('dialog', { name: 'PDF da dieta' });
  await expect(folha).toBeVisible();
  await folha.getByRole('radiogroup', { name: 'Forma do PDF' }).getByRole('radio', { name: 'Detalhado' }).click();
  await folha.getByRole('radiogroup', { name: 'Período da lista' }).getByRole('radio', { name: '30 dias', exact: true }).click();
  await folha.getByRole('button', { name: 'Baixar PDF', exact: true }).click();
  const bloco = page.locator('#treinos-impressao');
  await expect(bloco).toContainText('Lista de compras · 30 dias');
  await expect(bloco).toContainText('FCc');
  await expect(bloco).toContainText('FC');
  await expect(bloco).toContainText('Arroz branco cozido');

  await page.getByRole('button', { name: 'Baixar PDF da dieta' }).click();
  await expect(folha.getByRole('radio', { name: 'Detalhado' })).toHaveAttribute('aria-checked', 'true');
  await expect(folha.getByRole('radiogroup', { name: 'Período da lista' }).getByRole('radio', { name: '30 dias', exact: true })).toHaveAttribute('aria-checked', 'true');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
}

for (const largura of [390, 1280]) {
  test(`pdf da dieta: aluno escolhe Detalhado e 30 dias em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    await baixarDietaDetalhada(page);
  });
}

test('pdf da dieta: sem escolha neste aparelho, abre na forma padrão da consultoria; a escolha da pessoa vale depois', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const marca = { ...MARCA, opcoesPdf: { dieta: { formaPadrao: 'DETALHADO' as const } } };
  const base = await sessaoDeAluno(page);
  // A marca vem no /eu e em cada painel baixado, que atualiza a sessão: os dois precisam trazer as opções.
  const painel = (base['GET /aluno/painel'] as { corpo: PainelAluno }).corpo;
  const { naoTratadas, errosDaPagina } = await simularApi(page, {
    ...base,
    ...(await sessao(page, ALUNO, { marca })),
    'GET /aluno/painel': { corpo: { ...painel, marca } },
    'GET /aluno/dieta': { corpo: { dieta: DIETA } },
    'GET /aluno/pesos': { corpo: [] },
  });
  await page.goto('/aluno/dieta');
  await page.getByRole('button', { name: 'Baixar PDF da dieta' }).click();
  const folha = page.getByRole('dialog', { name: 'PDF da dieta' });
  await expect(folha.getByRole('radio', { name: 'Detalhado' })).toHaveAttribute('aria-checked', 'true');
  await folha.getByRole('radio', { name: 'Simples' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Baixar PDF da dieta' }).click();
  await expect(folha.getByRole('radio', { name: 'Simples' })).toHaveAttribute('aria-checked', 'true');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

const PLANO_ID = 'p0000000-0000-4000-8000-000000000001';
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000002';

const DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta de teste',
    inicio: '2026-10-01', fim: '2026-10-31', ativo: true, versaoPublicada: 1,
    publicadoEm: '2026-10-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: CONTEUDO,
  versoes: [{ id: 'v0000000-0000-4000-8000-000000000001', numero: 1, publicadoEm: '2026-10-01T12:00:00Z' }],
};

for (const largura of [390, 1280]) {
  test(`pdf da dieta: treinador na ficha do plano escolhe Detalhado em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    await page.addInitScript(() => { window.print = () => undefined; });
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR'] })),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      'GET /inscricoes': { corpo: { itens: [], total: 0 } },
      'GET /alimentos': { corpo: [] },
      'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluno Teste' } },
      [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
      [`GET /alunos/${ALUNO_ID}/pesos`]: { corpo: [] },
      [`GET /planos-dieta/${PLANO_ID}`]: { corpo: DETALHE },
      [`GET /planos-dieta/${PLANO_ID}/versoes/1`]: { corpo: { ...DIETA, planoId: PLANO_ID, numero: 1 } },
    });
    await page.goto(`/treinador/dietas/${PLANO_ID}/editar`);
    await tocarNaBarra(page, /^PDF da versão/);
    const folha = page.getByRole('dialog', { name: 'PDF da dieta' });
    await expect(folha).toBeVisible();
    await folha.getByRole('radiogroup', { name: 'Forma do PDF' }).getByRole('radio', { name: 'Detalhado' }).click();
    await folha.getByRole('radiogroup', { name: 'Período da lista' }).getByRole('radio', { name: '30 dias', exact: true }).click();
    await folha.getByRole('button', { name: 'Baixar PDF', exact: true }).click();
    const bloco = page.locator('#treinos-impressao');
    await expect(bloco).toContainText('Lista de compras · 30 dias');
    await expect(bloco).toContainText('Arroz branco cozido');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

/**
 * Prévia do treinador no editor do modelo de dieta (26/11; duas colunas em 12/12; só no modelo desde 15/12): folha média com o selo "Prévia", o ⓘ das notas,
 * a contagem e o período numa linha; embaixo, "Opções das refeições" (~35%) ao lado da lista (~65%) no PC e empilhadas no
 * celular; grupos como títulos, "Outros itens" por último; linhas com o "Na dieta" embaixo e a quantidade à direita,
 * ovo com as dúzias; PDF e Fechar no rodapé.
 * Os grupos e os fatores vêm de `GET /alimentos/fatores` (a prévia sobrescreve os do rascunho, como a publicação).
 */
const PREVIA: ConteudoDieta = {
  ...CONTEUDO,
  refeicoes: [
    ...CONTEUDO.refeicoes,
    {
      uid: 'jantar', nome: 'Jantar', horario: '19:00', observacao: null,
      opcoes: [{ uid: 'jantar-a', rotulo: 'A', itens: [
        item('alface', 'Alface', 50, 'g'), item('maca', 'Maçã', 100, 'g'), item('whey', 'Proteína em pó', 30, 'g'),
        item('sal', 'Sal', 2, 'g', { alimentoId: null, manual: true }),
      ] }],
    },
  ],
};
const FATORES_DA_PREVIA = [
  { alimentoId: 'arroz', fatorCorrecao: 1, fatorCoccao: 2.5, grupo: 'Cereais e derivados' },
  { alimentoId: 'frango', fatorCorrecao: 1.12, fatorCoccao: 0.78, grupo: 'Carnes e derivados' },
  { alimentoId: 'ovo', fatorCorrecao: null, fatorCoccao: null, grupo: 'Ovos e derivados' },
  { alimentoId: 'batata', fatorCorrecao: 1.25, fatorCoccao: 1, grupo: null },
  { alimentoId: 'alface', fatorCorrecao: 1.3, fatorCoccao: 1, grupo: 'Verduras, hortaliças e derivados' },
  { alimentoId: 'maca', fatorCorrecao: 1.1, fatorCoccao: 1, grupo: 'Frutas e derivados' },
  { alimentoId: 'whey', fatorCorrecao: 1, fatorCoccao: 1, grupo: 'Suplementos' },
];

const MODELO_ID = 'r0000000-0000-4000-8000-000000000001';

/**
 * Desde 15/12 a folha só abre no modelo de dieta do Planejamento: na dieta do aluno a lista é vista pelo "Ver como o
 * aluno" (`ver-como-aluno-lista.spec.ts`). As conferências da folha são as mesmas.
 */
async function abrirPrevia(page: Page, conteudo: ConteudoDieta, extra: RespostasApi = {}) {
  const modelo: Receita = { id: MODELO_ID, tipo: 'PLANO_DIETA', origem: 'CONSULTORIA', nome: 'Modelo fictício', descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /alimentos/fatores': { corpo: FATORES_DA_PREVIA },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: { corpo: modelo },
    ...extra,
  });
  await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  await page.getByRole('button', { name: 'Lista de compras', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Lista de compras' });
  await expect(folha).toBeVisible();
  return { ...api, folha };
}

for (const largura of [390, 1280]) {
  test(`prévia do treinador: topo numa linha, opções ao lado da lista, dúzias do ovo, ⓘ por teclado e rodapé, em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { folha, naoTratadas, errosDaPagina } = await abrirPrevia(page, PREVIA);

    await expect(folha.getByText('Prévia', { exact: true })).toBeVisible();
    await expect(folha.getByText('7 itens · 7 dias', { exact: true })).toBeVisible();
    // Os cartões de antes saíram: o período é só o segmento, e as notas foram para o ⓘ.
    await expect(folha.getByText('Para quanto tempo')).toHaveCount(0);
    await expect(folha.getByText('Lista de 7 dias')).toHaveCount(0);
    await expect(folha.getByText(/^Prévia com os fatores atuais/).filter({ visible: true })).toHaveCount(0);

    // "Opções das refeições" e, depois, os grupos como títulos (h3), na ordem do mercado, "Outros itens" (sal manual, sem
    // grupo) por último.
    const titulos = folha.getByRole('heading', { level: 3 });
    await expect(titulos).toHaveText([
      'Opções das refeições',
      'Verduras, hortaliças e derivados', 'Frutas e derivados', 'Carnes e derivados', 'Ovos e derivados', 'Cereais e derivados', 'Suplementos', 'Outros itens',
    ]);
    // 12/12 (pedido do Gustavo): as opções numa coluna à esquerda e a lista à direita no PC; no celular, as opções em cima
    // e a lista embaixo, na mesma borda. A lista, com ~65% da folha de 800 px, tem os grupos numa coluna só (antes, duas).
    const caixas = await Promise.all((await titulos.all()).map((t) => caixaParada(t)));
    const [opcoes, ...grupos] = caixas.map((c) => ({ x: Math.round(c?.x ?? 0), y: Math.round(c?.y ?? 0) }));
    expect(new Set(grupos.map((g) => g.x)).size).toBe(1);
    if (largura === 1280) {
      expect(opcoes.x).toBeLessThan(grupos[0].x - 200);
      expect(Math.abs(opcoes.y - grupos[0].y)).toBeLessThan(8);
    } else {
      expect(opcoes.x).toBe(grupos[0].x);
      expect(opcoes.y).toBeLessThan(grupos[0].y);
    }
    // A refeição com escolha: o subtítulo curto (o texto completo no ⓘ) e o que a opção escolhida tem, sob o segmento.
    await expect(folha.getByText('Escolha a que entra na lista.', { exact: true })).toBeVisible();
    await expect(folha.getByRole('button', { name: 'Sobre as opções das refeições' })).toHaveAccessibleDescription(/Nas refeições com mais de uma opção, escolha a que vai comprar/);
    await expect(folha.getByText('Arroz branco cozido, Frango grelhado', { exact: true })).toBeVisible();

    // A linha: "Na dieta" embaixo do nome e a quantidade à direita; o ovo de 7 dias (14 un) não é dúzia exata.
    await expect(folha.getByText('Na dieta: 700 g pronto → ~900 g cru limpo')).toBeVisible();
    await expect(folha.getByText('Na dieta: 1,05 kg cozido')).toBeVisible();
    await expect(folha.getByText('14 un', { exact: true })).toBeVisible();
    await expect(folha.getByText(/dúzia/)).toHaveCount(0);
    // As quantidades alinhadas pela direita, na fonte do texto com algarismos tabulares (não a mono).
    const quantidades = ['14 un', '420 g cru', '1,01 kg cru'].map((q) => folha.getByText(q, { exact: true }));
    const direitas = await Promise.all(quantidades.map(async (q) => { const c = await caixaParada(q); return (c?.x ?? 0) + (c?.width ?? 0); }));
    for (const d of direitas) expect(Math.abs(d - direitas[0])).toBeLessThan(1.5);
    const fonte = await quantidades[0].evaluate((el) => { const e = getComputedStyle(el); return { familia: e.fontFamily, numeros: e.fontVariantNumeric }; });
    expect(fonte.familia).not.toMatch(/mono/i);
    expect(fonte.numeros).toContain('tabular-nums');
    // 14 dias: as quantidades mudam como antes (ovo 2 un × 14).
    await folha.getByRole('radiogroup', { name: 'Período da lista' }).getByRole('radio', { name: '14 dias', exact: true }).click();
    await expect(folha.getByText('7 itens · 14 dias', { exact: true })).toBeVisible();
    await expect(folha.getByText('28 un', { exact: true })).toBeVisible();
    await expect(folha.getByText('840 g cru', { exact: true })).toBeVisible();
    await folha.getByRole('radiogroup', { name: 'Período da lista' }).getByRole('radio', { name: '30 dias', exact: true }).click();
    await expect(folha.getByText('7 itens · 30 dias', { exact: true })).toBeVisible();
    await expect(folha.getByText('60 un · 5 dúzias', { exact: true })).toBeVisible();

    // O ⓘ "Sobre esta prévia" (15/12: as notas passam de 2 linhas, então é popover, num portal fora da Folha): o clique abre
    // com o título e as duas notas; o Esc fecha só ele (a Folha continua) e devolve o foco ao ⓘ; o Enter reabre.
    const dica = folha.getByRole('button', { name: 'Sobre esta prévia' });
    await expect(dica).toHaveAccessibleDescription(/Prévia com os fatores atuais da biblioteca[\s\S]*Apenas um cálculo estimado/);
    await dica.click();
    await expect(dica).toHaveAttribute('aria-expanded', 'true');
    const popover = page.getByRole('dialog', { name: 'Sobre esta prévia' });
    await expect(popover.getByText(/^Prévia com os fatores atuais da biblioteca[\s\S]*Apenas um cálculo estimado/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dica).toHaveAttribute('aria-expanded', 'false');
    await expect(folha).toBeVisible();
    await expect(dica).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dica).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(dica).toHaveAttribute('aria-expanded', 'false');

    // Rodapé fixo: PDF à esquerda e Fechar à direita no PC; no celular, empilhados com o Fechar em cima.
    const pdf = folha.getByRole('button', { name: 'Baixar PDF da lista' });
    const fechar = folha.getByRole('button', { name: 'Fechar', exact: true }).last();
    await expect(pdf).toBeEnabled();
    const caixaPdf = await caixaParada(pdf);
    const caixaFechar = await caixaParada(fechar);
    if (largura === 1280) expect(caixaPdf?.x ?? 0).toBeLessThan(caixaFechar?.x ?? 0);
    else expect(caixaFechar?.y ?? 0).toBeLessThan(caixaPdf?.y ?? 0);
    await fechar.click();
    await expect(folha).toHaveCount(0);

    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`prévia do treinador: trocar a opção muda a lista e destaca o que entrou e o que saiu por um instante, em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { folha, naoTratadas, errosDaPagina } = await abrirPrevia(page, PREVIA);
    await expect(folha.getByText('420 g cru', { exact: true })).toBeVisible();
    await expect(folha.getByTestId(/^destaque-/)).toHaveCount(0);

    // Opção B do almoço: sai o arroz e o frango, entra a batata (200 g × 1,25 × 7 = 1,75 kg). As que saíram ficam riscadas
    // por um instante, com o motivo; a que entrou acende. O destaque é conferido logo depois do clique (dura ~1 s).
    await folha.getByRole('radiogroup', { name: '12:00 · Almoço' }).getByRole('radio', { name: 'Opção B' }).click();
    await expect(folha.getByTestId('destaque-mudou')).toHaveCount(1);
    await expect(folha.getByTestId('destaque-mudou')).toContainText('Batata cozida');
    await expect(folha.getByTestId('destaque-saiu')).toHaveCount(2);
    await expect(folha.getByTestId('destaque-saiu').first()).toContainText('Saiu da lista com a troca de opção');
    await expect(folha.getByText('Batata cozida', { exact: true }).last()).toBeVisible();
    await expect(folha.getByText('6 itens · 7 dias', { exact: true })).toBeVisible();
    // O resumo sob o segmento acompanha a opção escolhida.
    await expect(folha.getByText('Batata cozida', { exact: true }).first()).toBeVisible();
    // Passado o instante, o destaque apaga e as que saíram somem.
    await expect(folha.getByTestId(/^destaque-/)).toHaveCount(0, { timeout: 3000 });
    await expect(folha.getByText('Arroz branco cozido', { exact: true })).toHaveCount(0);
    await expect(folha.getByText('1,75 kg', { exact: true })).toBeVisible();

    // De volta à A: o arroz e o frango voltam acesos, a batata sai riscada.
    await folha.getByRole('radiogroup', { name: '12:00 · Almoço' }).getByRole('radio', { name: 'Opção A' }).click();
    await expect(folha.getByTestId('destaque-mudou')).toHaveCount(2);
    await expect(folha.getByTestId('destaque-saiu')).toContainText('Batata cozida');
    await expect(folha.getByTestId(/^destaque-/)).toHaveCount(0, { timeout: 3000 });

    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`prévia do treinador: o balão do ⓘ das opções fica por cima da lista, em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { folha, errosDaPagina } = await abrirPrevia(page, PREVIA);
    await folha.getByRole('button', { name: 'Sobre as opções das refeições' }).click();
    // O balão mora num portal fora do painel da folha (15/12): a busca é na página.
    const texto = page.getByText(/^Nas refeições com mais de uma opção/).filter({ visible: true });
    await expect(texto).toHaveCount(1);
    // Os quatro cantos do texto do balão (no PC ele passa da coluna das opções e cobre a lista): nada pinta por cima.
    const cobertos = await texto.evaluate((t) => {
      const r = t.getBoundingClientRect();
      return [[r.left + 4, r.top + 4], [r.right - 4, r.top + 4], [r.left + 4, r.bottom - 4], [r.right - 4, r.bottom - 4]].filter(([x, y]) => {
        const no = document.elementFromPoint(x, y);
        return !no || !(no === t || t.contains(no) || no.contains(t));
      }).length;
    });
    expect(cobertos).toBe(0);
    expect(errosDaPagina).toEqual([]);
  });
}

test('prévia do treinador: o destaque esmaece, e sem transição com "Reduzir animações"', async ({ browser }) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    const contexto = await browser.newContext({ reducedMotion, viewport: { width: 1280, height: 900 } });
    const page = await contexto.newPage();
    const { folha, errosDaPagina } = await abrirPrevia(page, PREVIA);
    await folha.getByRole('radiogroup', { name: '12:00 · Almoço' }).getByRole('radio', { name: 'Opção B' }).click();
    const duracao = await folha.getByTestId('destaque-mudou').evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(duracao).toBe(reducedMotion === 'reduce' ? '0s' : '0.2s');
    expect(errosDaPagina).toEqual([]);
    await contexto.close();
  }
});

for (const largura of [390, 1280]) {
  test(`prévia do treinador: uma rolagem só, a do corpo da folha, e as duas colunas rolam juntas, em ${largura}px`, async ({ page }) => {
    // Janela baixa: a lista passa da altura e o corpo rola.
    await page.setViewportSize({ width: largura, height: 560 });
    const { folha, naoTratadas, errosDaPagina } = await abrirPrevia(page, PREVIA);
    await expect(folha.getByText('420 g cru', { exact: true })).toBeVisible();
    const rolaveis = await folha.evaluate((raiz) => Array.from(raiz.querySelectorAll('div')).filter((el) => {
      const e = getComputedStyle(el);
      return (e.overflowY === 'auto' || e.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1;
    }).length);
    expect(rolaveis).toBe(1);
    const opcoes = folha.getByRole('heading', { name: 'Opções das refeições' });
    const lista = folha.getByRole('heading', { name: 'Verduras, hortaliças e derivados' });
    const antes = [(await caixaParada(opcoes))?.y ?? 0, (await caixaParada(lista))?.y ?? 0];
    await folha.evaluate((raiz) => {
      const rolagem = Array.from(raiz.querySelectorAll('div')).find((el) => {
        const e = getComputedStyle(el);
        return (e.overflowY === 'auto' || e.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1;
      });
      if (rolagem) rolagem.scrollTop = 80;
    });
    await expect.poll(async () => Math.round(antes[1] - ((await lista.boundingBox())?.y ?? 0))).toBe(80);
    expect(Math.round(antes[0] - ((await caixaParada(opcoes))?.y ?? 0))).toBe(80);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('prévia do treinador: sem grupo nenhum, o título é "Itens da lista"; sem refeição com escolha, a lista ocupa a folha toda', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const semEscolha: ConteudoDieta = {
    ...CONTEUDO,
    refeicoes: [CONTEUDO.refeicoes[0], {
      uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: null,
      opcoes: [{ uid: 'almoco-a', rotulo: 'A', itens: [item('arroz', 'Arroz branco cozido', 150, 'g'), item('frango', 'Frango grelhado', 100, 'g')] }],
    }],
  };
  const { folha, naoTratadas, errosDaPagina } = await abrirPrevia(page, semEscolha, { 'GET /alimentos/fatores': { corpo: [] } });
  await expect(folha.getByRole('heading', { level: 3 })).toHaveText(['Itens da lista']);
  await expect(folha.getByText('· 3 itens', { exact: true })).toBeVisible();
  await expect(folha.getByText('Opções das refeições')).toHaveCount(0);
  // A lista vai de uma borda à outra do corpo: o título à esquerda e a quantidade perto da borda direita da folha.
  const caixaDaFolha = await caixaParada(folha);
  const quantidade = await caixaParada(folha.getByText('14 un', { exact: true }));
  expect((caixaDaFolha?.x ?? 0) + (caixaDaFolha?.width ?? 0) - ((quantidade?.x ?? 0) + (quantidade?.width ?? 0))).toBeLessThan(48);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

/** 24/12: lista longa (20 itens) sem grupo, com refeição de escolha: a folha alarga e os itens vão em duas colunas; no celular, uma. */
for (const largura of [390, 1280]) {
  test(`prévia do treinador: lista longa em ${largura === 390 ? 'uma coluna' : 'duas colunas'}, na ordem da lista, em ${largura}px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const nomes = Array.from({ length: 17 }, (_, i) => `Item longo ${String(i + 1).padStart(2, '0')}`);
    const longa: ConteudoDieta = {
      ...CONTEUDO,
      refeicoes: [...CONTEUDO.refeicoes, {
        uid: 'ceia', nome: 'Ceia', horario: '22:00', observacao: null,
        opcoes: [{ uid: 'ceia-a', rotulo: 'A', itens: nomes.map((nome, i) => item(`longo${i}`, nome, 10 + i, 'g', { alimentoId: null, manual: true })) }],
      }],
    };
    const { folha, naoTratadas, errosDaPagina } = await abrirPrevia(page, longa, { 'GET /alimentos/fatores': { corpo: [] } });
    await expect(folha.getByRole('heading', { name: 'Itens da lista', level: 3 })).toBeVisible();
    const caixas = await Promise.all(nomes.map(async (nome) => (await caixaParada(folha.getByText(nome, { exact: true })))!));
    expect(new Set(caixas.map((c) => Math.round(c.x))).size).toBe(largura === 390 ? 1 : 2);
    // Linha a linha: cada item vem depois do anterior, ao lado ou embaixo dele.
    caixas.slice(1).forEach((c, i) => expect(c.y > caixas[i].y + 1 || c.x > caixas[i].x).toBe(true));
    const antes = (await caixaParada(folha))!.width;
    // Trocar a opção muda a contagem, nunca a largura da folha.
    await folha.getByRole('radio', { name: 'Opção B' }).first().click();
    expect((await caixaParada(folha))!.width).toBe(antes);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('prévia do treinador: o PDF da lista sai como antes, com a opção escolhida', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript(() => { window.print = () => undefined; });
  const { folha, naoTratadas, errosDaPagina } = await abrirPrevia(page, PREVIA);
  await folha.getByRole('radiogroup', { name: '12:00 · Almoço' }).getByRole('radio', { name: 'Opção B' }).click();
  await folha.getByRole('button', { name: 'Baixar PDF da lista' }).click();
  const bloco = page.locator('#treinos-impressao');
  await expect(bloco).toContainText('Almoço: opção B');
  await expect(bloco).toContainText('Batata cozida');
  await expect(bloco).not.toContainText('Arroz branco cozido');
  // O PDF não mostra as dúzias nem o destaque da tela.
  await expect(bloco).not.toContainText('dúzia');
  await expect(bloco).not.toContainText('Saiu da lista');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('prévia do treinador: lista vazia diz por quê e o PDF fica desabilitado com o motivo', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const semQuantidade: ConteudoDieta = {
    ...CONTEUDO,
    refeicoes: [{
      uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null,
      opcoes: [{ uid: 'cafe-a', rotulo: 'A', itens: [{ ...item('ovo', 'Ovo', 1, 'un'), quantidade: null }] }],
    }],
  };
  const { folha, naoTratadas, errosDaPagina } = await abrirPrevia(page, semQuantidade);
  await expect(folha.getByText('Nada para listar')).toBeVisible();
  await expect(folha.getByText('A dieta não tem itens com quantidade.')).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Baixar PDF da lista' })).toBeDisabled();
  await expect(folha.getByText('A lista está vazia.')).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});
