import { expect, type Page } from '@playwright/test';

import type { ModeloDeContrato } from '../../src/api/contratos';
import type { ResultadoDoConvite } from '../../src/api/convitesEmLote';
import type { MembroEquipe, PerfilEquipe } from '../../src/api/equipeTipos';
import type {
  CobrancaResponse, FormasDeRecebimento, Lembretes, Painel, PlanoResponse, RecebimentoOnline,
} from '../../src/api/financeiroTipos';
import type { AlunoResumo, ConsultoriaResponse } from '../../src/api/tipos';
import { CATALOGO_DE_EXEMPLO } from '../../src/dominio/catalogoDePermissoes.exemplo';
import { json, type RespostasApi } from '../api-falsa';
import {
  ALUNO_LUCAS, ALUNOS_AURORA, COR_MARCA_AURORA, HOJE_DATA, MARCA_AURORA, TREINADORA_AURORA, prepararTreinadoraAurora,
} from './seed-base-aurora';
import { salvarCapturaMarketing } from './verificador-marketing';

// ---------------------------------------------------------------------------------------------------------------------
// Dados auxiliares da Consultoria Aurora (exclusivamente fictícios, sem termos proibidos)
// ---------------------------------------------------------------------------------------------------------------------

function consultoriaAurora(tema: 'ESCURO' | 'CLARO' = 'ESCURO'): ConsultoriaResponse {
  return {
    marca: {
      ...MARCA_AURORA,
      corPrimaria: COR_MARCA_AURORA,
      temaPadrao: tema,
    },
    versao: 4,
    diasAtualizacaoPadrao: 14,
    metaDoPeso: 'REDUZIR',
    whatsapp: '(11) 90000-0000',
    emailRemetenteNome: 'Marina Duarte · Consultoria Aurora',
    emailResponderPara: 'contato.aurora@exemplo.com',
  };
}

// ---- 14: Contrato digital ----

const MODELOS_CONTRATO: ModeloDeContrato[] = [
  {
    id: 'm1000000-0000-4000-8000-000000000001',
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
      '',
      'Inclui periodização anual de treinos, ajustes nutricionais periódicos e canal de acompanhamento no aplicativo.',
    ].join('\n'),
    arquivadoEm: null,
    versao: 1,
    atualizadoEm: '2026-11-18T14:20:00Z',
  },
];

const PREVIA_CONTRATO_TRIMESTRAL = {
  titulo: 'Contrato de Consultoria Trimestral',
  texto: [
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
  ].join('\n'),
};

// ---- 15: Cobranças ----

const PLANOS_AURORA: PlanoResponse[] = [
  {
    id: 'p1000000-0000-4000-8000-000000000001',
    nome: 'Plano Trimestral Treino + Dieta',
    valorCentavos: 39_900,
    periodicidade: 'TRIMESTRAL',
    arquivado: false,
    criadoEm: '2026-06-01T12:00:00Z',
    versao: 1,
    tempoMinimoMeses: null,
    regraDeSaida: null,
    linkDePagamento: null,
    incluiTreino: true,
    incluiDieta: true,
  },
  {
    id: 'p1000000-0000-4000-8000-000000000002',
    nome: 'Plano Mensal Individual',
    valorCentavos: 28_000,
    periodicidade: 'MENSAL',
    arquivado: false,
    criadoEm: '2026-06-01T12:00:00Z',
    versao: 1,
    tempoMinimoMeses: null,
    regraDeSaida: null,
    linkDePagamento: null,
    incluiTreino: true,
    incluiDieta: false,
  },
];

function alunoPorNome(nome: string) {
  const encontrado = ALUNOS_AURORA.find((a) => a.nome === nome);
  if (!encontrado) throw new Error(`Aluno Aurora não encontrado: ${nome}`);
  return encontrado;
}

function criarCobrancaAurora(
  indice: number,
  nomeAluno: string,
  plano: PlanoResponse,
  parcial: Partial<CobrancaResponse>,
): CobrancaResponse {
  const a = alunoPorNome(nomeAluno);
  return {
    id: `c1000000-0000-4000-8000-${String(indice).padStart(12, '0')}`,
    contratacaoId: `e1000000-0000-4000-8000-${String(indice).padStart(12, '0')}`,
    alunoId: a.id,
    alunoNome: a.nome,
    planoNome: plano.nome,
    competencia: '2026-11-01',
    vencimento: HOJE_DATA,
    valorCentavos: plano.valorCentavos,
    situacao: 'ABERTA',
    vencida: false,
    diasDeAtraso: null,
    forma: null,
    provedor: null,
    pagoEm: null,
    baixaPor: null,
    baixaPorNome: null,
    observacao: null,
    motivo: null,
    criadoEm: '2026-11-01T10:00:00Z',
    versao: 1,
    tipo: 'MENSALIDADE',
    descricao: null,
    ...parcial,
  };
}

const COBRANCAS_AURORA: CobrancaResponse[] = [
  // A vencer (3)
  criarCobrancaAurora(1, 'Larissa Gomes', PLANOS_AURORA[0], {
    competencia: '2026-12-01',
    vencimento: '2026-12-10',
    situacao: 'ABERTA',
    vencida: false,
  }),
  criarCobrancaAurora(2, 'Camila Rocha', PLANOS_AURORA[1], {
    competencia: '2026-12-01',
    vencimento: '2026-12-08',
    situacao: 'ABERTA',
    vencida: false,
  }),
  criarCobrancaAurora(3, 'Fernanda Martins', PLANOS_AURORA[0], {
    competencia: '2026-12-01',
    vencimento: '2026-12-05',
    situacao: 'ABERTA',
    vencida: false,
  }),
  // Vencida / atrasada (1)
  criarCobrancaAurora(4, 'Bruno Carvalho', PLANOS_AURORA[1], {
    competencia: '2026-11-01',
    vencimento: '2026-11-22',
    situacao: 'ABERTA',
    vencida: true,
    diasDeAtraso: 8,
  }),
  // Pagas (4)
  criarCobrancaAurora(5, 'Juliana Ferreira', PLANOS_AURORA[1], {
    competencia: '2026-11-01',
    vencimento: '2026-11-15',
    situacao: 'PAGA',
    forma: 'PIX_DIRETO',
    provedor: 'MANUAL',
    pagoEm: '2026-11-14',
    baixaPorNome: TREINADORA_AURORA.nome,
  }),
  criarCobrancaAurora(6, 'Gabriel Ribeiro', PLANOS_AURORA[0], {
    competencia: '2026-11-01',
    vencimento: '2026-11-12',
    situacao: 'PAGA',
    forma: 'CARTAO',
    provedor: 'INFINITEPAY',
    pagoEm: '2026-11-12',
  }),
  criarCobrancaAurora(7, 'Lucas Almeida', PLANOS_AURORA[0], {
    competencia: '2026-11-01',
    vencimento: '2026-11-10',
    situacao: 'PAGA',
    forma: 'PIX',
    provedor: 'INFINITEPAY',
    pagoEm: '2026-11-09',
  }),
  criarCobrancaAurora(8, 'Pedro Henrique Costa', PLANOS_AURORA[0], {
    competencia: '2026-11-01',
    vencimento: '2026-11-08',
    situacao: 'PAGA',
    forma: 'PIX',
    provedor: 'INFINITEPAY',
    pagoEm: '2026-11-07',
  }),
];

function totaisDasCobrancas(itens: readonly CobrancaResponse[]) {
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

// ---- 16 & 17: Lembretes e Recebimento ----

const LEMBRETES_AURORA: Lembretes = {
  ligado: true,
  diasAntes: 3,
  noDia: true,
  diasDepois: 3,
  versao: 2,
  emailDisponivel: true,
  atrasoAvisoLigado: false,
  atrasoAvisoDias: 7,
  pausaAutomaticaLigada: false,
  pausaAutomaticaDias: 30,
};

const FORMAS_AURORA: FormasDeRecebimento = {
  infinitePay: true,
  linkProprio: false,
  pix: true,
  manual: true,
  versao: 2,
  pixConfig: {
    tipoChave: 'EMAIL',
    chaveConfigurada: true,
    chaveMascarada: 'f***@exemplo.com',
    nomeRecebedor: 'Consultoria Aurora',
    cidade: 'Vila Aurora',
  },
};

const RECEBIMENTO_AURORA: RecebimentoOnline = {
  habilitado: true,
  configurado: true,
  infiniteTag: 'consultoria.aurora',
  apiKeyConfigurada: false,
  jurosDoParcelamento: 'ALUNO',
  versao: 1,
  linksDeInteressadosAbertos: 0,
};

// ---- 18: Alunos e Convites em lote ----

const ALUNOS_RESUMO_AURORA: AlunoResumo[] = ALUNOS_AURORA.map((a, i) => ({
  id: a.id,
  nome: a.nome,
  ativo: true,
  temAcesso: a.temAcesso,
  planoAtivo: a.temAcesso ? { id: `pl-aurora-${i + 1}`, titulo: i % 2 === 0 ? 'Hipertrofia · Ciclo 2' : 'Condicionamento · Ciclo 1' } : null,
  ultimoRegistro: a.temAcesso ? '2026-11-29T19:15:00Z' : null,
  responsavelId: TREINADORA_AURORA.id,
  atualizacao: null,
  tags: [],
}));

// ---- 20: Equipe ----

const PERFIS_AURORA: PerfilEquipe[] = [
  {
    id: 'p-adm',
    nome: 'Administrador',
    descricao: 'Acesso completo à consultoria, marca, financeiro, contratos e gestão da equipe.',
    acessoTotal: true,
    sistema: true,
    ativo: true,
    permissoes: [],
    usuarios: 1,
    versao: 1,
  },
  {
    id: 'p-tre',
    nome: 'Treinador',
    descricao: 'Monta e publica treinos, revisa check-ins e acompanha a evolução dos alunos atribuídos.',
    acessoTotal: false,
    sistema: true,
    ativo: true,
    permissoes: ['PAINEL_VER', 'ALUNO_LER', 'ALUNO_ALTERAR', 'TREINO_ALTERAR', 'BIBLIOTECA_LER'],
    usuarios: 1,
    versao: 1,
  },
  {
    id: 'p-nut',
    nome: 'Nutricionista',
    descricao: 'Monta e ajusta planos alimentares, revisa atualizações de peso e acompanha anamneses.',
    acessoTotal: false,
    sistema: true,
    ativo: true,
    permissoes: ['PAINEL_VER', 'ALUNO_LER', 'ALUNO_SENSIVEL_LER', 'DIETA_ALTERAR'],
    usuarios: 1,
    versao: 1,
  },
  {
    id: 'p-ass',
    nome: 'Assistente',
    descricao: 'Apoia o atendimento, cadastros iniciais, agenda e envio de convites de acesso.',
    acessoTotal: false,
    sistema: true,
    ativo: true,
    permissoes: ['PAINEL_VER', 'ALUNO_LER', 'ALUNO_ALTERAR'],
    usuarios: 1,
    versao: 1,
  },
];

const MEMBROS_AURORA: MembroEquipe[] = [
  {
    id: TREINADORA_AURORA.id,
    nome: TREINADORA_AURORA.nome,
    email: TREINADORA_AURORA.email,
    perfilId: 'p-adm',
    perfilNome: 'Administrador',
    ativo: true,
    convitePendente: false,
    conviteExpiraEm: null,
    ultimoAcesso: '2026-11-30T14:10:00Z',
    limiteDeAlunos: null,
  },
  {
    id: 'm1000000-0000-4000-8000-000000000021',
    nome: 'Rafael Mendes',
    email: 'rafael.mendes@exemplo.com',
    perfilId: 'p-tre',
    perfilNome: 'Treinador',
    ativo: true,
    convitePendente: false,
    conviteExpiraEm: null,
    ultimoAcesso: '2026-11-30T11:45:00Z',
    limiteDeAlunos: 40,
  },
  {
    id: 'm1000000-0000-4000-8000-000000000022',
    nome: 'Beatriz Nogueira',
    email: 'beatriz.nogueira@exemplo.com',
    perfilId: 'p-nut',
    perfilNome: 'Nutricionista',
    ativo: true,
    convitePendente: false,
    conviteExpiraEm: null,
    ultimoAcesso: '2026-11-29T18:20:00Z',
    limiteDeAlunos: 35,
  },
  {
    id: 'm1000000-0000-4000-8000-000000000023',
    nome: 'Thiago Barros',
    email: 'thiago.barros@exemplo.com',
    perfilId: 'p-ass',
    perfilNome: 'Assistente',
    ativo: true,
    convitePendente: false,
    conviteExpiraEm: null,
    ultimoAcesso: '2026-11-30T09:15:00Z',
    limiteDeAlunos: null,
  },
  {
    id: 'c1000000-0000-4000-8000-000000000024',
    nome: 'Carolina Lima',
    email: 'carolina.lima@exemplo.com',
    perfilId: 'p-tre',
    perfilNome: 'Treinador',
    ativo: true,
    convitePendente: true,
    conviteExpiraEm: '2026-12-05T15:00:00Z',
    ultimoAcesso: null,
    limiteDeAlunos: null,
  },
];

// ---- 21: Importação de planilha completa ----

const ANALISE_PLANILHA_AURORA = {
  abas: [
    { indice: 0, nome: 'Alunos', tipo: 'ALUNOS', linhaDoCabecalho: 1, linhas: 10, campos: { CODIGO: 0, ALUNO: 1, EMAIL: 2, TELEFONE: 3 }, avisos: [], formato: 'TABELA', blocos: [], tipoSalvo: null },
    { indice: 1, nome: 'Treinos', tipo: 'TREINO', linhaDoCabecalho: 1, linhas: 168, campos: { CODIGO: 0, DIVISAO: 1, EXERCICIO: 2, SERIES: 3, REPETICOES: 4 }, avisos: [], formato: 'TABELA', blocos: [], tipoSalvo: null },
    { indice: 2, nome: 'Dietas', tipo: 'DIETA', linhaDoCabecalho: 1, linhas: 210, campos: { CODIGO: 0, REFEICAO: 1, ALIMENTO: 2, QUANTIDADE: 3 }, avisos: [], formato: 'TABELA', blocos: [], tipoSalvo: null },
    { indice: 3, nome: 'Pesos', tipo: 'PESOS', linhaDoCabecalho: 1, linhas: 64, campos: { CODIGO: 0, DATA: 1, PESO: 2 }, avisos: [], formato: 'TABELA', blocos: [], tipoSalvo: null },
  ],
  ligacoes: [
    { abaFilha: 1, colunaFilha: 0, abaMae: 0, colunaMae: 0, por: 'CODIGO', ligadas: 168, naoLigadas: 0, ambiguas: 0, pendentes: [] },
    { abaFilha: 2, colunaFilha: 0, abaMae: 0, colunaMae: 0, por: 'CODIGO', ligadas: 210, naoLigadas: 0, ambiguas: 0, pendentes: [] },
    { abaFilha: 3, colunaFilha: 0, abaMae: 0, colunaMae: 0, por: 'CODIGO', ligadas: 64, naoLigadas: 0, ambiguas: 0, pendentes: [] },
  ],
  resumo: {
    alunos: 10,
    alunosInativos: 0,
    pesos: 64,
    pesosIniciais: 0,
    pesosIniciaisNoHistorico: 0,
    treinos: 10,
    exercicios: 168,
    refeicoes: 50,
    itensDeDieta: 210,
    suplementos: 18,
    exerciciosNaLista: 0,
    nomesDeExercicio: { certo: 140, provavel: 3, nenhum: 0 },
    nomesDeAlimento: { certo: 128, provavel: 3, nenhum: 0 },
    prescricoes: 168,
    prescricoesNaoEntendidas: 0,
    prescricoesComSobra: 0,
    faixasRecuperadasDeData: 0,
  },
  problemas: [],
  problemasAlem: 0,
  problemasPorTipo: {},
  exercicios: [
    { nome: 'Agachamento livre', nivel: 'PROVAVEL', sugestao: 'Agachamento livre com barra', origem: 'BIBLIOTECA', nota: 0.94, ocorrencias: 10, respostaSalva: null, idSalvo: null },
    { nome: 'Supino reto', nivel: 'PROVAVEL', sugestao: 'Supino reto com barra', origem: 'BIBLIOTECA', nota: 0.96, ocorrencias: 10, respostaSalva: null, idSalvo: null },
    { nome: 'Remada curvada', nivel: 'PROVAVEL', sugestao: 'Remada curvada pronada', origem: 'BIBLIOTECA', nota: 0.92, ocorrencias: 8, respostaSalva: null, idSalvo: null },
  ],
  alimentos: [
    { nome: 'Arroz branco cozido', nivel: 'PROVAVEL', sugestao: 'Arroz branco cozido', origem: 'BIBLIOTECA', nota: 0.98, ocorrencias: 30, respostaSalva: null, idSalvo: null },
    { nome: 'Peito de frango grelhado', nivel: 'PROVAVEL', sugestao: 'Frango grelhado (peito)', origem: 'BIBLIOTECA', nota: 0.95, ocorrencias: 28, respostaSalva: null, idSalvo: null },
    { nome: 'Ovo inteiro cozido', nivel: 'PROVAVEL', sugestao: 'Ovo de galinha cozido', origem: 'BIBLIOTECA', nota: 0.93, ocorrencias: 24, respostaSalva: null, idSalvo: null },
  ],
  suplementos: [
    { nome: 'Creatina monohidratada', sugestao: 'SUPLEMENTO', ocorrencias: 10, destinoSalvo: null },
    { nome: 'Whey protein isolado', sugestao: 'SUPLEMENTO', ocorrencias: 8, destinoSalvo: null },
  ],
  situacoes: [],
  respostasSalvas: 0,
};

const PREVIA_PLANILHA_AURORA = {
  hash: 'aurora-planilha-2026-11-30',
  criacao: {
    alunosNovos: 10,
    alunosNovosInativos: 0,
    alunosReaproveitados: 0,
    pesos: 64,
    pesosIniciais: 0,
    pesosJaRegistrados: 0,
    exercicios: 0,
    pastas: 10,
    treinos: 10,
    sessoes: 28,
    exerciciosNosTreinos: 168,
    exerciciosLigados: 168,
    series: 540,
    dietas: 10,
    refeicoes: 50,
    itens: 210,
    itensLigados: 210,
    suplementos: 18,
    ergogenicos: 0,
    ergogenicosPulados: 0,
    faixasRecuperadasDeData: 0,
  },
  partesPuladas: [],
  pendencias: {
    exerciciosProvaveis: 0,
    alimentosProvaveis: 0,
    ligacoesAmbiguas: 0,
    suplementosSemClassificacao: 0,
    situacoesSemResposta: 0,
  },
  validacaoDosTreinos: { erros: 0, avisos: 0 },
  problemas: [],
  problemasAlem: 0,
  problemasPorTipo: {},
};

const PAINEL_FINANCEIRO_AURORA: Painel = {
  periodo: { de: '2026-11-01', ate: '2026-11-30' },
  somenteMeus: false,
  cartoes: {
    recebidoCentavos: 247000,
    aReceberCentavos: 118000,
    vencidas: { valorCentavos: 35000, cobrancas: 1 },
    venceuNoPeriodo: { valorCentavos: 35000, cobrancas: 1 },
    receitaRecorrenteMensalCentavos: 400000,
    alunosPagantes: 8,
    valorMedioPorAlunoCentavos: 50000,
  },
  serie: [
    {
      mes: '2026-11',
      parcial: false,
      recebidoCentavos: 247000,
      previstoCentavos: 118000,
      entradasAvulsasCentavos: 0,
      saidasAvulsasCentavos: 0,
      resultadoCentavos: 247000,
    },
  ],
  inadimplencia: { percentual: 8.8, vencidoCentavos: 35000, cobradoCentavos: 400000 },
  porForma: [
    { forma: 'PIX', cobrancas: 4, valorCentavos: 247000 },
  ],
  porPlano: [
    { planoId: 'pl-trimestral', nome: 'Consultoria Trimestral', cobrancas: 4, valorCentavos: 192000 },
  ],
  movimentoDeAlunos: [
    { mes: '2026-11', contratacoesNovas: 3, contratacoesEncerradas: 0 },
  ],
  proximosRecebimentos: {
    fonte: 'VENCIMENTO',
    em7Dias: { valorCentavos: 48000, cobrancas: 1 },
    em30Dias: { valorCentavos: 118000, cobrancas: 3 },
  },
  resultadoDoMes: {
    rotulo: 'entradas − saídas registradas',
    mes: '2026-11',
    recebidoCentavos: 247000,
    entradasAvulsasCentavos: 0,
    saidasAvulsasCentavos: 0,
    resultadoCentavos: 247000,
  },
  liquido: { disponivel: false, motivo: null, brutoCentavos: 247000, liquidoCentavos: null, cobrancasSemLiquido: 0 },
};

// ---------------------------------------------------------------------------------------------------------------------
// Registro das 9 capturas de Gestão, Marca, Equipe e Importação (14 a 21)
// ---------------------------------------------------------------------------------------------------------------------

export function registrarCapturasGestao(test: typeof import('@playwright/test').test): void {
  test('14 - Contrato digital com folha na aba Prévia (escuro 1920x1080)', async ({ page }) => {
    const rotasExtras: RespostasApi = {
      'GET /consultoria/contratos': { corpo: { prazoDias: 15 } },
      'GET /contratos/modelos': { corpo: MODELOS_CONTRATO },
      'POST /contratos/modelos/{id}/previa': { corpo: PREVIA_CONTRATO_TRIMESTRAL },
    };
    const api = await prepararTreinadoraAurora(page, { tema: 'ESCURO', rotasExtras });

    await page.goto('/treinador/contratos');
    await expect(page.getByText('Contrato de Consultoria Trimestral', { exact: true })).toBeVisible();
    await expect(page.getByText('Contrato de Acompanhamento Anual', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Editar modelo Contrato de Consultoria Trimestral' }).click();
    const folha = page.getByRole('dialog', { name: 'Editar modelo de contrato' });
    await expect(folha).toBeVisible();
    await folha.getByRole('tab', { name: 'Prévia' }).click();
    await expect(folha.getByText(ALUNO_LUCAS.nome, { exact: false })).toBeVisible();
    await expect(folha.getByText('Vila Aurora/SP', { exact: false })).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: '14-contrato-digital-1920-escuro.png',
      ordem: '14',
      tela: 'Contrato digital',
      rota: '/treinador/contratos',
      estado: '2 modelos de contrato, prazo de 15 dias configurado e FolhaModeloDeContrato aberta na aba Prévia',
      api,
    });
  });

  test('15 - Cobranças do financeiro em todas as situações (escuro 1920x1080)', async ({ page }) => {
    const rotasExtras: RespostasApi = {
      'GET /financeiro/painel': { corpo: PAINEL_FINANCEIRO_AURORA },
      'GET /financeiro/planos': (p, route) =>
        json(route, p.busca.get('arquivados') === 'true' ? [] : PLANOS_AURORA),
      'GET /financeiro/conferencias': { corpo: { itens: [] } },
      'GET /financeiro/cobrancas': (_p, route) =>
        json(route, {
          itens: COBRANCAS_AURORA,
          total: COBRANCAS_AURORA.length,
          pagina: 0,
          totais: totaisDasCobrancas(COBRANCAS_AURORA),
        }),
      'GET /responsaveis': { corpo: [{ id: TREINADORA_AURORA.id, nome: TREINADORA_AURORA.nome }] },
    };
    const api = await prepararTreinadoraAurora(page, { tema: 'ESCURO', rotasExtras });

    await page.goto('/treinador/financeiro?aba=cobrancas&filtro=nenhum');
    await expect(page.getByRole('tab', { name: 'Cobranças', selected: true })).toBeVisible();
    await expect(page.getByText('Lucas Almeida', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Fernanda Martins', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Bruno Carvalho', { exact: true }).first()).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: '15-cobrancas-1920-escuro.png',
      ordem: '15',
      tela: 'Financeiro — Cobranças',
      rota: '/treinador/financeiro?aba=cobrancas&filtro=nenhum',
      estado: 'Todas as situações (4 pagas, 3 a vencer, 1 vencida) com totais saudáveis e sem conferências divergentes',
      api,
    });
  });

  test('16 - Lembretes de cobrança com prévia do e-mail da Aurora (escuro 1920x1080)', async ({ page }) => {
    const rotasExtras: RespostasApi = {
      'GET /financeiro/painel': { corpo: PAINEL_FINANCEIRO_AURORA },
      'GET /financeiro/lembretes': { corpo: LEMBRETES_AURORA },
      'GET /consultoria': { corpo: consultoriaAurora('ESCURO') },
    };
    const api = await prepararTreinadoraAurora(page, { tema: 'ESCURO', rotasExtras });

    await page.goto('/treinador/financeiro?aba=lembretes');
    await expect(page.getByRole('tab', { name: 'Lembretes', selected: true })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Mandar lembretes por e-mail' })).toBeChecked();
    await expect(page.getByTestId('previa-do-email-ANTES')).toBeVisible();
    await expect(page.getByText('Marina Duarte · Consultoria Aurora', { exact: false }).first()).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: '16-lembretes-1920-escuro.png',
      ordem: '16',
      tela: 'Financeiro — Lembretes',
      rota: '/treinador/financeiro?aba=lembretes',
      estado: 'Lembretes ligados (3 dias antes, no dia e 3 dias depois) com prévia de e-mail da Consultoria Aurora',
      excecoesProduto: ['previa-email-ficticios'],
      observacaoRelatorio: 'O subtítulo "Exemplo com dados fictícios. Nada é enviado daqui." vem fixo de app/src/treinador/financeiro/lembretes/PreviaDoEmail.tsx:48.',
      api,
    });
  });

  test('17 - Recebimento com Pix, InfinitePay e prévia do aluno (escuro 1920x1080)', async ({ page }) => {
    const rotasExtras: RespostasApi = {
      'GET /financeiro/painel': { corpo: PAINEL_FINANCEIRO_AURORA },
      'GET /financeiro/formas-de-recebimento': { corpo: FORMAS_AURORA },
      'GET /financeiro/recebimento-online': { corpo: RECEBIMENTO_AURORA },
    };
    const api = await prepararTreinadoraAurora(page, { tema: 'ESCURO', rotasExtras });

    await page.goto('/treinador/financeiro?aba=recebimento');
    await expect(page.getByRole('tab', { name: 'Recebimento', selected: true })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Pix copia e cola' })).toBeChecked();
    await expect(page.getByRole('heading', { name: 'O que o aluno vê' })).toBeVisible();
    await expect(page.getByRole('img', { name: /^Prévia, A vencer:/ })).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: '17-recebimento-1920-escuro.png',
      ordem: '17',
      tela: 'Financeiro — Recebimento',
      rota: '/treinador/financeiro?aba=recebimento',
      estado: '3 colunas com Pix e InfinitePay configurados, sem banner âmbar e prévia O que o aluno vê à direita',
      excecoesProduto: ['previa-recebimento-ficticios'],
      observacaoRelatorio: 'A nota "Dados de exemplo." vem fixa de app/src/dominio/recebimento.ts (AVISO_DADOS_DE_EXEMPLO).',
      api,
    });
  });

  test('18 - Convite em lote com modal Convites gerados aberta (escuro 1920x1080)', async ({ page }) => {
    const semAcesso = ALUNOS_AURORA.filter((a) => !a.temAcesso);
    const porId = new Map(semAcesso.map((a) => [a.id, a]));
    const rotasExtras: RespostasApi = {
      'GET /alunos': (p, route) => {
        const filtrados = p.busca.getAll('acesso').includes('SEM')
          ? ALUNOS_RESUMO_AURORA.filter((a) => !a.temAcesso)
          : ALUNOS_RESUMO_AURORA;
        const tamanho = Math.min(100, Number(p.busca.get('tamanho') ?? 30));
        const pagina = Number(p.busca.get('pagina') ?? 0);
        return json(route, { itens: filtrados.slice(pagina * tamanho, (pagina + 1) * tamanho), total: filtrados.length });
      },
      'GET /responsaveis': { corpo: [{ id: TREINADORA_AURORA.id, nome: TREINADORA_AURORA.nome }] },
      'GET /financeiro/alunos-em-atraso': { corpo: { alunoIds: [], truncado: false } },
      'GET /tags-de-alunos': { corpo: [] },
      'POST /alunos/lote/convites': (p, route) => {
        const { alunoIds } = p.corpo as { alunoIds: string[] };
        const resultados: ResultadoDoConvite[] = alunoIds.map((alunoId) => {
          const aluno = porId.get(alunoId);
          return {
            alunoId,
            nome: aluno?.nome ?? 'Aluno',
            telefone: aluno?.telefone ?? '(11) 90000-0000',
            situacao: 'GERADO',
            link: `https://overtraining.app/convite#codigo=aurora-${alunoId.slice(-3)}`,
            validoAte: '2026-12-08T02:59:59Z',
          };
        });
        return json(route, { resultados });
      },
    };
    const api = await prepararTreinadoraAurora(page, { tema: 'ESCURO', rotasExtras });

    await page.goto('/treinador/alunos');
    await expect(page.getByRole('link', { name: /^Abrir Lucas Almeida/ })).toBeVisible();

    await page.getByRole('button', { name: /^Filtros/ }).click();
    const painelDeFiltros = page.getByRole('dialog', { name: 'Filtros de alunos' });
    await painelDeFiltros.getByRole('group', { name: 'Acesso ao app' }).getByRole('button', { name: /^Sem acesso/ }).click();
    await painelDeFiltros.getByRole('button', { name: /^Mostrar \d/ }).click();
    await expect(page.getByRole('link', { name: /^Abrir Lucas Almeida/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Abrir Amanda Oliveira/ })).toBeVisible();

    await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
    await page.getByRole('button', { name: 'Marcar visíveis', exact: true }).click();
    await page.getByRole('button', { name: 'Manutenção coletiva', exact: true }).click();
    const manutencao = page.getByRole('dialog', { name: 'Manutenção coletiva' });
    await manutencao.getByRole('button', { name: /^O que alterar:/ }).click();
    await page.getByRole('option', { name: /^Gerar links de convite/ }).click();
    await manutencao.getByRole('button', { name: 'Gerar links de convite (3)' }).click();
    await page.getByRole('alertdialog', { name: 'Gerar convites de acesso?' }).getByRole('button', { name: 'Gerar convites', exact: true }).click();

    const modal = page.getByRole('dialog', { name: 'Convites gerados' });
    await expect(modal).toBeVisible();
    await expect(modal.getByText('3 convites gerados', { exact: true })).toBeVisible();
    await expect(modal.getByRole('button', { name: 'Enviar pelo WhatsApp para Amanda Oliveira' })).toBeVisible();
    await expect(modal.getByRole('button', { name: 'Copiar mensagem para Amanda Oliveira' })).toBeVisible();
    await expect(modal.getByRole('button', { name: /^Baixar CSV/ })).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: '18-convite-em-lote-1920-escuro.png',
      ordem: '18',
      tela: 'Convite em lote',
      rota: '/treinador/alunos',
      estado: 'Modal Convites gerados aberta para 3 alunos sem acesso com WhatsApp, Copiar mensagem e Baixar CSV',
      api,
    });
  });

  async function capturarAparencia(page: Page, tema: 'ESCURO' | 'CLARO', ordem: '19a' | '19b', arquivo: string) {
    const rotasExtras: RespostasApi = {
      'GET /consultoria': { corpo: consultoriaAurora(tema) },
    };
    const api = await prepararTreinadoraAurora(page, { tema, rotasExtras });

    await page.goto('/treinador/marca');
    await expect(page.getByRole('group', { name: 'Escuras' })).toBeVisible();
    await expect(page.getByTestId('previa-da-paleta')).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo,
      ordem,
      tela: `Aparência e marca (${tema === 'ESCURO' ? 'escuro' : 'claro'})`,
      rota: '/treinador/marca',
      estado: `Identidade Consultoria Aurora (#0F766E, logo PNG) e prévia ao vivo do app do aluno em tema ${tema === 'ESCURO' ? 'escuro' : 'claro'}`,
      api,
    });
  }

  test('19a - Aparência e marca com prévia ao vivo (escuro 1920x1080)', async ({ page }) => {
    await capturarAparencia(page, 'ESCURO', '19a', '19-aparencia-1920-escuro.png');
  });

  test.describe('19b - Aparência e marca em tema claro', () => {
    test.use({ colorScheme: 'light' });

    test('19b - Aparência e marca com prévia ao vivo (claro 1920x1080)', async ({ page }) => {
      await capturarAparencia(page, 'CLARO', '19b', '19-aparencia-1920-claro.png');
    });
  });

  test('20 - Equipe com membros, perfis e convite pendente (escuro 1920x1080)', async ({ page }) => {
    const rotasExtras: RespostasApi = {
      'GET /usuarios': { corpo: MEMBROS_AURORA },
      'GET /perfis': { corpo: PERFIS_AURORA },
      'GET /permissoes/catalogo': { corpo: CATALOGO_DE_EXEMPLO },
    };
    const api = await prepararTreinadoraAurora(page, { tema: 'ESCURO', rotasExtras });

    await page.goto('/treinador/equipe');
    const tabela = page.getByRole('table', { name: 'Membros da equipe' });
    const lateral = page.getByRole('complementary', { name: 'Convites e perfis da equipe' });
    await expect(tabela).toBeVisible();
    await expect(lateral).toBeVisible();
    await expect(tabela.getByText('Marina Duarte', { exact: true })).toBeVisible();
    await expect(tabela.getByText('Rafael Mendes', { exact: true })).toBeVisible();
    await expect(tabela.getByText('Beatriz Nogueira', { exact: true })).toBeVisible();
    await expect(tabela.getByText('Thiago Barros', { exact: true })).toBeVisible();
    await expect(lateral.getByText('carolina.lima@exemplo.com', { exact: true })).toBeVisible();

    await salvarCapturaMarketing(page, {
      arquivo: '20-equipe-1920-escuro.png',
      ordem: '20',
      tela: 'Equipe e permissões',
      rota: '/treinador/equipe',
      estado: '4 membros ativos por perfil na tabela + painel lateral com convite pendente e resumo por perfil',
      api,
    });
  });

  test('21 - Importação de planilha completa na Etapa 4 Prévia (escuro 1920x1080)', async ({ page }) => {
    const rotasExtras: RespostasApi = {
      'GET /exercicios': {
        corpo: [
          { id: 'ex-1', nome: 'Agachamento livre com barra', grupoMuscular: 'Quadríceps' },
          { id: 'ex-2', nome: 'Supino reto com barra', grupoMuscular: 'Peito' },
          { id: 'ex-3', nome: 'Remada curvada pronada', grupoMuscular: 'Costas' },
        ],
      },
      'GET /alimentos': {
        corpo: [
          { id: 'al-1', nome: 'Arroz branco cozido', porcaoGramas: 100 },
          { id: 'al-2', nome: 'Frango grelhado (peito)', porcaoGramas: 100 },
          { id: 'al-3', nome: 'Ovo de galinha cozido', porcaoGramas: 50 },
        ],
      },
      'POST /importacoes/planilha-completa/analisar': { corpo: ANALISE_PLANILHA_AURORA },
      'POST /importacoes/planilha-completa/previa': { corpo: PREVIA_PLANILHA_AURORA },
    };
    const api = await prepararTreinadoraAurora(page, { tema: 'ESCURO', rotasExtras });

    await page.goto('/treinador/importacao/planilha-completa');
    await expect(page.getByRole('heading', { name: 'Planilha completa', level: 1 })).toBeVisible();

    // Etapa 1: Arquivo
    await page.getByLabel('Arquivo da planilha').setInputFiles({
      name: 'migracao-consultoria-aurora.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from('PK aurora-planilha'),
    });
    await page.getByRole('button', { name: 'Continuar' }).click();

    // Etapa 2: Abas
    await expect(page.getByText('Abas da planilha', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar' }).click();

    // Etapa 3: Nomes (sugestões já preenchidas automaticamente)
    await expect(page.getByText('Agachamento livre', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Gerar prévia' }).click();

    // Etapa 4: Prévia
    await expect(page.getByText('O que vai acontecer', { exact: true })).toBeVisible();
    await expect(page.getByText('Vai criar 10 alunos, sem convite.')).toBeVisible();
    await expect(page.getByText('Problemas encontrados')).toHaveCount(0);

    await salvarCapturaMarketing(page, {
      arquivo: '21-importacao-planilha-1920-escuro.png',
      ordem: '21',
      tela: 'Importação de planilha completa',
      rota: '/treinador/importacao/planilha-completa',
      estado: 'Etapa 4 (Prévia) com 10 alunos, 28 divisões de treino, 10 planos alimentares, 64 pesos e zero problemas',
      api,
    });
  });
}
