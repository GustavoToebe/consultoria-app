import { expect, test, type Page } from '@playwright/test';

import type { ConsultoriaResponse, EuResponse } from '../src/api/tipos';
import { erroApi, json, MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Editor dos PDFs (`/treinador/documentos/personalizar`; D-F1 a D-F8 de `docs/planos/documentos-pdf-motor.md` e 3.2 de
 * `docs/planos/orientacoes-de-design-26-11.md`): arranjo pela área de conteúdo (o menu do app continua à vista; 27/11:
 * empilhado de 1024 a 1279, painel de 420 com a prévia no resto a partir de 1280; 28/11: quantas prévias vem da largura da
 * área de prévia, `previasDaLargura`: uma abaixo de 1500, duas até 2400 e três a partir dela, cada uma com a escolha entre os
 * seis documentos desde 22/12), rodapé e seções de cada documento (22/12), "Modelo" aberto na chegada, prévia ao vivo sem gravar, um estado só na barra, trocar e restaurar com "Desfazer" no aviso, "Salvar" com a
 * versão, 409 com "Recarregar" e a guarda "Sair sem salvar?". API falsa própria, só dados fictícios. Com `E2E_CAPTURAS`,
 * grava as capturas da matriz.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const ADMIN: Partial<EuResponse> = { permissoes: [...PERMISSOES_TREINADOR, 'MARCA_ALTERAR'], perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true } };
const CONSULTORIA: ConsultoriaResponse = { marca: { ...MARCA, temaPdf: 'CLASSICO', opcoesPdf: {} }, versao: 3, diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR' };
type Tema = 'CLARO' | 'ESCURO' | 'AREIA';

/** A consultoria falsa grava modelo e opções e sobe a versão; o `GET` seguinte já devolve o gravado. */
function consultoriaGravavel(): RespostasApi {
  let atual = CONSULTORIA;
  return {
    'GET /consultoria': (_p, route) => json(route, atual),
    'PUT /consultoria/documentos-pdf': (p, route) => {
      const corpo = p.corpo as { modelo: string; opcoes: ConsultoriaResponse['marca']['opcoesPdf'] };
      atual = { ...atual, versao: atual.versao + 1, marca: { ...atual.marca, temaPdf: corpo.modelo, opcoesPdf: corpo.opcoes } };
      return json(route, atual);
    },
  };
}

async function abrir(page: Page, largura: number, opcoes: { tema?: Tema; minimizado?: boolean; busca?: string; extra?: RespostasApi; altura?: number } = {}) {
  await page.setViewportSize({ width: largura, height: opcoes.altura ?? (largura < 768 ? 844 : 720) });
  await page.addInitScript(([id, tema, minimizado]) => {
    if (tema) localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema }));
    if (minimizado) localStorage.setItem('menu-lateral-recolhido', '1');
  }, [TREINADOR.id, opcoes.tema ?? '', opcoes.minimizado ? '1' : ''] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, ADMIN)),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...consultoriaGravavel(),
    ...opcoes.extra,
  });
  await page.goto(`/treinador/documentos/personalizar${opcoes.busca ?? ''}`);
  // Com o painel de confirmação aberto (celular com `?modelo`), o resto da tela sai da árvore de acessibilidade.
  await expect(page.getByRole('heading', { level: 1, name: 'Personalizar documentos' }).or(page.getByRole('alertdialog'))).toBeVisible();
  return api;
}

// `.first()`: com várias prévias lado a lado há várias folhas; a primeira é a da esquerda (Treino, até alguém trocar).
const folha = (page: Page) => page.getByRole('img', { name: /^Prévia do PDF d/ }).first();
const previa = (page: Page) => page.getByTestId('previa-pdf').first();
const aviso = (page: Page) => page.getByRole('alert');
const painel = (page: Page) => page.getByTestId('painel-de-opcoes');
const grupo = (page: Page, nome: string) => page.getByRole('button', { name: new RegExp(`^${nome}, (aberto|recolhido)$`) });
const fundoDoTh = (page: Page) => previa(page).locator('th').first().evaluate((th) => getComputedStyle(th).backgroundColor);
const escritas = <P extends { metodo: string; caminho: string }>(pedidos: P[]) => pedidos.filter((p) => p.metodo !== 'GET' && p.caminho !== '/auth/refresh');
const largura = async (page: Page, alvo: ReturnType<typeof folha>) => Math.round((await caixaParada(alvo))?.width ?? 0);
/** A escolha do documento de uma coluna (uma prévia: "Documento da prévia: Treino…"; várias: "Documento da prévia 1 de 2: …"). */
const seletor = (page: Page, nome = /^Documento da prévia/) => page.getByRole('button', { name: nome });
const mostra = (nome: string) => new RegExp(`: ${nome}\\. Escolher\\.$`);
async function escolherDocumento(page: Page, nome: string, qual = seletor(page).first()) {
  await qual.click();
  await page.getByRole('option', { name: nome, exact: true }).click();
}
/** A folha ajustada ocupa a coluna menos o respiro da mesa (16 de cada lado, 09/12), até o teto de 993; entre duas colunas, o vão de 32. */
const RESPIRO = 16;
/**
 * O painel de opções (08/12, `colunasDoEditorDoPdf`): 420 enquanto as folhas ainda crescem; com elas no teto de 993, o painel
 * fica com o que a área de prévia não consegue ocupar (o conteúdo menos o vão de 32 e as colunas, folha e mesa, com o vão de 32 entre elas).
 */
const painelEsperado = (conteudo: number, previas: number) => Math.max(420, conteudo - 32 - previas * (993 + 2 * RESPIRO) - (previas - 1) * 32);

async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/documentos-editor-${nome}.png` });
}

async function semRolagemLateral(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

test('(390) celular: confirma o modelo escolhido na galeria, grava sem opções e volta aos modelos', async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrir(page, 390, { busca: '?modelo=ELEGANTE' });
  const dialogo = page.getByRole('alertdialog', { name: 'Usar o modelo Elegante?' });
  await expect(dialogo).toBeVisible();
  // O `?modelo` é consumido na chegada: o voltar não reabre a escolha.
  await expect(page).toHaveURL(/\/treinador\/documentos\/personalizar$/);
  await expect(page.getByText('Personalize numa tela maior')).toBeVisible();
  await expect(previa(page)).toHaveCount(0);
  await capturar(page, '390-confirmar');
  await dialogo.getByRole('button', { name: 'Usar este modelo' }).click();
  await expect(page.getByText('Documentos salvos no modelo Elegante.', { exact: false })).toBeVisible();
  expect(escritas(pedidos)).toEqual([{ metodo: 'PUT', caminho: '/consultoria/documentos-pdf', busca: expect.anything(), corpo: { modelo: 'ELEGANTE', opcoes: {}, versao: 3 } }]);
  await expect(page).toHaveURL(/\/treinador\/documentos$/);
  expect(errosDaPagina).toEqual([]);
});

for (const minimizado of [false, true]) {
  test(`(1024, menu ${minimizado ? 'minimizado' : 'aberto'}) a área fica abaixo de 1024: só "Personalize numa tela maior"`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, 1024, { minimizado });
    await expect(page.getByText('Personalize numa tela maior')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver os modelos' })).toBeVisible();
    await expect(previa(page)).toHaveCount(0);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await semRolagemLateral(page);
    await capturar(page, `1024-${minimizado ? 'minimizado' : 'aberto'}`);
    expect(errosDaPagina).toEqual([]);
  });
}

test('(1200, menu minimizado) janela abaixo de 1280 com área de 1024 ou mais: opções em cima e prévia embaixo, na largura toda', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1200, { minimizado: true });
  await expect(previa(page)).toContainText('Aluno de Exemplo');
  // O painel tem a largura do conteúdo (a da barra) e a prévia começa embaixo dele; a folha amplia até o teto de 125% (sem o zoom).
  const conteudo = await largura(page, page.getByRole('toolbar', { name: 'Ações do editor' }));
  expect(await largura(page, painel(page))).toBe(conteudo);
  const caixaDoPainel = await caixaParada(painel(page));
  const caixaDaFolha = await caixaParada(folha(page));
  expect(caixaDaFolha?.y ?? 0).toBeGreaterThan((caixaDoPainel?.y ?? 0) + (caixaDoPainel?.height ?? 0));
  expect(await largura(page, folha(page))).toBe(Math.min(conteudo - 2 * RESPIRO, 993));
  await expect(page.getByRole('radio', { name: 'Ajustar' })).toHaveCount(0);
  // Uma prévia (a área fica abaixo de 1500), com Treino escolhido.
  await expect(page.getByRole('img', { name: /^Prévia do PDF d/ })).toHaveCount(1);
  await expect(seletor(page)).toHaveAccessibleName(mostra('Treino'));
  // Painel acima da prévia (~1080 px): "Modelo" chega aberto, com os seis modelos numa linha só.
  await expect(grupo(page, 'Modelo')).toHaveAccessibleName('Modelo, aberto');
  const modelos = painel(page).getByRole('radiogroup', { name: 'Modelo' }).getByRole('radio');
  const caixas = await Promise.all([0, 5].map((i) => caixaParada(modelos.nth(i))));
  expect(Math.round(caixas[0]?.y ?? 0)).toBe(Math.round(caixas[1]?.y ?? 1));
  await semRolagemLateral(page);
  await capturar(page, '1200-empilhado');
  expect(errosDaPagina).toEqual([]);
});

for (const tema of ['ESCURO', 'CLARO'] as const) {
  test(`(1280, ${tema.toLowerCase()}) janela de 1280: painel de 420 ao lado e folha ajustada; a opção muda a prévia ao vivo, sem gravar, e o Salvar grava`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, 1280, { tema });
    await expect(previa(page)).toContainText('Aluno de Exemplo');
    // A janela decide as colunas (a área é ~1040): painel de 420 e a folha ajustada abaixo da A4, com o controle de zoom.
    expect(await largura(page, painel(page))).toBe(420);
    const ajustada = await largura(page, folha(page));
    expect(ajustada).toBeGreaterThan(476);
    expect(ajustada).toBeLessThan(794);
    await expect(page.getByRole('radio', { name: 'Ajustar' })).toHaveAttribute('aria-checked', 'true');
    // O papel (o `.previa-pdf` da instância, `cssDaPrevia`) é branco em qualquer tema.
    expect(await previa(page).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 255, 255)');
    await expect(page.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Restaurar o modelo' })).toBeDisabled();
    await expect(page.getByText('Clássico · Sem alterações')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    // "Modelo" chega aberto com as miniaturas; os outros grupos, recolhidos com o resumo.
    await expect(grupo(page, 'Modelo')).toHaveAccessibleName('Modelo, aberto');
    await expect(painel(page).getByRole('radiogroup', { name: 'Modelo' }).getByRole('radio')).toHaveCount(6);
    for (const g of ['Cores', 'Texto', 'Cabeçalho', 'Tabelas', 'Rodapé', 'Treino', 'Dieta', 'Mobilidade', 'Lista de compras', 'Relatório de cargas', 'Avaliação física']) await expect(grupo(page, g)).toHaveAccessibleName(`${g}, recolhido`);
    // A frase dos dados de exemplo aparece uma vez só, no topo das prévias; sem abas.
    await expect(page.getByText('Dados de exemplo, nenhum é real.', { exact: false })).toHaveCount(1);
    await expect(page.getByRole('tab')).toHaveCount(0);
    await capturar(page, `1280-${tema.toLowerCase()}`);

    await grupo(page, 'Cores').click();
    await expect(painel(page).getByText('Cor da marca', { exact: true }).first()).toBeVisible();
    expect(await fundoDoTh(page)).toBe('rgb(185, 28, 28)');
    await painel(page).getByRole('radio', { name: 'Azul' }).click();
    await expect.poll(() => fundoDoTh(page)).toBe('rgb(37, 99, 235)');
    await expect(page.getByText('Destaque: Azul')).toBeVisible();
    await expect(page.getByText('Alterações não salvas')).toBeVisible();
    await expect(page.getByText('Clássico · 1 opção mudada')).toBeVisible();
    await expect(page.getByText('Em uso nos PDFs')).toHaveCount(0);
    expect(escritas(pedidos)).toEqual([]);
    await capturar(page, `1280-${tema.toLowerCase()}-cores`);

    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Documentos salvos no modelo Clássico.', { exact: false })).toBeVisible();
    expect(escritas(pedidos)).toEqual([{ metodo: 'PUT', caminho: '/consultoria/documentos-pdf', busca: expect.anything(), corpo: { modelo: 'CLASSICO', opcoes: { cores: { destaque: 'AZUL' } }, versao: 3 } }]);
    await expect(page.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await expect(page.getByText('Em uso nos PDFs')).toBeVisible();
    await expect(page.getByText('Alterações não salvas')).toHaveCount(0);
    await semRolagemLateral(page);
    expect(errosDaPagina).toEqual([]);
  });
}

/**
 * Janela → quantas prévias (pela área delas, com o menu aberto): 1440, 1536 e 1920 ficam abaixo de 1500 (uma; em 1440 a
 * folha fica menor que a A4 e o zoom aparece; em 1536 também, desde a mesa de 09/12: a coluna tem 812 e a folha, 780) e 2560 passa de 1500 (duas,
 * cada uma com a sua escolha de documento). A folha é a coluna menos a mesa, até o teto de 125% (993); com a folha no teto (1920), o painel fica
 * com a sobra.
 */
const MATRIZ: { janela: number; previas: 1 | 2; zoom: boolean; tema: Tema; nome: string }[] = [
  { janela: 1440, previas: 1, zoom: true, tema: 'CLARO', nome: '1440' },
  { janela: 1536, previas: 1, zoom: true, tema: 'CLARO', nome: '1536' },
  { janela: 1920, previas: 1, zoom: false, tema: 'ESCURO', nome: '1920-escuro' },
  { janela: 1920, previas: 1, zoom: false, tema: 'CLARO', nome: '1920-claro' },
  { janela: 1920, previas: 1, zoom: false, tema: 'AREIA', nome: '1920-areia' },
  { janela: 2560, previas: 2, zoom: false, tema: 'CLARO', nome: '2560' },
];

for (const m of MATRIZ) {
  test(`(${m.nome}) painel à esquerda e ${m.previas === 1 ? 'uma prévia' : 'duas prévias'} no resto, sem sobra`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, m.janela, { tema: m.tema });
    await expect(previa(page)).toContainText('Aluno de Exemplo');
    const conteudo = await largura(page, page.getByRole('toolbar', { name: 'Ações do editor' }));
    expect(Math.abs(await largura(page, painel(page)) - painelEsperado(conteudo, m.previas))).toBeLessThanOrEqual(1);
    const regioes = page.getByRole('region', { name: /^Prévia (do|da) / });
    await expect(regioes).toHaveCount(m.previas);
    await expect(seletor(page)).toHaveCount(m.previas);
    // Cada folha ocupa a sua coluna menos o respiro, até o teto.
    for (let i = 0; i < m.previas; i++) {
      const coluna = await largura(page, regioes.nth(i));
      expect(await largura(page, regioes.nth(i).getByRole('img', { name: /^Prévia do PDF d/ }))).toBe(Math.min(coluna - 2 * RESPIRO, 993));
    }
    await expect(page.getByRole('radio', { name: 'Ajustar' })).toHaveCount(m.zoom ? m.previas : 0);
    // As colunas (com a mesa) vão do vão do painel até a borda do conteúdo (a da barra): sem faixa vazia à direita.
    const ultima = await caixaParada(regioes.last());
    const barra = await caixaParada(page.getByRole('toolbar', { name: 'Ações do editor' }));
    expect(Math.abs(((ultima?.x ?? 0) + (ultima?.width ?? 0)) - ((barra?.x ?? 0) + (barra?.width ?? 0)))).toBeLessThanOrEqual(1);
    expect(await previa(page).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 255, 255)');
    await expect(page.getByText('Dados de exemplo, nenhum é real.', { exact: false })).toHaveCount(1);
    await grupo(page, 'Cabeçalho').click();
    await expect(page.getByText('Faixa cheia · logo à esquerda · média')).toBeVisible();
    if (m.previas === 1) {
      await escolherDocumento(page, 'Dieta');
      await expect(previa(page)).toContainText('Sugestão de plano alimentar');
      await expect(page.getByRole('region', { name: 'Prévia da dieta' })).toBeVisible();
    } else {
      // Padrão: Treino à esquerda e Dieta à direita; as folhas começam na mesma linha.
      const esquerda = seletor(page, /^Documento da prévia 1 de 2/);
      const direita = seletor(page, /^Documento da prévia 2 de 2/);
      await expect(esquerda).toHaveAccessibleName(mostra('Treino'));
      await expect(direita).toHaveAccessibleName(mostra('Dieta'));
      const folhas = page.getByRole('img', { name: /^Prévia do PDF d/ });
      const [y0, y1] = await Promise.all([caixaParada(folhas.nth(0)), caixaParada(folhas.nth(1))]);
      expect(Math.abs((y0?.y ?? 0) - (y1?.y ?? 99))).toBeLessThanOrEqual(1);
      // Escolher à esquerda o que a direita mostra troca os dois: nunca o mesmo documento nos dois lados.
      await escolherDocumento(page, 'Dieta', esquerda);
      await expect(esquerda).toHaveAccessibleName(mostra('Dieta'));
      await expect(direita).toHaveAccessibleName(mostra('Treino'));
      await expect(regioes.nth(0)).toHaveAccessibleName('Prévia da dieta');
      await expect(regioes.nth(1)).toHaveAccessibleName('Prévia do treino');
      // Pelo teclado: Enter abre, as setas andam e Enter escolhe (Mobilidade à direita, sem conflito: só ela muda).
      await direita.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('option', { name: 'Treino', exact: true })).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect(direita).toHaveAccessibleName(mostra('Mobilidade'));
      await expect(page.getByRole('region', { name: 'Prévia da mobilidade' }).getByTestId('previa-pdf')).toContainText('Gato-camelo');
      await expect(esquerda).toHaveAccessibleName(mostra('Dieta'));
    }
    await semRolagemLateral(page);
    await capturar(page, m.nome);
    expect(errosDaPagina).toEqual([]);
  });
}

test('(1920) o painel fica fixo ao rolar e a opção muda a prévia sem mexer na rolagem', async ({ page }) => {
  await abrir(page, 1920, { altura: 1080 });
  await expect(previa(page)).toContainText('Aluno de Exemplo');
  // A rolagem da página é a do `ScrollView` do editor: marca o ancestral da folha que rola, para ler e mexer nele.
  await previa(page).evaluate((el) => {
    let no: Element | null = el;
    while (no && !(/(auto|scroll)/.test(getComputedStyle(no).overflowY) && no.scrollHeight > no.clientHeight)) no = no.parentElement;
    no?.setAttribute('data-rolagem-do-teste', '');
  });
  const rolagem = page.locator('[data-rolagem-do-teste]');
  const topo = () => rolagem.evaluate((no) => no.scrollTop);
  await rolagem.evaluate((no) => { no.scrollTop = 900; });
  const antes = await topo();
  expect(antes).toBeGreaterThan(800);
  // Grudado abaixo da barra: o painel continua à vista depois de rolar 900 px.
  const caixa = await caixaParada(painel(page));
  expect(caixa?.y ?? -1).toBeGreaterThanOrEqual(0);
  expect(caixa?.y ?? 9999).toBeLessThan(300);
  await grupo(page, 'Cores').click();
  await painel(page).getByRole('radio', { name: 'Azul' }).click();
  await expect.poll(() => fundoDoTh(page)).toBe('rgb(37, 99, 235)');
  expect(await topo()).toBe(antes);
});

/** Capturas pedidas em 27/11: 1920×1080 e 3440×1440, escuro e claro, com alteração pendente e a grade de modelos aberta. */
const CAPTURAS: { janela: number; altura: number; tema: Tema }[] = [
  { janela: 1920, altura: 1080, tema: 'ESCURO' },
  { janela: 1920, altura: 1080, tema: 'CLARO' },
  { janela: 3440, altura: 1440, tema: 'ESCURO' },
  { janela: 3440, altura: 1440, tema: 'CLARO' },
];

for (const c of CAPTURAS) {
  const tres = c.janela >= 3440;
  test(`(${c.janela}x${c.altura}, ${c.tema.toLowerCase()}) grade de modelos em miniaturas, alteração pendente${tres ? ', as três prévias lado a lado' : ''}`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, c.janela, { tema: c.tema, altura: c.altura });
    await expect(previa(page)).toContainText('Aluno de Exemplo');
    const conteudo = await largura(page, page.getByRole('toolbar', { name: 'Ações do editor' }));
    // 3440: as três folhas ainda crescem e o painel tem 420; 1920: a folha para em 993 e o painel fica com a sobra (~575).
    expect(Math.abs(await largura(page, painel(page)) - painelEsperado(conteudo, tres ? 3 : 1))).toBeLessThanOrEqual(1);
    if (tres) {
      // 3440 com o menu aberto (área de prévia acima de 2400): as três, cada uma com a sua escolha.
      await expect(seletor(page)).toHaveCount(3);
      for (const [i, nome] of ['Treino', 'Dieta', 'Mobilidade'].entries()) await expect(seletor(page).nth(i)).toHaveAccessibleName(mostra(nome));
      const folhas = page.getByRole('img', { name: /^Prévia do PDF d/ });
      await expect(folhas).toHaveCount(3);
      const larguras = await Promise.all([0, 1, 2].map((i) => largura(page, folhas.nth(i))));
      expect(new Set(larguras).size).toBe(1);
      // As três folhas começam na mesma linha.
      const caixas = await Promise.all([0, 1, 2].map((i) => caixaParada(folhas.nth(i))));
      for (const caixa of caixas) expect(Math.abs((caixa?.y ?? 0) - (caixas[0]?.y ?? 99))).toBeLessThanOrEqual(1);
      await expect(page.getByRole('region', { name: 'Prévia da dieta' }).getByTestId('previa-pdf')).toContainText('Sugestão de plano alimentar');
      await expect(page.getByRole('region', { name: 'Prévia da mobilidade' }).getByTestId('previa-pdf')).toContainText('Gato-camelo');
    } else {
      await expect(seletor(page)).toHaveCount(1);
      expect(await largura(page, folha(page))).toBe(993);
    }
    // "Modelo" chega aberto: seis cartões em duas colunas no painel de 420 (3440) e em três no painel com a sobra (1920),
    // o escolhido com ✓ e borda da cor de ação.
    const modelos = painel(page).getByRole('radiogroup', { name: 'Modelo' }).getByRole('radio');
    await expect(modelos).toHaveCount(6);
    const porLinha = tres ? 2 : 3;
    const [primeiro, ultimoDaLinha, proximaLinha] = await Promise.all([0, porLinha - 1, porLinha].map((i) => caixaParada(modelos.nth(i))));
    expect(Math.round(primeiro?.y ?? 0)).toBe(Math.round(ultimoDaLinha?.y ?? 1));
    expect(proximaLinha?.y ?? 0).toBeGreaterThan(primeiro?.y ?? 0);
    await expect(modelos.nth(0)).toHaveAttribute('aria-checked', 'true');
    await painel(page).getByRole('radio', { name: /^Elegante\. / }).click();
    await expect(painel(page).getByRole('radio', { name: /^Elegante\. / })).toHaveAttribute('aria-checked', 'true');
    await expect(aviso(page)).toContainText('Modelo trocado para Elegante.');
    await expect(page.getByText('Alterações não salvas')).toBeVisible();
    await expect(page.getByText('Elegante · os PDFs ainda usam Clássico')).toBeVisible();
    await expect(page.getByText('Em uso nos PDFs')).toHaveCount(0);
    await semRolagemLateral(page);
    expect(escritas(pedidos)).toEqual([]);
    await capturar(page, `${c.janela}-${c.tema.toLowerCase()}-modelos-pendente`);
    expect(errosDaPagina).toEqual([]);
  });
}

/** Cores pintadas no desenho de um cartão (fundo e fio de baixo das Views), para conferir o destaque sem depender do pixel. */
const coresDoDesenho = (cartao: ReturnType<Page['getByRole']>) => cartao.evaluate((el) => {
  const cores = new Set<string>();
  el.querySelectorAll('div').forEach((d) => {
    const s = getComputedStyle(d);
    cores.add(s.backgroundColor);
    if (s.borderBottomStyle !== 'none' && parseFloat(s.borderBottomWidth) > 0) cores.add(s.borderBottomColor);
  });
  return [...cores];
});

for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`(1920, ${tema.toLowerCase()}) as seis miniaturas usam o destaque atual e a descrição tem uma linha`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, 1920, { tema, altura: 1080 });
    await expect(previa(page)).toContainText('Aluno de Exemplo');
    await grupo(page, 'Cores').click();
    await painel(page).getByRole('radio', { name: 'Azul' }).click();
    await expect.poll(() => fundoDoTh(page)).toBe('rgb(37, 99, 235)');
    await grupo(page, 'Modelo').click();
    const modelos = painel(page).getByRole('radiogroup', { name: 'Modelo' }).getByRole('radio');
    await expect(modelos).toHaveCount(6);
    for (let i = 0; i < 6; i++) {
      const cores = await coresDoDesenho(modelos.nth(i));
      // Azul em todos (o escolhido e os outros), e nenhum com o vermelho da marca.
      expect(cores).toContain('rgb(37, 99, 235)');
      expect(cores).not.toContain('rgb(185, 28, 28)');
      // A descrição é o último texto do cartão: uma linha só, com reticências.
      const descricao = modelos.nth(i).locator('div[dir]').last();
      const [altura, linha] = await descricao.evaluate((el) => [el.getBoundingClientRect().height, parseFloat(getComputedStyle(el).lineHeight)]);
      expect(altura).toBeLessThanOrEqual(linha + 1);
    }
    await semRolagemLateral(page);
    if (process.env.E2E_CAPTURAS) await painel(page).screenshot({ path: `${process.env.E2E_CAPTURAS}/documentos-editor-1920-${tema.toLowerCase()}-miniaturas-azul.png` });
    expect(errosDaPagina).toEqual([]);
  });
}

for (const tema of ['CLARO', 'ESCURO'] as const) {
  for (const modelo of ['CLASSICO', 'ESPORTIVO'] as const) {
    test(`(1280) prévia da mobilidade: ${modelo}, ${tema}`, async ({ page }) => {
      const { pedidos, errosDaPagina } = await abrir(page, 1280, { tema, busca: modelo === 'CLASSICO' ? '' : `?modelo=${modelo}` });
      await escolherDocumento(page, 'Mobilidade');
      await expect(previa(page)).toContainText('Aluno de Exemplo');
      await expect(previa(page)).toContainText('Gato-camelo');
      await expect(previa(page)).toContainText('Quadril e pernas');
      await expect(folha(page)).toHaveAccessibleName(/^Prévia do PDF da mobilidade/);
      await semRolagemLateral(page);
      await capturar(page, `mobilidade-1280-${tema.toLowerCase()}-${modelo.toLowerCase()}`);
      expect(escritas(pedidos)).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('(1280) ?modelo da galeria abre o modelo como rascunho; trocar e restaurar têm Desfazer, sem pergunta', async ({ page }) => {
  const { pedidos, errosDaPagina } = await abrir(page, 1280, { busca: '?modelo=ESPORTIVO' });
  await expect(page).toHaveURL(/\/treinador\/documentos\/personalizar$/);
  // Um estado só: o pendente diz o que muda em relação ao gravado, nunca "Sem alterações" nem "Em uso nos PDFs" junto.
  await expect(page.getByText('Alterações não salvas')).toBeVisible();
  await expect(page.getByText('Esportivo · os PDFs ainda usam Clássico')).toBeVisible();
  await expect(page.getByText('Em uso nos PDFs')).toHaveCount(0);
  await expect(page.getByText('Sem alterações')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Salvar' })).toBeEnabled();

  // A troca avisa no aviso (toast) com "Desfazer", sem faixa na tela ("Modelo" já chega aberto).
  await expect(painel(page).getByRole('radio', { name: /^Esportivo\. / })).toHaveAttribute('aria-checked', 'true');
  await painel(page).getByRole('radio', { name: /^Elegante\. / }).click();
  await expect(aviso(page)).toContainText('Modelo trocado para Elegante.');
  await expect(page.getByText('Elegante · os PDFs ainda usam Clássico')).toBeVisible();
  await aviso(page).getByRole('button', { name: 'Desfazer' }).click();
  await expect(painel(page).getByRole('radio', { name: /^Esportivo\. / })).toHaveAttribute('aria-checked', 'true');
  await expect(aviso(page)).toHaveCount(0);

  // Mudar uma opção abre só um grupo por vez; "Restaurar o modelo" volta aos valores dele (o foco vai ao Salvar), e o
  // Desfazer do aviso devolve a opção.
  await grupo(page, 'Tabelas').click();
  await expect(grupo(page, 'Modelo')).toHaveAccessibleName('Modelo, recolhido');
  await painel(page).getByRole('radio', { name: 'Cartões' }).click();
  await expect(page.getByText('Cartões · normal')).toBeVisible();
  await page.getByRole('button', { name: 'Restaurar o modelo' }).click();
  await expect(aviso(page)).toContainText('Estilo do modelo Esportivo restaurado.');
  await expect(page.getByRole('button', { name: 'Salvar' })).toBeFocused();
  await expect(page.getByText('Listrada · normal')).toBeVisible();
  await aviso(page).getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByText('Cartões · normal')).toBeVisible();
  expect(escritas(pedidos)).toEqual([]);
  await capturar(page, '1280-desfazer');
  expect(errosDaPagina).toEqual([]);
});

/** Contato cadastrado na Marca: o que o rodapé pode mostrar. Fictício. */
const COM_CONTATO: ConsultoriaResponse = { ...CONSULTORIA, whatsapp: '(45) 99999-8888', redesSociais: { instagram: 'https://www.instagram.com/consultoria.exemplo', tiktok: null, youtube: null, x: null, site: null } };
const linhaDaSecao = (page: Page, nome: string) => painel(page).getByRole('listitem').filter({ hasText: nome });
const nomesDasSecoes = async (page: Page) => (await painel(page).getByRole('listitem').getByRole('button', { name: /^Mover / }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')?.replace('Mover ', ''))));

for (const tema of ['CLARO', 'ESCURO', 'AREIA'] as const) {
  test(`(1280, ${tema.toLowerCase()}) seções do treino: esconder, mover e texto livre aparecem na prévia, e o Salvar grava só o que mudou`, async ({ page }) => {
    const { pedidos, errosDaPagina } = await abrir(page, 1280, { tema, altura: 1000 });
    await escolherDocumento(page, 'Dieta');
    // Abrir as seções de um documento traz a prévia dele.
    await grupo(page, 'Treino').click();
    await expect(previa(page)).toContainText('Como ler este treino');
    await expect(seletor(page)).toHaveAccessibleName(mostra('Treino'));
    // O conteúdo principal não se esconde: diz por quê, sem interruptor.
    await expect(linhaDaSecao(page, 'Sessões de treino')).toContainText('Sempre no documento');
    await expect(linhaDaSecao(page, 'Sessões de treino').getByRole('switch')).toHaveCount(0);
    await capturar(page, `1280-${tema.toLowerCase()}-secoes`);

    await painel(page).getByRole('switch', { name: 'Mostrar Como ler este treino' }).click();
    await expect(previa(page)).not.toContainText('Como ler este treino');
    await expect(linhaDaSecao(page, 'Como ler este treino')).toContainText('Não sai no PDF.');

    // Pelo ⋯ (sem arrastar) e pelo teclado na alça.
    await painel(page).getByRole('button', { name: 'Mover Instruções' }).click();
    await page.getByRole('button', { name: /^Mover para cima/ }).click();
    expect(await nomesDasSecoes(page)).toEqual(['Objetivo e orientações', 'Sessões de treino', 'Instruções', 'Como ler este treino', 'Texto livre']);
    await painel(page).getByRole('button', { name: /^Reordenar Texto livre/ }).focus();
    await page.keyboard.press('Space');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Space');
    await expect.poll(() => nomesDasSecoes(page)).toEqual(['Texto livre', 'Objetivo e orientações', 'Sessões de treino', 'Instruções', 'Como ler este treino']);

    const campo = painel(page).getByRole('textbox', { name: 'Texto livre' });
    await campo.fill('Recado **importante** <b>x</b>');
    await expect(previa(page).locator('.texto-livre')).toHaveText('Recado importante <b>x</b>');
    await expect(previa(page).locator('.texto-livre strong')).toHaveText('importante');
    await expect(painel(page).getByText('30 de 1000 caracteres.', { exact: false })).toBeVisible();
    await painel(page).getByRole('switch', { name: 'Nova página por sessão' }).click();
    await capturar(page, `1280-${tema.toLowerCase()}-secoes-mudadas`);
    expect(escritas(pedidos)).toEqual([]);

    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Em uso nos PDFs')).toBeVisible();
    expect(escritas(pedidos).map((p) => p.corpo)).toEqual([{
      modelo: 'CLASSICO', versao: 3,
      opcoes: { treino: { ordem: ['TEXTO', 'APRESENTACAO', 'SESSOES', 'INSTRUCOES', 'GLOSSARIO'], ocultas: ['GLOSSARIO'], textoLivre: 'Recado **importante** <b>x</b>', paginaPorSessao: true } },
    }]);
    // "Restaurar o modelo" é do estilo: as seções não o ligam. "Voltar ao padrão" do cartão desfaz as deste documento, com Desfazer.
    await expect(page.getByRole('button', { name: 'Restaurar o modelo' })).toBeDisabled();
    await painel(page).getByRole('button', { name: 'Voltar ao padrão' }).click();
    await expect(aviso(page)).toContainText('Seções do treino no padrão.');
    await expect(previa(page)).toContainText('Como ler este treino');
    await aviso(page).getByRole('button', { name: 'Desfazer' }).click();
    await expect(previa(page)).not.toContainText('Como ler este treino');
    await semRolagemLateral(page);
    expect(errosDaPagina).toEqual([]);
  });
}

test('(1280) rodapé: sem contato cadastrado diz que não sai e leva à Marca; com ele, sai em todos os documentos', async ({ page }) => {
  const { errosDaPagina } = await abrir(page, 1280, { altura: 900 });
  await grupo(page, 'Rodapé').click();
  await expect(painel(page).getByText('Ainda sem número cadastrado: não sai no PDF.')).toBeVisible();
  await expect(painel(page).getByRole('link', { name: 'Cadastrar WhatsApp e redes na Marca' })).toBeVisible();
  await capturar(page, '1280-rodape-sem-contato');
  await painel(page).getByRole('switch', { name: 'WhatsApp no rodapé' }).click();
  await expect(previa(page).locator('.da-consultoria')).toHaveCount(0);

  await page.unrouteAll();
  await abrir(page, 1280, { altura: 900, extra: { 'GET /consultoria': { corpo: COM_CONTATO } } });
  await grupo(page, 'Rodapé').click();
  await expect(painel(page).getByRole('link', { name: /^Cadastrar/ })).toHaveCount(0);
  await painel(page).getByRole('textbox', { name: 'Texto do rodapé' }).fill('Atendimento de segunda a sexta.');
  for (const nome of ['WhatsApp', 'Redes sociais', 'Data de emissão']) await painel(page).getByRole('switch', { name: `${nome} no rodapé` }).click();
  for (const nome of ['Treino', 'Dieta', 'Mobilidade', 'Lista de compras', 'Relatório de cargas', 'Avaliação física']) {
    if (nome !== 'Treino') await escolherDocumento(page, nome);
    const rodape = previa(page).locator('.da-consultoria');
    await expect(rodape).toContainText('Atendimento de segunda a sexta.');
    await expect(rodape).toContainText('(45) 99999-8888');
    await expect(rodape).toContainText('Instagram');
    await expect(rodape).toContainText('Emitido em');
  }
  await capturar(page, '1280-rodape-com-contato');
  await semRolagemLateral(page);
  expect(errosDaPagina).toEqual([]);
});

test('(1280) arrastar a seção pela alça muda a ordem no PDF e o aviso desfaz', async ({ page }) => {
  await abrir(page, 1280, { altura: 1000 });
  await grupo(page, 'Relatório de cargas').click();
  await expect(seletor(page)).toHaveAccessibleName(mostra('Relatório de cargas'));
  const antes = await nomesDasSecoes(page);
  expect(antes).toEqual(['Resumo', 'Cargas por exercício', 'Texto livre']);
  const alca = await caixaParada(painel(page).getByRole('button', { name: /^Reordenar Resumo/ }));
  const destino = await caixaParada(linhaDaSecao(page, 'Cargas por exercício'));
  await page.mouse.move((alca?.x ?? 0) + 8, (alca?.y ?? 0) + 20);
  await page.mouse.down();
  await page.mouse.move((alca?.x ?? 0) + 8, (destino?.y ?? 0) + (destino?.height ?? 0) * 0.8, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => nomesDasSecoes(page)).toEqual(['Cargas por exercício', 'Resumo', 'Texto livre']);
  await aviso(page).getByRole('button', { name: 'Desfazer' }).click();
  await expect.poll(() => nomesDasSecoes(page)).toEqual(antes);
});

for (const tema of ['CLARO', 'ESCURO'] as const) {
  test(`(1920, menu minimizado, ${tema.toLowerCase()}) painel em duas colunas: estilo aberto e os documentos três e três, um aberto por vez`, async ({ page }) => {
    const { errosDaPagina } = await abrir(page, 1920, { tema, minimizado: true, altura: 1080 });
    await expect(painel(page).getByRole('textbox', { name: 'Texto do rodapé' })).toBeVisible();
    await grupo(page, 'Treino').click();
    await grupo(page, 'Avaliação física').click();
    await expect(grupo(page, 'Treino')).toHaveAccessibleName('Treino, recolhido');
    await expect(previa(page)).toContainText('Comparativo');
    await semRolagemLateral(page);
    await capturar(page, `1920-duas-colunas-${tema.toLowerCase()}`);
    if (process.env.E2E_CAPTURAS) {
      await painel(page).evaluate((el) => { const no = [...el.querySelectorAll('*'), el].find((n) => n.scrollHeight > n.clientHeight + 200 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)); no?.scrollTo(0, 9999); });
      await capturar(page, `1920-duas-colunas-${tema.toLowerCase()}-fim`);
    }
    expect(errosDaPagina).toEqual([]);
  });
}

test('(390) trocar de modelo no celular mantém o rodapé e as seções gravados', async ({ page }) => {
  const opcoesPdf = { cores: { destaque: 'AZUL' as const }, rodape: { emissao: true }, dieta: { ocultas: ['PESO' as const] } };
  const { pedidos } = await abrir(page, 390, { busca: '?modelo=ELEGANTE', extra: { 'GET /consultoria': { corpo: { ...CONSULTORIA, marca: { ...CONSULTORIA.marca, opcoesPdf } } } } });
  const dialogo = page.getByRole('alertdialog', { name: 'Usar o modelo Elegante?' });
  await expect(dialogo).toContainText('As mudanças de estilo do modelo atual deixam de valer; o rodapé e as seções continuam.');
  await capturar(page, '390-confirmar-com-rodape');
  await dialogo.getByRole('button', { name: 'Usar este modelo' }).click();
  await expect.poll(() => escritas(pedidos).map((p) => p.corpo)).toEqual([{ modelo: 'ELEGANTE', versao: 3, opcoes: { rodape: opcoesPdf.rodape, dieta: opcoesPdf.dieta } }]);
});

test('(1280) 409 ao salvar: painel com "Recarregar", que relê a consultoria e descarta o rascunho', async ({ page }) => {
  const { pedidos } = await abrir(page, 1280, { extra: { 'PUT /consultoria/documentos-pdf': erroApi(409, 'Conflito.', 'CONFLITO_EDICAO') } });
  await grupo(page, 'Texto').click();
  await painel(page).getByRole('radio', { name: 'Serifada' }).click();
  await page.getByRole('button', { name: 'Salvar' }).click();
  const dialogo = page.getByRole('alertdialog', { name: 'Os documentos foram alterados em outro lugar' });
  await expect(dialogo).toBeVisible();
  await capturar(page, '1280-409');
  const leituras = pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/consultoria').length;
  await dialogo.getByRole('button', { name: 'Recarregar' }).click();
  await expect.poll(() => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === '/consultoria').length).toBe(leituras + 1);
  await expect(page.getByText('Clássico · Sem alterações')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salvar' })).toBeDisabled();
});

test('(1280) 422 ao salvar: a mensagem do campo aparece na barra', async ({ page }) => {
  await abrir(page, 1280, { extra: { 'PUT /consultoria/documentos-pdf': erroApi(422, 'Dados inválidos.', 'DOCUMENTOS_PDF_INVALIDOS', [{ field: 'opcoes.tabelas.densidade', message: 'Valor não aceito.' }]) } });
  await grupo(page, 'Tabelas').click();
  await painel(page).getByRole('radio', { name: 'Espaçosa' }).click();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Tabelas: Valor não aceito.')).toBeVisible();
  await expect(page.getByText('Falha ao salvar')).toBeVisible();
});

test('(1280) guarda de saída: com alteração, sair pelo menu pergunta "Sair sem salvar?"', async ({ page }) => {
  await abrir(page, 1280);
  await grupo(page, 'Cabeçalho').click();
  await painel(page).getByRole('radio', { name: 'Linha fina' }).click();
  await page.getByRole('link', { name: 'Alunos', exact: true }).first().click();
  const dialogo = page.getByRole('alertdialog', { name: 'Sair sem salvar?' });
  await expect(dialogo).toBeVisible();
  await capturar(page, '1280-guarda');
  await dialogo.getByRole('button', { name: 'Continuar editando' }).click();
  await expect(page).toHaveURL(/\/treinador\/documentos\/personalizar$/);
  await expect(page.getByText('Clássico · 1 opção mudada')).toBeVisible();
});

test('sem acesso: perfil sem administrador não abre o editor', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MARCA_ALTERAR'], perfil: { id: 'p2', nome: 'Treinador', acessoTotal: false } })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
  });
  await page.goto('/treinador/documentos/personalizar');
  await expect(page.getByRole('heading', { level: 1, name: 'Sem acesso a esta tela' })).toBeVisible();
  await expect(previa(page)).toHaveCount(0);
});
