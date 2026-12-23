import { expect, test, type Page } from '@playwright/test';

import type { AprovacaoResponse, ConfiguracaoInscricao, IndicadoresInscricoes, LinkDeInscricao } from '../src/api/inscricoesTipos';
import { json, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { CODIGO, SEM_COMERCIAIS, contagensFalsas, detalheFalso, resumoFalso, rotasDaTela } from './inscricoes-falsas';
import { layoutPadraoDaFabrica } from '../src/dominio/layoutsPadrao.exemplo';

/**
 * Fase 3 (Ficha rápida pós-WhatsApp): criar e configurar link secundário ("Ficha rápida"),
 * "Aprovar aluno" com "Sem cobrança" (cortesia) só antes de o pagamento ser confirmado, o Kanban abrindo a mesma
 * aprovação e os 4 novos cartões nos Indicadores. Só dados fictícios.
 */

const FICHA_RAPIDA_ID = 'q0000000-0000-4000-8000-0000000000f3';
const CODIGO_FICHA_RAPIDA = 'ficha-rapida-teste-12345678';
const LINK_FICHA_RAPIDA = `https://consultoria.exemplo.test/inscricao/${CODIGO_FICHA_RAPIDA}`;
const ALUNO_CORTESIA_ID = 'a0000000-0000-4000-8000-000000000301';

async function capturar(page: Page, nome: string) {
  const pasta = process.env.SWARM_CAPTURAS_DIR;
  if (pasta) await page.screenshot({ path: `${pasta}/${nome}.png`, fullPage: false });
}

const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

async function abrirInteressados(page: Page, largura: number, respostas: RespostasApi, caminho = '/treinador/interessados') {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (texto: string) => {
          (window as unknown as { __copiado?: string }).__copiado = texto;
          return Promise.resolve();
        },
      },
    });
  });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR)),
    ...rotasDaTela(),
    'GET /questionarios/opcoes': { corpo: [] },
    // As boas-vindas do "Aluno aprovado".
    'GET /layouts/ativos': { corpo: [layoutPadraoDaFabrica('BOAS_VINDAS_ACESSO')] },
    ...respostas,
  });
  await page.goto(caminho);
  await expect(page.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();
  return api;
}

for (const largura of [390, 1280]) {
  test.describe(`${largura}px`, () => {
    test('Ficha rápida: criar no cartão de link, copiar endereço e configurar na folha', async ({ page }) => {
      const linkPadrao: LinkDeInscricao = {
        id: 'q-padrao',
        nome: 'Inscrição',
        padrao: true,
        aberta: true,
        codigo: CODIGO,
        link: `https://consultoria.exemplo.test/inscricao/${CODIGO}`,
        responsavelId: TREINADOR.id,
        proximoQuestionarioId: null,
        texto: null,
        camposOcultos: [],
        versao: 2,
      };
      let fichaRapida: LinkDeInscricao | null = null;
      let configFicha: ConfiguracaoInscricao = {
        aberta: true,
        codigo: CODIGO_FICHA_RAPIDA,
        link: LINK_FICHA_RAPIDA,
        responsavelId: TREINADOR.id,
        texto: null,
        camposOcultos: ['SEXO', 'OBJETIVO', 'INTERESSE', 'MODALIDADE', 'PREVISAO_INICIO', 'ORIGEM'],
        versao: 0,
      };

      const { pedidos, naoTratadas, errosDaPagina } = await abrirInteressados(page, largura, {
        'GET /inscricoes': { corpo: { itens: [], total: 0 } },
        'GET /inscricoes/links': (_p, route) => json(route, fichaRapida ? [linkPadrao, fichaRapida] : [linkPadrao]),
        'POST /inscricoes/links/ficha-rapida': (_p, route) => {
          fichaRapida = {
            id: FICHA_RAPIDA_ID,
            nome: 'Ficha rápida',
            padrao: false,
            aberta: true,
            codigo: CODIGO_FICHA_RAPIDA,
            link: LINK_FICHA_RAPIDA,
            responsavelId: TREINADOR.id,
            proximoQuestionarioId: null,
            texto: null,
            camposOcultos: [...configFicha.camposOcultos],
            versao: 0,
          };
          return json(route, fichaRapida, 201);
        },
        [`GET /questionarios/${FICHA_RAPIDA_ID}/link`]: (_p, route) => json(route, configFicha),
        [`PUT /questionarios/${FICHA_RAPIDA_ID}/link`]: (p, route) => {
          const corpo = p.corpo as { aberta: boolean; responsavelId: string | null; texto: string | null; versao: number };
          configFicha = { ...configFicha, aberta: corpo.aberta, responsavelId: corpo.responsavelId, texto: corpo.texto, versao: configFicha.versao + 1 };
          if (fichaRapida) fichaRapida = { ...fichaRapida, aberta: corpo.aberta, texto: corpo.texto, versao: configFicha.versao };
          return json(route, configFicha);
        },
      });

      await expect(page.getByRole('button', { name: 'Criar ficha rápida' })).toBeVisible();
      await page.getByRole('button', { name: 'Criar ficha rápida' }).click();
      await expect(page.getByText('Ficha rápida criada.')).toBeVisible();
      await expect(page.getByText(LINK_FICHA_RAPIDA)).toBeVisible();

      await page.getByRole('button', { name: 'Copiar link de Ficha rápida' }).click();
      await expect(page.getByText('Link de Ficha rápida copiado.')).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { __copiado?: string }).__copiado)).toBe(LINK_FICHA_RAPIDA);

      await page.getByRole('button', { name: 'Configurar Ficha rápida' }).click();
      const folha = page.getByRole('dialog', { name: 'Configurar Ficha rápida' });
      await expect(folha).toBeVisible();
      await folha.getByLabel('Texto de apresentação e privacidade (opcional)').fill('Preencha para concluir sua matrícula.');
      await folha.getByRole('button', { name: 'Salvar configuração' }).click();
      await expect(page.getByText('Ficha rápida salvo.')).toBeVisible();

      expect(pedidos.some((p) => p.metodo === 'POST' && p.caminho === '/inscricoes/links/ficha-rapida')).toBe(true);
      expect(pedidos.some((p) => p.metodo === 'PUT' && p.caminho === `/questionarios/${FICHA_RAPIDA_ID}/link`)).toBe(true);
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Aprovar aluno: AGUARDANDO oferece "Sem cobrança"; com o pagamento confirmado a cortesia some', async ({ page }) => {
      const aguardando = resumoFalso(1, { nome: 'Lucas Aguardando', email: 'lucas@exemplo.test', pagamento: 'AGUARDANDO', versao: 2 });
      const pago = resumoFalso(2, { nome: 'Marina Paga', email: 'marina@exemplo.test', pagamento: 'CONFIRMADO_MANUAL', versao: 3 });
      const detalhePago = detalheFalso(pago, { pagamentoConfirmadoPorNome: TREINADOR.nome, pagamentoConfirmadoEm: '2026-10-19T12:00:00Z' });
      const aprovada: AprovacaoResponse = {
        inscricaoId: aguardando.id, alunoId: ALUNO_CORTESIA_ID, whatsapp: aguardando.whatsapp, emailDeAcesso: 'lucas@exemplo.test',
        acessoLiberado: true, emailEmUso: false, contratacaoId: null, anamneseId: null, anamneseLink: null, conviteContingencia: false,
      };
      const { pedidos, naoTratadas, errosDaPagina } = await abrirInteressados(page, largura, {
        'GET /inscricoes/contagens': { corpo: contagensFalsas({ NOVA: 2 }) },
        'GET /inscricoes': { corpo: { itens: [aguardando, pago], total: 2 } },
        [`GET /inscricoes/${aguardando.id}`]: { corpo: detalheFalso(aguardando) },
        [`GET /inscricoes/${pago.id}`]: { corpo: detalhePago },
        [`POST /inscricoes/${aguardando.id}/aprovar`]: { corpo: aprovada },
      });

      // 1. Com AGUARDANDO: um botão só, "Aprovar aluno", e a folha oferece "Sem cobrança".
      await page.getByRole('button', { name: 'Abrir inscrição de Lucas Aguardando' }).click();
      await page.getByRole('tab', { name: 'Inscrição' }).click();
      await expect(page.getByText('O que a pessoa escreveu')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Aceitar sem cobrança', exact: true })).toHaveCount(0);
      await page.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
      const folha = page.getByRole('dialog', { name: 'Aprovar aluno' });
      await folha.getByRole('radio', { name: 'Sem cobrança' }).click();
      if (largura === 1280) await capturar(page, 'ficha-rapida-cortesia-1280');
      await folha.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
      const feito = page.getByRole('dialog', { name: 'Aluno aprovado' });
      await expect(feito.getByText('Lucas Aguardando agora é aluno da consultoria.')).toBeVisible();
      const envio = pedidos.find((p) => p.metodo === 'POST' && p.caminho === `/inscricoes/${aguardando.id}/aprovar`);
      expect(envio?.corpo).toMatchObject({ modoFinanceiro: 'CORTESIA', versao: 2 });
      expect(envio?.corpo).not.toHaveProperty('planoComercialId');

      // 2. Fecha as duas folhas e abre a inscrição com pagamento confirmado: a cortesia não aparece (a API daria 409).
      await feito.getByRole('button', { name: 'Fechar', exact: true }).click();
      await expect(feito).toHaveCount(0);
      await page.getByRole('dialog', { name: 'Lucas Aguardando' }).getByRole('button', { name: 'Fechar', exact: true }).click();
      await page.getByRole('button', { name: 'Abrir inscrição de Marina Paga' }).click();
      await page.getByRole('tab', { name: 'Inscrição' }).click();
      await expect(page.getByText('O que a pessoa escreveu')).toBeVisible();
      await page.getByRole('button', { name: 'Aprovar aluno', exact: true }).click();
      const folhaPaga = page.getByRole('dialog', { name: 'Aprovar aluno' });
      await expect(folhaPaga.getByRole('radio', { name: 'Cobrar depois' })).toHaveAttribute('aria-checked', 'true');
      await expect(folhaPaga.getByRole('radio', { name: 'Sem cobrança' })).toHaveCount(0);
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('FolhaDaInscricao: a ficha rápida não mostra o que o formulário não perguntou; a completa mostra tudo', async ({ page }) => {
      const rapida = resumoFalso(1, { nome: 'Rita Rápida', versao: 1 });
      const completa = resumoFalso(2, { nome: 'Caio Completo', versao: 1 });
      const { naoTratadas, errosDaPagina } = await abrirInteressados(page, largura, {
        'GET /inscricoes/contagens': { corpo: contagensFalsas({ NOVA: 2 }) },
        'GET /inscricoes': { corpo: { itens: [rapida, completa], total: 2 } },
        // A API diz quais campos fixos o formulário daquela inscrição escondeu (a ficha rápida esconde seis).
        [`GET /inscricoes/${rapida.id}`]: { corpo: detalheFalso(rapida, { camposOcultos: ['SEXO', 'OBJETIVO', 'INTERESSE', 'MODALIDADE', 'PREVISAO_INICIO', 'ORIGEM'] }) },
        [`GET /inscricoes/${completa.id}`]: { corpo: detalheFalso(completa, { camposOcultos: [], objetivo: 'Ganhar massa', cienciaTexto: 'Texto de privacidade' }) },
      });

      await page.getByRole('button', { name: 'Abrir inscrição de Rita Rápida' }).click();
      await expect(page.getByRole('button', { name: 'Aprovar aluno', exact: true })).toBeVisible();
      for (const texto of ['O que a pessoa escreveu', 'Sexo', 'Objetivo', 'O que procura', 'Quando quer começar', 'Como conheceu',
        'Ciência do texto da consultoria', 'Prefiro não informar', 'Não havia texto de privacidade']) {
        await expect(page.getByText(texto, { exact: true })).toHaveCount(0);
      }
      // Nada perguntado = a aba Inscrição nem aparece.
      await expect(page.getByRole('tab', { name: 'Inscrição' })).toHaveCount(0);

      await page.getByRole('button', { name: 'Fechar', exact: true }).click();
      await page.getByRole('button', { name: 'Abrir inscrição de Caio Completo' }).click();
      await page.getByRole('tab', { name: 'Inscrição' }).click();
      for (const texto of ['O que a pessoa escreveu', 'Sexo', 'Objetivo', 'O que procura', 'Quando quer começar', 'Como conheceu',
        'Ciência do texto da consultoria']) {
        await expect(page.getByText(texto, { exact: true })).toBeVisible();
      }
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Kanban: mover card sem pagamento confirmado para Aceita abre a aprovação, sem cadastrar nada', async ({ page }) => {
      const aguardando = resumoFalso(1, { nome: 'Card Aguardando', pagamento: 'AGUARDANDO', versao: 1 });
      const { pedidos, naoTratadas, errosDaPagina } = await abrirInteressados(page, largura, {
        'GET /inscricoes/contagens': { corpo: contagensFalsas({ NOVA: 1 }) },
        'GET /inscricoes': (p, route) => json(route, p.busca.get('situacao') === 'NOVA' ? { itens: [aguardando], total: 1 } : { itens: [], total: 0 }),
        [`GET /inscricoes/${aguardando.id}`]: { corpo: detalheFalso(aguardando) },
      }, '/treinador/interessados?visao=kanban');

      await page.getByRole('button', { name: 'Ações de Card Aguardando' }).click();
      await page.getByRole('button', { name: 'Aprovar aluno' }).click();
      const folha = page.getByRole('dialog', { name: 'Aprovar aluno' });
      await expect(folha.getByText('Ao aprovar')).toBeVisible();
      await expect(folha.getByRole('radio', { name: 'Sem cobrança' })).toBeVisible();
      expect(pedidos.some((p) => p.caminho.endsWith('/aprovar') || p.caminho.endsWith('/aceitar'))).toBe(false);
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });

    test('Indicadores: exibe os 4 cartões (Inscritos, Aguardando pagamento, Pagaram, Cortesias) separados de Aceites e glossário', async ({ page }) => {
      const indicadores: IndicadoresInscricoes = {
        de: '2026-10-01',
        ate: '2026-10-30',
        entradas: 18,
        pessoas: 16,
        aceites: 9,
        recusadas: 2,
        desistencias: 3,
        reaberturas: 1,
        aguardandoPagamento: 4,
        pagaram: 7,
        cortesias: 2,
        ...SEM_COMERCIAIS,
        aceitesDasEntradas: 8,
        conversao: 8 / 18,
        diasAteAceite: { mediana: 3, media: 3.5 },
        porMotivo: [],
        porOrigem: [{ origem: 'INSTAGRAM', entradas: 12, aceites: 6 }],
      };

      const { naoTratadas, errosDaPagina } = await abrirInteressados(page, largura, {
        'GET /inscricoes': { corpo: { itens: [], total: 0 } },
        'GET /inscricoes/indicadores': { corpo: indicadores },
      }, '/treinador/interessados?visao=indicadores');

      await expect(page.getByLabel(/^Aceites: 9/)).toBeVisible();
      await expect(page.getByLabel(/^Inscritos: 18/)).toBeVisible();
      await expect(page.getByLabel(/^Aguardando pagamento: 4/)).toBeVisible();
      await expect(page.getByLabel(/^Pagaram: 7/)).toBeVisible();
      await expect(page.getByLabel(/^Cortesias: 2/)).toBeVisible();

      // Glossário "Como contamos" explica os termos de pagamento e cortesia.
      // (14/12: nasce recolhido; o mesmo texto também está no ⓘ de cada cartão.)
      await page.getByRole('button', { name: /^Como contamos, / }).click();
      const glossario = page.getByTestId('glossario-interessados');
      await expect(glossario.getByText('Inscrições em atendimento cujo pagamento está marcado como aguardando confirmação.')).toBeVisible();
      await expect(glossario.getByText('Inscrições do período com pagamento confirmado pela equipe ou pelo link de pagamento.')).toBeVisible();
      await expect(glossario.getByText('Inscrições aceitas sem cobrança (cortesia) no período, sem pagamento confirmado.')).toBeVisible();

      if (largura === 1280) await capturar(page, 'ficha-rapida-indicadores-1280');
      await semRolagemLateral(page);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  });
}
