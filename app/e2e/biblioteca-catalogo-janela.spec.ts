import { expect, test, type Page } from '@playwright/test';

import type { CatalogoExercicio } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type PedidoFalso } from './api-falsa';
import { pngDeCor } from './imagens-falsas';
import { dicasForaDaJanela } from './sem-faixa-vazia/dicas-na-janela';
import { caixaParada } from './layoutEstavel';

/**
 * Biblioteca › Copiar do catálogo pronto › Exercícios (21/12): instruções e fotos numa janela com Anterior e Próximo, itens
 * da mesma altura, "Só o que não tenho", "Selecionar todos deste filtro" e a importação que marca os itens no lugar. O
 * teste-guarda roda em 390, 1280, 1366, 1920, 2560 e 3440. Só dados fictícios. Com `CAPTURAS_DIR`, grava as capturas.
 */
const FOTO = pngDeCor(16, [60, 90, 140]);
const PASSOS = ['Deite no banco com os pés apoiados no chão.', 'Desça a barra até a linha do peito, controlando o movimento.', 'Empurre a barra para cima até estender os braços.'];
const GRUPOS = ['Costas', 'Peito', 'Quadríceps'];
const TOTAL = 60;
/** 60 exercícios: a cada 5 um já está na biblioteca, a cada 4 um não tem instruções, a cada 7 um não tem foto e um tem nome longo. */
const catalogo = (): CatalogoExercicio[] => Array.from({ length: TOTAL }, (_, i) => ({
  id: `c${String(i + 1).padStart(7, '0')}-0000-4000-8000-000000000000`,
  nome: i % 7 === 2 ? `Desenvolvimento fictício com halteres unilateral sentado no banco inclinado ${i + 1}` : `Exercício fictício ${i + 1}`,
  grupoMuscular: GRUPOS[i % 3], equipamento: i % 2 ? 'Halteres' : 'Barra', modalidade: i % 3 ? 'LIVRE' : 'MAQUINA',
  instrucoes: i % 4 === 3 ? null : i % 4 === 1 ? Array.from({ length: 6 }, () => PASSOS.join(' ')).join('\n') : PASSOS.join('\n'),
  fonte: null, imagens: i % 7 === 3 ? [] : [`Foto_${i}/0.jpg`, `Foto_${i}/1.jpg`], naBiblioteca: i % 5 === 0,
}));

async function abrir(page: Page, largura: number, opcoes: { limite?: number; tema?: 'CLARO' | 'ESCURO'; permissoes?: string[]; falhar?: boolean } = {}) {
  const itens = catalogo();
  const consultas: string[] = [];
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : largura === 1366 ? 768 : 900 });
  await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, opcoes.tema ?? 'CLARO'] as const);
  await page.route((url) => url.pathname.startsWith('/catalogo/exercicios/'), (route) => route.fulfill({ status: 200, contentType: 'image/png', body: FOTO }));
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: opcoes.permissoes ?? [...PERMISSOES_TREINADOR, 'BIBLIOTECA_LER', 'BIBLIOTECA_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /exercicios/pagina': (p: PedidoFalso, route) => { consultas.push(`pagina?${p.busca}`); return json(route, { itens: [], total: 0, grupos: [], modalidades: [] }); },
    'GET /catalogo/exercicios/grupos': { corpo: GRUPOS },
    // Como a API: 50 por padrão (aqui, `limite`), no máximo 200, e o total do filtro.
    'GET /catalogo/exercicios': (p: PedidoFalso, route) => {
      consultas.push(p.busca.toString());
      const grupos = p.busca.getAll('grupo');
      const na = p.busca.get('naBiblioteca');
      const busca = (p.busca.get('busca') ?? '').toLowerCase();
      const achados = itens.filter((e) => (!grupos.length || grupos.includes(e.grupoMuscular!)) && (na === null || !!e.naBiblioteca === (na === 'true')) && e.nome.toLowerCase().includes(busca));
      return json(route, { itens: achados.slice(0, Number(p.busca.get('limite') ?? opcoes.limite ?? 50)), total: achados.length });
    },
    'GET /catalogo/alimentos/grupos': { corpo: [] },
    'GET /catalogo/alimentos': { corpo: { itens: [], total: 0 } },
    'POST /exercicios/importar-catalogo': opcoes.falhar ? erroApi(500, 'Falha fictícia no servidor.') : (p: PedidoFalso, route) => {
      const { ids } = p.corpo as { ids: string[] };
      for (const e of itens) if (ids.includes(e.id)) e.naBiblioteca = true;
      return json(route, { importados: ids.length, ignorados: 0 });
    },
  });
  await page.goto('/treinador/biblioteca?aba=catalogo');
  await expect(page.getByText('Exercício fictício 1', { exact: true })).toBeVisible();
  return { ...api, consultas };
}

const itensDaGrade = (page: Page) => page.getByTestId('item-do-catalogo');
const alturas = (page: Page) => itensDaGrade(page).evaluateAll((nos) => nos.map((n) => Math.round(n.getBoundingClientRect().height * 10) / 10));
const janela = (page: Page) => page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Próximo' }) });
const titulo = (page: Page) => janela(page).getByRole('heading', { level: 2 });
const doCatalogo = (consultas: string[]) => consultas.filter((c) => !c.startsWith('pagina?') && !c.includes('limite='));

async function capturar(page: Page, nome: string) {
  if (!process.env.CAPTURAS_DIR) return;
  // Só para a imagem: a folha termina de entrar e a dica do mouse some.
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${process.env.CAPTURAS_DIR}/${nome}.png` });
}

for (const largura of [390, 1280, 1366, 1920, 2560, 3440]) {
  test(`${largura} px: itens da mesma altura, com a janela aberta também; janela, rodapé e popover dentro da tela`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    const antes = await alturas(page);
    expect(antes).toHaveLength(50);
    expect(new Set(antes).size).toBe(1);
    const tela = page.viewportSize()!;
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(tela.width);
    await capturar(page, `catalogo-${largura}`);

    // A lista com ícones mora no ⓘ ao lado do título.
    await page.getByRole('button', { name: 'Como o catálogo funciona' }).click();
    const popover = page.getByRole('dialog', { name: 'Como o catálogo funciona' });
    await expect(popover.getByRole('listitem')).toHaveCount(4);
    const balao = (await caixaParada(popover))!;
    expect(balao.x).toBeGreaterThanOrEqual(0);
    expect(balao.x + balao.width).toBeLessThanOrEqual(tela.width);
    expect(balao.y + balao.height).toBeLessThanOrEqual(tela.height);
    await capturar(page, `catalogo-${largura}-popover`);
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);

    // O segundo tem instruções longas: só o corpo rola e o rodapé fica à vista, na mesma altura em todos os que têm foto.
    // O quarto não tem foto nem instruções (no PC a janela encolhe até a frase, sem área vazia) e o oitavo só não tem instruções.
    await page.getByRole('button', { name: 'Ver instruções de Exercício fictício 2', exact: true }).click();
    await expect(titulo(page)).toHaveText('Exercício fictício 2');
    await capturar(page, `catalogo-${largura}-janela`);
    const topoDoProximo = (await caixaParada(janela(page).getByRole('button', { name: 'Próximo' })))!.y;
    for (const nome of [/^Desenvolvimento fictício/, ...[4, 5, 6, 7, 8].map((n) => new RegExp(`^Exercício fictício ${n}$`))]) {
      await page.keyboard.press('ArrowRight');
      await expect(titulo(page)).toHaveText(nome);
      const folha = (await caixaParada(janela(page)))!;
      expect(folha.x).toBeGreaterThanOrEqual(0);
      expect(folha.y).toBeGreaterThanOrEqual(0);
      expect(folha.x + folha.width).toBeLessThanOrEqual(tela.width);
      expect(folha.y + folha.height).toBeLessThanOrEqual(tela.height);
      const proximo = (await caixaParada(janela(page).getByRole('button', { name: 'Próximo' })))!;
      expect(proximo.y + proximo.height).toBeLessThanOrEqual(tela.height);
      const semFoto = nome.source.includes('4');
      if (largura >= 768 && semFoto) expect(folha.height).toBeLessThan(260);
      else if (largura >= 768) expect(Math.abs(proximo.y - topoDoProximo)).toBeLessThanOrEqual(1);
      if (semFoto) await capturar(page, `catalogo-${largura}-janela-sem-nada`);
      if (nome.source.includes('8')) await capturar(page, `catalogo-${largura}-janela-sem-instrucoes`);
    }
    expect(await alturas(page)).toEqual(antes);
    await page.keyboard.press('Escape');
    await expect(janela(page)).toHaveCount(0);
    expect(await alturas(page)).toEqual(antes);
    expect(await dicasForaDaJanela(page, 6)).toEqual([]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

for (const largura of [390, 1280]) {
  test(`${largura} px: a janela tem os passos numerados, as fotos ao lado (PC) ou em cima (celular) e "Sem instruções no catálogo"`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura);
    await page.getByText('Exercício fictício 1', { exact: true }).click();
    await expect(janela(page)).toHaveAccessibleName('Exercício fictício 1, Máquina · Costas · Barra');
    const passos = janela(page).getByRole('region', { name: 'Instruções de execução de Exercício fictício 1' }).getByRole('listitem');
    await expect(passos).toHaveText(PASSOS.map((p, i) => `${i + 1}.${p}`));
    const foto = (await caixaParada(janela(page).locator('img').first()))!;
    const passo = (await caixaParada(passos.first()))!;
    if (largura >= 768) expect(passo.x).toBeGreaterThanOrEqual(foto.x + foto.width);
    else expect(passo.y).toBeGreaterThanOrEqual(foto.y + foto.height);
    // Já está na biblioteca: a situação em texto e o atalho, que abre a aba Exercícios já na busca.
    await expect(janela(page).getByText('Já na sua biblioteca', { exact: true })).toBeVisible();
    await expect(janela(page).getByRole('button', { name: 'Importar este exercício' })).toHaveCount(0);
    await capturar(page, `catalogo-${largura}-janela-ja-tem`);
    // Sem instruções na fonte: a frase, sem lista.
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    await expect(titulo(page)).toHaveText('Exercício fictício 4');
    await expect(janela(page).getByText('Sem instruções no catálogo', { exact: true })).toBeVisible();
    await expect(janela(page).getByRole('listitem')).toHaveCount(0);
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
    await janela(page).getByRole('button', { name: 'Abrir na Biblioteca' }).click();
    await expect(page.getByRole('textbox', { name: 'Buscar exercício' })).toHaveValue('Exercício fictício 1');
    await expect(page).toHaveURL(/aba=exercicios/);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: Anterior e Próximo andam pela busca e pelo filtro, param nas pontas e o Esc devolve o foco`, async ({ page }) => {
    const { consultas, errosDaPagina } = await abrir(page, largura);
    await page.getByRole('button', { name: 'Filtros, nenhum ligado' }).click();
    const painel = page.getByRole('dialog', { name: 'Filtros do catálogo' });
    await painel.getByRole('button', { name: 'Grupo muscular: Todos os grupos. Escolher.' }).click();
    await page.getByRole('dialog', { name: 'Grupo muscular' }).getByRole('checkbox', { name: 'Peito' }).click();
    await page.keyboard.press('Escape');
    await painel.getByRole('button', { name: /^(Aplicar filtros|Mostrar )/ }).click();
    await page.getByRole('textbox', { name: 'Buscar no catálogo' }).fill('fictício 1');
    await expect.poll(() => doCatalogo(consultas).at(-1)).toBe('busca=fict%C3%ADcio+1&grupo=Peito');
    // Peito com "fictício 1" no nome: 11 e 14 (17 é "Desenvolvimento…").
    await expect(itensDaGrade(page)).toHaveCount(2);
    const ver = page.getByRole('button', { name: 'Ver instruções de Exercício fictício 11', exact: true });
    await ver.click();
    await expect(janela(page).getByText('1 de 2', { exact: true })).toBeVisible();
    await page.keyboard.press('ArrowLeft');
    await expect(titulo(page)).toHaveText('Exercício fictício 11');
    await janela(page).getByRole('button', { name: 'Próximo' }).click();
    await expect(titulo(page)).toHaveText('Exercício fictício 14');
    await expect(titulo(page)).toBeFocused();
    await expect(janela(page).getByText('2 de 2', { exact: true })).toBeVisible();
    await page.keyboard.press('ArrowRight');
    await expect(titulo(page)).toHaveText('Exercício fictício 14');
    await janela(page).getByRole('button', { name: 'Anterior' }).click();
    await expect(titulo(page)).toHaveText('Exercício fictício 11');
    await page.keyboard.press('Escape');
    await expect(janela(page)).toHaveCount(0);
    await expect(ver).toBeFocused();
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: importar pela janela e pela seleção marca os itens no lugar, sem recarregar nem perder a rolagem`, async ({ page }) => {
    const { pedidos, consultas, naoTratadas, errosDaPagina } = await abrir(page, largura);
    const alvo = page.getByRole('checkbox', { name: 'Exercício fictício 49', exact: true });
    await alvo.scrollIntoViewIfNeeded();
    const y = (await caixaParada(alvo))!.y;
    const antes = consultas.length;
    await page.getByRole('button', { name: 'Ver instruções de Exercício fictício 49', exact: true }).click();
    await janela(page).getByRole('button', { name: 'Importar este exercício' }).click();
    await expect(page.getByText('1 exercício importado.', { exact: true })).toBeVisible();
    await expect(janela(page).getByText('Já na sua biblioteca', { exact: true })).toBeVisible();
    await expect(janela(page).getByRole('button', { name: 'Abrir na Biblioteca' })).toBeVisible();
    // O botão desabilita enquanto envia: o foco vai ao título, dentro da janela (setas e Esc continuam valendo).
    await expect(janela(page).getByRole('heading', { level: 2 })).toBeFocused();
    await page.keyboard.press('Escape');
    const marca = page.getByRole('img', { name: 'Exercício fictício 49, já na biblioteca' });
    await expect(marca).toBeVisible();
    await expect(alvo).toHaveCount(0);
    expect(Math.abs((await caixaParada(marca))!.y - y)).toBeLessThanOrEqual(1);
    // A lista não foi pedida de novo (só a contagem do que falta, que mudou).
    expect(consultas.slice(antes).filter((c) => !c.includes('limite=1'))).toEqual([]);

    for (const n of [2, 4, 5]) await page.getByRole('checkbox', { name: `Exercício fictício ${n}`, exact: true }).click();
    await page.getByRole('button', { name: 'Importar 3 selecionados' }).click();
    await expect(page.getByText('3 exercícios importados.', { exact: true })).toBeVisible();
    for (const n of [2, 4, 5]) await expect(page.getByRole('img', { name: `Exercício fictício ${n}, já na biblioteca` })).toBeVisible();
    expect(consultas.slice(antes).filter((c) => !c.includes('limite=1'))).toEqual([]);
    expect(pedidos.filter((p) => p.caminho.endsWith('importar-catalogo')).map((p) => (p.corpo as { ids: string[] }).ids.length)).toEqual([1, 3]);
    await expect(page.locator('[aria-label="Importar selecionados"]').first()).toHaveAttribute('aria-disabled', 'true');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: "Só o que não tenho" vai à API e "Selecionar todos deste filtro" marca só o que falta, com a contagem`, async ({ page }) => {
    const { consultas, pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura);
    await expect(page.getByText('60 exercícios', { exact: true })).toBeVisible();
    // 12 dos 60 já estão na biblioteca; a lista mostra 50, mas a seleção cobre o filtro inteiro.
    const todos = page.getByRole('button', { name: 'Selecionar todos deste filtro (48)' });
    await todos.click();
    await expect(page.getByRole('button', { name: 'Importar 48 selecionados' })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Exercício fictício 2', exact: true })).toBeChecked();
    await expect(page.getByRole('img', { name: 'Exercício fictício 1, já na biblioteca' })).toBeVisible();
    await capturar(page, `catalogo-${largura}-selecao`);
    await page.getByRole('button', { name: 'Limpar seleção' }).click();
    await expect(page.getByRole('button', { name: 'Limpar seleção' })).toHaveCount(0);

    const so = page.getByRole('switch', { name: 'Só o que não tenho' });
    await expect(so).not.toBeChecked();
    await so.click();
    await expect(so).toBeChecked();
    await expect.poll(() => doCatalogo(consultas).at(-1)).toBe('naBiblioteca=false');
    await expect(page.getByText('48 exercícios', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: /já na biblioteca$/ })).toHaveCount(0);
    await todos.click();
    await page.getByRole('button', { name: 'Importar 48 selecionados' }).click();
    await expect(page.getByText('48 exercícios importados.', { exact: true })).toBeVisible();
    // Continuam no lugar, agora como "Já na biblioteca"; não sobra nada para selecionar.
    await expect(page.getByRole('img', { name: /já na biblioteca$/ })).toHaveCount(48);
    await expect(page.getByRole('button', { name: /^Selecionar todos deste filtro/ })).toHaveCount(0);
    expect((pedidos.find((p) => p.caminho.endsWith('importar-catalogo'))!.corpo as { ids: string[] }).ids).toHaveLength(48);
    await so.click();
    await expect.poll(() => doCatalogo(consultas).at(-1)).toBe('');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('erro ao importar mantém a seleção; busca sem resultado oferece limpar; só leitura não marca nem importa', async ({ page }) => {
  await abrir(page, 1280, { falhar: true });
  await page.getByRole('checkbox', { name: 'Exercício fictício 2', exact: true }).click();
  await page.getByRole('button', { name: 'Importar 1 selecionado' }).click();
  await expect(page.getByText('Falha fictícia no servidor.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Importar 1 selecionado' })).toBeEnabled();
  await expect(page.getByRole('checkbox', { name: 'Exercício fictício 2', exact: true })).toBeChecked();
  await page.getByRole('textbox', { name: 'Buscar no catálogo' }).fill('nada parecido');
  await expect(page.getByText('Nenhum resultado no catálogo')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Limpar seleção' })).toBeVisible();
  await capturar(page, 'catalogo-1280-vazio');
  await page.getByRole('button', { name: 'Limpar busca' }).click();
  await expect(itensDaGrade(page)).toHaveCount(50);
});

test('sem a permissão de alterar a biblioteca: sem caixas nem botões de importar, com a janela', async ({ page }) => {
  await abrir(page, 1280, { permissoes: [...PERMISSOES_TREINADOR.filter((p) => p !== 'BIBLIOTECA_ALTERAR'), 'BIBLIOTECA_LER'] });
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^(Importar|Selecionar)/ })).toHaveCount(0);
  await page.getByText('Exercício fictício 2', { exact: true }).click();
  await expect(janela(page)).toBeVisible();
  await expect(janela(page).getByRole('button', { name: 'Importar este exercício' })).toHaveCount(0);
});

test('trocar para Alimentos e voltar: o foco fica na opção escolhida e a busca não se perde', async ({ page }) => {
  await abrir(page, 1280);
  await page.getByRole('textbox', { name: 'Buscar no catálogo' }).fill('fictício 2');
  const tipo = page.getByRole('radiogroup', { name: 'Catálogo' });
  await tipo.getByRole('radio', { name: 'Alimentos' }).click();
  await expect(tipo.getByRole('radio', { name: 'Alimentos' })).toBeFocused();
  await tipo.getByRole('radio', { name: 'Exercícios' }).click();
  await expect(tipo.getByRole('radio', { name: 'Exercícios' })).toBeFocused();
  await expect(page.getByRole('textbox', { name: 'Buscar no catálogo' })).toHaveValue('fictício 2');
});

if (process.env.CAPTURAS_DIR) {
  for (const largura of [390, 1280]) {
    test(`capturas no tema escuro em ${largura} px`, async ({ page }) => {
      await abrir(page, largura, { tema: 'ESCURO' });
      await page.getByRole('checkbox', { name: 'Exercício fictício 2', exact: true }).click();
      await capturar(page, `catalogo-${largura}-escuro`);
      await page.getByRole('button', { name: 'Ver instruções de Exercício fictício 2', exact: true }).click();
      await capturar(page, `catalogo-${largura}-escuro-janela`);
    });
  }
}
