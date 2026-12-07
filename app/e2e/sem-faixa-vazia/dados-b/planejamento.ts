import type {
  Alimento, ConteudoDieta, ConteudoMobilidadeApi, ConteudoTreino, ItemDieta, PastaModelo, QuestionarioResumo, Receita, Refeicao, TipoReceita,
} from '../../../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../../../src/dominio/metodologiaPadrao';
import { json, paginaDeExerciciosFalsa, type PedidoFalso, type RespostasApi } from '../../api-falsa';
import { BIBLIOTECA, conteudoDoPlano } from '../../editor-inspetor.dados';
import { CONFIG } from '../../editor-questionario.dados';

/**
 * Dados do grupo B do teste-guarda "sem faixa vazia": Planejamento (listas de modelos e questionários) e conteúdos dos
 * modelos e planos (treino, dieta, mobilidade) que os editores abrem. Volume que enche a tela; só dados fictícios.
 */

const dois = (n: number) => String(n).padStart(2, '0');

export const COLECOES: PastaModelo[] = [
  { id: 'p0000000-0000-4000-8000-0000000000b1', nome: 'Força', versao: 1 },
  { id: 'p0000000-0000-4000-8000-0000000000b2', nome: 'Hipertrofia', versao: 1 },
  { id: 'p0000000-0000-4000-8000-0000000000b3', nome: 'Iniciantes', versao: 1 },
];
const [FORCA, HIPERTROFIA, INICIANTES] = COLECOES.map((c) => c.id);

// ---- Conteúdos ----

export const TREINO: ConteudoTreino = conteudoDoPlano(false);

const alimento = (n: number, nome: string, kcal: number, p: number, c: number, g: number): Alimento => ({
  id: `f${String(n).padStart(7, '0')}-0000-4000-8000-0000000000b0`, nome, baseQuantidade: 100, baseUnidade: 'g', kcal, proteina: p, carboidrato: c, gordura: g,
  fibra: 1.5, gramasPorUnidade: null, fonte: null, origem: 'MANUAL', fatorCorrecao: null, fatorCoccao: null, grupo: 'Cereais',
});
export const ALIMENTOS: Alimento[] = [
  alimento(1, 'Arroz fictício', 128, 2.5, 28, 0.2), alimento(2, 'Feijão fictício', 76, 4.8, 13.6, 0.5), alimento(3, 'Frango fictício', 159, 32, 0, 2.5),
  alimento(4, 'Pão fictício', 266, 8.4, 49.6, 3.2), alimento(5, 'Ovo fictício', 146, 13.3, 0.6, 9.5), alimento(6, 'Banana fictícia', 98, 1.3, 26, 0.1),
  alimento(7, 'Aveia fictícia', 394, 13.9, 66.6, 8.5), alimento(8, 'Iogurte fictício', 51, 4.1, 1.9, 3), alimento(9, 'Batata fictícia', 52, 1.2, 11.9, 0),
  alimento(10, 'Azeite fictício', 884, 0, 0, 100),
];
const item = (uid: string, a: Alimento, q: number): ItemDieta => ({
  uid, alimentoId: a.id, nome: a.nome, quantidade: q, unidade: 'g', kcal: (a.kcal ?? 0) * q / 100, proteina: (a.proteina ?? 0) * q / 100,
  carboidrato: (a.carboidrato ?? 0) * q / 100, gordura: (a.gordura ?? 0) * q / 100, fibra: 1.5 * q / 100, manual: false,
});
const [ARROZ, FEIJAO, FRANGO, PAO, OVO, BANANA, AVEIA, IOGURTE, BATATA, AZEITE] = ALIMENTOS;
const refeicao = (uid: string, nome: string, horario: string, opcoes: ItemDieta[][]): Refeicao => ({
  uid, nome, horario, observacao: null, modoDePreparo: null,
  opcoes: opcoes.map((itens, i) => ({ uid: `${uid}-${i}`, rotulo: String.fromCharCode(65 + i), itens })),
});
const REFEICOES: Refeicao[] = [
  refeicao('cafe', 'Café da manhã', '07:00', [[item('c1', PAO, 50), item('c2', OVO, 100), item('c3', BANANA, 120)], [item('c4', AVEIA, 40), item('c5', IOGURTE, 170)]]),
  refeicao('lanche1', 'Lanche da manhã', '10:00', [[item('l1', IOGURTE, 170), item('l2', AVEIA, 30)]]),
  refeicao('almoco', 'Almoço', '12:30', [[item('a1', ARROZ, 150), item('a2', FEIJAO, 100), item('a3', FRANGO, 150), item('a4', AZEITE, 5)], [item('a5', BATATA, 250), item('a6', FRANGO, 150)]]),
  refeicao('lanche2', 'Lanche da tarde', '16:00', [[item('t1', PAO, 50), item('t2', OVO, 50), item('t3', BANANA, 100)]]),
  refeicao('jantar', 'Jantar', '20:00', [[item('j1', ARROZ, 120), item('j2', FRANGO, 130), item('j3', AZEITE, 5)]]),
];
export const DIETA: ConteudoDieta = {
  objetivo: 'Objetivo fictício', dataInicio: null, profissional: null, orientacoes: [{ titulo: 'Hidratação', texto: 'Texto fictício de orientação.' }],
  observacoes: 'Observação fictícia.', suplementacao: [], ergogenicos: null, aguaLitros: 3, refeicoes: REFEICOES, variacoes: [],
};

export const MOBILIDADE: ConteudoMobilidadeApi = {
  orientacoes: 'Antes do treino, sem pressa.',
  secoes: ['Aquecimento', 'Quadril', 'Coluna', 'Ombros'].map((titulo, s) => ({
    uid: `sec${s}`, titulo,
    itens: Array.from({ length: 4 }, (_, i) => ({ uid: `sec${s}-i${i}`, nome: `Movimento fictício ${s + 1}.${i + 1}`, prescricao: '2 x 10', videoUrl: null, observacao: i === 0 ? 'Observação fictícia.' : null })),
  })),
};

const PACOTE = { planos: [
  { titulo: 'Semana fictícia de força', treino: TREINO, dieta: null, mobilidade: null },
  { titulo: 'Dieta fictícia base', treino: null, dieta: DIETA, mobilidade: null },
  { titulo: 'Mobilidade fictícia geral', treino: null, dieta: null, mobilidade: MOBILIDADE },
] };

// ---- Modelos ----

let seq = 0;
const modelo = (tipo: TipoReceita, nome: string, pastaId: string | null, conteudo: unknown): Receita =>
  ({ id: `r0000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`, tipo, origem: 'CONSULTORIA', nome, descricao: 'Modelo fictício do teste-guarda.', conteudo, ordem: seq, pastaId, versao: 1 });
// Uma coleção só por tipo: a lista nasce aberta (com várias, todas nascem recolhidas e a tela mostra só as faixas).
const varios = (n: number, tipo: TipoReceita, nome: string, conteudo: unknown) =>
  Array.from({ length: n }, (_, i) => modelo(tipo, `${nome} ${dois(i + 1)}`, MODELO[tipo].pastaId, conteudo));

/** O modelo aberto de cada tipo (o editor da rota `planejamento/modelo/[id]`). */
export const MODELO: Record<TipoReceita, Receita> = {
  PLANO_TREINO: modelo('PLANO_TREINO', 'Semana fictícia de força', FORCA, TREINO),
  SESSAO_TREINO: modelo('SESSAO_TREINO', 'Dia fictício de peito', FORCA, { ...TREINO, sessoes: TREINO.sessoes.slice(0, 1) }),
  SERIES: modelo('SERIES', 'Receita fictícia de séries', FORCA, { series: TREINO.sessoes[0].exercicios[0].series }),
  METODOLOGIA: modelo('METODOLOGIA', 'Metodologia fictícia', FORCA, {
    ...CONFIGURACAO_PADRAO, instrucoesTreino: 'Instruções fictícias para o aluno ler antes do treino.', rodapePdf: 'Rodapé fictício do PDF.',
  }),
  PLANO_DIETA: modelo('PLANO_DIETA', 'Dieta fictícia base', HIPERTROFIA, DIETA),
  REFEICAO: modelo('REFEICAO', 'Almoço fictício', HIPERTROFIA, { ...DIETA, refeicoes: REFEICOES.slice(2, 3) }),
  PASTA_PLANO: modelo('PASTA_PLANO', 'Pacote fictício inicial', INICIANTES, PACOTE),
  MOBILIDADE: modelo('MOBILIDADE', 'Mobilidade fictícia geral', INICIANTES, MOBILIDADE),
};

const MODELOS: Receita[] = [
  ...Object.values(MODELO),
  ...varios(14, 'PLANO_TREINO', 'Semana fictícia', TREINO),
  ...varios(8, 'SESSAO_TREINO', 'Dia fictício', MODELO.SESSAO_TREINO.conteudo),
  ...varios(6, 'SERIES', 'Receita fictícia', MODELO.SERIES.conteudo),
  ...varios(4, 'METODOLOGIA', 'Metodologia fictícia', MODELO.METODOLOGIA.conteudo),
  ...varios(12, 'PLANO_DIETA', 'Dieta fictícia', DIETA),
  ...varios(8, 'REFEICAO', 'Refeição fictícia', MODELO.REFEICAO.conteudo),
  ...varios(10, 'PASTA_PLANO', 'Pacote fictício', PACOTE),
  ...varios(10, 'MOBILIDADE', 'Mobilidade fictícia', MOBILIDADE),
];

const QUESTIONARIOS: QuestionarioResumo[] = (['ATUALIZACAO', 'ANAMNESE', 'INSCRICAO'] as const).flatMap((finalidade, f) =>
  Array.from({ length: 12 }, (_, i) => ({
    id: `q0000000-0000-4000-8000-0000000b${f}${dois(i + 1)}`, nome: `${['Check-in', 'Anamnese', 'Inscrição'][f]} fictícia ${dois(i + 1)}`,
    descricao: 'Questionário fictício do teste-guarda.', finalidade, padrao: i === 0, arquivado: false, versaoPublicada: 1, publicadoEm: '2026-10-01T12:00:00Z',
    alteradoDesdePublicacao: i % 3 === 0, rascunhoAlteradoEm: null, uso: { alunos: i * 2, pastas: i, envios: i * 3 },
  })));

/** O que o Planejamento, os editores de modelo e os de plano pedem: biblioteca, modelos, coleções e questionários. */
export const ROTAS_DO_PLANEJAMENTO: RespostasApi = {
  'GET /receitas': (pedido: PedidoFalso, route) => { const t = pedido.busca.get('tipo'); return json(route, t ? MODELOS.filter((m) => m.tipo === t) : MODELOS); },
  'GET /receitas/{id}': (pedido: PedidoFalso, route) => json(route, MODELOS.find((m) => pedido.caminho.endsWith(m.id)) ?? MODELO.PLANO_TREINO),
  'GET /pastas-modelos': { corpo: COLECOES },
  'GET /inscricoes/configuracao': { corpo: CONFIG },
  'GET /questionarios': (p, route) => json(route, p.busca.get('arquivados') === 'true' ? [] : QUESTIONARIOS.filter((q) => q.finalidade === p.busca.get('finalidade'))),
  'GET /exercicios': { corpo: BIBLIOTECA },
  'GET /exercicios/pagina': paginaDeExerciciosFalsa(BIBLIOTECA),
  'GET /alimentos': (pedido: PedidoFalso, route) => json(route, pedido.busca.get('tipo') === 'SUPLEMENTO' ? [] : ALIMENTOS),
  'GET /alimentos/fatores': { corpo: [] },
  'GET /ergogenicos': { corpo: [] },
};
