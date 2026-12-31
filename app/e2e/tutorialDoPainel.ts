import { expect, type Locator, type Page } from '@playwright/test';

import { GUIAS } from '../src/ajuda/conteudo';
import { sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ACESSO_TOTAL, PAINEL_BASE } from './sem-faixa-vazia/base';
import { ROTAS_DO_PAINEL } from './sem-faixa-vazia/rotas';
import type { RotaDoPainel } from './sem-faixa-vazia/tipos';
import type { EuResponse } from '../src/api/tipos';

/**
 * Apoio dos e2e do Tutorial passo a passo em painel lateral (11/12, `docs/planos/tutorial-painel-lateral-11-12.md`): a
 * sessão do treinador com os dados fictícios das telas que o tutorial abre, os mesmos do teste-guarda "sem faixa vazia"
 * (a primeira entrada de cada caminho em `sem-faixa-vazia/rotas*.ts`). Só dados fictícios.
 */
export const PASSOS = GUIAS.treinador.tutorial;

const semConsulta = (caminho: string) => caminho.split('?')[0];

/** A entrada do guarda de cada tela do tutorial (Boas-vindas fica na Ajuda). */
export function rotaDoGuarda(rota: string | undefined): RotaDoPainel | undefined {
  const caminho = rota ?? '/treinador/ajuda';
  return ROTAS_DO_PAINEL.find((r) => semConsulta(r.caminho) === caminho);
}

const ROTAS_DO_TUTORIAL = [...new Set(PASSOS.map((p) => rotaDoGuarda(p.rota)).filter((r): r is RotaDoPainel => !!r))];

/**
 * O `/eu` extra das telas do tutorial no guarda (permissões a mais, como `AGENDA_ALTERAR` e `COMUNIDADE_MODERAR`): as
 * exceções do guarda foram medidas com esses controles na tela. Só o teste-guarda usa; o do painel fica no acesso total.
 */
export const EU_DO_TUTORIAL: Partial<EuResponse> = {
  ...Object.assign({}, ...ROTAS_DO_TUTORIAL.map((r) => r.eu ?? {})),
  permissoes: [...new Set([...ACESSO_TOTAL, ...ROTAS_DO_TUTORIAL.flatMap((r) => r.eu?.permissoes ?? [])])],
};

/** A API falsa com os dados de todas as telas do tutorial; a de uma tela anterior vale sobre a de uma posterior. */
function apiDoTutorial(): RespostasApi {
  return Object.assign({}, ...[...ROTAS_DO_TUTORIAL].reverse().map((r) => r.api ?? {}));
}

export async function abrirAjuda(page: Page, opcoes: {
  largura: number; altura: number; permissoes?: string[]; menuRecolhido?: boolean; acessoTotal?: boolean; eu?: Partial<EuResponse>;
}) {
  await page.setViewportSize({ width: opcoes.largura, height: opcoes.altura });
  if (opcoes.menuRecolhido !== undefined) {
    await page.addInitScript((recolhido) => localStorage.setItem('menu-lateral-recolhido', recolhido ? '1' : '0'), opcoes.menuRecolhido);
  }
  const acessoTotal = opcoes.acessoTotal ?? !opcoes.permissoes;
  const base: RespostasApi = {
    // As mesmas chaves ligadas de `abrirRota` (sem-faixa-vazia/base.ts): cada tela abre como no guarda.
    ...(await sessao(page, TREINADOR, {
      permissoes: opcoes.permissoes ?? ACESSO_TOTAL, perfil: { id: 'p1', nome: acessoTotal ? 'Administrador' : 'Treinador', acessoTotal },
      pagamentosHabilitados: true, recebimentoOnlineHabilitado: true, overtrainingPayHabilitado: true, whatsappHabilitado: true,
      contratosHabilitados: true, regrasAtencaoHabilitada: true, vitrineHabilitada: true, cicloHabilitado: true, retornoHabilitado: true,
      migracaoAssistidaHabilitada: true, pushHabilitado: true, funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'], ...opcoes.eu,
    })),
    ...PAINEL_BASE,
  };
  const api = { ...(await simularApi(page, { ...base, ...apiDoTutorial() })), base };
  // Relógio fixo (19/10/2026) e as imagens do catálogo: o que as telas do guarda pedem.
  for (const preparar of new Set(ROTAS_DO_TUTORIAL.map((r) => r.preparar).filter((p) => !!p))) await preparar?.(page);
  await page.goto('/treinador/ajuda');
  await expect(page.getByRole('button', { name: /^(Começar o tutorial|Continuar \(passo)/ })).toBeVisible();
  return api;
}

/**
 * Troca a API falsa pelos dados da tela que o próximo passo abre (a base da sessão + os da entrada do guarda), para cada
 * tela ser medida com os mesmos dados de `sem-faixa-vazia/guarda.ts` (duas telas podem responder o mesmo endereço com dados
 * diferentes). Devolve as exceções da página dali em diante.
 */
export async function usarDadosDaTela(page: Page, base: RespostasApi, rota: RotaDoPainel): Promise<string[]> {
  await page.unroute('**/api/**');
  return (await simularApi(page, { ...base, ...(rota.api ?? {}) })).errosDaPagina;
}

export const painel = (page: Page): Locator => page.getByRole('complementary', { name: 'Tutorial passo a passo' });

/** Espera o passo no cabeçalho do painel: "Passo N de M" e o título. */
export async function noPasso(page: Page, n: number, total: number, titulo: string) {
  await expect(painel(page).getByText(`Passo ${n} de ${total}`, { exact: true })).toBeVisible();
  await expect(painel(page).getByRole('heading', { name: titulo, exact: true })).toBeVisible();
}
