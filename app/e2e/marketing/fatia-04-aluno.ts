import { expect, type Page } from '@playwright/test';

import type { ResumoDaGamificacao } from '../../src/api/gamificacaoTipos';
import type {
  AguaRegistrada,
  Atualizacao,
  Carga,
  ConteudoDieta,
  ConteudoQuestionario,
  DiaDeTreino,
  ExercicioPlano,
  ItemDieta,
  MeusDadosResponse,
  PainelAluno,
  PastaDoAluno,
  RegistroEnvio,
  RegistroPeso,
  Serie,
  Sessao,
  SessoesConcluidasResponse,
} from '../../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../../src/dominio/metodologiaPadrao';
import { erroApi, json, type RespostasApi } from '../api-falsa';
import {
  ALUNO_CAMILA,
  ALUNO_LUCAS,
  COR_MARCA_AURORA,
  HOJE_DATA,
  HOJE_ISO_ALUNO,
  MARCA_AURORA,
  prepararAlunoAurora,
} from './seed-base-aurora';
import { salvarCapturaMarketing } from './verificador-marketing';

const PASTA_LUCAS_ID = 'f1000000-0000-4000-8000-000000000101';
const TREINO_PLANO_ID = 't1000000-0000-4000-8000-000000000101';
const TREINO_VERSAO_ID = 't1000000-0000-4000-8000-000000000201';
const DIETA_PLANO_ID = 'd1000000-0000-4000-8000-000000000101';
const DIETA_VERSAO_ID = 'd1000000-0000-4000-8000-000000000201';
const SESSAO_CONCLUIDA_HOJE_ID = 'c1000000-0000-4000-8000-000000000114';

const SESSAO_A_UID = 'sessao-a';
const SESSAO_B_UID = 'sessao-b';
const SESSAO_C_UID = 'sessao-c';
const SESSAO_D_UID = 'sessao-d';

const EX_AGACHAMENTO_UID = 'ex-agachamento';
const EX_SUPINO_UID = 'ex-supino';
const EX_REMADA_UID = 'ex-remada';
const EX_DESENVOLVIMENTO_UID = 'ex-desenvolvimento';
const EX_PUXADA_UID = 'ex-puxada';
const EX_TRICEPS_UID = 'ex-triceps';

const PASTA_CAMILA_ID = 'f1000000-0000-4000-8000-000000000102';
const ATUALIZACAO_CAMILA_ID = 'e1000000-0000-4000-8000-000000000102';
const QUESTIONARIO_VERSAO_ID = 'q1000000-0000-4000-8000-000000000101';

const CARGA_DE_TRABALHO: Carga = { modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null };

function serieTrabalho(uid: string, repsMin: number, repsMax: number, descansoSegundos: number): Serie {
  return {
    uid,
    tipo: 'WORKING',
    repsMin,
    repsMax,
    carga: CARGA_DE_TRABALHO,
    esforco: { rir: 1 },
    descansoSegundos,
  };
}

function exercicioPlano(
  uid: string,
  exercicioId: string,
  nome: string,
  quantidadeSeries: number,
  repsMin: number,
  repsMax: number,
  descansoSegundos: number,
  observacao: string | null = null,
): ExercicioPlano {
  return {
    uid,
    exercicioId,
    nome,
    modalidade: null,
    videoUrl: null,
    observacao,
    progressao: true,
    unidade: 'kg',
    series: Array.from({ length: quantidadeSeries }, (_, i) =>
      serieTrabalho(`${uid}-s${i + 1}`, repsMin, repsMax, descansoSegundos),
    ),
  };
}

const SESSAO_A: Sessao = {
  uid: SESSAO_A_UID,
  nome: 'Full Body — Força e Base',
  diaSemana: 1,
  tipo: 'TREINO',
  frequenciaSemanal: null,
  observacao: 'Manter controle excêntrico em 3 segundos nas séries principais.',
  cardio: null,
  grupos: [],
  exercicios: [
    exercicioPlano(
      EX_AGACHAMENTO_UID,
      'cat-agachamento-livre',
      'Agachamento livre',
      4,
      8,
      10,
      90,
      'Descer controlado com tronco firme e subir em potência.',
    ),
    exercicioPlano(EX_SUPINO_UID, 'cat-supino-reto', 'Supino reto com barra', 4, 8, 10, 90),
    exercicioPlano(EX_REMADA_UID, 'cat-remada-curvada', 'Remada curvada com barra', 4, 8, 10, 90),
    exercicioPlano(EX_DESENVOLVIMENTO_UID, 'cat-desenvolvimento', 'Desenvolvimento com halteres', 3, 8, 10, 75),
    exercicioPlano(EX_PUXADA_UID, 'cat-puxada-frente', 'Puxada frente pronada', 3, 10, 12, 75),
    exercicioPlano(EX_TRICEPS_UID, 'cat-triceps-corda', 'Tríceps corda na polia', 3, 10, 12, 60),
  ],
};

const SESSAO_B: Sessao = {
  uid: SESSAO_B_UID,
  nome: 'Inferiores — Quadríceps',
  diaSemana: 3,
  tipo: 'TREINO',
  frequenciaSemanal: null,
  observacao: null,
  cardio: null,
  grupos: [],
  exercicios: [
    exercicioPlano('ex-leg-press', 'cat-leg-press', 'Leg press 45°', 4, 10, 12, 90),
    exercicioPlano('ex-cadeira-extensora', 'cat-extensora', 'Cadeira extensora', 3, 12, 15, 60),
    exercicioPlano('ex-afundo', 'cat-afundo', 'Afundo com halteres', 3, 10, 12, 75),
    exercicioPlano('ex-panturrilha', 'cat-panturrilha', 'Panturrilha em pé', 4, 12, 15, 60),
  ],
};

const SESSAO_C: Sessao = {
  uid: SESSAO_C_UID,
  nome: 'Costas e Posteriores',
  diaSemana: 5,
  tipo: 'TREINO',
  frequenciaSemanal: null,
  observacao: null,
  cardio: null,
  grupos: [],
  exercicios: [
    exercicioPlano('ex-terra-romeno', 'cat-stiff', 'Levantamento terra romeno', 4, 8, 10, 90),
    exercicioPlano('ex-mesa-flexora', 'cat-mesa-flexora', 'Mesa flexora', 3, 10, 12, 75),
    exercicioPlano('ex-remada-baixa', 'cat-remada-baixa', 'Remada baixa neutra', 4, 10, 12, 75),
    exercicioPlano('ex-rosca-direta', 'cat-rosca-direta', 'Rosca direta com barra', 3, 10, 12, 60),
  ],
};

const SESSAO_D: Sessao = {
  uid: SESSAO_D_UID,
  nome: 'Ombros, Braços e Core',
  diaSemana: 6,
  tipo: 'TREINO',
  frequenciaSemanal: null,
  observacao: null,
  cardio: null,
  grupos: [],
  exercicios: [
    exercicioPlano('ex-elevacao-lateral', 'cat-elevacao-lateral', 'Elevação lateral com halteres', 4, 12, 15, 60),
    exercicioPlano('ex-crucifixo-inverso', 'cat-crucifixo-inverso', 'Crucifixo inverso na máquina', 3, 12, 15, 60),
    exercicioPlano('ex-rosca-martelo', 'cat-rosca-martelo', 'Rosca martelo com halteres', 3, 10, 12, 60),
    exercicioPlano('ex-prancha', 'cat-prancha', 'Prancha isométrica', 3, 45, 60, 45),
  ],
};

const SESSOES_LUCAS: Sessao[] = [SESSAO_A, SESSAO_B, SESSAO_C, SESSAO_D];

function criarPainelLucas(): PainelAluno {
  return {
    atualizacao: null,
    marca: {
      ...MARCA_AURORA,
      corPrimaria: COR_MARCA_AURORA,
      mostrarViaOvertraining: true,
    },
    aluno: { nome: ALUNO_LUCAS.nome },
    treino: {
      planoId: TREINO_PLANO_ID,
      versaoId: TREINO_VERSAO_ID,
      numero: 2,
      titulo: 'Hipertrofia · Ciclo 2',
      inicio: '2026-11-02',
      fim: '2026-12-06',
      publicadoEm: '2026-11-02T11:00:00Z',
      conteudo: {
        metodologia: {
          id: 'metodo-hipertrofia-aurora',
          nome: 'Hipertrofia Progressiva',
          configuracao: CONFIGURACAO_PADRAO,
        },
        objetivo: 'Ganho de massa muscular com progressão linear de cargas',
        orientacoes: 'Respeitar intervalos entre séries e priorizar amplitude completa.',
        sessoes: SESSOES_LUCAS,
      },
    },
    ultimasCargas: {
      'cat-agachamento-livre': { carga: 100, repeticoes: 8, data: '2026-11-23' },
      'cat-supino-reto': { carga: 80, repeticoes: 8, data: '2026-11-23' },
      'cat-remada-curvada': { carga: 65, repeticoes: 10, data: '2026-11-23' },
      'cat-desenvolvimento': { carga: 22, repeticoes: 10, data: '2026-11-23' },
      'cat-puxada-frente': { carga: 60, repeticoes: 10, data: '2026-11-23' },
      'cat-triceps-corda': { carga: 25, repeticoes: 12, data: '2026-11-23' },
    },
    configuracao: { arredondamentoKg: 1, tipoTrabalho: 'WS' },
    geradoEm: HOJE_ISO_ALUNO,
  };
}

function itemDieta(
  uid: string,
  nome: string,
  quantidade: number,
  unidade: ItemDieta['unidade'],
  kcal: number,
  proteina: number,
  carboidrato: number,
  gordura: number,
  fibra: number,
): ItemDieta {
  return {
    uid,
    alimentoId: null,
    nome,
    quantidade,
    unidade,
    kcal,
    proteina,
    carboidrato,
    gordura,
    fibra,
    manual: false,
  };
}

const CONTEUDO_DIETA_LUCAS: ConteudoDieta = {
  objetivo: 'Superávit leve para hipertrofia',
  dataInicio: '2026-11-02',
  profissional: 'Marina Duarte',
  observacoes: 'Priorizar a hidratação distribuída ao longo do dia e manter regularidade nos horários.',
  orientacoes: [
    {
      titulo: 'Hidratação diária',
      texto: 'Manter a ingestão de água distribuída desde o acordar até o início da noite.',
    },
  ],
  suplementacao: [
    {
      uid: 'sup-creatina',
      nome: 'Creatina',
      dose: '5 g',
      horario: 'Após o treino',
      observacao: 'Uso diário contínuo, inclusive nos dias de descanso.',
      link: null,
      cupom: null,
    },
  ],
  ergogenicos: null,
  aguaLitros: 3.2,
  variacoes: [],
  refeicoes: [
    {
      uid: 'ref-cafe',
      nome: 'Café da manhã',
      horario: '07:30',
      observacao: null,
      modoDePreparo: null,
      opcoes: [
        {
          uid: 'ref-cafe-a',
          rotulo: 'Opção A',
          itens: [
            itemDieta('i-pao-1', 'Pão francês', 50, 'g', 150, 4.5, 29.3, 1.5, 1.2),
            itemDieta('i-ovo-1', 'Ovo mexido', 120, 'g', 186, 14.8, 1.4, 13.2, 0.0),
            itemDieta('i-banana-1', 'Banana prata', 90, 'g', 88, 1.2, 23.4, 0.1, 1.8),
          ],
        },
      ],
    },
    {
      uid: 'ref-lanche-manha',
      nome: 'Lanche da manhã',
      horario: '10:30',
      observacao: null,
      modoDePreparo: null,
      opcoes: [
        {
          uid: 'ref-lanche-manha-a',
          rotulo: 'Opção A',
          itens: [
            itemDieta('i-aveia-1', 'Aveia em flocos', 40, 'g', 156, 5.6, 26.6, 3.4, 3.6),
            itemDieta('i-iogurte-1', 'Iogurte natural integral', 170, 'g', 104, 6.8, 7.8, 5.1, 0.0),
          ],
        },
      ],
    },
    {
      uid: 'ref-almoco',
      nome: 'Almoço',
      horario: '13:00',
      observacao: null,
      modoDePreparo: null,
      opcoes: [
        {
          uid: 'ref-almoco-a',
          rotulo: 'Opção A',
          itens: [
            itemDieta('i-arroz-1', 'Arroz branco cozido', 180, 'g', 230, 4.5, 50.6, 0.4, 2.9),
            itemDieta('i-frango-1', 'Peito de frango grelhado', 160, 'g', 254, 51.2, 0.0, 4.0, 0.0),
            itemDieta('i-brocolis-1', 'Brócolis cozido', 100, 'g', 25, 2.1, 4.4, 0.5, 3.4),
            itemDieta('i-azeite-1', 'Azeite de oliva extravirgem', 10, 'ml', 88, 0.0, 0.0, 10.0, 0.0),
          ],
        },
      ],
    },
    {
      uid: 'ref-lanche-tarde',
      nome: 'Lanche da tarde',
      horario: '16:30',
      observacao: null,
      modoDePreparo: null,
      opcoes: [
        {
          uid: 'ref-lanche-tarde-a',
          rotulo: 'Opção A',
          itens: [
            itemDieta('i-pao-2', 'Pão francês', 50, 'g', 150, 4.5, 29.3, 1.5, 1.2),
            itemDieta('i-frango-2', 'Peito de frango grelhado', 100, 'g', 159, 32.0, 0.0, 2.5, 0.0),
            itemDieta('i-banana-2', 'Banana prata', 90, 'g', 88, 1.2, 23.4, 0.1, 1.8),
          ],
        },
      ],
    },
    {
      uid: 'ref-jantar',
      nome: 'Jantar',
      horario: '20:30',
      observacao: null,
      modoDePreparo: null,
      opcoes: [
        {
          uid: 'ref-jantar-a',
          rotulo: 'Opção A',
          itens: [
            itemDieta('i-arroz-2', 'Arroz branco cozido', 150, 'g', 192, 3.8, 42.2, 0.3, 2.4),
            itemDieta('i-frango-3', 'Peito de frango grelhado', 150, 'g', 239, 48.0, 0.0, 3.8, 0.0),
            itemDieta('i-folhas-1', 'Salada de folhas verdes', 80, 'g', 16, 1.1, 2.8, 0.2, 2.1),
          ],
        },
      ],
    },
  ],
};

const DIETA_LUCAS_RESPONSE = {
  dieta: {
    id: DIETA_VERSAO_ID,
    planoId: DIETA_PLANO_ID,
    numero: 2,
    titulo: 'Dieta · Ciclo 2',
    inicio: '2026-11-02',
    fim: '2026-12-06',
    publicadoEm: '2026-11-02T11:15:00Z',
    conteudo: CONTEUDO_DIETA_LUCAS,
  },
};

const PASTAS_LUCAS: PastaDoAluno[] = [
  {
    id: PASTA_LUCAS_ID,
    titulo: 'Ciclo 2 · Novembro',
    inicio: '2026-11-02',
    fim: '2026-12-06',
    concluidaEm: null,
    atual: true,
    temTreino: true,
    temDieta: true,
    temMobilidade: false,
  },
];

const AGUA_LUCAS: AguaRegistrada[] = [
  { data: '2026-11-28', aguaMl: 3000 },
  { data: '2026-11-29', aguaMl: 3250 },
  { data: HOJE_DATA, aguaMl: 2500 },
];

const GAMIFICACAO_LUCAS: ResumoDaGamificacao = {
  ativa: true, rankingAtivo: true, xp: 1280,
  patente: { codigo: 'PRATA', nome: 'Prata', divisao: 2, inicio: 1030, proximo: 1310 },
  seguinte: { codigo: 'PRATA', nome: 'Prata', divisao: 1, inicio: 1310, proximo: 1600 },
  sequencia: { atual: 6, maior: 9, folgas: 1 },
  participaDoRanking: true, podeParticipar: true, avisarEmblemas: true, modo: 'PERMANENTE',
};

const SESSOES_ANTERIORES_LUCAS: SessoesConcluidasResponse['sessoes'] = [
  { id: 'c1000000-0000-4000-8000-000000000101', planoVersaoId: TREINO_VERSAO_ID, sessaoUid: SESSAO_A_UID, data: '2026-11-09', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 3000, comentario: null },
  { id: 'c1000000-0000-4000-8000-000000000102', planoVersaoId: TREINO_VERSAO_ID, sessaoUid: SESSAO_B_UID, data: '2026-11-11', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 2880, comentario: null },
  { id: 'c1000000-0000-4000-8000-000000000103', planoVersaoId: TREINO_VERSAO_ID, sessaoUid: SESSAO_C_UID, data: '2026-11-13', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 3060, comentario: null },
  { id: 'c1000000-0000-4000-8000-000000000104', planoVersaoId: TREINO_VERSAO_ID, sessaoUid: SESSAO_D_UID, data: '2026-11-14', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 2700, comentario: null },
  { id: 'c1000000-0000-4000-8000-000000000105', planoVersaoId: TREINO_VERSAO_ID, sessaoUid: SESSAO_A_UID, data: '2026-11-16', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 3120, comentario: null },
  { id: 'c1000000-0000-4000-8000-000000000106', planoVersaoId: TREINO_VERSAO_ID, sessaoUid: SESSAO_B_UID, data: '2026-11-18', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 2940, comentario: null },
  { id: 'c1000000-0000-4000-8000-000000000107', planoVersaoId: TREINO_VERSAO_ID, sessaoUid: SESSAO_C_UID, data: '2026-11-20', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 3000, comentario: null },
  { id: 'c1000000-0000-4000-8000-000000000108', planoVersaoId: TREINO_VERSAO_ID, sessaoUid: SESSAO_A_UID, data: '2026-11-23', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 3180, comentario: null },
  { id: 'c1000000-0000-4000-8000-000000000109', planoVersaoId: TREINO_VERSAO_ID, sessaoUid: SESSAO_B_UID, data: '2026-11-25', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 2820, comentario: null },
  { id: 'c1000000-0000-4000-8000-000000000110', planoVersaoId: TREINO_VERSAO_ID, sessaoUid: SESSAO_C_UID, data: '2026-11-27', concluida: true, resultado: 'COMPLETA', duracaoSegundos: 3060, comentario: null },
];

const PESOS_LUCAS: RegistroPeso[] = [
  { id: 'p1000000-0000-4000-8000-000000000001', data: '2026-10-12', pesoKg: 79.4, variacao: null, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'p1000000-0000-4000-8000-000000000002', data: '2026-10-19', pesoKg: 79.9, variacao: 0.5, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'p1000000-0000-4000-8000-000000000003', data: '2026-10-26', pesoKg: 80.3, variacao: 0.4, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'p1000000-0000-4000-8000-000000000004', data: '2026-11-02', pesoKg: 80.8, variacao: 0.5, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'p1000000-0000-4000-8000-000000000005', data: '2026-11-09', pesoKg: 81.2, variacao: 0.4, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'p1000000-0000-4000-8000-000000000006', data: '2026-11-16', pesoKg: 81.7, variacao: 0.5, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'p1000000-0000-4000-8000-000000000007', data: '2026-11-23', pesoKg: 82.1, variacao: 0.4, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'p1000000-0000-4000-8000-000000000008', data: '2026-11-30', pesoKg: 82.6, variacao: 0.5, observacao: null, metaDoPeso: 'AUMENTAR' },
];

function serieConcluida(uid: string, carga: number, repeticoes: number) {
  return {
    id: `reg-${uid}`,
    serieUid: uid,
    tipo: 'WORKING',
    trabalho: true,
    carga,
    unidade: 'kg' as const,
    repeticoes,
    concluida: true,
    observacao: null,
  };
}

/**
 * 18 séries concluídas hoje somando exatamente 8.420 kg:
 * - Agachamento livre (4): 100×8 + 100×8 + 95×8 + 95×8 = 3.120 kg
 * - Supino reto com barra (4): 75×8 + 75×8 + 70×8 + 70×8 = 2.320 kg
 * - Remada curvada com barra (4): 60×8 + 60×8 + 55×8 + 55×8 = 1.840 kg
 * - Desenvolvimento com halteres (3): 20×10 + 20×10 + 20×10 = 600 kg
 * - Tríceps corda na polia (3): 18×10 + 18×10 + 18×10 = 540 kg
 */
const EXECUCOES_TREINO_CONCLUIDO_HOJE: DiaDeTreino[] = [
  {
    data: HOJE_DATA,
    sessoes: [
      {
        sessaoUid: SESSAO_A_UID,
        sessao: SESSAO_A.nome,
        planoVersaoId: TREINO_VERSAO_ID,
        exercicios: [
          {
            exercicioUid: EX_AGACHAMENTO_UID,
            exercicioId: 'cat-agachamento-livre',
            nome: 'Agachamento livre',
            series: [
              serieConcluida(`${EX_AGACHAMENTO_UID}-s1`, 100, 8),
              serieConcluida(`${EX_AGACHAMENTO_UID}-s2`, 100, 8),
              serieConcluida(`${EX_AGACHAMENTO_UID}-s3`, 95, 8),
              serieConcluida(`${EX_AGACHAMENTO_UID}-s4`, 95, 8),
            ],
          },
          {
            exercicioUid: EX_SUPINO_UID,
            exercicioId: 'cat-supino-reto',
            nome: 'Supino reto com barra',
            series: [
              serieConcluida(`${EX_SUPINO_UID}-s1`, 75, 8),
              serieConcluida(`${EX_SUPINO_UID}-s2`, 75, 8),
              serieConcluida(`${EX_SUPINO_UID}-s3`, 70, 8),
              serieConcluida(`${EX_SUPINO_UID}-s4`, 70, 8),
            ],
          },
          {
            exercicioUid: EX_REMADA_UID,
            exercicioId: 'cat-remada-curvada',
            nome: 'Remada curvada com barra',
            series: [
              serieConcluida(`${EX_REMADA_UID}-s1`, 60, 8),
              serieConcluida(`${EX_REMADA_UID}-s2`, 60, 8),
              serieConcluida(`${EX_REMADA_UID}-s3`, 55, 8),
              serieConcluida(`${EX_REMADA_UID}-s4`, 55, 8),
            ],
          },
          {
            exercicioUid: EX_DESENVOLVIMENTO_UID,
            exercicioId: 'cat-desenvolvimento',
            nome: 'Desenvolvimento com halteres',
            series: [
              serieConcluida(`${EX_DESENVOLVIMENTO_UID}-s1`, 20, 10),
              serieConcluida(`${EX_DESENVOLVIMENTO_UID}-s2`, 20, 10),
              serieConcluida(`${EX_DESENVOLVIMENTO_UID}-s3`, 20, 10),
            ],
          },
          {
            exercicioUid: EX_TRICEPS_UID,
            exercicioId: 'cat-triceps-corda',
            nome: 'Tríceps corda na polia',
            series: [
              serieConcluida(`${EX_TRICEPS_UID}-s1`, 18, 10),
              serieConcluida(`${EX_TRICEPS_UID}-s2`, 18, 10),
              serieConcluida(`${EX_TRICEPS_UID}-s3`, 18, 10),
            ],
          },
        ],
      },
    ],
  },
];

const MODELO_ATUALIZACAO_CAMILA: ConteudoQuestionario = {
  formato: 2,
  instrucoes: ['Responda com calma pensando na última quinzena para ajustarmos o próximo ciclo.'],
  secoes: [
    {
      uid: 'sec-checkin',
      titulo: 'Acompanhamento da quinzena',
      perguntas: [
        {
          id: 'peso',
          tipo: 'PESO',
          rotulo: 'Peso em jejum',
          obrigatoria: true,
        },
        {
          id: 'sono',
          tipo: 'NOTA',
          rotulo: 'Qualidade do sono',
          obrigatoria: true,
          min: 0,
          max: 10,
          rotuloMin: 'Ruim',
          rotuloMax: 'Ótimo',
        },
        {
          id: 'energia',
          tipo: 'NOTA',
          rotulo: 'Energia nos treinos',
          obrigatoria: true,
          min: 0,
          max: 10,
          rotuloMin: 'Baixa',
          rotuloMax: 'Alta',
        },
        {
          id: 'aderencia',
          tipo: 'ESCOLHA_UNICA',
          rotulo: 'Aderência ao plano alimentar',
          obrigatoria: true,
          opcoes: [
            { id: 'total', rotulo: 'Seguindo 100%' },
            { id: 'alta', rotulo: 'Quase tudo (80–90%)' },
            { id: 'parcial', rotulo: 'Parcial' },
          ],
        },
        {
          id: 'relato',
          tipo: 'TEXTO_LONGO',
          rotulo: 'Como você se sentiu nestas semanas?',
          obrigatoria: false,
        },
      ],
    },
  ],
};

const ATUALIZACAO_CAMILA: Atualizacao = {
  id: ATUALIZACAO_CAMILA_ID,
  pastaId: PASTA_CAMILA_ID,
  alunoId: ALUNO_CAMILA.id,
  nomeAluno: ALUNO_CAMILA.nome,
  dataAtualizacao: HOJE_DATA,
  fase: 'ABERTA',
  diasParaData: 0,
  diasDeAtraso: 0,
  atrasoAte: null,
  atrasoMotivo: null,
  questionarioVersaoNumero: 1,
  questionarioVersaoId: QUESTIONARIO_VERSAO_ID,
  questionarioNome: 'Check-in Quinzenal',
  modelo: MODELO_ATUALIZACAO_CAMILA,
  respostas: null,
  enviadaEm: null,
  feedback: null,
  versao: 1,
  resumo: { diasComTreino: 4, mediaDiasPorSemana: 4, pesoAnterior: 65.4 },
};

function rotasBaseLucas(sobrescrever: RespostasApi = {}): RespostasApi {
  const meusDados: MeusDadosResponse = {
    nome: ALUNO_LUCAS.nome,
    email: ALUNO_LUCAS.email ?? 'lucas.almeida@exemplo.com',
    emailDeAcesso: ALUNO_LUCAS.email,
    telefone: ALUNO_LUCAS.telefone,
    cpf: null,
    endereco: null,
    sexo: 'MASCULINO',
    versao: 1,
  };
  return {
    'GET /aluno/painel': { corpo: criarPainelLucas() },
    'GET /aluno/dieta': { corpo: DIETA_LUCAS_RESPONSE },
    'GET /aluno/mobilidade': erroApi(404, 'Sem mobilidade publicada.', 'NAO_ENCONTRADO'),
    'GET /aluno/pastas': { corpo: PASTAS_LUCAS },
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: false, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto de perfil.', 'NAO_ENCONTRADO'),
    'GET /aluno/meus-dados': { corpo: meusDados },
    'GET /aluno/indicacao': erroApi(404, 'Sem link de inscrição aberto.', 'NAO_ENCONTRADO'),
    'GET /aluno/compromissos': { corpo: [] },
    'GET /aluno/avisos-de-compromisso': { corpo: [] },
    'GET /aluno/agua': { corpo: AGUA_LUCAS },
    'POST /aluno/agua': (p, route) => {
      const lote = (p.corpo as { registros: { id: string }[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/gamificacao': { corpo: GAMIFICACAO_LUCAS },
    'GET /aluno/execucoes': { corpo: [] as DiaDeTreino[] },
    'POST /aluno/execucoes/lote': (p, route) => {
      const lote = (p.corpo as { registros: RegistroEnvio[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/sessoes-concluidas': {
      corpo: {
        totalConcluidos: 12,
        sessoes: SESSOES_ANTERIORES_LUCAS,
      } satisfies SessoesConcluidasResponse,
    },
    'POST /aluno/sessoes-concluidas': (p, route) => {
      const lote = (p.corpo as { registros: { id: string }[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/exercicios/demonstracoes': { corpo: [] },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'POST /aluno/notas-de-exercicio': (p, route) => {
      const lote = (p.corpo as { registros: { id: string }[] }).registros;
      return json(route, { resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });
    },
    'GET /aluno/atualizacao': erroApi(404, 'Sem atualização.', 'NAO_ENCONTRADO'),
    'GET /aluno/atualizacoes': { corpo: [] },
    'GET /aluno/anamnese': erroApi(404, 'Sem anamnese.', 'NAO_ENCONTRADO'),
    'GET /aluno/contratos': { corpo: [] },
    'GET /aluno/financeiro': { corpo: { abertas: [], pagas: [], planoAtual: null, formasDisponiveis: [] } },
    'GET /aluno/vitrine': { corpo: [] },
    'GET /aluno/ciclo': { corpo: { ativo: false, duracaoHabitual: null, mostrarFases: false, registros: [] } },
    'GET /aluno/pesos': { corpo: PESOS_LUCAS },
    'GET /aluno/progresso': { corpo: [] },
    'GET /aluno/avaliacoes-fisicas': { corpo: [] },
    'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
    ...sobrescrever,
  };
}

async function esperarInicioCarregado(page: Page): Promise<void> {
  await expect(page.getByRole('img', { name: 'Consultoria Aurora' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Olá, Lucas.' })).toBeVisible();
  await expect(page.getByText('Full Body — Força e Base')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Começar treino/ })).toBeVisible();
  await expect(page.getByText('Suas pendências')).toHaveCount(0);
}

async function registrarSerieExplicita(
  page: import('@playwright/test').Page,
  n: number,
  carga: string,
  reps: string,
): Promise<void> {
  const campoCarga = page.getByRole('textbox', { name: new RegExp(`^Carga da série ${n}, em `) });
  const campoReps = page.getByRole('textbox', { name: `Repetições da série ${n}`, exact: true });
  await campoCarga.fill(carga);
  await campoReps.fill(reps);
  const ok = page.getByRole('checkbox', { name: new RegExp(`^Marcar série ${n} como feita`) });
  await expect(ok).toBeEnabled();
  await ok.click();
  await expect(ok).toBeChecked();
}

export function registrarCapturasAlunoMobile(test: typeof import('@playwright/test').test): void {
  test('m01 — App do aluno: Início (390 escuro)', async ({ page }) => {
    const api = await prepararAlunoAurora(page, {
      aluno: 'lucas',
      rotasExtras: rotasBaseLucas(),
    });
    await page.goto('/aluno');
    await esperarInicioCarregado(page);
    await expect(page.getByText('Dieta', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/3,2 L/)).toBeVisible();
    await expect(page.getByText('Sua semana')).toBeVisible();
    await expect(page.getByText('Seu elo', { exact: true })).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: 'm01-aluno-inicio-390-escuro.png',
      ordem: 'm01',
      tela: 'Início do aluno',
      rota: '/aluno',
      estado: 'Home saudável com marca Aurora, treino A de hoje, dieta, água, semana e nível',
      api,
    });
  });

  test('m02 — App do aluno: Treino do dia (390 escuro)', async ({ page }) => {
    const api = await prepararAlunoAurora(page, {
      aluno: 'lucas',
      rotasExtras: rotasBaseLucas(),
    });
    await page.goto(`/aluno/sessao/${SESSAO_A_UID}?data=${HOJE_DATA}`);
    await expect(page.getByTestId('resumo-ao-vivo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Começar treino' })).toBeVisible();
    await expect(page.getByText('Agachamento livre')).toBeVisible();
    await expect(page.getByText('Supino reto com barra')).toBeVisible();
    await expect(page.getByText('Remada curvada com barra')).toBeVisible();

    await page.getByRole('button', { name: 'Começar treino' }).evaluate((el) => {
      let pai = el.parentElement;
      while (pai && pai !== document.body) {
        const estilo = getComputedStyle(pai);
        if ((estilo.overflowY === 'auto' || estilo.overflowY === 'scroll') && pai.scrollHeight > pai.clientHeight) {
          const rectEl = el.getBoundingClientRect();
          const rectPai = pai.getBoundingClientRect();
          pai.scrollTop = Math.max(0, pai.scrollTop + (rectEl.top - rectPai.top) - 16);
          return;
        }
        pai = pai.parentElement;
      }
      el.scrollIntoView({ block: 'start', behavior: 'instant' });
    });

    await salvarCapturaMarketing(page, {
      arquivo: 'm02-aluno-treino-do-dia-390-escuro.png',
      ordem: 'm02',
      tela: 'Treino do dia',
      rota: `/aluno/sessao/${SESSAO_A_UID}?data=${HOJE_DATA}`,
      estado: 'Sessão A com resumo ao vivo, botão Começar treino e lista de exercícios com cargas anteriores',
      api,
    });
  });

  test('m03 — App do aluno: Execução do exercício com timer de descanso (390 escuro)', async ({ page }) => {
    const api = await prepararAlunoAurora(page, {
      aluno: 'lucas',
      iniciosDeTreino: {
        [`${TREINO_VERSAO_ID}|${SESSAO_A_UID}|${HOJE_DATA}`]: '2026-11-30T18:00:00-03:00',
      },
      rotasExtras: rotasBaseLucas(),
    });
    await page.goto(`/aluno/sessao/${SESSAO_A_UID}/${EX_AGACHAMENTO_UID}?data=${HOJE_DATA}`);
    await expect(page.getByRole('heading', { name: 'Agachamento livre' })).toBeVisible();

    await registrarSerieExplicita(page, 1, '100', '8');
    await registrarSerieExplicita(page, 2, '105', '8');

    const resumo = page.getByTestId('resumo-ao-vivo');
    await expect(resumo).toContainText('24:15');
    await expect(resumo).toContainText('1.640 kg');
    await expect(resumo).toContainText('2');
    await expect(page.getByRole('timer')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pular descanso' })).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: 'm03-aluno-execucao-390-escuro.png',
      ordem: 'm03',
      tela: 'Execução do exercício',
      rota: `/aluno/sessao/${SESSAO_A_UID}/${EX_AGACHAMENTO_UID}?data=${HOJE_DATA}`,
      estado: '2 séries concluídas (100×8 e 105×8), resumo ao vivo (24:15, 1.640 kg, 2) e BarraDescanso ativa',
      api,
    });
  });

  test('m04 — App do aluno: Nota do exercício (390 escuro)', async ({ page }) => {
    const api = await prepararAlunoAurora(page, {
      aluno: 'lucas',
      iniciosDeTreino: {
        [`${TREINO_VERSAO_ID}|${SESSAO_A_UID}|${HOJE_DATA}`]: '2026-11-30T18:00:00-03:00',
      },
      rotasExtras: rotasBaseLucas(),
    });
    await page.goto(`/aluno/sessao/${SESSAO_A_UID}/${EX_AGACHAMENTO_UID}?data=${HOJE_DATA}`);
    await expect(page.getByRole('heading', { name: 'Agachamento livre' })).toBeVisible();

    await registrarSerieExplicita(page, 1, '100', '8');
    const pular = page.getByRole('button', { name: 'Pular descanso' });
    if (await pular.isVisible()) await pular.click();

    await page.getByRole('button', { name: /^Adicionar nota de / }).click();
    const campoNota = page.getByRole('textbox', { name: 'Adicione uma nota sobre este exercício' });
    await expect(campoNota).toBeVisible();
    await campoNota.fill('Barra bem apoiada no trapézio, descida controlada em 3s e joelhos firmes na subida.');

    await salvarCapturaMarketing(page, {
      arquivo: 'm04-aluno-nota-exercicio-390-escuro.png',
      ordem: 'm04',
      tela: 'Nota do exercício',
      rota: `/aluno/sessao/${SESSAO_A_UID}/${EX_AGACHAMENTO_UID}?data=${HOJE_DATA}`,
      estado: 'Painel de nota aberto e preenchido no Agachamento livre junto com as séries',
      manterFoco: true,
      api,
    });
  });

  test('m05 — App do aluno: Cartão para compartilhar treino concluído (390 escuro)', async ({ page }) => {
    const api = await prepararAlunoAurora(page, {
      aluno: 'lucas',
      rotasExtras: rotasBaseLucas({
        'GET /aluno/execucoes': { corpo: EXECUCOES_TREINO_CONCLUIDO_HOJE },
        'GET /aluno/sessoes-concluidas': {
          corpo: {
            totalConcluidos: 14,
            sessoes: [
              ...SESSOES_ANTERIORES_LUCAS,
              {
                id: SESSAO_CONCLUIDA_HOJE_ID,
                planoVersaoId: TREINO_VERSAO_ID,
                sessaoUid: SESSAO_A_UID,
                data: HOJE_DATA,
                concluida: true,
                resultado: 'COMPLETA',
                duracaoSegundos: 3120,
                comentario: null,
              },
            ],
          } satisfies SessoesConcluidasResponse,
        },
      }),
    });
    await page.goto(`/aluno/sessao/${SESSAO_A_UID}/concluido?data=${HOJE_DATA}`);
    await expect(page.getByRole('heading', { name: 'Mandou bem!' })).toBeVisible();
    await expect(page.getByText('Esse é o seu 14º treino', { exact: true })).toBeVisible();

    const cartao = page.locator('#cartao-do-treino');
    await expect(cartao).toBeVisible();
    await expect(cartao).toHaveAttribute('aria-label', /Consultoria Aurora/);
    await expect(cartao).toHaveAttribute('aria-label', /fundo Cor da marca/);
    await expect(cartao).toHaveAttribute('aria-label', /8\.420 kg/);
    await expect(cartao).toHaveAttribute('aria-label', /18 séries/);

    await cartao.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));

    await salvarCapturaMarketing(page, {
      arquivo: 'm05-aluno-compartilhar-390-escuro.png',
      ordem: 'm05',
      tela: 'Compartilhar treino concluído',
      rota: `/aluno/sessao/${SESSAO_A_UID}/concluido?data=${HOJE_DATA}`,
      estado: 'Cartão do treino, fundo Cor da marca (14º treino, 52 min, 8.420 kg, 18 séries) com ações de compartilhamento',
      api,
    });
  });

  test('m06 — App do aluno: Dieta publicada (390 escuro)', async ({ page }) => {
    const api = await prepararAlunoAurora(page, {
      aluno: 'lucas',
      rotasExtras: rotasBaseLucas(),
    });
    await page.goto('/aluno/dieta');
    await expect(page.getByText('Total do dia', { exact: true })).toBeVisible();
    await expect(page.getByText('Pão francês').first()).toBeVisible();
    await expect(page.getByText('Ovo mexido')).toBeVisible();
    await expect(page.getByText('Banana prata').first()).toBeVisible();
    await expect(page.getByText('Aveia em flocos')).toBeVisible();
    await expect(page.getByText('Arroz branco cozido').first()).toBeVisible();
    await expect(page.getByText('Peito de frango grelhado').first()).toBeVisible();
    await expect(page.getByText('Creatina')).toBeVisible();
    await expect(page.getByText(/Incompleto/i)).toHaveCount(0);

    await page.getByText('Jantar', { exact: true }).evaluate((el) => {
      let pai = el.parentElement;
      while (pai && pai !== document.body) {
        const estilo = getComputedStyle(pai);
        if ((estilo.overflowY === 'auto' || estilo.overflowY === 'scroll') && pai.scrollHeight > pai.clientHeight) {
          const rectEl = el.getBoundingClientRect();
          const rectPai = pai.getBoundingClientRect();
          pai.scrollTop = Math.max(0, pai.scrollTop + (rectEl.top - rectPai.top) - 20);
          return;
        }
        pai = pai.parentElement;
      }
      el.scrollIntoView({ block: 'start', behavior: 'instant' });
    });

    await salvarCapturaMarketing(page, {
      arquivo: 'm06-aluno-dieta-390-escuro.png',
      ordem: 'm06',
      tela: 'Dieta do aluno',
      rota: '/aluno/dieta',
      estado: 'Refeição (Jantar) com alimentos reais e macros + bloco de Suplementação com Creatina (5 g) visíveis juntos',
      api,
    });
  });

  test('m07 — App do aluno: Atualização quinzenal (390 escuro)', async ({ page }) => {
    const meusDadosCamila: MeusDadosResponse = {
      nome: ALUNO_CAMILA.nome,
      email: ALUNO_CAMILA.email ?? 'camila.rocha@exemplo.com',
      emailDeAcesso: ALUNO_CAMILA.email,
      telefone: ALUNO_CAMILA.telefone,
      cpf: null,
      endereco: null,
      sexo: 'FEMININO',
      versao: 1,
    };
    const painelCamila: PainelAluno = {
      ...criarPainelLucas(),
      aluno: { nome: ALUNO_CAMILA.nome },
      atualizacao: ATUALIZACAO_CAMILA,
    };
    const api = await prepararAlunoAurora(page, {
      aluno: 'camila',
      rotasExtras: rotasBaseLucas({
        'GET /aluno/painel': { corpo: painelCamila },
        'GET /aluno/meus-dados': { corpo: meusDadosCamila },
        'GET /aluno/atualizacao': { corpo: ATUALIZACAO_CAMILA },
        'GET /aluno/pastas': {
          corpo: [
            {
              id: PASTA_CAMILA_ID,
              titulo: 'Ciclo 2 · Novembro',
              inicio: '2026-11-16',
              fim: HOJE_DATA,
              concluidaEm: null,
              atual: true,
              temTreino: true,
              temDieta: true,
              temMobilidade: false,
            },
          ] satisfies PastaDoAluno[],
        },
      }),
    });

    await page.goto('/aluno/atualizacao');
    await expect(page.getByText('Acompanhamento da quinzena')).toBeVisible();

    await page.getByRole('textbox', { name: 'Peso em jejum *' }).fill('64,8');
    await page.getByRole('radiogroup', { name: 'Qualidade do sono *' }).getByRole('radio', { name: /^8 de 10/ }).click();
    await page.getByRole('radiogroup', { name: 'Energia nos treinos *' }).getByRole('radio', { name: /^8 de 10/ }).click();
    await page.getByRole('radio', { name: 'Seguindo 100%' }).click();
    await page
      .getByRole('textbox', { name: 'Como você se sentiu nestas semanas?' })
      .fill('Treinos fluindo muito bem, sono regular e excelente disposição ao longo do dia.');

    await page.getByText('Acompanhamento da quinzena').evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));

    await salvarCapturaMarketing(page, {
      arquivo: 'm07-aluno-atualizacao-390-escuro.png',
      ordem: 'm07',
      tela: 'Atualização quinzenal',
      rota: '/aluno/atualizacao',
      estado: 'Formulário da Camila Rocha (fase ABERTA) preenchido sem erros de validação',
      api,
    });
  });

  test('m08 — App do aluno: Evolução de peso no Histórico (390 escuro)', async ({ page }) => {
    const api = await prepararAlunoAurora(page, {
      aluno: 'lucas',
      rotasExtras: rotasBaseLucas({
        'GET /aluno/pesos': { corpo: PESOS_LUCAS },
      }),
    });
    await page.goto('/aluno/historico');
    const tituloPeso = page.getByRole('heading', { name: 'Peso', exact: true });
    await expect(tituloPeso).toBeVisible();

    const abaGrafico = page.getByRole('tab', { name: 'Gráfico', exact: true });
    await expect(abaGrafico).toBeVisible();
    await abaGrafico.click();
    await expect(abaGrafico).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('82,6 kg').first()).toBeVisible();

    await tituloPeso.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));

    await salvarCapturaMarketing(page, {
      arquivo: 'm08-aluno-evolucao-peso-390-escuro.png',
      ordem: 'm08',
      tela: 'Evolução de peso no Histórico',
      rota: '/aluno/historico',
      estado: 'Cartão Peso do Lucas Almeida na aba Gráfico com 8 registros semanais (79,4 kg → 82,6 kg, meta GANHAR)',
      api,
    });
  });
}
