import type { AvaliacaoFisica, CampoDaMedida, MedidasCorporais } from '../../../src/api/avaliacaoFisicaTipos';
import type {
  AguaRegistrada,
  Atualizacao,
  ConteudoDieta,
  ConteudoQuestionario,
  ConteudoMobilidadeApi,
  ConteudoTreino,
  PainelAluno,
  PastaDoAluno,
  PlanoDetalhe,
  RegistroMobilidadeEnvio,
  RegistroMobilidadeFeito,
  RegistroPeso,
  RespostasAtualizacao,
  SessoesConcluidasResponse,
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
  rotasTreino,
} from '../fatia-01-treino-dieta';
import { ALUNO_LUCAS, HOJE_DATA, HOJE_ISO_ALUNO, MARCA_AURORA } from '../seed-base-aurora';
import { estado, type Estado } from './estado';

/**
 * Dados do app do aluno (Lucas Almeida) nos fluxos `aluno-geral`. Treino, dieta e mobilidade são os MESMOS objetos que o
 * painel termina de montar (fatia-01), lidos das rotas exportadas de lá.
 * shortcut: lidos das rotas porque a fatia-01 ainda não exporta `CONTEUDO_DIETA`/`VERSAO_*`; trocar pelos exports quando existirem.
 */
function corpo<T>(rotas: RespostasApi, chave: string): T {
  const r = rotas[chave];
  if (!r || typeof r === 'function' || r.corpo === undefined) throw new Error(`Rota da fatia-01 ausente: ${chave}`);
  return r.corpo as T;
}

const DETALHE_TREINO = corpo<PlanoDetalhe<ConteudoTreino>>(rotasTreino(), `GET /planos-treino/${PLANO_TREINO_ID}`);
export const VERSAO_DIETA = corpo<VersaoDetalhe<ConteudoDieta>>(rotasDieta(), `GET /planos-dieta/${PLANO_DIETA_ID}/versoes/2`);
export const VERSAO_MOBILIDADE = corpo<VersaoDetalhe<ConteudoMobilidadeApi>>(
  rotasMobilidade(),
  `GET /planos-mobilidade/${PLANO_MOBILIDADE_ID}/versoes/1`,
);

const VERSAO_TREINO = DETALHE_TREINO.versoes[DETALHE_TREINO.versoes.length - 1];
export const SESSAO_DE_HOJE = CONTEUDO_TREINO.sessoes.find((s) => s.diaSemana === 1)!;

/** Última carga de trabalho dos exercícios da sessão de hoje (a semana anterior). */
const CARGAS_ANTERIORES = [80, 70, 22, 60, 10, 32];
const ultimasCargas: Record<string, UltimaCarga> = Object.fromEntries(
  SESSAO_DE_HOJE.exercicios.flatMap((e, i) =>
    e.exercicioId ? [[e.exercicioId, { carga: CARGAS_ANTERIORES[i] ?? null, repeticoes: 8, data: '2026-11-23' }]] : [],
  ),
);

export function painelDoLucas(): PainelAluno {
  return {
    atualizacao: null,
    marca: MARCA_AURORA,
    aluno: { nome: ALUNO_LUCAS.nome },
    treino: {
      planoId: PLANO_TREINO_ID,
      versaoId: VERSAO_TREINO.id,
      numero: VERSAO_TREINO.numero,
      titulo: DETALHE_TREINO.plano.titulo,
      inicio: DETALHE_TREINO.plano.inicio,
      fim: DETALHE_TREINO.plano.fim,
      publicadoEm: VERSAO_TREINO.publicadoEm,
      conteudo: CONTEUDO_TREINO,
    },
    ultimasCargas,
    configuracao: { arredondamentoKg: 1, tipoTrabalho: 'WS' },
    geradoEm: HOJE_ISO_ALUNO,
  };
}

export const PASTA_DO_LUCAS: PastaDoAluno = {
  id: 'b1000000-0000-4000-8000-000000000020',
  titulo: 'Ciclo 04 · Novembro e dezembro',
  inicio: DETALHE_TREINO.plano.inicio,
  fim: DETALHE_TREINO.plano.fim,
  concluidaEm: null,
  atual: true,
  temTreino: true,
  temDieta: true,
  temMobilidade: true,
};

const SESSOES_ANTERIORES: SessoesConcluidasResponse['sessoes'] = [
  ['2026-11-23', 'sessao-a'],
  ['2026-11-24', 'sessao-b'],
  ['2026-11-26', 'sessao-c'],
  ['2026-11-27', 'sessao-d'],
].map(([data, sessaoUid], i) => ({
  id: `c2000000-0000-4000-8000-00000000010${i}`,
  planoVersaoId: VERSAO_TREINO.id,
  sessaoUid,
  data,
  concluida: true,
  resultado: 'COMPLETA' as const,
  duracaoSegundos: 3000 + i * 60,
  comentario: null,
}));

export const PESOS_DO_LUCAS: RegistroPeso[] = [
  ['2026-10-12', 79.4],
  ['2026-10-19', 79.9],
  ['2026-10-26', 80.3],
  ['2026-11-02', 80.8],
  ['2026-11-09', 81.2],
  ['2026-11-16', 81.7],
  ['2026-11-23', 82.1],
].map(([data, pesoKg], i, todos) => ({
  id: `p2000000-0000-4000-8000-00000000000${i}`,
  data: data as string,
  pesoKg: pesoKg as number,
  variacao: i === 0 ? null : Math.round(((pesoKg as number) - (todos[i - 1][1] as number)) * 10) / 10,
  observacao: null,
  metaDoPeso: 'AUMENTAR' as const,
}));

/** Medidas (cm) por data; os lados diferem no braço para o gráfico mostrar direito × esquerdo com a legenda. */
const MEDIDAS_POR_DATA: [string, number[]][] = [
  ['2026-10-12', [36.5, 36.0, 101.0, 81.5, 84.0, 97.0, 57.0, 56.5, 37.5, 37.5]],
  ['2026-11-09', [37.2, 36.8, 102.5, 81.0, 83.5, 97.5, 57.8, 57.3, 37.8, 37.8]],
  ['2026-11-23', [37.8, 37.3, 103.5, 80.5, 83.0, 98.0, 58.5, 58.0, 38.2, 38.2]],
];
const CAMPOS: CampoDaMedida[] = ['bracoDireito', 'bracoEsquerdo', 'peitoral', 'cintura', 'abdomen', 'quadril', 'coxaDireita', 'coxaEsquerda', 'panturrilhaDireita', 'panturrilhaEsquerda'];

/** Avaliações nas datas de `PESOS_DO_LUCAS`, com o peso daquele dia (a API junta o registro de peso da mesma data). */
export const AVALIACOES_DO_LUCAS: AvaliacaoFisica[] = MEDIDAS_POR_DATA.map(([data, valores], i) => ({
  id: `a2000000-0000-4000-8000-00000000000${i}`,
  data,
  medidas: Object.fromEntries(CAMPOS.map((c, j) => [c, valores[j]])) as MedidasCorporais,
  observacao: null,
  pesoKg: PESOS_DO_LUCAS.find((p) => p.data === data)?.pesoKg ?? null,
  versao: 1,
  criadoEm: `${data}T10:00:00-03:00`,
  alteradoEm: `${data}T10:00:00-03:00`,
}));

const MODELO_ATUALIZACAO: ConteudoQuestionario = {
  formato: 2,
  instrucoes: ['Responda pensando nas últimas duas semanas para ajustarmos o próximo ciclo.'],
  secoes: [
    {
      uid: 'sec-quinzena',
      titulo: 'Como foram as duas semanas',
      perguntas: [
        { id: 'peso', tipo: 'PESO', rotulo: 'Peso em jejum', obrigatoria: true },
        { id: 'sono', tipo: 'NOTA', rotulo: 'Qualidade do sono', obrigatoria: true, min: 0, max: 10, rotuloMin: 'Ruim', rotuloMax: 'Ótimo' },
        { id: 'energia', tipo: 'NOTA', rotulo: 'Energia nos treinos', obrigatoria: true, min: 0, max: 10, rotuloMin: 'Baixa', rotuloMax: 'Alta' },
        {
          id: 'dieta',
          tipo: 'ESCOLHA_UNICA',
          rotulo: 'Quanto da dieta você seguiu?',
          obrigatoria: true,
          opcoes: [
            { id: 'toda', rotulo: 'Toda' },
            { id: 'quase', rotulo: 'Quase toda' },
            { id: 'metade', rotulo: 'Metade ou menos' },
          ],
        },
        { id: 'relato', tipo: 'TEXTO_LONGO', rotulo: 'Algo que o treinador precisa saber?', obrigatoria: false },
      ],
    },
  ],
};

/** Atualização de hoje (ABERTA) da pasta atual do Lucas; o envio vira ENVIADA e grava o peso, como o servidor. */
export const ATUALIZACAO_DO_LUCAS: Atualizacao = {
  id: 'e2000000-0000-4000-8000-000000000001',
  pastaId: PASTA_DO_LUCAS.id,
  alunoId: ALUNO_LUCAS.id,
  nomeAluno: ALUNO_LUCAS.nome,
  dataAtualizacao: HOJE_DATA,
  fase: 'ABERTA',
  diasParaData: 0,
  diasDeAtraso: 0,
  atrasoAte: null,
  atrasoMotivo: null,
  questionarioVersaoNumero: 1,
  questionarioVersaoId: 'q2000000-0000-4000-8000-000000000001',
  questionarioNome: null,
  modelo: MODELO_ATUALIZACAO,
  respostas: null,
  enviadaEm: null,
  feedback: null,
  versao: 1,
  resumo: { diasComTreino: 9, mediaDiasPorSemana: 4.5, pesoAnterior: PESOS_DO_LUCAS[PESOS_DO_LUCAS.length - 1].pesoKg },
};

/** O que a API guarda nos fluxos com registro (o POST muda o que o GET seguinte devolve). */
export interface EstadoDoLucas {
  mobilidade: Estado<RegistroMobilidadeFeito[]>;
  agua: Estado<AguaRegistrada[]>;
  pesos: Estado<RegistroPeso[]>;
  atualizacao: Estado<Atualizacao>;
}

export function novoEstadoDoLucas(opcoes: { mobilidadeFeita?: string[] } = {}): EstadoDoLucas {
  const secaoDoItem = (uid: string) => VERSAO_MOBILIDADE.conteudo.secoes.find((s) => s.itens.some((i) => i.uid === uid))!.uid;
  return {
    mobilidade: estado(
      (opcoes.mobilidadeFeita ?? []).map((itemUid) => ({
        planoVersaoId: VERSAO_MOBILIDADE.id,
        secaoUid: secaoDoItem(itemUid),
        itemUid,
        data: HOJE_DATA,
        feito: true,
      })),
    ),
    agua: estado<AguaRegistrada[]>([
      { data: '2026-11-28', aguaMl: 3000 },
      { data: '2026-11-29', aguaMl: 3250 },
      { data: HOJE_DATA, aguaMl: 1500 },
    ]),
    pesos: estado(PESOS_DO_LUCAS),
    atualizacao: estado(ATUALIZACAO_DO_LUCAS),
  };
}

/** Rotas da atualização (só A11: com elas o Início ganha a faixa "Sua próxima atualização", que o A01 não mostra). */
export function rotasDaAtualizacao(e: EstadoDoLucas): RespostasApi {
  return {
    'GET /aluno/painel': (_p, route) => json(route, { ...painelDoLucas(), atualizacao: e.atualizacao.valor } satisfies PainelAluno),
    'GET /aluno/atualizacao': (_p, route) => json(route, e.atualizacao.valor),
    'POST /aluno/atualizacao/enviar': (p, route) => {
      const { respostas } = p.corpo as { respostas: RespostasAtualizacao };
      const peso = Number(respostas.peso);
      if (Number.isFinite(peso) && peso > 0) {
        const anterior = e.pesos.valor[e.pesos.valor.length - 1];
        e.pesos.valor = [
          ...e.pesos.valor.filter((r) => r.data !== HOJE_DATA),
          { id: 'p2000000-0000-4000-8000-000000000099', data: HOJE_DATA, pesoKg: peso, variacao: Math.round((peso - anterior.pesoKg) * 10) / 10, observacao: null, metaDoPeso: 'AUMENTAR' },
        ];
      }
      e.atualizacao.valor = { ...e.atualizacao.valor, fase: 'ENVIADA', respostas, enviadaEm: HOJE_ISO_ALUNO, versao: 2 };
      return json(route, e.atualizacao.valor);
    },
  };
}

const aceitar = (lote: { id: string }[]) => ({ resultados: lote.map((r) => ({ id: r.id, situacao: 'ACEITO', motivo: null })) });

/** Rotas do app do Lucas com o plano da fatia-01; `extra` sobrescreve. Sem `GET /aluno/financeiro`: o do seed já é o formato atual. */
export function rotasDoLucas(e: EstadoDoLucas, extra: RespostasApi = {}): RespostasApi {
  return {
    'GET /aluno/painel': { corpo: painelDoLucas() },
    'GET /aluno/dieta': { corpo: { dieta: VERSAO_DIETA } },
    'GET /aluno/mobilidade': { corpo: { mobilidade: VERSAO_MOBILIDADE } },
    'GET /aluno/mobilidade/registros': (_p, route) => json(route, e.mobilidade.valor),
    'POST /aluno/mobilidade/registros': (p, route) => {
      const lote = (p.corpo as { registros: RegistroMobilidadeEnvio[] }).registros;
      for (const r of lote) {
        const resto = e.mobilidade.valor.filter((m) => !(m.itemUid === r.itemUid && m.data === r.data && m.planoVersaoId === r.planoVersaoId));
        e.mobilidade.valor = [...resto, { planoVersaoId: r.planoVersaoId, secaoUid: r.secaoUid, itemUid: r.itemUid, data: r.data, feito: r.feito }];
      }
      return json(route, aceitar(lote));
    },
    'GET /aluno/pastas': { corpo: [PASTA_DO_LUCAS] },
    'GET /aluno/agua': (_p, route) => json(route, e.agua.valor),
    'POST /aluno/agua': (p, route) => {
      const lote = (p.corpo as { registros: { id: string; data: string; aguaMl: number }[] }).registros;
      for (const r of lote) e.agua.valor = [...e.agua.valor.filter((a) => a.data !== r.data), { data: r.data, aguaMl: r.aguaMl }];
      return json(route, aceitar(lote));
    },
    'GET /aluno/pesos': (_p, route) => json(route, e.pesos.valor),
    'GET /aluno/execucoes': { corpo: [] },
    'POST /aluno/execucoes/lote': (p, route) => json(route, aceitar((p.corpo as { registros: { id: string }[] }).registros)),
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 14, sessoes: SESSOES_ANTERIORES } satisfies SessoesConcluidasResponse },
    'POST /aluno/sessoes-concluidas': (p, route) => json(route, aceitar((p.corpo as { registros: { id: string }[] }).registros)),
    'GET /aluno/exercicios/demonstracoes': { corpo: [] },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/atualizacoes': { corpo: [] },
    'GET /aluno/ciclo': { corpo: { ativo: false, duracaoHabitual: null, mostrarFases: false, registros: [] } },
    'GET /aluno/progresso': { corpo: [] },
    'GET /aluno/avaliacoes-fisicas': { corpo: AVALIACOES_DO_LUCAS },
    'GET /aluno/fotos/linha-do-tempo': { corpo: [] },
    'GET /aluno/uso-de-imagem': { corpo: { autorizadoEm: null } },
    'GET /aluno/lembretes-de-cobranca': { corpo: { receber: true } },
    ...extra,
  };
}
