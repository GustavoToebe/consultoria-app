import { expect, test, type Page } from '@playwright/test';

import type { ConteudoMobilidadeApi, PlanoDetalhe, Receita } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';

/**
 * Validação da mobilidade igual à do treino e da dieta (pedido de 11/12, `docs/planos/mobilidade-item-e-validacao-11-12.md`).
 * Plano do aluno: o botão de estado ao lado de "Publicar" ("Pronto para publicar" / "N problemas para publicar" / "N pontos para
 * revisar"); o toque valida, abre a lista de problemas e leva ao campo do primeiro (a linha aberta e o foco); cada problema da
 * lista leva ao seu campo; corrigir zera; publicar segue a regra do treino, que é da API (erro bloqueia; aviso pede "Publicar
 * mesmo assim"). Modelo do Planejamento: "Sem pendências" / "N pendências" das seis regras de verdade. A API falsa valida como o
 * `ValidadorMobilidade` (seção sem item, item sem nome, link fora do YouTube e observação acima de 300 são erro; seção sem
 * título é aviso; prescrição a API não confere). Só dados fictícios.
 */

const ALUNO_ID = 'a0000000-0000-4000-8000-0000000000v1';
const MOB_ID = 'p0000000-0000-4000-8000-0000000000v1';
const MODELO_ID = 'r0000000-0000-4000-8000-0000000000v1';

type Conteudo = ConteudoMobilidadeApi;
const item = (uid: string, nome: string, prescricao: string | null = '2 x 10', extra: { videoUrl?: string | null; observacao?: string | null } = {}) =>
  ({ uid, nome, prescricao, videoUrl: extra.videoUrl ?? null, observacao: extra.observacao ?? null });

/** O `ValidadorMobilidade` da API, só o que a tela precisa (as regras de forma; nunca a adequação da prescrição). */
function validarComoAApi(c: Conteudo) {
  const erros: { caminho: string; mensagem: string }[] = [];
  const avisos: { caminho: string; mensagem: string }[] = [];
  c.secoes.forEach((s, i) => {
    if (!s.titulo?.trim()) avisos.push({ caminho: `secoes[${i}].titulo`, mensagem: 'Seção sem título.' });
    if (!s.itens.length) erros.push({ caminho: `secoes[${i}].itens`, mensagem: 'Seção sem item.' });
    s.itens.forEach((it, j) => {
      const ci = `secoes[${i}].itens[${j}]`;
      if (!it.nome?.trim()) erros.push({ caminho: `${ci}.nome`, mensagem: 'Item sem nome.' });
      if (it.videoUrl?.trim() && !/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//.test(it.videoUrl.trim())) erros.push({ caminho: `${ci}.videoUrl`, mensagem: 'Link de vídeo não aceito. Use um link https do YouTube.' });
      if ((it.observacao ?? '').length > 300) erros.push({ caminho: `${ci}.observacao`, mensagem: 'Observação com mais de 300 caracteres.' });
    });
  });
  return { erros, avisos };
}

const detalhe = (rascunho: Conteudo, versaoPublicada = 0, versao = 1): PlanoDetalhe<Conteudo> => ({
  plano: {
    id: MOB_ID, alunoId: ALUNO_ID, pastaId: null, titulo: 'Mobilidade de teste', inicio: '2026-12-01', fim: '2026-12-28', ativo: true,
    versaoPublicada, publicadoEm: versaoPublicada ? '2026-12-11T12:00:00Z' : null, rascunhoAlteradoDepoisDePublicar: false, versao,
  },
  rascunho,
  versoes: versaoPublicada ? [{ id: 'v0000000-0000-4000-8000-0000000000v1', numero: versaoPublicada, publicadoEm: '2026-12-11T12:00:00Z' }] : [],
});

async function abrirDoAluno(page: Page, largura: number, inicial: Conteudo) {
  await page.setViewportSize({ width: largura, height: 1000 });
  let rascunho = inicial;
  let versao = 1;
  const publicacoes: boolean[] = [];
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /planos-mobilidade/${MOB_ID}`]: (_p, route) => json(route, detalhe(rascunho, 0, versao)),
    [`PUT /planos-mobilidade/${MOB_ID}/rascunho`]: (p, route) => {
      rascunho = (p.corpo as { conteudo: Conteudo }).conteudo;
      versao += 1;
      return json(route, detalhe(rascunho, 0, versao));
    },
    [`POST /planos-mobilidade/${MOB_ID}/validar`]: (_p, route) => json(route, validarComoAApi(rascunho)),
    [`POST /planos-mobilidade/${MOB_ID}/publicar`]: (p, route) => {
      const confirmar = !!(p.corpo as { confirmarAvisos?: boolean }).confirmarAvisos;
      publicacoes.push(confirmar);
      const r = validarComoAApi(rascunho);
      const campos = (lista: { caminho: string; mensagem: string }[]) => lista.map((x) => ({ field: x.caminho, message: x.mensagem }));
      if (r.erros.length) { const e = erroApi(422, 'O plano tem problemas.', 'PLANO_INVALIDO', campos(r.erros)); return json(route, e.corpo, e.status); }
      if (r.avisos.length && !confirmar) { const e = erroApi(422, 'Confira os avisos antes de publicar.', 'CONFIRMAR_AVISOS', campos(r.avisos)); return json(route, e.corpo, e.status); }
      versao += 1;
      return json(route, detalhe(rascunho, 1, versao));
    },
  });
  await page.goto(`/treinador/mobilidades/${MOB_ID}/editar`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByTestId('titulo-das-secoes')).toBeVisible();
  return { api, publicacoes };
}

const botaoDeEstado = (page: Page) => page.getByTestId('botao-da-validacao');
const publicar = async (page: Page) => {
  await page.getByRole('button', { name: 'Publicar mobilidade', exact: true }).click();
  await page.getByRole('dialog', { name: 'Publicar mobilidade' }).getByRole('button', { name: 'Publicar agora' }).click();
};
const lista = (page: Page) => page.getByText('Resultado da validação', { exact: true });

for (const largura of [1920, 390]) {
  test(`plano do aluno (${largura}px): problema aparece, o botão abre a lista e leva ao campo, publicar com erro é recusado e corrigir zera`, async ({ page }) => {
    const { api, publicacoes } = await abrirDoAluno(page, largura, {
      orientacoes: null,
      secoes: [
        { uid: 's1', titulo: 'Aquecimento', itens: [item('i1', 'Gato-vaca'), item('i2', 'Lunge')] },
        { uid: 's2', titulo: 'Alongamento', itens: [item('i3', 'Posterior'), item('i4', '', '30s')] },
      ],
    });
    const botao = botaoDeEstado(page);
    await expect(botao).toHaveText('1 problema para publicar');
    await expect(botao).toHaveAccessibleName('1 problema para publicar · Validar · Ir à primeira pendência');
    // Publicar com erro segue a regra do treino: a API recusa, nada é publicado e a lista mostra o erro.
    await publicar(page);
    await expect(page.getByText('Corrija os erros marcados antes de publicar.')).toBeVisible();
    await expect(lista(page)).toBeVisible();
    await expect(page.getByText('Item sem nome.', { exact: true })).toBeVisible();
    expect(publicacoes).toEqual([false]);
    await page.getByRole('button', { name: 'Fechar', exact: true }).first().click();
    await expect(lista(page)).toHaveCount(0);
    // O botão valida, abre a lista e leva ao campo: a seção Alongamento, o item 2 aberto e o foco no Nome.
    await botao.click();
    await expect(lista(page)).toBeVisible();
    const nome = page.getByRole('textbox', { name: 'Nome do item 2' });
    await expect(nome).toBeFocused();
    await expect.poll(() => api.pedidos.filter((p) => p.caminho.endsWith('/validar')).length).toBe(1);
    // O item da lista leva ao mesmo campo (o "onde" diz a seção pelo título), também saindo de outra seção.
    await page.getByRole('tab', { name: /^Aquecimento, / }).click();
    await expect(page.getByRole('textbox', { name: 'Nome do item 2' })).toHaveCount(0);
    await page.getByRole('link', { name: /^Ir até: Alongamento › item 2/ }).click();
    await expect(page.getByRole('tab', { name: /^Alongamento, / })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('textbox', { name: 'Nome do item 2' })).toBeFocused();
    // Corrigir zera: o botão fica verde e a lista acompanha a edição.
    await page.getByRole('textbox', { name: 'Nome do item 2' }).fill('Borboleta');
    await expect(botao).toHaveText('Pronto para publicar');
    await expect(page.getByText('Sem erros nem avisos', { exact: true })).toBeVisible();
    await publicar(page);
    await expect(page.getByText('Publicado v1. O aluno já vê esta versão.', { exact: true })).toBeVisible();
    expect(publicacoes).toEqual([false, false]);
  });
}

test('plano do aluno (1280px): aviso (seção sem nome, item sem prescrição) é "N pontos para revisar", leva ao campo e publica com confirmação, como no treino', async ({ page }) => {
  const { publicacoes } = await abrirDoAluno(page, 1280, {
    orientacoes: null,
    secoes: [
      { uid: 's1', titulo: 'Aquecimento', itens: [item('i1', 'Gato-vaca'), item('i2', 'Lunge', null)] },
      { uid: 's2', titulo: null, itens: [item('i3', 'Posterior')] },
    ],
  });
  const botao = botaoDeEstado(page);
  await expect(botao).toHaveText('2 pontos para revisar');
  await botao.click();
  await expect(page.getByRole('textbox', { name: 'Prescrição do item 2' })).toBeFocused();
  // A lista traz os dois avisos (o da prescrição só daqui; o da seção também da API), cada um com o seu campo.
  await expect(page.getByText('Item sem prescrição: o aluno vê “—”.', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: /^Ir até: seção 2/ }).click();
  await expect(page.getByRole('textbox', { name: 'Título da seção 2' })).toBeFocused();
  // Aviso não bloqueia: a API pede confirmação, e "Publicar mesmo assim" publica.
  await publicar(page);
  const painel = page.getByRole('alertdialog', { name: 'Publicar com avisos?' });
  await expect(painel.getByText('Seção sem título.')).toBeVisible();
  await painel.getByRole('button', { name: 'Publicar mesmo assim' }).click();
  await expect(page.getByText('Publicado v1. O aluno já vê esta versão.', { exact: true })).toBeVisible();
  expect(publicacoes).toEqual([false, true]);
  // Corrigir os dois zera.
  await page.getByRole('textbox', { name: 'Título da seção 2' }).fill('Alongamento');
  await expect(botao).toHaveText('1 ponto para revisar');
  await botao.click();
  await expect(page.getByRole('textbox', { name: 'Prescrição do item 2' })).toBeFocused();
  await page.keyboard.type('2 x 20s');
  await expect(botao).toHaveText('Pronto para publicar');
});

test('plano do aluno (1920px): a pendência do Resumo também abre a linha e foca o campo', async ({ page }) => {
  await abrirDoAluno(page, 1920, {
    orientacoes: null,
    secoes: [{ uid: 's1', titulo: 'Aquecimento', itens: [item('i1', 'Gato-vaca'), item('i2', 'Lunge', '2 x 10', { videoUrl: 'https://exemplo.com/video' })] }],
  });
  await expect(botaoDeEstado(page)).toHaveText('1 problema para publicar');
  // As pendências ficam no Resumo da 3ª coluna (o `ResumoDaMobilidade` com `aoAbrirPendencia`).
  await page.getByTestId('coluna-resumo-mobilidade').getByRole('button', { name: 'Abrir: Aquecimento · Lunge com link de vídeo inválido' }).click();
  await expect(page.getByRole('textbox', { name: 'Vídeo do item 2 (link do YouTube, opcional)' })).toBeFocused();
  await page.getByRole('textbox', { name: 'Vídeo do item 2 (link do YouTube, opcional)' }).fill('');
  await expect(botaoDeEstado(page)).toHaveText('Pronto para publicar');
});

// ---- Modelo do Planejamento ----

async function abrirModelo(page: Page, largura: number, conteudo: Conteudo) {
  await page.setViewportSize({ width: largura, height: 1000 });
  const modelo: Receita = { id: MODELO_ID, tipo: 'MOBILIDADE', origem: 'CONSULTORIA', nome: 'Rotina fictícia', descricao: null, conteudo, ordem: 0, pastaId: null, versao: 1 };
  await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'TREINO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /pastas-modelos': { corpo: [] },
    'GET /receitas': { corpo: [] },
    [`GET /receitas/${MODELO_ID}`]: (_p, route) => json(route, modelo),
  });
  await page.goto(`/treinador/planejamento/modelo/${MODELO_ID}/editar`);
  await expect(page.getByRole('heading', { name: 'Sobre o modelo' })).toBeVisible();
}

for (const largura of [1920, 390]) {
  test(`modelo (${largura}px): as seis regras viram "N pendências" de verdade, o botão leva ao campo e corrigir chega a "Sem pendências"`, async ({ page }) => {
    await abrirModelo(page, largura, {
      orientacoes: null,
      secoes: [
        { uid: 's1', titulo: null, itens: [item('i1', 'Gato-vaca', null, { videoUrl: 'https://exemplo.com/v', observacao: 'a'.repeat(301) })] },
        { uid: 's2', titulo: 'Vazia', itens: [] },
        { uid: 's3', titulo: 'Final', itens: [item('i2', '')] },
      ],
    });
    const botao = botaoDeEstado(page);
    // Seção 1 sem nome, item sem prescrição, link inválido e observação longa; seção Vazia sem item; item sem nome em Final.
    await expect(botao).toHaveText('6 pendências');
    // O primeiro erro (o link), não o primeiro aviso.
    await botao.click();
    const video = page.getByRole('textbox', { name: 'Vídeo do item 1 (link do YouTube, opcional)' });
    await expect(video).toBeFocused();
    await video.fill('');
    await expect(botao).toHaveText('5 pendências');
    await botao.click();
    const observacao = page.getByRole('textbox', { name: 'Observação do item 1 (opcional)' });
    await expect(observacao).toBeFocused();
    await observacao.fill('Sem dor.');
    await expect(botao).toHaveText('4 pendências');
    // Seção sem item: leva ao "Novo item" dela (a aba da seção escolhida e o foco no botão do bloco).
    await botao.click();
    await expect(page.getByRole('tab', { name: /^Vazia, / })).toHaveAttribute('aria-selected', 'true');
    const novoItem = page.getByTestId('novo-item').getByRole('button', { name: 'Novo item', exact: true });
    // Soft: hoje o foco não chega (o seletor do campo aponta o `View` em volta do botão; ver o relatório), sem esconder o resto.
    await expect.soft(novoItem).toBeFocused();
    await novoItem.click();
    // O item novo nasce sem nome (erro) e sem prescrição (aviso): com o nome, sobra o aviso.
    await page.keyboard.type('Respiração');
    await expect(botao).toHaveText('4 pendências');
    await botao.click();
    await expect(page.getByRole('textbox', { name: 'Nome do item 1' }).last()).toBeFocused();
    await page.keyboard.type('Postura final');
    await expect(botao).toHaveText('3 pendências');
    // Só avisos: a seção sem nome e as duas prescrições.
    await botao.click();
    await expect(page.getByRole('textbox', { name: 'Título da seção 1' })).toBeFocused();
    await page.keyboard.type('Aquecimento');
    await expect(botao).toHaveText('2 pendências');
    for (let i = 0; i < 2; i++) {
      await botao.click();
      // O foco chega depois da espera da seleção: digitar antes perde o começo do texto.
      await expect(page.getByRole('textbox', { name: /^Prescrição do item \d+$/ }).and(page.locator(':focus'))).toHaveCount(1);
      await page.keyboard.type('2 x 10');
    }
    await expect(botao).toHaveText('Sem pendências');
    await expect(botao).toHaveAccessibleName('Sem pendências');
  });
}
