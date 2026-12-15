import type { ConfiguracaoDaSatisfacao, PainelDaSatisfacao, RespostaDaLista } from '../../../src/api/satisfacao';
import { json, type RespostasApi } from '../../api-falsa';

/** Satisfação (NPS) do grupo B: pesquisa ligada, números do período e uma página cheia de respostas. Só dados fictícios. */
const dois = (n: number) => String(n).padStart(2, '0');
const AREAS = [
  { codigo: 'MONTAGEM_TREINOS', nome: 'Montagem dos treinos', ativa: true },
  { codigo: 'DIETA', nome: 'Dieta e alimentação', ativa: true },
  { codigo: 'ATENDIMENTO', nome: 'Atendimento e suporte', ativa: true },
  { codigo: 'PRAZO_ATUALIZACOES', nome: 'Prazo das atualizações', ativa: true },
  { codigo: 'APLICATIVO', nome: 'Uso do aplicativo', ativa: true },
] as const;
const CONFIGURACAO: ConfiguracaoDaSatisfacao = { ligada: true, areas: AREAS.map((a) => ({ ...a })), versao: 3 };
const PAINEL: PainelDaSatisfacao = {
  totalRespostas: 24, nps: 38, promotores: 12, neutros: 8, detratores: 4, convidados: 40, respondidos: 24, taxaDeResposta: 0.6, comAtencao: 3, poucasRespostas: false,
  areas: AREAS.map((a, i) => ({ codigo: a.codigo, nome: a.nome, media: 7 + (i % 3) * 0.7, avaliacoes: 20 - i, naoSeAplica: i })),
};
const RESPOSTAS: RespostaDaLista[] = Array.from({ length: 12 }, (_, i) => ({
  id: `r${i + 1}`, alunoId: `a0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, alunoNome: `Aluno Fictício ${dois(i + 1)}`, alunoAtivo: true,
  alunoAnonimizado: false, telefoneContato: i % 2 ? '(11) 98888-7777' : null, notaGeral: 10 - (i % 7), motivo: i % 3 ? 'Treinos bem montados e bom atendimento.' : null,
  autorizaContato: i % 2 === 1, teveProblema: i % 5 === 0, relatoProblema: i % 5 === 0 ? 'O app demorou para abrir.' : null, atencao: i % 5 === 0,
  criadoEm: `2026-10-${dois(18 - (i % 12))}T13:00:00Z`,
  areas: AREAS.slice(0, 3).map((a, k) => ({ codigo: a.codigo, nome: a.nome, naoSeAplica: k === 1 && i % 2 === 0, nota: k === 1 && i % 2 === 0 ? null : 9 - k })),
}));

export const ROTAS_SATISFACAO: RespostasApi = {
  'GET /satisfacao/configuracao': { corpo: CONFIGURACAO },
  'GET /satisfacao/painel': { corpo: PAINEL },
  'GET /satisfacao/respostas': (_p, r) => json(r, { itens: RESPOSTAS, total: 24 }),
};

/** Os outros dois estados da tela (14/12): o passo a passo (nunca salva, sem resposta) e a configurada sem respostas no período. */
const SEM_RESPOSTAS: PainelDaSatisfacao = {
  totalRespostas: 0, nps: null, promotores: 0, neutros: 0, detratores: 0, convidados: 12, respondidos: 0, taxaDeResposta: 0, comAtencao: 0,
  poucasRespostas: true, areas: [],
};
export const ROTAS_SATISFACAO_NAO_CONFIGURADA: RespostasApi = {
  'GET /satisfacao/configuracao': { corpo: { ...CONFIGURACAO, ligada: false, versao: null } },
  'GET /satisfacao/painel': { corpo: { ...SEM_RESPOSTAS, convidados: 0, taxaDeResposta: null } },
  'GET /satisfacao/respostas': (_p, r) => json(r, { itens: [], total: 0 }),
};
export const ROTAS_SATISFACAO_SEM_RESPOSTAS: RespostasApi = {
  'GET /satisfacao/configuracao': { corpo: CONFIGURACAO },
  'GET /satisfacao/painel': { corpo: SEM_RESPOSTAS },
  'GET /satisfacao/respostas': (_p, r) => json(r, { itens: [], total: 0 }),
};
