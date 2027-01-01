import { expect, test, type Page } from '@playwright/test';

import type { AprovacaoResponse, OfertaDoLink, OfertaPublica } from '../src/api/inscricoesTipos';
import type { AcessoDoAluno, AlunoDetalhe } from '../src/api/tipos';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, erroApi, json, sessao, simularApi, TREINADOR } from './api-falsa';
import { abrirEditor, INSCRICAO_ID } from './editor-questionario.dados';
import { CODIGO, contagensFalsas, detalheFalso, paginaPublica, resumoFalso, rotasDaTela } from './inscricoes-falsas';

/**
 * E5 de `docs/planos/videos-plano-unico-23-12.md`: a oferta do link (editor e página pública), a aprovação em período de teste,
 * o prazo de acesso na ficha e a tela do aluno com o prazo vencido, em 390 e 1280 px. Capturas só com `E2E_CAPTURAS`.
 * Só dados fictícios.
 */
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000e51';

async function capturar(page: Page, nome: string) {
  if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/e5-${nome}.png`, fullPage: true });
}

const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

const OFERTA: OfertaPublica = {
  versao: 3,
  categoria: 'Consultoria on-line', descricao: 'Acompanhamento com treino montado para você.', diasDeTeste: 7, validaAte: '2027-01-31',
  plano: { id: 'b0000000-0000-4000-8000-000000000e51', nome: 'Consultoria mensal', periodicidade: 'MENSAL', valorCentavos: 39700 },
  temTreino: true, temAnamnese: true,
};

for (const largura of [390, 1280]) {
  test(`${largura} px: a página pública mostra o que a pessoa recebe, o preço e que nada é cobrado agora`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica({ oferta: OFERTA, perguntarPlano: false }) },
    });
    await page.goto(`/inscricao/${CODIGO}`);
    await expect(page.getByText('Plano Consultoria mensal', { exact: false })).toBeVisible();
    await expect(page.getByText('7 dias de teste a partir da aprovação.')).toBeVisible();
    await expect(page.getByText('Nada é cobrado agora.', { exact: false })).toBeVisible();
    await expect(page.getByText('Inscrições até 31/01/2027.')).toBeVisible();
    await capturar(page, `pagina-publica-${largura}`);
    await semRolagemLateral(page);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: o envio leva a versão da oferta; se ela mudou, a página avisa e recarrega`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    const { pedidos, errosDaPagina } = await simularApi(page, {
      [`GET /publico/inscricoes/${CODIGO}`]: { corpo: paginaPublica({ oferta: OFERTA, perguntarPlano: false, campos: [] }) },
      [`POST /publico/inscricoes/${CODIGO}`]: erroApi(409, 'A oferta mudou.', 'OFERTA_ALTERADA'),
    });
    await page.goto(`/inscricao/${CODIGO}`);
    await page.getByLabel('Nome').fill('Pessoa Fictícia');
    await page.getByLabel('WhatsApp com DDD').pressSequentially('11987654321');
    await page.getByRole('button', { name: 'Enviar inscrição' }).click();
    await expect(page.getByText('A oferta deste link mudou.', { exact: false })).toBeVisible();
    expect(pedidos.find((p) => p.metodo === 'POST' && p.caminho.startsWith('/publico/'))?.corpo).toMatchObject({ ofertaVersao: 3 });
    await expect.poll(() => pedidos.filter((p) => p.metodo === 'GET' && p.caminho === `/publico/inscricoes/${CODIGO}`).length).toBe(2);
    await expect(page.getByLabel('Nome')).toHaveValue('Pessoa Fictícia');
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: aluno com o teste vencido vê só a tela de acesso encerrado, sem cobrança nem menu`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await fixarHoje(page);
    const base = await sessaoDeAluno(page);
    const eu = (base['GET /eu'] as { corpo: Record<string, unknown> }).corpo;
    const { naoTratadas, errosDaPagina } = await simularApi(page, {
      ...base,
      'GET /eu': { corpo: { ...eu, aluno: { id: ALUNO_ID, nome: ALUNO.nome, acessoDesativadoMotivo: null, acessoAte: '2026-10-18', acessoOrigem: 'TESTE' } } },
    });
    await page.goto('/aluno');
    await expect(page.getByRole('heading', { name: 'Seu período de teste terminou', level: 1 })).toBeVisible();
    await expect(page.getByText('Nada foi cobrado.', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Treino', exact: true })).toHaveCount(0);
    await capturar(page, `aluno-teste-vencido-${largura}`);
    await semRolagemLateral(page);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: ficha mostra até quando o aluno acessa, com a prévia antes de salvar`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await fixarHoje(page);
    const ficha: AlunoDetalhe = {
      id: ALUNO_ID, nome: ALUNO.nome, email: ALUNO.email, telefone: null, ativo: true, temAcesso: true, conviteExpiraEm: null,
      versao: 1, diasAtualizacao: null, anonimizado: false, emailDeAcesso: ALUNO.email, aguardandoPrimeiroAcesso: false,
    };
    let acesso: AcessoDoAluno = { motivoBloqueio: null, ate: '2026-10-25', origem: 'TESTE', contrato: null, financeiroVisivel: true };
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
      [`GET /alunos/${ALUNO_ID}`]: { corpo: ficha },
      [`GET /alunos/${ALUNO_ID}/pastas`]: { corpo: [] },
      [`GET /alunos/${ALUNO_ID}/acesso-ate`]: (_p, route) => json(route, acesso),
      [`PUT /alunos/${ALUNO_ID}/acesso-ate`]: (p, route) => {
        const { ate, origem } = p.corpo as Pick<AcessoDoAluno, 'ate' | 'origem'>;
        acesso = { ...acesso, ate, origem };
        return json(route, acesso);
      },
    });
    await page.goto(`/treinador/alunos/${ALUNO_ID}?aba=ficha`);
    const cartao = page.getByLabel('Prazo de acesso', { exact: true });
    await expect(cartao.getByText('25/10/2026, inclusive (teste)')).toBeVisible();
    await expect(cartao.getByText('Teste, sem cobrança')).toBeVisible();

    await cartao.getByRole('button', { name: 'Definir até quando o aluno acessa' }).click();
    const folha = page.getByRole('dialog', { name: 'Prazo de acesso' });
    await folha.getByLabel('Último dia de acesso').fill('15/11/2026');
    await folha.getByRole('radio', { name: 'Liberação por fora' }).or(folha.getByRole('button', { name: 'Liberação por fora' })).click();
    await expect(folha.getByText('O aluno acessa até 15/11/2026, inclusive.', { exact: false })).toBeVisible();
    await capturar(page, `ficha-prazo-folha-${largura}`);
    await folha.getByRole('button', { name: 'Salvar prazo' }).click();

    await expect(cartao.getByText('15/11/2026, inclusive', { exact: true })).toBeVisible();
    expect(pedidos.find((p) => p.metodo === 'PUT')?.corpo).toEqual({ ate: '2026-11-15', origem: 'LIBERACAO' });
    await cartao.scrollIntoViewIfNeeded();
    await capturar(page, `ficha-prazo-${largura}`);
    await semRolagemLateral(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: oferta sem o total de entradas (trava "só os próprios alunos") abre sem a contagem`, async ({ page }) => {
    const ativa: OfertaDoLink = {
      versao: 1, ativa: true, planoComercialId: null, categoria: 'Consultoria on-line', descricao: null, diasDeTeste: 7, modeloReceitaId: null,
      modeloNome: null, modeloDesatualizado: false, publicarModelo: false, anamneseQuestionarioId: null, validaAte: null,
      limiteEntradas: null, entradas: null,
    };
    const { errosDaPagina } = await abrirEditor(page, {
      qual: 'inscricao', largura, tema: 'CLARO', extra: {
        [`GET /questionarios/${INSCRICAO_ID}/link/oferta`]: { corpo: ativa },
        'GET /receitas': { corpo: [] },
        'GET /questionarios/opcoes': { corpo: [] },
      },
    });
    await expect(page.getByText('Oferta ativa')).toBeVisible();
    await expect(page.getByText(/por oferta|null/)).toHaveCount(0);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: "Oferta do link" no editor cria a oferta com teste e mostra o que a pessoa vê`, async ({ page }) => {
    const vazia: OfertaDoLink = {
      versao: null, ativa: false, planoComercialId: null, categoria: null, descricao: null, diasDeTeste: null, modeloReceitaId: null,
      modeloNome: null, modeloDesatualizado: false, publicarModelo: false, anamneseQuestionarioId: null, validaAte: null,
      limiteEntradas: null, entradas: 0,
    };
    let oferta = vazia;
    const { pedidos, errosDaPagina } = await abrirEditor(page, {
      qual: 'inscricao', largura, tema: 'CLARO', extra: {
        [`GET /questionarios/${INSCRICAO_ID}/link/oferta`]: (_p, route) => json(route, oferta),
        [`PUT /questionarios/${INSCRICAO_ID}/link/oferta`]: (p, route) => {
          const c = p.corpo as OfertaDoLink;
          oferta = { ...vazia, ativa: c.ativa, categoria: c.categoria, diasDeTeste: c.diasDeTeste, versao: 1 };
          return json(route, oferta);
        },
        'GET /receitas': { corpo: [] },
        'GET /questionarios/opcoes': { corpo: [] },
      },
    });
    await page.getByRole('button', { name: 'Criar oferta' }).click();
    await page.getByLabel('Categoria (opcional)').fill('Consultoria on-line');
    await page.getByLabel('Dias de teste (opcional)').fill('7');
    await expect(page.getByText('7 dias de teste a partir da aprovação.')).toBeVisible();
    await capturar(page, `editor-oferta-form-${largura}`);
    await page.getByRole('button', { name: 'Salvar oferta' }).click();

    await expect(page.getByText('Oferta ativa')).toBeVisible();
    expect(pedidos.find((p) => p.metodo === 'PUT')?.corpo).toMatchObject({ versao: null, ativa: true, categoria: 'Consultoria on-line', diasDeTeste: 7 });
    await page.getByText('Oferta ativa').scrollIntoViewIfNeeded();
    await capturar(page, `editor-oferta-${largura}`);
    await semRolagemLateral(page);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura} px: aprovar em período de teste manda os dias da oferta, sem plano`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await fixarHoje(page);
    const item = resumoFalso(1, { nome: 'Pessoa do Teste', email: 'teste@exemplo.test', situacao: 'NOVA' });
    const resposta: AprovacaoResponse = {
      inscricaoId: item.id, alunoId: ALUNO_ID, whatsapp: item.whatsapp, emailDeAcesso: 'teste@exemplo.test', acessoLiberado: false,
      emailEmUso: false, contratacaoId: null, anamneseId: null, anamneseLink: null, conviteContingencia: false,
      treino: 'PUBLICADO', acessoAte: '2026-10-25',
    };
    const { pedidos, errosDaPagina } = await simularApi(page, {
      ...(await sessao(page, TREINADOR)),
      ...rotasDaTela({ 'GET /inscricoes/contagens': { corpo: contagensFalsas({ NOVA: 1 }) } }),
      'GET /inscricoes': { corpo: { itens: [item], total: 1 } },
      'GET /questionarios/opcoes': { corpo: [] },
      'GET /layouts/ativos': { corpo: [] },
      [`GET /inscricoes/${item.id}`]: {
        corpo: detalheFalso(item, {
          oferta: { categoria: null, diasDeTeste: 7, planoComercialId: null, anamneseQuestionarioId: null, modeloNome: 'Modelo iniciante', publicarModelo: true },
        }),
      },
      [`POST /inscricoes/${item.id}/aprovar`]: { corpo: resposta },
    });
    await page.goto('/treinador/interessados');
    await page.getByRole('button', { name: 'Abrir inscrição de Pessoa do Teste' }).click();
    await page.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
    const folha = page.getByRole('dialog', { name: 'Aprovar aluno' });
    await expect(folha.getByLabel('Dias de teste')).toHaveValue('7');
    await capturar(page, `aprovar-teste-${largura}`);
    await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();

    await expect(page.getByText('Teste até 25/10/2026, inclusive.')).toBeVisible();
    const corpo = pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith('/aprovar'))?.corpo;
    expect(corpo).toMatchObject({ modoFinanceiro: 'TESTE', diasDeTeste: 7 });
    expect(corpo).not.toHaveProperty('planoComercialId');
    expect(errosDaPagina).toEqual([]);
  });
}
