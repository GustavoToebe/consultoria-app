import type { CampoDaInscricao, ContagensInscricoes, InscricaoDetalhe, InscricaoPublica, InscricaoResumo } from '../src/api/inscricoesTipos';
import { MARCA, type RespostasApi, TREINADOR } from './api-falsa';

/** Inscrições fictícias e as rotas que a tela Interessados sempre consulta. Só dados fictícios. */

export const CODIGO = 'codigo-de-teste-abcdefghijk';

/** Os campos fixos que a página pública mostra quando o treinador não esconde nenhum (o Instagram também se esconde, 04/12). */
export const CAMPOS_FIXOS: CampoDaInscricao[] = ['EMAIL', 'INSTAGRAM', 'SEXO', 'OBJETIVO', 'INTERESSE', 'MODALIDADE', 'PREVISAO_INICIO', 'ORIGEM'];

/** `GET /publico/inscricoes/{codigo}`: sem texto, com todos os campos fixos e sem perguntas, salvo o que vier em `extra`. */
export function paginaPublica(extra: Partial<InscricaoPublica> = {}): InscricaoPublica {
  return { consultoria: MARCA, texto: null, textoVersao: null, aberta: true, campos: CAMPOS_FIXOS, perguntas: null, planos: [],
    mostrarPrecoDosPlanos: false, ...extra };
}

export function idDe(n: number): string {
  return `i0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

export function resumoFalso(n: number, extra: Partial<InscricaoResumo> = {}): InscricaoResumo {
  return {
    id: idDe(n),
    nome: `Pessoa Fictícia ${n}`,
    objetivo: null,
    whatsapp: '(11) 98765-4321',
    email: null,
    situacao: 'NOVA',
    pagamento: 'NAO_CONTROLADO',
    responsavelId: null,
    responsavelNome: null,
    alunoId: null,
    aceitaEm: null,
    criadaEm: '2026-10-18T13:00:00Z',
    ultimaAtividadeEm: '2026-10-18T13:00:00Z',
    ciclo: 1,
    origem: null,
    propostaPlanoNome: null,
    proximoRetorno: null,
    planoComercialId: null,
    planoComercialNome: null,
    origemCadastro: 'LINK_PUBLICO',
    temRetornoEmDia: false,
    versao: 1,
    duplicidade: { alunoExistente: false, alunoId: null, outrasInscricoesAbertas: 0, outrasInscricoesAnteriores: 0 },
    tentativasSemResposta: 0,
    destaques: [],
    primeirosPassos: null,
    chamarDeNovoEm: null,
    ...extra,
  };
}

export function detalheFalso(r: InscricaoResumo, extra: Partial<InscricaoDetalhe> = {}): InscricaoDetalhe {
  const { proximoRetorno: _retorno, propostaPlanoNome: _plano, primeirosPassos: _passos, ...base } = r;
  return {
    ...base,
    instagram: null,
    observacao: null,
    criadaPorNome: null,
    interesse: null,
    modalidadeDesejada: null,
    previsaoInicio: null,
    origemInformada: null,
    origemLink: null,
    cienciaEm: null,
    cienciaTexto: null,
    motivoEncerramento: null,
    motivoDetalhe: null,
    encerradaEm: null,
    encerradaPorNome: null,
    pagamentoConfirmadoPorNome: null,
    pagamentoConfirmadoEm: null,
    relacionadaA: null,
    proposta: {
      planoId: null, planoNome: null, modalidade: null, periodicidade: null, valorReferenciaCentavos: null, valorCentavos: null,
      condicoes: null, atualizadaEm: null, atualizadaPorNome: null,
    },
    atualizadaEm: '2026-10-18T13:00:00Z',
    notas: [],
    retornos: [],
    eventos: [],
    respostas: null,
    cobrancaOnline: null,
    provedoresDoLink: [],
    ...extra,
  };
}

export function contagensFalsas(extra: Partial<ContagensInscricoes['porSituacao']> = {}, retornos: Partial<Pick<ContagensInscricoes, 'retornosAtrasados' | 'retornosHoje'>> = {}): ContagensInscricoes {
  const porSituacao = { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0, ACEITA: 0, RECUSADA: 0, DESISTIU: 0, ...extra };
  const abertas = porSituacao.NOVA + porSituacao.EM_CONTATO + porSituacao.EM_NEGOCIACAO;
  const todas = abertas + porSituacao.ACEITA + porSituacao.RECUSADA + porSituacao.DESISTIU;
  const valorPropostasPorSituacao = { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0, ACEITA: 0, RECUSADA: 0, DESISTIU: 0 };
  return { porSituacao, abertas, encerradas: porSituacao.RECUSADA + porSituacao.DESISTIU, todas, retornosAtrasados: 0, retornosHoje: 0, valorPropostasPorSituacao, ...retornos };
}

/** Rotas de apoio da tela (link, equipe, contagens, retornos); quem testa soma as da lista e da inscrição. */
export function rotasDaTela(extra: RespostasApi = {}): RespostasApi {
  return {
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /responsaveis': { corpo: [{ id: TREINADOR.id, nome: TREINADOR.nome }] },
    'GET /inscricoes/configuracao': {
      corpo: { aberta: true, codigo: CODIGO, link: `https://consultoria.exemplo.test/inscricao/${CODIGO}`, responsavelId: TREINADOR.id, texto: null, camposOcultos: [], versao: 2 },
    },
    'GET /inscricoes/links': {
      corpo: [{
        id: 'q-padrao',
        nome: 'Inscrição',
        padrao: true,
        aberta: true,
        codigo: CODIGO,
        link: `https://consultoria.exemplo.test/inscricao/${CODIGO}`,
        responsavelId: TREINADOR.id,
        proximoQuestionarioId: null,
        texto: null,
        camposOcultos: [],
        versao: 2,
      }],
    },
    'GET /inscricoes/contagens': { corpo: contagensFalsas() },
    'GET /inscricoes/retornos': { corpo: [] },
    ...extra,
  };
}

/**
 * Detalhe cheio para o modal do interessado (14/12): contato completo, possível duplicidade com aluno, respostas da página
 * (uma sem resposta), proposta, retorno, eventos (a inscrição recebida sem autor) e uma nota. Só dados fictícios.
 */
export function detalheCheio(n: number, extra: Partial<InscricaoDetalhe> = {}): InscricaoDetalhe {
  return detalheFalso(resumoFalso(n, {
    situacao: 'EM_NEGOCIACAO', pagamento: 'CONFIRMADO_MANUAL', email: `pessoa${n}@exemplo.invalid`, objetivo: 'Hipertrofia',
    responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome, origem: 'INSTAGRAM', versao: 3,
    duplicidade: { alunoExistente: true, alunoId: 'a0000000-0000-4000-8000-000000000001', outrasInscricoesAbertas: 0, outrasInscricoesAnteriores: 0 },
  }), {
    instagram: 'pessoa.ficticia',
    pagamentoConfirmadoPorNome: TREINADOR.nome, pagamentoConfirmadoEm: '2026-10-17T21:00:00Z',
    proposta: {
      planoId: null, planoNome: 'Consultoria online', modalidade: 'ONLINE', periodicidade: 'MENSAL', valorReferenciaCentavos: 20000, valorCentavos: 18000,
      condicoes: 'Primeiro mês com desconto.', atualizadaEm: '2026-10-17T20:00:00Z', atualizadaPorNome: TREINADOR.nome,
    },
    retornos: [{ id: 'r1', descricao: 'Ligar para fechar o plano', data: '2030-10-30', responsavelId: TREINADOR.id, responsavelNome: TREINADOR.nome,
      concluidoEm: null, concluidoPorNome: null, criadoEm: '2026-10-17T20:00:00Z', versao: 1 }],
    eventos: [
      { id: 'e1', tipo: 'CRIADA', ciclo: 1, de: null, para: null, motivo: null, detalhe: null, autorNome: null, criadoEm: '2026-10-15T18:24:00Z' },
      { id: 'e2', tipo: 'ETAPA', ciclo: 1, de: 'NOVA', para: 'EM_CONTATO', motivo: null, detalhe: null, autorNome: TREINADOR.nome, criadoEm: '2026-10-16T12:00:00Z' },
      { id: 'e3', tipo: 'PAGAMENTO', ciclo: 1, de: 'AGUARDANDO', para: 'CONFIRMADO_MANUAL', motivo: null, detalhe: null, autorNome: TREINADOR.nome, criadoEm: '2026-10-17T21:00:00Z' },
    ],
    notas: [{ id: 'n1', texto: 'Prefere conversar à noite.', autorId: TREINADOR.id, autorNome: TREINADOR.nome, criadaEm: '2026-10-16T13:00:00Z' }],
    respostas: {
      questionarioVersaoId: 'qv-1', questionarioVersaoNumero: 1,
      modelo: { instrucoes: [], secoes: [{ titulo: 'Plano combinado', perguntas: [
        { id: 'pc1', tipo: 'ESCOLHA_UNICA', rotulo: 'Qual plano combinou?', obrigatoria: false, opcoes: [{ id: 'o1', rotulo: 'Plano mensal' }, { id: 'o2', rotulo: 'Plano trimestral' }] },
        { id: 'pc2', tipo: 'TEXTO', rotulo: 'Alguma condição especial?', obrigatoria: false },
      ] }] },
      respostas: { pc1: 'o1' },
    },
    ...extra,
  });
}

/** Indicadores comerciais sem base (lote 4 do CRM), para as respostas falsas que não olham esses números. */
export const SEM_COMERCIAIS = {
  horasAtePrimeiroContato: { mediana: null, media: null },
  funil: { novas: 0, emContato: 0, emNegociacao: 0, aceitas: 0, recusadas: 0, desistencias: 0 },
  porOrigemCadastro: [],
  porResponsavel: [],
  propostas: { abertasCentavos: null, abertasQuantidade: 0, aceitasCentavos: null, aceitasQuantidade: 0 },
  contatos: { registrados: 0, respondidos: 0, taxa: null },
  porResposta: [],
};
