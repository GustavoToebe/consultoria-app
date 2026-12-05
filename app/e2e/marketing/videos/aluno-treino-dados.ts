import type {
  AguaRegistrada,
  ConteudoDieta,
  ConteudoMobilidadeApi,
  DiaDeTreino,
  PainelAluno,
  PastaDoAluno,
  RegistroMobilidadeFeito,
  Serie,
  SerieFeita,
  SessaoConcluidaDoServidor,
  UltimaCarga,
  VersaoDetalhe,
} from '../../../src/api/tipos';
import { json, type RespostasApi } from '../../api-falsa';
import {
  CONTEUDO_TREINO,
  PLANO_DIETA_ID,
  PLANO_MOBILIDADE_ID,
  PLANO_TREINO_ID,
  rotasDieta,
  rotasMobilidade,
} from '../fatia-01-treino-dieta';
import { HOJE_DATA, HOJE_ISO_ALUNO, MARCA_AURORA } from '../seed-base-aurora';
import { estado, type Estado } from './estado';

/**
 * Dados do app do aluno (Lucas Almeida) para A02, A03, A04 e A10: o MESMO plano que o painel monta no D01
 * (`CONTEUDO_TREINO`, a dieta e a mobilidade da fatia 01), convertido para o que `/aluno/painel`, `/aluno/dieta`,
 * `/aluno/mobilidade` e `/aluno/pastas` devolvem. O histórico (duas semanas de treino) sai das próprias séries do plano.
 */

export const VERSAO_TREINO_ID = 'v1000000-0000-4000-8000-000000000002';
const INICIO = '2026-11-02';
const FIM = '2026-12-27';
const PUBLICADO_EM = '2026-11-24T10:15:00-03:00';
const PASTA_ID = 'f2000000-0000-4000-8000-000000000101';

// Dieta e mobilidade não são exportadas pela fatia 01: saem das próprias rotas dela (mesmos objetos).
const corpoDe = <T>(rotas: RespostasApi, chave: string): T => (rotas[chave] as { corpo: T }).corpo;
const VERSAO_DIETA = corpoDe<VersaoDetalhe<ConteudoDieta>>(rotasDieta(), `GET /planos-dieta/${PLANO_DIETA_ID}/versoes/2`);
const VERSAO_MOBILIDADE = corpoDe<VersaoDetalhe<ConteudoMobilidadeApi>>(
  rotasMobilidade(),
  `GET /planos-mobilidade/${PLANO_MOBILIDADE_ID}/versoes/1`,
);

/** Carga de trabalho (kg) de cada exercício na semana de 23/11; a semana anterior tem 2 kg a menos. Paralelas: lastro. */
const CARGA_BASE: Record<string, number | null> = {
  'Supino reto com barra': 92,
  'Remada curvada com barra': 80,
  'Desenvolvimento com halteres': 26,
  'Puxada frontal aberta': 70,
  Paralelas: 10,
  'Rosca direta com barra': 36,
  'Agachamento livre': 110,
  'Stiff com barra': 90,
  'Leg press 45°': 220,
  'Elevação pélvica com barra': 120,
  'Mesa flexora': 45,
  'Panturrilha em pé': 80,
  'Supino inclinado com halteres': 30,
  'Remada baixa na polia': 65,
  'Elevação lateral com halteres': 10,
  'Tríceps corda na polia': 30,
  'Rosca martelo com halteres': 16,
  'Levantamento terra romeno': 100,
  'Afundo com halteres': 20,
  'Cadeira extensora': 55,
  'Cadeira flexora': 45,
  'Panturrilha sentado': 50,
};

const PAPEL: Record<string, SerieFeita['papel']> = {
  WARM_UP: 'AQUECIMENTO',
  FEEDER: 'PREPARACAO',
  WORKING: 'TRABALHO',
  BACK_OFF: 'POS_TRABALHO',
};

const arred = (kg: number) => Math.round(kg / 2) * 2;

/** Carga da série a partir da carga de trabalho do exercício menos `menos` kg (aquecimento a 40%); nulo no peso do corpo. */
export function cargaDaSerie(nomeExercicio: string, s: Serie, menos = 0): number | null {
  const base = CARGA_BASE[nomeExercicio] ?? null;
  if (base === null) return null;
  const pct = s.carga?.modo === 'PERCENTUAL_WS' ? (s.carga.percentualMin ?? 100) / 100 : s.carga ? 1 : 0.4;
  return arred((base - menos) * pct);
}

/** Um dia de treino do histórico com todas as séries da sessão feitas, cargas a partir da base (menos `menos` kg). */
function diaDoHistorico(data: string, sessaoUid: string, menos: number): DiaDeTreino {
  const sessao = CONTEUDO_TREINO.sessoes.find((s) => s.uid === sessaoUid)!;
  return {
    data,
    sessoes: [
      {
        sessaoUid,
        sessao: sessao.nome,
        planoVersaoId: VERSAO_TREINO_ID,
        exercicios: sessao.exercicios.map((e) => {
          return {
            exercicioUid: e.uid,
            exercicioId: e.exercicioId,
            nome: e.nome,
            series: e.series.map((s) => {
              return {
                id: `h-${data}-${s.uid}`,
                serieUid: s.uid,
                tipo: s.tipo ?? '',
                papel: PAPEL[s.tipo ?? ''] ?? 'OUTRO',
                trabalho: s.tipo === 'WORKING',
                carga: cargaDaSerie(e.nome, s, menos),
                unidade: 'kg',
                repeticoes: s.repsMax ?? s.repsMin,
                concluida: true,
                observacao: null,
              } satisfies SerieFeita;
            }),
          };
        }),
      },
    ],
  };
}

/** Duas semanas completas da divisão (seg A, ter B, qui C, sex D), a mais antiga primeiro. */
export const HISTORICO_LUCAS: DiaDeTreino[] = [
  diaDoHistorico('2026-11-16', 'sessao-a', 2),
  diaDoHistorico('2026-11-17', 'sessao-b', 2),
  diaDoHistorico('2026-11-19', 'sessao-c', 2),
  diaDoHistorico('2026-11-20', 'sessao-d', 2),
  diaDoHistorico('2026-11-23', 'sessao-a', 0),
  diaDoHistorico('2026-11-24', 'sessao-b', 0),
  diaDoHistorico('2026-11-26', 'sessao-c', 0),
  diaDoHistorico('2026-11-27', 'sessao-d', 0),
];

const DURACOES = [3060, 2940, 2820, 2700, 3120, 2880, 2760, 2640];
export const CONCLUIDAS_LUCAS: SessaoConcluidaDoServidor[] = HISTORICO_LUCAS.map((d, i) => ({
  id: `c2000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  planoVersaoId: VERSAO_TREINO_ID,
  sessaoUid: d.sessoes[0]!.sessaoUid,
  sessaoNome: d.sessoes[0]!.sessao,
  data: d.data,
  concluida: true,
  resultado: 'COMPLETA',
  duracaoSegundos: DURACOES[i]!,
  comentario: null,
}));

/** Última carga de trabalho (semana de 23/11) por `exercicioId`. */
function ultimasCargas(): Record<string, UltimaCarga> {
  const mapa: Record<string, UltimaCarga> = {};
  for (const dia of HISTORICO_LUCAS.slice(4)) {
    for (const e of dia.sessoes[0]!.exercicios) {
      const ws = e.series.find((s) => s.trabalho);
      if (e.exercicioId && ws) mapa[e.exercicioId] = { carga: ws.carga, repeticoes: ws.repeticoes, data: dia.data };
    }
  }
  return mapa;
}

export const PAINEL_LUCAS: PainelAluno = {
  atualizacao: null,
  marca: MARCA_AURORA,
  aluno: { nome: 'Lucas Almeida' },
  treino: {
    planoId: PLANO_TREINO_ID,
    versaoId: VERSAO_TREINO_ID,
    numero: 2,
    titulo: 'Ciclo 04 — Hipertrofia Superior/Inferior',
    inicio: INICIO,
    fim: FIM,
    publicadoEm: PUBLICADO_EM,
    conteudo: CONTEUDO_TREINO,
  },
  ultimasCargas: ultimasCargas(),
  configuracao: { arredondamentoKg: 1, tipoTrabalho: 'WS' },
  geradoEm: HOJE_ISO_ALUNO,
};

const PASTAS_LUCAS: PastaDoAluno[] = [
  {
    id: PASTA_ID,
    titulo: 'Ciclo 04 · Novembro e dezembro',
    inicio: INICIO,
    fim: FIM,
    concluidaEm: null,
    atual: true,
    temTreino: true,
    temDieta: true,
    temMobilidade: true,
  },
];

const AGUA_LUCAS: AguaRegistrada[] = [
  { data: '2026-11-25', aguaMl: 3000 },
  { data: '2026-11-26', aguaMl: 3250 },
  { data: '2026-11-27', aguaMl: 2750 },
  { data: '2026-11-28', aguaMl: 3000 },
  { data: '2026-11-29', aguaMl: 2500 },
  { data: HOJE_DATA, aguaMl: 1500 },
];

/** Mobilidade feita nos dias de treino da semana (todos os itens da 1ª seção). */
const MOBILIDADE_FEITA: RegistroMobilidadeFeito[] = ['2026-11-26', '2026-11-27', '2026-11-29'].flatMap((data) =>
  VERSAO_MOBILIDADE.conteudo.secoes[0]!.itens.map((i) => ({
    planoVersaoId: VERSAO_MOBILIDADE.id,
    secaoUid: VERSAO_MOBILIDADE.conteudo.secoes[0]!.uid,
    itemUid: i.uid,
    data,
    feito: true,
  })),
);

const aceitarLote = (p: { corpo: unknown }) =>
  (p.corpo as { registros: { id: string }[] }).registros.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null }));

export interface EstadoLucas {
  execucoes: Estado<DiaDeTreino[]>;
  concluidas: Estado<SessaoConcluidaDoServidor[]>;
}

/**
 * Rotas do app do aluno com estado em memória: o que o aparelho envia (séries, conclusão, notas) é aceito e a conclusão
 * entra na lista do GET seguinte (o "Bom trabalho" conta o treino de hoje).
 */
export function rotasLucas(): { rotas: RespostasApi; estado: EstadoLucas } {
  const execucoes = estado<DiaDeTreino[]>(structuredClone(HISTORICO_LUCAS));
  const concluidas = estado<SessaoConcluidaDoServidor[]>(structuredClone(CONCLUIDAS_LUCAS));
  const rotas: RespostasApi = {
    'GET /aluno/painel': { corpo: PAINEL_LUCAS },
    'GET /aluno/dieta': { corpo: { dieta: VERSAO_DIETA } },
    'GET /aluno/mobilidade': { corpo: { mobilidade: VERSAO_MOBILIDADE } },
    'GET /aluno/mobilidade/registros': { corpo: MOBILIDADE_FEITA },
    'POST /aluno/mobilidade/registros': (p, route) => json(route, { resultados: aceitarLote(p) }),
    'GET /aluno/pastas': { corpo: PASTAS_LUCAS },
    'GET /aluno/agua': { corpo: AGUA_LUCAS },
    'POST /aluno/agua': (p, route) => json(route, { resultados: aceitarLote(p) }),
    'GET /aluno/execucoes': (_p, route) => json(route, execucoes.valor),
    'POST /aluno/execucoes/lote': (p, route) => json(route, { resultados: aceitarLote(p) }),
    'GET /aluno/sessoes-concluidas': (_p, route) =>
      json(route, { totalConcluidos: concluidas.valor.filter((c) => c.concluida).length, sessoes: concluidas.valor }),
    'POST /aluno/sessoes-concluidas': (p, route) => {
      const lote = (p.corpo as { registros: (SessaoConcluidaDoServidor & { id: string })[] }).registros;
      for (const r of lote) {
        concluidas.valor = [...concluidas.valor.filter((c) => !(c.sessaoUid === r.sessaoUid && c.data === r.data)), r];
      }
      return json(route, { resultados: aceitarLote(p) });
    },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'POST /aluno/notas-de-exercicio': (p, route) => json(route, { resultados: aceitarLote(p) }),
    'GET /aluno/exercicios/demonstracoes': { corpo: [] },
    'GET /aluno/placas': { corpo: [] },
    'GET /aluno/pesos': { corpo: [] },
    'GET /aluno/progresso': { corpo: [] },
    'GET /aluno/avaliacoes-fisicas': { corpo: [] },
    'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
    'GET /aluno/atualizacoes': { corpo: [] },
    'GET /aluno/anamnese': { status: 404, corpo: { status: 404, message: 'Sem anamnese.', codigo: 'NAO_ENCONTRADO', fieldErrors: [] } },
    'GET /aluno/ciclo': { corpo: { ativo: false, duracaoHabitual: null, mostrarFases: false, registros: [] } },
  };
  return { rotas, estado: { execucoes, concluidas } };
}
