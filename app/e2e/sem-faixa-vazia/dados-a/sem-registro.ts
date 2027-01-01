import type { AlunoSemRegistroCompleto, TelaSemRegistro } from '../../../src/api/semRegistro';
import type { RespostasApi } from '../../api-falsa';
import { idAluno, NOMES, TAGS } from './inicio-e-alunos';

/**
 * "Sem registro" (bloco do Início e a tela `/treinador/sem-registro`, 14/12) do teste-guarda "sem faixa vazia" (grupo A): os 6
 * alunos que o `/painel` do Início já conta (sem registro desde 01/10 a 06/10), com e sem pasta, responsável, aviso e telefone.
 * Relógio em 19/10/2026. Só dados fictícios.
 */
const ITENS: AlunoSemRegistroCompleto[] = NOMES.slice(10, 16).map((nome, i) => ({
  id: idAluno(11 + i), nome, dias: 18 - i, ultimoRegistro: i === 5 ? null : `2026-10-0${i + 1}`, ultimaSessao: i % 2 ? 'Treino A' : null,
  planoDesde: i === 5 ? '2026-10-06' : null, avisoEnviadoEm: i % 3 === 0 ? '2026-10-12T13:00:00Z' : null, telefone: i % 2 ? '(45) 99999-0001' : null,
  pasta: i % 2 ? { id: `p${i}`, titulo: 'Pasta de outubro' } : null, responsavel: i % 3 ? { id: 'u1', nome: 'Treinadora fictícia' } : null,
  tags: i === 0 ? [{ id: TAGS[0].id, nome: TAGS[0].nome, cor: TAGS[0].cor }] : [],
  motivo: i === 5 ? 'NAO_REGISTROU' : i === 2 ? 'NUNCA_ENTROU' : 'PAROU',
}));

export const TELA_SEM_REGISTRO: TelaSemRegistro = {
  dias: 7, total: ITENS.length, itens: ITENS, avisosEnviados7Dias: 2, mensagem: 'Oi, {primeiro_nome}!',
  voltaram: [{ id: idAluno(20), nome: NOMES[19], voltouEm: '2026-10-18', diasParado: 12 }],
};

export const API_DO_SEM_REGISTRO: RespostasApi = {
  'GET /painel/sem-registro': { corpo: TELA_SEM_REGISTRO },
  'GET /tags-de-alunos': { corpo: TAGS },
};

export const API_DO_SEM_REGISTRO_VAZIO: RespostasApi = {
  'GET /painel/sem-registro': { corpo: { ...TELA_SEM_REGISTRO, total: 0, itens: [], voltaram: [], avisosEnviados7Dias: 0 } },
  'GET /tags-de-alunos': { corpo: TAGS },
};
