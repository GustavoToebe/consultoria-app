import { expect, type Page } from '@playwright/test';

import type { PastaModelo, QuestionarioResumo, Receita, TipoReceita } from '../src/api/tipos';
import { json, PERMISSOES_TREINADOR, type RespostasApi, sessao, TREINADOR } from './api-falsa';

/**
 * Dados da paginação do Planejamento (T-006, 01/12), usados pelo e2e `planejamento-paginacao.spec.ts` e pela prancha
 * `capturas-paginacao-01-12.spec.ts`. 47 semanas de treino em Força (18), Hipertrofia (14) e Sem coleção (15): com 20 por
 * página, Hipertrofia atravessa as páginas 1 e 2 e Sem coleção, as páginas 2 e 3. 6 dias de treino (uma página só) e 24
 * questionários de atualização. Só dados fictícios.
 */
export const COLECOES: PastaModelo[] = [
  { id: 'p0000000-0000-4000-8000-0000000000a1', nome: 'Hipertrofia', versao: 1 },
  { id: 'p0000000-0000-4000-8000-0000000000a2', nome: 'Força', versao: 1 },
];
const [HIPERTROFIA, FORCA] = COLECOES;

const dois = (n: number) => String(n).padStart(2, '0');
let sequencia = 0;
function modelo(tipo: TipoReceita, nome: string, pastaId: string | null): Receita {
  sequencia += 1;
  return {
    id: `r0000000-0000-4000-8000-${String(sequencia).padStart(12, '0')}`, tipo, origem: 'CONSULTORIA', nome,
    descricao: 'Modelo fictício para conferir a paginação.', conteudo: null, ordem: sequencia, pastaId, versao: 1,
  };
}

export const SEMANAS: Receita[] = [
  ...Array.from({ length: 18 }, (_, i) => modelo('PLANO_TREINO', `Semana de força ${dois(i + 1)}`, FORCA.id)),
  ...Array.from({ length: 14 }, (_, i) => modelo('PLANO_TREINO', `Semana de hipertrofia ${dois(i + 1)}`, HIPERTROFIA.id)),
  ...Array.from({ length: 15 }, (_, i) => modelo('PLANO_TREINO', `Semana avulsa ${dois(i + 1)}`, null)),
];
export const DIAS: Receita[] = Array.from({ length: 6 }, (_, i) => modelo('SESSAO_TREINO', `Dia fictício ${dois(i + 1)}`, null));

export const QUESTIONARIOS: QuestionarioResumo[] = Array.from({ length: 24 }, (_, i) => ({
  id: `q0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, nome: `Check-in fictício ${dois(i + 1)}`, descricao: null,
  finalidade: 'ATUALIZACAO', padrao: i === 0, arquivado: false, versaoPublicada: 1, publicadoEm: '2026-10-01T12:00:00Z',
  alteradoDesdePublicacao: false, rascunhoAlteradoEm: null, uso: { alunos: 0, pastas: 0, envios: 0 },
}));

export async function rotasDaPaginacao(page: Page, extra: RespostasApi = {}): Promise<RespostasApi> {
  return {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'MODELO_LER', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'QUESTIONARIO_LER', 'QUESTIONARIO_ALTERAR'] })),
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /receitas': { corpo: [...SEMANAS, ...DIAS] },
    'GET /pastas-modelos': { corpo: COLECOES },
    'GET /questionarios': (p, route) => json(route, p.busca.get('finalidade') === 'ATUALIZACAO' && p.busca.get('arquivados') !== 'true' ? QUESTIONARIOS : []),
    ...extra,
  };
}

/** Abre as coleções recolhidas que estão na tela (a regra 4.8 as faz nascer fechadas). */
export async function abrirColecoes(page: Page) {
  const recolhidas = page.getByRole('button', { name: /^(Força|Hipertrofia|Sem coleção), recolhido$/ });
  for (let i = await recolhidas.count(); i > 0; i--) await recolhidas.first().click();
  await expect(recolhidas).toHaveCount(0);
}
