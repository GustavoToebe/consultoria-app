import { expect, test, type Page } from '@playwright/test';

import type { ConfiguracaoInscricao } from '../src/api/inscricoesTipos';
import type { ConteudoQuestionario, CriarQuestionarioRequest, FinalidadeQuestionario, QuestionarioDetalhe } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { abrirEditor, ATUALIZACAO_ID, CONFIG, gravarPreferencias, INSCRICAO_ID } from './editor-questionario.dados';

/**
 * Onboarding rápido, Frente 4 (D11 de `docs/planos/onboarding-otp-anamnese-04-12.md`), nas duas larguras:
 * (a) o "Novo" das três abas começa de um modelo pronto (o recomendado já marcado) e manda `modeloFabrica`;
 * (b) o editor da Inscrição configura o link DELE (`/questionarios/{id}/link*`) e a Prévia mostra o que está no formulário;
 * (c) a faixa de 1 clique no rodapé da seção e o "Publicar" que salva e publica numa ação só (painel só com avisos).
 * Capturas só com `E2E_CAPTURAS` (fora do git). Só dados fictícios.
 */
const CAPTURAS = process.env.E2E_CAPTURAS;
const NOVO_ID = 'q0000000-0000-4000-8000-000000000077';

const UMA_SECAO: ConteudoQuestionario = {
  formato: 2, instrucoes: [],
  secoes: [{ uid: 'sec-rotina', titulo: 'Rotina', perguntas: [{ id: 'treina', tipo: 'SIM_NAO', rotulo: 'Já treina?', obrigatoria: false }] }],
};

const detalhe = (id: string, finalidade: FinalidadeQuestionario, rascunho: ConteudoQuestionario, extra: Partial<QuestionarioDetalhe> = {}): QuestionarioDetalhe => ({
  id, nome: 'Questionário fictício', descricao: null, finalidade, padrao: false, arquivado: false, versaoPublicada: 1, publicadoEm: '2026-11-10T12:00:00Z',
  alteradoDesdePublicacao: false, rascunhoAlteradoEm: '2026-11-10T12:00:00Z', uso: { alunos: 0, pastas: 0, envios: 0 }, versao: 2, rascunho,
  versoes: [{ numero: 1, publicadoEm: '2026-11-10T12:00:00Z' }], ...extra,
});

// ---- (a) Modelos prontos no "Novo" ----

const ABAS = [
  { aba: 'anamnese', finalidade: 'ANAMNESE', novo: 'Nova anamnese', nome: 'Nome da anamnese', recomendado: /^Anamnese completa \(recomendado\)/,
    escolher: /^Anamnese essencial\./, esperado: { origem: 'FABRICA', modeloFabrica: 'ANAMNESE_ESSENCIAL' } },
  { aba: 'inscricao', finalidade: 'INSCRICAO', novo: 'Novas perguntas', nome: 'Nome do questionário', recomendado: /^Captação completa \(recomendado\)/,
    escolher: /^Em branco\./, esperado: { origem: 'VAZIO' } },
  { aba: 'atualizacao', finalidade: 'ATUALIZACAO', novo: 'Novo questionário', nome: 'Nome do questionário', recomendado: /^Atualização padrão \(recomendado\)/,
    escolher: null, esperado: { origem: 'FABRICA', modeloFabrica: 'PADRAO' } },
] as const;

async function abrirPlanejamento(page: Page, aba: string, largura: number, criar: Parameters<typeof simularApi>[1] = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await gravarPreferencias(page, 'CLARO');
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'QUESTIONARIO_ALTERAR'] })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /inscricoes/configuracao': { corpo: CONFIG },
    'GET /questionarios': { corpo: [] },
    ...criar,
  });
  await page.goto(`/treinador/planejamento?aba=${aba}`);
  return api;
}

test('lista com a trava "só os próprios alunos" (`uso` nulo): sem contagem de uso, e excluir não diz quantos', async ({ page }) => {
  const { errosDaPagina } = await abrirPlanejamento(page, 'atualizacao', 1280, {
    'GET /questionarios': { corpo: [{ ...detalhe(NOVO_ID, 'ATUALIZACAO', UMA_SECAO), uso: null }] },
  });
  await expect(page.getByText(/Publicado v1/)).toBeVisible();
  await expect(page.getByText(/Sem uso ainda|envio|null/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Mais ações de Questionário fictício' }).click();
  await page.getByText('Excluir questionário', { exact: true }).click();
  await expect(page.getByText('Quem o usava passa a usar o padrão da consultoria. Esta ação não pode ser desfeita.')).toBeVisible();
  expect(errosDaPagina).toEqual([]);
});

for (const largura of [390, 1280]) {
  for (const a of ABAS) {
    test(`${largura} px, ${a.aba}: o "Novo" abre com o modelo recomendado marcado e manda o modelo escolhido`, async ({ page }) => {
      const { pedidos, naoTratadas, errosDaPagina } = await abrirPlanejamento(page, a.aba, largura, {
        'POST /questionarios': (p, route) => json(route, detalhe(NOVO_ID, a.finalidade, UMA_SECAO, { versaoPublicada: 0, versoes: [], nome: (p.corpo as CriarQuestionarioRequest).nome })),
        [`GET /questionarios/${NOVO_ID}`]: { corpo: detalhe(NOVO_ID, a.finalidade, UMA_SECAO, { versaoPublicada: 0, versoes: [] }) },
        [`GET /questionarios/${NOVO_ID}/link`]: { corpo: { ...CONFIG, aberta: false, codigo: null, link: null, camposOcultos: [] } },
      });
      await page.getByRole('button', { name: a.novo, exact: true }).click();
      const folha = page.getByRole('dialog', { name: a.novo });
      await expect(folha.getByRole('radio', { name: a.recomendado })).toHaveAttribute('aria-checked', 'true');
      await expect(folha.getByRole('radio', { name: /^Em branco\./ })).toHaveAttribute('aria-checked', 'false');
      if (a.escolher) await folha.getByRole('radio', { name: a.escolher }).click();
      await folha.getByLabel(a.nome).fill('Questionário de teste');
      if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/novo-${a.aba}-${largura}.png`, fullPage: true });
      await folha.getByRole('button', { name: 'Criar e editar', exact: true }).click();

      await expect.poll(() => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === '/questionarios').length).toBe(1);
      const corpo = pedidos.find((p) => p.metodo === 'POST' && p.caminho === '/questionarios')?.corpo as CriarQuestionarioRequest;
      expect(corpo).toEqual({ nome: 'Questionário de teste', descricao: null, finalidade: a.finalidade, ...a.esperado });
      await expect(page).toHaveURL(new RegExp(`/treinador/planejamento/questionario/${NOVO_ID}`));
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }

  test(`${largura} px: falha ao criar mostra o erro na folha, que continua aberta com o que foi digitado`, async ({ page }) => {
    const { naoTratadas, errosDaPagina } = await abrirPlanejamento(page, 'anamnese', largura, {
      'POST /questionarios': erroApi(409, 'Já existe um questionário com esse nome.', 'QUESTIONARIO_NOME_EM_USO'),
    });
    await page.getByRole('button', { name: 'Nova anamnese', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Nova anamnese' });
    await folha.getByLabel('Nome da anamnese').fill('Anamnese repetida');
    await folha.getByRole('button', { name: 'Criar e editar', exact: true }).click();
    await expect(folha.getByText('Já existe um questionário com esse nome.')).toBeVisible();
    await expect(folha.getByLabel('Nome da anamnese')).toHaveValue('Anamnese repetida');
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

// ---- (c) Faixa de 1 clique e "Publicar" ----

/** `POST /questionarios/{id}/publicar` que responde, na ordem, com cada item (`ok` = publicado v2; senão o erro). */
function publicacoes(respostas: ('ok' | ReturnType<typeof erroApi>)[], rascunho: () => ConteudoQuestionario) {
  let vez = 0;
  return (_p: unknown, route: Parameters<typeof json>[0]) => {
    const r = respostas[Math.min(vez++, respostas.length - 1)];
    if (r === 'ok') return json(route, detalhe(ATUALIZACAO_ID, 'ATUALIZACAO', rascunho(), { versaoPublicada: 2, versao: 9, versoes: [{ numero: 1, publicadoEm: '2026-11-10T12:00:00Z' }, { numero: 2, publicadoEm: '2026-12-04T12:00:00Z' }] }));
    return route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(r.corpo) });
  };
}

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`${largura} px, ${tema.toLowerCase()}: "+ Sim/Não" cria a pergunta com o foco no texto e "Publicar" salva e publica sem painel`, async ({ page }) => {
      let ultimo = UMA_SECAO;
      const { pedidos, naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'atualizacao', largura, tema, rascunho: UMA_SECAO, extra: {
        [`POST /questionarios/${ATUALIZACAO_ID}/publicar`]: publicacoes(['ok'], () => ultimo),
      } });
      await expect(page.getByRole('heading', { name: 'Questionário de atualização', level: 1 })).toBeVisible();
      const faixa = page.getByRole('group', { name: 'Adicionar pergunta em Rotina' });
      for (const rotulo of ['+ Texto', '+ Escolha única', '+ Múltipla', '+ Sim/Não', '+ Fotos']) await expect(faixa.getByRole('button', { name: rotulo, exact: true })).toBeVisible();
      await faixa.getByRole('button', { name: '+ Sim/Não', exact: true }).click();
      const texto = page.getByLabel('Texto da pergunta').last();
      await expect(texto).toBeFocused();
      await page.keyboard.type('Dorme bem?');
      if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/faixa-rapida-${largura}-${tema.toLowerCase()}.png`, fullPage: true });

      // Sem "Salvar rascunho" antes: o Publicar salva (PUT) e publica (POST), sem painel de confirmação.
      await page.getByRole('button', { name: 'Publicar questionário', exact: true }).click();
      await expect(page.getByText('Publicado v2.', { exact: false })).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      const put = pedidos.findIndex((p) => p.metodo === 'PUT' && p.caminho === `/questionarios/${ATUALIZACAO_ID}`);
      const post = pedidos.findIndex((p) => p.metodo === 'POST' && p.caminho === `/questionarios/${ATUALIZACAO_ID}/publicar`);
      expect(put).toBeGreaterThanOrEqual(0);
      expect(post).toBeGreaterThan(put);
      ultimo = (pedidos[put].corpo as { conteudo: ConteudoQuestionario }).conteudo;
      expect(ultimo.secoes[0].perguntas.map((p) => [p.tipo, p.rotulo])).toEqual([['SIM_NAO', 'Já treina?'], ['SIM_NAO', 'Dorme bem?']]);
      expect(pedidos[post].corpo).toMatchObject({ confirmarAvisos: false });
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }

  test(`${largura} px: com avisos o painel pede confirmação; com erro do validador a lista "Corrija antes de publicar" aparece`, async ({ page }) => {
    const aviso = erroApi(422, 'Confira os avisos.', 'CONFIRMAR_AVISOS', [{ field: 'secoes[0].perguntas[0].rotulo', message: 'Pergunta muito parecida com outra.' }]);
    const invalido = erroApi(422, 'Questionário inválido.', 'QUESTIONARIO_INVALIDO', [{ field: 'secoes[0].titulo', message: 'Informe o título da seção.' }]);
    const { pedidos, naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'atualizacao', largura, rascunho: UMA_SECAO, extra: {
      [`POST /questionarios/${ATUALIZACAO_ID}/publicar`]: publicacoes([aviso, 'ok', invalido], () => UMA_SECAO),
    } });
    const publicar = page.getByRole('button', { name: 'Publicar questionário', exact: true });
    await publicar.click();
    const painel = page.getByRole('alertdialog', { name: 'Publicar com avisos?' });
    await expect(painel.getByText('Pergunta muito parecida com outra.')).toBeVisible();
    await painel.getByRole('button', { name: 'Publicar mesmo assim', exact: true }).click();
    await expect(page.getByText('Publicado v2.', { exact: false })).toBeVisible();
    const posts = () => pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/questionarios/${ATUALIZACAO_ID}/publicar`).map((p) => p.corpo);
    expect(posts()).toMatchObject([{ confirmarAvisos: false }, { confirmarAvisos: true }]);

    await publicar.click();
    await expect(page.getByText('Corrija antes de publicar')).toBeVisible();
    await expect(page.getByText('Informe o título da seção.').first()).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: rascunho vazio mostra a galeria da primeira pergunta e a escolhida já abre com o foco no texto`, async ({ page }) => {
    const vazio: ConteudoQuestionario = { formato: 2, instrucoes: [], secoes: [{ uid: 'sec-1', titulo: 'Nova seção', perguntas: [] }] };
    const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'atualizacao', largura, rascunho: vazio });
    await expect(page.getByText('Adicione a primeira pergunta')).toBeVisible();
    await page.getByRole('button', { name: 'Texto curto', exact: true }).click();
    await expect(page.getByLabel('Texto da pergunta').last()).toBeFocused();
    await expect(page.getByRole('group', { name: 'Adicionar pergunta em Nova seção' })).toBeVisible();
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  // ---- (b) Configuração do link no editor da Inscrição ----

  test(`${largura} px, Inscrição: sem "+ Fotos"; a configuração do link deste questionário muda a Prévia e salva nas rotas dele`, async ({ page }) => {
    let atual: ConfiguracaoInscricao = { ...CONFIG, camposOcultos: [], perguntarPlano: true, mostrarPrecoDosPlanos: false };
    const { pedidos, naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'inscricao', largura, tema: 'CLARO', extra: {
      [`GET /questionarios/${INSCRICAO_ID}/link`]: (_p, route) => json(route, atual),
      [`PUT /questionarios/${INSCRICAO_ID}/link`]: (p, route) => {
        const c = p.corpo as { aberta: boolean; perguntarPlano: boolean; mostrarPrecoDosPlanos: boolean };
        atual = { ...atual, aberta: c.aberta, perguntarPlano: c.perguntarPlano, mostrarPrecoDosPlanos: c.mostrarPrecoDosPlanos, versao: atual.versao + 1 };
        return json(route, atual);
      },
      [`PUT /questionarios/${INSCRICAO_ID}/link/campos-ocultos`]: (p, route) => {
        atual = { ...atual, camposOcultos: (p.corpo as { camposOcultos: ConfiguracaoInscricao['camposOcultos'] }).camposOcultos, versao: atual.versao + 1 };
        return json(route, atual);
      },
      'GET /responsaveis': { corpo: [{ id: 'u0000000-0000-4000-8000-000000000001', nome: 'Treinador Fictício' }] },
    } });
    await expect(page.getByRole('heading', { name: 'Perguntas da inscrição', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: '+ Texto', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: '+ Fotos', exact: true })).toHaveCount(0);

    const cartao = page.getByText('Configuração da página e do link');
    await expect(cartao).toBeVisible();
    await expect(page.getByText('Recebendo inscrições')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copiar link', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Editar configuração', exact: true }).click();
    await page.getByRole('switch', { name: 'Mostrar "Instagram"' }).click();
    await page.getByRole('switch', { name: 'Perguntar o plano' }).click();
    await expect(page.getByText('Alterações não salvas')).toBeVisible();
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/inscricao-config-${largura}.png`, fullPage: true });

    // A Prévia mostra o que está no formulário, antes de salvar: sem o Instagram.
    const abaPrevia = page.getByRole('tab', { name: 'Prévia' });
    if (await abaPrevia.count()) await abaPrevia.click();
    await expect(page.getByLabel('WhatsApp com DDD')).toBeVisible();
    await expect(page.getByLabel('Instagram (opcional)')).toHaveCount(0);
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/inscricao-previa-${largura}.png`, fullPage: true });

    await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click();
    await expect(page.getByText('Configuração do link salva.')).toBeVisible();
    const corpo = (caminho: string) => pedidos.find((p) => p.metodo === 'PUT' && p.caminho === caminho)?.corpo;
    expect(corpo(`/questionarios/${INSCRICAO_ID}/link`)).toMatchObject({ aberta: true, perguntarPlano: false, mostrarPrecoDosPlanos: false, versao: CONFIG.versao });
    expect(corpo(`/questionarios/${INSCRICAO_ID}/link/campos-ocultos`)).toEqual({ camposOcultos: ['INSTAGRAM'], versao: CONFIG.versao + 1 });
    // Nada vai às rotas do link padrão (`/inscricoes/configuracao`): este editor só mexe no link dele.
    expect(pedidos.some((p) => p.metodo === 'PUT' && p.caminho.startsWith('/inscricoes/configuracao'))).toBe(false);
    await expect(page.getByText('Alterações não salvas')).toHaveCount(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px, Inscrição: 409 ao salvar o link recarrega a configuração e avisa`, async ({ page }) => {
    const { pedidos, naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'inscricao', largura, extra: {
      [`PUT /questionarios/${INSCRICAO_ID}/link`]: erroApi(409, 'Outra pessoa ou aba alterou o link de inscrição.', 'CONFLITO_EDICAO'),
      'GET /responsaveis': { corpo: [] },
    } });
    await page.getByRole('button', { name: 'Editar configuração', exact: true }).click();
    await page.getByRole('switch', { name: 'Receber inscrições pelo link' }).click();
    await page.getByRole('button', { name: 'Salvar configuração', exact: true }).click();
    await expect(page.getByText('O link foi alterado em outro lugar. Recarregamos para você conferir.')).toBeVisible();
    await expect.poll(() => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === `/questionarios/${INSCRICAO_ID}/link`).length).toBe(2);
    await expect(page.getByText('Alterações não salvas')).toHaveCount(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px, Inscrição: a Prévia mostra só os planos do Financeiro marcados para a inscrição`, async ({ page }) => {
    const plano = (id: string, nome: string, mostrarNaInscricao: boolean) => ({
      id, nome, valorCentavos: 19900, periodicidade: 'MENSAL', arquivado: false, criadoEm: '2026-11-01T12:00:00Z', versao: 1, tempoMinimoMeses: null,
      regraDeSaida: null, linkDePagamento: null, incluiTreino: true, incluiDieta: true, mostrarNaInscricao,
    });
    const { naoTratadas, errosDaPagina } = await abrirEditor(page, { qual: 'inscricao', largura, eu: { permissoes: ['FINANCEIRO_LER'], pagamentosHabilitados: true }, extra: {
      'GET /financeiro/planos': { corpo: [plano('p0000000-0000-4000-8000-000000000001', 'Mensal Fictício', true), plano('p0000000-0000-4000-8000-000000000002', 'Plano interno', false)] },
    } });
    await page.getByRole('tab', { name: 'Prévia' }).click();
    await expect(page.getByRole('radio', { name: /Mensal Fictício/ }).first()).toBeVisible();
    await expect(page.getByRole('radio', { name: /Plano interno/ })).toHaveCount(0);
    await expect(page.getByRole('radio', { name: /Outro \/ ainda não sei/ }).first()).toBeVisible();
    // O preço só aparece com a opção do link ligada (desligada no fixture).
    await expect(page.getByText('R$ 199,00', { exact: false })).toHaveCount(0);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
