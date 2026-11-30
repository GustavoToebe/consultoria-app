import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { ConteudoDieta, ItemDieta, PlanoDetalhe } from '../src/api/tipos';
import { MARCA, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Editor de dieta › Complementos na tela larga. Desde 30/11, em duas colunas (a partir de 1280) cada complemento é um item
 * do índice e abre na coluna do editor, com "Como o aluno vê" pela preferência `previaNoEditor` (na Automática, ao lado
 * só com a coluna a partir de 1360: minimizada em 1920, ao lado em 3440; "Prévia" grava Sempre aberta, que abaixo de 1100
 * põe a prévia embaixo). Orientações em duas partes (lista como `listbox` à esquerda e o editor da selecionada à direita)
 * quando a parte do editor tem 720 px ou mais; abaixo disso, edição na própria linha. Na Suplementação o nome na coluna
 * toda, com o link do produto em "Abrir produto" no ⋯ da linha. Empilhado (cartão com abas), como antes. Capturas com
 * `E2E_CAPTURAS`: `<base>/complementos-<aba>-<largura>-<tema>.png`. Só dados fictícios.
 */
const BASE = process.env.E2E_CAPTURAS;
const PLANO_ID = 'p0000000-0000-4000-8000-0000000000d1';
const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000d2';
type Tema = 'ESCURO' | 'CLARO';

const item = (uid: string, nome: string): ItemDieta =>
  ({ uid, alimentoId: null, nome, quantidade: 100, unidade: 'g', kcal: 120, proteina: 5, carboidrato: 20, gordura: 2, manual: false });

const TEXTO_LONGO = Array.from({ length: 14 }, (_, i) => `Linha fictícia ${i + 1} da orientação, para ver o campo crescer com o texto.`).join('\n');

const CONTEUDO: ConteudoDieta = {
  objetivo: null, dataInicio: null, profissional: null, aguaLitros: null, variacoes: [],
  observacoes: 'Evite **frituras** e __refrigerante__.\nNo fim de semana, uma refeição livre.',
  refeicoes: [
    { uid: 'cafe', nome: 'Café da manhã', horario: '07:00', observacao: null, modoDePreparo: null, opcoes: [{ uid: 'ca', rotulo: 'A', itens: [item('pao', 'Pão fictício')] }] },
  ],
  orientacoes: [
    { titulo: 'Hidratação', texto: 'Beba **3 litros** de água por dia.\nComece logo ao __acordar__.' },
    { titulo: 'Preparo', texto: TEXTO_LONGO },
    { titulo: '', texto: 'Texto fictício sem título.' },
  ],
  suplementacao: [
    { uid: 's1', nome: 'Creatina fictícia', dose: '3 g', horario: 'Manhã', observacao: 'Com água', link: 'https://exemplo.com/creatina', cupom: 'TESTE10' },
    { uid: 's2', nome: 'Whey fictício', dose: '30 g', horario: 'Pós-treino', observacao: '', link: null, cupom: null },
  ],
  ergogenicos: null,
};

const detalhe = (rascunho: ConteudoDieta, versao = 1): PlanoDetalhe<ConteudoDieta> => ({
  plano: {
    id: PLANO_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Dieta fictícia', inicio: '2026-11-01', fim: '2026-11-30', ativo: true,
    versaoPublicada: 1, publicadoEm: '2026-11-01T12:00:00Z', rascunhoAlteradoDepoisDePublicar: false, versao,
  },
  rascunho,
  versoes: [{ id: 'v0000000-0000-4000-8000-0000000000d4', numero: 1, publicadoEm: '2026-11-01T12:00:00Z' }],
});

async function abrir(page: Page, { largura, conteudo = CONTEUDO, tema = 'ESCURO' }: { largura: number; conteudo?: ConteudoDieta; tema?: Tema }) {
  await page.setViewportSize({ width: largura, height: 1100 });
  await page.addInitScript(([usuario, prefs]) => {
    try { localStorage.setItem(`treinos:${usuario}:preferencias`, JSON.stringify(prefs)); } catch { /* sem armazenamento */ }
  }, [TREINADOR.id, { tema, contraste: 'PADRAO', larguraConteudo: 'AUTOMATICA' }] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'DIETA_LER', 'DIETA_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /alimentos': { corpo: [] },
    'GET /consultoria': { corpo: { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /planos-dieta/${PLANO_ID}`]: { corpo: detalhe(conteudo) },
    [`PUT /planos-dieta/${PLANO_ID}/rascunho`]: { corpo: detalhe(conteudo, 2) },
  });
  await page.goto(`/treinador/dietas/${PLANO_ID}`);
  await expect(page.getByRole('heading', { name: 'Complementos' })).toBeVisible({ timeout: 30_000 });
  return api;
}

/** A partir desta janela (menu aberto) o editor tem duas colunas e os complementos moram no índice. */
const JANELA_DE_DUAS_COLUNAS = 1280;
/**
 * O complemento aberto: empilhado, o cartão Complementos; em duas colunas, o cartão da coluna do editor (o primeiro: com
 * a prévia do aluno aberta, os cartões dela ficam dentro dele).
 */
const cartao = (page: Page) => (page.viewportSize()!.width >= JANELA_DE_DUAS_COLUNAS
  ? page.locator('#inspetor-da-dieta').getByTestId('cartao').first()
  : page.getByTestId('cartao').filter({ has: page.getByRole('heading', { name: 'Complementos' }) }));
const aba = (page: Page, nome: RegExp) => page.getByRole('tab', { name: nome });
const indice = (page: Page) => page.getByRole('group', { name: 'Complementos do plano' });
/** Item do índice pelo nome acessível inteiro ("Orientações, 3 orientações"). */
const itemDoIndice = (page: Page, rotulo: string) => indice(page).getByRole('button', { name: rotulo, exact: true });

/** Abre o complemento pelo item do índice (duas colunas): ele vai para a coluna do editor. */
async function abrirComplemento(page: Page, nome: 'Orientações' | 'Observações' | 'Suplementação') {
  await indice(page).getByRole('button', { name: new RegExp(`^${nome},`) }).click();
  await expect(cartao(page).getByRole('heading', { name: nome, exact: true }).first()).toBeVisible();
}

/** Na Automática a prévia nasce minimizada com a coluna abaixo de 1360 (1920); o "Prévia" a abre (grava Sempre aberta). */
async function mostrarPrevia(page: Page) {
  await expect(previa(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Mostrar prévia para o aluno' }).click();
  await expect(previa(page)).toBeVisible();
}

/**
 * A parte do editor do complemento com a prévia minimizada: o conteúdo do cartão (sem borda nem recuo). O cartão com
 * título não tem recuo próprio (a faixa do título vai rente às bordas): o recuo fica no corpo, o último filho.
 */
const parteDoEditor = (page: Page) => cartao(page).evaluate((cartao) => {
  const px = (v: string) => parseFloat(v) || 0;
  const interna = (e: Element) => {
    const cs = getComputedStyle(e);
    return e.getBoundingClientRect().width - px(cs.borderLeftWidth) - px(cs.borderRightWidth) - px(cs.paddingLeft) - px(cs.paddingRight);
  };
  return px(getComputedStyle(cartao).paddingLeft) > 0 ? interna(cartao) : interna(cartao.lastElementChild!);
});
const lista = (page: Page) => page.getByRole('listbox', { name: 'Orientações da dieta' });
const opcao = (page: Page, n: number) => lista(page).getByRole('option', { name: new RegExp(`^Orientação ${n} de \\d+:`) });
const previa = (page: Page) => page.getByRole('region', { name: 'Como o aluno vê' });
const caixa = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!;

async function capturar(page: Page, nome: string) {
  if (!BASE) return;
  // Janela alta e o cartão no meio: com o topo rente, a barra grudada do editor cobria o título e as abas na captura.
  const antes = page.viewportSize()!;
  await page.setViewportSize({ width: antes.width, height: 1900 });
  await cartao(page).evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  await cartao(page).screenshot({ path: path.join(BASE, `${nome}.png`) });
  await page.setViewportSize(antes);
}

for (const largura of [1920, 3440]) {
  test(`orientações lado a lado: lista, editor e prévia formatada; teclado e remover (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, { largura });
    await abrirComplemento(page, 'Orientações');
    // "Sem título" não marca o item do índice (o aviso fica só no campo).
    await expect(itemDoIndice(page, 'Orientações, 3 orientações')).toHaveAttribute('aria-current', 'true');
    await expect(lista(page).getByRole('option')).toHaveCount(3);
    await expect(opcao(page, 1)).toHaveAttribute('aria-selected', 'true');
    // Foco móvel: só a selecionada entra no Tab.
    await expect(opcao(page, 1)).toHaveAttribute('tabindex', '0');
    await expect(opcao(page, 2)).toHaveAttribute('tabindex', '-1');
    await expect(page.getByLabel('Título da orientação 1')).toHaveValue('Hidratação');

    // A lista fica com ~40% e o editor com ~60% das Orientações (a prévia, quando ao lado, fica fora das duas).
    const l = await caixa(lista(page));
    const ed = await caixa(page.getByRole('group', { name: 'Editando orientação 1' }));
    const orientacoes = ed.x + ed.width - l.x;
    expect(l.width / orientacoes).toBeGreaterThan(0.3);
    expect(l.width / orientacoes).toBeLessThan(0.45);

    // Prévia: as peças do aluno, com negrito e sublinhado aplicados e sem os marcadores; a selecionada com aria-current.
    if (largura === 1920) await mostrarPrevia(page);
    const p = previa(page);
    await expect(p.getByRole('heading', { name: 'Orientações' })).toBeVisible();
    await expect(p.getByText('3 litros', { exact: true })).toHaveCSS('font-family', /Bold|Negrito|700/i);
    await expect(p.getByText('acordar', { exact: true })).toHaveCSS('text-decoration-line', 'underline');
    await expect(p.getByText(/\*\*|__/)).toHaveCount(0);
    await expect(p.locator('[aria-current="true"]')).toHaveCount(1);
    await expect(p.locator('[aria-current="true"]')).toContainText('Hidratação');

    // Em 1920 (Sempre aberta, coluna abaixo de 1100) a prévia vem embaixo do editor; em 3440 (Automática), ao lado.
    const editor = await caixa(page.getByRole('group', { name: 'Editando orientação 1' }));
    const pv = await caixa(p);
    if (largura === 1920) expect(pv.y).toBeGreaterThan(editor.y + editor.height - 1);
    else expect(pv.x).toBeGreaterThan(editor.x + editor.width - 1);
    await capturar(page, `complementos-orientacoes-${largura}-escuro`);

    // Teclado: ↓ seleciona e foca a próxima; o editor e o destaque da prévia acompanham.
    await opcao(page, 1).focus();
    await page.keyboard.press('ArrowDown');
    await expect(opcao(page, 2)).toHaveAttribute('aria-selected', 'true');
    await expect(opcao(page, 2)).toBeFocused();
    await expect(page.getByLabel('Título da orientação 2')).toHaveValue('Preparo');
    await expect(p.locator('[aria-current="true"]')).toContainText('Preparo');
    // Texto longo (14 linhas): o campo cresce até mostrar tudo, sem rolar (não fica nas 8 linhas iniciais).
    const texto = page.getByLabel('Texto da orientação 2');
    expect((await caixa(texto)).height).toBeGreaterThan(260);
    expect(await texto.evaluate((e) => e.scrollHeight <= e.clientHeight + 1)).toBe(true);
    await page.keyboard.press('End');
    await expect(opcao(page, 3)).toBeFocused();

    // Sem título: o aviso só no campo Título, uma vez.
    await expect(page.getByText('Sem título: o aluno lê o texto sem um nome em cima.')).toHaveCount(1);
    await expect(page.getByLabel('Título da orientação 3')).toHaveAccessibleDescription('Sem título: o aluno lê o texto sem um nome em cima.');

    // Remover a selecionada seleciona a vizinha (a última sai, a anterior fica).
    await page.getByRole('button', { name: 'Mais ações de orientação 3' }).click();
    await page.getByRole('button', { name: /^Excluir orientação/ }).click();
    await expect(lista(page).getByRole('option')).toHaveCount(2);
    await expect(opcao(page, 2)).toHaveAttribute('aria-selected', 'true');

    // Adicionar: a nova entra selecionada, com o foco no título; a prévia não a mostra enquanto está vazia.
    await page.getByRole('button', { name: 'Adicionar orientação' }).click();
    await expect(page.getByLabel('Título da orientação 3')).toBeFocused();
    await expect(p.locator('[aria-current="true"]')).toHaveCount(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`observações com a prévia formatada (embaixo em 1920, ao lado em 3440); vazio diz "Nada para mostrar ainda" (${largura}px)`, async ({ page }) => {
    await abrir(page, { largura });
    await abrirComplemento(page, 'Observações');
    const campo = page.getByLabel('Observações (opcional)');
    if (largura === 1920) await mostrarPrevia(page);
    const p = previa(page);
    await expect(p.getByRole('heading', { name: 'Observações' })).toBeVisible();
    await expect(p.getByText('frituras', { exact: true })).toHaveCSS('font-family', /Bold|Negrito|700/i);
    const cc = await caixa(campo);
    const pc = await caixa(p);
    // Em 1920 (Sempre aberta, coluna abaixo de 1100) embaixo do campo; em 3440 (Automática), ao lado.
    if (largura === 1920) expect(pc.y).toBeGreaterThan(cc.y + cc.height);
    else expect(pc.x).toBeGreaterThan(cc.x + cc.width);
    // A prévia na largura de um celular (a do aluno), nos dois lugares (`ComPrevia`: 340 a 420).
    expect(pc.width).toBeGreaterThanOrEqual(340);
    expect(pc.width).toBeLessThanOrEqual(421);
    await expect(page.getByText('O aluno lê junto com a dieta, com as quebras de linha.')).toHaveCount(0);
    await capturar(page, `complementos-observacoes-${largura}-escuro`);
    await campo.fill('');
    await expect(p.getByText('Nada para mostrar ainda')).toBeVisible();
  });

  test(`suplementação: o nome ocupa a coluna toda e o link é "Abrir produto" no ⋯ da linha, só quando há link (${largura}px)`, async ({ page }) => {
    await abrir(page, { largura });
    await abrirComplemento(page, 'Suplementação');
    const nome1 = await caixa(page.getByLabel('Nome do suplemento 1'));
    const nome2 = await caixa(page.getByLabel('Nome do suplemento 2'));
    // Os dois campos do nome têm a mesma largura (com link ou sem) e vão até a coluna da Dose: o vão nome → dose é o mesmo
    // da dose → horário (nenhum ícone nem coluna vazia ao lado do nome).
    expect(Math.abs(nome1.width - nome2.width)).toBeLessThan(1);
    for (const n of [1, 2]) {
      const nome = n === 1 ? nome1 : nome2;
      const dose = await caixa(page.getByLabel(`Dose prescrita do suplemento ${n}`));
      const horario = await caixa(page.getByLabel(`Horário do suplemento ${n}`));
      expect(Math.abs((dose.x - (nome.x + nome.width)) - (horario.x - (dose.x + dose.width)))).toBeLessThan(1);
    }
    // As colunas alinham em todas as linhas.
    for (const campo of ['Dose prescrita', 'Horário', 'Observação']) {
      const a = await caixa(page.getByLabel(`${campo} do suplemento 1`));
      const b = await caixa(page.getByLabel(`${campo} do suplemento 2`));
      expect(Math.abs(a.x - b.x)).toBeLessThan(1);
    }
    await capturar(page, `complementos-suplementacao-${largura}-escuro`);
    // "Abrir produto" só no ⋯ da linha com link (a 1), nunca fora dele.
    const excluir = page.getByRole('button', { name: /^Excluir suplemento/ });
    const abrirProduto = page.getByRole('button', { name: /^Abrir produto/ });
    await expect(abrirProduto).toHaveCount(0);
    await page.getByRole('button', { name: 'Mais ações de Creatina fictícia' }).click();
    await expect(excluir).toBeVisible();
    await expect(abrirProduto).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(excluir).toHaveCount(0);
    await page.getByRole('button', { name: 'Mais ações de Whey fictício' }).click();
    await expect(excluir).toBeVisible();
    await expect(abrirProduto).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(excluir).toHaveCount(0);
  });

  test(`capturas no tema claro, os três complementos (${largura}px)`, async ({ page }) => {
    test.skip(!BASE, 'só com E2E_CAPTURAS');
    await abrir(page, { largura, tema: 'CLARO' });
    await abrirComplemento(page, 'Orientações');
    await capturar(page, `complementos-orientacoes-${largura}-claro`);
    await abrirComplemento(page, 'Observações');
    await capturar(page, `complementos-observacoes-${largura}-claro`);
    await abrirComplemento(page, 'Suplementação');
    await capturar(page, `complementos-suplementacao-${largura}-claro`);
  });
}

test('orientações vazias na tela larga: sem editor, prévia com "Nada para mostrar ainda" (1920px)', async ({ page }) => {
  await abrir(page, { largura: 1920, conteudo: { ...CONTEUDO, orientacoes: [] } });
  await expect(itemDoIndice(page, 'Orientações, Nenhuma ainda')).toBeVisible();
  await abrirComplemento(page, 'Orientações');
  await expect(page.getByText(/^Nenhuma orientação ainda/)).toBeVisible();
  await mostrarPrevia(page);
  await expect(previa(page).getByText('Nada para mostrar ainda')).toBeVisible();
  await expect(page.getByLabel(/^Título da orientação/)).toHaveCount(0);
  await capturar(page, 'complementos-orientacoes-vazias-1920-escuro');
  await page.getByRole('button', { name: 'Adicionar orientação' }).click();
  await expect(page.getByLabel('Título da orientação 1')).toBeFocused();
  await expect(opcao(page, 1)).toHaveAttribute('aria-selected', 'true');
});

test('texto acima do limite: contador em perigo, erro no campo e o item do índice marcado (1920px)', async ({ page }) => {
  await abrir(page, { largura: 1920, conteudo: { ...CONTEUDO, orientacoes: [{ titulo: 'Longa', texto: 'x'.repeat(2001) }] } });
  await expect(itemDoIndice(page, 'Orientações, 1 orientação, pendente: corrigir')).toBeVisible();
  await abrirComplemento(page, 'Orientações');
  await expect(page.getByText('Até 2.000 caracteres.')).toBeVisible();
  await expect(page.getByText('2.001/2.000')).toBeVisible();
  await capturar(page, 'complementos-orientacoes-erro-1920-escuro');
});

// O limite das Orientações lado a lado (30/11): a parte do editor do complemento (a coluna do editor sem a prévia ao
// lado), medida no próprio cartão, a partir de 720 px; não depende mais da coluna do Total do dia. Em 1280 (menu aberto)
// ela tem uns 690 e a troca fica perto de 1310; nessas janelas a coluna não chega a 1360, então na Automática a prévia
// fica minimizada e a parte do editor é o cartão todo. 1400 tem lado a lado sem o Total; 1880, com ele.
test('limite das Orientações lado a lado: a parte do editor a partir de 720 px, com ou sem o Total e a prévia ao lado', async ({ page }) => {
  await abrir(page, { largura: 1280 });
  await abrirComplemento(page, 'Orientações');
  for (const janela of [1280, 1300, 1305, 1310, 1315, 1320, 1330, 1340, 1400, 1880]) {
    await page.setViewportSize({ width: janela, height: 1100 });
    await page.waitForTimeout(300);
    await expect(previa(page), `janela ${janela}`).toHaveCount(0);
    const parte = await parteDoEditor(page);
    // Em cima da régua (meio pixel de arredondamento) não dá para dizer de que lado cai.
    if (Math.abs(parte - 720) >= 1) {
      await expect(lista(page), `janela ${janela}, parte do editor ${parte}`).toHaveCount(parte >= 720 ? 1 : 0);
      // Sem a lista ao lado, a edição é na própria linha.
      await expect(page.getByRole('button', { name: /^Orientação 1 de 3:/ }), `janela ${janela}`).toHaveCount(parte >= 720 ? 0 : 1);
    }
    const total = await page.getByTestId('coluna-total-dieta').count();
    if (janela === 1280) {
      expect(parte).toBeLessThan(720);
      expect(total).toBe(0);
    }
    if (janela === 1400) {
      expect(parte).toBeGreaterThanOrEqual(720);
      expect(total).toBe(0);
    }
    if (janela === 1880) {
      expect(parte).toBeGreaterThanOrEqual(720);
      expect(total).toBe(1);
    }
  }

  // Com a prévia ao lado (Sempre aberta, a partir de 1100 de cartão) ela sai da parte do editor: a régua é o cartão menos
  // a prévia (420 de teto mais o vão de 24, `PREVIA_AO_LADO`), então um cartão de 1130 ainda edita na linha e um de
  // 1200 já abre lado a lado. Larga, com o Total: o cartão mede uns janela − 1010.
  await page.getByRole('button', { name: 'Mostrar prévia para o aluno' }).click();
  for (const janela of [1880, 2140, 2150, 2190, 2200, 2300]) {
    await page.setViewportSize({ width: janela, height: 1100 });
    await page.waitForTimeout(300);
    await expect(previa(page), `janela ${janela}`).toBeVisible();
    const cartaoTodo = await parteDoEditor(page);
    const aoLado = cartaoTodo >= 1100;
    if (Math.abs(cartaoTodo - 1100) >= 1) {
      // Ao lado, a prévia começa acima do "Adicionar orientação" (fim da lista); embaixo, depois dele.
      const pv = await caixa(previa(page));
      const adicionar = await caixa(page.getByRole('button', { name: 'Adicionar orientação' }));
      expect(pv.y < adicionar.y, `janela ${janela}, cartão ${cartaoTodo}`).toBe(aoLado);
    }
    const parte = aoLado ? cartaoTodo - (420 + 24) : cartaoTodo;
    if (Math.abs(parte - 720) >= 1) {
      await expect(lista(page), `janela ${janela}, parte do editor ${parte}`).toHaveCount(parte >= 720 ? 1 : 0);
      await expect(page.getByRole('button', { name: /^Orientação 1 de 3:/ }), `janela ${janela}`).toHaveCount(parte >= 720 ? 0 : 1);
    }
    // Os dois lados da régua com a prévia ao lado: cartão largo o bastante sozinho, mas a parte do editor não.
    if (janela === 2140) {
      expect(aoLado).toBe(true);
      expect(cartaoTodo).toBeGreaterThanOrEqual(720);
      expect(parte).toBeLessThan(720);
    }
    if (janela === 2300) {
      expect(aoLado).toBe(true);
      expect(parte).toBeGreaterThanOrEqual(720);
    }
  }
});

// Empilhado (abaixo de duas colunas): como antes (edição na própria linha, sem listbox nem prévia); a aba não avisa o "Sem título".
for (const largura of [1024, 390]) {
  test(`orientações abaixo da larga continuam na linha, sem prévia (${largura}px)`, async ({ page }) => {
    await abrir(page, { largura });
    await expect(lista(page)).toHaveCount(0);
    await expect(previa(page)).toHaveCount(0);
    await expect(aba(page, /^Orientações \(3\)$/)).toBeVisible();
    await page.getByRole('button', { name: /^Orientação 3 de 3: sem título/ }).click();
    await expect(page.getByText('Sem título: o aluno lê o texto sem um nome em cima.')).toHaveCount(1);
    await aba(page, /^Observações$/).click();
    await expect(previa(page)).toHaveCount(0);
    await expect(page.getByText('O aluno lê junto com a dieta, com as quebras de linha.')).toBeVisible();
    await capturar(page, `complementos-observacoes-${largura}-escuro`);
  });
}
