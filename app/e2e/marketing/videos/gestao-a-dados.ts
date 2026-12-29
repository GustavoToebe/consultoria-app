/**
 * Dados fictícios da Consultoria Aurora para os fluxos do grupo `gestao-a` (P09, P10, P11, P12, P13). Copiados de
 * `fatia-02-acompanhamento.ts` e `fatia-03-gestao.ts` (que só exportam os `registrar…`) e ajustados a cada fluxo.
 */
import type { AvaliacaoFisica } from '../../../src/api/avaliacaoFisicaTipos';
import type { ContratoDetalhe, ContratoDoAlunoDetalhe, ModeloDeContrato } from '../../../src/api/contratos';
import type { CobrancaResponse, Lembretes, Painel, PlanoResponse } from '../../../src/api/financeiroTipos';
import type {
  AceiteInscricao, ContagensInscricoes, InscricaoDetalhe, InscricaoPublica, InscricaoResumo, PlanoDaPagina, PlanoDeReferencia,
  RetornoPendente,
} from '../../../src/api/inscricoesTipos';
import type {
  AlunoDetalhe, Atualizacao, AtualizacaoDaLista, ConteudoQuestionario, OpcaoQuestionario, RegistroPeso, RegrasDeAtencaoResposta,
} from '../../../src/api/tipos';
import { medidasVazias } from '../../../src/dominio/avaliacaoFisica';
import {
  ALUNO_CAMILA, ALUNO_LUCAS, ALUNOS_AURORA, COR_MARCA_AURORA, HOJE_DATA, MARCA_AURORA, TREINADORA_AURORA,
} from '../seed-base-aurora';

// =====================================================================================================================
// P09 · Regras de atenção
// =====================================================================================================================

export const QUESTIONARIO_ATUALIZACAO_ID = 'q1000000-0000-4000-8000-000000000007';
const QUESTIONARIO_REF = { id: QUESTIONARIO_ATUALIZACAO_ID, nome: 'Check-in quinzenal da Consultoria Aurora' };

export const CONTEUDO_ATUALIZACAO: ConteudoQuestionario = {
  formato: 2,
  instrucoes: ['Responda em jejum, no mesmo dia da semana sempre que possível.'],
  secoes: [
    {
      uid: 'sec-rotina',
      titulo: 'Rotina e recuperação',
      perguntas: [
        { id: 'peso', tipo: 'PESO', rotulo: 'Peso em jejum (kg)', obrigatoria: true },
        {
          id: 'sono', tipo: 'NOTA', rotulo: 'Qualidade do sono na semana', rotuloCurto: 'Sono', obrigatoria: true, destaque: true,
          ajuda: '0 = muito ruim, 10 = reparador todas as noites.', min: 0, max: 10,
        },
        {
          id: 'energia', tipo: 'NOTA', rotulo: 'Disposição e energia nos treinos', rotuloCurto: 'Energia', obrigatoria: true,
          destaque: true, min: 0, max: 10,
        },
      ],
    },
    {
      uid: 'sec-aderencia',
      titulo: 'Aderência e sinais físicos',
      perguntas: [
        {
          id: 'aderencia_dieta', tipo: 'ESCOLHA_UNICA', rotulo: 'Aderência ao plano alimentar', rotuloCurto: 'Dieta', obrigatoria: true,
          destaque: true,
          opcoes: [
            { id: 'integral', rotulo: 'Segui integralmente' },
            { id: 'maior_parte', rotulo: 'Segui na maior parte dos dias' },
            { id: 'parcial', rotulo: 'Tive dificuldades na semana' },
          ],
        },
        {
          id: 'dor_articular', tipo: 'SIM_NAO', rotulo: 'Sentiu algum desconforto articular nos treinos?', rotuloCurto: 'Dor articular',
          obrigatoria: true, destaque: true,
        },
        {
          id: 'detalhe_dor', tipo: 'TEXTO_LONGO', rotulo: 'Descreva o local e o movimento em que percebeu o desconforto',
          obrigatoria: false, mostrarSe: { perguntaId: 'dor_articular', valores: ['sim'] },
        },
      ],
    },
  ],
};

/** Duas regras ligadas (sono 5 ou menos e resposta Sim na dor); as outras desligadas ou sem linha. */
export const REGRAS_INICIAIS: RegrasDeAtencaoResposta = {
  versao: 4,
  teto: 50,
  perguntas: [
    { perguntaId: 'sono', tipo: 'NOTA', rotulo: 'Qualidade do sono na semana', escala: { min: 0, max: 10 }, questionarios: [QUESTIONARIO_REF] },
    { perguntaId: 'energia', tipo: 'NOTA', rotulo: 'Disposição e energia nos treinos', escala: { min: 0, max: 10 }, questionarios: [QUESTIONARIO_REF] },
    { perguntaId: 'dor_articular', tipo: 'SIM_NAO', rotulo: 'Sentiu algum desconforto articular nos treinos?', escala: null, questionarios: [QUESTIONARIO_REF] },
  ],
  regras: [
    { id: 'r1000000-0000-4000-8000-000000000001', tipo: 'NOTA_ABAIXO', perguntaId: 'sono', limite: 5, ativa: true },
    { id: 'r1000000-0000-4000-8000-000000000003', tipo: 'SIM', perguntaId: 'dor_articular', limite: null, ativa: true },
  ],
};

const ALUNO_PEDRO = ALUNOS_AURORA[2];
const ALUNO_JULIANA = ALUNOS_AURORA[3];
const ALUNO_GABRIEL = ALUNOS_AURORA[4];
const ALUNO_LARISSA = ALUNOS_AURORA[7];

export const ATUALIZACAO_CAMILA_ID = 'at100000-0000-4000-8000-000000000001';

const linhaDaAtualizacao = (n: number, aluno: { id: string; nome: string }, data: string, dias: number, pontos: number): AtualizacaoDaLista => ({
  id: `at100000-0000-4000-8000-00000000000${n}`,
  pastaId: `pa100000-0000-4000-8000-00000000000${n}`,
  alunoId: aluno.id,
  nomeAluno: aluno.nome,
  dataAtualizacao: data,
  fase: 'ENVIADA',
  diasParaData: dias,
  diasDeAtraso: 0,
  atrasoAte: null,
  pontosDeAtencao: pontos,
});

export const ATUALIZACOES_PARA_REVISAR: AtualizacaoDaLista[] = [
  linhaDaAtualizacao(1, ALUNO_CAMILA, HOJE_DATA, 0, 2),
  linhaDaAtualizacao(2, ALUNO_PEDRO, '2026-11-29', -1, 1),
  linhaDaAtualizacao(3, ALUNO_JULIANA, '2026-11-29', -1, 0),
  linhaDaAtualizacao(4, ALUNO_GABRIEL, '2026-11-28', -2, 0),
  linhaDaAtualizacao(5, ALUNO_LARISSA, '2026-11-27', -3, 0),
];

/** Revisão da Camila: sono 4 (regra "5 ou menos") e Sim na dor articular = 2 pontos, os mesmos do selo da lista. */
export const DETALHE_CAMILA: Atualizacao = {
  id: ATUALIZACAO_CAMILA_ID,
  pastaId: 'pa100000-0000-4000-8000-000000000001',
  alunoId: ALUNO_CAMILA.id,
  nomeAluno: ALUNO_CAMILA.nome,
  dataAtualizacao: HOJE_DATA,
  fase: 'ENVIADA',
  diasParaData: 0,
  diasDeAtraso: 0,
  atrasoAte: null,
  atrasoMotivo: null,
  questionarioVersaoNumero: 2,
  questionarioVersaoId: 'v1000000-0000-4000-8000-000000000007',
  questionarioNome: QUESTIONARIO_REF.nome,
  modelo: CONTEUDO_ATUALIZACAO,
  respostas: {
    peso: 63.8,
    sono: 4,
    energia: 6,
    aderencia_dieta: 'maior_parte',
    dor_articular: true,
    detalhe_dor: 'Leve incômodo no joelho direito no agachamento livre, na descida.',
  },
  enviadaEm: '2026-11-30T08:12:00-03:00',
  feedback: null,
  versao: 1,
  resumo: { diasComTreino: 9, mediaDiasPorSemana: 4.5, pesoAnterior: 64.3 },
  atencao: [
    { tipo: 'NOTA_ABAIXO', perguntaId: 'sono', limiteVigente: 5, valorObservado: 4 },
    { tipo: 'SIM', perguntaId: 'dor_articular', limiteVigente: null, valorObservado: null },
  ],
};

// =====================================================================================================================
// P11 · Do link de inscrição ao aluno
// =====================================================================================================================

export const CODIGO_INSCRICAO = 'consultoria-aurora';
const VERSAO_PERGUNTAS_INSCRICAO_ID = 'v1000000-0000-4000-8000-000000000011';
const ANAMNESE_PADRAO_ID = 'q1000000-0000-4000-8000-000000000099';

const PLANO_MENSAL: PlanoDaPagina = { id: 'p1000000-0000-4000-8000-000000000001', nome: 'Consultoria Mensal', periodicidade: 'MENSAL', valorCentavos: 34900 };
const PLANO_TRIMESTRAL: PlanoDaPagina = { id: 'p1000000-0000-4000-8000-000000000002', nome: 'Acompanhamento Trimestral', periodicidade: 'TRIMESTRAL', valorCentavos: 89700 };
const PLANO_SEMESTRAL: PlanoDaPagina = { id: 'p1000000-0000-4000-8000-000000000003', nome: 'Acompanhamento Semestral', periodicidade: 'SEMESTRAL', valorCentavos: 165000 };
const PLANOS_PAGINA: PlanoDaPagina[] = [PLANO_MENSAL, PLANO_TRIMESTRAL, PLANO_SEMESTRAL];

export const PLANOS_REFERENCIA: PlanoDeReferencia[] = PLANOS_PAGINA.map((p) => ({
  id: p.id, nome: p.nome, periodicidade: p.periodicidade, valorCentavos: p.valorCentavos ?? 0,
}));

export const PLANOS_FINANCEIRO_INSCRICAO: PlanoResponse[] = PLANOS_PAGINA.map((p) => ({
  id: p.id, nome: p.nome, valorCentavos: p.valorCentavos ?? 0, periodicidade: p.periodicidade, arquivado: false,
  criadoEm: '2026-06-01T12:00:00-03:00', versao: 1, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null,
  incluiTreino: true, incluiDieta: true,
}));

const PERGUNTAS_INSCRICAO: ConteudoQuestionario = {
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
          id: 'frequencia_semanal', tipo: 'ESCOLHA_UNICA', rotulo: 'Quantos dias por semana consegue treinar?', obrigatoria: true,
          opcoes: [{ id: '3_dias', rotulo: '3 dias' }, { id: '4_dias', rotulo: '4 dias' }, { id: '5_dias', rotulo: '5 dias ou mais' }],
        },
        { id: 'local_treino', tipo: 'TEXTO', rotulo: 'Onde você treina?', obrigatoria: true, mostrarSe: { perguntaId: 'ja_treina', valores: ['sim'] } },
        {
          id: 'horario_preferido', tipo: 'ESCOLHA_UNICA', rotulo: 'Melhor horário para treinar', obrigatoria: false,
          opcoes: [{ id: 'manha', rotulo: 'Manhã' }, { id: 'tarde', rotulo: 'Tarde' }, { id: 'noite', rotulo: 'Noite' }],
        },
      ],
    },
    {
      uid: 'sec-insc-alimentacao',
      titulo: 'Alimentação e rotina',
      perguntas: [{ id: 'rotina_alimentar', tipo: 'TEXTO_LONGO', rotulo: 'Como está a sua alimentação no dia a dia?', obrigatoria: false }],
    },
  ],
};

const TEXTO_DA_PAGINA = 'Usamos seus dados apenas para avaliar seu perfil e entrar em contato sobre o acompanhamento da Consultoria Aurora.';

export const PAGINA_PUBLICA: InscricaoPublica = {
  consultoria: {
    ...MARCA_AURORA,
    corPrimaria: COR_MARCA_AURORA,
    logoUrl: `/publico/inscricoes/${CODIGO_INSCRICAO}/logo`,
    redes: {
      instagram: 'https://instagram.com/consultoria.aurora',
      youtube: 'https://youtube.com/@consultoriaaurora',
      site: 'https://consultoriaaurora.exemplo.com',
    },
  },
  texto: TEXTO_DA_PAGINA,
  textoVersao: 'v1',
  aberta: true,
  campos: ['EMAIL', 'SEXO', 'OBJETIVO', 'INTERESSE', 'MODALIDADE', 'PREVISAO_INICIO', 'ORIGEM'],
  perguntas: { versaoId: VERSAO_PERGUNTAS_INSCRICAO_ID, conteudo: PERGUNTAS_INSCRICAO },
  planos: PLANOS_PAGINA,
  mostrarPrecoDosPlanos: true,
};

/** A pessoa que preenche a página pública e vira aluna no fim do P11 (os mesmos dados em todos os quadros). */
export const INTERESSADA = {
  id: 'in100000-0000-4000-8000-000000000007',
  novoAlunoId: 'a1000000-0000-4000-8000-000000000198',
  nome: 'Daniela Monteiro',
  whatsappDigitos: '11900000000',
  whatsapp: '(11) 90000-0000',
  email: 'daniela.monteiro@exemplo.com',
  objetivo: 'Ganhar massa magra e manter constância nos treinos',
  localTreino: 'Academia completa de musculação',
  rotinaAlimentar: 'Faço 4 refeições principais em casa e levo marmita para o trabalho.',
  criadaEm: '2026-11-30T14:18:00-03:00',
} as const;

const SEM_DUPLICIDADE = { alunoExistente: false, alunoId: null, outrasInscricoesAbertas: 0, outrasInscricoesAnteriores: 0 };

function resumoInteressado(
  id: string, nome: string, objetivo: string, situacao: InscricaoResumo['situacao'], origem: InscricaoResumo['origem'],
  criadaEm: string, plano: PlanoDaPagina, retorno: { data: string; descricao: string } | null, versao = 1,
): InscricaoResumo {
  return {
    tentativasSemResposta: 0, destaques: [], primeirosPassos: null, chamarDeNovoEm: null,
    id, nome, objetivo, whatsapp: '(11) 90000-0000', email: `${nome.toLowerCase().split(' ').join('.').normalize('NFD').replace(/[̀-ͯ]/g, '')}@exemplo.com`,
    situacao, pagamento: 'NAO_CONTROLADO', responsavelId: TREINADORA_AURORA.id, responsavelNome: TREINADORA_AURORA.nome,
    alunoId: null, aceitaEm: null, criadaEm, ultimaAtividadeEm: criadaEm, ciclo: 1, origem, propostaPlanoNome: null,
    proximoRetorno: retorno ? { id: `ret-${id.slice(-2)}`, ...retorno, atrasado: false } : null,
    planoComercialId: plano.id, planoComercialNome: plano.nome, versao, duplicidade: SEM_DUPLICIDADE, origemCadastro: 'LINK_PUBLICO', temRetornoEmDia: false,
  };
}

/** Pagamento confirmado à mão às 14:26 (pagou pelo WhatsApp): sem isso o "Aceitar" fica travado ("Confirme o pagamento antes de aceitar"). */
const PAGAMENTO_CONFIRMADO_EM = '2026-11-30T14:26:00-03:00';

export const RESUMO_INTERESSADA: InscricaoResumo = {
  ...resumoInteressado(INTERESSADA.id, INTERESSADA.nome, INTERESSADA.objetivo, 'NOVA', 'INSTAGRAM', INTERESSADA.criadaEm, PLANO_TRIMESTRAL, null),
  pagamento: 'CONFIRMADO_MANUAL',
  ultimaAtividadeEm: PAGAMENTO_CONFIRMADO_EM,
};

export const OUTROS_INTERESSADOS: InscricaoResumo[] = [
  resumoInteressado('in100000-0000-4000-8000-000000000001', 'Renata Azevedo', 'Recomposição corporal e definição muscular', 'NOVA', 'INSTAGRAM',
    '2026-11-30T09:15:00-03:00', PLANO_TRIMESTRAL, { data: '2026-12-01', descricao: 'Enviar proposta personalizada pelo WhatsApp' }),
  resumoInteressado('in100000-0000-4000-8000-000000000003', 'Mariana Castro', 'Condicionamento físico e redução de medidas', 'EM_CONTATO', 'INSTAGRAM',
    '2026-11-28T14:05:00-03:00', PLANO_MENSAL, { data: '2026-12-01', descricao: 'Alinhar disponibilidade semanal de treinos' }, 2),
  resumoInteressado('in100000-0000-4000-8000-000000000004', 'Eduardo Teixeira', 'Ganho de força e massa magra', 'EM_NEGOCIACAO', 'GOOGLE',
    '2026-11-26T10:30:00-03:00', PLANO_MENSAL, { data: '2026-12-02', descricao: 'Retomar conversa sobre início na segunda-feira' }, 2),
  resumoInteressado('in100000-0000-4000-8000-000000000005', 'Vanessa Moraes', 'Retomar rotina de treino com acompanhamento', 'NOVA', 'ALUNO_DO_TIME',
    '2026-11-29T20:45:00-03:00', PLANO_TRIMESTRAL, { data: '2026-12-03', descricao: 'Agendar conversa inicial de apresentação' }),
  resumoInteressado('in100000-0000-4000-8000-000000000008', 'Rafael Nogueira', 'Preparação física e melhora de desempenho', 'EM_CONTATO', 'YOUTUBE',
    '2026-11-25T17:15:00-03:00', PLANO_SEMESTRAL, { data: '2026-12-03', descricao: 'Apresentar opções do acompanhamento semestral' }, 2),
];

export const DETALHE_INTERESSADA: InscricaoDetalhe = {
  tentativasSemResposta: 0, destaques: [], chamarDeNovoEm: null,
  id: INTERESSADA.id,
  nome: INTERESSADA.nome,
  whatsapp: INTERESSADA.whatsapp,
  email: INTERESSADA.email,
  instagram: null,
  objetivo: INTERESSADA.objetivo,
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
  cienciaEm: INTERESSADA.criadaEm,
  cienciaTexto: TEXTO_DA_PAGINA,
  situacao: 'NOVA',
  ciclo: 1,
  motivoEncerramento: null,
  motivoDetalhe: null,
  encerradaEm: null,
  encerradaPorNome: null,
  pagamento: 'CONFIRMADO_MANUAL',
  pagamentoConfirmadoPorNome: TREINADORA_AURORA.nome,
  pagamentoConfirmadoEm: PAGAMENTO_CONFIRMADO_EM,
  responsavelId: TREINADORA_AURORA.id,
  responsavelNome: TREINADORA_AURORA.nome,
  alunoId: null,
  aceitaEm: null,
  relacionadaA: null,
  proposta: {
    planoId: null, planoNome: null, modalidade: null, periodicidade: null, valorReferenciaCentavos: null, valorCentavos: null,
    condicoes: null, atualizadaEm: null, atualizadaPorNome: null,
  },
  planoComercialId: PLANO_TRIMESTRAL.id,
  planoComercialNome: PLANO_TRIMESTRAL.nome,
  criadaEm: INTERESSADA.criadaEm,
  atualizadaEm: INTERESSADA.criadaEm,
  ultimaAtividadeEm: PAGAMENTO_CONFIRMADO_EM,
  versao: 1,
  duplicidade: SEM_DUPLICIDADE,
  notas: [],
  retornos: [],
  eventos: [
    { id: 'ev-daniela-1', tipo: 'CRIADA', ciclo: 1, de: null, para: 'NOVA', motivo: null, detalhe: null, autorNome: null, criadoEm: INTERESSADA.criadaEm },
  ],
  respostas: {
    questionarioVersaoId: VERSAO_PERGUNTAS_INSCRICAO_ID,
    questionarioVersaoNumero: 2,
    modelo: PERGUNTAS_INSCRICAO,
    respostas: {
      ja_treina: true,
      frequencia_semanal: '4_dias',
      local_treino: INTERESSADA.localTreino,
      horario_preferido: 'manha',
      rotina_alimentar: INTERESSADA.rotinaAlimentar,
    },
  },
};

export const ACEITE_INTERESSADA: AceiteInscricao = {
  id: INTERESSADA.id,
  alunoId: INTERESSADA.novoAlunoId,
  convite: {
    codigo: 'aurora-4q8n1z7w',
    link: 'https://overtraining.app/convite#codigo=aurora-4q8n1z7w',
    expiraEm: '2026-12-07T14:30:00-03:00',
  },
  anamneseId: 'an100000-0000-4000-8000-000000000017',
  aceitaSemCobranca: false,
  planoComercialId: PLANO_TRIMESTRAL.id,
  planoComercialNome: PLANO_TRIMESTRAL.nome,
};

export function contagensInteressados(comInteressada: boolean, aceita: boolean): ContagensInscricoes {
  const novas = 2 + (comInteressada && !aceita ? 1 : 0);
  return {
    porSituacao: { NOVA: novas, EM_CONTATO: 2, EM_NEGOCIACAO: 1, ACEITA: 4 + (aceita ? 1 : 0), RECUSADA: 1, DESISTIU: 1 },
    abertas: novas + 3,
    encerradas: 2,
    todas: 11 + (comInteressada ? 1 : 0),
    retornosAtrasados: 0,
    retornosHoje: 0,
    valorPropostasPorSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0, ACEITA: 0, RECUSADA: 0, DESISTIU: 0 },
  };
}

export const RETORNOS_PENDENTES: RetornoPendente[] = [
  {
    id: 'ret-01', inscricaoId: 'in100000-0000-4000-8000-000000000001', inscricaoNome: 'Renata Azevedo', situacao: 'NOVA',
    descricao: 'Enviar proposta personalizada pelo WhatsApp', data: '2026-12-01', responsavelId: TREINADORA_AURORA.id,
    responsavelNome: TREINADORA_AURORA.nome, concluidoEm: null, concluidoPorNome: null, criadoEm: '2026-11-30T10:06:00-03:00',
    versao: 1, atrasado: false,
  },
];

export const OPCOES_ANAMNESE: OpcaoQuestionario[] = [
  { id: ANAMNESE_PADRAO_ID, nome: 'Anamnese inicial da Consultoria Aurora', padrao: true },
];

export const CONFIGURACAO_INSCRICAO = {
  aberta: true,
  codigo: CODIGO_INSCRICAO,
  link: `https://overtraining.app/inscricao/${CODIGO_INSCRICAO}`,
  responsavelId: TREINADORA_AURORA.id,
  texto: TEXTO_DA_PAGINA,
  camposOcultos: [],
  versao: 2,
  mostrarPrecoDosPlanos: true,
};

export const LINKS_INSCRICAO = [
  {
    id: 'q-link-padrao', nome: 'Inscrição', padrao: true, aberta: true, codigo: CODIGO_INSCRICAO,
    link: `https://overtraining.app/inscricao/${CODIGO_INSCRICAO}`, responsavelId: TREINADORA_AURORA.id, proximoQuestionarioId: null,
    texto: TEXTO_DA_PAGINA, camposOcultos: [], versao: 2,
  },
];

// =====================================================================================================================
// P13 · Cobranças e lembretes
// =====================================================================================================================

export const PLANOS_FINANCEIRO: PlanoResponse[] = [
  {
    id: 'p1000000-0000-4000-8000-000000000011', nome: 'Plano Trimestral Treino + Dieta', valorCentavos: 39_900, periodicidade: 'TRIMESTRAL',
    arquivado: false, criadoEm: '2026-06-01T12:00:00Z', versao: 1, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null,
    incluiTreino: true, incluiDieta: true,
  },
  {
    id: 'p1000000-0000-4000-8000-000000000012', nome: 'Plano Mensal Individual', valorCentavos: 28_000, periodicidade: 'MENSAL',
    arquivado: false, criadoEm: '2026-06-01T12:00:00Z', versao: 1, tempoMinimoMeses: null, regraDeSaida: null, linkDePagamento: null,
    incluiTreino: true, incluiDieta: false,
  },
];

function cobranca(indice: number, nomeAluno: string, plano: PlanoResponse, parcial: Partial<CobrancaResponse>): CobrancaResponse {
  const a = ALUNOS_AURORA.find((x) => x.nome === nomeAluno);
  if (!a) throw new Error(`Aluno Aurora não encontrado: ${nomeAluno}`);
  return {
    id: `c1000000-0000-4000-8000-${String(indice).padStart(12, '0')}`,
    contratacaoId: `e1000000-0000-4000-8000-${String(indice).padStart(12, '0')}`,
    alunoId: a.id, alunoNome: a.nome, planoNome: plano.nome, competencia: '2026-11-01', vencimento: HOJE_DATA,
    valorCentavos: plano.valorCentavos, situacao: 'ABERTA', vencida: false, diasDeAtraso: null, forma: null, provedor: null,
    pagoEm: null, baixaPor: null, baixaPorNome: null, observacao: null, motivo: null, criadoEm: '2026-11-01T10:00:00Z', versao: 1,
    tipo: 'MENSALIDADE', descricao: null, ...parcial,
  };
}

const [TRI, MEN] = PLANOS_FINANCEIRO;
export const COBRANCAS: CobrancaResponse[] = [
  cobranca(1, 'Larissa Gomes', TRI, { competencia: '2026-12-01', vencimento: '2026-12-10' }),
  cobranca(2, 'Camila Rocha', MEN, { competencia: '2026-12-01', vencimento: '2026-12-08' }),
  cobranca(3, 'Fernanda Martins', TRI, { competencia: '2026-12-01', vencimento: '2026-12-05' }),
  cobranca(4, 'Bruno Carvalho', MEN, { vencimento: '2026-11-22', vencida: true, diasDeAtraso: 8 }),
  cobranca(5, 'Juliana Ferreira', MEN, { vencimento: '2026-11-15', situacao: 'PAGA', forma: 'PIX_DIRETO', provedor: 'MANUAL', pagoEm: '2026-11-14', baixaPorNome: TREINADORA_AURORA.nome }),
  cobranca(6, 'Gabriel Ribeiro', TRI, { vencimento: '2026-11-12', situacao: 'PAGA', forma: 'CARTAO', provedor: 'INFINITEPAY', pagoEm: '2026-11-12' }),
  cobranca(7, 'Lucas Almeida', TRI, { vencimento: '2026-11-10', situacao: 'PAGA', forma: 'PIX', provedor: 'INFINITEPAY', pagoEm: '2026-11-09' }),
  cobranca(8, 'Pedro Henrique Costa', TRI, { vencimento: '2026-11-08', situacao: 'PAGA', forma: 'PIX', provedor: 'INFINITEPAY', pagoEm: '2026-11-07' }),
];

export function totaisDasCobrancas(itens: readonly CobrancaResponse[]) {
  const soma = (lista: readonly CobrancaResponse[]) => lista.reduce((acc, c) => acc + c.valorCentavos, 0);
  const abertas = itens.filter((c) => c.situacao === 'ABERTA');
  const vencidas = abertas.filter((c) => c.vencida);
  return {
    totalCentavos: soma(itens),
    pagoCentavos: soma(itens.filter((c) => c.situacao === 'PAGA')),
    emAbertoCentavos: soma(abertas),
    vencidoCentavos: soma(vencidas),
    alunosInadimplentes: new Set(vencidas.map((c) => c.alunoId)).size,
  };
}

/** Lembretes ligados, com o "No dia do vencimento" desligado (o fluxo liga e salva). */
export const LEMBRETES_INICIAIS: Lembretes = {
  ligado: true,
  diasAntes: 3,
  noDia: false,
  diasDepois: 3,
  versao: 2,
  emailDisponivel: true,
  atrasoAvisoLigado: false,
  atrasoAvisoDias: 7,
  pausaAutomaticaLigada: false,
  pausaAutomaticaDias: 30,
};

export const PAINEL_FINANCEIRO: Painel = {
  periodo: { de: '2026-11-01', ate: '2026-11-30' },
  somenteMeus: false,
  cartoes: {
    recebidoCentavos: 247000, aReceberCentavos: 118000, vencidas: { valorCentavos: 35000, cobrancas: 1 },
    venceuNoPeriodo: { valorCentavos: 35000, cobrancas: 1 }, receitaRecorrenteMensalCentavos: 400000, alunosPagantes: 8,
    valorMedioPorAlunoCentavos: 50000,
  },
  serie: [{ mes: '2026-11', parcial: false, recebidoCentavos: 247000, previstoCentavos: 118000, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0, resultadoCentavos: 247000 }],
  inadimplencia: { percentual: 8.8, vencidoCentavos: 35000, cobradoCentavos: 400000 },
  porForma: [{ forma: 'PIX', cobrancas: 4, valorCentavos: 247000 }],
  porPlano: [{ planoId: 'pl-trimestral', nome: 'Consultoria Trimestral', cobrancas: 4, valorCentavos: 192000 }],
  movimentoDeAlunos: [{ mes: '2026-11', contratacoesNovas: 3, contratacoesEncerradas: 0 }],
  proximosRecebimentos: { fonte: 'VENCIMENTO', em7Dias: { valorCentavos: 48000, cobrancas: 1 }, em30Dias: { valorCentavos: 118000, cobrancas: 3 } },
  resultadoDoMes: { rotulo: 'entradas − saídas registradas', mes: '2026-11', recebidoCentavos: 247000, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0, resultadoCentavos: 247000 },
  liquido: { disponivel: false, motivo: null, brutoCentavos: 247000, liquidoCentavos: null, cobrancasSemLiquido: 0 },
};

// =====================================================================================================================
// P10 · Evolução do aluno (Lucas)
// =====================================================================================================================

export const FICHA_LUCAS: AlunoDetalhe = {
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

export const PESOS_LUCAS: RegistroPeso[] = [
  { id: 'pl-08', data: HOJE_DATA, pesoKg: 82.6, variacao: 0.4, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-07', data: '2026-11-23', pesoKg: 82.2, variacao: 0.5, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-06', data: '2026-11-16', pesoKg: 81.7, variacao: 0.4, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-05', data: '2026-11-09', pesoKg: 81.3, variacao: 0.5, observacao: 'Reavaliação do bloco de hipertrofia', metaDoPeso: 'AUMENTAR' },
  { id: 'pl-04', data: '2026-11-02', pesoKg: 80.8, variacao: 0.4, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-03', data: '2026-10-26', pesoKg: 80.4, variacao: 0.5, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-02', data: '2026-10-19', pesoKg: 79.9, variacao: 0.5, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-01', data: '2026-10-12', pesoKg: 79.4, variacao: null, observacao: 'Início do bloco atual', metaDoPeso: 'AUMENTAR' },
];

function avaliacao(id: string, data: string, medidas: Partial<AvaliacaoFisica['medidas']>, pesoKg: number, observacao: string | null = null): AvaliacaoFisica {
  return {
    id, data, medidas: { ...medidasVazias(), ...medidas }, observacao, pesoKg, versao: 1,
    criadoEm: `${data}T11:00:00-03:00`, alteradoEm: `${data}T11:00:00-03:00`,
  };
}

export const AVALIACOES_LUCAS: AvaliacaoFisica[] = [
  avaliacao('av-lucas-04', HOJE_DATA, {
    peitoral: 103.5, cintura: 81.2, abdomen: 83.4, quadril: 98.8, bracoDireito: 38.4, bracoEsquerdo: 38.2, coxaDireita: 60.5,
    coxaEsquerda: 60.2, panturrilhaDireita: 39.2, panturrilhaEsquerda: 39.0,
  }, 82.6, 'Medidas em jejum antes do treino matinal.'),
  avaliacao('av-lucas-03', '2026-11-09', {
    peitoral: 102.4, cintura: 81.6, abdomen: 83.8, quadril: 98.2, bracoDireito: 37.9, bracoEsquerdo: 37.7, coxaDireita: 59.8,
    coxaEsquerda: 59.6, panturrilhaDireita: 38.9, panturrilhaEsquerda: 38.8,
  }, 81.3),
  avaliacao('av-lucas-02', '2026-10-19', {
    peitoral: 101.2, cintura: 82.0, abdomen: 84.3, quadril: 97.6, bracoDireito: 37.4, bracoEsquerdo: 37.2, coxaDireita: 59.1,
    coxaEsquerda: 58.9, panturrilhaDireita: 38.6, panturrilhaEsquerda: 38.5,
  }, 79.9),
  avaliacao('av-lucas-01', '2026-09-28', {
    peitoral: 100.0, cintura: 82.5, abdomen: 84.8, quadril: 97.0, bracoDireito: 36.8, bracoEsquerdo: 36.6, coxaDireita: 58.4,
    coxaEsquerda: 58.2, panturrilhaDireita: 38.3, panturrilhaEsquerda: 38.2,
  }, 79.0, 'Avaliação inicial do bloco.'),
];

// =====================================================================================================================
// P12 · Contrato digital
// =====================================================================================================================

export const MODELO_TRIMESTRAL_ID = 'm1000000-0000-4000-8000-000000000001';
export const CONTRATO_LUCAS_ID = 'ct100000-0000-4000-8000-000000000001';

export const MODELOS_CONTRATO: ModeloDeContrato[] = [
  {
    id: MODELO_TRIMESTRAL_ID,
    nome: 'Contrato de Consultoria Trimestral',
    texto: [
      'CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE CONSULTORIA ESPORTIVA',
      '',
      'CONTRATADA: **{consultoria_nome}**, representada por Marina Duarte.',
      'CONTRATANTE: **{aluno_nome}**, CPF {aluno_cpf}, residente em {aluno_endereco}.',
      '',
      '**1. Objeto e acompanhamento**',
      'Prescrição individualizada de treino e plano alimentar pelo plano **{plano}**, com revisões quinzenais e ajustes conforme evolução registrada no aplicativo.',
      '',
      '**2. Vigência e investimento**',
      'Vigência de {vigencia}, no valor total de **{valor_total}** ({parcelas}).',
      '',
      '**3. Aceite eletrônico**',
      'As partes reconhecem a validade da assinatura eletrônica realizada no aplicativo, nos termos da Medida Provisória nº 2.200-2/2001 e da Lei nº 14.063/2020.',
    ].join('\n'),
    arquivadoEm: null,
    versao: 2,
    atualizadoEm: '2026-11-24T15:30:00Z',
  },
  {
    id: 'm1000000-0000-4000-8000-000000000002',
    nome: 'Contrato de Acompanhamento Anual',
    texto: [
      'CONTRATO DE ACOMPANHAMENTO ANUAL — {consultoria_nome}',
      '',
      'Contratante: **{aluno_nome}**, CPF {aluno_cpf}.',
      'Plano contratado: **{plano}**, investimento de {valor_total} ({parcelas}), com vigência em {vigencia}.',
    ].join('\n'),
    arquivadoEm: null,
    versao: 1,
    atualizadoEm: '2026-11-18T14:20:00Z',
  },
];

const TEXTO_CONTRATO_LUCAS = [
  'CONTRATO DE PRESTAÇÃO DE SERVIÇOS DE CONSULTORIA ESPORTIVA',
  '',
  'CONTRATADA: **Consultoria Aurora**, representada por Marina Duarte, com sede em Vila Aurora/SP.',
  `CONTRATANTE: **${ALUNO_LUCAS.nome}**, CPF 111.222.333-44, residente na Rua das Acácias, 240 — Jardim Aurora, Vila Aurora/SP, CEP 01001-000.`,
  '',
  '**1. Objeto e acompanhamento**',
  'Prescrição individualizada de treinamento resistido e planejamento alimentar no **Plano Trimestral Treino + Dieta**, com revisões quinzenais e acompanhamento contínuo pelo aplicativo da Consultoria Aurora.',
  '',
  '**2. Vigência e investimento**',
  'Vigência de **01/12/2026 a 01/03/2027**, no valor total de **R$ 1.197,00** (3 parcelas mensais de R$ 399,00).',
  '',
  '**3. Aceite eletrônico**',
  'As partes reconhecem a integridade e validade jurídica da assinatura eletrônica realizada diretamente no aplicativo, nos termos da Medida Provisória nº 2.200-2/2001 e da Lei nº 14.063/2020.',
].join('\n');

export const PREVIA_MODELO = { titulo: 'Contrato de Consultoria Trimestral', texto: TEXTO_CONTRATO_LUCAS };
export const PREVIA_CONTRATO_LUCAS = { titulo: 'Contrato de Consultoria Trimestral', texto: TEXTO_CONTRATO_LUCAS, faltas: [], podeGerar: true };

/** Gerado às 14:32 do dia do seed (o relógio da treinadora é 14:30; o do aluno, 18:24, assina depois). */
export const GERADO_EM = '2026-11-30T17:32:00Z';
export const ASSINADO_EM = '2026-11-30T21:24:15Z';
const SHA = '3f9a1c7e5b2d48a6c0e9f1b7d3a5c8e2f4b6d8a0c2e4f6a8b0d2f4a6c8e0b2d4';

export function contratoDetalhe(assinado: boolean): ContratoDetalhe {
  return {
    id: CONTRATO_LUCAS_ID, alunoId: ALUNO_LUCAS.id, titulo: PREVIA_MODELO.titulo, origem: 'MODELO', signatario: 'ALUNO',
    situacao: assinado ? 'ASSINADO' : 'PENDENTE', prazoAte: '2026-12-15', vencido: false, contratacaoId: null, geradoEm: GERADO_EM,
    canceladoEm: null, motivoCancelamento: null, texto: TEXTO_CONTRATO_LUCAS, formato: 'TEXTO', sha256: SHA, geradoPorNome: TREINADORA_AURORA.nome,
    assinatura: assinado ? { assinadoEm: ASSINADO_EM, nome: ALUNO_LUCAS.nome, cpf: null, ip: '', agente: '' } : null,
    versao: assinado ? 2 : 1, grupoId: null, link: null,
  };
}

export function contratoDoAluno(assinado: boolean): ContratoDoAlunoDetalhe {
  return {
    id: CONTRATO_LUCAS_ID, titulo: PREVIA_MODELO.titulo, origem: 'MODELO', signatario: 'ALUNO',
    situacao: assinado ? 'ASSINADO' : 'PENDENTE', prazoAte: '2026-12-15', vencido: false, geradoEm: GERADO_EM, texto: TEXTO_CONTRATO_LUCAS,
    formato: 'TEXTO', sha256: SHA, assinatura: assinado ? { assinadoEm: ASSINADO_EM, nome: ALUNO_LUCAS.nome } : null,
  };
}

export const PESOS_CAMILA: RegistroPeso[] = [
  { id: 'pc-04', data: HOJE_DATA, pesoKg: 63.8, variacao: -0.5, observacao: null, metaDoPeso: 'REDUZIR' },
  { id: 'pc-03', data: '2026-11-16', pesoKg: 64.3, variacao: -0.6, observacao: null, metaDoPeso: 'REDUZIR' },
  { id: 'pc-02', data: '2026-11-02', pesoKg: 64.9, variacao: -0.7, observacao: null, metaDoPeso: 'REDUZIR' },
  { id: 'pc-01', data: '2026-10-19', pesoKg: 65.6, variacao: null, observacao: null, metaDoPeso: 'REDUZIR' },
];
