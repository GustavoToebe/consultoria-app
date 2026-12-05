import { expect, test, type Page } from '@playwright/test';

import type { ContratacaoResponse, PlanoResponse } from '../src/api/financeiroTipos';
import type { InscricaoDetalhe } from '../src/api/inscricoesTipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { detalheFalso, resumoFalso, rotasDaTela } from './inscricoes-falsas';

/**
 * "Gerar cobrança" na inscrição já aceita (pedido 7, item 4, de 27/11): contrata o plano escolhido pelo Financeiro sem valor no
 * corpo (o servidor usa o do plano). Antes do aceite, o plano e o pagamento vão na própria aprovação ("Aprovar aluno", 04/12,
 * `e2e/aprovar-aluno.spec.ts`), que substituiu o "Confirmar pagamento" e o "Aceitar". Só dados fictícios.
 */

const PLANO: PlanoResponse = {
  id: 'p0000000-0000-4000-8000-000000000071', nome: 'Plano Trimestral', valorCentavos: 99700, periodicidade: 'TRIMESTRAL',
  arquivado: false, criadoEm: '2026-10-01T12:00:00Z', versao: 0, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null,
  incluiTreino: true, incluiDieta: true,
};
const ALUNO_ID = 'a0000000-0000-4000-8000-000000000771';
const COM_FINANCEIRO = { pagamentosHabilitados: true, permissoes: [...PERMISSOES_TREINADOR, 'FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'] };

function contratada(): ContratacaoResponse {
  return {
    id: 'c0000000-0000-4000-8000-000000000771', alunoId: ALUNO_ID, planoComercialId: PLANO.id, planoNome: PLANO.nome,
    periodicidade: 'TRIMESTRAL', valorCentavos: PLANO.valorCentavos, motivoValor: null, inicio: '2026-11-27', diaVencimento: 27,
    situacao: 'ATIVA', encerradaEm: null, criadoEm: '2026-11-27T12:00:00Z', versao: 0, minimoAte: null,
  };
}

const semRolagemLateral = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

async function abrir(page: Page, largura: number, respostas: RespostasApi, opcoes: { escuro?: boolean; sessao?: Parameters<typeof sessao>[2]; caminho?: string } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  if (opcoes.escuro) {
    await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' })), TREINADOR.id);
  }
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, opcoes.sessao ?? {})),
    ...rotasDaTela(),
    'GET /questionarios/opcoes': { corpo: [] },
    ...respostas,
  });
  await page.goto(opcoes.caminho ?? '/treinador/interessados');
  await expect(page.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();
  return api;
}

function aceita(extra: Partial<InscricaoDetalhe> = {}) {
  const r = resumoFalso(3, {
    nome: 'Rita Aceita', email: 'rita@exemplo.test', situacao: 'ACEITA', pagamento: 'CONFIRMADO_MANUAL', alunoId: ALUNO_ID, versao: 5,
    planoComercialId: PLANO.id, planoComercialNome: PLANO.nome,
  });
  return { resumo: r, detalhe: detalheFalso(r, { aceitaEm: '2026-11-20T12:00:00Z', ...extra }) };
}

for (const largura of [390, 1280]) {
  test(`${largura}px: recusa que não é de plano já contratado fica na folha e o botão continua`, async ({ page }) => {
    const { resumo, detalhe } = aceita();
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, {
      'GET /inscricoes': { corpo: { itens: [resumo], total: 1 } },
      [`GET /inscricoes/${resumo.id}`]: { corpo: detalhe },
      [`GET /alunos/${ALUNO_ID}/contratacoes`]: { corpo: [] },
      'GET /financeiro/planos': { corpo: [PLANO] },
      [`POST /alunos/${ALUNO_ID}/contratacoes`]: erroApi(409, 'Aluno inativo não pode contratar um plano.', 'ALUNO_INATIVO'),
    }, { sessao: COM_FINANCEIRO });

    await page.getByRole('button', { name: 'Abrir inscrição de Rita Aceita' }).click();
    await page.getByRole('button', { name: 'Gerar cobrança', exact: true }).click();
    await page.getByRole('alertdialog', { name: 'Gerar cobrança?' }).getByRole('button', { name: 'Gerar cobrança', exact: true }).click();
    await expect(page.getByText('Aluno inativo não pode contratar um plano.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gerar cobrança', exact: true })).toBeEnabled();
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/alunos/${ALUNO_ID}/contratacoes`).length).toBe(1);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: inscrição aceita, o 409 de plano já contratado vira aviso e o botão sai`, async ({ page }) => {
    const { resumo, detalhe } = aceita();
    let contratacoes: ContratacaoResponse[] = [];
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, {
      'GET /inscricoes': { corpo: { itens: [resumo], total: 1 } },
      [`GET /inscricoes/${resumo.id}`]: { corpo: detalhe },
      [`GET /alunos/${ALUNO_ID}/contratacoes`]: (_p, route) => json(route, contratacoes),
      'GET /financeiro/planos': { corpo: [PLANO] },
      [`POST /alunos/${ALUNO_ID}/contratacoes`]: (_p, route) => {
        // Outra pessoa contratou enquanto o painel estava aberto.
        contratacoes = [contratada()];
        return json(route, erroApi(409, 'Este aluno já tem um plano comercial contratado.', 'CONTRATACAO_VIGENTE').corpo, 409);
      },
    }, { sessao: COM_FINANCEIRO });

    await page.getByRole('button', { name: 'Abrir inscrição de Rita Aceita' }).click();
    await expect(page.getByText('Aluno cadastrado')).toBeVisible();
    await page.getByRole('button', { name: 'Gerar cobrança', exact: true }).click();
    await page.getByRole('alertdialog', { name: 'Gerar cobrança?' }).getByRole('button', { name: 'Gerar cobrança', exact: true }).click();
    await expect(page.getByText('Este aluno já tem um plano contratado.')).toBeVisible();
    await expect(page.getByText(`Plano contratado (${PLANO.nome}): as cobranças ficam no Financeiro, na ficha do aluno.`)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gerar cobrança', exact: true })).toHaveCount(0);
    expect(pedidos.filter((p) => p.metodo === 'POST' && p.caminho === `/alunos/${ALUNO_ID}/contratacoes`).length).toBe(1);
    await semRolagemLateral(page);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: sem permissão do financeiro fica só a frase, sem consultar o financeiro`, async ({ page }) => {
    const { resumo, detalhe } = aceita();
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, {
      'GET /inscricoes': { corpo: { itens: [resumo], total: 1 } },
      [`GET /inscricoes/${resumo.id}`]: { corpo: detalhe },
    }, { sessao: { pagamentosHabilitados: true } });

    await page.getByRole('button', { name: 'Abrir inscrição de Rita Aceita' }).click();
    await expect(page.getByText('Aluno cadastrado')).toBeVisible();
    await expect(page.getByText('Para cobrar pelo app, cadastre a contratação no Financeiro, na ficha do aluno.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gerar cobrança', exact: true })).toHaveCount(0);
    expect(pedidos.some((p) => p.caminho.includes('financeiro') || p.caminho.includes('contratacoes'))).toBe(false);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });

  test(`${largura}px: financeiro desligado esconde Gerar cobrança e a frase`, async ({ page }) => {
    const { resumo, detalhe } = aceita();
    const { pedidos, naoTratadas, errosDaPagina } = await abrir(page, largura, {
      'GET /inscricoes': { corpo: { itens: [resumo], total: 1 } },
      [`GET /inscricoes/${resumo.id}`]: { corpo: detalhe },
    }, { sessao: { permissoes: COM_FINANCEIRO.permissoes } });

    await page.getByRole('button', { name: 'Abrir inscrição de Rita Aceita' }).click();
    await expect(page.getByText('Aluno cadastrado')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gerar cobrança', exact: true })).toHaveCount(0);
    await expect(page.getByText('Para cobrar pelo app, cadastre a contratação no Financeiro, na ficha do aluno.')).toHaveCount(0);
    expect(pedidos.some((p) => p.caminho.includes('financeiro') || p.caminho.includes('contratacoes'))).toBe(false);
    expect(naoTratadas).toEqual([]);
    expect(errosDaPagina).toEqual([]);
  });
}
