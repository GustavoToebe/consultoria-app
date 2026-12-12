import type { ConteudoMobilidadeApi, PlanoDetalhe, PlanoResumo, Receita } from '../src/api/tipos';
import { json, type PedidoFalso, type RespostasApi } from './api-falsa';
import { ALUNO_ID, PASTA, ROTAS_DOS_EDITORES } from './sem-faixa-vazia/dados-b/editores';
import { MODELO } from './sem-faixa-vazia/dados-b/planejamento';

/**
 * Plano NOVO e plano cheio (pedido de 11/12, editor vazio até a base): o rascunho de um plano recém-criado (sem nada, o que
 * a API grava ao criar em branco) nos editores de treino, dieta e mobilidade, do aluno e do modelo do Planejamento, e a
 * mobilidade com o máximo de seções (a coluna da esquerda mais alta que a janela). Só dados fictícios.
 */
export const PLANO_NOVO_ID = { treino: 'p0000000-0000-4000-8000-0000000000c1', dieta: 'p0000000-0000-4000-8000-0000000000c2', mobilidade: 'p0000000-0000-4000-8000-0000000000c3' };
/** O treino novo depois do "+ Sessão": uma sessão sem exercício. */
export const TREINO_UMA_SESSAO_ID = 'p0000000-0000-4000-8000-0000000000c5';
export const MOBILIDADE_CHEIA_ID = 'p0000000-0000-4000-8000-0000000000c4';
export const MODELO_NOVO_ID = { treino: 'r0000000-0000-4000-8000-0000000000c1', dieta: 'r0000000-0000-4000-8000-0000000000c2', mobilidade: 'r0000000-0000-4000-8000-0000000000c3' };

const novo = <C>(id: string, titulo: string, rascunho: C): PlanoDetalhe<C> => {
  const plano: PlanoResumo = {
    id, alunoId: ALUNO_ID, pastaId: PASTA.id, titulo, inicio: PASTA.inicio, fim: PASTA.fim, ativo: false,
    versaoPublicada: 0, publicadoEm: null, rascunhoAlteradoDepoisDePublicar: false, versao: 1,
  };
  return { plano, rascunho, versoes: [] };
};

/** Dez seções (o máximo) de três itens: o índice "Nesta página" passa da altura de qualquer janela do teste. */
export const MOBILIDADE_CHEIA: ConteudoMobilidadeApi = {
  orientacoes: '',
  secoes: Array.from({ length: 10 }, (_, s) => ({
    uid: `cheia${s}`, titulo: `Seção fictícia ${s + 1}`,
    itens: Array.from({ length: 3 }, (_, i) => ({ uid: `cheia${s}-i${i}`, nome: `Movimento fictício ${s + 1}.${i + 1}`, prescricao: '2 x 10', videoUrl: null, observacao: null })),
  })),
};

const TREINO_NOVO = novo(PLANO_NOVO_ID.treino, 'Treino novo fictício', {});
const DIETA_NOVA = novo(PLANO_NOVO_ID.dieta, 'Dieta nova fictícia', {});
const MOBILIDADE_NOVA = novo(PLANO_NOVO_ID.mobilidade, 'Mobilidade nova fictícia', {});
const MOBILIDADE_LONGA = novo(MOBILIDADE_CHEIA_ID, 'Mobilidade cheia fictícia', MOBILIDADE_CHEIA);
const TREINO_UMA_SESSAO = novo(TREINO_UMA_SESSAO_ID, 'Treino novo fictício', { sessoes: [{ uid: 'sessao-nova', nome: 'Treino A', exercicios: [] }] });

const modeloNovo = (id: string, tipo: Receita['tipo'], nome: string): Receita =>
  ({ id, tipo, origem: 'CONSULTORIA', nome, descricao: null, conteudo: {}, ordem: 99, pastaId: MODELO[tipo].pastaId, versao: 1 });
const MODELOS_NOVOS: Receita[] = [
  modeloNovo(MODELO_NOVO_ID.treino, 'PLANO_TREINO', 'Semana nova fictícia'),
  modeloNovo(MODELO_NOVO_ID.dieta, 'PLANO_DIETA', 'Dieta nova fictícia'),
  modeloNovo(MODELO_NOVO_ID.mobilidade, 'MOBILIDADE', 'Mobilidade nova fictícia'),
];

const anterior = ROTAS_DOS_EDITORES['GET /receitas/{id}'];

/** A API falsa dos editores (a do teste-guarda) com os planos e modelos novos e a mobilidade cheia. */
export const ROTAS_DOS_EDITORES_VAZIOS: RespostasApi = {
  ...ROTAS_DOS_EDITORES,
  [`GET /planos-treino/${PLANO_NOVO_ID.treino}`]: { corpo: TREINO_NOVO },
  [`GET /planos-treino/${TREINO_UMA_SESSAO_ID}`]: { corpo: TREINO_UMA_SESSAO },
  [`GET /planos-dieta/${PLANO_NOVO_ID.dieta}`]: { corpo: DIETA_NOVA },
  [`GET /planos-mobilidade/${PLANO_NOVO_ID.mobilidade}`]: { corpo: MOBILIDADE_NOVA },
  [`GET /planos-mobilidade/${MOBILIDADE_CHEIA_ID}`]: { corpo: MOBILIDADE_LONGA },
  [`GET /alunos/${ALUNO_ID}/planos-treino`]: { corpo: [TREINO_NOVO.plano] },
  [`GET /alunos/${ALUNO_ID}/planos-dieta`]: { corpo: [DIETA_NOVA.plano] },
  [`GET /alunos/${ALUNO_ID}/planos-mobilidade`]: { corpo: [MOBILIDADE_NOVA.plano, MOBILIDADE_LONGA.plano] },
  'GET /receitas/{id}': (pedido: PedidoFalso, route) => {
    const novoModelo = MODELOS_NOVOS.find((m) => pedido.caminho.endsWith(m.id));
    if (novoModelo) return json(route, novoModelo);
    return typeof anterior === 'function' ? anterior(pedido, route) : json(route, anterior.corpo);
  },
};
