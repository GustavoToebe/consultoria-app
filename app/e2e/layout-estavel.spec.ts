import { expect, test, type Page } from '@playwright/test';

import { caixaParada, conferirLayoutEstavel, conferirVaosEntreCartoes, esperarAssentar, lerCartoes, colunasDosCartoes, vigiarConsole } from './layoutEstavel';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { abrirRota, RESOLUCOES } from './sem-faixa-vazia/base';
import { ROTAS_DO_PAINEL } from './sem-faixa-vazia/rotas';

/**
 * Layout estável (15/12, pedido do Gustavo): Aparência e preferências piscava, os buracos entre os cartões mudavam de tamanho
 * e "Avisos no celular" sumia. Em cada largura do computador, depois de assentar, nenhum cartão se mexe por 2 s; o espaço
 * entre dois cartões da mesma coluna é o vão padrão (16); trocar Tamanho do texto e Contraste não muda ninguém de coluna nem
 * deixa a tela piscando; o console não tem "ResizeObserver loop". Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const LARGURAS = [1280, 1366, 1920, 2560, 3440];
const VAO = 16;
const PREFIXO = 'preferencias-';

async function abrirAjustes(page: Page, largura: number, rota: string) {
  await page.setViewportSize({ width: largura, height: 900 });
  const consoleDaPagina = vigiarConsole(page);
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { unidadeDeCargaHabilitada: true, regrasAtencaoHabilitada: true, permissoes: [...PERMISSOES_TREINADOR, 'ATUALIZACAO_LER'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /eu/preferencias-de-push': async (_p, r) => { await new Promise((ok) => setTimeout(ok, 400)); await json(r, { atencao: true }); },
  });
  await page.goto(rota);
  await expect(page.getByRole('heading', { name: 'Aparência e preferências', level: 1 })).toBeVisible();
  return consoleDaPagina;
}

const rotaDoPainel = (nome: string) => {
  const r = ROTAS_DO_PAINEL.find((x) => x.nome === nome);
  if (!r) throw new Error(`rota ${nome} não existe no guarda`);
  return r;
};

const colunaDe = async (page: Page) => Object.fromEntries(colunasDosCartoes(await lerCartoes(page, PREFIXO)).flatMap((k, i) => k.map((c) => [c.chave, i])));

for (const rota of ['/treinador/ajustes', '/treinador/configuracoes/ajustes']) for (const largura of LARGURAS) {
  test(`Aparência ${rota} ${largura} px: estável por 2 s, vão padrão, "Avisos no celular" presente, sem ResizeObserver`, async ({ page }) => {
    const c = await abrirAjustes(page, largura, rota);
    await expect(page.getByRole('heading', { name: 'Avisos no celular', level: 2 })).toBeVisible();
    await esperarAssentar(page, PREFIXO, 6);
    await conferirLayoutEstavel(page, PREFIXO);
    await conferirVaosEntreCartoes(page, PREFIXO, VAO);
    expect(c.resizeObserver).toEqual([]);
  });
}

for (const largura of LARGURAS) {
  test(`Aparência ${largura} px: trocar Tamanho do texto e Contraste não pisca nem troca cartão de coluna`, async ({ page }) => {
    const c = await abrirAjustes(page, largura, '/treinador/ajustes');
    await expect(page.getByRole('heading', { name: 'Avisos no celular', level: 2 })).toBeVisible();
    await esperarAssentar(page, PREFIXO, 6);
    const antes = await colunaDe(page);
    for (const opcao of ['Grande', 'Pequeno']) {
      await page.getByRole('radio', { name: new RegExp(`^${opcao}`) }).first().click();
      await esperarAssentar(page, PREFIXO, 6);
      await conferirLayoutEstavel(page, PREFIXO);
      await conferirVaosEntreCartoes(page, PREFIXO, VAO);
      expect(await colunaDe(page)).toEqual(antes);
    }
    await page.getByRole('radio', { name: 'Alto' }).click();
    await esperarAssentar(page, PREFIXO, 6);
    await conferirLayoutEstavel(page, PREFIXO);
    expect(await colunaDe(page)).toEqual(antes);
    expect(c.resizeObserver).toEqual([]);
  });
}

/**
 * As outras telas com cartões em colunas que espalhavam a sobra nos vãos (15/12): Marca e Contato (`CartoesDoFormulario`,
 * a Prévia ao lado; no Contato ela gruda ao rolar), a ficha do aluno › Dados (`ColunasDaFicha`) e Evolução e Acompanhamento
 * (`ColunasMedidas ateABase`) e Assinatura e faturas (colunas independentes). Em cada uma das cinco resoluções: estável por 2 s e o vão padrão entre os cartões da coluna.
 */
const OUTRAS: { nome: string; alvo: string; vao: number; minimo: number }[] = [
  { nome: 'Config · Marca', alvo: 'cartao-do-formulario-', vao: 16, minimo: 3 },
  { nome: 'Config · Contato', alvo: 'cartao-do-formulario-', vao: 16, minimo: 3 },
  { nome: 'Ficha · Dados', alvo: 'css:[data-colunas-livres] > div > *', vao: 24, minimo: 3 },
  { nome: 'Ficha · Evolução', alvo: 'ficha-evolucao-', vao: 24, minimo: 2 },
  { nome: 'Ficha · Acompanhamento', alvo: 'ficha-acompanhamento-', vao: 24, minimo: 2 },
  // Assinatura e faturas (15/12): duas colunas independentes, 24 entre os cartões de cada uma.
  { nome: 'Assinatura e faturas', alvo: 'css:[data-colunas-livres] > div > *', vao: 24, minimo: 4 },
  { nome: 'Config · Assinatura e faturas', alvo: 'css:[data-colunas-livres] > div > *', vao: 24, minimo: 4 },
];
for (const o of OUTRAS) for (const r of RESOLUCOES) {
  test(`${o.nome} ${r.nome}: estável por 2 s e vão padrão entre os cartões, sem ResizeObserver`, async ({ page }) => {
    const c = vigiarConsole(page);
    const rota = rotaDoPainel(o.nome);
    const api = await abrirRota(page, rota, r, false);
    const prova = typeof rota.pronta === 'function' ? rota.pronta(page) : page.getByText(rota.pronta);
    await expect(prova.first()).toBeVisible();
    // Evolução e Acompanhamento só ficam em duas pilhas a partir de 2560: abaixo, uma pilha comum, sem as peças medidas.
    if ((o.nome === 'Ficha · Evolução' || o.nome === 'Ficha · Acompanhamento') && r.largura < 2560) {
      await expect(page.locator(`[data-testid^="${o.alvo}"]`)).toHaveCount(0);
      return;
    }
    // Assinatura e faturas abaixo de 840 px de área (Configurações em 1280 e 1366): uma coluna só, sem as pilhas.
    if (o.nome === 'Config · Assinatura e faturas' && r.largura < 1600) {
      await expect(page.getByTestId('secao-consumo')).toBeVisible();
      await expect(page.locator('[data-colunas-livres]')).toHaveCount(0);
      return;
    }
    await esperarAssentar(page, o.alvo, o.minimo);
    await conferirLayoutEstavel(page, o.alvo);
    await conferirVaosEntreCartoes(page, o.alvo, o.vao);
    expect(c.resizeObserver).toEqual([]);
    expect(api.errosDaPagina).toEqual([]);
  });
}

// A prévia fica ao lado a partir de 1308 px de área (`arranjoDaMarca`); em 1280 e 1366 vai embaixo dos cartões.
for (const r of [RESOLUCOES[2], RESOLUCOES[3], RESOLUCOES[4]]) {
  test(`Contato ${r.nome}: a Prévia acompanha a rolagem ao lado do formulário, inteira e sem cobrir nada`, async ({ page }) => {
    await abrirRota(page, rotaDoPainel('Config · Contato'), r, false);
    const previa = page.getByTestId('coluna-da-previa');
    await expect(previa).toBeVisible();
    expect(await previa.evaluate((el) => getComputedStyle(el).position)).toBe('sticky');
    const form = (await caixaParada(page.getByTestId('coluna-do-formulario')))!;
    expect((await caixaParada(previa))!.x).toBeGreaterThanOrEqual(form.x + form.width);
    // Rolada até o fim: a base da prévia aparece na janela (mais alta que ela, a prévia não fica com a base escondida).
    await page.evaluate(() => {
      for (const d of document.querySelectorAll('div')) if (['auto', 'scroll'].includes(getComputedStyle(d).overflowY) && d.scrollHeight > d.clientHeight) d.scrollTop = d.scrollHeight;
    });
    await expect.poll(async () => (await previa.boundingBox())!.y + (await previa.boundingBox())!.height).toBeLessThanOrEqual(r.altura + 1);
    expect((await caixaParada(previa))!.x).toBeGreaterThanOrEqual(form.x + form.width);
  });
}
