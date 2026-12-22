import { expect, test, type Page } from '@playwright/test';

import type { PlanoDetalhe, PlanoResumo, TipoPlano } from '../src/api/tipos';
import { erroApi, json, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ACESSO_TOTAL, PAINEL_BASE } from './sem-faixa-vazia/base';
import { ALUNO_ID, PASTA, ROTAS_DOS_EDITORES } from './sem-faixa-vazia/dados-b/editores';
import { DIETA, MOBILIDADE, TREINO } from './sem-faixa-vazia/dados-b/planejamento';
import { vazaParaOLado } from './sem-faixa-vazia/medida';

/**
 * Barra de ações do editor da pasta (pedido de 21/12), a mesma em Treino, Dieta e Mobilidade: Conferir · Estado · Salvar numa
 * linha, com a mesma altura e o mesmo centro; a borda direita na margem dos cartões; o estado só no selo ("Tudo publicado",
 * "Alterações não salvas", "Rascunho salvo"), e trocar de estado não move nenhum botão. Sem espaço, Conferir vira ícones e
 * depois "Mais ações"; no celular, duas linhas alinhadas. Só dados fictícios.
 */
const CAMINHO: Record<TipoPlano, string> = { treino: '/treinador/treinos', dieta: '/treinador/dietas', mobilidade: '/treinador/mobilidades' };
const PREFIXO: Record<TipoPlano, string> = { treino: 'planos-treino', dieta: 'planos-dieta', mobilidade: 'planos-mobilidade' };
const CONTEUDO: Record<TipoPlano, unknown> = { treino: TREINO, dieta: DIETA, mobilidade: MOBILIDADE };
const TIPOS = ['treino', 'dieta', 'mobilidade'] as const;
const id = (tipo: TipoPlano) => `p3000000-0000-4000-8000-0000000000a${TIPOS.indexOf(tipo) + 1}`;

const resumo = (tipo: TipoPlano): PlanoResumo => ({
  id: id(tipo), alunoId: ALUNO_ID, pastaId: PASTA.id, titulo: 'Plano fictício', inicio: PASTA.inicio, fim: PASTA.fim, ativo: true,
  versaoPublicada: 1, publicadoEm: '2026-12-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao: 1,
});
const detalhe = (tipo: TipoPlano, p: PlanoResumo): PlanoDetalhe<unknown> => ({
  plano: p, rascunho: CONTEUDO[tipo], versoes: [{ id: `v-${p.id}`, numero: p.versaoPublicada, publicadoEm: '2026-12-01T12:00:00Z' }],
});

/** Os três publicados e iguais ao rascunho; salvar deixa alterado, publicar volta a "tudo publicado". */
function rotas(falharSalvar = false): RespostasApi {
  const r: RespostasApi = {};
  for (const tipo of TIPOS) {
    let atual = resumo(tipo);
    r[`GET /alunos/${ALUNO_ID}/${PREFIXO[tipo]}`] = (_p, route) => json(route, [atual]);
    r[`GET /${PREFIXO[tipo]}/${atual.id}`] = (_p, route) => json(route, detalhe(tipo, atual));
    r[`PUT /${PREFIXO[tipo]}/${atual.id}/rascunho`] = (p, route) => {
      if (falharSalvar) return json(route, erroApi(500, 'Erro interno.').corpo, 500);
      atual = { ...atual, titulo: (p.corpo as { titulo: string }).titulo, versao: atual.versao + 1, rascunhoAlteradoDepoisDePublicar: true };
      return json(route, detalhe(tipo, atual));
    };
    r[`POST /${PREFIXO[tipo]}/${atual.id}/publicar`] = (_p, route) => {
      atual = { ...atual, versaoPublicada: atual.versaoPublicada + 1, rascunhoAlteradoDepoisDePublicar: false, versao: atual.versao + 1 };
      return json(route, detalhe(tipo, atual));
    };
  }
  return r;
}

async function abrir(page: Page, tipo: TipoPlano, largura: number, extra: RespostasApi = rotas()) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1080 });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: ACESSO_TOTAL, perfil: { id: 'p1', nome: 'Administrador', acessoTotal: true }, funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'] })),
    ...PAINEL_BASE, ...ROTAS_DOS_EDITORES, ...extra,
  });
  await page.goto(`${CAMINHO[tipo]}/${id(tipo)}/editar`);
  await expect(selo(page)).toContainText('Tudo publicado');
  return api;
}

const barra = (page: Page) => page.getByRole('toolbar', { name: 'Ações do editor' });
const selo = (page: Page) => barra(page).getByTestId('selo-de-estado');
const salvar = (page: Page) => barra(page).getByRole('button', { name: 'Salvar rascunho', exact: true });
const publicar = (page: Page) => barra(page).getByRole('button', { name: /^Publicar alterações/ });
const configuracao = (page: Page, estado: 'recolhido' | 'expandido') => page.getByRole('button', { name: `Configuração do plano, ${estado}`, exact: true });

/** O que se vê na barra: cada botão (o de fora, quando a dica o envolve) e o selo, na ordem. */
const itens = (page: Page) => barra(page).evaluate((el) => {
  const alvos = [...el.querySelectorAll<HTMLElement>('button,[role="button"],[data-testid="selo-de-estado"]')];
  // Conta o botão de dentro da dica; do selo, só o de fora.
  return alvos.filter((a) => a.getBoundingClientRect().width > 0 && (a.dataset.testid || (!a.parentElement!.closest('[data-testid="selo-de-estado"]') && !alvos.some((b) => b !== a && a.contains(b))))).map((a) => {
    const r = a.getBoundingClientRect();
    return { nome: (a.getAttribute('aria-label') ?? a.dataset.testid ?? '').replace(/ \(\d+\)$/, '').replace(/^(Desfazer|Refazer): .*/, '$1').replace(/^.* · Validar.*/, 'Validar').replace(/^PDF (v|da versão )\d+$/, 'PDF'), x: r.x, direita: r.right, altura: r.height, centro: r.y + r.height / 2 };
  });
});
type Item = Awaited<ReturnType<typeof itens>>[number];

function numaLinha(lista: Item[], quando: string) {
  for (const i of lista) {
    expect(Math.abs(i.centro - lista[0].centro), `${quando}: centro de ${i.nome}`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(i.altura - 44), `${quando}: altura de ${i.nome}`).toBeLessThanOrEqual(0.5);
  }
  for (let k = 1; k < lista.length; k++) expect(lista[k].x, `${quando}: ${lista[k].nome} depois de ${lista[k - 1].nome}`).toBeGreaterThanOrEqual(lista[k - 1].direita - 0.5);
}
/** Estado e Salvar não andam de um estado para o outro (Conferir também não, sem validar). */
function parados(antes: Item[], depois: Item[], quando: string) {
  expect(depois.map((i) => i.nome), quando).toEqual(antes.map((i) => i.nome));
  depois.forEach((d, k) => {
    expect(Math.abs(d.x - antes[k].x), `${quando}: ${d.nome} andou`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(d.direita - antes[k].direita), `${quando}: ${d.nome} mudou de largura`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(d.centro - d.altura / 2 - (antes[k].centro - antes[k].altura / 2)), `${quando}: ${d.nome} mudou de altura`).toBeLessThanOrEqual(0.5);
  });
}
const captura = async (page: Page, nome: string) => {
  if (process.env.CAPTURAS_PASTA) await page.screenshot({ path: `${process.env.CAPTURAS_PASTA}/${nome}.png` });
};

for (const largura of [1280, 1366, 1920, 2560, 3440, 1180, 1024, 390, 360]) {
  for (const tipo of TIPOS) {
    test(`${tipo}, ${largura}px: a barra alinhada, na margem dos cartões, e parada nos três estados do selo`, async ({ page }) => {
      const api = await abrir(page, tipo, largura);
      const duasLinhas = largura < 1132;
      const confere = async (quando: string) => {
        const lista = await itens(page);
        if (duasLinhas) {
          const corte = lista.findIndex((i) => i.nome === 'Salvar rascunho');
          numaLinha(lista.slice(0, corte), quando);
          numaLinha(lista.slice(corte), quando);
          expect(lista[corte].centro).toBeGreaterThan(lista[0].centro + 44);
        } else numaLinha(lista, quando);
        const cartao = (await page.getByTestId('cartao').filter({ has: configuracao(page, 'recolhido').or(configuracao(page, 'expandido')) }).last().boundingBox())!;
        expect(Math.abs(Math.max(...lista.map((i) => i.direita)) - (cartao.x + cartao.width)), `${quando}: borda direita`).toBeLessThanOrEqual(1);
        expect(await vazaParaOLado(page), quando).toBeNull();
        return lista;
      };
      const publicado = await confere('Tudo publicado');
      await captura(page, `${tipo}-${largura}-publicado`);
      await expect(salvar(page)).toBeDisabled();
      await expect(publicar(page)).toBeDisabled();
      await expect(page.getByText(/^Nada para publicar/).filter({ visible: true })).toHaveCount(0);

      await configuracao(page, 'recolhido').click();
      await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Plano fictício mudado');
      await expect(selo(page)).toContainText('Alterações não salvas');
      parados(publicado, await confere('Alterações não salvas'), 'Alterações não salvas');
      await captura(page, `${tipo}-${largura}-nao-salvo`);

      await salvar(page).click();
      await expect(selo(page)).toContainText('Rascunho salvo');
      await expect(salvar(page)).toBeDisabled();
      await expect(publicar(page)).toBeEnabled();
      parados(publicado, await confere('Rascunho salvo'), 'Rascunho salvo');
      await captura(page, `${tipo}-${largura}-rascunho`);

      await publicar(page).click();
      await expect(selo(page)).toContainText('Tudo publicado');
      parados(publicado, await confere('publicado de novo'), 'publicado de novo');
      expect(api.errosDaPagina).toEqual([]);
      expect(api.naoTratadas).toEqual([]);
    });
  }
}

for (const largura of [1280, 1920]) {
  test(`Treino, Dieta e Mobilidade com a mesma barra: a mesma ordem, e trocar de aba não move estado nem Salvar (${largura}px)`, async ({ page }) => {
    await abrir(page, 'treino', largura);
    const antes = await itens(page);
    expect(antes.slice(0, 3).map((i) => i.nome)).toEqual(['Ver como o aluno', 'PDF', 'Validar']);
    for (const [aba, h1] of [['Dieta', /^Dieta de/], ['Mobilidade', /^Mobilidade de/]] as const) {
      await page.getByRole('tablist', { name: 'Planos desta pasta' }).getByRole('tab', { name: new RegExp(`^${aba}`) }).click();
      await expect(page.getByRole('heading', { level: 1, name: h1 })).toBeVisible();
      await expect(selo(page)).toContainText('Tudo publicado');
      await expect(page.getByRole('button', { name: /^Configuração do plano/ })).toBeVisible();
      const agora = await itens(page);
      expect(agora.map((i) => i.nome)).toEqual(antes.map((i) => i.nome));
      // Na mobilidade o "Validar" já nasce no tom do estado, com a borda dele: Conferir tem a mesma ordem, não o mesmo pixel.
      const estado = antes.findIndex((i) => i.nome === 'selo-de-estado');
      parados(antes.slice(estado), agora.slice(estado), aba);
    }
  });
}

test('Mobilidade: "Ver como o aluno" mostra o que está no editor, mesmo sem salvar (1920px)', async ({ page }) => {
  const api = await abrir(page, 'mobilidade', 1920);
  await configuracao(page, 'recolhido').click();
  await page.getByRole('textbox', { name: 'Orientações' }).fill('Orientação fictícia ainda não salva');
  await barra(page).getByRole('button', { name: 'Ver como o aluno', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Como o aluno vê' }).getByTestId('previa-da-mobilidade')).toContainText('Orientação fictícia ainda não salva');
  await captura(page, 'previa-mobilidade');
  expect(api.errosDaPagina).toEqual([]);
});

test('o selo explica o motivo no mouse, no foco e no botão desabilitado (1280px)', async ({ page }) => {
  await abrir(page, 'treino', 1280);
  const explicacao = /^Nada para publicar: o aluno já vê tudo desta pasta\. Publicado v1 em 01\/12/;
  const doSelo = selo(page).getByRole('button', { name: 'Tudo publicado' });
  await expect(doSelo).toHaveAccessibleDescription(explicacao);
  await doSelo.hover();
  await expect(page.getByText(explicacao).filter({ visible: true })).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page.getByText(explicacao).filter({ visible: true })).toHaveCount(0);
  await publicar(page).focus();
  await expect(page.getByTestId('dica-do-botao')).toHaveText(explicacao);
});

test('sem espaço para os rótulos: ícones com nome e dica; Validar mostra o resultado no ícone (1280px)', async ({ page }) => {
  await abrir(page, 'treino', 1280, { ...rotas(), [`POST /planos-treino/${id('treino')}/validar`]: { corpo: { erros: [], avisos: [] } } });
  for (const nome of ['Ver como o aluno', 'PDF da versão 1', 'Validar']) {
    const botao = barra(page).getByRole('button', { name: nome, exact: true });
    await expect(botao).toHaveText('');
    await botao.hover();
    await expect(page.locator('[data-balao]').getByText(nome, { exact: true })).toBeVisible();
  }
  const antes = await itens(page);
  await barra(page).getByRole('button', { name: 'Validar', exact: true }).click();
  const estado = barra(page).getByTestId('botao-da-validacao');
  await expect(estado).toBeVisible();
  await expect(estado).toHaveText('');
  const depois = await itens(page);
  expect(depois.map((i) => Math.round(i.x))).toEqual(antes.map((i) => Math.round(i.x)));
  numaLinha(depois, 'validado');
});

for (const largura of [390, 1180]) {
  test(`"Mais ações" traz Ver como o aluno, PDF e Validar; Salvar e Publicar seguem à vista (${largura}px)`, async ({ page }) => {
    const api = await abrir(page, 'treino', largura, { ...rotas(), [`POST /planos-treino/${id('treino')}/validar`]: { corpo: { erros: [], avisos: [] } } });
    await expect(barra(page).getByRole('button', { name: 'Ver como o aluno' })).toHaveCount(0);
    await expect(salvar(page)).toBeVisible();
    await expect(publicar(page)).toBeVisible();
    const abrirMenu = () => barra(page).getByRole('button', { name: 'Mais ações', exact: true }).click();
    const menu = page.getByRole('dialog', { name: 'Mais ações' });
    await abrirMenu();
    await captura(page, `menu-${largura}`);
    await expect(menu.getByRole('button', { name: 'PDF da versão 1' })).toBeVisible();
    await menu.getByRole('button', { name: 'Validar', exact: true }).click();
    await expect(menu).toHaveCount(0);
    await expect(page.getByText('Tudo certo para publicar.')).toBeVisible();
    await abrirMenu();
    await expect(menu.getByTestId('botao-da-validacao')).toBeVisible();
    await menu.getByRole('button', { name: 'Ver como o aluno' }).click();
    await expect(page.getByRole('dialog', { name: 'Ver como o aluno' })).toBeVisible();
    expect(api.errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`falha ao salvar: o selo diz, com o motivo, e a barra não anda (${largura}px)`, async ({ page }) => {
    await abrir(page, 'dieta', largura, rotas(true));
    const antes = await itens(page);
    await configuracao(page, 'recolhido').click();
    await page.getByRole('textbox', { name: 'Título', exact: true }).fill('Outro');
    await salvar(page).click();
    await expect(selo(page)).toContainText('Falha ao salvar');
    await expect(salvar(page)).toBeEnabled();
    const depois = await itens(page);
    expect(depois.map((i) => [i.nome, Math.round(i.x), Math.round(i.direita)])).toEqual(antes.map((i) => [i.nome, Math.round(i.x), Math.round(i.direita)]));
    if (largura < 768) await expect(barra(page).getByText('Erro interno.', { exact: false }).filter({ visible: true })).toBeVisible();
    await captura(page, `falha-${largura}`);
  });
}

test('tema escuro (capturas)', async ({ page }) => {
  await page.addInitScript(([i]) => localStorage.setItem(`treinos:${i}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), [TREINADOR.id] as const);
  await abrir(page, 'treino', 1920);
  await captura(page, 'escuro-1920');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(barra(page).getByRole('button', { name: 'Mais ações' })).toBeVisible();
  await captura(page, 'escuro-390');
});
