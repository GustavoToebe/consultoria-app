import { expect, test, type Locator, type Page } from '@playwright/test';

import type { Atualizacao, ConteudoDieta, ConteudoMobilidadeApi, ConteudoQuestionario, ItemDieta, VersaoDetalhe } from '../src/api/tipos';
import { fixarHoje, sessaoComTopSetEBackOff, sessaoDeAluno, sessaoDeAlunoComTreino } from './aluno';
import { focarPeloTecladoComAnel } from './anelDeFoco';
import { ALUNO, simularApi } from './api-falsa';
import { CODIGO, paginaPublica } from './inscricoes-falsas';

/**
 * Letra apagada no app do aluno (30/12): o que o treinador escreveu e o que o aluno precisa ler nunca é cinza nem menor que
 * 15 px. Dieta com substituições e observações, série com observação e mobilidade. Capturas só com `E2E_CAPTURAS=<pasta>`.
 * Dados fictícios; relógio em segunda, 19/10/2026.
 */
const item = (uid: string, nome: string, quantidade: number, resto: Partial<ItemDieta> = {}): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade, unidade: 'g', kcal: 190, proteina: 4, carboidrato: 40, gordura: 1, manual: true, ...resto });

const DIETA: VersaoDetalhe<ConteudoDieta> = {
  id: 'd0000000-0000-4000-8000-000000000001', planoId: 'p0000000-0000-4000-8000-000000000001', numero: 1, titulo: 'Dieta de teste',
  inicio: '2026-10-01', fim: '2026-10-31', publicadoEm: '2026-10-01T12:00:00Z',
  conteudo: {
    objetivo: null, dataInicio: null, profissional: null, aguaLitros: null, variacoes: [],
    orientacoes: [{ titulo: 'Preparo', texto: 'Pese os alimentos já cozidos.' }],
    observacoes: 'Beba água entre as refeições.\nNão pule o lanche da tarde.',
    refeicoes: [{
      uid: 'almoco', nome: 'Almoço', horario: '12:00', observacao: 'Coma a salada antes do prato principal.', modoDePreparo: 'Cozinhe o arroz por 15 minutos.\nSirva quente.',
      opcoes: [{ uid: 'a', rotulo: 'A', itens: [
        item('i1', 'Arroz fictício', 150, {
          observacao: 'Pese depois de cozido, sem óleo.',
          substitutos: [
            { alimentoId: 's1', nome: 'Macarrão fictício', quantidade: 110, unidade: 'g', kcal: 188 },
            { alimentoId: 's2', nome: 'Batata-doce fictícia cozida sem casca', quantidade: 220, unidade: 'g', kcal: 190 },
            { alimentoId: 's3', nome: 'Mandioca fictícia', quantidade: null, unidade: 'g' },
          ],
        }),
        item('i2', 'Frango fictício', 120),
      ] }],
    }],
    suplementacao: [{ uid: 'u1', nome: 'Suplemento fictício', dose: '5 g', horario: '08:00', observacao: 'Tome junto com o café da manhã.', link: null }],
    ergogenicos: [{ uid: 'e1', nome: 'Item fictício', principioAtivo: 'Princípio fictício', concentracao: '', dose: '1 cápsula', horario: '', observacao: 'Tome com água.', prescricao: '' }],
  },
};

type Tema = 'CLARO' | 'ESCURO';

async function tela(page: Page, largura: number, tema: Tema, preferencias: object = {}) {
  await page.setViewportSize({ width: largura, height: 844 });
  await page.addInitScript(([id, p]) => localStorage.setItem(`treinos:${id}:preferencias`, p as string), [ALUNO.id, JSON.stringify({ tema, ...preferencias })]);
  await fixarHoje(page);
}

async function abrirDieta(page: Page) {
  const api = await simularApi(page, {
    ...(await sessaoDeAlunoComTreino(page, null)), 'GET /aluno/dieta': { corpo: { dieta: DIETA } }, 'GET /aluno/pesos': { corpo: [] },
  });
  await page.goto('/aluno/dieta');
  await expect(page.getByText('Arroz fictício', { exact: true })).toBeVisible();
  // A fileira de dias rola até hoje depois de medir os chips: antes disso os últimos ainda estão além da borda.
  await expect(page.getByRole('radio', { name: /19\/10, hoje/ })).toBeInViewport({ ratio: 1 });
  return api;
}

async function abrirSerie(page: Page) {
  const sessoes = sessaoComTopSetEBackOff();
  const e = sessoes[0]!.exercicios[0]!;
  sessoes[0]!.observacao = 'Aqueça o quadril antes de começar.';
  e.observacao = 'Pés na largura dos ombros e joelho para fora.';
  e.series[0] = { ...e.series[0]!, alvoExtra: 'Segure 2 s embaixo' };
  const api = await simularApi(page, await sessaoDeAlunoComTreino(page, sessoes));
  await page.goto('/aluno/sessao/topo/agacho?data=2026-10-19');
  await expect(page.getByText('Série 1', { exact: true })).toBeVisible();
  return api;
}

async function capturar(page: Page, nome: string, alturaToda = false) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  await page.mouse.move(0, 0);
  if (alturaToda) await page.setViewportSize({ width: page.viewportSize()!.width, height: 2600 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${pasta}/${nome}.png` });
}

const MOBILIDADE: VersaoDetalhe<ConteudoMobilidadeApi> = {
  id: 'm0000000-0000-4000-8000-0000000000c1', planoId: 'm0000000-0000-4000-8000-0000000000c2', numero: 1, titulo: 'Mobilidade de teste',
  inicio: '2026-10-05', fim: '2026-11-01', publicadoEm: '2026-10-05T12:00:00Z',
  conteudo: {
    orientacoes: null,
    secoes: [{ uid: 'q', titulo: 'Quadril', itens: [{ uid: 'c', nome: 'Agachamento de cócoras', prescricao: '10 repetições', videoUrl: null, observacao: 'Calcanhar no chão o tempo todo.' }] }],
  },
};

/** O texto do treinador (ou o que o aluno precisa ler): 15 px ou mais na escala padrão, na cor do título da tela (a cor do texto). */
async function legivel(page: Page, alvo: Locator) {
  await expect(alvo).toBeVisible();
  const corDoTexto = await page.getByRole('heading').first().evaluate((el) => getComputedStyle(el).color);
  // A tela remonta o texto ao medir a largura: o nó que saiu da página não tem estilo (`fontSize` vazio).
  let estilo = null as { cor: string; tamanho: number } | null;
  await expect.poll(async () => {
    estilo = await alvo.evaluate((el) => (el.isConnected ? { cor: getComputedStyle(el).color, tamanho: parseFloat(getComputedStyle(el).fontSize) } : null));
    return estilo !== null;
  }).toBe(true);
  const { cor, tamanho } = estilo!;
  expect(tamanho).toBeGreaterThanOrEqual(15);
  expect(cor).toBe(corDoTexto);
}
/** Nada visível passa da borda direita da janela. */
const vazando = (page: Page) => page.evaluate(() => [...document.querySelectorAll('[data-testid="cartao"] *, [data-testid^="serie-"] *')]
  .filter((el) => { const c = el.getBoundingClientRect(); return c.width > 1 && c.height > 1 && c.right > innerWidth + 1; }).map((el) => el.textContent?.slice(0, 40)));

for (const largura of [360, 390, 1366]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;

    test(`dieta: recados e trocas legíveis, e o começo do que está recolhido à vista (${sufixo})`, async ({ page }) => {
      await tela(page, largura, tema);
      const { errosDaPagina, naoTratadas } = await abrirDieta(page);
      for (const texto of ['Coma a salada antes do prato principal.', 'Pese depois de cozido, sem óleo.', 'Tome junto com o café da manhã.', 'Tome com água.', 'Princípio fictício', 'Horário: 12:00', '08:00', 'Cozinhe o arroz por 15 minutos. Sirva quente.']) {
        await legivel(page, page.getByText(texto, { exact: true }).filter({ visible: true }).first());
      }
      // Refeição, alimento, suplemento e medicação; no computador as Observações também nascem abertas.
      expect(await page.getByText('Do seu treinador', { exact: true }).count()).toBeGreaterThanOrEqual(4);
      if (largura < 1000) {
        await expect(page.getByRole('button', { name: 'Observações, recolhido' })).toBeVisible();
        await legivel(page, page.getByText('Beba água entre as refeições. Não pule o lanche da tarde.', { exact: true }));
        const orientacao = page.getByText('Preparo: Pese os alimentos já cozidos.', { exact: true });
        await legivel(page, orientacao);
        // Tocar no texto do cartão fechado também abre.
        await orientacao.click();
        await expect(page.getByRole('button', { name: 'Orientações, expandido' })).toBeVisible();
        await page.getByRole('button', { name: 'Orientações, expandido' }).click();
      }

      const trocar = page.getByRole('button', { name: 'Pode trocar por 3 opções: Arroz fictício', exact: true });
      await expect(trocar).toHaveAttribute('aria-expanded', 'false');
      expect((await trocar.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(page.getByRole('button', { name: /^Pode trocar/ })).toHaveCount(1); // sem substituto, sem botão
      await focarPeloTecladoComAnel(page, trocar);
      await page.keyboard.press('Enter');
      await expect(trocar).toHaveAttribute('aria-expanded', 'true');
      const titulo = page.getByText('Use um deles no lugar, na quantidade indicada', { exact: true });
      await legivel(page, titulo);
      const opcoes = page.getByRole('list', { name: 'Opções para trocar Arroz fictício' }).getByRole('listitem');
      await expect(opcoes).toHaveCount(3);
      await expect(opcoes.first()).toContainText(/Macarrão fictício\s*110 g/);
      await expect(opcoes.nth(2)).toContainText('—'); // sem quantidade gravada, nunca um valor inventado
      await legivel(page, opcoes.first().getByText('Macarrão fictício', { exact: true }));
      expect((await titulo.boundingBox())!.y).toBeLessThan((await opcoes.first().boundingBox())!.y);
      expect(await vazando(page)).toEqual([]);
      await capturar(page, `depois-dieta-${sufixo}`, true);
      expect(errosDaPagina).toEqual([]);
      expect(naoTratadas).toEqual([]);
    });

    test(`série: o recado do exercício na tela e o da série aberta e fechada (${sufixo})`, async ({ page }) => {
      await tela(page, largura, tema);
      const { errosDaPagina } = await abrirSerie(page);
      await legivel(page, page.getByText('Pés na largura dos ombros e joelho para fora.', { exact: true }));
      await expect(page.getByText('Segure 2 s embaixo', { exact: true })).toBeVisible();
      expect(await vazando(page)).toEqual([]);
      await capturar(page, `depois-serie-${sufixo}`);
      // Com outra série aberta, a primeira fecha e o recado dela continua à vista.
      await page.getByRole('button', { name: /^Série 2.*abrir para registrar$/ }).click();
      await expect(page.getByRole('button', { name: /^Série 1.*abrir para registrar$/ })).toBeVisible();
      await expect(page.getByTestId(/^serie-/).first().getByText('Segure 2 s embaixo', { exact: true })).toBeVisible();
      await capturar(page, `depois-serie-fechada-${sufixo}`);
      // Tocar no recado abre a série; feita, ela fecha numa linha e o recado segue à vista.
      const primeira = page.getByTestId(/^serie-/).first();
      await primeira.getByText('Segure 2 s embaixo', { exact: true }).click();
      await expect(primeira.getByText('Do seu treinador', { exact: true })).toBeVisible();
      await primeira.getByRole('textbox').nth(0).fill('60');
      await primeira.getByRole('textbox').nth(1).fill('5');
      await primeira.getByRole('checkbox').or(primeira.getByRole('button', { name: /^Marcar série 1/ })).first().click();
      await expect(primeira.getByRole('button', { name: 'Editar série 1' })).toBeVisible();
      await legivel(page, primeira.getByText('Segure 2 s embaixo', { exact: true }));
      await capturar(page, `depois-serie-feita-${sufixo}`);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

/** A ajuda é escrita pelo treinador, no questionário do aluno e no formulário público de inscrição (as mesmas peças). */
const AJUDAS = { TELEFONE: 'Ajuda do telefone.', NUMERO: 'Ajuda do número.', TEXTO_LONGO: 'Ajuda do texto.', NOTA: 'Ajuda da nota.' } as const;
const QUESTIONARIO: ConteudoQuestionario = {
  formato: 2, instrucoes: [],
  secoes: [{ uid: 's1', titulo: 'Sua rotina', perguntas: [
    { id: 'tel', tipo: 'TELEFONE', rotulo: 'Telefone de recado', obrigatoria: false, ajuda: AJUDAS.TELEFONE },
    { id: 'num', tipo: 'NUMERO', rotulo: 'Horas de sono', obrigatoria: false, min: 0, max: 24, casas: 0, ajuda: AJUDAS.NUMERO },
    { id: 'txt', tipo: 'TEXTO_LONGO', rotulo: 'Sua rotina de treino', obrigatoria: true, ajuda: AJUDAS.TEXTO_LONGO },
    { id: 'nota', tipo: 'NOTA', rotulo: 'Disposição', obrigatoria: false, ajuda: AJUDAS.NOTA },
  ] }],
};
/** A ajuda aparece legível e o campo aponta para ela (`aria-describedby`). */
async function ajudasLegiveis(page: Page) {
  for (const texto of Object.values(AJUDAS)) await legivel(page, page.getByText(texto, { exact: true }));
  for (const [rotulo, texto] of [[/^Telefone de recado/, AJUDAS.TELEFONE], [/^Horas de sono/, AJUDAS.NUMERO], [/^Sua rotina de treino/, AJUDAS.TEXTO_LONGO]] as const) {
    await expect(page.getByRole('textbox', { name: rotulo })).toHaveAccessibleDescription(new RegExp(texto));
  }
}

for (const largura of [390, 1366]) {
  test(`questionário do aluno: a ajuda do treinador (${largura}px)`, async ({ page }) => {
    await tela(page, largura, 'CLARO');
    const aberta: Atualizacao = {
      id: null, pastaId: 'f0000000-0000-4000-8000-0000000000c1', alunoId: ALUNO.id, nomeAluno: null, dataAtualizacao: '2026-10-20', fase: 'ABERTA', diasParaData: 1, diasDeAtraso: 0,
      atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 1, questionarioVersaoId: 'q0000000-0000-4000-8000-0000000000c1', questionarioNome: null, modelo: QUESTIONARIO,
      respostas: null, enviadaEm: null, feedback: null, versao: null, resumo: { diasComTreino: 3, mediaDiasPorSemana: 1.5, pesoAnterior: 81 },
    };
    const { errosDaPagina } = await simularApi(page, { ...(await sessaoDeAlunoComTreino(page, null)), 'GET /aluno/atualizacao': { corpo: aberta } });
    await page.goto('/aluno/atualizacao');
    await ajudasLegiveis(page);
    await capturar(page, `depois-questionario-aluno-${largura}`, true);
    expect(errosDaPagina).toEqual([]);
  });

  test(`inscrição pública: a ajuda do treinador nas perguntas dele (${largura}px)`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 844 });
    const { errosDaPagina } = await simularApi(page, {
      [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica({ perguntas: { versaoId: 'v0000000-0000-4000-8000-000000000001', conteudo: QUESTIONARIO } }) },
    });
    await page.goto(`/inscricao/${CODIGO}`);
    await page.getByLabel('Nome').fill('Pessoa Fictícia');
    await page.getByLabel('WhatsApp com DDD').pressSequentially('11987654321');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('Sua rotina', { exact: true })).toBeVisible();
    await ajudasLegiveis(page);
    await capturar(page, `depois-inscricao-publica-${largura}`, true);
    expect(errosDaPagina).toEqual([]);
  });
}

test('letra extra em 360 px: dieta com a troca aberta sem vazar para o lado', async ({ page }) => {
  await tela(page, 360, 'CLARO', { tamanhoTexto: 'EXTRA' });
  await abrirDieta(page);
  await page.getByRole('button', { name: /^Pode trocar por 3 opções/ }).click();
  await expect(page.getByTestId('substitutos-do-alimento')).toBeVisible();
  expect(await vazando(page)).toEqual([]);
  await capturar(page, 'depois-dieta-360-letra-extra', true);
});

test('letra extra em 360 px: série sem vazar para o lado', async ({ page }) => {
  await tela(page, 360, 'ESCURO', { tamanhoTexto: 'EXTRA' });
  await abrirSerie(page);
  expect(await vazando(page)).toEqual([]);
  await capturar(page, 'depois-serie-360-letra-extra');
});

for (const largura of [390, 1366]) {
  test(`mobilidade: o recado do item na lista e no passo a passo (${largura}px)`, async ({ page }) => {
    await tela(page, largura, 'CLARO');
    const { errosDaPagina } = await simularApi(page, {
      ...(await sessaoDeAluno(page)), 'GET /aluno/mobilidade': { corpo: { mobilidade: MOBILIDADE } }, 'GET /aluno/mobilidade/registros': { corpo: [] },
    });
    await page.goto('/aluno/mobilidade');
    const recado = page.getByText('Calcanhar no chão o tempo todo.', { exact: true });
    await legivel(page, recado);
    await expect(page.getByText('Orientações do treinador')).toHaveCount(0); // sem texto, sem cartão
    expect(await vazando(page)).toEqual([]);
    await capturar(page, `depois-mobilidade-${largura}`);
    await page.getByRole('button', { name: 'Começar mobilidade' }).click();
    const passo = page.getByRole('dialog', { name: 'Passo a passo da mobilidade' });
    await expect(passo.getByText('Do seu treinador', { exact: true })).toBeVisible();
    await capturar(page, `depois-mobilidade-passo-${largura}`);
    expect(errosDaPagina).toEqual([]);
  });
}
