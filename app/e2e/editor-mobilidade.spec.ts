import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, PlanoDetalhe, Receita } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { gravarPreferencias } from './editor-questionario.dados';
import { pngDeCor } from './imagens-falsas';
import { esperarSelos } from './selosDeContagem';
import { caixaParada } from './layoutEstavel';

const totaisDaMobilidade = (alvo: Page | Locator) => alvo.getByRole('group', { name: 'Totais da mobilidade', exact: true });

/**
 * Editor de mobilidade do treinador na estrutura do editor de treino (14/12, `docs/planos/leitura-pelo-editor-e-mobilidade-14-12.md`;
 * a base da estrutura está em `mobilidade-estrutura-do-treino.spec.ts`). Aqui o que vem de antes e continua: no plano do
 * aluno, a Configuração do plano com as Orientações; no modelo, "Sobre o modelo" recolhido (Nome 1/3, Descrição 2/3 e as
 * Orientações). As seções em abas (o ⋯ move a seção, "Excluir seção" confirma com itens, Desfazer volta); os itens na lista
 * da esquerda e o item aberto no centro (o ⋯ move o item, "Excluir item"), com o vídeo vazio, "Vídeo adicionado" (Trocar)
 * com a miniatura ao lado, que abre o vídeo, ou o erro em vermelho, que trava o salvar; a Observação (opcional, até 300, com
 * a contagem) vai aparada para a API e o aluno a lê abaixo da prescrição ("Como o aluno vê"). Dados fictícios.
 */

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000m1';
const MOB_ID = 'p0000000-0000-4000-8000-0000000000m1';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000000m2';
/** Id de 11 caracteres, como os do YouTube: com outro tamanho o app não reconhece o id e não monta a miniatura. */
const VIDEO = 'https://youtu.be/exemploFict';
/** A miniatura do YouTube (`i.ytimg.com`), servida aqui (cinza neutro, como uma foto qualquer): o teste não sai para a internet. */
const MINIATURA = pngDeCor(16, [150, 150, 150]);
const servirMiniatura = (page: Page, carrega = true) => page.route(/i\.ytimg\.com/, (r) => (carrega
  ? r.fulfill({ status: 200, contentType: 'image/png', body: MINIATURA })
  : r.fulfill({ status: 404, body: '' })));

const MOBILIDADE: ConteudoMobilidadeApi = {
  orientacoes: 'Antes do treino.',
  secoes: [
    { uid: 's1', titulo: 'Aquecimento', itens: [
      { uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: null },
      { uid: 'i2', nome: 'Lunge', prescricao: '2 x 20s cada lado', videoUrl: null },
    ] },
    { uid: 's2', titulo: 'Alongamento', itens: [{ uid: 'i3', nome: 'Posterior', prescricao: '30s', videoUrl: null }] },
  ],
};

/** Um item com vídeo válido, um sem vídeo e um com link inválido. */
const COM_VIDEOS: ConteudoMobilidadeApi = {
  orientacoes: 'Faça antes do treino, sem pressa, respirando fundo em cada posição.',
  secoes: [
    { uid: 's1', titulo: 'Aquecimento', itens: [
      { uid: 'i1', nome: 'Gato-vaca', prescricao: '2 x 10', videoUrl: VIDEO },
      { uid: 'i2', nome: 'Lunge', prescricao: '2 x 20s cada lado', videoUrl: null },
      { uid: 'i3', nome: 'Rotação torácica', prescricao: '2 x 8 cada lado', videoUrl: 'https://exemplo.com/video' },
    ] },
    { uid: 's2', titulo: 'Alongamento', itens: [{ uid: 'i4', nome: 'Posterior', prescricao: '30s', videoUrl: null }] },
    { uid: 's3', titulo: 'Respiração', itens: [{ uid: 'i5', nome: 'Respiração diafragmática', prescricao: '2 min', videoUrl: null }] },
  ],
};

const detalhe = (conteudo: ConteudoMobilidadeApi, publicado: boolean): PlanoDetalhe<ConteudoMobilidadeApi> => ({
  plano: {
    id: MOB_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Mobilidade de teste', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: publicado ? 1 : 0, publicadoEm: publicado ? '2026-11-01T12:00:00Z' : null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  },
  rascunho: conteudo,
  versoes: publicado ? [{ id: 'v0000000-0000-4000-8000-0000000000m1', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }] : [],
});

const MODELO: Receita = {
  id: 'r0000000-0000-4000-8000-0000000000m1', tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Mobilidade de quadril', descricao: 'Modelo fictício.',
  conteudo: { orientacoes: 'Do modelo', secoes: [{ uid: 'm1', titulo: 'Quadril', itens: [{ uid: 'm2', nome: 'Noventa-noventa', prescricao: '3 x 30s', videoUrl: null }] }] },
  ordem: 0, pastaId: null, versao: 1,
};

async function abrir(page: Page, largura: number, { escuro = false, conteudo = MOBILIDADE, publicado = false, extra = {}, permissoes = [] }:
  { escuro?: boolean; conteudo?: ConteudoMobilidadeApi; publicado?: boolean; extra?: RespostasApi; permissoes?: string[] } = {}) {
  await page.setViewportSize({ width: largura, height: 1000 });
  await gravarPreferencias(page, escuro ? 'ESCURO' : null);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', ...permissoes] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-mobilidade/${MOB_ID}`]: { corpo: detalhe(conteudo, publicado) },
    ...extra,
  });
  // Depois da API falsa: a rota registrada por último vale primeiro, e a dela aborta tudo o que sai da origem.
  await servirMiniatura(page);
  await page.goto(`/treinador/mobilidades/${MOB_ID}/editar`);
  await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: new RegExp(`(^|\\D)${conteudo.secoes.length} seç`) })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  return api;
}

/** O editor do modelo de mobilidade do Planejamento. `miniaturaCarrega: false` serve a miniatura do YouTube com 404. */
async function abrirModelo(page: Page, largura: number, { escuro = false, conteudo = COM_VIDEOS, salvar, nome = 'Rotina fictícia da manhã', miniaturaCarrega = true }:
  { escuro?: boolean; conteudo?: ConteudoMobilidadeApi; salvar?: unknown[]; nome?: string; miniaturaCarrega?: boolean } = {}) {
  await page.setViewportSize({ width: largura, height: 1000 });
  await gravarPreferencias(page, escuro ? 'ESCURO' : null);
  const modelo: Receita = { id: MODELO_ID, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome, descricao: 'Para os dias de treino de pernas.', conteudo, ordem: 0, pastaId: null, versao: 1 };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'TREINO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
    [`PUT /receitas/${MODELO_ID}`]: (p, route) => { salvar?.push(p.corpo); return json(route, { ...modelo, versao: 2 }); },
  });
  // Antes do `goto`: em duas colunas o item 1 (com vídeo) já abre no carregamento.
  await servirMiniatura(page, miniaturaCarrega);
  await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  // A linha recolhível do topo do editor (o título dela é um h2 com o botão que abre e fecha).
  await expect(page.getByRole('heading', { name: 'Sobre o modelo' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  return api;
}

/**
 * Nenhum botão ou campo passa da borda da janela (a rolagem do RN-web é de um div interno, não do documento). O que mora numa
 * faixa que rola de lado (as abas das seções no celular, `FaixaDeChips`) se alcança rolando a faixa e não conta.
 */
async function semEstouro(page: Page) {
  const fora = await page.evaluate(() => Array.from(document.querySelectorAll('button, input, textarea, [role="button"]'))
    .filter((e) => {
      const r = e.getBoundingClientRect();
      if (r.width === 0 || r.right <= window.innerWidth + 1) return false;
      for (let a = e.parentElement; a; a = a.parentElement) if (/(auto|scroll)/.test(getComputedStyle(a).overflowX) && a.scrollWidth > a.clientWidth) return false;
      return true;
    })
    .map((e) => e.getAttribute('aria-label') ?? (e.textContent ?? '').trim().slice(0, 40)));
  expect(fora).toEqual([]);
}

/** As abas das seções e a ordem delas (o nome acessível é "Título, N itens[, precisa corrigir]"). */
const abas = (page: Page) => page.getByRole('tablist', { name: 'Seções da mobilidade' }).getByRole('tab');
const aba = (page: Page, titulo: string) => page.getByRole('tab', { name: new RegExp(`^${titulo}, `) });
const ordemDasSecoes = (page: Page) => abas(page).evaluateAll((as) => as.map((a) => (a.getAttribute('aria-label') ?? '').split(', ')[0]));
const lista = (page: Page) => page.getByTestId('lista-de-itens');
const itemAberto = (page: Page) => page.getByTestId('item-aberto');
/** O botão do item `n` de `total` cujo nome começa por `nome` (na lista da esquerda, ou na pilha do celular). */
const itemDaLista = (onde: Page | Locator, n: number, total: number, nome: string) => onde.getByRole('button', { name: new RegExp(`^Item ${n} de ${total}: ${nome}`) });
/** Abre "Sobre o modelo" (a linha recolhível do topo do editor), se estiver fechada. */
async function abrirSobre(page: Page) {
  const botao = page.getByRole('button', { name: 'Sobre o modelo', exact: true });
  if ((await botao.getAttribute('aria-expanded')) !== 'true') await botao.click();
  await expect(page.getByRole('textbox', { name: 'Nome do modelo' })).toBeVisible();
}
/** O ⋯ (seção ou item) e a ação da folha que ele abre. */
async function noMenu(page: Page, botao: string, acao: string | RegExp) {
  await page.getByRole('button', { name: botao, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: typeof acao === 'string' ? new RegExp(`^${acao}`) : acao }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('seções: o ⋯ move a seção (a ordem das abas muda e ela continua escolhida); "Editar seção" renomeia (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280);
  expect(await ordemDasSecoes(page)).toEqual(['Aquecimento', 'Alongamento']);
  await expect(aba(page, 'Aquecimento')).toHaveAttribute('aria-selected', 'true');
  // Na ponta, a ação que não cabe some; o nome acessível traz o "Descer …" de antes no detalhe.
  await page.getByRole('button', { name: 'Mais ações da seção Aquecimento', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Mover para antes/ })).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Mover para depois, Descer Aquecimento uma posição.' }).click();
  await expect.poll(() => ordemDasSecoes(page)).toEqual(['Alongamento', 'Aquecimento']);
  // Soft: falha hoje (a seção escolhida sem toque é "a da posição 0" e muda ao mover; ver o relatório), sem esconder o resto.
  await expect.soft(aba(page, 'Aquecimento')).toHaveAttribute('aria-selected', 'true');
  await aba(page, 'Aquecimento').click();
  await noMenu(page, 'Mais ações da seção Aquecimento', 'Mover para antes');
  await expect.poll(() => ordemDasSecoes(page)).toEqual(['Aquecimento', 'Alongamento']);
  // "Editar seção" mostra o título num campo, e a aba acompanha.
  await page.getByRole('button', { name: 'Editar seção: Aquecimento' }).click();
  await page.getByRole('textbox', { name: 'Título da seção 1' }).fill('Aquecimento leve');
  await expect(aba(page, 'Aquecimento leve')).toBeVisible();
  await semEstouro(page);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('excluir seção: confirma com itens, sai direto vazia, e Desfazer (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280);
  await page.getByRole('button', { name: 'Excluir seção: Aquecimento' }).click();
  const painel = page.getByRole('alertdialog');
  await expect(painel.getByText('A seção e os itens dela saem do rascunho. Dá para desfazer logo depois.')).toBeVisible();
  await painel.getByRole('button', { name: 'Excluir seção' }).click();
  await expect(page.getByText('Seção “Aquecimento” removida.')).toBeVisible();
  expect(await ordemDasSecoes(page)).toEqual(['Alongamento']);
  await expect(aba(page, 'Alongamento')).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(() => ordemDasSecoes(page)).toEqual(['Aquecimento', 'Alongamento']);

  // Seção nova com um item vazio: o item sai pelo "Excluir item" e a seção, sem item (precisa corrigir), sai sem perguntar.
  await page.getByRole('button', { name: 'Adicionar seção' }).click();
  await expect(aba(page, 'Seção 3')).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Excluir item: Item 1' }).click();
  await expect(page.getByRole('tab', { name: 'Seção 3, 0 itens, precisa corrigir', exact: true })).toBeVisible();
  await expect(aba(page, 'Aquecimento')).not.toHaveAccessibleName(/precisa corrigir/);
  await page.getByRole('button', { name: 'Excluir seção: Seção 3' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)2 seç/ })).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('vídeo no item aberto: válido com a miniatura (que abre) e Trocar, vazio com o placeholder, inválido avisa e corrigir apaga (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, { conteudo: COM_VIDEOS });
  await page.context().route('https://youtu.be/**', (r) => r.fulfill({ body: '' }));
  // Em duas colunas o item 1 já está no centro: "Vídeo adicionado", a miniatura e nenhum campo de link.
  const item = itemAberto(page);
  await expect(item).toContainText('Item 1 de 3 · Aquecimento');
  await expect(item.getByText('Vídeo adicionado', { exact: true })).toHaveCount(1);
  const miniatura = item.getByTestId('miniatura-do-video');
  await expect(item.getByRole('img', { name: 'Miniatura do vídeo do item 1' })).toBeVisible();
  await expect(miniatura).toHaveAccessibleName('Abrir vídeo do item 1 (nova aba)');
  await expect(item.getByRole('textbox', { name: 'Vídeo do item 1 (link do YouTube, opcional)' })).toHaveCount(0);
  // A miniatura abre o link numa aba nova, fora do app (o popup nasce em about:blank: esperar a URL).
  const [nova] = await Promise.all([page.waitForEvent('popup'), miniatura.click()]);
  await nova.waitForURL(/youtu\.be\/exemploFict/);
  await nova.close();
  // Trocar: o campo volta com o foco e o link; sem link ou com link inválido, nenhuma miniatura; o válido a traz de volta.
  await item.getByRole('button', { name: 'Trocar vídeo do item 1' }).click();
  const campo = item.getByRole('textbox', { name: 'Vídeo do item 1 (link do YouTube, opcional)' });
  await expect(campo).toBeFocused();
  await expect(campo).toHaveValue(VIDEO);
  await campo.fill('');
  await expect(miniatura).toHaveCount(0);
  await campo.fill('https://exemplo.com/video');
  await expect(miniatura).toHaveCount(0);
  await campo.fill(VIDEO);
  await expect(miniatura).toBeVisible();
  await expect(campo).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(item.getByText('Vídeo adicionado', { exact: true })).toHaveCount(1);
  // Item sem vídeo: o placeholder; enquanto o campo tem o foco ele continua campo.
  await itemDaLista(lista(page), 2, 3, 'Lunge').click();
  const vazio = item.getByRole('textbox', { name: 'Vídeo do item 2 (link do YouTube, opcional)' });
  await expect(vazio).toHaveAttribute('placeholder', 'Cole o link do YouTube');
  await vazio.click();
  await vazio.pressSequentially('https://youtu.be/outroFicticio');
  await expect(vazio).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(item.getByText('Vídeo adicionado', { exact: true })).toHaveCount(1);
  // Link inválido: o aviso e o "Corrigir" na linha da lista; apagar o link tira os dois.
  const linha3 = itemDaLista(lista(page), 3, 3, 'Rotação torácica');
  await expect(linha3.getByText('Corrigir', { exact: true })).toBeVisible();
  await linha3.click();
  await expect(item.getByText('Link do YouTube inválido', { exact: true })).toBeVisible();
  const invalido = item.getByRole('textbox', { name: 'Vídeo do item 3 (link do YouTube, opcional)' });
  await invalido.fill('');
  await expect(item.getByText('Link do YouTube inválido', { exact: true })).toHaveCount(0);
  await expect(invalido).toHaveAttribute('aria-invalid', 'false');
  await expect(linha3.getByText('Corrigir', { exact: true })).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// D8 decidida em 19/11: link inválido é erro (vermelho, 4.5), porque trava o salvar.
for (const escuro of [false, true]) {
  test(`vídeo: link inválido em vermelho, "Link do YouTube inválido" e o placeholder sem corte nem quebra, salvar travado (1280px, ${escuro ? 'escuro' : 'claro'})`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirModelo(page, 1280, { escuro });
    const linha3 = itemDaLista(lista(page), 3, 3, 'Rotação torácica');
    await linha3.click();
    const item = itemAberto(page);
    const selo = item.getByText('Link do YouTube inválido', { exact: true });
    await expect(selo).toHaveCount(1);
    // Mesma cor do "Corrigir" da linha da lista (token `perigo`), no texto do selo e na borda do campo; o campo vai ao leitor como inválido.
    const perigo = await linha3.getByText('Corrigir', { exact: true }).evaluate((e) => getComputedStyle(e).color);
    expect(await selo.evaluate((e) => getComputedStyle(e).color)).toBe(perigo);
    const invalido = item.getByRole('textbox', { name: 'Vídeo do item 3 (link do YouTube, opcional)' });
    await expect(invalido).toHaveAttribute('aria-invalid', 'true');
    expect(await invalido.evaluate((e) => getComputedStyle(e).borderTopColor)).toBe(perigo);
    const idDoSelo = await invalido.getAttribute('aria-describedby');
    await expect(page.locator(`[id="${idDoSelo}"]`)).toHaveText('Link do YouTube inválido');
    // O selo numa linha só, sem cortar.
    const seloInteiro = await selo.evaluate((e) => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).lineHeight) * 1.5);
    expect(seloInteiro).toBe(true);
    // O placeholder cabe na caixa (o `scrollWidth` do input não mede o placeholder: mede no canvas com a fonte dele).
    await itemDaLista(lista(page), 2, 3, 'Lunge').click();
    const vazio = item.getByRole('textbox', { name: 'Vídeo do item 2 (link do YouTube, opcional)' });
    await expect(vazio).toHaveAttribute('placeholder', 'Cole o link do YouTube');
    const folga = await vazio.evaluate((e) => {
      const input = e as HTMLInputElement;
      const s = getComputedStyle(input);
      const ctx = document.createElement('canvas').getContext('2d')!;
      ctx.font = s.font;
      return input.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - ctx.measureText(input.placeholder).width;
    });
    expect(folga).toBeGreaterThanOrEqual(0);
    // Salvar travado; o motivo na dica do botão (oculto, a descrição do botão, e na dica do hover).
    const salvar = page.getByRole('button', { name: 'Salvar modelo', exact: true });
    await expect(salvar).toBeDisabled();
    const motivoDoSalvar = 'Toda seção precisa de item, todo item de nome e o vídeo precisa ser do YouTube.';
    await expect(salvar).toHaveAccessibleDescription(motivoDoSalvar);
    await salvar.hover();
    await expect(page.getByTestId('dica-do-botao')).toBeVisible();
    await expect(page.getByTestId('dica-do-botao')).toHaveText(motivoDoSalvar);
    await semEstouro(page);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('item: Observação opcional (até 300, com a contagem) no item aberto, no "Como o aluno vê" e no salvar, aparada (1280px)', async ({ page }) => {
  const pedidos: unknown[] = [];
  const { naoTratadas, errosDaPagina } = await abrirModelo(page, 1280, { conteudo: MOBILIDADE, salvar: pedidos });
  const item = itemAberto(page);
  await expect(item).toContainText('Item 1 de 2 · Aquecimento');
  const campo = item.getByRole('textbox', { name: 'Observação do item 1 (opcional)' });
  await expect(campo).toHaveValue('');
  await expect(campo).toHaveAttribute('maxlength', '300');
  await expect(item.getByText('0/300', { exact: true })).toBeVisible();
  await campo.fill('  Sem dor.  ');
  await expect(item.getByText('12/300', { exact: true })).toBeVisible();
  // Sem a 3ª coluna, "Ver como o aluno vê" (no Resumo do plano) abre o painel: a observação aparada, abaixo da prescrição.
  await page.getByRole('button', { name: 'Ver como o aluno vê' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Como o aluno vê' });
  const previa = dialogo.getByTestId('previa-da-mobilidade');
  const [prescricao, observacao] = [(await caixaParada(previa.getByText('2 x 10', { exact: true })))!, (await caixaParada(previa.getByText('Sem dor.', { exact: true })))!];
  expect(observacao.y).toBeGreaterThan(prescricao.y + prescricao.height - 1);
  await dialogo.getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(dialogo).toHaveCount(0);
  await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
  await expect(page.getByText('Modelo salvo.')).toBeVisible();
  expect(pedidos).toHaveLength(1);
  const itens = (pedidos[0] as { conteudo: ConteudoMobilidadeApi }).conteudo.secoes[0].itens;
  expect(itens[0].observacao).toBe('Sem dor.');
  expect(itens[1].observacao).toBeNull();
  await semEstouro(page);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('celular: uma seção por vez, item aberto embaixo da linha com os rótulos em cima, o ⋯ move item e seção, e Desfazer (390px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 390);
  // Nada aberto ao abrir; tocar abre o item logo embaixo da linha dele.
  await expect(itemAberto(page)).toHaveCount(0);
  await itemDaLista(page, 2, 2, 'Lunge').click();
  const item = itemAberto(page);
  await expect(item).toContainText('Item 2 de 2 · Aquecimento');
  const [linha, aberto] = [(await caixaParada(itemDaLista(page, 2, 2, 'Lunge')))!, (await caixaParada(item))!];
  expect(aberto.y).toBeGreaterThanOrEqual(linha.y + linha.height - 1);
  const [n, p] = [(await caixaParada(item.getByRole('textbox', { name: 'Nome do item 2' })))!, (await caixaParada(item.getByRole('textbox', { name: 'Prescrição do item 2' })))!];
  expect(p.y).toBeGreaterThan(n.y + n.height);
  const rotuloNome = (await caixaParada(item.getByRole('group', { name: 'Nome', exact: true }).getByText('Nome', { exact: true })))!;
  expect(rotuloNome.y + rotuloNome.height).toBeLessThanOrEqual(n.y + 1);
  await noMenu(page, 'Mais ações de Lunge', 'Mover para cima');
  await expect(itemDaLista(page, 1, 2, 'Lunge')).toBeVisible();
  // Outra seção pela aba; o item dela sai pelo "Excluir item" e o Desfazer o traz de volta.
  await aba(page, 'Alongamento').click();
  await itemDaLista(page, 1, 1, 'Posterior').click();
  await page.getByRole('button', { name: 'Excluir item: Posterior' }).click();
  await expect(page.getByText('Item “Posterior” removido.')).toBeInViewport();
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(itemDaLista(page, 1, 1, 'Posterior')).toBeVisible();
  await noMenu(page, 'Mais ações da seção Alongamento', 'Mover para antes');
  await expect.poll(() => ordemDasSecoes(page)).toEqual(['Alongamento', 'Aquecimento']);
  await page.getByRole('button', { name: 'Excluir seção: Alongamento' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir seção' }).click();
  await expect(page.getByText('Seção “Alongamento” removida.')).toBeInViewport();
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect.poll(() => ordemDasSecoes(page)).toEqual(['Alongamento', 'Aquecimento']);
  // Os totais (selos) uma vez só, no título "Seções" (15/12, pedido do Gustavo); o Resumo do plano não os repete.
  await esperarSelos(page.getByTestId('titulo-das-secoes'), ['2 seções', '3 itens']);
  await expect(totaisDaMobilidade(page)).toHaveCount(0);
  await semEstouro(page);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`plano do aluno: Configuração do plano no arranjo comum, campo até 640 px e Orientações ao lado (${largura}px)`, async ({ page }, testInfo) => {
    await abrir(page, largura);
    await expect(page.getByTestId('bloco-da-configuracao')).toHaveCount(0);
    await page.getByRole('button', { name: 'Configuração do plano, recolhido' }).click();
    const [plano, orientacoes] = [(await caixaParada(page.getByTestId('bloco-da-configuracao').first()))!, (await caixaParada(page.getByTestId('bloco-da-configuracao').last()))!];
    await page.screenshot({ path: testInfo.outputPath(`mobilidade-${largura}.png`) });
    expect((await caixaParada(page.getByRole('textbox', { name: 'Título', exact: true })))!.width).toBeLessThanOrEqual(640);
    if (largura === 390) expect(orientacoes.y).toBeGreaterThanOrEqual(plano.y + plano.height);
    else {
      expect(orientacoes.x).toBeGreaterThan(plano.x + plano.width);
      expect(Math.abs(orientacoes.y - plano.y)).toBeLessThanOrEqual(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('plano do aluno: Orientações dentro da Configuração do plano, como campo normal (sem o "Orientações ⌄")', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, { conteudo: { ...MOBILIDADE, orientacoes: 'Faça antes do treino.' } });
  await page.getByRole('button', { name: 'Configuração do plano, recolhido' }).click();
  await expect(page.getByRole('textbox', { name: 'Orientações (opcional)' })).toHaveValue('Faça antes do treino.');
  await expect(page.getByRole('button', { name: /^Orientações/ })).toHaveCount(0);
  // A prévia do plano inteiro só abre pelo "Ver como o aluno vê" (não há mais 3ª coluna de prévia).
  await expect(page.getByTestId('previa-da-mobilidade')).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('modelo: "Sobre o modelo" com Nome (1/3) e Descrição (2/3) pelo topo, Descrição de 1 a 4 linhas sem alça, Orientações de 3 a 8 na largura do cartão; salvar leva tudo', async ({ page }) => {
  const pedidos: unknown[] = [];
  const { naoTratadas, errosDaPagina } = await abrirModelo(page, 1280, { conteudo: { ...MOBILIDADE, orientacoes: null }, salvar: pedidos });
  // Recolhida, a linha diz o nome e se há orientações; aberta, os campos.
  await expect(page.getByText('Rotina fictícia da manhã · sem orientações', { exact: true })).toBeVisible();
  await abrirSobre(page);
  const campoNome = page.getByRole('textbox', { name: 'Nome do modelo' });
  const campoDescricao = page.getByRole('textbox', { name: 'Descrição (opcional)' });
  const campoOrientacoes = page.getByRole('textbox', { name: 'Orientações (opcional)' });
  await campoDescricao.fill('Curta.');
  const [nome, descricao] = [(await caixaParada(campoNome))!, (await caixaParada(campoDescricao))!];
  // Linha 1: lado a lado, alinhados pelo topo, 1/3 e 2/3, e a Descrição curta com a altura do Nome.
  expect(Math.abs(nome.y - descricao.y)).toBeLessThan(2);
  expect(nome.width / (nome.width + descricao.width)).toBeCloseTo(1 / 3, 2);
  expect(Math.abs(nome.height - descricao.height)).toBeLessThan(2);
  expect(await campoDescricao.evaluate((e) => getComputedStyle(e).resize)).toBe('none');
  // Cresce com o texto até 4 linhas e para (depois rola por dentro); encurtar volta a 1 linha.
  await campoDescricao.fill('Rotina fictícia para os dias de pernas, com quadril, tornozelo e coluna. '.repeat(2));
  const duas = (await caixaParada(campoDescricao))!.height;
  expect(duas).toBeGreaterThan(nome.height + 8);
  await campoDescricao.fill('Rotina fictícia para os dias de pernas, com quadril, tornozelo e coluna. '.repeat(4));
  const teto = (await caixaParada(campoDescricao))!.height;
  // Quatro linhas (a altura de linha do campo, mais recuo e borda) e o resto rola por dentro.
  const quatro = await campoDescricao.evaluate((e) => {
    const cs = getComputedStyle(e);
    const px = (v: string) => parseFloat(v) || 0;
    return 4 * px(cs.lineHeight) + px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.borderTopWidth) + px(cs.borderBottomWidth);
  });
  expect(teto).toBeGreaterThan(duas);
  expect(teto).toBeLessThanOrEqual(quatro + 1);
  // Seis linhas curtas: para nas quatro e o resto rola por dentro.
  await campoDescricao.fill(['Um.', 'Dois.', 'Três.', 'Quatro.', 'Cinco.', 'Seis.'].join('\n'));
  expect(Math.abs((await caixaParada(campoDescricao))!.height - quatro)).toBeLessThan(2);
  expect(await campoDescricao.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
  await campoDescricao.fill('Curta.');
  await expect.poll(async () => Math.round((await campoDescricao.boundingBox())!.height)).toBe(Math.round(nome.height));
  // Linha 2: as Orientações abaixo, um campo normal (sem o "Orientações ⌄"), na largura toda do cartão (da borda do Nome à da
  // Descrição), com a ajuda embaixo; vazias, 3 linhas; crescem com o texto até 8 e depois rolam por dentro.
  const orientacoes = (await caixaParada(campoOrientacoes))!;
  expect(orientacoes.y).toBeGreaterThan(nome.y + nome.height);
  expect(Math.abs(orientacoes.x - nome.x)).toBeLessThan(2);
  expect(Math.abs(orientacoes.x + orientacoes.width - (descricao.x + descricao.width))).toBeLessThan(2);
  const linhasDasOrientacoes = (n: number) => campoOrientacoes.evaluate((e, k) => {
    const cs = getComputedStyle(e);
    const px = (v: string) => parseFloat(v) || 0;
    return k * px(cs.lineHeight) + px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.borderTopWidth) + px(cs.borderBottomWidth);
  }, n);
  // Vazias, ao menos 3 linhas e menos de 4 (o mínimo de 3 linhas do `Campo`, 22 px por linha, passa um pouco da altura de
  // linha real do campo).
  expect(orientacoes.height).toBeGreaterThanOrEqual((await linhasDasOrientacoes(3)) - 1);
  expect(orientacoes.height).toBeLessThan(await linhasDasOrientacoes(4));
  const ajuda = (await caixaParada(page.getByText('O aluno lê antes das seções.', { exact: true })))!;
  expect(ajuda.y).toBeGreaterThanOrEqual(orientacoes.y + orientacoes.height - 1);
  await expect(page.getByRole('button', { name: /^Orientações/ })).toHaveCount(0);
  // Um cartão só: nada de cartão "Orientações" separado.
  await expect(page.getByRole('heading', { name: 'Orientações' })).toHaveCount(0);
  await campoOrientacoes.fill(Array.from({ length: 5 }, (_, i) => `Linha fictícia ${i + 1}.`).join('\n'));
  expect((await caixaParada(campoOrientacoes))!.height).toBeGreaterThan(orientacoes.height + 20);
  await campoOrientacoes.fill(Array.from({ length: 12 }, (_, i) => `Linha fictícia ${i + 1}.`).join('\n'));
  expect(Math.abs((await caixaParada(campoOrientacoes))!.height - (await linhasDasOrientacoes(8)))).toBeLessThan(2);
  expect(await campoOrientacoes.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
  await campoOrientacoes.fill('Sem pressa.');
  await page.getByRole('button', { name: 'Salvar modelo', exact: true }).click();
  await expect(page.getByText('Modelo salvo.')).toBeVisible();
  expect(pedidos).toHaveLength(1);
  expect((pedidos[0] as { conteudo: { orientacoes: string } }).conteudo.orientacoes).toBe('Sem pressa.');
  expect((pedidos[0] as { descricao: string }).descricao).toBe('Curta.');
  await semEstouro(page);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// Capturas do pedido de 19/11: seção com 3 itens (vídeo válido, vazio e link inválido) e as Orientações à vista (26/11).

test('mobilidade: Modelos usa um modelo no rascunho e o Desfazer volta ao que era', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, {
    conteudo: { ...MOBILIDADE, orientacoes: null },
    extra: { 'GET /receitas': (p, route) => json(route, p.busca.get('tipo') === 'MOBILIDADE' ? [MODELO] : []) },
  });
  await page.getByRole('button', { name: 'Modelos', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Modelos' });
  await expect(folha.getByRole('button', { name: 'Usar modelo de mobilidade' })).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Salvar como modelo de mobilidade' })).toBeVisible();
  await folha.getByRole('button', { name: 'Usar modelo de mobilidade' }).click();
  await expect(page.getByText('Mobilidade de quadril')).toBeVisible();
  await page.getByRole('button', { name: 'Usar este modelo' }).click();
  await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)1 seç/ })).toBeVisible();
  expect(await ordemDasSecoes(page)).toEqual(['Quadril']);
  await expect(aba(page, 'Quadril')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Modelo “Mobilidade de quadril” aplicado.')).toBeVisible();
  // As orientações do plano (vazias) ficam.
  await page.getByRole('button', { name: 'Configuração do plano, recolhido' }).click();
  await expect(page.getByRole('textbox', { name: 'Orientações (opcional)' })).toHaveValue('');
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)2 seç/ })).toBeVisible();
  expect(await ordemDasSecoes(page)).toEqual(['Aquecimento', 'Alongamento']);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// Correção de 30/11: miniatura do vídeo sem imagem (id que o app não lê ou miniatura que não carregou) = caixa neutra com o ▶,
// do mesmo tamanho, em vez de sumir.
test('vídeo: miniatura que não carrega vira a caixa neutra com o ▶ (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirModelo(page, 1280, { miniaturaCarrega: false });
  await expect(itemAberto(page)).toContainText('Item 1 de 3 · Aquecimento');
  const caixa = itemAberto(page).getByTestId('miniatura-do-video');
  await expect(caixa).toBeVisible();
  await expect(page.getByRole('img', { name: 'Miniatura do vídeo do item 1' })).toHaveCount(0);
  const { width, height } = (await caixaParada(caixa))!;
  expect(Math.round(width)).toBe(128);
  expect(Math.abs(height - 72)).toBeLessThan(2);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina.filter((e) => !/ytimg/.test(e))).toEqual([]);
});

test('plano do aluno em 1920: no item aberto o rótulo fica à esquerda do campo; "Como o aluno vê" acompanha a prescrição ainda não salva', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920);
  const item = itemAberto(page);
  for (const [rotulo, campo] of [['Nome', 'Nome do item 1'], ['Prescrição', 'Prescrição do item 1'], ['Vídeo', 'Vídeo do item 1 (link do YouTube, opcional)']] as const) {
    const grupo = item.getByRole('group', { name: rotulo, exact: true });
    const [r, c] = [(await caixaParada(grupo.getByText(rotulo, { exact: true })))!, (await caixaParada(item.getByRole('textbox', { name: campo })))!];
    expect(r.x + r.width).toBeLessThan(c.x);
    expect(Math.abs(r.y + r.height / 2 - (c.y + c.height / 2))).toBeLessThan(12);
  }
  // A 3ª coluna "Resumo | Como o aluno vê": o que o aluno vê, sem nada tocável, sobre o estado do editor.
  const painel = page.getByTestId('coluna-resumo-mobilidade');
  await painel.getByRole('tab', { name: 'Como o aluno vê' }).click();
  const previa = painel.getByTestId('previa-ao-vivo-da-mobilidade');
  await expect(previa.getByText('Gato-vaca', { exact: true })).toBeVisible();
  await expect(previa.getByText('2 x 10', { exact: true })).toBeVisible();
  await expect(previa.getByRole('button')).toHaveCount(0);
  await item.getByRole('textbox', { name: 'Prescrição do item 1' }).fill('3 x 12');
  await expect(previa.getByText('3 x 12', { exact: true })).toBeVisible();
  await semEstouro(page);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('modelo em 1920: "Como o aluno vê" mostra as orientações do modelo e acompanha a edição', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirModelo(page, 1920);
  const painel = page.getByTestId('coluna-resumo-mobilidade');
  await painel.getByRole('tab', { name: 'Como o aluno vê' }).click();
  const previa = painel.getByTestId('previa-ao-vivo-da-mobilidade');
  // As orientações montam duas cópias invisíveis para medir (aluno/PecasDaMobilidade) e as tiram em seguida: enquanto existem,
  // o texto aparece três vezes e o `getByText` estrito falha. Espera a medida acabar; a conferência é a mesma.
  await expect(previa.getByTestId('orientacoes-medida-inteira')).toHaveCount(0);
  await expect(previa.getByText('Faça antes do treino, sem pressa, respirando fundo em cada posição.')).toBeVisible();
  // O link inválido não vira "Ver vídeo" (como na publicação): só o do item 1.
  await expect(previa.getByText('Ver vídeo')).toHaveCount(1);
  await abrirSobre(page);
  await page.getByRole('textbox', { name: 'Orientações (opcional)' }).fill('Novas orientações fictícias.');
  await expect(previa.getByTestId('orientacoes-medida-inteira')).toHaveCount(0);
  await expect(previa.getByText('Novas orientações fictícias.')).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('modelo sem nome: "Sobre o modelo" abre sozinho com o erro no Nome e o Salvar travado, que voltam com o nome', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirModelo(page, 1920, { nome: '' });
  await expect(page.getByRole('button', { name: 'Sobre o modelo', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Informe o nome do modelo.', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  const salvar = page.getByRole('button', { name: 'Salvar modelo', exact: true });
  await expect(salvar).toBeDisabled();
  await expect(salvar).toHaveAccessibleDescription('Informe o nome do modelo.');
  await page.getByRole('textbox', { name: 'Nome do modelo' }).fill('Rotina fictícia');
  await expect(page.getByText('Informe o nome do modelo.', { exact: true }).filter({ visible: true })).toHaveCount(0);
  // Sobra o link inválido do item 3 (o conteúdo), que continua travando.
  await expect(salvar).toHaveAccessibleDescription('Toda seção precisa de item, todo item de nome e o vídeo precisa ser do YouTube.');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('modelo no celular (390): "Sobre o modelo" acima das seções, Nome e Descrição empilhados', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirModelo(page, 390);
  await abrirSobre(page);
  const [orientacoes, secoes] = [(await caixaParada(page.getByRole('textbox', { name: 'Orientações (opcional)' })))!, (await caixaParada(page.getByTestId('titulo-das-secoes')))!];
  expect(orientacoes.y + orientacoes.height).toBeLessThan(secoes.y);
  // Estreito, Nome e Descrição empilhados, cada um na largura do cartão.
  const [nome, descricao] = [(await caixaParada(page.getByRole('textbox', { name: 'Nome do modelo' })))!, (await caixaParada(page.getByRole('textbox', { name: 'Descrição (opcional)' })))!];
  expect(descricao.y).toBeGreaterThan(nome.y + nome.height);
  expect(Math.abs(nome.width - descricao.width)).toBeLessThan(2);
  await semEstouro(page);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// C61: "Adicionar seção" leva a tela até a seção nova.
for (const [largura, altura] of [[390, 844], [1280, 720]] as const) {
  test(`adicionar seção: a seção nova fica à vista, com o título em edição (${largura}×${altura})`, async ({ page }) => {
    const itens = (n: number) => Array.from({ length: 4 }, (_, i) => ({ uid: `i${n}${i}`, nome: `Item fictício ${n}.${i}`, prescricao: '2 x 10', videoUrl: null }));
    const conteudo: ConteudoMobilidadeApi = { orientacoes: 'Antes do treino.', secoes: [1, 2, 3].map((n) => ({ uid: `s${n}`, titulo: `Seção fictícia ${n}`, itens: itens(n) })) };
    const { errosDaPagina } = await abrir(page, largura, { conteudo });
    await page.setViewportSize({ width: largura, height: altura });
    const adicionar = page.getByRole('button', { name: 'Adicionar seção' });
    // Mouse na posição, sem o auto-rolar do `click()` (que centralizaria o botão e esconderia o defeito).
    await adicionar.evaluate((el) => el.scrollIntoView({ block: 'end' }));
    const ponto = (await caixaParada(adicionar))!;
    await page.mouse.click(ponto.x + ponto.width / 2, ponto.y + ponto.height / 2);
    await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)4 seç/ })).toBeVisible();
    await expect(aba(page, 'Seção 4')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('textbox', { name: 'Título da seção 4' })).toBeInViewport();
    expect(errosDaPagina).toEqual([]);
  });
}

/** A rota de salvar o plano como modelo não leva a coleção (D10): ela entra em seguida, e a falha só dela não perde o modelo. */
for (const falha of [false, true]) {
  test(`mobilidade: salvar como modelo com coleção (${falha ? 'a coleção falha' : 'as duas chamadas'})`, async ({ page }) => {
    const colecao = { id: 'c0000000-0000-4000-8000-00000000c001', nome: 'Aquecimentos', versao: 1 };
    const colecoesGravadas: unknown[] = [];
    const { naoTratadas, errosDaPagina } = await abrir(page, 390, {
      permissoes: ['MODELO_LER', 'MODELO_ALTERAR'],
      extra: {
        'GET /pastas-modelos': { corpo: [colecao] },
        'GET /receitas': { corpo: [] },
        [`POST /planos-mobilidade/${MOB_ID}/salvar-como-receita`]: { corpo: { ...MODELO, nome: 'Rotina da manhã', pastaId: null } },
        [`PUT /receitas/${MODELO.id}`]: (p, route) => {
          colecoesGravadas.push((p.corpo as { pastaId: string | null }).pastaId);
          return falha ? json(route, { status: 503, message: 'Fora do ar.', codigo: null, fieldErrors: [] }, 503) : json(route, { ...MODELO, pastaId: colecao.id });
        },
      },
    });
    await page.getByRole('button', { name: 'Modelos' }).click();
    await page.getByRole('dialog', { name: 'Modelos' }).getByRole('button', { name: 'Salvar como modelo de mobilidade' }).click();
    const folha = page.getByRole('dialog', { name: 'Salvar como modelo de mobilidade' });
    await folha.getByRole('textbox', { name: 'Nome do modelo' }).fill('Rotina da manhã');
    await folha.getByRole('button', { name: 'Coleção: Sem coleção. Escolher.', exact: true }).click();
    await page.getByRole('dialog', { name: 'Coleção do modelo' }).getByRole('option', { name: colecao.nome, exact: true }).click();
    await folha.getByRole('button', { name: 'Salvar modelo' }).click();
    await expect(page.getByText(falha
      ? 'Modelo de mobilidade salvo no Planejamento, mas sem a coleção. Escolha-a lá, em “Renomear ou mudar de coleção”.'
      : 'Modelo de mobilidade salvo no Planejamento.', { exact: true })).toBeVisible();
    await expect(folha).toHaveCount(0);
    expect(colecoesGravadas).toEqual([colecao.id]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('mobilidade: Modelos salva o rascunho como modelo de mobilidade', async ({ page }) => {
  const pedidos: unknown[] = [];
  const { naoTratadas, errosDaPagina } = await abrir(page, 390, {
    extra: {
      [`POST /planos-mobilidade/${MOB_ID}/salvar-como-receita`]: (p, route) => { pedidos.push(p.corpo); return json(route, { ...MODELO, nome: 'Rotina da manhã' }); },
    },
  });
  await page.getByRole('button', { name: 'Modelos' }).click();
  await page.getByRole('dialog', { name: 'Modelos' }).getByRole('button', { name: 'Salvar como modelo de mobilidade' }).click();
  const folha = page.getByRole('dialog', { name: 'Salvar como modelo de mobilidade' });
  await expect(folha.getByRole('button', { name: 'Salvar modelo' })).toBeDisabled();
  await folha.getByRole('textbox', { name: 'Nome do modelo' }).fill('Rotina da manhã');
  await folha.getByRole('button', { name: 'Salvar modelo' }).click();
  await expect(page.getByText('Modelo de mobilidade salvo no Planejamento.')).toBeVisible();
  expect(pedidos).toEqual([{ nome: 'Rotina da manhã', descricao: null }]);
  await expect(page.getByRole('dialog', { name: 'Salvar como modelo de mobilidade' })).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});
