import { expect, type Locator, type Page, test } from '@playwright/test';

import type { ConteudoDieta, ConteudoMobilidadeApi, ConteudoQuestionario, PlanoDetalhe, QuestionarioDetalhe } from '../../../src/api/tipos';
import { json } from '../../api-falsa';
import { PLANO_DIETA_DETALHE, PLANO_DIETA_ID, PLANO_MOBILIDADE_DETALHE, PLANO_MOBILIDADE_ID, rotasDieta, rotasMobilidade } from '../fatia-01-treino-dieta';
import { prepararTreinadoraAurora } from '../seed-base-aurora';
import type { ExcecaoTextoProduto } from '../verificador-marketing';
import { QUESTIONARIO_ATUALIZACAO_DETALHE, QUESTIONARIO_ATUALIZACAO_ID } from './dieta-mobilidade-questionario';
import { estado } from './estado';
import { GravadorFluxo, prepararPaginaParaVideo } from './gravador-fluxo';

/**
 * Capturas para vídeo do grupo dieta-mobilidade (painel 1920×1080 @2, escuro, aluno Lucas Almeida):
 * P06 refeição com substituições, P07 mobilidade no painel (rotina vazia até pronta) e P08 questionário de atualização.
 * O painel parte de uma cópia reduzida do plano da fatia 01 e termina igual a ele (estado final único do D01).
 */

test.use({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 2,
  colorScheme: 'dark',
  contextOptions: { reducedMotion: 'reduce' },
});

/** Rola o contêiner que rola de verdade até o topo de `alvo` ficar em `y` (pixels CSS da janela). */
async function rolarAte(alvo: Locator, y: number): Promise<void> {
  await alvo.first().evaluate((el, topo) => {
    let pai = el.parentElement;
    while (pai) {
      const s = getComputedStyle(pai);
      if (/(auto|scroll)/.test(s.overflowY) && pai.scrollHeight > pai.clientHeight) break;
      pai = pai.parentElement;
    }
    const c = pai ?? document.scrollingElement ?? document.documentElement;
    c.scrollTop += el.getBoundingClientRect().top - topo;
  }, y);
  await alvo.page().waitForTimeout(300);
}

/**
 * Sem a ancoragem de rolagem do navegador: o item que entra (ou sai) no fim da lista não desloca o que está acima dele, e a
 * posição fica a mesma entre os quadros (regra do roteiro). Só a janela da captura; o produto não muda.
 */
async function semAncoragemDeRolagem(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const aplicar = () => {
      if (document.getElementById('estilo-video-ancora')) return;
      const el = document.createElement('style');
      el.id = 'estilo-video-ancora';
      el.textContent = '*{overflow-anchor:none!important}';
      (document.head ?? document.documentElement).appendChild(el);
    };
    if (document.documentElement) aplicar();
    document.addEventListener('DOMContentLoaded', aplicar);
  });
}

/** Lê ou põe a rolagem do contêiner que rola de verdade (o maior com excesso, a mesma regra do gravador). */
async function rolagem(page: Page, y?: number): Promise<number> {
  const valor = await page.evaluate((novo) => {
    let melhor: Element | null = null;
    for (const e of Array.from(document.querySelectorAll('*'))) {
      if (!/(auto|scroll)/.test(getComputedStyle(e).overflowY)) continue;
      if (e.scrollHeight - e.clientHeight > 1 && (!melhor || e.scrollHeight > melhor.scrollHeight)) melhor = e;
    }
    const c = melhor ?? document.scrollingElement ?? document.documentElement;
    if (novo !== null) c.scrollTop = novo;
    return c.scrollTop;
  }, y ?? null);
  if (y !== undefined) await page.waitForTimeout(300);
  return valor;
}

async function rolarAoTopo(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    for (const el of Array.from(document.querySelectorAll('*'))) if (el instanceof HTMLElement && el.scrollTop > 0) el.scrollTop = 0;
  });
  await page.waitForTimeout(300);
}

// ---- P06: refeição com substituições ----

const ROTA_DIETA = `GET /planos-dieta/${PLANO_DIETA_ID}`;

/** O plano final (o mesmo da fatia 01) e a cópia de partida: Almoço sem a Opção C e a Opção A sem o azeite. */
function dietasP06() {
  const final = structuredClone(PLANO_DIETA_DETALHE);
  const inicial = structuredClone(final);
  const almoco = inicial.rascunho.refeicoes.find((r) => r.uid === 'ref-almoco')!;
  const opcaoC = almoco.opcoes.splice(2, 1)[0];
  const azeite = almoco.opcoes[0].itens.pop()!;
  return { final: final.rascunho, inicial, azeite, opcaoC };
}

/** Adiciona um alimento da biblioteca na opção aberta e ajusta a quantidade (o item entra aberto com a porção base). */
async function adicionarAlimento(page: Page, nome: string, quantidade: number): Promise<void> {
  await page.getByTestId('novo-alimento').click();
  await page.getByRole('option', { name: new RegExp(`^${nome},`) }).click();
  await page.getByRole('button', { name: 'Adicionar alimento', exact: true }).click();
  const aberto = page.getByTestId('alimento-aberto');
  await expect(aberto).toBeVisible();
  await aberto.getByLabel('Quantidade', { exact: true }).fill(String(quantidade));
  await aberto.getByRole('button', { name: /^Fechar edição de / }).click();
  await expect(page.getByTestId('alimento-aberto')).toHaveCount(0);
}

test('P06 — Refeição com substituições', async ({ page }) => {
  const { final, inicial, azeite, opcaoC } = dietasP06();
  const salvo = estado<ConteudoDieta | null>(null);
  await prepararPaginaParaVideo(page);
  await semAncoragemDeRolagem(page);
  const api = await prepararTreinadoraAurora(page, {
    menuRecolhido: false,
    larguraConteudo: 'AUTOMATICA',
    rotasExtras: {
      ...rotasDieta(),
      [ROTA_DIETA]: { corpo: inicial },
      [`PUT /planos-dieta/${PLANO_DIETA_ID}/rascunho`]: (pedido, route) => {
        salvo.valor = (pedido.corpo as { conteudo: ConteudoDieta }).conteudo;
        return json(route, { ...inicial, rascunho: salvo.valor, plano: { ...inicial.plano, rascunhoAlteradoDepoisDePublicar: true } });
      },
    },
  });
  await page.goto(`/treinador/dietas/${PLANO_DIETA_ID}/editar`);
  await expect(page.getByRole('heading', { name: /^Refeições \(5\)/ })).toBeVisible();
  await page.getByRole('group', { name: 'Refeições do plano' }).getByRole('button', { name: /Almoço/i }).click();
  // O primeiro alimento abre sozinho; fechado, a opção cabe inteira na janela.
  const fecharArroz = page.getByRole('button', { name: 'Fechar edição de Arroz branco cozido' });
  if (await fecharArroz.isVisible().catch(() => false)) await fecharArroz.click();
  await expect(page.getByTestId('alimento-aberto')).toHaveCount(0);

  const g = new GravadorFluxo(page, {
    id: 'P06',
    nomeCurto: 'refeicao-com-substituicoes',
    titulo: 'Refeição com substituições',
    superficie: 'painel',
    api,
  });
  const cartao = page.getByTestId('medida-da-refeicao');
  // Título e ladrilhos do "Total do dia" (a parte que muda com o alimento).
  const totalDoDia = [
    page.getByText('Total do dia', { exact: true }).first(),
    page.getByRole('listitem', { name: /^Calorias:/ }),
    page.getByRole('listitem', { name: /^Fibra:/ }),
  ];
  const totalDaOpcao = page.getByRole('group', { name: 'Total da opção A' });

  // Subtotal da refeição no cabeçalho do cartão (a opção A, a que entra no Total do dia).
  const subtotal = page.getByRole('group', { name: /^Subtotal da refeição/ });
  // Ao abrir o Almoço o editor rola sozinho até o cartão (com animação, e o ponto varia): a posição do fluxo é a de
  // "Refeições (5)" logo abaixo da barra, com o cartão inteiro do Almoço e o Total do dia à vista.
  await page.waitForTimeout(800);
  await rolarAte(page.getByRole('heading', { name: /^Refeições \(5\)/ }), 88);
  const posicaoDoFluxo = await rolagem(page);

  await g.quadro({
    passo: 'refeicao-aberta',
    descricao: 'Almoço aberto no editor de dieta do Lucas: Opções A e B, a A ainda sem o azeite',
    foco: cartao,
  });

  await g.quadro({
    passo: 'macros-antes',
    descricao: 'Macros da Opção A (subtotal da refeição) e Total do dia antes de adicionar o alimento',
    foco: [...totalDoDia, subtotal],
    toque: page.getByTestId('novo-alimento'),
  });

  await page.getByTestId('novo-alimento').click();
  const escolherAzeite = page.getByRole('option', { name: new RegExp(`^${azeite.nome},`) });
  await expect(escolherAzeite).toBeVisible();
  await g.quadro({
    passo: 'escolher-alimento',
    descricao: 'Folha "Escolher alimento" com a biblioteca da consultoria',
    foco: page.getByRole('dialog').last(),
    toque: escolherAzeite,
  });

  await escolherAzeite.click();
  await page.getByRole('button', { name: 'Adicionar alimento', exact: true }).click();
  const aberto = page.getByTestId('alimento-aberto');
  await expect(aberto).toBeVisible();
  const quantidade = aberto.getByLabel('Quantidade', { exact: true });
  await g.quadro({
    passo: 'alimento-adicionado',
    descricao: `${azeite.nome} entra na Opção A com a porção base, aberto para ajustar`,
    foco: aberto,
    toque: quantidade,
  });

  await quantidade.fill(String(azeite.quantidade));
  await g.quadro({
    passo: 'quantidade',
    descricao: `Quantidade do azeite ajustada para ${azeite.quantidade} g`,
    foco: quantidade,
    digitado: String(azeite.quantidade),
  });

  // O total do dia volta ao do plano final (2665 kcal, o mesmo da rodada 1 e do app do aluno).
  await expect(page.getByRole('listitem', { name: /^Calorias: 2665 kcal/ })).toBeVisible();
  const novaOpcao = page.getByRole('button', { name: 'Adicionar opção em 12:30 · Almoço' });
  await g.quadro({
    passo: 'macros-depois',
    descricao: 'Macros da Opção A e Total do dia depois do azeite',
    foco: [...totalDoDia, totalDaOpcao],
  });

  // O editor rolou sozinho até o alimento novo; volta à posição das opções para criar a substituição.
  await rolagem(page, posicaoDoFluxo);
  await g.quadro({
    passo: 'rolar-ate-as-opcoes',
    descricao: 'Rolado de volta à posição do começo, com as opções do Almoço e o "+ Nova opção" à vista',
    foco: page.getByRole('tablist').first(),
    toque: novaOpcao,
  });

  await novaOpcao.click();
  await expect(page.getByText('Nenhum alimento nesta opção ainda.', { exact: false })).toBeVisible();
  await g.quadro({
    passo: 'nova-opcao',
    descricao: 'Opção C criada, vazia: a substituição que o aluno pode escolher no lugar do almoço',
    foco: page.getByTestId('opcoes-da-refeicao'),
    toque: page.getByTestId('novo-alimento'),
  });

  // Primeiro alimento da substituição com o toque registrado; os demais entram fora de quadro.
  const [primeiro, ...resto] = opcaoC.itens;
  await page.getByTestId('novo-alimento').click();
  const escolherPrimeiro = page.getByRole('option', { name: new RegExp(`^${primeiro.nome},`) });
  await expect(escolherPrimeiro).toBeVisible();
  await g.quadro({
    passo: 'escolher-alimento-da-substituicao',
    descricao: 'Folha "Escolher alimento" para a Opção C',
    foco: page.getByRole('dialog').last(),
    toque: escolherPrimeiro,
  });
  await escolherPrimeiro.click();
  await page.getByRole('button', { name: 'Adicionar alimento', exact: true }).click();
  const abertoNaC = page.getByTestId('alimento-aberto');
  await expect(abertoNaC).toBeVisible();
  await g.quadro({
    passo: 'primeiro-alimento-da-substituicao',
    descricao: `${primeiro.nome} é o primeiro alimento da Opção C`,
    foco: abertoNaC,
  });
  await abertoNaC.getByLabel('Quantidade', { exact: true }).fill(String(primeiro.quantidade));
  await abertoNaC.getByRole('button', { name: /^Fechar edição de / }).click();
  for (const item of resto) await adicionarAlimento(page, item.nome, item.quantidade ?? 0);
  await rolagem(page, posicaoDoFluxo);
  // Mesmos números do plano final da fatia 01 (a Opção C com 728 kcal, como no app do aluno).
  await expect(page.getByRole('tab', { name: /Opção C/ }).first()).toContainText('728 kcal');
  await g.quadro({
    passo: 'substituicao-adicionada',
    descricao: 'Opção C completa (arroz, feijão, patinho, brócolis e azeite): o almoço tem três opções',
    foco: page.getByTestId('opcoes-da-refeicao'),
  });

  await rolarAoTopo(page);
  const listaDeCompras = page.getByRole('button', { name: 'Lista de compras', exact: true });
  await g.quadro({
    passo: 'voltar-ao-topo',
    descricao: 'De volta ao topo do editor: Almoço com as Opções A, B e C e o Total do dia',
    foco: cartao,
    toque: listaDeCompras,
  });

  await listaDeCompras.click();
  await expect(page.getByRole('button', { name: 'Baixar PDF da lista', exact: true })).toBeVisible();
  await expect(page.getByText('Carnes e ovos', { exact: true }).first()).toBeVisible();
  await g.quadro({
    passo: 'lista-de-compras',
    descricao: 'Folha "Lista de compras" da dieta, por semana e por grupo de alimento',
    foco: page.getByRole('dialog').last(),
  });
  await page.getByRole('dialog').last().getByRole('button', { name: 'Fechar', exact: true }).last().click();
  await expect(page.getByRole('button', { name: 'Baixar PDF da lista', exact: true })).toHaveCount(0);
  await g.paginaInteira();
  await g.finalizar();

  // Estado final igual ao plano da fatia 01: o "Salvar rascunho" entrega o conteúdo do editor (comparado sem uids).
  await page.getByRole('button', { name: /^Salvar rascunho/ }).click();
  await expect.poll(() => salvo.valor).not.toBeNull();
  expect(semUidsDieta(salvo.valor!)).toEqual(semUidsDieta(final));
});

function semUidsDieta(c: ConteudoDieta) {
  return c.refeicoes.map((r) => [r.nome, r.opcoes.map((o) => [o.rotulo, o.itens.map((i) => `${i.nome}:${i.quantidade}${i.unidade}`)])]);
}

// ---- P07: mobilidade no painel (rotina vazia até a rotina pronta) ----

const ROTA_MOBILIDADE = `GET /planos-mobilidade/${PLANO_MOBILIDADE_ID}`;
/** O selo "Corrigir" da seção é o estado normal no meio da edição (seção sem item, item sem nome ou prescrição). */
const CORRIGIR: ExcecaoTextoProduto[] = ['selo-corrigir-em-edicao'];

/** O plano final (o mesmo da fatia 01) e o de partida: rascunho nunca publicado, com as orientações e sem seção. */
function mobilidadesP07() {
  const final = structuredClone(PLANO_MOBILIDADE_DETALHE);
  const inicial: PlanoDetalhe<ConteudoMobilidadeApi> = {
    plano: { ...final.plano, ativo: false, versaoPublicada: 0, versaoLiberada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1 },
    rascunho: { orientacoes: final.rascunho.orientacoes, secoes: [] },
    versoes: [],
  };
  return { final: final.rascunho, inicial };
}

function semUidsMobilidade(c: ConteudoMobilidadeApi) {
  return { orientacoes: c.orientacoes, secoes: c.secoes.map((s) => [s.titulo, s.itens.map((i) => [i.nome, i.prescricao, i.videoUrl ?? null])]) };
}

/** Preenche o item aberto `n` da seção escolhida (Nome, Prescrição e Vídeo). */
async function preencherItem(page: Page, n: number, item: ConteudoMobilidadeApi['secoes'][number]['itens'][number]): Promise<void> {
  await page.getByLabel(`Nome do item ${n}`, { exact: true }).fill(item.nome);
  await page.getByLabel(`Prescrição do item ${n}`, { exact: true }).fill(item.prescricao ?? '');
  if (!item.videoUrl) return;
  await page.getByLabel(`Vídeo do item ${n} (link do YouTube, opcional)`, { exact: true }).fill(item.videoUrl);
  // Ao sair do campo o link vira "Vídeo adicionado" e o layout muda: espera isso antes do próximo clique.
  await page.mouse.click(5, 1075);
  await expect(page.getByRole('button', { name: `Trocar vídeo do item ${n}` })).toBeVisible();
}

test('P07 — Mobilidade no painel', async ({ page }) => {
  const { final, inicial } = mobilidadesP07();
  const salvo = estado<ConteudoMobilidadeApi | null>(null);
  await prepararPaginaParaVideo(page);
  await semAncoragemDeRolagem(page);
  const api = await prepararTreinadoraAurora(page, {
    menuRecolhido: false,
    larguraConteudo: 'AUTOMATICA',
    rotasExtras: {
      ...rotasMobilidade(),
      [ROTA_MOBILIDADE]: { corpo: inicial },
      [`PUT /planos-mobilidade/${PLANO_MOBILIDADE_ID}/rascunho`]: (pedido, route) => {
        salvo.valor = (pedido.corpo as { conteudo: ConteudoMobilidadeApi }).conteudo;
        return json(route, { ...inicial, rascunho: salvo.valor });
      },
    },
  });
  await page.goto(`/treinador/mobilidades/${PLANO_MOBILIDADE_ID}/editar`);
  const tituloDaSecao1 = page.getByLabel('Título da seção 1', { exact: true });
  await expect(tituloDaSecao1).toBeVisible();
  // A mobilidade sem seção abre com uma seção sem título e um item em branco (`normalizarMobilidade`).
  const linhaDoItem1 = page.getByRole('button', { name: /^Item 1 de 1: / });
  await expect(linhaDoItem1).toBeVisible();

  const g = new GravadorFluxo(page, {
    id: 'P07',
    nomeCurto: 'mobilidade-no-painel',
    titulo: 'Mobilidade no painel',
    superficie: 'painel',
    api,
  });
  const [sec1, ...outrasSecoes] = final.secoes;
  const titulo1 = sec1.titulo ?? '';
  const indice = page.getByTestId('indice-da-mobilidade');
  const novoItem = page.getByTestId('novo-item');

  await g.quadro({
    excecoesProduto: CORRIGIR,
    passo: 'rotina-vazia',
    descricao: 'Mobilidade nova do Lucas: uma seção sem título com um item em branco',
    foco: [tituloDaSecao1, linhaDoItem1, novoItem],
    toque: tituloDaSecao1,
  });

  await tituloDaSecao1.fill(titulo1);
  await g.quadro({
    excecoesProduto: CORRIGIR,
    passo: 'titulo-da-secao',
    descricao: `Título da seção: ${sec1.titulo}`,
    foco: tituloDaSecao1,
    digitado: titulo1,
  });

  await g.quadro({
    excecoesProduto: CORRIGIR,
    passo: 'secao-nomeada',
    descricao: 'O índice à esquerda já mostra a seção com o nome',
    foco: indice,
    toque: linhaDoItem1,
  });

  await linhaDoItem1.click();
  const itemAberto = page.getByTestId('item-aberto');
  await expect(itemAberto).toBeVisible();
  const [item1, item2, ...restoSec1] = sec1.itens;
  const nome1 = page.getByLabel('Nome do item 1', { exact: true });
  await g.quadro({
    excecoesProduto: CORRIGIR,
    passo: 'primeiro-item-aberto',
    descricao: 'Primeiro item da seção, aberto para preencher',
    foco: itemAberto,
    toque: nome1,
  });

  await nome1.fill(item1.nome);
  await g.quadro({ excecoesProduto: CORRIGIR, passo: 'nome-do-item', descricao: `Nome do item: ${item1.nome}`, foco: nome1, digitado: item1.nome });

  const prescricao1 = page.getByLabel('Prescrição do item 1', { exact: true });
  await prescricao1.fill(item1.prescricao ?? '');
  await g.quadro({ passo: 'prescricao', descricao: `Prescrição: ${item1.prescricao}`, foco: prescricao1, digitado: item1.prescricao ?? '' });

  const video1 = page.getByLabel('Vídeo do item 1 (link do YouTube, opcional)', { exact: true });
  await video1.fill(item1.videoUrl ?? '');
  // Fora do campo (o gravador tira o foco), o link vira "Vídeo adicionado"; a miniatura do YouTube não sai da máquina e
  // fica a caixa neutra com o ▶.
  await page.mouse.click(5, 1075);
  await expect(itemAberto.getByText('Vídeo adicionado', { exact: true })).toBeVisible();
  await expect(itemAberto.getByTestId('miniatura-do-video').locator('img')).toHaveCount(0);
  const fecharItem1 = page.getByRole('button', { name: 'Fechar edição do item 1' });
  await g.quadro({
    passo: 'item-configurado',
    descricao: 'Link do YouTube colado: item configurado com nome, prescrição e vídeo',
    foco: itemAberto,
    digitado: item1.videoUrl ?? '',
    toque: fecharItem1,
  });

  // Fechado, o item vira uma linha e o "Novo item" sobe para dentro da janela.
  await fecharItem1.click();
  await expect(page.getByTestId('item-aberto')).toHaveCount(0);
  const linhaPronta = page.getByRole('button', { name: /^Item 1 de 1: / });
  await g.quadro({
    passo: 'item-fechado',
    descricao: 'O primeiro item fecha numa linha com nome, prescrição e vídeo',
    foco: linhaPronta,
    toque: novoItem,
  });

  await novoItem.click();
  await expect(page.getByLabel('Nome do item 2', { exact: true })).toBeVisible();
  await g.quadro({
    excecoesProduto: CORRIGIR,
    passo: 'segundo-item-adicionado',
    descricao: 'Segundo item adicionado e aberto para preencher, abaixo do primeiro',
    foco: page.getByTestId('item-aberto'),
  });

  // Fora de quadro: o resto da seção 1 e as seções 2 e 3, até o plano igual ao da fatia 01.
  await preencherItem(page, 2, item2);
  for (const [i, item] of restoSec1.entries()) {
    await novoItem.click();
    await preencherItem(page, i + 3, item);
  }
  await page.getByRole('button', { name: /^Fechar edição do item / }).click();
  for (const [si, sec] of outrasSecoes.entries()) {
    await page.getByTestId('adicionar-secao').getByRole('button', { name: 'Adicionar seção' }).click();
    await page.getByLabel(`Título da seção ${si + 2}`, { exact: true }).fill(sec.titulo ?? '');
    // A seção nova já nasce com um item em branco (fechado): o primeiro abre pela linha dele, os outros pelo "Novo item".
    for (const [i, item] of sec.itens.entries()) {
      if (i === 0) await page.getByRole('button', { name: /^Item 1 de 1: / }).click();
      else await page.getByTestId('novo-item').click();
      await preencherItem(page, i + 1, item);
    }
    await page.getByRole('button', { name: /^Fechar edição do item / }).click();
  }
  await indice.getByText(titulo1, { exact: false }).first().click();
  await expect(tituloDaSecao1).toHaveValue(titulo1);
  await rolarAoTopo(page);
  const verComoAluno = page.getByRole('button', { name: 'Ver como o aluno vê' });
  await g.quadro({
    passo: 'rotina-pronta',
    descricao: 'Rotina pronta: três seções com três itens cada, a primeira aberta no editor e o Resumo à direita',
    foco: [indice, page.getByLabel('Título da seção 1', { exact: true })],
    toque: verComoAluno,
  });

  await verComoAluno.click();
  await expect(page.getByTestId('previa-da-mobilidade')).toBeVisible();
  await g.quadro({
    passo: 'previa-do-aluno',
    descricao: 'Painel "Como o aluno vê": orientações e as seções como no app do aluno',
    foco: page.getByRole('dialog').last(),
  });

  await page.getByRole('dialog').last().getByRole('button', { name: /^Fechar/ }).first().click();
  await expect(page.getByTestId('previa-da-mobilidade')).toHaveCount(0);
  await g.paginaInteira();
  await g.finalizar();

  await page.getByRole('button', { name: /^Salvar rascunho/ }).click();
  await expect.poll(() => salvo.valor).not.toBeNull();
  expect(semUidsMobilidade(salvo.valor!)).toEqual(semUidsMobilidade(final));
});

// ---- P08: questionário de atualização (lista de perguntas, adicionando uma pergunta, pronto) ----

/** O questionário da fatia 02 sem a pergunta de comentários livres (o fluxo a adiciona) e a pergunta que entra. */
function questionariosP08() {
  const final = structuredClone(QUESTIONARIO_ATUALIZACAO_DETALHE);
  const inicial = structuredClone(final);
  const pergunta = inicial.rascunho.secoes[2].perguntas.pop();
  if (!pergunta) throw new Error('A seção "Comentários livres" da fatia 02 mudou.');
  return { final: final.rascunho, inicial, pergunta };
}

function semIdsQuestionario(c: ConteudoQuestionario) {
  return c.secoes.map((s) => [s.titulo, s.perguntas.map((p) => [p.tipo, p.rotulo, p.obrigatoria])]);
}

test('P08 — Questionário de atualização', async ({ page }) => {
  const { final, inicial, pergunta } = questionariosP08();
  const salvo = estado<ConteudoQuestionario | null>(null);
  await prepararPaginaParaVideo(page);
  await semAncoragemDeRolagem(page);
  const api = await prepararTreinadoraAurora(page, {
    rotasExtras: {
      [`GET /questionarios/${QUESTIONARIO_ATUALIZACAO_ID}`]: { corpo: inicial },
      [`PUT /questionarios/${QUESTIONARIO_ATUALIZACAO_ID}`]: (pedido, route) => {
        salvo.valor = (pedido.corpo as { conteudo: ConteudoQuestionario }).conteudo;
        const detalhe: QuestionarioDetalhe = {
          ...inicial,
          rascunho: salvo.valor,
          versao: inicial.versao + 1,
          alteradoDesdePublicacao: true,
          rascunhoAlteradoEm: '2026-11-30T14:30:00-03:00',
        };
        return json(route, detalhe);
      },
    },
  });
  await page.goto(`/treinador/planejamento/questionario/${QUESTIONARIO_ATUALIZACAO_ID}`);
  await expect(page.getByRole('heading', { name: 'Questionário de atualização', level: 1 })).toBeVisible();
  await expect(page.getByTestId('previa-ao-vivo')).toBeVisible();

  const secao3 = page.locator('#questionario-secao-2');
  await expect(secao3.getByText('Seção sem pergunta. Adicione ao menos uma.', { exact: true })).toBeVisible();
  await rolarAte(page.getByLabel('Título da seção 3', { exact: true }), 260);

  const g = new GravadorFluxo(page, {
    id: 'P08',
    nomeCurto: 'questionario-de-atualizacao',
    titulo: 'Questionário de atualização',
    superficie: 'painel',
    api,
  });
  const adicionar = secao3.getByRole('button', { name: 'Adicionar pergunta' });
  await g.quadro({
    passo: 'lista-de-perguntas',
    descricao: 'Questionário de atualização com as seções e perguntas; a seção "Comentários livres" ainda sem pergunta',
    foco: secao3,
    toque: adicionar,
  });

  await adicionar.click();
  const folha = page.getByRole('dialog').last();
  const textoLongo = folha.getByRole('button', { name: /^Texto longo/ });
  await expect(textoLongo).toBeVisible();
  await g.quadro({
    excecoesProduto: ['exemplo-telefone-galeria'],
    passo: 'tipos-de-pergunta',
    descricao: 'Folha "Adicionar pergunta" com os tipos; a escolha é Texto longo',
    foco: folha,
    toque: textoLongo,
  });

  await textoLongo.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const texto = secao3.getByLabel('Texto da pergunta', { exact: true });
  await expect(texto).toBeVisible();
  // O cartão da pergunta nova: o bloco com id mais interno em volta do campo (a seção também tem id).
  const cartaoNovo = page.locator('[id^="questionario-"]').filter({ has: page.getByLabel('Texto da pergunta', { exact: true }) }).last();
  await g.quadro({
    passo: 'pergunta-adicionada',
    descricao: 'Pergunta de texto longo adicionada e aberta na seção "Comentários livres"',
    foco: cartaoNovo,
    toque: texto,
  });

  await texto.fill(pergunta.rotulo);
  const salvar = page.getByRole('button', { name: /^Salvar rascunho/ });
  await g.quadro({
    passo: 'texto-da-pergunta',
    descricao: 'Texto da pergunta escrito; a prévia ao vivo mostra a pergunta como o aluno vê',
    foco: [texto, page.getByTestId('previa-ao-vivo')],
    digitado: pergunta.rotulo,
    toque: salvar,
  });

  await salvar.click();
  await expect.poll(() => salvo.valor).not.toBeNull();
  const avisoSalvo = page.getByText('Rascunho salvo.', { exact: true });
  await expect(avisoSalvo).toBeVisible();
  await g.quadro({
    passo: 'pronto',
    descricao: 'Rascunho salvo com a pergunta nova ("Salvo às 14:30"); falta só publicar para os alunos receberem',
    foco: [page.getByText('Salvo às 14:30', { exact: true }), avisoSalvo],
  });
  await g.paginaInteira();
  await g.finalizar();

  expect(semIdsQuestionario(salvo.valor!)).toEqual(semIdsQuestionario(final));
});
