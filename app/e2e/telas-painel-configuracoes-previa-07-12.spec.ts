import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConsultoriaResponse } from '../src/api/tipos';
import { colunasDaMarca, colunasDoContato, LARGURA_DO_FORMULARIO_DA_MARCA } from '../src/dominio/arranjoDaMarca';
import { LARGURA_DA_PREVIA } from '../src/dominio/colunasDoAcompanhamento';
import { LARGURA_COLUNA_DA_PREVIA, LARGURA_COLUNA_DAS_FORMAS, VAO_DO_RECEBIMENTO } from '../src/dominio/recebimento';
import { json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { fixarHoje } from './aluno';
import { estadoFinanceiro, LEMBRETES_PADRAO, RECEBIMENTO_CONFIGURADO, rotasDoFinanceiro } from './financeiro-falso';
import { estadoKiwify, rotasDaKiwify } from './kiwify-falso';
import { caixaParada } from './layoutEstavel';

/**
 * Configurações com formulário e prévia (07/12, Gustavo: "duas colunas sempre que a área do item couber", pela área e não
 * pela janela nem pela faixa): Marca, Contato, Padrões do acompanhamento, Lembretes e Recebimento. Com o menu aberto (240) e a
 * lista de Configurações (300), 1280 de janela mede ~708 de área útil (uma coluna, a prévia embaixo; nos Padrões, duas), 1920 ~1348 e 2560 ~1988
 * (a prévia ao lado). Em toda largura: nada de rolagem horizontal e o conteúdo da prévia dentro da coluna dela. O Financeiro
 * (fora de Configurações) segue a régua das faixas e tem os specs próprios. API simulada, só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const LARGURAS = [1280, 1920, 2560] as const;
const AO_LADO = (largura: number) => largura >= 1920;

const CONSULTORIA_FICTICIA: ConsultoriaResponse = {
  marca: { ...MARCA, nome: 'Consultoria Fictícia', corPrimaria: '#2563EB', temaPadrao: 'ESCURO' }, versao: 3, diasAtualizacaoPadrao: 30, metaDoPeso: 'REDUZIR',
  whatsapp: '(45) 99999-8888', emailRemetenteNome: 'Equipe Fictícia', emailResponderPara: 'contato@exemplo.test',
  redesSociais: { instagram: 'https://www.instagram.com/ficticia', tiktok: null, youtube: null, x: null, site: null },
  textosFasesCiclo: { menstrual: 'Texto fictício da fase.', folicular: null, ovulatoria: null, lutea: null },
};

async function abrir(page: Page, largura: number, caminho: string) {
  await fixarHoje(page);
  await page.setViewportSize({ width: largura, height: 1080 });
  await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), TREINADOR.id);
  const financeiro = estadoFinanceiro({ lembretes: { ...LEMBRETES_PADRAO, ligado: true, versao: 0 }, recebimento: { ...RECEBIMENTO_CONFIGURADO } });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, {
      permissoes: [...PERMISSOES_TREINADOR, 'MARCA_ALTERAR', 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'],
      perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, cicloHabilitado: true,
      pagamentosHabilitados: true, recebimentoOnlineHabilitado: true, kiwifyHabilitada: true,
    })),
    ...rotasDoFinanceiro(financeiro),
    ...rotasDaKiwify(estadoKiwify()),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /consultoria': { corpo: CONSULTORIA_FICTICIA },
    'PUT /consultoria/marca': (p, route) => json(route, { ...CONSULTORIA_FICTICIA, ...(p.corpo as object), marca: CONSULTORIA_FICTICIA.marca, versao: 4 }),
  });
  await page.goto(caminho);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return api;
}

async function caixa(alvo: Locator) {
  const c = await caixaParada(alvo);
  if (!c) throw new Error('elemento sem caixa');
  return c;
}
type Caixa = Awaited<ReturnType<typeof caixa>>;

const cartaoDe = (page: Page, titulo: string) => page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) }).first();

/** `dentro` está horizontalmente contido em `fora` (com 1 px de arredondamento). */
function contidoNaLargura(dentro: Caixa, fora: Caixa) {
  expect(dentro.x).toBeGreaterThanOrEqual(fora.x - 1);
  expect(dentro.x + dentro.width).toBeLessThanOrEqual(fora.x + fora.width + 1);
}

/** As colunas esperadas pela largura que o `ComPrevia` mede (o pai das duas colunas) e a altura da janela. */
async function colunasEsperadas(page: Page, regra: typeof colunasDaMarca) {
  const area = await caixa(page.getByTestId('coluna-do-formulario').locator('..'));
  return { area, ...regra(area.width, page.viewportSize()!.height) };
}

async function semRolagemHorizontal(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

for (const largura of LARGURAS) {
  test(`Marca em ${largura}: ${AO_LADO(largura) ? 'prévia ao lado do formulário, até a base da linha' : 'prévia embaixo do formulário'}`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, '/treinador/configuracoes/marca');
    await expect(page.getByTestId('previa-da-paleta')).toHaveCount(1);
    if (!AO_LADO(largura)) {
      await expect(page.getByTestId('coluna-da-previa')).toHaveCount(0);
      const tema = await caixa(page.getByRole('radiogroup', { name: 'Tema padrão da consultoria' }));
      expect((await caixa(page.getByTestId('previa-da-paleta'))).y).toBeGreaterThan(tema.y + tema.height);
    } else {
      await expect(page.getByTestId('coluna-da-previa')).toBeVisible();
      await expect(async () => {
        const form = await caixa(page.getByTestId('coluna-do-formulario'));
        const previa = await caixa(page.getByTestId('coluna-da-previa'));
        // Plano sem-faixa-vazia-por-dentro de 08/12 (frente B): a prévia na largura do que mostra e a sobra no formulário (nunca < 720).
        const esperado = await colunasEsperadas(page, colunasDaMarca);
        expect(Math.abs(form.width - esperado.formulario)).toBeLessThanOrEqual(1);
        expect(Math.abs(previa.width - esperado.previa)).toBeLessThanOrEqual(1);
        expect(form.width).toBeGreaterThanOrEqual(LARGURA_DO_FORMULARIO_DA_MARCA - 1);
        expect(Math.abs(previa.x - (form.x + form.width) - 24)).toBeLessThanOrEqual(1);
        expect(Math.abs(previa.x + previa.width - (esperado.area.x + esperado.area.width))).toBeLessThanOrEqual(1);
        // Tudo da prévia dentro da coluna dela: os dois celulares lado a lado, o PDF e o e-mail, sem passar da base.
        const [inicio, entrar] = [await caixa(page.getByTestId('previa-da-paleta')), await caixa(page.getByTestId('previa-de-entrar'))];
        expect(Math.abs(inicio.y - entrar.y)).toBeLessThanOrEqual(1);
        expect(entrar.x).toBeGreaterThan(inicio.x + inicio.width - 1);
        for (const id of ['previa-da-paleta', 'previa-de-entrar', 'miniatura-do-pdf', 'miniatura-do-email-convite']) {
          const c = await caixa(page.getByTestId(id));
          contidoNaLargura(c, previa);
          expect(c.y + c.height).toBeLessThanOrEqual(previa.y + previa.height + 1);
        }
      }).toPass({ timeout: 10_000 });
      // 09/12 (Marca, `ComPrevia` com `esticar`; antes, fixa ao rolar): o formulário e a prévia terminam na mesma linha, e a
      // prévia, com a altura da linha, não gruda.
      await expect(async () => {
        const form = await caixa(page.getByTestId('coluna-do-formulario'));
        const previa = await caixa(page.getByTestId('coluna-da-previa'));
        expect(Math.abs(previa.y + previa.height - (form.y + form.height))).toBeLessThanOrEqual(1);
      }).toPass({ timeout: 10_000 });
      expect(await page.getByTestId('coluna-da-previa').evaluate((e) => getComputedStyle(e).position)).not.toBe('sticky');
    }
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Contato em ${largura}: ${AO_LADO(largura) ? 'celular e, embaixo, o e-mail numa coluna ao lado do formulário' : 'prévia embaixo'}; Salvar continua`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, largura, '/treinador/configuracoes/contato');
    const conta = page.getByTestId('previa-da-conta');
    const email = page.getByTestId('miniatura-do-email-lembrete');
    await expect(conta).toContainText('Falar com o treinador');
    if (!AO_LADO(largura)) {
      await expect(page.getByTestId('coluna-da-previa')).toHaveCount(0);
      const form = await caixa(page.getByRole('textbox', { name: /^WhatsApp da consultoria/ }));
      expect((await caixa(conta)).y).toBeGreaterThan(form.y + form.height);
    } else {
      await expect(page.getByTestId('coluna-da-previa')).toBeVisible();
      await expect(async () => {
        const form = await caixa(page.getByTestId('coluna-do-formulario'));
        const previa = await caixa(page.getByTestId('coluna-da-previa'));
        // Plano sem-faixa-vazia-por-dentro de 08/12 (frente B): a prévia é uma coluna da largura de um celular e o formulário fica com o resto.
        const esperado = await colunasEsperadas(page, colunasDoContato);
        expect(Math.abs(form.width - esperado.formulario)).toBeLessThanOrEqual(1);
        expect(Math.abs(previa.width - esperado.previa)).toBeLessThanOrEqual(1);
        expect(Math.abs(previa.x - (form.x + form.width) - 24)).toBeLessThanOrEqual(1);
        expect(Math.abs(previa.x + previa.width - (esperado.area.x + esperado.area.width))).toBeLessThanOrEqual(1);
        // O celular e, embaixo dele, o e-mail, sem se sobrepor nem esmagar, dentro da coluna da prévia.
        const [c, e] = [await caixa(conta), await caixa(email)];
        expect(e.y).toBeGreaterThanOrEqual(c.y + c.height - 1);
        expect(c.width).toBeGreaterThan(200);
        expect(e.width).toBeGreaterThan(200);
        contidoNaLargura(c, previa);
        contidoNaLargura(e, previa);
      }).toPass({ timeout: 10_000 });
    }
    await semRolagemHorizontal(page);
    // O fluxo não muda com o arranjo: editar, ver a prévia ao vivo e salvar no formato da API.
    await page.getByRole('textbox', { name: /^WhatsApp da consultoria/ }).fill('45988887777');
    await page.getByRole('button', { name: 'Salvar contato', exact: true }).click();
    await expect(page.getByText('Contato salvo.', { exact: true })).toBeVisible();
    expect(pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/consultoria/marca')?.corpo).toMatchObject({ whatsapp: '(45) 98888-7777' });
    expect(errosDaPagina).toEqual([]);
  });

  test(`Padrões do acompanhamento em ${largura}: ${AO_LADO(largura) ? '"Como a aluna vê" numa coluna ao lado' : 'duas colunas, a prévia na esquerda'}`, async ({ page }) => {
    // Plano sem-faixa-vazia-por-dentro de 08/12 (frente B): com o ciclo de uma fase por linha (1920) a prévia mostra as quatro fases.
    const todas = largura === 1920;
    const { errosDaPagina } = await abrir(page, largura, '/treinador/configuracoes/padroes-do-acompanhamento');
    if (!AO_LADO(largura)) {
      await expect(page.getByTestId('coluna-da-previa-da-fase')).toHaveCount(0);
      await expect(async () => {
        const [esquerda, ciclo, previa] = await Promise.all([page.getByTestId('coluna-da-esquerda'), page.getByTestId('coluna-do-ciclo'), page.getByTestId('previa-da-fase')].map(caixa));
        expect(Math.abs(ciclo.x - (esquerda.x + esquerda.width) - 24)).toBeLessThan(1);
        contidoNaLargura(previa, esquerda);
      }).toPass({ timeout: 10_000 });
    } else {
      await expect(page.getByTestId('coluna-da-previa-da-fase')).toBeVisible();
      await expect(async () => {
        const [esquerda, ciclo, previa] = await Promise.all(['coluna-da-esquerda', 'coluna-do-ciclo', 'coluna-da-previa-da-fase'].map((id) => caixa(page.getByTestId(id))));
        expect(Math.abs(ciclo.x - (esquerda.x + esquerda.width) - 24)).toBeLessThan(1);
        expect(Math.abs(previa.x - (ciclo.x + ciclo.width) - 24)).toBeLessThan(1);
        expect(Math.abs(previa.width - LARGURA_DA_PREVIA)).toBeLessThan(1);
        expect(Math.abs(previa.y - esquerda.y)).toBeLessThan(1);
        if (!todas) contidoNaLargura(await caixa(page.getByTestId('previa-da-fase')), previa);
        else for (const f of ['menstrual', 'folicular', 'ovulatoria', 'lutea']) contidoNaLargura(await caixa(page.getByTestId(`previa-da-fase-${f}`)), previa);
      }).toPass({ timeout: 10_000 });
      if (!todas) {
        // A prévia segue o campo em foco, na coluna ao lado.
        await page.getByRole('textbox', { name: 'Ovulatória', exact: true }).focus();
        await expect(page.getByTestId('coluna-da-previa-da-fase').getByText('Fase ovulatória', { exact: true })).toBeVisible();
      } else {
        // As quatro à vista, sem os chips; o que se escreve na caixa aparece na "tela" da mesma fase.
        await expect(page.getByTestId('previa-da-fase')).toHaveCount(0);
        await expect(page.getByRole('radiogroup', { name: 'Fase na prévia' })).toHaveCount(0);
        await page.getByRole('textbox', { name: 'Ovulatória', exact: true }).fill('Texto fictício da ovulação.');
        await expect(page.getByTestId('previa-da-fase-ovulatoria').getByText('Texto fictício da ovulação.')).toBeVisible();
      }
    }
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`Lembretes em ${largura}: os três momentos lado a lado; Salvar continua`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, largura, '/treinador/configuracoes/financeiro-lembretes');
    await expect(page.getByRole('heading', { name: 'Lembretes de cobrança', level: 1 })).toBeVisible();
    await expect(async () => {
      // 11/12: cada linha na largura do item; os momentos em 3 colunas iguais (cada um com a sua prévia), já a partir de 1280.
      const config = await caixa(cartaoDe(page, 'Lembretes por e-mail'));
      expect(Math.abs((await caixa(cartaoDe(page, 'Quem recebe e por onde'))).width - config.width)).toBeLessThan(2);
      const [antes, noDia, depois] = await Promise.all(['ANTES', 'NO_DIA', 'DEPOIS'].map((t) => caixa(page.getByTestId(`momento-${t}`))));
      expect(Math.abs(noDia.y - antes.y)).toBeLessThan(2);
      expect(Math.abs(depois.y - antes.y)).toBeLessThan(2);
      expect(Math.abs(depois.width - antes.width)).toBeLessThan(2);
      expect(depois.x).toBeGreaterThan(noDia.x + noDia.width);
    }).toPass({ timeout: 10_000 });
    await semRolagemHorizontal(page);
    // O fluxo não muda: desligar um envio mostra o rodapé e Salvar manda o PUT.
    await page.getByRole('switch', { name: 'Depois do vencimento', exact: true }).click();
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Lembretes salvos.')).toBeVisible();
    expect(pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/financeiro/lembretes')?.corpo).toMatchObject({ ligado: true, diasDepois: 0 });
    expect(errosDaPagina).toEqual([]);
  });

  test(`Recebimento em ${largura}: ${AO_LADO(largura) ? 'formas | integrações | "O que o aluno vê" lado a lado' : 'uma coluna, a prévia por último'}`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, largura, '/treinador/configuracoes/financeiro-recebimento');
    await expect(page.getByRole('heading', { name: 'Formas de recebimento', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'O que o aluno vê', exact: true })).toBeVisible();
    await expect(async () => {
      const formas = await caixa(cartaoDe(page, 'Formas de recebimento'));
      const previa = await caixa(cartaoDe(page, 'O que o aluno vê'));
      if (!AO_LADO(largura)) {
        expect(previa.y).toBeGreaterThan(formas.y + formas.height - 1);
        expect(Math.abs(previa.x - formas.x)).toBeLessThan(2);
      } else {
        expect(Math.abs(formas.width - LARGURA_COLUNA_DAS_FORMAS)).toBeLessThan(2);
        expect(Math.abs(previa.width - LARGURA_COLUNA_DA_PREVIA)).toBeLessThan(2);
        expect(Math.abs(previa.y - formas.y)).toBeLessThan(2);
        // As integrações no meio, entre as formas e a prévia, sem invadir o vão de nenhuma das duas.
        for (const titulo of ['Recebimento online pela InfinitePay', 'Assinaturas pela Kiwify']) {
          const c = await caixa(cartaoDe(page, titulo));
          expect(c.x).toBeGreaterThanOrEqual(formas.x + formas.width + VAO_DO_RECEBIMENTO - 1);
          expect(c.x + c.width).toBeLessThanOrEqual(previa.x - VAO_DO_RECEBIMENTO + 1);
          expect(c.width).toBeGreaterThan(360);
        }
      }
    }).toPass({ timeout: 10_000 });
    await semRolagemHorizontal(page);
    expect(errosDaPagina).toEqual([]);
  });
}
