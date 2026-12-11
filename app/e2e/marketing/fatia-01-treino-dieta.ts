import { expect, type Page } from '@playwright/test';

import type {
  Alimento,
  AlunoDetalhe,
  Carga,
  ConteudoDieta,
  ConteudoMobilidadeApi,
  ConteudoTreino,
  Esforco,
  Exercicio,
  ExercicioPlano,
  FatoresDoAlimento,
  ItemDieta,
  PlanoDetalhe,
  PlanoResumo,
  Refeicao,
  Serie,
  Sessao,
  Tecnica,
  VersaoDetalhe,
} from '../../src/api/tipos';
import { CONFIGURACAO_PADRAO } from '../../src/dominio/metodologiaPadrao';
import { erroApi, json, type PedidoFalso, type RespostasApi } from '../api-falsa';
import {
  ALUNO_LUCAS,
  ALUNOS_AURORA,
  COR_MARCA_AURORA,
  HOJE_DATA,
  MARCA_AURORA,
  TREINADORA_AURORA,
  prepararTreinadoraAurora,
} from './seed-base-aurora';
import { salvarCapturaMarketing } from './verificador-marketing';

export const PLANO_TREINO_ID = 'b1000000-0000-4000-8000-000000000001';
export const PLANO_DIETA_ID = 'b1000000-0000-4000-8000-000000000002';
export const PLANO_MOBILIDADE_ID = 'b1000000-0000-4000-8000-000000000003';
export const METODOLOGIA_AURORA_ID = 'b1000000-0000-4000-8000-000000000010';
const VIDEO_YOUTUBE = 'https://youtu.be/aclHkVaku9U';
const PUBLICADO_EM = '2026-11-24T10:15:00-03:00';
const INICIO_CICLO = '2026-11-02';
const FIM_CICLO = '2026-12-27';

// Referências explícitas para garantir consistência com o pacote base Aurora.
void ALUNOS_AURORA;
void COR_MARCA_AURORA;
void HOJE_DATA;
void MARCA_AURORA;

export const ALUNO_LUCAS_DETALHE: AlunoDetalhe = {
  id: ALUNO_LUCAS.id,
  nome: ALUNO_LUCAS.nome,
  email: ALUNO_LUCAS.email,
  telefone: ALUNO_LUCAS.telefone,
  objetivo: ALUNO_LUCAS.objetivo,
  observacoes: null,
  ativo: true,
  temAcesso: true,
  conviteExpiraEm: null,
  versao: 2,
  diasAtualizacao: 14,
  responsavelId: TREINADORA_AURORA.id,
  questionarioId: null,
  anonimizado: false,
  emailDeAcesso: ALUNO_LUCAS.email,
  aguardandoPrimeiroAcesso: false,
  sexo: 'MASCULINO',
  tags: [],
  planosAtivos: { incluiTreino: true, incluiDieta: true },
};

// ---- Biblioteca de exercícios ----

const idEx = (n: number) => `e1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

interface DefinicaoExercicio {
  id: string;
  nome: string;
  grupoMuscular: string;
  equipamento: string;
  modalidade: Exercicio['modalidade'];
  cadencia: string;
  observacao: string;
}

const DEFINICOES_EXERCICIOS: readonly DefinicaoExercicio[] = [
  // Sessão A — Membros Superiores (Força e Hipertrofia)
  {
    id: idEx(1),
    nome: 'Supino reto com barra',
    grupoMuscular: 'Peito',
    equipamento: 'Barra',
    modalidade: 'LIVRE',
    cadencia: '3-1-1-0',
    observacao: 'Manter escápulas retraídas e pés firmes no chão; controlar a descida até tocar o esterno.',
  },
  {
    id: idEx(2),
    nome: 'Remada curvada com barra',
    grupoMuscular: 'Costas',
    equipamento: 'Barra',
    modalidade: 'LIVRE',
    cadencia: '2-1-1-1',
    observacao: 'Tronco estável próximo de 45°, puxar a barra em direção ao umbigo fechando as escápulas.',
  },
  {
    id: idEx(3),
    nome: 'Desenvolvimento com halteres',
    grupoMuscular: 'Ombros',
    equipamento: 'Halteres',
    modalidade: 'LIVRE',
    cadencia: '3-0-1-0',
    observacao: 'Cotovelos levemente à frente do tronco, sem hiperestender a lombar no topo do movimento.',
  },
  {
    id: idEx(4),
    nome: 'Puxada frontal aberta',
    grupoMuscular: 'Costas',
    equipamento: 'Polia',
    modalidade: 'MAQUINA',
    cadencia: '2-1-1-1',
    observacao: 'Iniciar o movimento deprimindo os ombros e conduzir os cotovelos para baixo até a linha do peito.',
  },
  {
    id: idEx(5),
    nome: 'Paralelas',
    grupoMuscular: 'Tríceps',
    equipamento: 'Barras paralelas',
    modalidade: 'PESO_CORPORAL',
    cadencia: '3-1-1-0',
    observacao: 'Tronco ligeiramente inclinado à frente, descer até os cotovelos formarem 90° sem perder o controle.',
  },
  {
    id: idEx(6),
    nome: 'Rosca direta com barra',
    grupoMuscular: 'Bíceps',
    equipamento: 'Barra W',
    modalidade: 'LIVRE',
    cadencia: '3-0-1-1',
    observacao: 'Cotovelos junto ao tronco durante toda a repetição, evitando balanço do quadril.',
  },
  // Sessão B — Membros Inferiores (Base)
  {
    id: idEx(7),
    nome: 'Agachamento livre',
    grupoMuscular: 'Quadríceps',
    equipamento: 'Barra',
    modalidade: 'LIVRE',
    cadencia: '3-1-1-0',
    observacao: 'Joelho acompanhando a linha da ponta dos pés, profundidade abaixo da paralela com tronco firme.',
  },
  {
    id: idEx(8),
    nome: 'Stiff com barra',
    grupoMuscular: 'Posteriores',
    equipamento: 'Barra',
    modalidade: 'LIVRE',
    cadencia: '3-1-1-0',
    observacao: 'Barra rente às coxas, empurrar o quadril para trás mantendo a coluna neutra.',
  },
  {
    id: idEx(9),
    nome: 'Leg press 45°',
    grupoMuscular: 'Quadríceps',
    equipamento: 'Máquina',
    modalidade: 'MAQUINA',
    cadencia: '3-1-1-0',
    observacao: 'Controlar a fase excêntrica sem tirar o sacro do encosto e sem travar os joelhos no topo.',
  },
  {
    id: idEx(10),
    nome: 'Elevação pélvica com barra',
    grupoMuscular: 'Glúteos',
    equipamento: 'Barra',
    modalidade: 'LIVRE',
    cadencia: '2-1-1-2',
    observacao: 'Pausa de 2 segundos na extensão máxima com contração ativa de glúteos e queixo recolhido.',
  },
  {
    id: idEx(11),
    nome: 'Mesa flexora',
    grupoMuscular: 'Posteriores',
    equipamento: 'Máquina',
    modalidade: 'MAQUINA',
    cadencia: '3-0-1-1',
    observacao: 'Manter o quadril apoiado no banco durante toda a flexão de joelhos.',
  },
  {
    id: idEx(12),
    nome: 'Panturrilha em pé',
    grupoMuscular: 'Panturrilhas',
    equipamento: 'Máquina',
    modalidade: 'MAQUINA',
    cadencia: '2-2-1-1',
    observacao: 'Alongamento completo na base por 2 segundos e pico de contração controlado no topo.',
  },
  // Sessão C — Membros Superiores (Volume e Controle)
  {
    id: idEx(13),
    nome: 'Supino inclinado com halteres',
    grupoMuscular: 'Peito',
    equipamento: 'Halteres',
    modalidade: 'LIVRE',
    cadencia: '3-1-1-0',
    observacao: 'Banco a 30°, amplitude confortável sem perder a estabilidade escapular.',
  },
  {
    id: idEx(14),
    nome: 'Remada baixa na polia',
    grupoMuscular: 'Costas',
    equipamento: 'Polia',
    modalidade: 'MAQUINA',
    cadencia: '2-1-1-1',
    observacao: 'Puxar o triângulo até a região abdominal mantendo o peito aberto.',
  },
  {
    id: idEx(15),
    nome: 'Elevação lateral com halteres',
    grupoMuscular: 'Ombros',
    equipamento: 'Halteres',
    modalidade: 'LIVRE',
    cadencia: '2-0-1-1',
    observacao: 'Elevar até a linha dos ombros no plano escapular, com controle na descida.',
  },
  {
    id: idEx(16),
    nome: 'Tríceps corda na polia',
    grupoMuscular: 'Tríceps',
    equipamento: 'Polia',
    modalidade: 'MAQUINA',
    cadencia: '2-0-1-1',
    observacao: 'Estender completamente os cotovelos afastando as pontas da corda no final.',
  },
  {
    id: idEx(17),
    nome: 'Rosca martelo com halteres',
    grupoMuscular: 'Bíceps',
    equipamento: 'Halteres',
    modalidade: 'LIVRE',
    cadencia: '2-0-1-1',
    observacao: 'Pegada neutra estável, sem girar o punho durante a subida.',
  },
  // Sessão D — Membros Inferiores (Posterior e Glúteos)
  {
    id: idEx(18),
    nome: 'Levantamento terra romeno',
    grupoMuscular: 'Posteriores',
    equipamento: 'Barra',
    modalidade: 'LIVRE',
    cadencia: '3-1-1-0',
    observacao: 'Joelhos semiflexionados fixos e foco no alongamento dos posteriores de coxa.',
  },
  {
    id: idEx(19),
    nome: 'Afundo com halteres',
    grupoMuscular: 'Quadríceps',
    equipamento: 'Halteres',
    modalidade: 'LIVRE',
    cadencia: '3-0-1-0',
    observacao: 'Passada firme com tronco ligeiramente inclinado e empurrão pelo meio do pé dianteiro.',
  },
  {
    id: idEx(20),
    nome: 'Cadeira extensora',
    grupoMuscular: 'Quadríceps',
    equipamento: 'Máquina',
    modalidade: 'MAQUINA',
    cadencia: '2-0-1-1',
    observacao: 'Segurar 1 segundo na extensão completa antes de iniciar a descida controlada.',
  },
  {
    id: idEx(21),
    nome: 'Cadeira flexora',
    grupoMuscular: 'Posteriores',
    equipamento: 'Máquina',
    modalidade: 'MAQUINA',
    cadencia: '2-1-1-1',
    observacao: 'Ajustar o apoio da coxa firme para evitar compensação lombar.',
  },
  {
    id: idEx(22),
    nome: 'Panturrilha sentado',
    grupoMuscular: 'Panturrilhas',
    equipamento: 'Máquina',
    modalidade: 'MAQUINA',
    cadencia: '2-2-1-1',
    observacao: 'Amplitude completa com pausa no alongamento para eliminar efeito rebote.',
  },
];

export const BIBLIOTECA_EXERCICIOS: Exercicio[] = DEFINICOES_EXERCICIOS.map((d) => ({
  id: d.id,
  nome: d.nome,
  grupoMuscular: d.grupoMuscular,
  equipamento: d.equipamento,
  modalidade: d.modalidade,
  videoUrl: VIDEO_YOUTUBE,
  observacoes: d.observacao,
  origem: 'PROPRIO',
  imagens: [],
  imagemPropriaEm: null,
}));

const POR_NOME_EX = new Map(DEFINICOES_EXERCICIOS.map((d) => [d.nome, d]));

const cargaTrabalho = (): Carga => ({ modo: 'CARGA_TRABALHO', percentualMin: null, percentualMax: null });
const cargaPercentual = (min: number, max: number | null = null): Carga => ({
  modo: 'PERCENTUAL_WS',
  percentualMin: min,
  percentualMax: max,
});
const esforcoRir = (rir: number): Esforco => ({ rir, rpe: null });

export function criarSerie(uid: string, extra: Partial<Serie> = {}): Serie {
  return {
    uid,
    tipo: 'WORKING',
    repsMin: 6,
    repsMax: 8,
    amrap: null,
    carga: cargaTrabalho(),
    esforco: esforcoRir(1),
    descansoSegundos: 150,
    tecnica: null,
    cardio: null,
    alvoExtra: null,
    ...extra,
  };
}

export function criarExercicio(uid: string, nome: string, series: Serie[]): ExercicioPlano {
  const d = POR_NOME_EX.get(nome);
  if (!d) throw new Error(`Exercício ausente na biblioteca Aurora: ${nome}`);
  return {
    uid,
    exercicioId: d.id,
    nome: d.nome,
    modalidade: d.modalidade,
    equipamento: d.equipamento,
    videoUrl: VIDEO_YOUTUBE,
    observacao: d.observacao,
    cadencia: d.cadencia,
    isometriaSegundos: null,
    progressao: true,
    unidade: 'kg',
    grupoUid: null,
    series,
  };
}

const TECNICA_REST_PAUSE: Tecnica = {
  tipo: 'REST_PAUSE',
  pausaSegundos: 20,
  pausaRespiracoes: null,
  pausas: 1,
  blocos: null,
  quedas: null,
  reducaoPercentual: null,
  repsPorQueda: null,
  miniSeries: null,
  repsPorMiniSerie: null,
  repsParciais: null,
  regiao: null,
  repsAssistidas: null,
  cargasDosBlocos: null,
  retomadas: null,
};

export function criarConteudoTreino(): ConteudoTreino {
  const sessaoA: Sessao = {
    uid: 'sessao-a',
    nome: 'Membros Superiores — Força e Hipertrofia',
    diaSemana: 1,
    tipo: 'TREINO',
    frequenciaSemanal: null,
    observacao: 'Priorizar estabilidade escapular e progressão de carga nas séries de trabalho.',
    cardio: null,
    grupos: [],
    exercicios: [
      criarExercicio('ex-a1', 'Supino reto com barra', [
        criarSerie('s-a1-1', { tipo: 'WARM_UP', repsMin: 12, repsMax: 15, carga: null, esforco: null, descansoSegundos: 60 }),
        criarSerie('s-a1-2', { tipo: 'FEEDER', repsMin: 3, repsMax: 5, carga: cargaPercentual(70), esforco: null, descansoSegundos: 90 }),
        criarSerie('s-a1-3', { tipo: 'FEEDER', repsMin: 3, repsMax: 5, carga: cargaPercentual(85, 90), esforco: null, descansoSegundos: 90 }),
        criarSerie('s-a1-4', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 180 }),
        criarSerie('s-a1-5', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 180 }),
        criarSerie('s-a1-6', {
          tipo: 'WORKING',
          repsMin: 8,
          repsMax: 10,
          carga: cargaPercentual(80, 85),
          esforco: esforcoRir(1),
          tecnica: TECNICA_REST_PAUSE,
          descansoSegundos: 150,
          alvoExtra: 'Manter a cadência controlada na descida e retomar com a mesma técnica após 20 s.',
        }),
        criarSerie('s-a1-7', { tipo: 'BACK_OFF', repsMin: 8, repsMax: 10, carga: cargaPercentual(85), esforco: esforcoRir(1), descansoSegundos: 120 }),
      ]),
      criarExercicio('ex-a2', 'Remada curvada com barra', [
        criarSerie('s-a2-1', { tipo: 'FEEDER', repsMin: 5, repsMax: 5, carga: cargaPercentual(75), esforco: null, descansoSegundos: 90 }),
        criarSerie('s-a2-2', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 150 }),
        criarSerie('s-a2-3', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 150 }),
        criarSerie('s-a2-4', { tipo: 'BACK_OFF', repsMin: 8, repsMax: 10, carga: cargaPercentual(85), esforco: esforcoRir(1), descansoSegundos: 120 }),
      ]),
      criarExercicio('ex-a3', 'Desenvolvimento com halteres', [
        criarSerie('s-a3-1', { tipo: 'FEEDER', repsMin: 5, repsMax: 5, carga: cargaPercentual(75), esforco: null, descansoSegundos: 90 }),
        criarSerie('s-a3-2', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-a3-3', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-a3-4', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
      ]),
      criarExercicio('ex-a4', 'Puxada frontal aberta', [
        criarSerie('s-a4-1', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-a4-2', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-a4-3', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
      ]),
      criarExercicio('ex-a5', 'Paralelas', [
        criarSerie('s-a5-1', { tipo: 'WORKING', repsMin: 8, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-a5-2', { tipo: 'WORKING', repsMin: 8, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-a5-3', { tipo: 'WORKING', repsMin: 8, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
      ]),
      criarExercicio('ex-a6', 'Rosca direta com barra', [
        criarSerie('s-a6-1', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-a6-2', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-a6-3', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
      ]),
    ],
  };

  const sessaoB: Sessao = {
    uid: 'sessao-b',
    nome: 'Membros Inferiores — Base',
    diaSemana: 2,
    tipo: 'TREINO',
    frequenciaSemanal: null,
    observacao: 'Executar a rotina de mobilidade de quadril e tornozelos antes do agachamento.',
    cardio: null,
    grupos: [],
    exercicios: [
      // Exatamente os 4 tipos em sequência (WARM_UP, FEEDER, WORKING, BACK_OFF) para a captura 02.
      criarExercicio('ex-b1', 'Agachamento livre', [
        criarSerie('s-b1-1', { tipo: 'WARM_UP', repsMin: 12, repsMax: 15, carga: null, esforco: null, descansoSegundos: 60 }),
        criarSerie('s-b1-2', { tipo: 'FEEDER', repsMin: 3, repsMax: 5, carga: cargaPercentual(70), esforco: null, descansoSegundos: 90 }),
        criarSerie('s-b1-3', { tipo: 'FEEDER', repsMin: 3, repsMax: 5, carga: cargaPercentual(85), esforco: null, descansoSegundos: 90 }),
        criarSerie('s-b1-4', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 180 }),
        criarSerie('s-b1-5', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 180 }),
        criarSerie('s-b1-6', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 180 }),
        criarSerie('s-b1-7', { tipo: 'BACK_OFF', repsMin: 8, repsMax: 10, carga: cargaPercentual(85), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-b1-8', { tipo: 'BACK_OFF', repsMin: 8, repsMax: 10, carga: cargaPercentual(85), esforco: esforcoRir(1), descansoSegundos: 120 }),
      ]),
      criarExercicio('ex-b2', 'Stiff com barra', [
        criarSerie('s-b2-1', { tipo: 'FEEDER', repsMin: 5, repsMax: 5, carga: cargaPercentual(75), esforco: null, descansoSegundos: 90 }),
        criarSerie('s-b2-2', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 150 }),
        criarSerie('s-b2-3', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 150 }),
        criarSerie('s-b2-4', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 150 }),
      ]),
      criarExercicio('ex-b3', 'Leg press 45°', [
        criarSerie('s-b3-1', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-b3-2', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-b3-3', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
      ]),
      criarExercicio('ex-b4', 'Elevação pélvica com barra', [
        criarSerie('s-b4-1', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-b4-2', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-b4-3', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
      ]),
      criarExercicio('ex-b5', 'Mesa flexora', [
        criarSerie('s-b5-1', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-b5-2', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-b5-3', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
      ]),
      criarExercicio('ex-b6', 'Panturrilha em pé', [
        criarSerie('s-b6-1', { tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 75 }),
        criarSerie('s-b6-2', { tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 75 }),
        criarSerie('s-b6-3', { tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 75 }),
      ]),
    ],
  };

  const descansoQuarta: Sessao = {
    uid: 'sessao-desc-1',
    nome: 'Descanso ativo — Caminhada e mobilidade',
    diaSemana: 3,
    tipo: 'DESCANSO_ATIVO',
    frequenciaSemanal: null,
    observacao: '30 minutos de caminhada leve em ritmo confortável e rotina completa de mobilidade.',
    cardio: null,
    grupos: [],
    exercicios: [],
  };

  const sessaoC: Sessao = {
    uid: 'sessao-c',
    nome: 'Membros Superiores — Volume e Controle',
    diaSemana: 4,
    tipo: 'TREINO',
    frequenciaSemanal: null,
    observacao: 'Foco em amplitude completa e controle excêntrico em todas as séries.',
    cardio: null,
    grupos: [],
    exercicios: [
      criarExercicio('ex-c1', 'Supino inclinado com halteres', [
        criarSerie('s-c1-1', { tipo: 'FEEDER', repsMin: 5, repsMax: 5, carga: cargaPercentual(75), esforco: null, descansoSegundos: 90 }),
        criarSerie('s-c1-2', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 150 }),
        criarSerie('s-c1-3', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 150 }),
        criarSerie('s-c1-4', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 150 }),
      ]),
      criarExercicio('ex-c2', 'Remada baixa na polia', [
        criarSerie('s-c2-1', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-c2-2', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-c2-3', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
      ]),
      criarExercicio('ex-c3', 'Elevação lateral com halteres', [
        criarSerie('s-c3-1', { tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 75 }),
        criarSerie('s-c3-2', { tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 75 }),
        criarSerie('s-c3-3', { tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 75 }),
      ]),
      criarExercicio('ex-c4', 'Tríceps corda na polia', [
        criarSerie('s-c4-1', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-c4-2', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-c4-3', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
      ]),
      criarExercicio('ex-c5', 'Rosca martelo com halteres', [
        criarSerie('s-c5-1', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-c5-2', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-c5-3', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
      ]),
    ],
  };

  const sessaoD: Sessao = {
    uid: 'sessao-d',
    nome: 'Membros Inferiores — Posterior e Glúteos',
    diaSemana: 5,
    tipo: 'TREINO',
    frequenciaSemanal: null,
    observacao: 'Ênfase em cadeia posterior e controle unilateral.',
    cardio: null,
    grupos: [],
    exercicios: [
      criarExercicio('ex-d1', 'Levantamento terra romeno', [
        criarSerie('s-d1-1', { tipo: 'FEEDER', repsMin: 5, repsMax: 5, carga: cargaPercentual(75), esforco: null, descansoSegundos: 90 }),
        criarSerie('s-d1-2', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 180 }),
        criarSerie('s-d1-3', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 180 }),
        criarSerie('s-d1-4', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 180 }),
      ]),
      criarExercicio('ex-d2', 'Afundo com halteres', [
        criarSerie('s-d2-1', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-d2-2', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
        criarSerie('s-d2-3', { tipo: 'WORKING', repsMin: 8, repsMax: 10, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 120 }),
      ]),
      criarExercicio('ex-d3', 'Cadeira extensora', [
        criarSerie('s-d3-1', { tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-d3-2', { tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-d3-3', { tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
      ]),
      criarExercicio('ex-d4', 'Cadeira flexora', [
        criarSerie('s-d4-1', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-d4-2', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
        criarSerie('s-d4-3', { tipo: 'WORKING', repsMin: 10, repsMax: 12, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 90 }),
      ]),
      criarExercicio('ex-d5', 'Panturrilha sentado', [
        criarSerie('s-d5-1', { tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 75 }),
        criarSerie('s-d5-2', { tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 75 }),
        criarSerie('s-d5-3', { tipo: 'WORKING', repsMin: 12, repsMax: 15, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 75 }),
      ]),
    ],
  };

  const descansoSabado: Sessao = {
    uid: 'sessao-desc-2',
    nome: 'Cardio leve e mobilidade',
    diaSemana: 6,
    tipo: 'DESCANSO_ATIVO',
    frequenciaSemanal: null,
    observacao: '25 minutos de bicicleta ergométrica em baixa intensidade.',
    cardio: null,
    grupos: [],
    exercicios: [],
  };

  const descansoDomingo: Sessao = {
    uid: 'sessao-desc-3',
    nome: 'Descanso total',
    diaSemana: 7,
    tipo: 'DESCANSO',
    frequenciaSemanal: null,
    observacao: 'Recuperação completa, sono adequado e hidratação conforme plano alimentar.',
    cardio: null,
    grupos: [],
    exercicios: [],
  };

  return {
    metodologia: {
      id: METODOLOGIA_AURORA_ID,
      nome: 'Metodologia Aurora',
      configuracao: {
        ...CONFIGURACAO_PADRAO,
        instrucoesTreino:
          'Progressão de carga: quando completar o teto das repetições com boa técnica, aumente a carga na semana seguinte.\nDescanso: respeite o intervalo prescrito entre as séries de trabalho.',
        rodapePdf: 'Consultoria Aurora · Planejamento individualizado',
      },
    },
    objetivo: 'Hipertrofia e recomposição corporal — Ciclo 4 dias',
    orientacoes: 'Registrar cargas e repetições em todas as sessões e respeitar a cadência indicada.',
    sessoes: [sessaoA, sessaoB, descansoQuarta, sessaoC, sessaoD, descansoSabado, descansoDomingo],
  };
}

export const CONTEUDO_TREINO = criarConteudoTreino();

export const PLANO_TREINO_RESUMO: PlanoResumo = {
  id: PLANO_TREINO_ID,
  alunoId: ALUNO_LUCAS.id,
  pastaId: null,
  titulo: 'Ciclo 04 — Hipertrofia Superior/Inferior',
  inicio: INICIO_CICLO,
  fim: FIM_CICLO,
  ativo: true,
  versaoPublicada: 2,
  versaoLiberada: 2,
  publicadoEm: PUBLICADO_EM,
  rascunhoAlteradoDepoisDePublicar: false,
  versao: 4,
};

export const PLANO_TREINO_DETALHE: PlanoDetalhe<ConteudoTreino> = {
  plano: PLANO_TREINO_RESUMO,
  rascunho: CONTEUDO_TREINO,
  versoes: [
    { id: 'v1000000-0000-4000-8000-000000000001', numero: 1, publicadoEm: '2026-11-02T09:00:00-03:00' },
    { id: 'v1000000-0000-4000-8000-000000000002', numero: 2, publicadoEm: PUBLICADO_EM },
  ],
};

export const VERSAO_TREINO_V2: VersaoDetalhe<ConteudoTreino> = {
  id: 'v1000000-0000-4000-8000-000000000002',
  planoId: PLANO_TREINO_ID,
  numero: 2,
  titulo: PLANO_TREINO_RESUMO.titulo,
  inicio: INICIO_CICLO,
  fim: FIM_CICLO,
  publicadoEm: PUBLICADO_EM,
  conteudo: CONTEUDO_TREINO,
};

// ---- Biblioteca de alimentos e dieta ----

const idAl = (n: number) => `f1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export function criarAlimento(
  n: number,
  nome: string,
  kcal: number,
  proteina: number,
  carboidrato: number,
  gordura: number,
  fibra: number,
  grupo: string,
  fatorCorrecao: number | null,
  fatorCoccao: number | null,
): Alimento {
  return {
    id: idAl(n),
    nome,
    baseQuantidade: 100,
    baseUnidade: 'g',
    kcal,
    proteina,
    carboidrato,
    gordura,
    fibra,
    gramasPorUnidade: null,
    fonte: 'TACO',
    origem: 'CATALOGO',
    fatorCorrecao,
    fatorCoccao,
    grupo,
  };
}

const ALIMENTO_ARROZ = criarAlimento(1, 'Arroz branco cozido', 128, 2.5, 28.1, 0.2, 1.6, 'Cereais e leguminosas', null, 2.5);
const ALIMENTO_FRANGO = criarAlimento(2, 'Peito de frango grelhado', 159, 32.0, 0, 2.5, 0, 'Carnes e ovos', 1.05, 0.75);
const ALIMENTO_OVO = criarAlimento(3, 'Ovo de galinha mexido', 149, 10.8, 1.2, 11.1, 0, 'Carnes e ovos', 1.12, 0.95);
const ALIMENTO_PAO = criarAlimento(4, 'Pão francês', 300, 8.0, 58.6, 3.1, 2.3, 'Pães e cereais', null, null);
const ALIMENTO_BANANA = criarAlimento(5, 'Banana prata', 98, 1.3, 26.0, 0.1, 2.0, 'Frutas', 1.45, null);
const ALIMENTO_AVEIA = criarAlimento(6, 'Aveia em flocos', 394, 13.9, 66.6, 8.5, 9.1, 'Pães e cereais', null, null);
const ALIMENTO_FEIJAO = criarAlimento(7, 'Feijão carioca cozido', 76, 4.8, 13.6, 0.5, 8.5, 'Cereais e leguminosas', null, 2.2);
const ALIMENTO_AZEITE = criarAlimento(8, 'Azeite de oliva extravirgem', 884, 0, 0, 100, 0, 'Óleos e oleaginosas', null, null);
const ALIMENTO_BATATA = criarAlimento(9, 'Batata inglesa assada', 86, 1.9, 20.1, 0.1, 1.8, 'Cereais e leguminosas', 1.15, 0.85);
const ALIMENTO_PATINHO = criarAlimento(10, 'Patinho bovino grelhado', 219, 35.9, 0, 7.3, 0, 'Carnes e ovos', 1.08, 0.72);
const ALIMENTO_BROCOLIS = criarAlimento(11, 'Brócolis cozido', 25, 2.1, 4.4, 0.5, 3.4, 'Hortaliças', 1.4, 0.9);
const ALIMENTO_IOGURTE = criarAlimento(12, 'Iogurte natural integral', 61, 3.5, 4.7, 3.3, 0, 'Laticínios', null, null);
const ALIMENTO_PASTA_AMENDOIM = criarAlimento(13, 'Pasta de amendoim', 588, 25.0, 20.0, 50.0, 6.0, 'Óleos e oleaginosas', null, null);

export const BIBLIOTECA_ALIMENTOS: Alimento[] = [
  ALIMENTO_ARROZ,
  ALIMENTO_FRANGO,
  ALIMENTO_OVO,
  ALIMENTO_PAO,
  ALIMENTO_BANANA,
  ALIMENTO_AVEIA,
  ALIMENTO_FEIJAO,
  ALIMENTO_AZEITE,
  ALIMENTO_BATATA,
  ALIMENTO_PATINHO,
  ALIMENTO_BROCOLIS,
  ALIMENTO_IOGURTE,
  ALIMENTO_PASTA_AMENDOIM,
];

export const BIBLIOTECA_SUPLEMENTOS: Alimento[] = [
  {
    id: idAl(101),
    nome: 'Creatina monohidratada',
    tipo: 'SUPLEMENTO',
    baseQuantidade: 5,
    baseUnidade: 'g',
    kcal: null,
    proteina: null,
    carboidrato: null,
    gordura: null,
    fibra: null,
    gramasPorUnidade: null,
    fonte: null,
    origem: 'MANUAL',
    fatorCorrecao: null,
    fatorCoccao: null,
    grupo: null,
    marca: 'Aurora Nutrição',
    porcao: '5 g (1 dosador)',
    link: null,
    cupom: null,
    sabores: ['Sem sabor'],
    porcoesPorEmbalagem: '60 porções',
  },
];

export const FATORES_ALIMENTOS: FatoresDoAlimento[] = BIBLIOTECA_ALIMENTOS.map((a) => ({
  alimentoId: a.id,
  fatorCorrecao: a.fatorCorrecao,
  fatorCoccao: a.fatorCoccao,
  grupo: a.grupo,
}));

const arredondar1 = (n: number) => Math.round(n * 10) / 10;

export function itemDieta(uid: string, a: Alimento, quantidade: number): ItemDieta {
  const fator = quantidade / (a.baseQuantidade ?? 100);
  return {
    uid,
    alimentoId: a.id,
    nome: a.nome,
    quantidade,
    unidade: 'g',
    kcal: Math.round((a.kcal ?? 0) * fator),
    proteina: arredondar1((a.proteina ?? 0) * fator),
    carboidrato: arredondar1((a.carboidrato ?? 0) * fator),
    gordura: arredondar1((a.gordura ?? 0) * fator),
    fibra: arredondar1((a.fibra ?? 0) * fator),
    manual: false,
    fatorCorrecao: a.fatorCorrecao,
    fatorCoccao: a.fatorCoccao,
    grupo: a.grupo,
  };
}

const REFEICOES_DIETA: Refeicao[] = [
  {
    uid: 'ref-cafe',
    nome: 'Café da manhã',
    horario: '07:30',
    observacao: 'Consumir com 300 ml de água ou café sem açúcar.',
    modoDePreparo: null,
    opcoes: [
      {
        uid: 'ref-cafe-a',
        rotulo: 'A',
        itens: [
          itemDieta('it-c1', ALIMENTO_PAO, 50),
          itemDieta('it-c2', ALIMENTO_OVO, 150),
          itemDieta('it-c3', ALIMENTO_BANANA, 100),
          itemDieta('it-c4', ALIMENTO_AVEIA, 30),
        ],
      },
    ],
  },
  {
    uid: 'ref-almoco',
    nome: 'Almoço',
    horario: '12:30',
    observacao: null,
    modoDePreparo: null,
    opcoes: [
      {
        uid: 'ref-almoco-a',
        rotulo: 'A',
        itens: [
          itemDieta('it-a1', ALIMENTO_ARROZ, 200),
          itemDieta('it-a2', ALIMENTO_FEIJAO, 100),
          itemDieta('it-a3', ALIMENTO_FRANGO, 160),
          itemDieta('it-a4', ALIMENTO_BROCOLIS, 80),
          itemDieta('it-a5', ALIMENTO_AZEITE, 10),
        ],
      },
      {
        uid: 'ref-almoco-b',
        rotulo: 'B',
        itens: [
          itemDieta('it-b1', ALIMENTO_BATATA, 300),
          itemDieta('it-b2', ALIMENTO_PATINHO, 150),
          itemDieta('it-b3', ALIMENTO_BROCOLIS, 80),
          itemDieta('it-b4', ALIMENTO_AZEITE, 10),
        ],
      },
      {
        uid: 'ref-almoco-c',
        rotulo: 'C',
        itens: [
          itemDieta('it-cc1', ALIMENTO_ARROZ, 180),
          itemDieta('it-cc2', ALIMENTO_FEIJAO, 80),
          itemDieta('it-cc3', ALIMENTO_PATINHO, 150),
          itemDieta('it-cc4', ALIMENTO_BROCOLIS, 80),
          itemDieta('it-cc5', ALIMENTO_AZEITE, 10),
        ],
      },
    ],
  },
  {
    uid: 'ref-lanche',
    nome: 'Lanche da tarde',
    horario: '16:00',
    observacao: null,
    modoDePreparo: null,
    opcoes: [
      {
        uid: 'ref-lanche-a',
        rotulo: 'A',
        itens: [
          itemDieta('it-l1', ALIMENTO_IOGURTE, 170),
          itemDieta('it-l2', ALIMENTO_AVEIA, 40),
          itemDieta('it-l3', ALIMENTO_BANANA, 100),
          itemDieta('it-l4', ALIMENTO_PASTA_AMENDOIM, 15),
        ],
      },
    ],
  },
  {
    uid: 'ref-pre',
    nome: 'Pré-treino',
    horario: '18:30',
    observacao: 'Fazer entre 45 e 60 minutos antes da sessão de treino.',
    modoDePreparo: null,
    opcoes: [
      {
        uid: 'ref-pre-a',
        rotulo: 'A',
        itens: [
          itemDieta('it-p1', ALIMENTO_PAO, 50),
          itemDieta('it-p2', ALIMENTO_BANANA, 100),
          itemDieta('it-p3', ALIMENTO_PASTA_AMENDOIM, 15),
        ],
      },
    ],
  },
  {
    uid: 'ref-jantar',
    nome: 'Jantar',
    horario: '21:00',
    observacao: null,
    modoDePreparo: null,
    opcoes: [
      {
        uid: 'ref-jantar-a',
        rotulo: 'A',
        itens: [
          itemDieta('it-j1', ALIMENTO_ARROZ, 180),
          itemDieta('it-j2', ALIMENTO_FRANGO, 160),
          itemDieta('it-j3', ALIMENTO_BROCOLIS, 100),
          itemDieta('it-j4', ALIMENTO_AZEITE, 10),
        ],
      },
    ],
  },
];

export const CONTEUDO_DIETA: ConteudoDieta = {
  objetivo: 'Recomposição corporal com manutenção de desempenho no treino',
  dataInicio: INICIO_CICLO,
  profissional: TREINADORA_AURORA.nome,
  refeicoes: REFEICOES_DIETA,
  variacoes: [],
  orientacoes: [
    { titulo: 'Hidratação', texto: 'Distribuir a ingestão de água ao longo do dia, incluindo 500 ml durante o treino.' },
    { titulo: 'Substituições', texto: 'No almoço, alternar livremente entre as Opções A, B e C conforme disponibilidade.' },
  ],
  observacoes: 'Priorizar refeições com horário regular e manter a creatina diariamente, inclusive nos dias de descanso.',
  suplementacao: [
    {
      uid: 'sup-creatina',
      nome: 'Creatina',
      dose: '5 g',
      horario: 'Após o treino',
      observacao: 'Uso contínuo diário, acompanhada de uma refeição.',
      link: null,
      cupom: null,
    },
  ],
  ergogenicos: [],
  aguaLitros: 3.2,
};

export const PLANO_DIETA_RESUMO: PlanoResumo = {
  id: PLANO_DIETA_ID,
  alunoId: ALUNO_LUCAS.id,
  pastaId: null,
  titulo: 'Plano Alimentar — Recomposição 2.550 kcal',
  inicio: INICIO_CICLO,
  fim: FIM_CICLO,
  ativo: true,
  versaoPublicada: 2,
  versaoLiberada: 2,
  publicadoEm: PUBLICADO_EM,
  rascunhoAlteradoDepoisDePublicar: false,
  versao: 3,
};

export const PLANO_DIETA_DETALHE: PlanoDetalhe<ConteudoDieta> = {
  plano: PLANO_DIETA_RESUMO,
  rascunho: CONTEUDO_DIETA,
  versoes: [
    { id: 'v2000000-0000-4000-8000-000000000001', numero: 1, publicadoEm: '2026-11-02T09:10:00-03:00' },
    { id: 'v2000000-0000-4000-8000-000000000002', numero: 2, publicadoEm: PUBLICADO_EM },
  ],
};

export const VERSAO_DIETA_V2: VersaoDetalhe<ConteudoDieta> = {
  id: 'v2000000-0000-4000-8000-000000000002',
  planoId: PLANO_DIETA_ID,
  numero: 2,
  titulo: PLANO_DIETA_RESUMO.titulo,
  inicio: INICIO_CICLO,
  fim: FIM_CICLO,
  publicadoEm: PUBLICADO_EM,
  conteudo: CONTEUDO_DIETA,
};

// ---- Mobilidade ----

export const CONTEUDO_MOBILIDADE: ConteudoMobilidadeApi = {
  orientacoes: 'Realizar de 8 a 12 minutos antes dos treinos principais ou nos dias de descanso ativo, respirando de forma controlada.',
  secoes: [
    {
      uid: 'mob-sec-1',
      titulo: 'Torácica e cintura escapular',
      itens: [
        { uid: 'mob-i-1', nome: 'Rotação torácica em quatro apoios', prescricao: '2 × 45s cada lado', videoUrl: VIDEO_YOUTUBE },
        { uid: 'mob-i-2', nome: 'Extensão torácica no rolo de espuma', prescricao: '2 × 10 repetições lentas', videoUrl: VIDEO_YOUTUBE },
        { uid: 'mob-i-3', nome: 'Deslizamento escapular na parede', prescricao: '2 × 12 repetições controladas', videoUrl: VIDEO_YOUTUBE },
      ],
    },
    {
      uid: 'mob-sec-2',
      titulo: 'Quadril e tornozelos',
      itens: [
        { uid: 'mob-i-4', nome: 'Mobilidade 90/90 de quadril', prescricao: '2 × 45s cada lado', videoUrl: VIDEO_YOUTUBE },
        { uid: 'mob-i-5', nome: 'Dorsiflexão de tornozelo na parede', prescricao: '2 × 12 repetições cada lado', videoUrl: VIDEO_YOUTUBE },
        { uid: 'mob-i-6', nome: 'Alongamento dinâmico de flexores do quadril', prescricao: '2 × 40s cada lado', videoUrl: VIDEO_YOUTUBE },
      ],
    },
    {
      uid: 'mob-sec-3',
      titulo: 'Ativação pré-agachamento',
      itens: [
        { uid: 'mob-i-7', nome: 'Agachamento cócoras com abertura de joelhos', prescricao: '2 × 45s', videoUrl: VIDEO_YOUTUBE },
        { uid: 'mob-i-8', nome: 'Ponte de glúteo unilateral', prescricao: '2 × 10 cada lado', videoUrl: VIDEO_YOUTUBE },
        { uid: 'mob-i-9', nome: 'Dead bug com respiração diafragmática', prescricao: '2 × 8 alternado', videoUrl: VIDEO_YOUTUBE },
      ],
    },
  ],
};

export const PLANO_MOBILIDADE_RESUMO: PlanoResumo = {
  id: PLANO_MOBILIDADE_ID,
  alunoId: ALUNO_LUCAS.id,
  pastaId: null,
  titulo: 'Rotina de Mobilidade — Ciclo 04',
  inicio: INICIO_CICLO,
  fim: FIM_CICLO,
  ativo: true,
  versaoPublicada: 1,
  versaoLiberada: 1,
  publicadoEm: PUBLICADO_EM,
  rascunhoAlteradoDepoisDePublicar: false,
  versao: 2,
};

export const PLANO_MOBILIDADE_DETALHE: PlanoDetalhe<ConteudoMobilidadeApi> = {
  plano: PLANO_MOBILIDADE_RESUMO,
  rascunho: CONTEUDO_MOBILIDADE,
  versoes: [{ id: 'v3000000-0000-4000-8000-000000000001', numero: 1, publicadoEm: PUBLICADO_EM }],
};

export const VERSAO_MOBILIDADE_V1: VersaoDetalhe<ConteudoMobilidadeApi> = {
  id: 'v3000000-0000-4000-8000-000000000001',
  planoId: PLANO_MOBILIDADE_ID,
  numero: 1,
  titulo: PLANO_MOBILIDADE_RESUMO.titulo,
  inicio: INICIO_CICLO,
  fim: FIM_CICLO,
  publicadoEm: PUBLICADO_EM,
  conteudo: CONTEUDO_MOBILIDADE,
};

// ---- Rotas da API falsa ----

export function rotasComunsLucas(): RespostasApi {
  return {
    [`GET /alunos/${ALUNO_LUCAS.id}`]: { corpo: ALUNO_LUCAS_DETALHE },
    [`GET /alunos/${ALUNO_LUCAS.id}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    [`GET /alunos/${ALUNO_LUCAS.id}/ciclo`]: { corpo: { ativo: false, duracaoHabitual: null, mostrarFases: null, registros: [], dias: [] } },
  };
}

function criarConteudoTreinoTela01(): ConteudoTreino {
  const base = criarConteudoTreino();
  const sessaoA = base.sessoes[0];
  const supino = sessaoA.exercicios[0];
  const supinoTela01: ExercicioPlano = {
    ...supino,
    observacao: 'Retrair escápulas e controlar a descida em 2 segundos.',
    series: [
      criarSerie('s-a1-1', { tipo: 'WARM_UP', repsMin: 12, repsMax: 15, carga: null, esforco: null, descansoSegundos: 60 }),
      criarSerie('s-a1-6', {
        tipo: 'WORKING',
        repsMin: 8,
        repsMax: 10,
        carga: cargaPercentual(80, 85),
        esforco: esforcoRir(1),
        tecnica: TECNICA_REST_PAUSE,
        descansoSegundos: 150,
        alvoExtra: 'Cadência controlada e retomada após 20 s.',
      }),
      criarSerie('s-a1-4', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 180 }),
      criarSerie('s-a1-5', { tipo: 'WORKING', repsMin: 6, repsMax: 8, carga: cargaTrabalho(), esforco: esforcoRir(1), descansoSegundos: 180 }),
      criarSerie('s-a1-7', { tipo: 'BACK_OFF', repsMin: 8, repsMax: 10, carga: cargaPercentual(85), esforco: esforcoRir(1), descansoSegundos: 120 }),
    ],
  };
  return {
    ...base,
    sessoes: [
      { ...sessaoA, exercicios: [supinoTela01, ...sessaoA.exercicios.slice(1)] },
      ...base.sessoes.slice(1),
    ],
  };
}

function criarConteudoTreinoPdf(): ConteudoTreino {
  const base = criarConteudoTreino();
  const sessaoA = base.sessoes[0];
  const remada = sessaoA.exercicios[1];
  const remadaCompacta: ExercicioPlano = {
    ...remada,
    series: remada.series.slice(0, 3),
  };
  return {
    ...base,
    sessoes: [
      { ...sessaoA, exercicios: [sessaoA.exercicios[0], remadaCompacta] },
      ...base.sessoes.slice(1),
    ],
  };
}

export function rotasTreino(opcoes?: { tela01?: boolean }): RespostasApi {
  const detalhe = opcoes?.tela01
    ? { ...PLANO_TREINO_DETALHE, rascunho: criarConteudoTreinoTela01() }
    : PLANO_TREINO_DETALHE;
  const versaoPdf: VersaoDetalhe<ConteudoTreino> = {
    ...VERSAO_TREINO_V2,
    conteudo: criarConteudoTreinoPdf(),
  };
  return {
    ...rotasComunsLucas(),
    'GET /exercicios': { corpo: BIBLIOTECA_EXERCICIOS },
    [`GET /planos-treino/${PLANO_TREINO_ID}`]: { corpo: detalhe },
    [`GET /planos-treino/${PLANO_TREINO_ID}/versoes/2`]: { corpo: versaoPdf },
  };
}

async function rolarParaSessao(page: Page, offsetExtra = 0): Promise<void> {
  await page.evaluate((extra) => {
    window.scrollTo(0, 0);
    for (const el of Array.from(document.querySelectorAll('*'))) {
      if (el instanceof HTMLElement && el.scrollTop > 0) {
        el.scrollTop = 0;
      }
    }
    const alvo = document.querySelector('[data-testid="coluna-resumo-sessao"]');
    if (!(alvo instanceof HTMLElement)) return;
    let pai = alvo.parentElement;
    while (pai && pai !== document.body) {
      const estilo = getComputedStyle(pai);
      if ((estilo.overflowY === 'auto' || estilo.overflowY === 'scroll') && pai.scrollHeight > pai.clientHeight) {
        const rectAlvo = alvo.getBoundingClientRect();
        const rectPai = pai.getBoundingClientRect();
        pai.scrollTop = Math.max(0, pai.scrollTop + (rectAlvo.top - rectPai.top) - 96 + extra);
        return;
      }
      pai = pai.parentElement;
    }
  }, offsetExtra);
}

export function rotasDieta(): RespostasApi {
  return {
    ...rotasComunsLucas(),
    'GET /alimentos': (pedido: PedidoFalso, route) =>
      json(route, pedido.busca.get('tipo') === 'SUPLEMENTO' ? BIBLIOTECA_SUPLEMENTOS : BIBLIOTECA_ALIMENTOS),
    'GET /alimentos/fatores': { corpo: FATORES_ALIMENTOS },
    'GET /ergogenicos': { corpo: [] },
    [`GET /planos-dieta/${PLANO_DIETA_ID}`]: { corpo: PLANO_DIETA_DETALHE },
    [`GET /planos-dieta/${PLANO_DIETA_ID}/versoes/2`]: { corpo: VERSAO_DIETA_V2 },
  };
}

export function rotasMobilidade(): RespostasApi {
  return {
    ...rotasComunsLucas(),
    [`GET /planos-mobilidade/${PLANO_MOBILIDADE_ID}`]: { corpo: PLANO_MOBILIDADE_DETALHE },
    [`GET /planos-mobilidade/${PLANO_MOBILIDADE_ID}/versoes/1`]: { corpo: VERSAO_MOBILIDADE_V1 },
  };
}

async function abrirEditorTreino(page: Page) {
  await page.goto(`/treinador/treinos/${PLANO_TREINO_ID}/editar`);
  await expect(page.getByText('Membros Superiores — Força e Hipertrofia', { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId('bloco-aberto')).toBeVisible();
}

export function registrarCapturasTreinoDieta(test: typeof import('@playwright/test').test): void {
  test('01 — Editor de treino com série de trabalho aberta (Rest-pause, % da WS, RIR) e prévia ao lado', async ({ page }) => {
    const api = await prepararTreinadoraAurora(page, {
      menuRecolhido: true,
      previaSempreAberta: true,
      larguraConteudo: 'AUTOMATICA',
      rotasExtras: rotasTreino({ tela01: true }),
    });
    await abrirEditorTreino(page);

    // Abre a série 2 (WS com Rest-pause, 80 a 85% da WS, RIR 1) do Supino reto com barra.
    const blocos = page.getByRole('group', { name: 'Blocos do exercício' });
    await blocos.getByRole('button', { name: /^Série 2 · WS/ }).click();
    await expect(page.getByRole('region', { name: /^Editando série 2/ })).toBeVisible();

    const botaoMostrarPrevia = page.getByTestId('mostrar-previa');
    if (await botaoMostrarPrevia.isVisible().catch(() => false)) {
      await botaoMostrarPrevia.click();
    }

    const previa = page.getByRole('group', { name: 'Prévia para o aluno' });
    await expect(previa).toBeVisible();

    const caixaPrevia = await previa.boundingBox();
    const caixaTipo = await page.getByRole('button', { name: /^Tipo da série: / }).boundingBox();
    expect(caixaPrevia).toBeTruthy();
    expect(caixaTipo).toBeTruthy();
    expect(caixaPrevia!.x).toBeGreaterThan(caixaTipo!.x + caixaTipo!.width);

    await rolarParaSessao(page, 85);

    await salvarCapturaMarketing(page, {
      arquivo: '01-treino-serie-aberta-previa-1920-escuro.png',
      ordem: '01',
      tela: 'Editor de treino — série aberta com prévia ao lado',
      rota: `/treinador/treinos/${PLANO_TREINO_ID}/editar`,
      estado: 'Supino reto com barra, série WS com Rest-pause (20s, 1 pausa), 80 a 85% da WS, RIR 1 e prévia do aluno ao lado',
      api,
    });
  });

  test('02 — Editor de treino com os 4 tipos de série visíveis simultaneamente', async ({ page }) => {
    const api = await prepararTreinadoraAurora(page, {
      menuRecolhido: false,
      larguraConteudo: 'AUTOMATICA',
      rotasExtras: rotasTreino(),
    });
    await abrirEditorTreino(page);

    await page.getByRole('tab', { name: /Membros Inferiores — Base/i }).click();
    await expect(page.getByText('Agachamento livre', { exact: true }).first()).toBeVisible();

    const botaoFechar = page.getByRole('button', { name: /^Fechar edição/i });
    if (await botaoFechar.isVisible().catch(() => false)) {
      await botaoFechar.click();
    }
    await expect(page.getByTestId('bloco-aberto')).toHaveCount(0);

    const blocos = page.getByRole('group', { name: 'Blocos do exercício' });
    await expect(blocos.getByRole('button', { name: /^Série 1 · Aquecimento/ })).toBeVisible();
    await expect(blocos.getByRole('button', { name: /^Série 2 · FS/ })).toBeVisible();
    await expect(blocos.getByRole('button', { name: /^Série 3 · WS/ })).toBeVisible();
    await expect(blocos.getByRole('button', { name: /^Série 4 · Back off/ })).toBeVisible();

    await rolarParaSessao(page, 0);

    await salvarCapturaMarketing(page, {
      arquivo: '02-treino-tipos-de-serie-1920-escuro.png',
      ordem: '02',
      tela: 'Editor de treino — quatro tipos de série',
      rota: `/treinador/treinos/${PLANO_TREINO_ID}/editar`,
      estado: 'Agachamento livre com os 4 blocos (Aquecimento, FS, WS e Back off) fechados e visíveis simultaneamente',
      api,
    });
  });

  test('03 — Editor de treino com coluna Resumo da sessão e volume por grupo muscular', async ({ page }) => {
    const api = await prepararTreinadoraAurora(page, {
      menuRecolhido: false,
      larguraConteudo: 'AUTOMATICA',
      rotasExtras: rotasTreino(),
    });
    await abrirEditorTreino(page);

    const botaoFechar = page.getByRole('button', { name: /^Fechar edição/i });
    if (await botaoFechar.isVisible().catch(() => false)) {
      await botaoFechar.click();
    }
    await expect(page.getByTestId('bloco-aberto')).toHaveCount(0);

    const colunaResumo = page.getByTestId('coluna-resumo-sessao');
    await expect(colunaResumo).toBeVisible();
    await expect(colunaResumo.getByText('Séries por tipo', { exact: true })).toBeVisible();
    await expect(colunaResumo.getByText('Séries de trabalho por grupo', { exact: true })).toBeVisible();
    await expect(colunaResumo.getByText('Peito', { exact: true })).toBeVisible();
    await expect(colunaResumo.getByText('Costas', { exact: true })).toBeVisible();
    await expect(colunaResumo.getByText('Ombros', { exact: true })).toBeVisible();
    await expect(colunaResumo.getByText('Tríceps', { exact: true })).toBeVisible();

    await rolarParaSessao(page, 0);

    await salvarCapturaMarketing(page, {
      arquivo: '03-treino-resumo-sessao-1920-escuro.png',
      ordem: '03',
      tela: 'Editor de treino — resumo da sessão',
      rota: `/treinador/treinos/${PLANO_TREINO_ID}/editar`,
      estado: 'Sessão A com coluna Resumo da sessão visível, ladrilhos por tipo e 5 grupos musculares preenchidos',
      api,
    });
  });

  test('04 — Editor de dieta com Almoço aberto, 3 opções de substituição e Total do dia', async ({ page }) => {
    const api = await prepararTreinadoraAurora(page, {
      menuRecolhido: false,
      larguraConteudo: 'AUTOMATICA',
      rotasExtras: rotasDieta(),
    });
    await page.goto(`/treinador/dietas/${PLANO_DIETA_ID}/editar`);
    await expect(page.getByRole('heading', { name: /^Refeições \(5\)/ })).toBeVisible();

    await page.getByRole('group', { name: 'Refeições do plano' }).getByRole('button', { name: /Almoço/i }).click();
    await expect(page.getByText('Arroz branco cozido', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Peito de frango grelhado', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Total do dia', { exact: true }).first()).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: '04-dieta-refeicao-aberta-1920-escuro.png',
      ordem: '04',
      tela: 'Editor de dieta — refeição aberta com substituições',
      rota: `/treinador/dietas/${PLANO_DIETA_ID}/editar`,
      estado: 'Almoço selecionado com Opções A, B e C, macros completos com fibra e coluna Total do dia',
      api,
    });
  });

  test('05 — Editor de dieta com Folha Lista de compras semanal categorizada', async ({ page }) => {
    const api = await prepararTreinadoraAurora(page, {
      menuRecolhido: false,
      larguraConteudo: 'AUTOMATICA',
      rotasExtras: rotasDieta(),
    });
    await page.goto(`/treinador/dietas/${PLANO_DIETA_ID}/editar`);
    await expect(page.getByRole('heading', { name: /^Refeições \(5\)/ })).toBeVisible();

    await page.getByRole('button', { name: 'Lista de compras', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Baixar PDF da lista', exact: true })).toBeVisible();
    await expect(page.getByText('Carnes e ovos', { exact: true }).first()).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: '05-dieta-lista-de-compras-1920-escuro.png',
      ordem: '05',
      tela: 'Editor de dieta — folha Lista de compras',
      rota: `/treinador/dietas/${PLANO_DIETA_ID}/editar`,
      estado: 'Folha Lista de compras aberta com itens semanais categorizados e botão Baixar PDF da lista',
      api,
    });
  });

  test('06 — Editor de mobilidade com 3 colunas e prévia ao vivo', async ({ page }) => {
    const api = await prepararTreinadoraAurora(page, {
      menuRecolhido: false,
      larguraConteudo: 'AUTOMATICA',
      rotasExtras: rotasMobilidade(),
    });
    await page.goto(`/treinador/mobilidades/${PLANO_MOBILIDADE_ID}/editar`);
    await expect(page.getByText('Torácica e cintura escapular', { exact: true }).first()).toBeVisible();
    await expect(page.getByTestId('previa-da-mobilidade')).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: '06-mobilidade-rotina-1920-escuro.png',
      ordem: '06',
      tela: 'Editor de mobilidade — rotina com prévia ao vivo',
      rota: `/treinador/mobilidades/${PLANO_MOBILIDADE_ID}/editar`,
      estado: 'Três colunas visíveis: índice com 3 seções, seção aberta com prescrições e prévia do aluno à direita',
      api,
    });
  });

  test('22 — PDF de treino em A4 com marca e logo da Consultoria Aurora', async ({ page }) => {
    await page.addInitScript(() => {
      window.print = () => {};
    });
    const api = await prepararTreinadoraAurora(page, {
      menuRecolhido: false,
      larguraConteudo: 'AUTOMATICA',
      rotasExtras: rotasTreino(),
    });
    await abrirEditorTreino(page);

    await page.getByRole('button', { name: /^PDF/i }).click();
    const doc = page.locator('#treinos-impressao .doc');
    await doc.waitFor({ state: 'attached', timeout: 15_000 });

    await page.waitForFunction(() => {
      const imgs = Array.from(document.querySelectorAll('#treinos-impressao img')) as HTMLImageElement[];
      return imgs.every((img) => img.complete && img.naturalWidth > 0);
    });

    await page.setViewportSize({ width: 794, height: 1123 });
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => window.scrollTo(0, 0));

    await salvarCapturaMarketing(page, {
      arquivo: '22-pdf-treino-1920-escuro.png',
      ordem: '22',
      tela: 'PDF de treino — primeira página A4',
      rota: `/treinador/treinos/${PLANO_TREINO_ID}/editar`,
      estado: 'Modo impressão A4 (794×1123) com faixa da marca, logo Consultoria Aurora, tabela Semana completa e Sessão A',
      api,
      clip: { x: 0, y: 0, width: 794, height: 1123 },
    });
  });
}
