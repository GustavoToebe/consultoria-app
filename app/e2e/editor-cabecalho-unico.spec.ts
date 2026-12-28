import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

import type { Receita } from '../src/api/tipos';
import { SUBTITULO_DO_MODELO } from '../src/dominio/planoDoAluno';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { BIBLIOTECA, conteudoDoPlano } from './editor-inspetor.dados';
import { caixaParada } from './layoutEstavel';

/**
 * Cabeçalho do "Montar treino" do modelo (`SERIE-ABERTA.md` 0.1; 10/12: o arranjo do editor de treino do aluno). Na web a
 * partir de 768 px, trilha, título com o lápis "Editar nome e descrição" (antes do ⓘ), o subtítulo do modelo e as ações numa faixa só,
 * que rola com a página: "Ver como o aluno", "Aplicar ao aluno" (secundário), o botão da validação, o salvamento ("● Salvo",
 * "● Alterações não salvas"), Desfazer/Refazer e "Salvar modelo" (primário, na ponta). Sem barra grudada nem faixa fina de
 * estado. O motivo de "Aplicar ao aluno" desabilitado vai na dica (escrito embaixo quebraria a linha); no celular, escrito
 * sob o botão, na barra fixa de sempre. Só dados fictícios. Capturas só com `E2E_CAPTURAS=<pasta>` (fora do repositório).
 */

const capturas = process.env.E2E_CAPTURAS;
async function capturar(page: Page, nome: string) {
  if (capturas) await page.screenshot({ path: path.join(capturas, nome), fullPage: false });
}

const MODELO_ID = 'm0000000-0000-4000-8000-0000000000c1';
const NOME = 'Semana fictícia de força';

async function abrirModelo(page: Page, tema: 'CLARO' | 'ESCURO') {
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  let modelo: Receita = { id: MODELO_ID, tipo: 'PLANO_TREINO', origem: 'CONSULTORIA', nome: NOME, descricao: null, pastaId: null, ordem: 1, versao: 1, conteudo: conteudoDoPlano(false) };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'ALUNO_LER', 'TREINO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /exercicios': { corpo: BIBLIOTECA },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
    [`PUT /receitas/${MODELO_ID}/conteudo`]: (p, route) => { modelo = { ...modelo, ...(p.corpo as Receita), versao: modelo.versao + 1 }; return json(route, modelo); },
  });
  await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(NOME);
  return api;
}

/** Renomeia pelo lápis e conclui: o modelo fica com alteração não salva e "Aplicar ao aluno" desabilitado. */
async function deixarSemSalvar(page: Page) {
  await page.getByRole('button', { name: 'Editar nome e descrição', exact: true }).click();
  await page.getByRole('textbox', { name: 'Nome do modelo' }).fill(`${NOME} 2`);
  await page.getByRole('button', { name: 'Concluir', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${NOME} 2`);
}

const faixa = (page: Page) => page.locator('#barra-do-editor');
const aplicar = (page: Page) => page.getByRole('button', { name: /^Aplicar ao aluno/ });
const salvar = (page: Page) => page.getByRole('button', { name: 'Salvar modelo', exact: true });
const validacao = (page: Page) => page.getByTestId('botao-da-validacao');
const salvamento = (page: Page) => page.getByTestId('indicador-de-salvamento');
const dica = (page: Page) => page.getByTestId('dica-do-botao');
const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const largura of [1280, 1920]) {
  for (const tema of ['ESCURO', 'CLARO'] as const) {
    const sufixo = `${largura}-${tema.toLowerCase()}`;

    test(`cabeçalho com as ações rola com a página: lápis antes do ⓘ; validação, salvamento e ↶ ↷ antes do Salvar (${sufixo})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 1000 });
      const api = await abrirModelo(page, tema);
      const titulo = page.getByRole('heading', { level: 1 });
      const lapis = page.getByRole('button', { name: 'Editar nome e descrição', exact: true });
      const info = page.getByRole('button', { name: 'Sobre esta tela', exact: true });

      // Sem barra grudada (10/12): título, subtítulo e ações no mesmo cabeçalho, que rola.
      await expect(faixa(page)).toHaveCount(0);
      await expect(page.getByText(SUBTITULO_DO_MODELO, { exact: true })).toBeVisible();
      await expect(page.getByRole('toolbar', { name: 'Ações do editor' })).toHaveCount(1);
      await expect(page.getByTestId('faixa-do-estado')).toHaveCount(0);

      // Lápis logo depois do título e antes do ⓘ, na mesma linha.
      const [t, l, i] = [await caixaParada(titulo), await caixaParada(lapis), await caixaParada(info)];
      expect(l!.x).toBeGreaterThan(t!.x + t!.width - 2);
      expect(i!.x).toBeGreaterThan(l!.x + l!.width - 2);
      expect(Math.abs(l!.y - i!.y)).toBeLessThan(4);

      // Ordem das ações: Aplicar, validação ("Sem pendências"), salvamento, ↶ ↷ e "Salvar modelo" na ponta.
      await expect(validacao(page)).toHaveText('Sem pendências');
      await expect(salvamento(page)).toHaveText(/^Salvo/);
      const desfazer = page.getByRole('button', { name: 'Desfazer: nada para desfazer' });
      const refazer = page.getByRole('button', { name: 'Refazer: nada para refazer' });
      await expect(desfazer).toBeDisabled();
      const caixas = await Promise.all([aplicar(page), validacao(page), salvamento(page), desfazer, refazer, salvar(page)].map(async (x) => (await caixaParada(x))!));
      for (let k = 1; k < caixas.length; k++) expect(caixas[k].x).toBeGreaterThan(caixas[k - 1].x + caixas[k - 1].width - 2);
      const ultima = caixas[caixas.length - 1];
      expect(ultima.x + ultima.width).toBeGreaterThan(largura - 80);
      await capturar(page, `cabecalho-salvo-${sufixo}.png`);

      // Não salvo: "● Alterações não salvas" e "Aplicar ao aluno" desabilitado (o nome não entra no Desfazer, só o conteúdo).
      await deixarSemSalvar(page);
      await expect(salvamento(page)).toHaveText('Alterações não salvas');
      await expect(aplicar(page)).toBeDisabled();
      await capturar(page, `cabecalho-nao-salvo-${sufixo}.png`);

      // Ao rolar, o cabeçalho (título e ações) sai de vista: nada fica grudado no topo.
      await page.mouse.move(largura / 2, 700);
      await page.mouse.wheel(0, 1200);
      await expect(titulo).not.toBeInViewport();
      await expect(salvar(page)).not.toBeInViewport();
      await expect(faixa(page)).toHaveCount(0);
      await capturar(page, `cabecalho-rolado-${sufixo}.png`);
      // O Salvar continua funcionando (o clique traz o botão de volta à vista).
      await salvar(page).click();
      await expect(page.getByText('Modelo salvo.')).toBeVisible();
      await expect(salvamento(page)).toHaveText(/^Salvo/);

      expect(await semRolagemLateral(page)).toBe(true);
      expect(api.errosDaPagina).toEqual([]);
    });
  }

  test(`motivo de "Aplicar ao aluno": na dica, ao passar o mouse (${largura})`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 1000 });
    const api = await abrirModelo(page, 'ESCURO');
    await deixarSemSalvar(page);
    await expect(aplicar(page)).toBeDisabled();
    await expect(dica(page)).toHaveCount(0);
    await aplicar(page).hover();
    await expect(dica(page)).toHaveText('Salve o modelo antes.');
    expect(api.errosDaPagina).toEqual([]);
  });
}
test('celular (390): sem faixa única nem dica; o motivo fica escrito sob "Aplicar ao aluno"', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const api = await abrirModelo(page, 'ESCURO');
  await deixarSemSalvar(page);
  await expect(aplicar(page)).toBeDisabled();
  await expect(page.getByText('Salve o modelo antes.', { exact: true })).toBeVisible();
  await expect(dica(page)).toHaveCount(0);
  // A faixa grudada é a barra de ações, não o cabeçalho: o título rola com o conteúdo.
  await expect(faixa(page).getByRole('heading', { level: 1 })).toHaveCount(0);
  for (const nome of ['Salvar modelo', 'Aplicar ao aluno']) {
    const c = (await caixaParada(page.getByRole('button', { name: nome, exact: true })))!;
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.x + c.width).toBeLessThanOrEqual(390);
  }
  expect(await semRolagemLateral(page)).toBe(true);
  expect(api.errosDaPagina).toEqual([]);
});
