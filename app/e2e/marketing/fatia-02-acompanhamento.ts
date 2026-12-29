import { expect } from '@playwright/test';

import type { AvaliacaoFisica } from '../../src/api/avaliacaoFisicaTipos';
import type { PlanoResponse } from '../../src/api/financeiroTipos';
import type {
  AceiteInscricao,
  ContagensInscricoes,
  InscricaoDetalhe,
  InscricaoPublica,
  InscricaoResumo,
  PlanoDaPagina,
  PlanoDeReferencia,
  RetornoPendente,
} from '../../src/api/inscricoesTipos';
import type {
  AlunoDetalhe,
  AtualizacaoDaLista,
  ConteudoQuestionario,
  OpcaoQuestionario,
  QuestionarioDetalhe,
  RegistroPeso,
  RegrasDeAtencaoResposta,
} from '../../src/api/tipos';
import { medidasVazias } from '../../src/dominio/avaliacaoFisica';
import { erroApi, json, type RespostasApi } from '../api-falsa';
import {
  ALUNO_CAMILA,
  ALUNO_LUCAS,
  ALUNOS_AURORA,
  COR_MARCA_AURORA,
  HOJE_DATA,
  MARCA_AURORA,
  TREINADORA_AURORA,
  prepararPublicoAurora,
  prepararTreinadoraAurora,
} from './seed-base-aurora';
import { salvarCapturaMarketing } from './verificador-marketing';

/**
 * Capturas de marketing 07 a 13 (Painel da treinadora 1920x1080 escuro + página pública de inscrição):
 * questionário de atualização, regras de atenção, atualizações com pontos de atenção, evolução do aluno
 * (peso + avaliação física), lista de interessados com folha aberta, página pública de inscrição (Parte 2)
 * e resultado do aceite com convite gerado. Apenas dados da Consultoria Aurora.
 */

const QUESTIONARIO_ATUALIZACAO_ID = 'q1000000-0000-4000-8000-000000000007';
const VERSAO_PERGUNTAS_INSCRICAO_ID = 'v1000000-0000-4000-8000-000000000011';
const ANAMNESE_PADRAO_ID = 'q1000000-0000-4000-8000-000000000099';
const CODIGO_INSCRICAO_AURORA = 'consultoria-aurora';

const PLANO_MENSAL: PlanoDaPagina = {
  id: 'p1000000-0000-4000-8000-000000000001',
  nome: 'Consultoria Mensal',
  periodicidade: 'MENSAL',
  valorCentavos: 34900,
};

const PLANO_TRIMESTRAL: PlanoDaPagina = {
  id: 'p1000000-0000-4000-8000-000000000002',
  nome: 'Acompanhamento Trimestral',
  periodicidade: 'TRIMESTRAL',
  valorCentavos: 89700,
};

const PLANO_SEMESTRAL: PlanoDaPagina = {
  id: 'p1000000-0000-4000-8000-000000000003',
  nome: 'Acompanhamento Semestral',
  periodicidade: 'SEMESTRAL',
  valorCentavos: 165000,
};

const PLANOS_PAGINA_AURORA: PlanoDaPagina[] = [PLANO_MENSAL, PLANO_TRIMESTRAL, PLANO_SEMESTRAL];

const PLANOS_REFERENCIA_AURORA: PlanoDeReferencia[] = PLANOS_PAGINA_AURORA.map((p) => ({
  id: p.id,
  nome: p.nome,
  periodicidade: p.periodicidade,
  valorCentavos: p.valorCentavos ?? 0,
}));

const PLANOS_FINANCEIRO_AURORA: PlanoResponse[] = PLANOS_PAGINA_AURORA.map((p) => ({
  id: p.id,
  nome: p.nome,
  valorCentavos: p.valorCentavos ?? 0,
  periodicidade: p.periodicidade,
  arquivado: false,
  criadoEm: '2026-06-01T12:00:00-03:00',
  versao: 1,
  tempoMinimoMeses: null,
  regraDeSaida: null,
  linkDePagamento: null,
  incluiTreino: true,
  incluiDieta: true,
}));

// ---- 07: Questionário de atualização ----

const CONTEUDO_ATUALIZACAO_AURORA: ConteudoQuestionario = {
  formato: 2,
  instrucoes: [
    'Responda em jejum, no mesmo dia da semana sempre que possível.',
    'Registre suas percepções reais sobre sono, energia e aderência para ajustarmos o próximo bloco.',
  ],
  secoes: [
    {
      uid: 'sec-rotina',
      titulo: 'Rotina e recuperação',
      descricao: 'Acompanhe peso, sono e disposição para ajustar volume e carga no próximo ciclo.',
      perguntas: [
        {
          id: 'peso',
          tipo: 'PESO',
          rotulo: 'Peso em jejum (kg)',
          obrigatoria: true,
        },
        {
          id: 'sono',
          tipo: 'NOTA',
          rotulo: 'Qualidade do sono na semana',
          rotuloCurto: 'Sono',
          obrigatoria: true,
          ajuda: '0 = muito ruim, 10 = reparador todas as noites.',
          destaque: true,
          min: 0,
          max: 10,
        },
        {
          id: 'energia',
          tipo: 'NOTA',
          rotulo: 'Disposição e energia nos treinos',
          rotuloCurto: 'Energia',
          obrigatoria: true,
          destaque: true,
          min: 0,
          max: 10,
        },
      ],
    },
    {
      uid: 'sec-aderencia',
      titulo: 'Aderência e sinais físicos',
      perguntas: [
        {
          id: 'aderencia_dieta',
          tipo: 'ESCOLHA_UNICA',
          rotulo: 'Aderência ao plano alimentar',
          rotuloCurto: 'Dieta',
          obrigatoria: true,
          ajuda: 'Considere as refeições principais e a hidratação ao longo dos últimos 14 dias.',
          destaque: true,
          opcoes: [
            { id: 'integral', rotulo: 'Segui integralmente' },
            { id: 'maior_parte', rotulo: 'Segui na maior parte dos dias' },
            { id: 'parcial', rotulo: 'Tive dificuldades na semana' },
          ],
        },
        {
          id: 'dor_articular',
          tipo: 'SIM_NAO',
          rotulo: 'Sentiu algum desconforto articular nos treinos?',
          rotuloCurto: 'Dor articular',
          obrigatoria: true,
          destaque: true,
        },
        {
          id: 'detalhe_dor',
          tipo: 'TEXTO_LONGO',
          rotulo: 'Descreva o local e o movimento em que percebeu o desconforto',
          obrigatoria: false,
          mostrarSe: { perguntaId: 'dor_articular', valores: ['sim'] },
        },
      ],
    },
    {
      uid: 'sec-ajustes',
      titulo: 'Comentários livres',
      perguntas: [
        {
          id: 'ajustes_ciclo',
          tipo: 'TEXTO_LONGO',
          rotulo: 'O que funcionou bem e o que gostaria de ajustar no próximo ciclo?',
          obrigatoria: false,
        },
      ],
    },
  ],
};

const QUESTIONARIO_ATUALIZACAO_DETALHE: QuestionarioDetalhe = {
  id: QUESTIONARIO_ATUALIZACAO_ID,
  nome: 'Check-in quinzenal da Consultoria Aurora',
  descricao: 'Acompanhamento de rotina, aderência alimentar e sinais de recuperação.',
  finalidade: 'ATUALIZACAO',
  padrao: true,
  arquivado: false,
  versaoPublicada: 2,
  publicadoEm: '2026-11-18T14:00:00-03:00',
  alteradoDesdePublicacao: false,
  rascunhoAlteradoEm: '2026-11-18T14:00:00-03:00',
  uso: { alunos: 9, pastas: 12, envios: 34 },
  versao: 2,
  rascunho: CONTEUDO_ATUALIZACAO_AURORA,
  versoes: [
    { numero: 1, publicadoEm: '2026-09-10T10:00:00-03:00' },
    { numero: 2, publicadoEm: '2026-11-18T14:00:00-03:00' },
  ],
};

// ---- 08: Regras de atenção ----

const QUESTIONARIO_REF = {
  id: QUESTIONARIO_ATUALIZACAO_ID,
  nome: QUESTIONARIO_ATUALIZACAO_DETALHE.nome,
};

const REGRAS_ATENCAO_AURORA: RegrasDeAtencaoResposta = {
  versao: 4,
  teto: 50,
  perguntas: [
    {
      perguntaId: 'sono',
      tipo: 'NOTA',
      rotulo: 'Qualidade do sono na semana',
      escala: { min: 0, max: 10 },
      questionarios: [QUESTIONARIO_REF],
    },
    {
      perguntaId: 'energia',
      tipo: 'NOTA',
      rotulo: 'Disposição e energia nos treinos',
      escala: { min: 0, max: 10 },
      questionarios: [QUESTIONARIO_REF],
    },
    {
      perguntaId: 'dor_articular',
      tipo: 'SIM_NAO',
      rotulo: 'Sentiu algum desconforto articular nos treinos?',
      escala: null,
      questionarios: [QUESTIONARIO_REF],
    },
  ],
  regras: [
    { id: 'r1000000-0000-4000-8000-000000000001', tipo: 'NOTA_ABAIXO', perguntaId: 'sono', limite: 5, ativa: true },
    { id: 'r1000000-0000-4000-8000-000000000002', tipo: 'NOTA_CAIU', perguntaId: null, limite: 2, ativa: true },
    { id: 'r1000000-0000-4000-8000-000000000003', tipo: 'SIM', perguntaId: 'dor_articular', limite: null, ativa: true },
    { id: 'r1000000-0000-4000-8000-000000000004', tipo: 'PESO_MUDOU', perguntaId: null, limite: 2, ativa: true },
    { id: 'r1000000-0000-4000-8000-000000000005', tipo: 'POUCOS_TREINOS', perguntaId: null, limite: 3, ativa: true },
  ],
};

// ---- 09: Atualizações para revisar com pontos de atenção ----

const ALUNO_PEDRO = ALUNOS_AURORA[2];
const ALUNO_JULIANA = ALUNOS_AURORA[3];
const ALUNO_GABRIEL = ALUNOS_AURORA[4];
const ALUNO_LARISSA = ALUNOS_AURORA[7];

const ATUALIZACOES_PARA_REVISAR: AtualizacaoDaLista[] = [
  {
    id: 'at100000-0000-4000-8000-000000000001',
    pastaId: 'pa100000-0000-4000-8000-000000000001',
    alunoId: ALUNO_CAMILA.id,
    nomeAluno: ALUNO_CAMILA.nome,
    dataAtualizacao: HOJE_DATA,
    fase: 'ENVIADA',
    diasParaData: 0,
    diasDeAtraso: 0,
    atrasoAte: null,
    pontosDeAtencao: 2,
  },
  {
    id: 'at100000-0000-4000-8000-000000000002',
    pastaId: 'pa100000-0000-4000-8000-000000000002',
    alunoId: ALUNO_PEDRO.id,
    nomeAluno: ALUNO_PEDRO.nome,
    dataAtualizacao: '2026-11-29',
    fase: 'ENVIADA',
    diasParaData: -1,
    diasDeAtraso: 0,
    atrasoAte: null,
    pontosDeAtencao: 1,
  },
  {
    id: 'at100000-0000-4000-8000-000000000003',
    pastaId: 'pa100000-0000-4000-8000-000000000003',
    alunoId: ALUNO_JULIANA.id,
    nomeAluno: ALUNO_JULIANA.nome,
    dataAtualizacao: '2026-11-29',
    fase: 'ENVIADA',
    diasParaData: -1,
    diasDeAtraso: 0,
    atrasoAte: null,
    pontosDeAtencao: 0,
  },
  {
    id: 'at100000-0000-4000-8000-000000000004',
    pastaId: 'pa100000-0000-4000-8000-000000000004',
    alunoId: ALUNO_GABRIEL.id,
    nomeAluno: ALUNO_GABRIEL.nome,
    dataAtualizacao: '2026-11-28',
    fase: 'ENVIADA',
    diasParaData: -2,
    diasDeAtraso: 0,
    atrasoAte: null,
    pontosDeAtencao: 0,
  },
  {
    id: 'at100000-0000-4000-8000-000000000005',
    pastaId: 'pa100000-0000-4000-8000-000000000005',
    alunoId: ALUNO_LARISSA.id,
    nomeAluno: ALUNO_LARISSA.nome,
    dataAtualizacao: '2026-11-27',
    fase: 'ENVIADA',
    diasParaData: -3,
    diasDeAtraso: 0,
    atrasoAte: null,
    pontosDeAtencao: 0,
  },
];

// ---- 10: Evolução do aluno (Lucas Almeida) ----

const FICHA_LUCAS: AlunoDetalhe = {
  id: ALUNO_LUCAS.id,
  nome: ALUNO_LUCAS.nome,
  email: ALUNO_LUCAS.email,
  telefone: ALUNO_LUCAS.telefone,
  objetivo: ALUNO_LUCAS.objetivo,
  metaDoPeso: 'AUMENTAR',
  ativo: true,
  temAcesso: true,
  conviteExpiraEm: null,
  versao: 2,
  diasAtualizacao: 15,
  anonimizado: false,
  emailDeAcesso: ALUNO_LUCAS.email,
  aguardandoPrimeiroAcesso: false,
};

const PESOS_LUCAS: RegistroPeso[] = [
  { id: 'pl-08', data: HOJE_DATA, pesoKg: 82.6, variacao: 0.4, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-07', data: '2026-11-23', pesoKg: 82.2, variacao: 0.5, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-06', data: '2026-11-16', pesoKg: 81.7, variacao: 0.4, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-05', data: '2026-11-09', pesoKg: 81.3, variacao: 0.5, observacao: 'Reavaliação do bloco de hipertrofia', metaDoPeso: 'AUMENTAR' },
  { id: 'pl-04', data: '2026-11-02', pesoKg: 80.8, variacao: 0.4, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-03', data: '2026-10-26', pesoKg: 80.4, variacao: 0.5, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-02', data: '2026-10-19', pesoKg: 79.9, variacao: 0.5, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-01', data: '2026-10-12', pesoKg: 79.4, variacao: null, observacao: 'Início do bloco atual', metaDoPeso: 'AUMENTAR' },
];

function avaliacaoCompleta(
  id: string,
  data: string,
  medidas: Partial<AvaliacaoFisica['medidas']>,
  pesoKg: number | null,
  observacao: string | null = null,
): AvaliacaoFisica {
  return {
    id,
    data,
    medidas: { ...medidasVazias(), ...medidas },
    observacao,
    pesoKg,
    versao: 1,
    criadoEm: `${data}T11:00:00-03:00`,
    alteradoEm: `${data}T11:00:00-03:00`,
  };
}

const AVALIACOES_LUCAS: AvaliacaoFisica[] = [
  avaliacaoCompleta(
    'av-lucas-04',
    HOJE_DATA,
    {
      peitoral: 103.5,
      cintura: 81.2,
      abdomen: 83.4,
      quadril: 98.8,
      bracoDireito: 38.4,
      bracoEsquerdo: 38.2,
      coxaDireita: 60.5,
      coxaEsquerda: 60.2,
      panturrilhaDireita: 39.2,
      panturrilhaEsquerda: 39.0,
    },
    82.6,
    'Medidas em jejum antes do treino matinal.',
  ),
  avaliacaoCompleta(
    'av-lucas-03',
    '2026-11-09',
    {
      peitoral: 102.4,
      cintura: 81.6,
      abdomen: 83.8,
      quadril: 98.2,
      bracoDireito: 37.9,
      bracoEsquerdo: 37.7,
      coxaDireita: 59.8,
      coxaEsquerda: 59.6,
      panturrilhaDireita: 38.9,
      panturrilhaEsquerda: 38.8,
    },
    81.3,
  ),
  avaliacaoCompleta(
    'av-lucas-02',
    '2026-10-19',
    {
      peitoral: 101.2,
      cintura: 82.0,
      abdomen: 84.3,
      quadril: 97.6,
      bracoDireito: 37.4,
      bracoEsquerdo: 37.2,
      coxaDireita: 59.1,
      coxaEsquerda: 58.9,
      panturrilhaDireita: 38.6,
      panturrilhaEsquerda: 38.5,
    },
    79.9,
  ),
  avaliacaoCompleta(
    'av-lucas-01',
    '2026-09-28',
    {
      peitoral: 100.0,
      cintura: 82.5,
      abdomen: 84.8,
      quadril: 97.0,
      bracoDireito: 36.8,
      bracoEsquerdo: 36.6,
      coxaDireita: 58.4,
      coxaEsquerda: 58.2,
      panturrilhaDireita: 38.3,
      panturrilhaEsquerda: 38.2,
    },
    79.0,
    'Avaliação inicial do bloco.',
  ),
];

// ---- 11, 12 e 13: Interessados, página pública de inscrição e aceite ----

const PERGUNTAS_INSCRICAO_AURORA: ConteudoQuestionario = {
  formato: 2,
  instrucoes: [],
  secoes: [
    {
      uid: 'sec-insc-rotina',
      titulo: 'Sua rotina de treino',
      descricao: 'Conte como está a sua rotina hoje para indicarmos o melhor formato.',
      perguntas: [
        { id: 'ja_treina', tipo: 'SIM_NAO', rotulo: 'Já treina atualmente?', obrigatoria: true },
        {
          id: 'frequencia_semanal',
          tipo: 'ESCOLHA_UNICA',
          rotulo: 'Quantos dias por semana consegue treinar?',
          obrigatoria: true,
          opcoes: [
            { id: '3_dias', rotulo: '3 dias' },
            { id: '4_dias', rotulo: '4 dias' },
            { id: '5_dias', rotulo: '5 dias ou mais' },
          ],
        },
        {
          id: 'local_treino',
          tipo: 'TEXTO',
          rotulo: 'Onde você treina?',
          obrigatoria: true,
          mostrarSe: { perguntaId: 'ja_treina', valores: ['sim'] },
        },
        {
          id: 'horario_preferido',
          tipo: 'ESCOLHA_UNICA',
          rotulo: 'Melhor horário para treinar',
          obrigatoria: false,
          opcoes: [
            { id: 'manha', rotulo: 'Manhã' },
            { id: 'tarde', rotulo: 'Tarde' },
            { id: 'noite', rotulo: 'Noite' },
          ],
        },
      ],
    },
    {
      uid: 'sec-insc-alimentacao',
      titulo: 'Alimentação e rotina',
      perguntas: [
        {
          id: 'rotina_alimentar',
          tipo: 'TEXTO_LONGO',
          rotulo: 'Como está a sua alimentação no dia a dia?',
          obrigatoria: false,
        },
      ],
    },
  ],
};

const RENATA_ID = 'in100000-0000-4000-8000-000000000001';
const HENRIQUE_ID = 'in100000-0000-4000-8000-000000000002';
const MARIANA_ID = 'in100000-0000-4000-8000-000000000003';
const EDUARDO_ID = 'in100000-0000-4000-8000-000000000004';
const VANESSA_ID = 'in100000-0000-4000-8000-000000000005';
const GUSTAVO_ID = 'in100000-0000-4000-8000-000000000006';
const HENRIQUE_NOVO_ALUNO_ID = 'a1000000-0000-4000-8000-000000000199';

const SEM_DUPLICIDADE = {
  alunoExistente: false,
  alunoId: null,
  outrasInscricoesAbertas: 0,
  outrasInscricoesAnteriores: 0,
};

const INTERESSADOS_AURORA: InscricaoResumo[] = [
  {
    tentativasSemResposta: 0, destaques: [], primeirosPassos: null, chamarDeNovoEm: null,
    id: RENATA_ID,
    nome: 'Renata Azevedo',
    objetivo: 'Recomposição corporal e definição muscular',
    whatsapp: '(11) 90000-0000',
    email: 'renata.azevedo@exemplo.com',
    situacao: 'NOVA',
    pagamento: 'NAO_CONTROLADO',
    responsavelId: TREINADORA_AURORA.id,
    responsavelNome: TREINADORA_AURORA.nome,
    alunoId: null,
    aceitaEm: null,
    criadaEm: '2026-11-30T09:15:00-03:00',
    ultimaAtividadeEm: '2026-11-30T09:15:00-03:00',
    ciclo: 1,
    origem: 'INSTAGRAM',
    propostaPlanoNome: null,
    proximoRetorno: {
      id: 'ret-01',
      data: '2026-12-01',
      descricao: 'Enviar proposta personalizada pelo WhatsApp',
      atrasado: false,
    },
    planoComercialId: PLANO_TRIMESTRAL.id,
    planoComercialNome: PLANO_TRIMESTRAL.nome,
    origemCadastro: 'LINK_PUBLICO', temRetornoEmDia: false,
    versao: 1,
    duplicidade: SEM_DUPLICIDADE,
  },
  {
    tentativasSemResposta: 0, destaques: [], primeirosPassos: null, chamarDeNovoEm: null,
    id: HENRIQUE_ID,
    nome: 'Henrique Lopes',
    objetivo: 'Hipertrofia e organização da dieta',
    whatsapp: '(11) 90000-0000',
    email: 'henrique.lopes@exemplo.com',
    situacao: 'EM_NEGOCIACAO',
    pagamento: 'CONFIRMADO_MANUAL',
    responsavelId: TREINADORA_AURORA.id,
    responsavelNome: TREINADORA_AURORA.nome,
    alunoId: null,
    aceitaEm: null,
    criadaEm: '2026-11-27T16:40:00-03:00',
    ultimaAtividadeEm: '2026-11-30T11:20:00-03:00',
    ciclo: 1,
    origem: 'INDICACAO',
    propostaPlanoNome: PLANO_TRIMESTRAL.nome,
    proximoRetorno: {
      id: 'ret-02',
      data: HOJE_DATA,
      descricao: 'Confirmar entrada e liberar convite do app',
      atrasado: false,
    },
    planoComercialId: PLANO_TRIMESTRAL.id,
    planoComercialNome: PLANO_TRIMESTRAL.nome,
    origemCadastro: 'LINK_PUBLICO', temRetornoEmDia: false,
    versao: 3,
    duplicidade: SEM_DUPLICIDADE,
  },
  {
    tentativasSemResposta: 0, destaques: [], primeirosPassos: null, chamarDeNovoEm: null,
    id: MARIANA_ID,
    nome: 'Mariana Castro',
    objetivo: 'Condicionamento físico e redução de medidas',
    whatsapp: '(11) 90000-0000',
    email: 'mariana.castro@exemplo.com',
    situacao: 'EM_CONTATO',
    pagamento: 'NAO_CONTROLADO',
    responsavelId: TREINADORA_AURORA.id,
    responsavelNome: TREINADORA_AURORA.nome,
    alunoId: null,
    aceitaEm: null,
    criadaEm: '2026-11-28T14:05:00-03:00',
    ultimaAtividadeEm: '2026-11-29T18:10:00-03:00',
    ciclo: 1,
    origem: 'INSTAGRAM',
    propostaPlanoNome: null,
    proximoRetorno: {
      id: 'ret-03',
      data: '2026-12-01',
      descricao: 'Alinhar disponibilidade semanal de treinos',
      atrasado: false,
    },
    planoComercialId: PLANO_MENSAL.id,
    planoComercialNome: PLANO_MENSAL.nome,
    origemCadastro: 'LINK_PUBLICO', temRetornoEmDia: false,
    versao: 2,
    duplicidade: SEM_DUPLICIDADE,
  },
  {
    tentativasSemResposta: 0, destaques: [], primeirosPassos: null, chamarDeNovoEm: null,
    id: EDUARDO_ID,
    nome: 'Eduardo Teixeira',
    objetivo: 'Ganho de força e massa magra',
    whatsapp: '(11) 90000-0000',
    email: 'eduardo.teixeira@exemplo.com',
    situacao: 'EM_NEGOCIACAO',
    pagamento: 'AGUARDANDO',
    responsavelId: TREINADORA_AURORA.id,
    responsavelNome: TREINADORA_AURORA.nome,
    alunoId: null,
    aceitaEm: null,
    criadaEm: '2026-11-26T10:30:00-03:00',
    ultimaAtividadeEm: '2026-11-29T15:00:00-03:00',
    ciclo: 1,
    origem: 'GOOGLE',
    propostaPlanoNome: PLANO_MENSAL.nome,
    proximoRetorno: {
      id: 'ret-04',
      data: '2026-12-02',
      descricao: 'Retomar conversa sobre início na segunda-feira',
      atrasado: false,
    },
    planoComercialId: PLANO_MENSAL.id,
    planoComercialNome: PLANO_MENSAL.nome,
    origemCadastro: 'LINK_PUBLICO', temRetornoEmDia: false,
    versao: 2,
    duplicidade: SEM_DUPLICIDADE,
  },
  {
    tentativasSemResposta: 0, destaques: [], primeirosPassos: null, chamarDeNovoEm: null,
    id: VANESSA_ID,
    nome: 'Vanessa Moraes',
    objetivo: 'Retomar rotina de treino com acompanhamento',
    whatsapp: '(11) 90000-0000',
    email: 'vanessa.moraes@exemplo.com',
    situacao: 'NOVA',
    pagamento: 'NAO_CONTROLADO',
    responsavelId: TREINADORA_AURORA.id,
    responsavelNome: TREINADORA_AURORA.nome,
    alunoId: null,
    aceitaEm: null,
    criadaEm: '2026-11-29T20:45:00-03:00',
    ultimaAtividadeEm: '2026-11-29T20:45:00-03:00',
    ciclo: 1,
    origem: 'ALUNO_DO_TIME',
    propostaPlanoNome: null,
    proximoRetorno: {
      id: 'ret-05',
      data: '2026-12-03',
      descricao: 'Agendar conversa inicial de apresentação',
      atrasado: false,
    },
    planoComercialId: PLANO_TRIMESTRAL.id,
    planoComercialNome: PLANO_TRIMESTRAL.nome,
    origemCadastro: 'LINK_PUBLICO', temRetornoEmDia: false,
    versao: 1,
    duplicidade: SEM_DUPLICIDADE,
  },
  {
    tentativasSemResposta: 0, destaques: [], primeirosPassos: null, chamarDeNovoEm: null,
    id: GUSTAVO_ID,
    nome: 'Gustavo Peixoto',
    objetivo: 'Preparação física e melhora de desempenho',
    whatsapp: '(11) 90000-0000',
    email: 'gustavo.peixoto@exemplo.com',
    situacao: 'EM_CONTATO',
    pagamento: 'NAO_CONTROLADO',
    responsavelId: TREINADORA_AURORA.id,
    responsavelNome: TREINADORA_AURORA.nome,
    alunoId: null,
    aceitaEm: null,
    criadaEm: '2026-11-25T17:15:00-03:00',
    ultimaAtividadeEm: '2026-11-28T11:30:00-03:00',
    ciclo: 1,
    origem: 'YOUTUBE',
    propostaPlanoNome: null,
    proximoRetorno: {
      id: 'ret-06',
      data: '2026-12-03',
      descricao: 'Apresentar opções do acompanhamento semestral',
      atrasado: false,
    },
    planoComercialId: PLANO_SEMESTRAL.id,
    planoComercialNome: PLANO_SEMESTRAL.nome,
    origemCadastro: 'LINK_PUBLICO', temRetornoEmDia: false,
    versao: 2,
    duplicidade: SEM_DUPLICIDADE,
  },
];

const DETALHE_RENATA: InscricaoDetalhe = {
  tentativasSemResposta: 0, destaques: [], chamarDeNovoEm: null,
  id: RENATA_ID,
  nome: 'Renata Azevedo',
  whatsapp: '(11) 90000-0000',
  email: 'renata.azevedo@exemplo.com',
  instagram: 'renata.azevedo',
  objetivo: 'Recomposição corporal e definição muscular',
  observacao: null,
  origemCadastro: 'LINK_PUBLICO',
  criadaPorNome: null,
  cobrancaOnline: null,
  provedoresDoLink: [],
  sexo: 'FEMININO',
  interesse: 'TREINO_E_DIETA',
  modalidadeDesejada: 'ONLINE',
  previsaoInicio: 'AGORA',
  origemInformada: 'INSTAGRAM',
  origemLink: null,
  origem: 'INSTAGRAM',
  cienciaEm: '2026-11-30T09:15:00-03:00',
  cienciaTexto: 'Usamos seus dados apenas para avaliar seu perfil e entrar em contato sobre o acompanhamento da Consultoria Aurora.',
  situacao: 'NOVA',
  ciclo: 1,
  motivoEncerramento: null,
  motivoDetalhe: null,
  encerradaEm: null,
  encerradaPorNome: null,
  pagamento: 'NAO_CONTROLADO',
  pagamentoConfirmadoPorNome: null,
  pagamentoConfirmadoEm: null,
  responsavelId: TREINADORA_AURORA.id,
  responsavelNome: TREINADORA_AURORA.nome,
  alunoId: null,
  aceitaEm: null,
  relacionadaA: null,
  proposta: {
    planoId: null,
    planoNome: null,
    modalidade: null,
    periodicidade: null,
    valorReferenciaCentavos: null,
    valorCentavos: null,
    condicoes: null,
    atualizadaEm: null,
    atualizadaPorNome: null,
  },
  planoComercialId: PLANO_TRIMESTRAL.id,
  planoComercialNome: PLANO_TRIMESTRAL.nome,
  criadaEm: '2026-11-30T09:15:00-03:00',
  atualizadaEm: '2026-11-30T09:15:00-03:00',
  ultimaAtividadeEm: '2026-11-30T09:15:00-03:00',
  versao: 1,
  duplicidade: SEM_DUPLICIDADE,
  notas: [
    {
      id: 'nota-renata-1',
      texto: 'Perfil alinhado ao acompanhamento trimestral online com treino e dieta.',
      autorId: TREINADORA_AURORA.id,
      autorNome: TREINADORA_AURORA.nome,
      criadaEm: '2026-11-30T10:05:00-03:00',
    },
  ],
  retornos: [
    {
      id: 'ret-01',
      descricao: 'Enviar proposta personalizada pelo WhatsApp',
      data: '2026-12-01',
      responsavelId: TREINADORA_AURORA.id,
      responsavelNome: TREINADORA_AURORA.nome,
      concluidoEm: null,
      concluidoPorNome: null,
      criadoEm: '2026-11-30T10:06:00-03:00',
      versao: 1,
    },
  ],
  eventos: [
    {
      id: 'ev-renata-1',
      tipo: 'CRIADA',
      ciclo: 1,
      de: null,
      para: 'NOVA',
      motivo: null,
      detalhe: null,
      autorNome: null,
      criadoEm: '2026-11-30T09:15:00-03:00',
    },
  ],
  respostas: {
    questionarioVersaoId: VERSAO_PERGUNTAS_INSCRICAO_ID,
    questionarioVersaoNumero: 2,
    modelo: PERGUNTAS_INSCRICAO_AURORA,
    respostas: {
      ja_treina: true,
      frequencia_semanal: '4_dias',
      local_treino: 'Academia completa próxima de casa',
      horario_preferido: 'manha',
      rotina_alimentar: 'Faço 4 refeições por dia e quero organizar melhor o jantar nos dias mais corridos.',
    },
  },
};

const DETALHE_HENRIQUE: InscricaoDetalhe = {
  tentativasSemResposta: 0, destaques: [], chamarDeNovoEm: null,
  id: HENRIQUE_ID,
  nome: 'Henrique Lopes',
  whatsapp: '(11) 90000-0000',
  email: 'henrique.lopes@exemplo.com',
  instagram: 'henrique.lopes',
  objetivo: 'Hipertrofia e organização da dieta',
  observacao: null,
  origemCadastro: 'LINK_PUBLICO',
  criadaPorNome: null,
  cobrancaOnline: null,
  provedoresDoLink: [],
  sexo: 'MASCULINO',
  interesse: 'TREINO_E_DIETA',
  modalidadeDesejada: 'ONLINE',
  previsaoInicio: 'AGORA',
  origemInformada: 'INDICACAO',
  origemLink: null,
  origem: 'INDICACAO',
  cienciaEm: '2026-11-27T16:40:00-03:00',
  cienciaTexto: 'Usamos seus dados apenas para avaliar seu perfil e entrar em contato sobre o acompanhamento da Consultoria Aurora.',
  situacao: 'EM_NEGOCIACAO',
  ciclo: 1,
  motivoEncerramento: null,
  motivoDetalhe: null,
  encerradaEm: null,
  encerradaPorNome: null,
  pagamento: 'CONFIRMADO_MANUAL',
  pagamentoConfirmadoPorNome: TREINADORA_AURORA.nome,
  pagamentoConfirmadoEm: '2026-11-30T11:20:00-03:00',
  responsavelId: TREINADORA_AURORA.id,
  responsavelNome: TREINADORA_AURORA.nome,
  alunoId: null,
  aceitaEm: null,
  relacionadaA: null,
  proposta: {
    planoId: PLANO_TRIMESTRAL.id,
    planoNome: PLANO_TRIMESTRAL.nome,
    modalidade: 'ONLINE',
    periodicidade: 'TRIMESTRAL',
    valorReferenciaCentavos: 89700,
    valorCentavos: 89700,
    condicoes: 'Acompanhamento completo de treino e dieta com revisões quinzenais.',
    atualizadaEm: '2026-11-28T15:00:00-03:00',
    atualizadaPorNome: TREINADORA_AURORA.nome,
  },
  planoComercialId: PLANO_TRIMESTRAL.id,
  planoComercialNome: PLANO_TRIMESTRAL.nome,
  criadaEm: '2026-11-27T16:40:00-03:00',
  atualizadaEm: '2026-11-30T11:20:00-03:00',
  ultimaAtividadeEm: '2026-11-30T11:20:00-03:00',
  versao: 3,
  duplicidade: SEM_DUPLICIDADE,
  notas: [
    {
      id: 'nota-henrique-1',
      texto: 'Pagamento do trimestre confirmado; pronto para cadastro e envio da anamnese inicial.',
      autorId: TREINADORA_AURORA.id,
      autorNome: TREINADORA_AURORA.nome,
      criadaEm: '2026-11-30T11:20:00-03:00',
    },
  ],
  retornos: [],
  eventos: [
    {
      id: 'ev-henrique-1',
      tipo: 'CRIADA',
      ciclo: 1,
      de: null,
      para: 'NOVA',
      motivo: null,
      detalhe: null,
      autorNome: null,
      criadoEm: '2026-11-27T16:40:00-03:00',
    },
    {
      id: 'ev-henrique-2',
      tipo: 'PAGAMENTO',
      ciclo: 1,
      de: 'AGUARDANDO',
      para: 'CONFIRMADO_MANUAL',
      motivo: null,
      detalhe: null,
      autorNome: TREINADORA_AURORA.nome,
      criadoEm: '2026-11-30T11:20:00-03:00',
    },
  ],
  respostas: {
    questionarioVersaoId: VERSAO_PERGUNTAS_INSCRICAO_ID,
    questionarioVersaoNumero: 2,
    modelo: PERGUNTAS_INSCRICAO_AURORA,
    respostas: {
      ja_treina: true,
      frequencia_semanal: '5_dias',
      local_treino: 'Academia de musculação completa',
      horario_preferido: 'noite',
      rotina_alimentar: 'Consigo preparar marmitas para a semana e quero ajustar calorias e proteína.',
    },
  },
};

const CONTAGENS_INTERESSADOS: ContagensInscricoes = {
  porSituacao: { NOVA: 2, EM_CONTATO: 2, EM_NEGOCIACAO: 2, ACEITA: 4, RECUSADA: 1, DESISTIU: 1 },
  abertas: 6,
  encerradas: 2,
  todas: 12,
  retornosAtrasados: 0,
  retornosHoje: 1,
  valorPropostasPorSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0, ACEITA: 0, RECUSADA: 0, DESISTIU: 0 },
};

const RETORNOS_PENDENTES_AURORA: RetornoPendente[] = [
  {
    id: 'ret-02',
    inscricaoId: HENRIQUE_ID,
    inscricaoNome: 'Henrique Lopes',
    situacao: 'EM_NEGOCIACAO',
    descricao: 'Confirmar entrada e liberar convite do app',
    data: HOJE_DATA,
    responsavelId: TREINADORA_AURORA.id,
    responsavelNome: TREINADORA_AURORA.nome,
    concluidoEm: null,
    concluidoPorNome: null,
    criadoEm: '2026-11-29T18:00:00-03:00',
    versao: 1,
    atrasado: false,
  },
  {
    id: 'ret-01',
    inscricaoId: RENATA_ID,
    inscricaoNome: 'Renata Azevedo',
    situacao: 'NOVA',
    descricao: 'Enviar proposta personalizada pelo WhatsApp',
    data: '2026-12-01',
    responsavelId: TREINADORA_AURORA.id,
    responsavelNome: TREINADORA_AURORA.nome,
    concluidoEm: null,
    concluidoPorNome: null,
    criadoEm: '2026-11-30T10:06:00-03:00',
    versao: 1,
    atrasado: false,
  },
];

const OPCOES_ANAMNESE_AURORA: OpcaoQuestionario[] = [
  { id: ANAMNESE_PADRAO_ID, nome: 'Anamnese inicial da Consultoria Aurora', padrao: true },
];

const PAGINA_PUBLICA_AURORA: InscricaoPublica = {
  consultoria: {
    ...MARCA_AURORA,
    corPrimaria: COR_MARCA_AURORA,
    logoUrl: `/publico/inscricoes/${CODIGO_INSCRICAO_AURORA}/logo`,
    redes: {
      instagram: 'https://instagram.com/consultoria.aurora',
      youtube: 'https://youtube.com/@consultoriaaurora',
      site: 'https://consultoriaaurora.exemplo.com',
    },
  },
  texto: 'Usamos seus dados apenas para avaliar seu perfil e entrar em contato sobre o acompanhamento da Consultoria Aurora.',
  textoVersao: 'v1',
  aberta: true,
  campos: ['EMAIL', 'SEXO', 'OBJETIVO', 'INTERESSE', 'MODALIDADE', 'PREVISAO_INICIO', 'ORIGEM'],
  perguntas: {
    versaoId: VERSAO_PERGUNTAS_INSCRICAO_ID,
    conteudo: PERGUNTAS_INSCRICAO_AURORA,
  },
  planos: PLANOS_PAGINA_AURORA,
  mostrarPrecoDosPlanos: true,
};

function rotasBaseInteressados(extra: RespostasApi = {}): RespostasApi {
  return {
    'GET /responsaveis': { corpo: [{ id: TREINADORA_AURORA.id, nome: TREINADORA_AURORA.nome }] },
    'GET /inscricoes/configuracao': {
      corpo: {
        aberta: true,
        codigo: CODIGO_INSCRICAO_AURORA,
        link: `https://overtraining.app/inscricao/${CODIGO_INSCRICAO_AURORA}`,
        responsavelId: TREINADORA_AURORA.id,
        texto: PAGINA_PUBLICA_AURORA.texto,
        camposOcultos: [],
        versao: 2,
        mostrarPrecoDosPlanos: true,
      },
    },
    'GET /inscricoes/links': {
      corpo: [
        {
          id: 'q-link-padrao',
          nome: 'Inscrição',
          padrao: true,
          aberta: true,
          codigo: CODIGO_INSCRICAO_AURORA,
          link: `https://overtraining.app/inscricao/${CODIGO_INSCRICAO_AURORA}`,
          responsavelId: TREINADORA_AURORA.id,
          proximoQuestionarioId: null,
          texto: PAGINA_PUBLICA_AURORA.texto,
          camposOcultos: [],
          versao: 2,
        },
      ],
    },
    'GET /inscricoes/contagens': { corpo: CONTAGENS_INTERESSADOS },
    'GET /inscricoes/retornos': { corpo: RETORNOS_PENDENTES_AURORA },
    'GET /inscricoes': { corpo: { itens: INTERESSADOS_AURORA, total: INTERESSADOS_AURORA.length } },
    'GET /inscricoes/planos-de-referencia': { corpo: PLANOS_REFERENCIA_AURORA },
    'GET /questionarios/opcoes': { corpo: OPCOES_ANAMNESE_AURORA },
    [`GET /inscricoes/${RENATA_ID}`]: { corpo: DETALHE_RENATA },
    [`GET /inscricoes/${HENRIQUE_ID}`]: { corpo: DETALHE_HENRIQUE },
    [`GET /inscricoes/${RENATA_ID}/semelhantes`]: { corpo: { inscricoes: [], aluno: null } },
    [`GET /inscricoes/${HENRIQUE_ID}/semelhantes`]: { corpo: { inscricoes: [], aluno: null } },
    ...extra,
  };
}

export function registrarCapturasAcompanhamento(test: typeof import('@playwright/test').test): void {
  test('07 - Editor de questionário de atualização em 3 colunas', async ({ page }) => {
    const api = await prepararTreinadoraAurora(page, {
      rotasExtras: {
        [`GET /questionarios/${QUESTIONARIO_ATUALIZACAO_ID}`]: { corpo: QUESTIONARIO_ATUALIZACAO_DETALHE },
      },
    });

    const rota = `/treinador/planejamento/questionario/${QUESTIONARIO_ATUALIZACAO_ID}`;
    await page.goto(rota);
    await expect(page.getByRole('heading', { name: 'Questionário de atualização', level: 1 })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Seções do questionário' })).toBeVisible();
    await expect(page.getByTestId('previa-ao-vivo')).toBeVisible();

    const perguntaSono = page.getByRole('button', { name: /^Pergunta 2: Qualidade do sono na semana/ });
    await perguntaSono.click();
    await expect(perguntaSono).toHaveAccessibleName(/, aberto$/);

    await page.evaluate(() => {
      window.scrollTo(0, 0);
      for (const el of Array.from(document.querySelectorAll('*'))) {
        if (el instanceof HTMLElement && el.scrollTop > 0) {
          el.scrollTop = 0;
        }
      }
    });

    await salvarCapturaMarketing(page, {
      arquivo: '07-atualizacao-questionario-1920-escuro.png',
      ordem: '07',
      tela: 'Editor de questionário de atualização',
      rota,
      estado: 'Questionário publicado v2 em 3 colunas alinhadas no topo (índice, Seção 1 com pergunta expandida e prévia ao vivo)',
      api,
    });
  });

  test('08 - Configurações de regras de atenção com 5 regras ligadas', async ({ page }) => {
    const api = await prepararTreinadoraAurora(page, {
      rotasExtras: {
        'GET /regras-de-atencao': { corpo: REGRAS_ATENCAO_AURORA },
      },
    });

    const rota = '/treinador/configuracoes/regras-de-atencao';
    await page.goto(rota);
    await expect(page.getByRole('heading', { level: 1, name: 'Regras de atenção' })).toBeVisible();
    await expect(page.getByText('5 de 9 ligadas')).toBeVisible();
    await expect(page.getByText('Alterações não salvas')).toHaveCount(0);

    await salvarCapturaMarketing(page, {
      arquivo: '08-regras-de-atencao-1920-escuro.png',
      ordem: '08',
      tela: 'Regras de atenção',
      rota,
      estado: '5 regras de atenção ligadas e configuradas sem alterações pendentes',
      api,
    });
  });

  test('09 - Lista de atualizações com selos de pontos de atenção', async ({ page }) => {
    const api = await prepararTreinadoraAurora(page, {
      rotasExtras: {
        'GET /responsaveis': { corpo: [{ id: TREINADORA_AURORA.id, nome: TREINADORA_AURORA.nome }] },
        'GET /atualizacoes/pagina': { corpo: { itens: ATUALIZACOES_PARA_REVISAR, total: ATUALIZACOES_PARA_REVISAR.length } },
        'GET /atualizacoes/contagens': { corpo: { PARA_REVISAR: 5, ATRASADAS: 1, AVISARAM_ATRASO: 0, PROXIMAS: 3 } },
        'GET /atualizacoes': { corpo: ATUALIZACOES_PARA_REVISAR },
      },
    });

    const rota = '/treinador/atualizacoes?situacao=PARA_REVISAR';
    await page.goto(rota);
    await expect(page.getByRole('heading', { level: 1, name: 'Atualizações' })).toBeVisible();
    await expect(page.getByText('2 pontos de atenção', { exact: true })).toBeVisible();
    await expect(page.getByText('1 ponto de atenção', { exact: true })).toBeVisible();
    await expect(page.getByText(ALUNO_LARISSA.nome)).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: '09-alunos-com-atencao-1920-escuro.png',
      ordem: '09',
      tela: 'Atualizações para revisar com pontos de atenção',
      rota,
      estado: '5 atualizações enviadas para revisar, com selos de 2 pontos em Camila Rocha e 1 ponto em Pedro Henrique Costa',
      observacaoRelatorio:
        'No produto, os avisos das regras de atenção aparecem na lista /treinador/atualizacoes (selo por atualização e filtro dedicado) e na revisão da atualização, e não em /treinador/alunos.',
      api,
    });
  });

  test('10 - Evolução do aluno com gráfico de peso e gráfico de avaliação física', async ({ page }) => {
    const api = await prepararTreinadoraAurora(page, {
      rotasExtras: {
        [`GET /alunos/${ALUNO_LUCAS.id}`]: { corpo: FICHA_LUCAS },
        [`GET /alunos/${ALUNO_LUCAS.id}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
        [`GET /alunos/${ALUNO_LUCAS.id}/pastas`]: { corpo: [] },
        [`GET /alunos/${ALUNO_LUCAS.id}/pastas/vigente`]: { corpo: { pasta: null } },
        [`GET /alunos/${ALUNO_LUCAS.id}/pesos`]: { corpo: PESOS_LUCAS },
        [`GET /alunos/${ALUNO_LUCAS.id}/avaliacoes-fisicas`]: { corpo: AVALIACOES_LUCAS },
        [`GET /alunos/${ALUNO_LUCAS.id}/fotos`]: { corpo: [] },
        [`GET /alunos/${ALUNO_LUCAS.id}/execucoes`]: { corpo: [] },
        [`GET /alunos/${ALUNO_LUCAS.id}/notas-de-exercicio`]: { corpo: { notas: [] } },
        [`GET /alunos/${ALUNO_LUCAS.id}/sessoes-concluidas`]: { corpo: { sessoes: [] } },
      },
    });

    const rota = `/treinador/alunos/${ALUNO_LUCAS.id}?aba=evolucao`;
    await page.goto(rota);
    await expect(page.getByRole('heading', { name: 'Peso', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Avaliação física', exact: true })).toBeVisible();

    await expect(page.getByRole('img', { name: /^Gráfico de peso com 8 registros/ })).toBeVisible();
    await expect(page.getByRole('img', { name: /^Gráfico de Braço direito/ })).toBeVisible();

    await page.getByRole('heading', { name: 'Peso', exact: true }).evaluate((el) => {
      let pai = el.parentElement;
      while (pai && pai !== document.body) {
        const estilo = getComputedStyle(pai);
        if ((estilo.overflowY === 'auto' || estilo.overflowY === 'scroll') && pai.scrollHeight > pai.clientHeight) {
          const rectEl = el.getBoundingClientRect();
          const rectPai = pai.getBoundingClientRect();
          pai.scrollTop = Math.max(0, pai.scrollTop + (rectEl.top - rectPai.top) + 140);
          return;
        }
        pai = pai.parentElement;
      }
      el.scrollIntoView({ block: 'start', behavior: 'instant' });
    });

    await salvarCapturaMarketing(page, {
      arquivo: '10-evolucao-aluno-1920-escuro.png',
      ordem: '10',
      tela: 'Evolução do aluno',
      rota,
      estado: 'Aba Evolução de Lucas Almeida com gráfico de peso (8 semanas, meta ganhar) e gráfico de avaliação física (4 datas) visíveis',
      api,
    });
  });

  test('11 - Lista de interessados com folha da inscrição exibindo respostas', async ({ page }) => {
    const api = await prepararTreinadoraAurora(page, {
      rotasExtras: rotasBaseInteressados(),
    });

    const rota = '/treinador/interessados';
    await page.goto(rota);
    await expect(page.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();
    await expect(page.getByText('Renata Azevedo', { exact: true })).toBeVisible();

    await page
      .getByRole('table', { name: 'Inscrições' })
      .getByRole('button', { name: 'Abrir inscrição de Renata Azevedo' })
      .click();
    await expect(page.getByText('Respostas às perguntas da página', { exact: true })).toBeVisible();
    await page.getByText('Respostas às perguntas da página', { exact: true }).scrollIntoViewIfNeeded();
    await expect(page.getByText('Academia completa próxima de casa', { exact: true })).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: '11-interessados-lista-1920-escuro.png',
      ordem: '11',
      tela: 'Interessados com folha da inscrição aberta',
      rota,
      estado: '6 interessados na lista com a folha de Renata Azevedo aberta exibindo respostas completas às perguntas da consultoria',
      api,
    });
  });

  test('12 - Página pública de inscrição (Parte 2 - Sobre você)', async ({ page }) => {
    const api = await prepararPublicoAurora(page, {
      [`GET /publico/inscricoes/${CODIGO_INSCRICAO_AURORA}`]: { corpo: PAGINA_PUBLICA_AURORA },
      [`POST /publico/inscricoes/${CODIGO_INSCRICAO_AURORA}`]: { status: 202, corpo: { mensagem: 'Recebemos sua inscrição.' } },
    });

    const rota = `/inscricao/${CODIGO_INSCRICAO_AURORA}`;
    await page.goto(rota);
    await expect(page.getByRole('heading', { name: 'Quero ser aluno', level: 1 })).toBeVisible();

    await page.getByLabel('Nome').fill('Daniela Monteiro');
    await page.getByLabel('WhatsApp com DDD').fill('');
    await page.getByLabel('WhatsApp com DDD').pressSequentially('11900000000');
    await page.getByLabel('E-mail (opcional)').fill('daniela.monteiro@exemplo.com');
    await page.getByRole('button', { name: 'Continuar' }).click();

    await expect(page.getByRole('heading', { name: 'Sobre você', level: 2 })).toBeVisible();
    await page.getByLabel('Objetivo (opcional)').fill('Ganhar massa magra e manter constância nos treinos');

    await page.getByRole('radiogroup', { name: /^Já treina atualmente\?/ }).getByRole('radio', { name: 'Sim', exact: true }).click();
    await page.getByRole('radiogroup', { name: /^Quantos dias por semana consegue treinar\?/ }).getByRole('radio', { name: '4 dias', exact: true }).click();
    await page.getByLabel(/^Onde você treina\?/).fill('Academia completa de musculação');
    await page.getByRole('radiogroup', { name: /^Melhor horário para treinar/ }).getByRole('radio', { name: 'Manhã', exact: true }).click();
    await page
      .getByLabel(/^Como está a sua alimentação no dia a dia\?/)
      .fill('Faço 4 refeições principais em casa e levo marmita para o trabalho.');

    const grupoPlanos = page.getByRole('radiogroup', { name: 'Qual plano combinou? (opcional)' });
    await grupoPlanos.getByRole('radio', { name: /Acompanhamento Trimestral/ }).click();
    await expect(grupoPlanos.getByRole('radio', { name: /Acompanhamento Trimestral/ })).toHaveAttribute('aria-checked', 'true');

    await salvarCapturaMarketing(page, {
      arquivo: '12-interessados-inscricao-1920-escuro.png',
      ordem: '12',
      tela: 'Página pública de inscrição (Parte 2)',
      rota,
      estado: 'Parte 2 ("Sobre você") preenchida com respostas às perguntas personalizadas e plano Acompanhamento Trimestral selecionado',
      api,
    });
  });

  test('13 - Interessado aceito exibindo convite de acesso gerado', async ({ page }) => {
    let aceito = false;
    const respostaAceite: AceiteInscricao = {
      id: HENRIQUE_ID,
      alunoId: HENRIQUE_NOVO_ALUNO_ID,
      convite: {
        codigo: 'aurora-7k9m2x4p',
        link: 'https://overtraining.app/convite#codigo=aurora-7k9m2x4p',
        expiraEm: '2026-12-07T14:30:00-03:00',
      },
      anamneseId: 'an100000-0000-4000-8000-000000000013',
      aceitaSemCobranca: false,
      planoComercialId: PLANO_TRIMESTRAL.id,
      planoComercialNome: PLANO_TRIMESTRAL.nome,
    };

    const api = await prepararTreinadoraAurora(page, {
      rotasExtras: rotasBaseInteressados({
        'GET /inscricoes': (_p, route) => {
          const itens = aceito ? INTERESSADOS_AURORA.filter((i) => i.id !== HENRIQUE_ID) : INTERESSADOS_AURORA;
          return json(route, { itens, total: itens.length });
        },
        'GET /inscricoes/contagens': (_p, route) =>
          json(
            route,
            aceito
              ? {
                  porSituacao: { NOVA: 2, EM_CONTATO: 2, EM_NEGOCIACAO: 1, ACEITA: 5, RECUSADA: 1, DESISTIU: 1 },
                  abertas: 5,
                  encerradas: 2,
                  todas: 12,
                  retornosAtrasados: 0,
                  retornosHoje: 0,
                }
              : CONTAGENS_INTERESSADOS,
          ),
        'GET /inscricoes/retornos': (_p, route) =>
          json(route, aceito ? RETORNOS_PENDENTES_AURORA.filter((r) => r.inscricaoId !== HENRIQUE_ID) : RETORNOS_PENDENTES_AURORA),
        [`POST /inscricoes/${HENRIQUE_ID}/aceitar`]: (_p, route) => {
          aceito = true;
          return json(route, respostaAceite);
        },
        [`GET /alunos/${HENRIQUE_NOVO_ALUNO_ID}/contratacoes`]: { corpo: [] },
        'GET /financeiro/planos': { corpo: PLANOS_FINANCEIRO_AURORA },
      }),
    });

    const rota = '/treinador/interessados';
    await page.goto(rota);
    await expect(page.getByRole('heading', { name: 'Interessados', level: 1 })).toBeVisible();

    await page.getByRole('button', { name: 'Abrir inscrição de Henrique Lopes' }).click();
    await expect(page.getByRole('button', { name: 'Aceitar', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Aceitar', exact: true }).click();

    const dialogo = page.getByRole('alertdialog', { name: 'Aceitar inscrição?' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('checkbox', { name: 'Enviar convite de acesso ao app' })).toBeChecked();
    await expect(dialogo.getByRole('radio', { name: /Anamnese inicial da Consultoria Aurora/ })).toHaveAttribute('aria-checked', 'true');
    await dialogo.getByRole('button', { name: 'Aceitar e cadastrar', exact: true }).click();

    await expect(page.getByText('Aluno cadastrado', { exact: true })).toBeVisible();
    await expect(page.getByText('Convite de acesso gerado', { exact: true })).toBeVisible();
    await expect(page.getByText('Link do convite', { exact: true })).toBeVisible();
    await expect(page.getByText('Anamnese enviada', { exact: true })).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: '13-interessado-aceito-1920-escuro.png',
      ordem: '13',
      tela: 'Interessado aceito com convite gerado',
      rota,
      estado: 'Folha exibindo ResultadoDoAceite de Henrique Lopes com aluno cadastrado, convite de acesso gerado, link do convite e anamnese enviada',
      api,
    });
  });
}
