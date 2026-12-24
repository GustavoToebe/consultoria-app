import { expect, test, type Page } from '@playwright/test';

import type { FinalidadeQuestionario, QuestionarioDetalhe } from '../src/api/tipos';
import { colunasDoQuestionario } from '../src/dominio/colunasDoQuestionario';
import { json } from './api-falsa';
import { abrirEditor, ANAMNESE, ANAMNESE_ID, ATUALIZACAO_ID, INSCRICAO, INSCRICAO_ID, medirArea } from './editor-questionario.dados';
import { caixaParada } from './layoutEstavel';

/**
 * Editores de questionário (Atualização, Anamnese e Perguntas da inscrição) na tela larga, pedido do Gustavo de 07/12:
 * - 1920 e 2560 de janela: índice "Nesta página" (240) | formulário (flex 1,2) | prévia (flex 1, mínimo 420), ocupando a
 *   área toda ao lado do menu, sem teto e sem faixa à direita (regra "sem faixa vazia" de 07/12);
 * - índice e prévia parados ao rolar (a prévia com a altura da janela e rolagem própria); a barra (Publicado vN · data,
 *   Salvar rascunho e Publicar) fixa no topo, na largura do conjunto, com os botões terminando na borda da prévia;
 * - 1280 de janela (~993 de área, abaixo de 1024): o índice é a lista suspensa no topo e a prévia é a aba "Prévia";
 * - Salvar rascunho e Publicar continuam funcionando.
 * Só dados fictícios.
 */
const EDITORES = [
  { qual: 'atualizacao', id: ATUALIZACAO_ID, finalidade: 'ATUALIZACAO', titulo: 'Questionário de atualização', publicar: 'Publicar questionário', conteudo: ANAMNESE },
  { qual: 'anamnese', id: ANAMNESE_ID, finalidade: 'ANAMNESE', titulo: 'Anamnese', publicar: 'Publicar anamnese', conteudo: ANAMNESE },
  { qual: 'inscricao', id: INSCRICAO_ID, finalidade: 'INSCRICAO', titulo: 'Perguntas da inscrição', publicar: 'Publicar perguntas', conteudo: INSCRICAO },
] as const;

const indice = (page: Page) => page.getByRole('navigation', { name: 'Seções do questionário' });
const previa = (page: Page) => page.getByRole('complementary', { name: 'Prévia ao vivo' });
const barra = (page: Page) => page.locator('#barra-do-editor');

/** Resposta do `POST /questionarios/{id}/publicar`: publicado v2. */
function publicado(id: string, finalidade: FinalidadeQuestionario, rascunho: QuestionarioDetalhe['rascunho']): QuestionarioDetalhe {
  return {
    id, nome: 'Questionário fictício', descricao: null, finalidade, padrao: true, arquivado: false, versaoPublicada: 2, publicadoEm: '2026-12-07T12:00:00Z',
    alteradoDesdePublicacao: false, rascunhoAlteradoEm: '2026-12-07T12:00:00Z', uso: { alunos: 0, pastas: 0, envios: 0 }, versao: 9, rascunho,
    versoes: [{ numero: 1, publicadoEm: '2026-11-10T12:00:00Z' }, { numero: 2, publicadoEm: '2026-12-07T12:00:00Z' }],
  };
}

/** Rola a página (o ancestral rolável da barra) até `y`. */
async function rolarPagina(page: Page, y: number) {
  await page.evaluate((alvo) => {
    let el: HTMLElement | null = document.getElementById('barra-do-editor');
    while (el && !/(auto|scroll)/.test(getComputedStyle(el).overflowY)) el = el.parentElement;
    el!.scrollTop = alvo;
  }, y);
}

for (const largura of [1920, 2560]) {
  for (const e of EDITORES) {
    test(`${largura} px, ${e.qual}: índice | formulário | prévia por proporção ocupam a área toda e a barra tem os botões na borda da prévia`, async ({ page }) => {
      const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: e.qual, largura, altura: 1000 });
      await expect(page.getByRole('heading', { name: e.titulo, level: 1 })).toBeVisible();
      await expect(indice(page)).toBeVisible();
      await expect(previa(page)).toBeVisible();
      // Com a prévia ao lado não há abas nem a lista suspensa: o índice é o cartão.
      await expect(page.getByRole('tab', { name: 'Prévia' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Nesta página: / })).toHaveCount(0);
      // A barra traz a situação publicada e os dois botões.
      await expect(barra(page).getByText(/Publicado em/i)).toBeVisible();
      await expect(barra(page).getByRole('button', { name: 'Salvar rascunho' })).toBeVisible();

      await expect(async () => {
        const m = await medirArea(page);
        const i = (await indice(page).boundingBox())!;
        const editor = (await page.locator('#questionario-instrucoes').boundingBox())!;
        const p = (await previa(page).boundingBox())!;
        const b = (await barra(page).boundingBox())!;
        const publicar = (await page.getByRole('button', { name: e.publicar, exact: true }).boundingBox())!;
        // O bloco (cabeçalho e linha) mede a área e fica colado ao menu; as colunas seguem a regra pura dentro dele e o
        // preenchem até a borda direita (só a fração do `onLayout` sobra).
        const esperado = colunasDoQuestionario(m.bloco.largura, 'tres');
        expect(Math.abs(m.bloco.largura - m.area)).toBeLessThanOrEqual(1);
        expect(m.margemEsquerda).toBeLessThanOrEqual(1);
        expect(Math.abs(i.x - m.bloco.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(m.bloco.x + m.bloco.largura - (p.x + p.width) - esperado.sobra)).toBeLessThanOrEqual(1.5);
        expect(m.bloco.x + m.bloco.largura - (p.x + p.width)).toBeLessThanOrEqual(1.5);
        // Larguras: índice 240, vãos de 24, prévia de 420 para cima e formulário na proporção de 1,2 para 1.
        expect(Math.round(i.width)).toBe(240);
        expect(p.width).toBeGreaterThanOrEqual(419);
        expect(editor.width / p.width).toBeGreaterThan(1.1);
        // 08/12: a prévia para em 720 (a largura do conteúdo dela); daí em diante o que sobra vai para o formulário.
        expect(p.width).toBeLessThanOrEqual(721);
        if (p.width < 719) expect(editor.width / p.width).toBeLessThan(1.3);
        expect(Math.abs(editor.width - esperado.editor)).toBeLessThanOrEqual(1.5);
        expect(Math.abs(p.width - esperado.previa)).toBeLessThanOrEqual(1.5);
        expect(Math.round(editor.x - (i.x + i.width))).toBe(24);
        expect(Math.round(p.x - (editor.x + editor.width))).toBe(24);
        // A barra cobre o conjunto (do índice à prévia) e o Publicar termina na borda direita da prévia.
        expect(b.x).toBeLessThanOrEqual(i.x + 1);
        expect(b.x + b.width).toBeGreaterThanOrEqual(p.x + p.width - 1);
        expect(Math.abs(publicar.x + publicar.width - (p.x + p.width))).toBeLessThanOrEqual(2);
      }).toPass({ timeout: 5_000 });
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }

  test(`${largura} px: ao rolar a página, a barra fica no topo e o índice e a prévia ficam parados abaixo dela; a prévia rola por dentro`, async ({ page }) => {
    // A Atualização com o rascunho longo: prévia numa rolagem só, maior que a janela.
    const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'atualizacao', largura, altura: 1000 });
    await expect(previa(page)).toBeVisible();
    // As 57 perguntas abertas: a página fica bem mais longa que a janela e as colunas têm por onde ficar paradas.
    await page.getByRole('button', { name: 'Abrir todas', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Fechar todas', exact: true })).toBeVisible();
    await rolarPagina(page, 1500);
    await expect(async () => {
      const janela = page.viewportSize()!.height;
      const b = (await barra(page).boundingBox())!;
      const i = (await indice(page).boundingBox())!;
      const p = (await previa(page).boundingBox())!;
      expect(b.y).toBeGreaterThanOrEqual(-1);
      expect(b.y).toBeLessThan(10);
      for (const coluna of [i, p]) {
        expect(coluna.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
        expect(coluna.y + coluna.height).toBeLessThanOrEqual(janela + 1);
      }
      // A prévia tem a altura da área visível (abaixo da barra, com 16 px de respiro embaixo).
      expect(Math.abs(p.y + p.height - (janela - 16))).toBeLessThanOrEqual(2);
    }).toPass({ timeout: 5_000 });
    // A prévia rola por dentro: o conteúdo passa da altura dela.
    const rolaPorDentro = await previa(page).evaluate((coluna) => [...coluna.querySelectorAll<HTMLElement>('*')]
      .some((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1));
    expect(rolaPorDentro).toBe(true);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const e of EDITORES) {
  test(`1280 px, ${e.qual}: abaixo de 1024 de área o índice é a lista suspensa no topo e a prévia é a aba; nada de faixa vazia`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: e.qual, largura: 1280 });
    await expect(page.getByRole('heading', { name: e.titulo, level: 1 })).toBeVisible();
    await expect(indice(page)).toHaveCount(0);
    await expect(previa(page)).toHaveCount(0);
    const suspensa = page.getByRole('button', { name: /^Nesta página: Instruções\./ });
    await expect(suspensa).toBeVisible();
    await expect(async () => {
      const m = await medirArea(page);
      const editor = (await page.locator('#questionario-instrucoes').boundingBox())!;
      const s = (await suspensa.boundingBox())!;
      const nome = (await page.getByLabel('Nome do questionário').boundingBox())!;
      // O editor ocupa a área (alinhado ao menu, até o recuo da direita); a lista suspensa vem antes do primeiro cartão.
      expect(m.margemEsquerda).toBeLessThanOrEqual(1);
      expect(Math.abs(editor.x - m.bloco.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(editor.x + editor.width - (m.bloco.x + m.bloco.largura))).toBeLessThan(1.5);
      expect(Math.abs(s.x - m.bloco.x)).toBeLessThanOrEqual(1);
      expect(s.y).toBeLessThan(nome.y);
    }).toPass({ timeout: 5_000 });
    // "Ver prévia" é a aba Prévia de sempre.
    await page.getByRole('tab', { name: 'Prévia' }).click();
    await expect(page.getByText('Prévia · como o aluno vê o rascunho', { exact: true })).toBeVisible();
    await page.getByRole('tab', { name: 'Editar' }).click();
    await expect(page.getByLabel('Nome do questionário')).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

// As larguras em que o formulário fica mais estreito (~535 em 1366, editor + prévia; ~505 em 1600, três colunas): os
// controles da seção e da pergunta cabem na coluna, sem rolagem lateral nem botão cortado.
for (const largura of [1366, 1600]) {
  test(`${largura} px: formulário estreito, com a prévia ao lado, sem nada cortado`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'anamnese', largura });
    await expect(previa(page)).toBeVisible();
    await page.getByRole('button', { name: 'Abrir todas', exact: true }).click();
    const secao = page.locator('#questionario-secao-0');
    await expect(secao.getByLabel('Texto da pergunta').first()).toBeVisible();
    const coluna = (await caixaParada(page.locator('#questionario-instrucoes')))!;
    for (const botao of [secao.getByRole('button', { name: /^Remover a seção/ }).first(), secao.getByRole('button', { name: 'Remover a pergunta 1', exact: true })]) {
      const caixa = (await caixaParada(botao))!;
      expect(caixa.x).toBeGreaterThanOrEqual(coluna.x - 1);
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(coluna.x + coluna.width + 1);
    }
    const semRolagemLateral = await secao.evaluate((el) => [el, ...el.querySelectorAll<HTMLElement>('*')]
      .every((x) => !/(auto|scroll)/.test(getComputedStyle(x).overflowX) || x.scrollWidth <= x.clientWidth + 1));
    expect(semRolagemLateral).toBe(true);
    expect((await caixaParada(secao))!.width).toBeLessThanOrEqual(coluna.width + 1);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [1280, 2560]) {
  for (const e of EDITORES) {
    test(`${largura} px, ${e.qual}: Salvar rascunho salva e Publicar publica a versão seguinte`, async ({ page }) => {
      const { pedidos, naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: e.qual, largura, extra: {
        [`POST /questionarios/${e.id}/publicar`]: (_p, route) => json(route, publicado(e.id, e.finalidade, e.conteudo)),
      } });
      const salvar = page.getByRole('button', { name: 'Salvar rascunho' });
      await expect(salvar).toBeVisible();
      await page.getByLabel('Nome do questionário').fill('Questionário fictício renomeado');
      await salvar.click();
      await expect(page.getByText('Rascunho salvo.')).toBeVisible();
      await expect.poll(() => pedidos.filter((p) => p.metodo === 'PUT' && p.caminho === `/questionarios/${e.id}`).length).toBe(1);
      expect(pedidos.find((p) => p.metodo === 'PUT' && p.caminho === `/questionarios/${e.id}`)?.corpo).toMatchObject({ nome: 'Questionário fictício renomeado' });

      await page.getByRole('button', { name: e.publicar, exact: true }).click();
      await expect(page.getByText('Publicado v2.', { exact: false })).toBeVisible();
      await expect.poll(() => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/questionarios/${e.id}/publicar`).length).toBe(1);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}
