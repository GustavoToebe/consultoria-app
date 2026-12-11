import { expect, test, type Locator, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, PlanoDetalhe, Receita } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { gravarPreferencias } from './editor-questionario.dados';
import { pngDeCor } from './imagens-falsas';
import { esperarSelos } from './selosDeContagem';

const totaisDaMobilidade = (alvo: Locator) => alvo.getByRole('group', { name: 'Totais da mobilidade', exact: true });

/**
 * Editor de mobilidade do treinador na receita do editor de treino (30/11). No plano do aluno, no topo, a Configuração do
 * plano com as Orientações dentro. No modelo, o cabeçalho único (o nome com o lápis, o aviso do molde no subtítulo e, na mesma
 * linha, o estado, "Aplicar ao aluno" e "Salvar modelo") e a linha recolhível "Sobre o modelo" no topo do editor (Nome 1/3 e
 * Descrição 2/3 na mesma linha e, embaixo, as Orientações na largura toda, de 3 a 8 linhas), que é o 1º item do índice;
 * empilhado (390), acima das seções. Três colunas que enchem a área: índice de 260 | 24 | editor (flexível) | 24 | Resumo de
 * 320, este da faixa larga em diante (abaixo, a faixa compacta acima das seções), grudado ao rolar e na altura do conteúdo
 * (01/12); "Seções (N)" e "Adicionar próxima seção" ficam na coluna do editor (01/12); em Limitada o bloco para
 * nos 1800, centralizado. O Resumo traz os totais, os números (Seções, Itens, Com vídeo), as barras de itens por seção, as
 * pendências em âmbar e o "Ver como o aluno vê", que abre o painel lateral com o modelo inteiro. O índice é o cartão "Nesta
 * página" do questionário (`ui/IndiceDeSecoes`, 30/11): a seção em edição com `aria-current="location"` e o ponto âmbar no que
 * trava o salvar; ele não tem alça, então na tela larga mover a seção é pelo ⋯ ("Mover para cima/baixo"); o cartão da seção
 * com "Seção N de M · K itens", o título editável no cabeçalho, ⋯ e "Excluir seção" (confirma com itens). Itens em linhas
 * recolhidas (cabeçalho das colunas uma vez, alça, número, Nome, Prescrição, ▶ e ⋯ com mover e "Excluir item"); tocar abre a
 * linha com os campos em grade na largura toda do item (rótulo à esquerda, campo à direita; sem a prévia embutida desde 11/12)
 * e o rodapé "Excluir item" e "Fechar edição" encostados à direita; o vídeo vazio, "Vídeo adicionado" (Trocar) com a
 * miniatura ao lado, que abre o vídeo, ou o erro em vermelho, que trava o salvar; a Observação
 * (opcional, até 300, com a contagem) vai aparada para a API e o aluno a lê abaixo da prescrição. "Novo item" (a linha
 * tracejada) abre o novo com o foco no Nome. Dados fictícios. Com `E2E_CAPTURAS=<pasta>` (ou `CAPTURAS`), guarda as telas.
 */

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000m1';
const MOB_ID = 'p0000000-0000-4000-8000-0000000000m1';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000000m2';
/** Id de 11 caracteres, como os do YouTube: com outro tamanho o app não reconhece o id e não monta a miniatura. */
const VIDEO = 'https://youtu.be/exemploFict';
/** A miniatura do YouTube (`i.ytimg.com`), servida aqui (cinza neutro, como uma foto qualquer): o teste não sai para a internet. */
const MINIATURA = pngDeCor(16, [150, 150, 150]);
const servirMiniatura = (page: Page) => page.route(/i\.ytimg\.com/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: MINIATURA }));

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

/** A seção das capturas: um item com vídeo válido, um sem vídeo e um com link inválido. */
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

type LarguraConteudo = 'AUTOMATICA' | 'LIMITADA';
type PreviaNoEditor = 'AUTOMATICA' | 'SEMPRE_ABERTA' | 'SEMPRE_MINIMIZADA';

/** As preferências do aparelho antes de abrir; com `previa`, também "Prévia do aluno no editor de séries". */
function preferencias(page: Page, escuro: boolean, larguraConteudo?: LarguraConteudo, previa?: PreviaNoEditor) {
  if (!previa) return gravarPreferencias(page, escuro ? 'ESCURO' : null, larguraConteudo);
  const valor = { ...(escuro ? { tema: 'ESCURO' } : {}), ...(larguraConteudo ? { larguraConteudo } : {}), previaNoEditor: previa };
  return page.addInitScript(([u, v]) => localStorage.setItem(`treinos:${u}:preferencias`, v), [TREINADOR.id, JSON.stringify(valor)] as const);
}

async function abrir(page: Page, largura: number, { escuro = false, conteudo = MOBILIDADE, publicado = false, extra = {}, larguraConteudo, previa }:
  { escuro?: boolean; conteudo?: ConteudoMobilidadeApi; publicado?: boolean; extra?: RespostasApi; larguraConteudo?: LarguraConteudo; previa?: PreviaNoEditor } = {}) {
  await page.setViewportSize({ width: largura, height: 1000 });
  await preferencias(page, escuro, larguraConteudo, previa);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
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

/** O editor do modelo de mobilidade do Planejamento (a tela do pedido de 19/11). */
async function abrirModelo(page: Page, largura: number, { escuro = false, conteudo = COM_VIDEOS, salvar, larguraConteudo, nome = 'Rotina fictícia da manhã', previa, altura = 1000 }:
  { escuro?: boolean; conteudo?: ConteudoMobilidadeApi; salvar?: unknown[]; larguraConteudo?: LarguraConteudo; nome?: string; previa?: PreviaNoEditor; altura?: number } = {}) {
  await page.setViewportSize({ width: largura, height: altura });
  await preferencias(page, escuro, larguraConteudo, previa);
  const modelo: Receita = { id: MODELO_ID, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome, descricao: 'Para os dias de treino de pernas.', conteudo, ordem: 0, pastaId: null, versao: 1 };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'TREINO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
    [`PUT /receitas/${MODELO_ID}`]: (p, route) => { salvar?.push(p.corpo); return json(route, { ...modelo, versao: 2 }); },
  });
  // Depois da API falsa: a rota registrada por último vale primeiro, e a dela aborta tudo o que sai da origem.
  await servirMiniatura(page);
  await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  // A linha recolhível do topo do editor (o título dela é um h2 com o botão que abre e fecha).
  await expect(page.getByRole('heading', { name: 'Sobre o modelo' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  return api;
}

/** Nenhum botão ou campo passa da borda da janela (a rolagem do RN-web é de um div interno, não do documento). */
async function semEstouro(page: Page) {
  const fora = await page.evaluate(() => Array.from(document.querySelectorAll('button, input, textarea, [role="button"]'))
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > window.innerWidth + 1; }).length);
  expect(fora).toBe(0);
}

const PASTA_DAS_CAPTURAS = process.env.E2E_CAPTURAS ?? process.env.CAPTURAS;

async function capturar(page: Page, nome: string, altura = 1800) {
  const pasta = PASTA_DAS_CAPTURAS;
  if (!pasta) return;
  // A rolagem é de um ScrollView: a tela alta mostra o editor inteiro numa captura.
  const { width } = page.viewportSize() ?? { width: 1280 };
  await page.setViewportSize({ width, height: altura });
  await page.screenshot({ path: `${pasta}/${nome}.png` });
}

/** Segura a alça e leva o ponteiro, em passos, até o topo do `alvo` (o mesmo de `arrastar.spec.ts`). */
async function arrastar(page: Page, alca: Locator, alvo: Locator) {
  await alca.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const de = (await alca.boundingBox())!;
  const y = (await alvo.boundingBox())!.y + 4;
  const x = de.x + de.width / 2;
  const y0 = de.y + de.height / 2;
  await page.mouse.move(x, y0);
  await page.mouse.down();
  for (let k = 1; k <= 10; k += 1) await page.mouse.move(x, y0 + ((y - y0) * k) / 10);
  await page.mouse.up();
}

/** O cartão "Nesta página" (`ui/IndiceDeSecoes`) da tela larga. */
const indice = (page: Page) => page.getByRole('navigation', { name: 'Índice da mobilidade' });
/** O item do índice de uma seção (o nome acessível é "Título, meta[, pendente…]"). */
const itemDoIndice = (page: Page, titulo: string) => indice(page).getByRole('button', { name: new RegExp(`^${titulo}, `) });
/** O item marcado como "em edição" (o estado tonal com a barra de ação; `aria-current="location"`). */
const emEdicao = (page: Page) => indice(page).locator('[aria-current="location"]');
const ordemDasSecoes = (page: Page) => indice(page).getByRole('listitem').getByRole('button').evaluateAll((bs) => bs.map((b) => (b.getAttribute('aria-label') ?? '').split(', ')[0]).filter((t) => t !== 'Sobre o modelo'));
/** A linha (recolhida ou aberta) do item `n` de `total` cujo nome começa por `nome`, dentro de `onde`. */
const linhaDoItem = (onde: Page | Locator, n: number, total: number, nome: string) => onde.getByRole('button', { name: new RegExp(`^Item ${n} de ${total}: ${nome}`) });
/** Abre "Sobre o modelo" (a linha recolhível do topo do editor), se estiver fechada. */
async function abrirSobre(page: Page) {
  const botao = page.getByRole('button', { name: 'Sobre o modelo', exact: true });
  if ((await botao.getAttribute('aria-expanded')) !== 'true') await botao.click();
  await expect(page.getByRole('textbox', { name: 'Nome do modelo' })).toBeVisible();
}
/** O ⋯ de um item ou seção e a ação da folha que ele abre. */
async function noMenu(page: Page, de: string, acao: string) {
  await page.getByRole('button', { name: `Mais ações de ${de}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${acao}`) }).click();
}

test('seções: o índice "Nesta página" marca a seção em edição; Mover pelo ⋯ muda a ordem nele e o título acompanha (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280);
  // O mesmo cartão do editor de questionário: título "Nesta página", seções numeradas na ordem do plano.
  await expect(indice(page).getByText('Nesta página', { exact: true })).toBeVisible();
  expect(await ordemDasSecoes(page)).toEqual(['Aquecimento', 'Alongamento']);
  // A seção em edição é a única marcada (antes: o selo "Editando" e `aria-current="true"`).
  await expect(itemDoIndice(page, 'Aquecimento')).toHaveAttribute('aria-current', 'location');
  await expect(emEdicao(page)).toHaveCount(1);
  await expect(page.getByText('Editando', { exact: true })).toHaveCount(0);
  // O índice compartilhado não tem alça: na tela larga, mover é pelo ⋯ do cartão da seção.
  await expect(indice(page).getByTestId('alca-de-arraste')).toHaveCount(0);

  // "Mover para baixo" no ⋯ do painel, com o nome acessível de antes no detalhe ("Descer …"); a seção continua em edição.
  await page.getByRole('button', { name: 'Mais ações de Aquecimento' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /Mover para cima/ })).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Mover para baixo, Descer Aquecimento uma posição.' }).click();
  expect(await ordemDasSecoes(page)).toEqual(['Alongamento', 'Aquecimento']);
  await expect(page.getByText('Seção 2 de 2 · 2 itens', { exact: true })).toBeVisible();
  await expect(itemDoIndice(page, 'Aquecimento')).toHaveAttribute('aria-current', 'location');
  await page.getByRole('button', { name: 'Mais ações de Aquecimento' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Mover para cima/ }).click();
  expect(await ordemDasSecoes(page)).toEqual(['Aquecimento', 'Alongamento']);
  await page.getByRole('button', { name: 'Mais ações de Aquecimento' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Mover para baixo/ }).click();
  // O título é editável no cabeçalho do painel (um campo só, sem o repetido embaixo), e o índice acompanha.
  await page.getByRole('textbox', { name: 'Título da seção 2' }).fill('Aquecimento leve');
  await expect(itemDoIndice(page, 'Aquecimento leve')).toBeVisible();
  await semEstouro(page);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('excluir seção: confirma com itens, sai direto vazia, e Desfazer (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280);
  await page.getByRole('button', { name: 'Excluir seção: Aquecimento' }).click();
  const painel = page.getByRole('alertdialog');
  await expect(painel.getByText('Os 2 itens dela saem junto. Dá para desfazer logo depois.')).toBeVisible();
  await painel.getByRole('button', { name: 'Excluir seção' }).click();
  await expect(page.getByText('Seção “Aquecimento” removida, com 2 itens.')).toBeVisible();
  await expect(itemDoIndice(page, 'Alongamento')).toHaveAttribute('aria-current', 'location');
  // A única seção não sai: sem "Excluir seção" nem ⋯.
  await expect(page.getByRole('button', { name: /^Excluir seção/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(itemDoIndice(page, 'Aquecimento')).toHaveAttribute('aria-current', 'location');

  // Seção nova (vazia de nome) com um item vazio: o item sai pelo ⋯ e a seção sem item sai sem perguntar.
  await page.getByRole('button', { name: 'Adicionar seção' }).click();
  await expect(itemDoIndice(page, 'Seção 3')).toHaveAttribute('aria-current', 'location');
  await noMenu(page, 'Item 1', 'Excluir item');
  await expect(page.getByText('Seção sem item. Adicione ao menos um.')).toBeVisible();
  await expect(page.getByText('Corrigir', { exact: true }).first()).toBeVisible();
  // No índice, o ponto âmbar de pendência e o porquê no nome acessível.
  await expect(itemDoIndice(page, 'Seção 3')).toHaveAccessibleName(/^Seção 3, Nenhum item, pendente para publicar: seção sem item$/);
  await expect(itemDoIndice(page, 'Seção 3').getByTestId('pendencia-da-secao')).toHaveCount(1);
  await expect(itemDoIndice(page, 'Aquecimento').getByTestId('pendencia-da-secao')).toHaveCount(0);
  await page.getByRole('button', { name: 'Excluir seção: Seção 3' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)2 seç/ })).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('itens em linhas: cabeçalho uma vez, recolhidas, uma aberta por vez com o formulário, ⋯ e Novo item (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280);
  // Cabeçalho das colunas fora do leitor de tela, uma vez; recolhidas, nenhum campo à vista.
  for (const coluna of ['#', 'Nome', 'Prescrição', 'Vídeo']) await expect(page.getByText(coluna, { exact: true })).toHaveCount(1);
  await expect(page.getByRole('textbox', { name: 'Nome do item 1' })).toHaveCount(0);
  // Nome e Prescrição na mesma linha da linha recolhida.
  const linha1 = linhaDoItem(page, 1, 2, 'Gato-vaca');
  await expect(linha1).toHaveAttribute('aria-expanded', 'false');
  const [nomeNaLinha, prescricaoNaLinha] = [(await linha1.getByText('Gato-vaca', { exact: true }).boundingBox())!, (await linha1.getByText('2 x 10', { exact: true }).boundingBox())!];
  expect(Math.abs(nomeNaLinha.y - prescricaoNaLinha.y)).toBeLessThan(4);
  expect(prescricaoNaLinha.x).toBeGreaterThan(nomeNaLinha.x + nomeNaLinha.width);

  // Abrir: o formulário em linhas (rótulo à esquerda, campo à direita); abrir outra fecha a primeira.
  await linha1.click();
  await expect(linha1).toHaveAttribute('aria-expanded', 'true');
  const campoNome = page.getByRole('textbox', { name: 'Nome do item 1' });
  await expect(campoNome).toHaveValue('Gato-vaca');
  const grupoNome = page.getByRole('group', { name: 'Nome', exact: true });
  const [rotulo, campo] = [(await grupoNome.getByText('Nome', { exact: true }).boundingBox())!, (await campoNome.boundingBox())!];
  expect(rotulo.x + rotulo.width).toBeLessThan(campo.x);
  await expect(page.getByRole('textbox', { name: 'Prescrição do item 1' })).toHaveValue('2 x 10');
  await linhaDoItem(page, 2, 2, 'Lunge').click();
  await expect(page.getByRole('textbox', { name: 'Nome do item 1' })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Nome do item 2' })).toHaveValue('Lunge');
  // "Fechar edição" fecha e devolve o foco à linha.
  await page.getByRole('button', { name: 'Fechar edição do item 2' }).click();
  await expect(page.getByRole('textbox', { name: 'Nome do item 2' })).toHaveCount(0);
  await expect(linhaDoItem(page, 2, 2, 'Lunge')).toBeFocused();

  await noMenu(page, 'Lunge', 'Mover para cima');
  await expect(linhaDoItem(page, 1, 2, 'Lunge')).toBeVisible();
  await noMenu(page, 'Lunge', 'Excluir item');
  await expect(page.getByText('Item “Lunge” removido.')).toBeVisible();
  await expect(linhaDoItem(page, 1, 1, 'Gato-vaca')).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(linhaDoItem(page, 1, 2, 'Lunge')).toBeVisible();
  // Excluir pelo rodapé da linha aberta, com o mesmo Desfazer.
  await linhaDoItem(page, 1, 2, 'Lunge').click();
  await page.getByRole('button', { name: 'Excluir item: Lunge' }).click();
  await expect(page.getByText('Item “Lunge” removido.')).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(linhaDoItem(page, 1, 2, 'Lunge')).toBeVisible();

  // Arrastar o item pela alça (a mesma regra do ⋯).
  const alcasDosItens = page.locator('[id^="secao-"]').getByTestId('alca-de-arraste');
  await arrastar(page, alcasDosItens.nth(1), linhaDoItem(page, 1, 2, 'Lunge'));
  await expect(linhaDoItem(page, 1, 2, 'Gato-vaca')).toBeVisible();

  // "Novo item" (a linha tracejada no fim) abre o novo com o foco no Nome.
  await page.getByRole('button', { name: 'Novo item em Aquecimento' }).click();
  await expect(page.getByRole('textbox', { name: 'Nome do item 3' })).toBeFocused();
  await page.keyboard.type('Respiração');
  await expect(itemDoIndice(page, 'Aquecimento')).toHaveAccessibleName(/^Aquecimento, 3 itens: .*Respiração/);
  await semEstouro(page);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('vídeo: recolhido mostra ▶ ou o link inválido; aberto, vazio com o placeholder, válido com a miniatura (que abre) e Trocar, inválido avisa (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, { conteudo: COM_VIDEOS });
  await page.context().route('https://youtu.be/**', (r) => r.fulfill({ body: '' }));
  // Recolhidas: o nome acessível diz se há vídeo e se o link é inválido.
  await expect(linhaDoItem(page, 1, 3, 'Gato-vaca')).toHaveAccessibleName(/com vídeo/);
  await expect(linhaDoItem(page, 3, 3, 'Rotação torácica')).toHaveAccessibleName(/link de vídeo inválido, corrigir$/);
  await linhaDoItem(page, 1, 3, 'Gato-vaca').click();
  await expect(page.getByText('Vídeo adicionado', { exact: true })).toHaveCount(1);
  await expect(page.getByRole('img', { name: 'Miniatura do vídeo do item 1' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Vídeo do item 1 (link do YouTube, opcional)' })).toHaveCount(0);
  // Abrir (tocar na miniatura): nova aba com o link, fora do app.
  const [aba] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Abrir vídeo do item 1 (nova aba)' }).click()]);
  // O popup nasce em about:blank e só depois navega: esperar a URL, não lê-la no evento.
  await aba.waitForURL(/youtu\.be\/exemploFict/);
  await aba.close();
  // Trocar: o campo volta com o foco e o link de agora; fora do foco, a linha compacta volta.
  await page.getByRole('button', { name: 'Trocar vídeo do item 1' }).click();
  const campo = page.getByRole('textbox', { name: 'Vídeo do item 1 (link do YouTube, opcional)' });
  await expect(campo).toBeFocused();
  await expect(campo).toHaveValue(VIDEO);
  await page.keyboard.press('Tab');
  await expect(page.getByText('Vídeo adicionado', { exact: true })).toHaveCount(1);
  // Digitar um link válido no item vazio: enquanto o campo tem o foco ele continua campo.
  await linhaDoItem(page, 2, 3, 'Lunge').click();
  const vazio = page.getByRole('textbox', { name: 'Vídeo do item 2 (link do YouTube, opcional)' });
  await expect(vazio).toHaveAttribute('placeholder', 'Cole o link do YouTube');
  await vazio.click();
  await vazio.pressSequentially('https://youtu.be/outroFicticio');
  await expect(vazio).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByText('Vídeo adicionado', { exact: true })).toHaveCount(1);
  await expect(linhaDoItem(page, 2, 3, 'Lunge')).toHaveAccessibleName(/com vídeo/);
  // Corrigir o inválido apaga o aviso.
  await linhaDoItem(page, 3, 3, 'Rotação torácica').click();
  await expect(page.getByText('Link do YouTube inválido', { exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Vídeo do item 3 (link do YouTube, opcional)' }).fill('');
  await expect(page.getByText('Link do YouTube inválido', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Vídeo do item 3 (link do YouTube, opcional)' })).toHaveAttribute('aria-invalid', 'false');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// D8 decidida em 19/11: link inválido é erro (vermelho, 4.5), porque trava o salvar; na coluna Vídeo de 1280 tudo curto.
for (const escuro of [false, true]) {
  test(`vídeo: link inválido em vermelho, "Link do YouTube inválido" e o placeholder sem corte nem quebra, salvar travado (1280px, ${escuro ? 'escuro' : 'claro'})`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirModelo(page, 1280, { escuro });
    await linhaDoItem(page, 3, 3, 'Rotação torácica').click();
    const selo = page.getByText('Link do YouTube inválido', { exact: true });
    await expect(selo).toHaveCount(1);
    // Mesma cor do "Corrigir" da seção (token `perigo`), no texto do selo e na borda do campo; o campo vai ao leitor como inválido.
    const perigo = await page.getByText('Corrigir', { exact: true }).first().evaluate((e) => getComputedStyle(e).color);
    expect(await selo.evaluate((e) => getComputedStyle(e).color)).toBe(perigo);
    const invalido = page.getByRole('textbox', { name: 'Vídeo do item 3 (link do YouTube, opcional)' });
    await expect(invalido).toHaveAttribute('aria-invalid', 'true');
    expect(await invalido.evaluate((e) => getComputedStyle(e).borderTopColor)).toBe(perigo);
    const idDoSelo = await invalido.getAttribute('aria-describedby');
    await expect(page.locator(`[id="${idDoSelo}"]`)).toHaveText('Link do YouTube inválido');
    // O selo numa linha só, sem cortar.
    const seloInteiro = await selo.evaluate((e) => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).lineHeight) * 1.5);
    expect(seloInteiro).toBe(true);
    // Recolhida, a linha do item com o link inválido fica com o contorno vermelho.
    await page.getByRole('button', { name: 'Fechar edição do item 3' }).click();
    expect(await page.locator('[id="item-i3"]').evaluate((e) => getComputedStyle(e).borderTopColor)).toBe(perigo);
    // O cartão da seção em edição tem um estado só: a faixa de ação à esquerda, sem o contorno vermelho por cima (o problema
    // fica no selo "Corrigir" do cabeçalho).
    const bordas = await page.locator('#secao-s1 > div').first().evaluate((e) => ({ topo: getComputedStyle(e).borderTopColor, esquerda: getComputedStyle(e).borderLeftWidth }));
    expect(bordas.topo).not.toBe(perigo);
    expect(parseFloat(bordas.esquerda)).toBeGreaterThanOrEqual(6);
    // O placeholder cabe na caixa (o `scrollWidth` do input não mede o placeholder: mede no canvas com a fonte dele).
    await linhaDoItem(page, 2, 3, 'Lunge').click();
    const vazio = page.getByRole('textbox', { name: 'Vídeo do item 2 (link do YouTube, opcional)' });
    await expect(vazio).toHaveAttribute('placeholder', 'Cole o link do YouTube');
    const folga = await vazio.evaluate((e) => {
      const input = e as HTMLInputElement;
      const s = getComputedStyle(input);
      const ctx = document.createElement('canvas').getContext('2d')!;
      ctx.font = s.font;
      return input.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - ctx.measureText(input.placeholder).width;
    });
    expect(folga).toBeGreaterThanOrEqual(0);
    // Salvar travado; o motivo na dica do botão (cabeçalho único: escrito embaixo quebraria a faixa).
    const salvar = page.getByRole('button', { name: 'Salvar modelo', exact: true });
    await expect(salvar).toBeDisabled();
    // O motivo existe duas vezes no `DicaDoBotao`: oculto (a descrição do botão, para o leitor de tela) e na dica do hover.
    const motivoDoSalvar = 'Toda seção precisa de item, todo item de nome e o vídeo precisa ser do YouTube.';
    await expect(salvar).toHaveAccessibleDescription(motivoDoSalvar);
    await salvar.hover();
    await expect(page.getByTestId('dica-do-botao')).toBeVisible();
    await expect(page.getByTestId('dica-do-botao')).toHaveText(motivoDoSalvar);
    await semEstouro(page);
    await capturar(page, `mobilidade-link-invalido-1280-${escuro ? 'escuro' : 'claro'}`, 1000);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('1920: linha aberta com o rótulo à esquerda e o campo à direita, sem a prévia embutida (a "Como o aluno vê" mostra o item) e o ⋯ na borda do cartão', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920);
  await linhaDoItem(page, 1, 2, 'Gato-vaca').click();
  for (const [rotulo, campo] of [['Nome', 'Nome do item 1'], ['Prescrição', 'Prescrição do item 1'], ['Vídeo', 'Vídeo do item 1 (link do YouTube, opcional)']] as const) {
    const grupo = page.getByRole('group', { name: rotulo, exact: true });
    const [r, c] = [(await grupo.getByText(rotulo, { exact: true }).boundingBox())!, (await page.getByRole('textbox', { name: campo }).boundingBox())!];
    expect(r.x + r.width).toBeLessThan(c.x);
    expect(Math.abs(r.y + r.height / 2 - (c.y + c.height / 2))).toBeLessThan(12);
  }
  // Sem a prévia embutida (11/12): o que o aluno vê do item é a "Como o aluno vê" (aqui, o painel do Resumo), com o mesmo conteúdo.
  await expect(page.getByTestId('previa-do-item')).toHaveCount(0);
  await expect(page.getByText('Prévia para o aluno', { exact: true })).toHaveCount(0);
  const verComoAluno = async () => {
    await page.getByTestId('coluna-resumo-mobilidade').getByRole('button', { name: 'Ver como o aluno vê' }).click();
    return page.getByRole('dialog', { name: 'Como o aluno vê' }).getByTestId('previa-da-mobilidade');
  };
  // A prévia mostra o que o aluno vê (nome e prescrição), sem nada tocável, e acompanha o que ainda não foi salvo.
  let previa = await verComoAluno();
  await expect(previa.getByText('Gato-vaca', { exact: true })).toBeVisible();
  await expect(previa.getByRole('button')).toHaveCount(0);
  await expect(previa.getByText('2 x 10', { exact: true })).toBeVisible();
  await page.getByRole('dialog', { name: 'Como o aluno vê' }).getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Como o aluno vê' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Prescrição do item 1' }).fill('');
  previa = await verComoAluno();
  await expect(previa.getByText('—', { exact: true })).toBeVisible();
  await page.getByRole('dialog', { name: 'Como o aluno vê' }).getByRole('button', { name: 'Fechar', exact: true }).click();
  const painel = (await page.locator('[id^="secao-"]').first().boundingBox())!;
  const mais = (await page.getByRole('button', { name: 'Mais ações de Gato-vaca' }).boundingBox())!;
  expect(painel.x + painel.width - (mais.x + mais.width)).toBeLessThan(40);
  await semEstouro(page);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('item: Observação opcional (até 300, com a contagem) na linha aberta, no "Como o aluno vê" e no salvar, aparada (1280px)', async ({ page }) => {
  const pedidos: unknown[] = [];
  const { naoTratadas, errosDaPagina } = await abrirModelo(page, 1280, { conteudo: MOBILIDADE, salvar: pedidos });
  await linhaDoItem(page, 1, 2, 'Gato-vaca').click();
  const campo = page.getByRole('textbox', { name: 'Observação do item 1 (opcional)' });
  await expect(campo).toHaveValue('');
  await expect(campo).toHaveAttribute('maxlength', '300');
  await expect(page.getByText('0/300', { exact: true })).toBeVisible();
  await campo.fill('  Sem dor.  ');
  await expect(page.getByText('12/300', { exact: true })).toBeVisible();
  // O "Como o aluno vê" mostra a observação como o aluno a lê (aparada, abaixo da prescrição); sem a prévia embutida (11/12).
  await page.getByTestId('faixa-resumo-mobilidade').getByRole('button', { name: 'Ver como o aluno vê' }).click();
  const previa = page.getByRole('dialog', { name: 'Como o aluno vê' }).getByTestId('previa-da-mobilidade');
  const [prescricao, observacao] = [(await previa.getByText('2 x 10', { exact: true }).boundingBox())!, (await previa.getByText('Sem dor.', { exact: true }).boundingBox())!];
  expect(observacao.y).toBeGreaterThan(prescricao.y + prescricao.height - 1);
  await page.getByRole('dialog', { name: 'Como o aluno vê' }).getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Como o aluno vê' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Fechar edição do item 1' }).click();
  await expect(linhaDoItem(page, 1, 2, 'Gato-vaca')).toHaveAccessibleName(/, com observação/);
  await expect(linhaDoItem(page, 2, 2, 'Lunge')).not.toHaveAccessibleName(/com observação/);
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

test('celular: cartões empilhados com a alça no cabeçalho, item aberto com os rótulos em cima, mover pelo ⋯ e Desfazer (390px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 390);
  await expect(page.getByRole('button', { name: /^Seção \d de/ })).toHaveCount(0);
  // Empilhado: o número por extenso no cabeçalho, sem faixa de edição.
  await expect(page.getByText('Seção 1 de 2 · 2 itens', { exact: true })).toBeVisible();
  // Empilhadas, cada seção tem o seu "item 1": olha a primeira.
  const primeira = page.locator('[id^="secao-"]').first();
  await linhaDoItem(primeira, 1, 2, 'Gato-vaca').click();
  await expect(page.getByText('Prescrição', { exact: true }).first()).toBeVisible();
  const [n, p] = [await primeira.getByRole('textbox', { name: 'Nome do item 1' }).boundingBox(), await primeira.getByRole('textbox', { name: 'Prescrição do item 1' }).boundingBox()];
  expect(p!.y).toBeGreaterThan(n!.y + n!.height);
  await noMenu(page, 'Lunge', 'Mover para cima');
  await expect(linhaDoItem(primeira, 1, 2, 'Lunge')).toBeVisible();
  await noMenu(page, 'Posterior', 'Excluir item');
  await expect(page.getByText('Item “Posterior” removido.')).toBeInViewport();
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await page.getByRole('button', { name: 'Mais ações de Alongamento' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Mover para cima/ }).click();
  await expect(page.getByRole('textbox', { name: 'Título da seção 1' })).toHaveValue('Alongamento');
  await page.getByRole('button', { name: 'Excluir seção: Alongamento' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir seção' }).click();
  await expect(page.getByText('Seção “Alongamento” removida, com 1 item.')).toBeInViewport();
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Título da seção 1' })).toHaveValue('Alongamento');
  // O Resumo compacto acima das seções, com o "Ver como o aluno vê".
  // 11/12: os totais em selos (como o Resumo da sessão do treino).
  await esperarSelos(totaisDaMobilidade(page.getByTestId('faixa-resumo-mobilidade')), ['2 seções', '3 itens']);
  await semEstouro(page);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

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
  const [nome, descricao] = [(await campoNome.boundingBox())!, (await campoDescricao.boundingBox())!];
  // Linha 1: lado a lado, alinhados pelo topo, 1/3 e 2/3, e a Descrição curta com a altura do Nome.
  expect(Math.abs(nome.y - descricao.y)).toBeLessThan(2);
  expect(nome.width / (nome.width + descricao.width)).toBeCloseTo(1 / 3, 2);
  expect(Math.abs(nome.height - descricao.height)).toBeLessThan(2);
  expect(await campoDescricao.evaluate((e) => getComputedStyle(e).resize)).toBe('none');
  // Cresce com o texto até 4 linhas e para (depois rola por dentro); encurtar volta a 1 linha.
  await campoDescricao.fill('Rotina fictícia para os dias de pernas, com quadril, tornozelo e coluna. '.repeat(2));
  const duas = (await campoDescricao.boundingBox())!.height;
  expect(duas).toBeGreaterThan(nome.height + 8);
  await campoDescricao.fill('Rotina fictícia para os dias de pernas, com quadril, tornozelo e coluna. '.repeat(4));
  const teto = (await campoDescricao.boundingBox())!.height;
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
  expect(Math.abs((await campoDescricao.boundingBox())!.height - quatro)).toBeLessThan(2);
  expect(await campoDescricao.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
  await campoDescricao.fill('Curta.');
  await expect.poll(async () => Math.round((await campoDescricao.boundingBox())!.height)).toBe(Math.round(nome.height));
  // Linha 2: as Orientações abaixo, um campo normal (sem o "Orientações ⌄"), na largura toda do cartão (da borda do Nome à da
  // Descrição), com a ajuda embaixo; vazias, 3 linhas; crescem com o texto até 8 e depois rolam por dentro.
  const orientacoes = (await campoOrientacoes.boundingBox())!;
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
  const ajuda = (await page.getByText('O aluno lê antes das seções.', { exact: true }).boundingBox())!;
  expect(ajuda.y).toBeGreaterThanOrEqual(orientacoes.y + orientacoes.height - 1);
  await expect(page.getByRole('button', { name: /^Orientações/ })).toHaveCount(0);
  // Um cartão só: nada de cartão "Orientações" separado.
  await expect(page.getByRole('heading', { name: 'Orientações' })).toHaveCount(0);
  await campoOrientacoes.fill(Array.from({ length: 5 }, (_, i) => `Linha fictícia ${i + 1}.`).join('\n'));
  expect((await campoOrientacoes.boundingBox())!.height).toBeGreaterThan(orientacoes.height + 20);
  await campoOrientacoes.fill(Array.from({ length: 12 }, (_, i) => `Linha fictícia ${i + 1}.`).join('\n'));
  expect(Math.abs((await campoOrientacoes.boundingBox())!.height - (await linhasDasOrientacoes(8)))).toBeLessThan(2);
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
for (const [largura, escuro] of [[1280, false], [1280, true], [390, false], [390, true]] as const) {
  const sufixo = `${largura}-${escuro ? 'escuro' : 'claro'}`;
  test(`modelo: seção com vídeo válido, vazio e inválido e as Orientações (${largura}px, ${escuro ? 'escuro' : 'claro'})`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirModelo(page, largura, { escuro });
    await abrirSobre(page);
    await expect(page.getByRole('textbox', { name: 'Orientações (opcional)' })).toHaveValue(/^Faça antes do treino/);
    // Um item aberto por vez: o inválido, o vazio e, por fim, o com vídeo (o que fica na captura).
    await linhaDoItem(page, 3, 3, 'Rotação torácica').click();
    await expect(page.getByText('Link do YouTube inválido', { exact: true })).toHaveCount(1);
    await linhaDoItem(page, 2, 3, 'Lunge').click();
    await expect(page.getByRole('textbox', { name: 'Vídeo do item 2 (link do YouTube, opcional)' })).toBeVisible();
    await linhaDoItem(page, 1, 3, 'Gato-vaca').click();
    await expect(page.getByText('Vídeo adicionado', { exact: true })).toHaveCount(1);
    await semEstouro(page);
    await capturar(page, `mobilidade-modelo-${sufixo}`, largura < 1280 ? 2600 : 1400);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('mobilidade: Modelos usa um modelo no rascunho e o Desfazer volta ao que era', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, {
    conteudo: { ...MOBILIDADE, orientacoes: null },
    extra: { 'GET /receitas': (p, route) => json(route, p.busca.get('tipo') === 'MOBILIDADE' ? [MODELO] : []) },
  });
  await page.getByRole('button', { name: 'Modelos' }).click();
  const folha = page.getByRole('dialog', { name: 'Modelos' });
  await expect(folha.getByRole('button', { name: 'Usar modelo de mobilidade' })).toBeVisible();
  await expect(folha.getByRole('button', { name: 'Salvar como modelo de mobilidade' })).toBeVisible();
  await folha.getByRole('button', { name: 'Usar modelo de mobilidade' }).click();
  await expect(page.getByText('Mobilidade de quadril')).toBeVisible();
  await page.getByRole('button', { name: 'Usar este modelo' }).click();
  await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)1 seç/ })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Título da seção 1' })).toHaveValue('Quadril');
  await expect(page.getByText('Modelo “Mobilidade de quadril” aplicado.')).toBeVisible();
  // As orientações do plano (vazias) ficam.
  await page.getByRole('button', { name: 'Configuração do plano, recolhido' }).click();
  await expect(page.getByRole('textbox', { name: 'Orientações (opcional)' })).toHaveValue('');
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)2 seç/ })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Título da seção 1' })).toHaveValue('Aquecimento');
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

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

/**
 * O `medirArea` do questionário sem a barra grudada (10/12: o cabeçalho do editor de mobilidade rola com a página e não há
 * `#barra-do-editor` a partir de 768 px): o bloco (cabeçalho + corpo) é o ancestral comum do título e das seções.
 */
function medirAreaDoEditor(page: Page) {
  return page.evaluate(() => {
    const secao = document.querySelector('[id^="secao-"]')!;
    let bloco = document.querySelector('h1, [role="heading"][aria-level="1"]')!.parentElement!;
    while (!bloco.contains(secao)) bloco = bloco.parentElement!;
    const area = bloco.parentElement!;
    const s = getComputedStyle(area);
    const r = area.getBoundingClientRect();
    const b = bloco.getBoundingClientRect();
    const esquerda = r.left + parseFloat(s.paddingLeft);
    const direita = r.right - parseFloat(s.paddingRight);
    return { area: direita - esquerda, bloco: { x: b.left, largura: b.width }, margemEsquerda: b.left - esquerda, margemDireita: direita - b.right };
  });
}

/** A barra grudada; com o menu lateral (≥ 768, desde 10/12) o cabeçalho rola junto e nada gruda acima dela: o topo da janela. */
async function caixaDaBarra(page: Page) {
  const barra = page.locator('#barra-do-editor');
  return (await barra.count()) ? barra.boundingBox() : { x: 0, y: 0, width: 0, height: 0 };
}

// C61: "Adicionar seção" leva a tela até a seção nova (como o "Adicionar refeição" da dieta).
for (const [largura, altura] of [[390, 844], [1280, 720]] as const) {
  test(`adicionar seção rola até a seção nova, logo abaixo da barra (${largura}×${altura})`, async ({ page }) => {
    const itens = (n: number) => Array.from({ length: 4 }, (_, i) => ({ uid: `i${n}${i}`, nome: `Item fictício ${n}.${i}`, prescricao: '2 x 10', videoUrl: null }));
    const conteudo: ConteudoMobilidadeApi = { orientacoes: 'Antes do treino.', secoes: [1, 2, 3].map((n) => ({ uid: `s${n}`, titulo: `Seção fictícia ${n}`, itens: itens(n) })) };
    await abrir(page, largura, { conteudo });
    await page.setViewportSize({ width: largura, height: altura });
    const adicionar = page.getByRole('button', { name: 'Adicionar seção' });
    // Mouse na posição, sem o auto-rolar do `click()` (que centralizaria o botão e esconderia o defeito).
    await adicionar.evaluate((el) => el.scrollIntoView({ block: 'end' }));
    const ponto = (await adicionar.boundingBox())!;
    await page.mouse.click(ponto.x + ponto.width / 2, ponto.y + ponto.height / 2);
    await expect(page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)4 seç/ })).toBeVisible();
    const cartao = page.locator('[id^="secao-"]').last();
    // Logo abaixo da barra grudada, ou o mais perto que a tela deixa quando a rolagem já chegou ao fim (a seção é a última da coluna).
    const noLugar = async () => {
      const [c, barra] = [await cartao.boundingBox(), await caixaDaBarra(page)];
      if (!c || !barra) return false;
      const folga = c.y - (barra.y + barra.height);
      const noFim = await page.evaluate(() => { let r = document.querySelector('[id^="secao-"]')!.parentElement; while (r && !/(auto|scroll)/.test(getComputedStyle(r).overflowY)) r = r.parentElement; return r!.scrollTop >= r!.scrollHeight - r!.clientHeight - 1; });
      return folga >= 0 && (folga <= 24 || noFim);
    };
    await expect.poll(noLugar).toBe(true);
    const titulo = (await page.getByRole('textbox', { name: 'Título da seção 4' }).boundingBox())!;
    expect(titulo.y).toBeGreaterThanOrEqual(0);
    expect(titulo.y + titulo.height).toBeLessThanOrEqual(altura);
  });
}

/** Para a tela larga: uma seção longa (a página rola), prescrição longa, item com e sem vídeo e uma seção vazia. */
const LONGA: ConteudoMobilidadeApi = {
  orientacoes: 'Faça antes do treino, sem pressa.',
  secoes: [
    { uid: 's1', titulo: 'Aquecimento', itens: Array.from({ length: 12 }, (_, i) => ({ uid: `l${i}`, nome: `Item fictício ${i + 1}`, prescricao: i === 0 ? '3 x 12 cada lado, segurando 2 s no fim do movimento e respirando fundo' : '2 x 10', videoUrl: i === 1 ? VIDEO : null })) },
    { uid: 's2', titulo: 'Alongamento', itens: [{ uid: 'a1', nome: 'Posterior', prescricao: '', videoUrl: VIDEO }] },
    { uid: 's3', titulo: 'Respiração', itens: [] },
  ],
};

/** A rolagem da página do editor (o pai da barra grudada que rola). */
const rolarPagina = (page: Page, y: number) => page.evaluate((alvo) => {
  let r = document.querySelector('[id^="secao-"]')!.parentElement;
  while (r && !/(auto|scroll)/.test(getComputedStyle(r).overflowY)) r = r.parentElement;
  r!.scrollTop = alvo;
}, y);

/** A posição e o máximo da rolagem da página do editor. */
const rolagemDaPagina = (page: Page) => page.evaluate(() => {
  let r = document.querySelector('[id^="secao-"]')!.parentElement;
  while (r && !/(auto|scroll)/.test(getComputedStyle(r).overflowY)) r = r.parentElement;
  return { topo: r!.scrollTop, maximo: r!.scrollHeight - r!.clientHeight };
});

/**
 * Grudado de verdade: em duas posições de rolagem já além do ponto de grudar (o cartão da seção começa acima do fim da barra,
 * então sem `sticky` o alvo teria subido junto), o alvo fica no mesmo lugar, logo abaixo da barra. Quem chama abre um item
 * antes, para a página ter o que rolar.
 */
async function conferirGrudado(page: Page, alvo: Locator) {
  const { maximo } = await rolagemDaPagina(page);
  const lugares: number[] = [];
  for (const y of [maximo - 150, maximo]) {
    await rolarPagina(page, y);
    await expect(async () => {
      const [b, a, s, r] = [(await caixaDaBarra(page))!, (await alvo.boundingBox())!,
        (await page.locator('[id^="secao-"]').first().boundingBox())!, await rolagemDaPagina(page)];
      const fimDaBarra = b.y + b.height;
      const info = `rolagem ${r.topo}/${r.maximo}, fim da barra ${fimDaBarra}, alvo em ${a.y}, seção em ${s.y}`;
      expect(Math.abs(r.topo - y), info).toBeLessThanOrEqual(1);
      expect(s.y, info).toBeLessThan(fimDaBarra);
      expect(a.y, info).toBeGreaterThanOrEqual(fimDaBarra - 1);
      expect(a.y - fimDaBarra, info).toBeLessThanOrEqual(24);
    }).toPass({ timeout: 5_000 });
    lugares.push((await alvo.boundingBox())!.y);
  }
  expect(Math.abs(lugares[0] - lugares[1])).toBeLessThan(1);
}

// Tela larga (receita do treino, 30/11): índice de 260 | editor | Resumo de 320, vãos fixos de 24, a linha na largura toda da
// área (sem teto em Automática: nada de margem dos lados). O Resumo é a 3ª coluna da faixa larga em diante, grudada ao rolar.
// Com a linha a partir de 2300 px (3440; 08/12, "sem faixa vazia") o arranjo é outro: o teste de 3440 logo abaixo.
for (const largura of [1920, 2560]) {
  test(`${largura}: índice | editor | Resumo enchem a área, Resumo grudado ao rolar, com números, barras, pendências e "Ver como o aluno vê"`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, { conteudo: LONGA });
    const resumo = page.getByTestId('coluna-resumo-mobilidade');
    await expect(resumo).toBeVisible();
    // Com a 3ª coluna, a faixa compacta sai.
    await expect(page.getByTestId('faixa-resumo-mobilidade')).toHaveCount(0);
    await expect(async () => {
      const m = await medirAreaDoEditor(page);
      const lista = (await indice(page).boundingBox())!;
      const painel = (await page.locator('[id^="secao-"]').first().boundingBox())!;
      const caixa = (await resumo.boundingBox())!;
      expect(Math.abs(m.bloco.largura - m.area)).toBeLessThanOrEqual(1);
      expect(Math.abs(lista.x - m.bloco.x)).toBeLessThanOrEqual(1);
      expect(Math.round(lista.width)).toBe(260);
      expect(Math.round(caixa.width)).toBe(320);
      expect(Math.abs(painel.x - (lista.x + lista.width) - 24)).toBeLessThan(2);
      expect(Math.abs(caixa.x - (painel.x + painel.width) - 24)).toBeLessThan(2);
      expect(Math.abs(caixa.x + caixa.width - (m.bloco.x + m.bloco.largura))).toBeLessThan(2);
      // O índice e o Resumo começam juntos; o Resumo tem a altura do conteúdo (01/12: antes, a da área, com uma caixa vazia embaixo).
      expect(Math.abs(lista.y - caixa.y)).toBeLessThan(2);
      const ver = (await resumo.getByRole('button', { name: 'Ver como o aluno vê' }).boundingBox())!;
      expect(caixa.y + caixa.height - (ver.y + ver.height)).toBeLessThanOrEqual(40);
    }).toPass({ timeout: 5_000 });
    // Totais, situação, números neutros, barras por seção e as pendências (âmbar) que abrem o item.
    await esperarSelos(totaisDaMobilidade(resumo), ['3 seções', '13 itens']);
    await expect(resumo.getByText('Ainda não publicado', { exact: true })).toBeVisible();
    for (const n of ['Seções: 3', 'Itens: 13', 'Com vídeo: 2', 'Aquecimento: 12', 'Alongamento: 1', 'Respiração: 0']) await expect(resumo.getByLabel(n, { exact: true })).toBeVisible();
    await expect(resumo.getByText('2 pendências', { exact: true })).toBeVisible();
    await resumo.getByRole('button', { name: 'Abrir: Alongamento · Posterior sem prescrição' }).click();
    await expect(itemDoIndice(page, 'Alongamento')).toHaveAttribute('aria-current', 'location');
    await expect(page.getByRole('textbox', { name: 'Nome do item 1' })).toHaveValue('Posterior');
    // Grudado abaixo da barra ao rolar a página (um item aberto dá altura: com as linhas recolhidas a página quase não rola).
    await itemDoIndice(page, 'Aquecimento').click();
    await linhaDoItem(page, 3, 12, 'Item fictício 3').click();
    await expect(page.getByRole('textbox', { name: 'Nome do item 3' })).toBeVisible();
    await conferirGrudado(page, resumo);
    await rolarPagina(page, 0);
    // "Ver como o aluno vê": o plano inteiro no painel lateral, com o que ainda não foi salvo; nada tocável.
    await linhaDoItem(page, 1, 12, 'Item fictício 1').click();
    await page.getByRole('textbox', { name: 'Nome do item 1', exact: true }).fill('Gato-vaca lento');
    await resumo.getByRole('button', { name: 'Ver como o aluno vê' }).click();
    const folha = page.getByRole('dialog', { name: 'Como o aluno vê' });
    const previa = folha.getByTestId('previa-da-mobilidade');
    await expect(previa.getByText('Gato-vaca lento')).toBeVisible();
    await expect(previa.getByText('Item fictício 12')).toBeVisible();
    await expect(previa.getByText('Ver vídeo')).toHaveCount(2);
    await expect(previa.getByText('—', { exact: true })).toHaveCount(1);
    await expect(previa.getByText(/^3 x 12 cada lado, segurando/)).toBeVisible();
    await expect(previa.locator('[inert]')).toHaveCount(1);
    await expect(previa.getByRole('button')).toHaveCount(0);
    await folha.getByRole('button', { name: 'Fechar', exact: true }).click();
    await expect(folha).toHaveCount(0);
    await semEstouro(page);
    await capturar(page, `mobilidade-${largura}-tres-colunas`, 1200);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

// 3440 (08/12, `dominio/colunasDaMobilidade.previaAoVivoNaLinha`): com a linha a partir de 2300 px, o índice e o Resumo ficam
// empilhados numa coluna de 320 à esquerda, o editor no meio e a prévia do aluno, ao vivo, numa coluna de 460 à direita
// (o que antes só abria pelo "Ver como o aluno vê"). As três vão de borda a borda da área.
test('3440: índice e Resumo empilhados | editor | prévia ao vivo do aluno, de borda a borda; a prévia acompanha a edição', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 3440, { conteudo: LONGA });
  const esquerda = page.getByTestId('coluna-indice-e-resumo');
  const direita = page.getByTestId('coluna-previa-mobilidade');
  await expect(direita).toBeVisible();
  await expect(page.getByTestId('coluna-resumo-mobilidade')).toHaveCount(0);
  await expect(page.getByTestId('faixa-resumo-mobilidade')).toHaveCount(0);
  await expect(async () => {
    const m = await medirAreaDoEditor(page);
    const [e, painel, d] = [(await esquerda.boundingBox())!, (await page.locator('[id^="secao-"]').first().boundingBox())!, (await direita.boundingBox())!];
    expect(Math.abs(m.bloco.largura - m.area)).toBeLessThanOrEqual(1);
    expect(Math.abs(e.x - m.bloco.x)).toBeLessThanOrEqual(1);
    expect(Math.round(e.width)).toBe(320);
    expect(Math.round(d.width)).toBe(460);
    expect(Math.abs(painel.x - (e.x + e.width) - 24)).toBeLessThan(2);
    expect(Math.abs(d.x - (painel.x + painel.width) - 24)).toBeLessThan(2);
    expect(Math.abs(d.x + d.width - (m.bloco.x + m.bloco.largura))).toBeLessThan(2);
    expect(Math.abs(e.y - d.y)).toBeLessThan(2);
  }).toPass({ timeout: 5_000 });
  // O índice e, abaixo dele, o Resumo com os mesmos números e pendências; sem o botão, porque a prévia já está à vista.
  await expect(esquerda.getByRole('navigation', { name: 'Índice da mobilidade' })).toBeVisible();
  await esperarSelos(totaisDaMobilidade(esquerda), ['3 seções', '13 itens']);
  await expect(esquerda.getByText('2 pendências', { exact: true })).toBeVisible();
  const [caixaDoIndice, textoDoResumo] = [(await indice(page).boundingBox())!, (await totaisDaMobilidade(esquerda).boundingBox())!];
  expect(textoDoResumo.y).toBeGreaterThan(caixaDoIndice.y + caixaDoIndice.height);
  await expect(page.getByRole('button', { name: 'Ver como o aluno vê' })).toHaveCount(0);
  await esquerda.getByRole('button', { name: 'Abrir: Alongamento · Posterior sem prescrição' }).click();
  await expect(itemDoIndice(page, 'Alongamento')).toHaveAttribute('aria-current', 'location');
  await expect(page.getByRole('textbox', { name: 'Nome do item 1' })).toHaveValue('Posterior');
  // A prévia: o plano inteiro como o aluno vê, nada tocável, e acompanha o que ainda não foi salvo.
  const previa = page.getByRole('region', { name: 'Como o aluno vê' });
  await expect(previa.getByText('Item fictício 12')).toBeVisible();
  await expect(previa.getByText('Ver vídeo')).toHaveCount(2);
  await expect(previa.locator('[inert]')).toHaveCount(1);
  // Nada tocável nos cartões do aluno: desde 10/12 o único botão da região é o de recolher a coluna, no título dela.
  await expect(previa.getByRole('button')).toHaveCount(1);
  await expect(previa.getByRole('button')).toHaveAccessibleName('Recolher prévia do aluno');
  await itemDoIndice(page, 'Aquecimento').click();
  await linhaDoItem(page, 1, 12, 'Item fictício 1').click();
  await page.getByRole('textbox', { name: 'Nome do item 1', exact: true }).fill('Gato-vaca lento');
  await expect(previa.getByText('Gato-vaca lento')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Como o aluno vê' })).toHaveCount(0);
  await semEstouro(page);
  await capturar(page, 'mobilidade-3440-previa-ao-vivo', 1200);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('1366: sem a 3ª coluna, o Resumo é a faixa compacta acima das seções, com pendências e "Ver como o aluno vê"', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1366, { conteudo: LONGA });
  await expect(page.getByTestId('coluna-resumo-mobilidade')).toHaveCount(0);
  const faixa = page.getByTestId('faixa-resumo-mobilidade');
  await esperarSelos(totaisDaMobilidade(faixa), ['3 seções', '13 itens']);
  await expect(faixa.getByText('2 pendências', { exact: true })).toBeVisible();
  const [f, secoes] = [(await faixa.boundingBox())!, (await page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)3 seç/ }).boundingBox())!];
  expect(f.y + f.height).toBeLessThan(secoes.y);
  // Os números e as barras recolhidos; abrem pelo título.
  await expect(faixa.getByLabel('Itens: 13', { exact: true })).toHaveCount(0);
  await faixa.getByRole('button', { name: 'Números e itens por seção' }).click();
  await expect(faixa.getByLabel('Itens: 13', { exact: true })).toBeVisible();
  await faixa.getByRole('button', { name: 'Ver como o aluno vê' }).click();
  await expect(page.getByRole('dialog', { name: 'Como o aluno vê' }).getByText('Item fictício 12')).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('modelo em 1920: "Ver como o aluno vê" mostra as orientações do modelo e acompanha a edição', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirModelo(page, 1920);
  const resumo = page.getByTestId('coluna-resumo-mobilidade');
  await resumo.getByRole('button', { name: 'Ver como o aluno vê' }).click();
  const previa = page.getByRole('dialog', { name: 'Como o aluno vê' }).getByTestId('previa-da-mobilidade');
  // As orientações montam duas cópias invisíveis para medir (aluno/PecasDaMobilidade) e as tiram em seguida: enquanto existem,
  // o texto aparece três vezes e o `getByText` estrito falha. Espera a medida acabar; a conferência é a mesma.
  await expect(previa.getByTestId('orientacoes-medida-inteira')).toHaveCount(0);
  await expect(previa.getByText('Faça antes do treino, sem pressa, respirando fundo em cada posição.')).toBeVisible();
  // O link inválido não vira "Ver vídeo" (como na publicação): só o do item 1.
  await expect(previa.getByText('Ver vídeo')).toHaveCount(1);
  await page.getByRole('dialog', { name: 'Como o aluno vê' }).getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Como o aluno vê' })).toHaveCount(0);
  await abrirSobre(page);
  await page.getByRole('textbox', { name: 'Orientações (opcional)' }).fill('Novas orientações fictícias.');
  await resumo.getByRole('button', { name: 'Ver como o aluno vê' }).click();
  await expect(page.getByRole('dialog', { name: 'Como o aluno vê' }).getByTestId('orientacoes-medida-inteira')).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Como o aluno vê' }).getByText('Novas orientações fictícias.')).toBeVisible();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

/**
 * As colunas enchem a área (receita do treino, 30/11): em Automática o bloco (cabeçalho e corpo) tem a largura da área, sem
 * margem dos lados; em Limitada para nos 1800, centralizado. O índice tem 260, o Resumo 320 (da faixa larga em diante) e o
 * editor o resto; a linha termina onde termina a última coluna, e as ações do cabeçalho (ou da barra) também.
 */
const TETO_DO_BLOCO = { AUTOMATICA: Infinity, LIMITADA: 1800 } as const;
for (const qual of ['plano', 'modelo'] as const) {
  for (const largura of [1366, 1920, 2560, 3440]) {
    for (const preferencia of ['AUTOMATICA', 'LIMITADA'] as const) {
      test(`${qual}, ${largura} px, ${preferencia}: índice 260 | editor | Resumo 320 na largura da área (ou no teto, centralizado)`, async ({ page }) => {
        const { naoTratadas, errosDaPagina } = qual === 'plano'
          ? await abrir(page, largura, { conteudo: LONGA, larguraConteudo: preferencia })
          : await abrirModelo(page, largura, { larguraConteudo: preferencia });
        // 3440 em Automática (linha a partir de 2300 px, 08/12): índice e Resumo empilhados em 320 à esquerda e a prévia do
        // aluno em 460 à direita; nos outros casos, índice 260 | editor | Resumo 320.
        const aoVivo = largura === 3440 && preferencia === 'AUTOMATICA';
        const grupo = aoVivo ? page.getByTestId('coluna-indice-e-resumo') : indice(page);
        await expect(async () => {
          const m = await medirAreaDoEditor(page);
          const i = (await grupo.boundingBox())!;
          const editor = (await page.locator('[id^="secao-"]').first().boundingBox())!;
          const coluna = page.getByTestId(aoVivo ? 'coluna-previa-mobilidade' : 'coluna-resumo-mobilidade');
          const r = (await coluna.count()) ? await coluna.boundingBox() : null;
          const direitaDasColunas = r ? r.x + r.width : editor.x + editor.width;
          // Plano: o grupo dos botões da barra; modelo: as ações no cabeçalho único (o "Salvar modelo" é o último).
          const ultimoBotao = qual === 'plano'
            ? await page.evaluate(() => document.querySelector('[role="toolbar"][aria-label="Ações do editor"]')!.lastElementChild!.getBoundingClientRect().right)
            : (await page.getByRole('button', { name: 'Salvar modelo', exact: true }).boundingBox())!.x + (await page.getByRole('button', { name: 'Salvar modelo', exact: true }).boundingBox())!.width;
          expect(Math.abs(m.bloco.largura - Math.min(m.area, TETO_DO_BLOCO[preferencia]))).toBeLessThanOrEqual(1);
          expect(Math.abs(m.margemEsquerda - m.margemDireita)).toBeLessThanOrEqual(1);
          expect(Math.abs(i.x - m.bloco.x)).toBeLessThanOrEqual(1);
          expect(Math.round(i.width)).toBe(aoVivo ? 320 : 260);
          expect(Math.abs(editor.x - (i.x + i.width) - 24)).toBeLessThan(2);
          if (r) expect(Math.round(r.width)).toBe(aoVivo ? 460 : 320);
          expect(Math.abs(m.bloco.x + m.bloco.largura - direitaDasColunas)).toBeLessThan(1.5);
          expect(Math.abs(ultimoBotao - direitaDasColunas)).toBeLessThanOrEqual(2);
          // A 3ª coluna da faixa larga em diante (1920 com o menu aberto), também em Limitada (a regra do treino).
          if (largura === 1366) expect(r).toBeNull();
          if (largura >= 1920) expect(r).not.toBeNull();
        }).toPass({ timeout: 5_000 });
        await semEstouro(page);
        expect(naoTratadas).toEqual([]);
        expect(errosDaPagina).toEqual([]);
      });
    }
  }
}

test('modelo em 1920: cabeçalho único; "Sobre o modelo" é o 1º item do índice e a linha recolhível fica em cima da seção', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirModelo(page, 1920, { conteudo: LONGA });
  // O aviso no subtítulo do cabeçalho, como no modelo de treino; nada no corpo.
  await expect(page.getByText('Modelo do Planejamento · mudar aqui não altera os alunos que já receberam uma cópia', { exact: true })).toBeVisible();
  await expect(page.getByText('Este é um modelo do Planejamento. Mudar aqui não altera os alunos que já receberam uma cópia.')).toHaveCount(0);
  // Cabeçalho único: o nome é o título (com o lápis), e o estado e as ações ficam na mesma linha; desde 10/12 o cabeçalho
  // rola junto com a página (nada grudado: sem `#barra-do-editor`) e não há a barra do "Salvo".
  await expect(page.locator('#barra-do-editor')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Rotina fictícia da manhã' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salvar modelo', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aplicar ao aluno' })).toBeVisible();
  // O item é o 1º do índice, acima das seções e fora da numeração (ícone no lugar do número; não entra na ordem).
  const item = page.getByRole('button', { name: 'Sobre o modelo, Nome, descrição e orientações', exact: true });
  await expect(item).toBeVisible();
  await expect(indice(page).getByRole('listitem').first().getByRole('button')).toHaveAccessibleName(/^Sobre o modelo, /);
  expect(await ordemDasSecoes(page)).toEqual(['Aquecimento', 'Alongamento', 'Respiração']);
  const [caixaDoItem, caixaDaSecao] = [(await item.boundingBox())!, (await itemDoIndice(page, 'Aquecimento').boundingBox())!];
  expect(caixaDoItem.y + caixaDoItem.height).toBeLessThanOrEqual(caixaDaSecao.y);
  expect(Math.abs(caixaDoItem.x - caixaDaSecao.x)).toBeLessThan(2);
  // Só a seção aberta fica marcada como em edição (o "Sobre o modelo" não).
  await expect(emEdicao(page)).toHaveCount(1);
  await expect(itemDoIndice(page, 'Aquecimento')).toHaveAttribute('aria-current', 'location');
  // A linha na coluna da seção, em cima dela, com a mesma largura; em cima de qualquer seção escolhida.
  const cartao = page.locator('#sobre-do-modelo');
  const conferirCartao = async () => {
    const [c, s] = [(await cartao.boundingBox())!, (await page.locator('[id^="secao-"]').first().boundingBox())!];
    expect(Math.abs(c.x - s.x)).toBeLessThan(2);
    expect(Math.abs(c.width - s.width)).toBeLessThan(2);
    expect(c.y + c.height).toBeLessThan(s.y);
  };
  await conferirCartao();
  // Tocar no item (com a página rolada, a seção de 12 itens aberta) leva até a linha, logo abaixo da barra, abre-a e põe o foco
  // no botão do título dela.
  await rolarPagina(page, 800);
  await item.click();
  await expect(page.getByRole('button', { name: 'Sobre o modelo', exact: true })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Sobre o modelo', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('textbox', { name: 'Nome do modelo' })).toBeVisible();
  await expect.poll(async () => {
    const [b, c] = [await caixaDaBarra(page), await cartao.boundingBox()];
    return !!b && !!c && c.y >= b.y + b.height - 1 && c.y - (b.y + b.height) <= 24;
  }).toBe(true);
  // Outra seção escolhida: a linha continua em cima dela.
  await itemDoIndice(page, 'Alongamento').click();
  await conferirCartao();
  // O lápis do título também abre a linha e leva o foco ao Nome.
  await page.getByRole('button', { name: 'Sobre o modelo', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Nome do modelo' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Editar nome' }).click();
  await expect(page.getByRole('textbox', { name: 'Nome do modelo' })).toBeFocused();
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// Item 11 (28/11): o índice gruda abaixo da barra ao rolar, como o do questionário. Só uma seção abre por vez, então a "seção
// à vista" é a escolhida (`aria-current="location"`); escolher outra com a página rolada traz o topo dela para baixo da barra.
for (const largura of [1366, 1920]) {
  test(`índice grudado ao rolar e seção escolhida à vista (${largura}px)`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, { conteudo: LONGA });
    const nav = indice(page);
    await expect(nav).toBeVisible();
    expect(await nav.evaluate((e) => getComputedStyle(e).position)).toBe('sticky');
    // Um item aberto dá altura à página (com as linhas recolhidas ela quase não rola, sobretudo em 1920).
    await linhaDoItem(page, 3, 12, 'Item fictício 3').click();
    await expect(page.getByRole('textbox', { name: 'Nome do item 3' })).toBeVisible();
    await conferirGrudado(page, nav);
    // A coluna do índice continua com 260.
    expect(Math.round((await nav.boundingBox())!.width)).toBe(260);
    // Mover pelo ⋯ com o índice grudado e a página rolada: o índice acompanha a ordem.
    await page.getByRole('button', { name: 'Mais ações de Aquecimento' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Mover para baixo/ }).click();
    expect(await ordemDasSecoes(page)).toEqual(['Alongamento', 'Aquecimento', 'Respiração']);
    await page.getByRole('button', { name: 'Mais ações de Aquecimento' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Mover para cima/ }).click();
    expect(await ordemDasSecoes(page)).toEqual(['Aquecimento', 'Alongamento', 'Respiração']);
    await rolarPagina(page, 600);
    // Teclado: Enter no item escolhe a seção e o foco fica nele, para seguir pelo índice.
    const segunda = itemDoIndice(page, 'Alongamento');
    await segunda.focus();
    await page.keyboard.press('Enter');
    await expect(segunda).toHaveAttribute('aria-current', 'location');
    await expect(itemDoIndice(page, 'Aquecimento')).not.toHaveAttribute('aria-current', 'location');
    await expect(emEdicao(page)).toHaveCount(1);
    await expect.poll(async () => {
      const [b, s] = [await caixaDaBarra(page), await page.locator('#secao-s2').boundingBox()];
      return !!b && !!s && s.y >= b.y + b.height - 1 && s.y < 1000;
    }).toBe(true);
    await expect(segunda).toBeFocused();
    await semEstouro(page);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('celular (390): sem índice grudado, as seções empilhadas', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 390, { conteudo: LONGA });
  await expect(page.getByRole('navigation', { name: 'Índice da mobilidade' })).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('modelo sem nome: o item "Sobre o modelo" do índice leva o ponto de pendência, que some com o nome', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirModelo(page, 1920, { nome: '' });
  const sobre = indice(page).getByRole('button', { name: /^Sobre o modelo, / });
  await expect(sobre).toHaveAccessibleName('Sobre o modelo, Nome, descrição e orientações, pendente para publicar: falta o nome do modelo');
  await expect(sobre.getByTestId('pendencia-da-secao')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Nome do modelo' }).fill('Rotina fictícia');
  await expect(sobre).toHaveAccessibleName('Sobre o modelo, Nome, descrição e orientações');
  await expect(sobre.getByTestId('pendencia-da-secao')).toHaveCount(0);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('modelo no celular (390): "Sobre o modelo" acima das seções, sem índice', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirModelo(page, 390);
  await expect(indice(page)).toHaveCount(0);
  await abrirSobre(page);
  const [cartao, secoes] = [(await page.locator('#sobre-do-modelo').boundingBox())!, (await page.getByTestId('titulo-das-secoes').filter({ hasText: /(^|\D)3 seç/ }).boundingBox())!];
  expect(cartao.y + cartao.height).toBeLessThan(secoes.y);
  // Estreito, Nome e Descrição empilhados, cada um na largura do cartão.
  const [nome, descricao] = [(await page.getByRole('textbox', { name: 'Nome do modelo' }).boundingBox())!, (await page.getByRole('textbox', { name: 'Descrição (opcional)' }).boundingBox())!];
  expect(descricao.y).toBeGreaterThan(nome.y + nome.height);
  expect(Math.abs(nome.width - descricao.width)).toBeLessThan(2);
  await semEstouro(page);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// Correção de 30/11: miniatura do vídeo sem imagem (id que o app não lê ou miniatura que não carregou) = caixa neutra com o ▶,
// do mesmo tamanho, em vez de sumir.
test('vídeo: miniatura que não carrega vira a caixa neutra com o ▶ (1280px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrirModelo(page, 1280);
  await page.route(/i\.ytimg\.com/, (r) => r.fulfill({ status: 404, body: '' }));
  await linhaDoItem(page, 1, 3, 'Gato-vaca').click();
  const caixa = page.getByTestId('miniatura-do-video');
  await expect(caixa).toBeVisible();
  await expect(page.getByRole('img', { name: 'Miniatura do vídeo do item 1' })).toHaveCount(0);
  const { width, height } = (await caixa.boundingBox())!;
  expect(Math.round(width)).toBe(128);
  expect(Math.abs(height - 72)).toBeLessThan(2);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina.filter((e) => !/ytimg/.test(e))).toEqual([]);
});

/**
 * Correção de 30/11 e de 01/12 (capturas de 1366 a 3440): as linhas recolhidas têm a largura do cartão, com Nome | Prescrição |
 * Vídeo em 3 | 3 | 2 (antes paravam em 1184, com um vão vazio à direita). Item aberto (pedido de 11/12): sem a prévia embutida,
 * os campos ocupam a largura toda do item em grade (Nome | Prescrição; Vídeo | miniatura; Observação na linha toda, com a
 * contagem embaixo à direita), os rótulos na mesma coluna e "Excluir item" e "Fechar edição" encostados na borda direita.
 */
for (const largura of [1366, 1920, 2560, 3440]) {
  test(`modelo ${largura} px: linhas na largura do cartão em 3 | 3 | 2 e o item aberto em grade na largura toda`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirModelo(page, largura);
    const cabecalho = page.locator('[id^="secao-"]').first();
    const cartao = (await cabecalho.boundingBox())!;
    const [rotuloNome, rotuloPrescricao, rotuloVideo] = await Promise.all(['Nome', 'Prescrição', 'Vídeo'].map(async (t) => (await cabecalho.getByText(t, { exact: true }).boundingBox())!));
    expect(Math.abs(rotuloNome.width - rotuloPrescricao.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(rotuloVideo.width - (rotuloNome.width * 2) / 3)).toBeLessThanOrEqual(3);
    // A linha recolhida com o mesmo recuo dos dois lados do cartão: sem teto, sem vão vazio à direita.
    const recolhida = (await page.locator('#item-i2').boundingBox())!;
    expect(Math.abs((recolhida.x - cartao.x) - (cartao.x + cartao.width - recolhida.x - recolhida.width))).toBeLessThanOrEqual(8);
    await linhaDoItem(page, 1, 3, 'Gato-vaca').click();
    await conferirItemAbertoNaLarguraToda(page, largura >= 1920);
    await semEstouro(page);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina.filter((e) => !/ytimg/.test(e))).toEqual([]);
  });
}

/**
 * O item 1 aberto (com vídeo válido): nada da prévia embutida; Observação e rodapé de borda a borda do item (recuo de 12 e
 * borda de 1,5); os rótulos Nome, Vídeo e Observação na mesma coluna; `grade`: Nome | Prescrição lado a lado e a miniatura na
 * metade direita, ao lado do Vídeo; sem grade, um campo por linha.
 */
async function conferirItemAbertoNaLarguraToda(page: Page, grade: boolean) {
  const item = page.getByTestId('item-aberto');
  await expect(item.getByTestId('previa-do-item')).toHaveCount(0);
  await expect(item.getByText('Prévia para o aluno', { exact: true })).toHaveCount(0);
  await expect(item.getByRole('button', { name: /prévia/i })).toHaveCount(0);
  const aberto = (await item.boundingBox())!;
  const direitaDoItem = aberto.x + aberto.width - 12 - 1.5;
  const caixa = async (l: Locator) => (await l.boundingBox())!;
  // Observação na linha toda, com a contagem embaixo à direita.
  const observacao = await caixa(item.getByRole('textbox', { name: /^Observação do item 1/ }));
  expect(Math.abs(observacao.x + observacao.width - direitaDoItem)).toBeLessThanOrEqual(3);
  const contador = await caixa(item.getByText(/^\d+\/300$/));
  expect(contador.y).toBeGreaterThan(observacao.y + observacao.height - 1);
  expect(Math.abs(contador.x + contador.width - direitaDoItem)).toBeLessThanOrEqual(3);
  // Rodapé: "Fechar edição" encostado na borda direita do item e "Excluir item" logo antes, na mesma linha.
  const [fechar, excluir] = [await caixa(item.getByRole('button', { name: 'Fechar edição do item 1' })), await caixa(item.getByRole('button', { name: /^Excluir item:/ }))];
  expect(Math.abs(fechar.x + fechar.width - direitaDoItem)).toBeLessThanOrEqual(3);
  expect(Math.abs(excluir.y - fechar.y)).toBeLessThan(2);
  expect(excluir.x + excluir.width).toBeLessThanOrEqual(fechar.x);
  expect(excluir.x).toBeGreaterThan(aberto.x + aberto.width / 2);
  // A mesma coluna de rótulo nas linhas da esquerda.
  const rotulo = (nome: string) => caixa(item.getByRole('group', { name: nome, exact: true }).getByText(nome, { exact: true }));
  const [rNome, rVideo, rObs] = [await rotulo('Nome'), await rotulo('Vídeo'), await rotulo('Observação')];
  expect(Math.abs(rNome.x - rVideo.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(rNome.x - rObs.x)).toBeLessThanOrEqual(1);
  const [nome, prescricao] = [await caixa(item.getByRole('textbox', { name: 'Nome do item 1' })), await caixa(item.getByRole('textbox', { name: 'Prescrição do item 1' }))];
  const miniatura = await caixa(item.getByTestId('miniatura-do-video'));
  if (grade) {
    // Nome | Prescrição lado a lado (metade cada) e a Prescrição até a borda direita do item.
    expect(Math.abs(nome.y - prescricao.y)).toBeLessThan(2);
    expect(prescricao.x).toBeGreaterThan(nome.x + nome.width);
    expect(Math.abs(prescricao.x + prescricao.width - direitaDoItem)).toBeLessThanOrEqual(3);
    expect(Math.abs(nome.width - prescricao.width)).toBeLessThanOrEqual(2);
    // A miniatura na metade direita, na linha do Vídeo, pequena.
    const rotuloPrescricao = await rotulo('Prescrição');
    expect(Math.abs(miniatura.x - rotuloPrescricao.x)).toBeLessThanOrEqual(2);
    expect(miniatura.y).toBeGreaterThan(nome.y + nome.height);
    expect(miniatura.y).toBeLessThan(observacao.y);
    expect(miniatura.width).toBeLessThanOrEqual(160);
  } else {
    // Um campo por linha.
    expect(prescricao.y).toBeGreaterThan(nome.y + nome.height);
    expect(miniatura.y).toBeGreaterThan(prescricao.y + prescricao.height);
  }
}

// Item aberto no plano do aluno (pedido de 11/12): a mesma grade na largura toda em 1920 e 3440; em 3440 a coluna "Como o aluno
// vê" (ao vivo) continua acompanhando o item editado, já que a prévia embutida saiu.
for (const largura of [1920, 3440]) {
  test(`plano do aluno ${largura} px: item aberto em grade na largura toda, sem a prévia embutida`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrir(page, largura, { conteudo: COM_VIDEOS });
    await linhaDoItem(page, 1, 3, 'Gato-vaca').click();
    await conferirItemAbertoNaLarguraToda(page, true);
    if (largura === 3440) {
      const previa = page.getByRole('region', { name: 'Como o aluno vê' });
      await page.getByRole('textbox', { name: 'Prescrição do item 1' }).fill('3 x 12 lento');
      await expect(previa.getByText('3 x 12 lento', { exact: true })).toBeVisible();
      await page.getByRole('textbox', { name: 'Observação do item 1 (opcional)' }).fill('Sem dor, fictícia.');
      await expect(previa.getByText('Sem dor, fictícia.', { exact: true })).toBeVisible();
    }
    await semEstouro(page);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina.filter((e) => !/ytimg/.test(e))).toEqual([]);
  });
}

test('item aberto: a miniatura aparece com link válido (e abre o vídeo) e some sem link, quando o Vídeo ocupa a linha toda (1920px)', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1920, { conteudo: COM_VIDEOS });
  await page.context().route('https://youtu.be/**', (r) => r.fulfill({ body: '' }));
  await linhaDoItem(page, 1, 3, 'Gato-vaca').click();
  const item = page.getByTestId('item-aberto');
  const miniatura = item.getByTestId('miniatura-do-video');
  await expect(miniatura).toBeVisible();
  await expect(miniatura).toHaveAccessibleName('Abrir vídeo do item 1 (nova aba)');
  const [aba] = await Promise.all([page.waitForEvent('popup'), miniatura.click()]);
  await aba.waitForURL(/youtu\.be\/exemploFict/);
  await aba.close();
  // Sem link: nenhuma miniatura e o campo na linha toda (até a borda direita do item, como a Observação).
  await item.getByRole('button', { name: 'Trocar vídeo do item 1' }).click();
  const campo = item.getByRole('textbox', { name: 'Vídeo do item 1 (link do YouTube, opcional)' });
  await campo.fill('');
  await expect(miniatura).toHaveCount(0);
  const [v, o] = [(await campo.boundingBox())!, (await item.getByRole('textbox', { name: 'Observação do item 1 (opcional)' }).boundingBox())!];
  expect(Math.abs(v.x + v.width - (o.x + o.width))).toBeLessThanOrEqual(2);
  // Link inválido também não tem miniatura; o válido a traz de volta, já com o campo em foco.
  await campo.fill('https://exemplo.com/video');
  await expect(miniatura).toHaveCount(0);
  await campo.fill(VIDEO);
  await expect(miniatura).toBeVisible();
  await expect(campo).toBeFocused();
  await expect(linhaDoItem(page, 1, 3, 'Gato-vaca')).toHaveAccessibleName(/com vídeo/);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina.filter((e) => !/ytimg/.test(e))).toEqual([]);
});

for (const [nome, modelo] of [['plano do aluno', false], ['modelo', true]] as const) {
  test(`${nome} 390 px: item aberto empilhado, um campo por linha, com o rótulo em cima e o rodapé à direita`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = modelo ? await abrirModelo(page, 390) : await abrir(page, 390, { conteudo: COM_VIDEOS });
    const primeira = page.locator('[id^="secao-"]').first();
    await linhaDoItem(primeira, 1, 3, 'Gato-vaca').click();
    const item = page.getByTestId('item-aberto');
    await expect(item.getByTestId('previa-do-item')).toHaveCount(0);
    const caixa = async (l: Locator) => (await l.boundingBox())!;
    const campos = await Promise.all(['Nome do item 1', 'Prescrição do item 1'].map((n) => caixa(item.getByRole('textbox', { name: n }))));
    const [miniatura, observacao] = [await caixa(item.getByTestId('miniatura-do-video')), await caixa(item.getByRole('textbox', { name: 'Observação do item 1 (opcional)' }))];
    // Um por linha, na ordem: Nome, Prescrição, Vídeo (com a miniatura), Observação; rótulo em cima do campo.
    expect(campos[1].y).toBeGreaterThan(campos[0].y + campos[0].height);
    expect(miniatura.y).toBeGreaterThan(campos[1].y + campos[1].height);
    expect(observacao.y).toBeGreaterThan(miniatura.y + miniatura.height);
    const rotuloNome = await caixa(item.getByRole('group', { name: 'Nome', exact: true }).getByText('Nome', { exact: true }));
    expect(rotuloNome.y + rotuloNome.height).toBeLessThanOrEqual(campos[0].y + 1);
    const aberto = await caixa(item);
    const fechar = await caixa(item.getByRole('button', { name: 'Fechar edição do item 1' }));
    expect(Math.abs(fechar.x + fechar.width - (aberto.x + aberto.width - 12 - 1.5))).toBeLessThanOrEqual(3);
    await semEstouro(page);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina.filter((e) => !/ytimg/.test(e))).toEqual([]);
  });
}

// Capturas da correção de 30/11 (só com E2E_CAPTURAS): recolhidos, item aberto e "Ver como o aluno vê", com a prévia "Sempre
// aberta" (a das capturas que acharam os defeitos), nas larguras de PC e nos dois temas.
const ALTURAS = { 1366: 768, 1920: 1080, 2560: 1440, 3440: 1440 } as const;
for (const largura of [1366, 1920, 2560, 3440] as const) {
  for (const escuro of [false, true]) {
    test(`capturas do modelo (${largura}px, ${escuro ? 'escuro' : 'claro'})`, async ({ page }) => {
      test.skip(!PASTA_DAS_CAPTURAS, 'só com E2E_CAPTURAS');
      const tema = escuro ? 'escuro' : 'claro';
      const { naoTratadas, errosDaPagina } = await abrirModelo(page, largura, { escuro, previa: 'SEMPRE_ABERTA', altura: ALTURAS[largura] });
      const foto = (estado: string) => page.screenshot({ path: `${PASTA_DAS_CAPTURAS}/mobilidade-modelo-${estado}-${largura}-${tema}.png` });
      await foto('recolhidos');
      await linhaDoItem(page, 1, 3, 'Gato-vaca').click();
      await expect(page.getByText('Vídeo adicionado', { exact: true })).toHaveCount(1);
      await expect(page.getByRole('img', { name: 'Miniatura do vídeo do item 1' })).toBeVisible();
      await foto('item-aberto');
      // Em 3440 a prévia do aluno já está na 3ª coluna (não há "Ver como o aluno vê").
      if (largura < 3440) {
        const ver = largura >= 1920 ? page.getByTestId('coluna-resumo-mobilidade') : page.getByTestId('faixa-resumo-mobilidade');
        await ver.getByRole('button', { name: 'Ver como o aluno vê' }).click();
        await expect(page.getByRole('dialog', { name: 'Como o aluno vê' }).getByTestId('previa-da-mobilidade')).toBeVisible();
        await page.waitForTimeout(400);
        await foto('ver-como-aluno');
      }
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}
