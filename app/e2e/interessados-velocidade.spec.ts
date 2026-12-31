import { expect, test, type Page } from '@playwright/test';

import type { InscricaoDetalhe, RetornoInscricao, RetornoPendente } from '../src/api/inscricoesTipos';
import { hojeEmBrasilia } from '../src/dominio/agendaPresencial';
import { dataParaTela, somarDias } from '../src/dominio/formatos';
import { erroApi, json, PERMISSOES_TREINADOR, type RespostasApi, sessao, simularApi, TREINADOR } from './api-falsa';
import { contagensFalsas, detalheCheio, detalheFalso, idDe, resumoFalso, rotasDaTela } from './inscricoes-falsas';
import { caixaParada } from './layoutEstavel';

/**
 * Velocidade no atendimento (Lote 2 de `docs/planos/interessados-crm-v2-21-12.md`): concluir o retorno num clique e marcar o
 * próximo no mesmo lugar (lista e inscrição), atalhos da data, WhatsApp rápido na Lista e no ⋯ do Kanban e as variáveis
 * `{plano}` e `{valor}`. A API é simulada; só dados fictícios. Com CAPTURAS_DIR, guarda as imagens.
 */

const LARGURAS = [390, 1280, 1366, 1920, 2560, 3440];
const HOJE = hojeEmBrasilia();
/** A lista de retornos fica no link do Início; no alto de Interessados está "Para fazer agora". */
const RETORNOS_DE_HOJE = { caminho: '/treinador/interessados?retornos=ATE_HOJE' };

const retorno = (n: number, data: string, extra: Partial<RetornoInscricao> = {}): RetornoInscricao => ({
  id: `r-${n}`, descricao: 'Ligar para falar do plano', data, responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome,
  concluidoEm: null, concluidoPorNome: null, criadoEm: '2026-10-29T13:00:00Z', versao: 4, ...extra,
});
const pendente = (n: number, data: string): RetornoPendente =>
  ({ ...retorno(n, data), inscricaoId: idDe(n), inscricaoNome: `Pessoa Fictícia ${n}`, situacao: 'EM_CONTATO', atrasado: data < HOJE });

async function abrir(page: Page, largura: number, respostas: RespostasApi, { caminho = '/treinador/interessados', permissoes = PERMISSOES_TREINADOR as string[], tema = 'CLARO' } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema] as const);
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: permissoes as never })),
    ...rotasDaTela(),
    'GET /questionarios/opcoes': { corpo: [] },
    'GET /inscricoes/contagens': { corpo: contagensFalsas({ NOVA: 2 }) },
    'GET /inscricoes': (p, route) => json(route, ['EM_CONTATO', 'EM_NEGOCIACAO'].includes(p.busca.get('situacao') ?? '')
      ? { itens: [], total: 0 } : { itens: [resumoFalso(1), resumoFalso(2, { whatsapp: '98765' })], total: 2 }),
    ...respostas,
  });
  await page.goto(caminho);
  await expect(page.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();
  return api;
}

const capturar = async (page: Page, nome: string) => {
  if (process.env.CAPTURAS_DIR) await page.screenshot({ path: `${process.env.CAPTURAS_DIR}/${nome}.png`, animations: 'disabled' });
};
const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

for (const largura of LARGURAS) {
  test(`${largura}px: concluir na lista pergunta o próximo no mesmo lugar e "+ 3 dias" marca num toque`, async ({ page }) => {
    let retornos = [pendente(1, somarDias(HOJE, -2)), pendente(2, HOJE)];
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, {
      'GET /inscricoes/retornos': (_p, route) => json(route, retornos),
      'POST /inscricoes/retornos/r-1/concluir': (_p, route) => {
        retornos = retornos.slice(1);
        return json(route, detalheFalso(resumoFalso(1)));
      },
      [`POST /inscricoes/${idDe(1)}/retornos`]: (_p, route) => json(route, detalheFalso(resumoFalso(1)), 201),
    }, RETORNOS_DE_HOJE);
    await expect(page.getByText('2 pendentes, 1 atrasado.')).toBeVisible();
    await capturar(page, `lista-${largura}`);
    await page.getByRole('button', { name: 'Concluir retorno de Pessoa Fictícia 1' }).click();
    const barra = page.getByRole('group', { name: 'Retorno concluído. Marcar próximo?' });
    await expect(barra.getByText('Retorno concluído. Marcar próximo?')).toBeVisible();
    await expect(barra.getByRole('button')).toHaveText(['+ Amanhã', '+ 3 dias', '+ 7 dias', 'Outra data', 'Dispensar']);
    // A recarga tirou o retorno da resposta, mas a pergunta fica no lugar dele, acima do seguinte; o foco veio junto.
    await expect(page.getByText('1 pendente.')).toBeVisible();
    await expect(barra).toBeFocused();
    expect((await caixaParada(barra))!.y).toBeLessThan((await caixaParada(page.getByRole('button', { name: 'Concluir retorno de Pessoa Fictícia 2' })))!.y);
    await semRolagemLateral(page);
    await capturar(page, `proximo-passo-${largura}`);

    await barra.getByRole('button', { name: '+ 3 dias' }).dblclick();
    await expect(page.getByText(`Retorno marcado para ${dataParaTela(somarDias(HOJE, 3))}.`)).toBeVisible();
    await expect(barra).toHaveCount(0);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/inscricoes')).map((p) => p.corpo)).toEqual([
      { versao: 4 }, { descricao: 'Ligar para falar do plano', data: somarDias(HOJE, 3), responsavelId: TREINADOR.id },
    ]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: WhatsApp rápido na Lista (PC) e no ⋯ do Kanban, que também abre "Responder com modelo"`, async ({ page, context }) => {
    await context.route('https://wa.me/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, {
      [`GET /inscricoes/${idDe(1)}`]: { corpo: detalheFalso(resumoFalso(1), { planoComercialNome: 'Plano da Página', proposta: { ...detalheFalso(resumoFalso(1)).proposta, valorReferenciaCentavos: 19990 } }) },
      [`POST /inscricoes/${idDe(1)}/mensagens`]: { status: 204 },
      'GET /layouts/ativos': { corpo: [{ id: 'm-1', nome: 'Proposta', tipoLayout: 'INTERESSADO', tipoEnvio: 'WHATSAPP', assunto: null, conteudo: 'Oi, {primeiro_nome}! O {plano} sai por {valor}.',
        metaModeloNome: null, metaModeloIdioma: null, metaVariaveis: null, ativo: true, padrao: false, versao: 0, atualizadoEm: '2026-10-29T12:00:00Z' }] },
    });
    const rapido = page.getByRole('button', { name: 'Abrir WhatsApp de Pessoa Fictícia 1' });
    await expect(page.getByRole('button', { name: 'Abrir inscrição de Pessoa Fictícia 1' })).toBeVisible();
    if (largura < 760) await expect(rapido).toHaveCount(0);
    else {
      const [aba] = await Promise.all([page.waitForEvent('popup'), rapido.click()]);
      await aba.waitForURL(/wa\.me\/5511987654321/);
      await aba.close();
      // Na volta a inscrição pergunta como foi; "Depois" só fecha a pergunta. Quem não tem DDD não tem para onde ir.
      const pergunta = page.getByRole('group', { name: 'Como foi?' });
      await pergunta.getByRole('button', { name: 'Depois' }).click();
      await expect(pergunta).toHaveCount(0);
      await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Abrir WhatsApp de Pessoa Fictícia 2' })).toBeDisabled();
    }

    await page.getByRole('tab', { name: 'Kanban' }).click();
    await page.getByRole('button', { name: 'Ações de Pessoa Fictícia 1' }).click();
    const acoes = page.getByRole('dialog', { name: 'Ações de Pessoa Fictícia 1' });
    await expect(acoes.getByText('Etapa atual: Nova.')).toBeVisible();
    await capturar(page, `kanban-acoes-${largura}`);
    const [conversa] = await Promise.all([page.waitForEvent('popup'), acoes.getByRole('button', { name: 'Abrir WhatsApp' }).click()]);
    await conversa.waitForURL(/wa\.me\/5511987654321/);
    await conversa.close();
    await expect(acoes).toHaveCount(0);
    await page.getByRole('group', { name: 'Como foi?' }).getByRole('button', { name: 'Depois' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'Ações de Pessoa Fictícia 1' }).click();
    await acoes.getByRole('button', { name: 'Responder com modelo' }).click();
    const resposta = page.getByRole('dialog', { name: 'Responder com modelo' });
    await resposta.getByRole('radio', { name: 'Proposta', exact: true }).click();
    // Sem plano nem valor propostos: o plano da página e o valor de referência.
    await expect(resposta.getByLabel('Mensagem')).toHaveValue('Oi, Pessoa! O Plano da Página sai por R$ 199,90.');
    await capturar(page, `responder-${largura}`);
    // Fechar a resposta deixa a inscrição aberta.
    await resposta.getByRole('button', { name: 'Fechar' }).click();
    await expect(resposta).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: /^Pessoa Fictícia 1, Inscrição em/ })).toBeVisible();
    // Cada abertura fica no histórico, e só ela: "Depois" não grava resultado nenhum.
    const abertura = { metodo: 'POST', caminho: `/inscricoes/${idDe(1)}/mensagens`, corpo: { modeloId: null, acao: 'WHATSAPP_ABERTO' } };
    expect(pedidos.filter((p) => p.metodo !== 'GET' && p.caminho.startsWith('/inscricoes')).map(({ metodo, caminho, corpo }) => ({ metodo, caminho, corpo })))
      .toEqual(largura < 760 ? [abertura] : [abertura, abertura]);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: na inscrição, atalhos da data, concluir e o próximo em "Outra data"; retorno de hoje no rótulo da aba`, async ({ page }) => {
    const id = idDe(1);
    const estado: { atual: InscricaoDetalhe } = { atual: detalheCheio(1, { retornos: [retorno(1, HOJE)] }) };
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, {
      [`GET /inscricoes/${id}`]: (_p, route) => json(route, estado.atual),
      'POST /inscricoes/retornos/r-1/concluir': (_p, route) => {
        estado.atual = { ...estado.atual, retornos: [retorno(1, HOJE, { concluidoEm: '2026-12-22T12:00:00Z', concluidoPorNome: TREINADOR.nome })] };
        return json(route, estado.atual);
      },
      [`POST /inscricoes/${id}/retornos`]: (p, route) => {
        const corpo = p.corpo as { data: string; descricao: string };
        estado.atual = { ...estado.atual, retornos: [...estado.atual.retornos, retorno(2, corpo.data, { descricao: corpo.descricao })] };
        return json(route, estado.atual, 201);
      },
    });
    await page.getByRole('button', { name: 'Abrir inscrição de Pessoa Fictícia 1' }).click();
    const modal = page.getByRole('dialog', { name: /^Pessoa Fictícia 1, Inscrição em/ });
    await expect(modal.getByRole('tab', { name: 'Atendimento, Hoje' })).toBeVisible();
    await capturar(page, `detalhe-${largura}`);
    await modal.getByRole('button', { name: 'Concluir', exact: true }).click();
    const barra = modal.getByRole('group', { name: 'Retorno concluído. Marcar próximo?' });
    await expect(barra).toBeFocused();
    await expect(modal.getByRole('tab', { name: 'Atendimento', exact: true })).toBeVisible();
    await capturar(page, `detalhe-proximo-${largura}`);
    await barra.getByRole('button', { name: 'Outra data' }).click();
    await expect(barra.getByLabel('O que fazer')).toHaveValue('Ligar para falar do plano');
    await expect(barra.getByLabel('Data do retorno')).toHaveValue('');
    await barra.getByRole('radio', { name: '+ 7 dias' }).click();
    await expect(barra.getByLabel('Data do retorno')).toHaveValue(dataParaTela(somarDias(HOJE, 7)));
    // Digitar outra data solta o atalho.
    await barra.getByLabel('Data do retorno').fill(dataParaTela(somarDias(HOJE, 10)));
    await expect(barra.getByRole('radio', { name: '+ 7 dias' })).not.toBeChecked();
    await barra.getByRole('radio', { name: 'Amanhã' }).click();
    await expect(barra.getByRole('radio', { name: 'Amanhã' })).toBeChecked();
    await capturar(page, `detalhe-outra-data-${largura}`);
    await barra.getByRole('button', { name: 'Marcar', exact: true }).click();
    await expect(barra).toHaveCount(0);
    await expect(modal.getByRole('button', { name: 'Ver concluídos (1)' })).toBeVisible();
    expect(pedidos.find((p) => p.metodo === 'POST' && p.caminho.endsWith(`${id}/retornos`))?.corpo)
      .toEqual({ descricao: 'Ligar para falar do plano', data: somarDias(HOJE, 1), responsavelId: TREINADOR.id });
    await semRolagemLateral(page);
    for (const [aba, nome] of [['Inscrição', 'inscricao'], [/^Proposta e histórico/, 'historico']] as const) {
      await modal.getByRole('tab', { name: aba }).click();
      await capturar(page, `detalhe-${nome}-${largura}`);
    }
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}

test('concluir que falha não pergunta o próximo; "Dispensar" tira a pergunta e some com o cartão vazio', async ({ page }) => {
  let falhar = true;
  let retornos = [pendente(1, HOJE)];
  const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, 1280, {
    'GET /inscricoes/retornos': (_p, route) => json(route, retornos),
    'POST /inscricoes/retornos/r-1/concluir': (_p, route) => {
      if (falhar) {
        const { status, corpo } = erroApi(409, 'O retorno mudou.', 'CONFLITO_EDICAO');
        return json(route, corpo, status);
      }
      retornos = [];
      return json(route, detalheFalso(resumoFalso(1)));
    },
  }, RETORNOS_DE_HOJE);
  const concluir = page.getByRole('button', { name: 'Concluir retorno de Pessoa Fictícia 1' });
  await concluir.click();
  await expect(page.getByText('O retorno foi alterado em outro lugar. Recarregamos para você conferir.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Retorno concluído. Marcar próximo?' })).toHaveCount(0);
  await expect(concluir).toBeEnabled();
  falhar = false;
  await concluir.click();
  await page.getByRole('button', { name: 'Dispensar' }).click();
  await expect(page.getByRole('heading', { name: 'Retornos' })).toHaveCount(0);
  expect(pedidos.some((p) => p.caminho.endsWith(`${idDe(1)}/retornos`))).toBe(false);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

test('quem só lê: sem "Concluir" na lista e sem "Responder com modelo" no ⋯, mas com o WhatsApp', async ({ page }) => {
  const { naoTratadas, errosDaPagina } = await abrir(page, 1280, { 'GET /inscricoes/retornos': { corpo: [pendente(1, HOJE)] } },
    { ...RETORNOS_DE_HOJE, permissoes: PERMISSOES_TREINADOR.filter((p) => p !== 'INSCRICAO_ALTERAR') });
  await expect(page.getByRole('heading', { name: 'Retornos' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Concluir/ })).toHaveCount(0);
  await page.goto('/treinador/interessados');
  await page.getByRole('tab', { name: 'Kanban' }).click();
  await page.getByRole('button', { name: 'Ações de Pessoa Fictícia 1' }).click();
  await expect(page.getByRole('group', { name: 'Contato' }).getByRole('button')).toHaveText(['Abrir WhatsApp']);
  expect(naoTratadas).toEqual([]);
  expect(errosDaPagina).toEqual([]);
});

// Conferência visual (só com CAPTURAS_DIR): os outros temas no detalhe e na lista.
for (const tema of process.env.CAPTURAS_DIR ? ['ESCURO', 'AREIA'] : []) {
  for (const largura of [390, 1280]) {
    test(`captura ${tema} ${largura}px`, async ({ page }) => {
      await abrir(page, largura, {
        'GET /inscricoes/retornos': { corpo: [pendente(1, somarDias(HOJE, -2)), pendente(2, HOJE)] },
        'POST /inscricoes/retornos/r-1/concluir': { corpo: detalheFalso(resumoFalso(1)) },
        [`GET /inscricoes/${idDe(1)}`]: { corpo: detalheCheio(1, { retornos: [retorno(1, somarDias(HOJE, -2))] }) },
      }, { ...RETORNOS_DE_HOJE, tema });
      await page.getByRole('button', { name: 'Concluir retorno de Pessoa Fictícia 1' }).click();
      await expect(page.getByRole('group', { name: 'Retorno concluído. Marcar próximo?' })).toBeVisible();
      await capturar(page, `lista-${tema}-${largura}`);
      await page.goto(`/treinador/interessados/${idDe(1)}`);
      await expect(page.getByRole('tab', { name: 'Atendimento, Atrasado' })).toBeVisible();
      await capturar(page, `detalhe-${tema}-${largura}`);
    });
  }
}
