import { expect, test, type Page } from '@playwright/test';

import type { IndicadoresInscricoes } from '../src/api/inscricoesTipos';
import { sessao, simularApi, TREINADOR } from './api-falsa';
import { SEM_COMERCIAIS, resumoFalso, rotasDaTela } from './inscricoes-falsas';

/**
 * Interessados › Indicadores (14/12, `docs/planos/glossario-de-metricas-15-12.md`): os doze números em três grupos (Funil,
 * Saídas, Pagamento) com a mesma altura por linha, o ⓘ de cada cartão e tabela com a definição de sempre e o "Como contamos"
 * no fim, recolhido, lembrado neste aparelho e com "ver mais" nas definições longas. Só dados fictícios.
 */

const INDICADORES: IndicadoresInscricoes = {
  de: '2026-09-30', ate: '2026-10-29', entradas: 12, pessoas: 11, aceites: 3, recusadas: 2, desistencias: 1, reaberturas: 1,
  ...SEM_COMERCIAIS,
  aceitesDasEntradas: 2, conversao: 2 / 12, diasAteAceite: { mediana: 4, media: 5.5 },
  porMotivo: [], porOrigem: [{ origem: 'INSTAGRAM', entradas: 8, aceites: 2 }],
  aguardandoPagamento: 4, pagaram: 7, cortesias: 2,
};

/** As definições de antes do pedido (copiadas da `main` de 14/12), palavra por palavra: o ⓘ e o glossário mostram estas. */
const ENTRADAS = 'Inscrições recebidas no período, pela data em que chegaram.';
const SAIDAS = 'Encerramentos no período, pela data em que a inscrição foi encerrada. Reaberta e encerrada de novo, conta duas vezes.';
const DEFINICAO_DO_CARTAO: [string, string][] = [
  ['Entradas', ENTRADAS],
  ['Pessoas', 'Pessoas diferentes entre essas entradas, pelo WhatsApp: duas inscrições com o mesmo número contam como uma pessoa.'],
  ['Aceites', 'Inscrições aceitas no período, pela data do aceite, mesmo que tenham entrado antes. Não é o número usado na conversão.'],
  ['Conversão das entradas', 'Das entradas do período, quantas já viraram aluno até hoje, mesmo com o aceite depois do fim do período. O cartão mostra a conta ("2 de 12"); com poucas entradas a porcentagem muda muito, então leia as duas juntas.'],
  ['Dias até o aceite (mediana)', 'Da entrada ao aceite, nos aceites do período. A mediana é o valor do meio (metade levou menos, metade mais); a média soma todos e divide, e sobe com poucos casos demorados.'],
  ['Recusadas', SAIDAS],
  ['Desistências', SAIDAS],
  ['Reaberturas', 'Atendimentos encerrados que voltaram no período. Reabrir não cria uma entrada nova.'],
  ['Inscritos', ENTRADAS],
  ['Aguardando pagamento', 'Inscrições em atendimento cujo pagamento está marcado como aguardando confirmação.'],
  ['Pagaram', 'Inscrições do período com pagamento confirmado pela equipe ou pelo link de pagamento.'],
  ['Cortesias', 'Inscrições aceitas sem cobrança (cortesia) no período, sem pagamento confirmado.'],
  ['Perdas por motivo', 'Os mesmos encerramentos de Recusadas e Desistências, pelo motivo escolhido ao encerrar.'],
  ['Entradas por origem', 'As entradas do período pela origem registrada em cada inscrição: a que a pessoa respondeu ou, sem resposta, a do link; a equipe pode corrigi-la. Os aceites são os dessas entradas.'],
];
/** Os números de antes (o rótulo acessível do cartão: "rótulo: valor"). */
const NUMEROS = ['Entradas: 12', 'Pessoas: 11', 'Aceites: 3', 'Conversão das entradas: 17%', 'Dias até o aceite (mediana): 4 dias', 'Recusadas: 2',
  'Desistências: 1', 'Reaberturas: 1', 'Inscritos: 12', 'Aguardando pagamento: 4', 'Pagaram: 7', 'Cortesias: 2'];
const GRUPOS: [string, string[]][] = [
  ['Funil', ['Entradas', 'Pessoas', 'Aceites', 'Conversão das entradas', 'Dias até o aceite (mediana)']],
  ['Saídas', ['Recusadas', 'Desistências', 'Reaberturas']],
  ['Pagamento', ['Inscritos', 'Aguardando pagamento', 'Pagaram', 'Cortesias']],
];

async function abrir(page: Page) {
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...rotasDaTela(),
    'GET /inscricoes': { corpo: { itens: [resumoFalso(1)], total: 1 } },
    'GET /inscricoes/indicadores': { corpo: INDICADORES },
  });
  await page.goto('/treinador/interessados?visao=indicadores');
  await expect(page.getByLabel(/^Entradas: /)).toBeVisible();
  return api;
}

const cartao = (page: Page, rotulo: string) => page.getByLabel(new RegExp(`^${rotulo.replace(/[()]/g, '\\$&')}: `)).first();
/** O texto que o ⓘ descreve (`aria-describedby`): o mesmo do balão. */
async function textoDaDica(page: Page, rotulo: string) {
  const botao = page.getByRole('button', { name: `Sobre ${rotulo}`, exact: true }).first();
  const id = await botao.getAttribute('aria-describedby');
  return page.evaluate((i) => document.getElementById(i!)?.textContent, id);
}

test('o ⓘ de cada cartão e tabela tem a definição de sempre, e os números não mudaram', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  const { naoTratadas, errosDaPagina } = await abrir(page);
  for (const n of NUMEROS) await expect(page.getByLabel(new RegExp(`^${n.replace(/[()]/g, '\\$&')}(\\.|$)`)).first()).toBeVisible();
  await expect(page.getByText('2 de 12 já viraram aluno')).toBeVisible();
  await expect(page.getByText('Média: 5,5 dias')).toBeVisible();
  for (const [rotulo, definicao] of DEFINICAO_DO_CARTAO) expect(await textoDaDica(page, rotulo), rotulo).toBe(definicao);
  // O balão abre no foco do teclado e mostra o mesmo texto.
  await page.getByRole('button', { name: 'Sobre Pagaram', exact: true }).hover();
  await expect(page.getByText(DEFINICAO_DO_CARTAO[10][1], { exact: true }).last()).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [3440, 1920, 1366, 1280, 900, 390]) {
  test(`${largura}px: grupos Funil, Saídas e Pagamento na ordem, cartões da mesma linha com a mesma altura`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    await abrir(page);
    // Os títulos dos grupos (h3) na ordem de leitura.
    const titulos = [];
    for (const [g] of GRUPOS) titulos.push((await page.getByRole('heading', { name: g, level: 3, exact: true }).boundingBox())!);
    for (let i = 1; i < titulos.length; i++) {
      const depois = titulos[i].y > titulos[i - 1].y + 2 || (Math.abs(titulos[i].y - titulos[i - 1].y) <= 2 && titulos[i].x > titulos[i - 1].x);
      expect(depois, `${GRUPOS[i][0]} depois de ${GRUPOS[i - 1][0]}`).toBe(true);
    }
    // Cada cartão dentro do seu grupo, e todos da mesma linha visual com a mesma altura e o mesmo topo.
    const caixas = [];
    for (const [g, rotulos] of GRUPOS) {
      const grupo = (await page.getByTestId(`grupo-${g}`).boundingBox())!;
      for (const r of rotulos) {
        const c = (await cartao(page, r).boundingBox())!;
        expect(c.y).toBeGreaterThanOrEqual(grupo.y);
        expect(c.x + c.width).toBeLessThanOrEqual(grupo.x + grupo.width + 1);
        caixas.push(c);
      }
    }
    for (const a of caixas) for (const b of caixas) if (Math.abs(a.y - b.y) < 2) expect(Math.abs(a.height - b.height)).toBeLessThan(2);
    if (largura >= 1920) {
      // Saídas e Pagamento lado a lado (na linha do Funil a partir de 3440), todos os cartões dessa linha com a mesma largura.
      const linha = caixas.slice(5);
      expect(new Set(linha.map((c) => Math.round(c.y))).size).toBe(1);
      for (const c of linha) expect(Math.abs(c.width - linha[0].width)).toBeLessThan(2);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}

test('"Como contamos" no fim, recolhido; abrir lembra neste aparelho; todas as definições com "ver mais"', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await abrir(page);
  const botao = page.getByRole('button', { name: /^Como contamos, / });
  await expect(botao).toHaveAttribute('aria-expanded', 'false');
  const glossario = page.getByTestId('glossario-interessados');
  await expect(glossario).toHaveCount(0);
  // No fim: depois das tabelas e dos limites.
  const limites = (await page.getByText('Limites dos dados', { exact: true }).boundingBox())!;
  expect((await botao.boundingBox())!.y).toBeGreaterThan(limites.y);

  await botao.click();
  await expect(botao).toHaveAttribute('aria-expanded', 'true');
  await expect(glossario).toBeVisible();
  // Abre cada "ver mais" e confere que cada definição aparece inteira, uma vez, com o termo em negrito.
  const verMais = glossario.getByRole('button', { name: /^Ver mais: / });
  const quantos = await verMais.count();
  expect(quantos).toBeGreaterThan(0);
  for (let i = 0; i < quantos; i++) {
    const b = glossario.getByRole('button', { name: /^Ver mais: / }).first();
    await expect(b).toHaveAttribute('aria-expanded', 'false');
    await b.click();
  }
  const termos = ['Entradas', 'Pessoas', 'Aceites', 'Conversão das entradas', 'Dias até o aceite', 'Recusadas e desistências', 'Reaberturas',
    'Perdas por motivo', 'Entradas por origem', 'Aguardando pagamento', 'Pagaram', 'Cortesias'];
  for (const t of termos) await expect(glossario.getByText(t, { exact: true })).toBeVisible();
  const definicoes = new Set(DEFINICAO_DO_CARTAO.map(([, d]) => d));
  for (const d of definicoes) await expect(glossario.getByText(d, { exact: true })).toBeVisible();
  // Itens da mesma linha com a mesma altura; nenhuma coluna vazia na última (os itens dividem a largura).
  const itens = await glossario.getByRole('listitem').evaluateAll((els) => els.map((e) => e.parentElement!.getBoundingClientRect().toJSON()));
  const largura = (await glossario.boundingBox())!.width;
  const porLinha = new Map<number, { x: number; width: number }[]>();
  for (const c of itens) porLinha.set(Math.round(c.y), [...(porLinha.get(Math.round(c.y)) ?? []), c]);
  for (const linha of porLinha.values()) expect(linha.reduce((s, c) => s + c.width, 0) + 24 * (linha.length - 1)).toBeGreaterThan(largura - 4);

  // Lembrado: recarregar abre aberto.
  await page.reload();
  await expect(page.getByRole('button', { name: /^Como contamos, / })).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: /^Como contamos, / }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: /^Como contamos, / })).toHaveAttribute('aria-expanded', 'false');
});

test('o "ver mais" é botão de teclado: recebe o foco e Enter abre', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ paineisRecolhidos: ['glossario-aberto:interessados'] })), TREINADOR.id);
  await abrir(page);
  const b = page.getByRole('button', { name: 'Ver mais: Conversão das entradas' });
  await b.focus();
  await expect(b).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Ver menos: Conversão das entradas' })).toHaveAttribute('aria-expanded', 'true');
});
