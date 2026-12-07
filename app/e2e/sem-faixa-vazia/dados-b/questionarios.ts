import type { ConteudoQuestionario, FinalidadeQuestionario, QuestionarioDetalhe } from '../../../src/api/tipos';
import type { RespostasApi } from '../../api-falsa';
import { PLANOS } from './financeiro';
import { ANAMNESE, ANAMNESE_ID, ATUALIZACAO_ID, CONFIG, INSCRICAO, INSCRICAO_ID } from '../../editor-questionario.dados';

/** Editor de questionário (Atualização, Anamnese, Inscrição) com as perguntas fictícias de `editor-questionario.dados`. */
const detalhe = (id: string, nome: string, finalidade: FinalidadeQuestionario, rascunho: ConteudoQuestionario): QuestionarioDetalhe => ({
  id, nome, descricao: null, finalidade, padrao: true, arquivado: false, versaoPublicada: 1, publicadoEm: '2026-11-10T12:00:00Z',
  alteradoDesdePublicacao: false, rascunhoAlteradoEm: '2026-11-10T12:00:00Z', uso: { alunos: 0, pastas: 0, envios: 0 }, versao: 1, rascunho,
  versoes: [{ numero: 1, publicadoEm: '2026-11-10T12:00:00Z' }],
});

export const QUESTIONARIO_ID = { atualizacao: ATUALIZACAO_ID, anamnese: ANAMNESE_ID, inscricao: INSCRICAO_ID };

export const ROTAS_DOS_QUESTIONARIOS: RespostasApi = {
  'GET /inscricoes/configuracao': { corpo: CONFIG },
  // O editor da Inscrição oferece os planos comerciais na página pública.
  'GET /financeiro/planos': { corpo: PLANOS },
  [`GET /questionarios/${INSCRICAO_ID}/link`]: { corpo: CONFIG },
  [`GET /questionarios/${ATUALIZACAO_ID}`]: { corpo: detalhe(ATUALIZACAO_ID, 'Atualização completa', 'ATUALIZACAO', ANAMNESE) },
  [`GET /questionarios/${ANAMNESE_ID}`]: { corpo: detalhe(ANAMNESE_ID, 'Anamnese completa', 'ANAMNESE', ANAMNESE) },
  [`GET /questionarios/${INSCRICAO_ID}`]: { corpo: detalhe(INSCRICAO_ID, 'Inscrição', 'INSCRICAO', INSCRICAO) },
};
