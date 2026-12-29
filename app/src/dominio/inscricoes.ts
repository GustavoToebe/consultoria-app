import { codigoApi, emailValido, errosPorCampo } from '@plataforma/web';

import type {
  AprovacaoResponse,
  AprovarInscricaoRequest,
  CampoDaInscricao,
  CanalDoContato,
  ContagensInscricoes,
  DuplicidadeInscricao,
  Encerramento,
  EtapaAberta,
  CobrancaOnline,
  EventoInscricao,
  FiltroInscricoes,
  IndicadoresInscricoes,
  InscricaoPublicaRequest,
  Interesse,
  Modalidade,
  ModalidadeDesejada,
  ModoFinanceiroDaAprovacao,
  MotivoEncerramento,
  Origem,
  OrigemInformada,
  PagamentoInscricao,
  Periodicidade,
  PrevisaoInicio,
  PropostaInscricao,
  SituacaoInscricao,
  TipoEventoInscricao,
  CriarInscricaoManualRequest,
} from '../api/inscricoesTipos';
import type { ConteudoQuestionario, OpcaoQuestionario, RespostasAtualizacao } from '../api/tipos';
import { centavosDaTela, centavosParaTela, inteiroComMilhar, SEM_DADO, somarDias } from './formatos';
import { LINK_DE_ENTRADA_DO_ALUNO, TAMANHO_DO_CODIGO } from './otpAluno';
import { erroDoUsuarioDaRede } from './redesSociais';
import { NAO_SE_APLICA, textoDaResposta } from './atualizacaoQuestionario';
import { avaliarRespostas, respondida, respostasParaEnviar } from './respostasAtualizacao';
import { erroDoTelefonePais, formatarTelefoneComPais, linkDoWhatsApp as linkDoWhatsAppDoTelefone } from './telefone';

/**
 * Regras puras da inscrição por link e da fila de interessados. As validações espelham a API (`InscricaoPublicaRequest`
 * e `Formatos.telefone`), que decide de verdade; o telefone e o e-mail usam as regras do `@plataforma/web`, iguais ao
 * `web/Formatos.java`.
 */

export type TipoDeSelo = 'sucesso' | 'atencao' | 'perigo' | 'neutro';

/** Limites dos campos (mesmos do `@Size` da API). */
export const LIMITES_INSCRICAO = {
  nome: 120, email: 254, instagram: 200, objetivo: 500, texto: 2000, nota: 2000,
  motivoDetalhe: 300, motivoReabertura: 200, condicoes: 500, planoNome: 120, retorno: 200,
  modeloNome: 60, modeloTexto: 1000, notaInicial: 1000,
} as const;

/** `GET /inscricoes/configuracao` responde 404 sem formulário de inscrição padrão (a API não devolve mais "desligado"). */
export const SEM_FORMULARIO_PADRAO = 'Não há formulário de inscrição padrão. Defina um em Planejamento › Inscrição.';

const SITUACOES: Record<SituacaoInscricao, { texto: string; tipo: TipoDeSelo }> = {
  NOVA: { texto: 'Nova', tipo: 'neutro' },
  EM_CONTATO: { texto: 'Em contato', tipo: 'neutro' },
  EM_NEGOCIACAO: { texto: 'Em negociação', tipo: 'neutro' },
  ACEITA: { texto: 'Aceita', tipo: 'sucesso' },
  RECUSADA: { texto: 'Recusada', tipo: 'neutro' },
  DESISTIU: { texto: 'Desistiu', tipo: 'neutro' },
};

const PAGAMENTOS: Record<PagamentoInscricao, { texto: string; tipo: TipoDeSelo }> = {
  NAO_CONTROLADO: { texto: 'Não controlado', tipo: 'neutro' },
  AGUARDANDO: { texto: 'Aguardando', tipo: 'atencao' },
  CONFIRMADO_MANUAL: { texto: 'Confirmado (manual)', tipo: 'sucesso' },
  PAGO_ONLINE: { texto: 'Pago online', tipo: 'sucesso' },
};

/**
 * Selo da situação comercial: a etapa aberta é neutra (é etapa, não pendência; o destaque fica no retorno atrasado ou
 * de hoje, `seloDoRetorno`), verde aceita, cinza encerrada (nunca a cor da marca).
 */
export function seloDaSituacao(s: SituacaoInscricao): { texto: string; tipo: TipoDeSelo } {
  return SITUACOES[s];
}

export function seloDoPagamento(p: PagamentoInscricao): { texto: string; tipo: TipoDeSelo } {
  return PAGAMENTOS[p];
}

/** Filtros da lista, na ordem da tela. */
export const FILTROS_INSCRICOES: { valor: FiltroInscricoes; rotulo: string }[] = [
  { valor: 'ABERTAS', rotulo: 'Em atendimento' },
  { valor: 'NOVA', rotulo: 'Novas' },
  { valor: 'EM_CONTATO', rotulo: 'Em contato' },
  { valor: 'EM_NEGOCIACAO', rotulo: 'Em negociação' },
  { valor: 'ACEITA', rotulo: 'Aceitas' },
  { valor: 'ENCERRADAS', rotulo: 'Encerradas' },
  { valor: 'RECUSADA', rotulo: 'Recusadas' },
  { valor: 'DESISTIU', rotulo: 'Desistiram' },
  { valor: 'TODAS', rotulo: 'Todas' },
];

/** O registro manual da equipe: `PAGO_ONLINE` não é opção (só o provedor confirma). */
export const OPCOES_PAGAMENTO: { valor: PagamentoInscricao; rotulo: string }[] = [
  { valor: 'NAO_CONTROLADO', rotulo: 'Não controlado' },
  { valor: 'AGUARDANDO', rotulo: 'Aguardando' },
  { valor: 'CONFIRMADO_MANUAL', rotulo: 'Confirmado' },
];

/** Etapas abertas, na ordem do atendimento (as colunas do Kanban). */
export const ETAPAS_ABERTAS: readonly EtapaAberta[] = ['NOVA', 'EM_CONTATO', 'EM_NEGOCIACAO'];
/** Fora do atendimento, mostradas à parte no Kanban ("Mostrar aceitas e encerradas"). */
export const SITUACOES_ENCERRADAS: readonly SituacaoInscricao[] = ['ACEITA', 'RECUSADA', 'DESISTIU'];

export const estaAberta = (s: SituacaoInscricao): s is EtapaAberta => (ETAPAS_ABERTAS as readonly string[]).includes(s);
export const estaEncerradaSemAluno = (s: SituacaoInscricao): s is Encerramento => s === 'RECUSADA' || s === 'DESISTIU';

/**
 * Situações que a pessoa pode escolher no andamento: de uma etapa aberta, só as abertas (encerrar e aceitar têm botão
 * próprio, com motivo e conferência); encerrada ou aceita fica como está (só "Reabrir" volta ao atendimento).
 */
export function situacoesDoAndamento(atual: SituacaoInscricao): { valor: SituacaoInscricao; rotulo: string }[] {
  if (!estaAberta(atual)) return [{ valor: atual, rotulo: SITUACOES[atual].texto }];
  return ETAPAS_ABERTAS.map((valor) => ({ valor, rotulo: SITUACOES[valor].texto }));
}

/** O dinheiro já entrou, confirmado à mão ou pelo link. */
export const foiPago = (p: PagamentoInscricao) => p === 'CONFIRMADO_MANUAL' || p === 'PAGO_ONLINE';

/** Aceitar e encerrar só de uma etapa aberta; de encerrada, primeiro "Reabrir". */
const HORA_MS = 3_600_000;

/**
 * Alerta de "esfriando" (a mesma regra do filtro `esfriando` da API): nova sem atividade há mais de 24 h ("Sem 1º contato há
 * 30h", em dias a partir de 48 h); em contato ou em negociação há mais de 72 h ("Parado há 4d"). Com retorno de hoje em
 * diante, ou fora das etapas abertas, nada.
 */
export function seloEsfriando(i: { situacao: SituacaoInscricao; ultimaAtividadeEm: string; temRetornoEmDia?: boolean }, agora = new Date()): string | null {
  if (!estaAberta(i.situacao) || i.temRetornoEmDia) return null;
  const horas = Math.floor((agora.getTime() - Date.parse(i.ultimaAtividadeEm)) / HORA_MS);
  if (i.situacao === 'NOVA') return horas >= 24 ? `Sem 1º contato há ${horas < 48 ? `${horas}h` : `${Math.floor(horas / 24)}d`}` : null;
  return horas >= 72 ? `Parado há ${Math.floor(horas / 24)}d` : null;
}

export const podeAceitar = (s: SituacaoInscricao) => estaAberta(s);
/** Aceite pago exige etapa aberta e pagamento confirmado, à mão ou online. */
export const podeAceitarPago = (s: SituacaoInscricao, p: PagamentoInscricao) =>
  estaAberta(s) && foiPago(p);
/** Aceite sem cobrança (cortesia): etapa aberta sem pagamento confirmado. */
export const podeAceitarSemCobranca = (s: SituacaoInscricao, p: PagamentoInscricao) =>
  estaAberta(s) && !foiPago(p);
export const podeEncerrar = (s: SituacaoInscricao) => estaAberta(s);
export const podeReabrir = (s: SituacaoInscricao) => estaEncerradaSemAluno(s);

// ---- Rótulos do CRM ----

export const MOTIVOS: Record<MotivoEncerramento, string> = {
  PRECO: 'Preço',
  SEM_RETORNO: 'Sem retorno',
  MOMENTO: 'Momento inadequado',
  OUTRO_SERVICO: 'Escolheu outro serviço',
  SERVICO_INCOMPATIVEL: 'Serviço incompatível',
  OUTRO: 'Outro',
};
export const OPCOES_MOTIVO = (Object.keys(MOTIVOS) as MotivoEncerramento[]).map((valor) => ({ valor, rotulo: MOTIVOS[valor] }));
/** Motivo do encerramento; registros antigos (nulo) = "Não informado". */
export const rotuloDoMotivo = (m: MotivoEncerramento | null | undefined) => (m ? MOTIVOS[m] : 'Não informado');

export const ENCERRAMENTOS: { valor: Encerramento; rotulo: string }[] = [
  { valor: 'RECUSADA', rotulo: 'Recusada pela equipe' },
  { valor: 'DESISTIU', rotulo: 'A pessoa desistiu' },
];

export const MODALIDADES: Record<Modalidade, string> = { ONLINE: 'Online', PRESENCIAL: 'Presencial', HIBRIDO: 'Híbrido' };
export const OPCOES_MODALIDADE = (Object.keys(MODALIDADES) as Modalidade[]).map((valor) => ({ valor, rotulo: MODALIDADES[valor] }));

export const PERIODICIDADES: Record<Periodicidade, string> = {
  MENSAL: 'Mensal', TRIMESTRAL: 'Trimestral', SEMESTRAL: 'Semestral', ANUAL: 'Anual', PARCELA_UNICA: 'Parcela única',
};
export const OPCOES_PERIODICIDADE = (Object.keys(PERIODICIDADES) as Periodicidade[]).map((valor) => ({ valor, rotulo: PERIODICIDADES[valor] }));

const NAO_SEI = 'Ainda não sei';
export const INTERESSES: Record<Interesse, string> = { TREINO: 'Treino', DIETA: 'Dieta', TREINO_E_DIETA: 'Treino e dieta', NAO_SEI };
export const MODALIDADES_DESEJADAS: Record<ModalidadeDesejada, string> = { ...MODALIDADES, NAO_SEI };
export const PREVISOES: Record<PrevisaoInicio, string> = {
  AGORA: 'Agora', ESTE_MES: 'Este mês', PROXIMO_MES: 'Próximo mês', SO_DE_PASSAGEM: 'Tô só de passagem', NAO_SEI,
};
export const ORIGENS_INFORMADAS: Record<OrigemInformada, string> = {
  INDICACAO: 'Indicação',
  INSTAGRAM: 'Instagram',
  GOOGLE: 'Google',
  YOUTUBE: 'YouTube',
  TIKTOK: 'TikTok',
  INFLUENCIADOR: 'Influenciador(a) ou atleta do time',
  ALUNO_DO_TIME: 'Aluno do time',
  OUTRA: 'Outra',
};
/** Origem da equipe: as respondidas e, antes de "Outra", a campanha do link (a ordem do mapa é a das opções). */
export const ORIGENS: Record<Origem, string> = {
  INDICACAO: ORIGENS_INFORMADAS.INDICACAO,
  INSTAGRAM: ORIGENS_INFORMADAS.INSTAGRAM,
  GOOGLE: ORIGENS_INFORMADAS.GOOGLE,
  YOUTUBE: ORIGENS_INFORMADAS.YOUTUBE,
  TIKTOK: ORIGENS_INFORMADAS.TIKTOK,
  INFLUENCIADOR: ORIGENS_INFORMADAS.INFLUENCIADOR,
  ALUNO_DO_TIME: ORIGENS_INFORMADAS.ALUNO_DO_TIME,
  CAMPANHA: 'Campanha',
  OUTRA: ORIGENS_INFORMADAS.OUTRA,
};
export const OPCOES_ORIGEM = (Object.keys(ORIGENS) as Origem[]).map((valor) => ({ valor, rotulo: ORIGENS[valor] }));
export const rotuloDaOrigem = (o: Origem | null | undefined) => (o ? ORIGENS[o] : 'Não informada');

/** Opções de uma resposta opcional do formulário público, as do mapa: nada marcado = não informou (o "Não informar" saiu em 23/12). */
export function opcoesOpcionais<T extends string>(rotulos: Record<T, string>): { valor: T; rotulo: string }[] {
  return (Object.keys(rotulos) as T[]).map((valor) => ({ valor, rotulo: rotulos[valor] }));
}

/** Texto de uma resposta opcional do formulário (nulo = "—"). */
export function rotuloOpcional<T extends string>(rotulos: Record<T, string>, valor: T | null | undefined): string {
  return valor ? rotulos[valor] ?? SEM_DADO : SEM_DADO;
}

/** Parâmetro `?origem=` do link: só `[a-z0-9_-]{1,40}` (em minúsculas); qualquer outro valor é ignorado. */
export function origemDoLink(param: string | string[] | null | undefined): string | null {
  const bruto = Array.isArray(param) ? param[0] : param;
  if (!bruto) return null;
  const valor = bruto.trim().toLowerCase();
  return /^[a-z0-9_-]{1,40}$/.test(valor) ? valor : null;
}

/**
 * Link do WhatsApp sem texto pré-preenchido (nada de dado da pessoa na URL): `https://wa.me/55<DDD+número>` ou, de outro
 * país, `https://wa.me/<DDI+número>`. Telefone fora do padrão (sem DDD, curto) não vira link.
 */
export function linkDoWhatsApp(whatsapp: string | null | undefined): string | null {
  return !whatsapp || erroDoTelefonePais(whatsapp) ? null : linkDoWhatsAppDoTelefone(whatsapp);
}

/** Objetivo curto para a linha da lista; ausente é "—". */
export function resumoDoObjetivo(texto: string | null | undefined, maximo = 80): string {
  const limpo = (texto ?? '').replace(/\s+/g, ' ').trim();
  if (!limpo) return SEM_DADO;
  return limpo.length <= maximo ? limpo : `${limpo.slice(0, maximo - 1).trimEnd()}…`;
}

/** Aviso de possível duplicidade (só aviso: nada é fundido); `null` sem duplicidade. */
export function textoDaDuplicidade(d: DuplicidadeInscricao | null | undefined): string | null {
  if (!d) return null;
  const partes: string[] = [];
  if (d.alunoExistente) partes.push('Já existe um aluno com este e-mail.');
  if (d.outrasInscricoesAbertas === 1) partes.push('Há outra inscrição em atendimento com o mesmo e-mail ou WhatsApp.');
  if (d.outrasInscricoesAbertas > 1) {
    partes.push(`Há outras ${d.outrasInscricoesAbertas} inscrições em atendimento com o mesmo e-mail ou WhatsApp.`);
  }
  const anteriores = d.outrasInscricoesAnteriores ?? 0;
  if (anteriores === 1) partes.push('Há 1 inscrição anterior com o mesmo e-mail ou WhatsApp.');
  if (anteriores > 1) partes.push(`Há ${anteriores} inscrições anteriores com o mesmo e-mail ou WhatsApp.`);
  return partes.length ? partes.join(' ') : null;
}

/** Há algo para avisar como possível duplicidade. */
export const temDuplicidade = (d: DuplicidadeInscricao | null | undefined) => textoDaDuplicidade(d) !== null;

/**
 * Campos fixos que o treinador pode esconder da página (D4 de `docs/planos/inscricao-com-perguntas-proprias.md`), na
 * ordem da página. Nome, WhatsApp e a ciência do texto nunca se escondem e não estão aqui.
 */
export const CAMPOS_DA_INSCRICAO: readonly { valor: CampoDaInscricao; rotulo: string; uso: string }[] = [
  { valor: 'EMAIL', rotulo: 'E-mail', uso: 'Libera o acesso ao app (login por código) quando a pessoa vira aluno.' },
  { valor: 'INSTAGRAM', rotulo: 'Instagram', uso: 'Vai para o cadastro do aluno no aceite.' },
  { valor: 'SEXO', rotulo: 'Sexo', uso: 'Vai para o cadastro do aluno no aceite.' },
  { valor: 'OBJETIVO', rotulo: 'Objetivo', uso: 'Vai para o cadastro do aluno no aceite.' },
  { valor: 'INTERESSE', rotulo: 'O que procura', uso: 'Aparece no CRM.' },
  { valor: 'MODALIDADE', rotulo: 'Como prefere o acompanhamento', uso: 'Aparece no CRM.' },
  { valor: 'PREVISAO_INICIO', rotulo: 'Quando quer começar', uso: 'Aparece no CRM.' },
  { valor: 'ORIGEM', rotulo: 'Como conheceu a consultoria', uso: 'Aparece no CRM e nos indicadores por origem.' },
];

/** O que a ficha do interessado mostra em "O que a pessoa escreveu"; o que o formulário não perguntou não aparece. */
export interface LinhasDoQueEscreveu {
  sexo: boolean;
  objetivo: boolean;
  interesse: boolean;
  modalidade: boolean;
  previsao: boolean;
  origem: boolean;
  /** "Ciência do texto da consultoria": só se havia texto para aceitar (ou se a ciência já foi marcada). */
  ciencia: boolean;
  /** Alguma linha, fixa ou de dado opcional, aparece: sem nenhuma o cartão inteiro some (a ficha rápida). */
  algumaLinha: boolean;
}

export function linhasDoQueEscreveu(d: {
  camposOcultos?: readonly CampoDaInscricao[];
  cienciaEm: string | null;
  cienciaTexto: string | null;
  observacao: string | null;
  indicadoPor?: string | null;
  indicadoPorAluno?: string | null;
}, planoDaPagina: string | null): LinhasDoQueEscreveu {
  const ocultos = d.camposOcultos ?? [];
  const pergunta = (c: CampoDaInscricao) => !ocultos.includes(c);
  const base = {
    sexo: pergunta('SEXO'), objetivo: pergunta('OBJETIVO'), interesse: pergunta('INTERESSE'), modalidade: pergunta('MODALIDADE'),
    previsao: pergunta('PREVISAO_INICIO'), origem: pergunta('ORIGEM'), ciencia: !!(d.cienciaEm || d.cienciaTexto),
  };
  const dadoOpcional = !!(d.observacao || planoDaPagina || d.indicadoPor || d.indicadoPorAluno);
  return { ...base, algumaLinha: dadoOpcional || Object.values(base).some(Boolean) };
}

/** Todos os campos fixos (o que a página mostra sem nada escondido). */
export const TODOS_OS_CAMPOS: readonly CampoDaInscricao[] = CAMPOS_DA_INSCRICAO.map((c) => c.valor);

/** Liga ou desliga um campo na lista de escondidos, sempre na ordem da página e sem repetir. */
export function alternarCampoOculto(ocultos: readonly CampoDaInscricao[], campo: CampoDaInscricao, esconder: boolean): CampoDaInscricao[] {
  const conjunto = new Set(ocultos);
  if (esconder) conjunto.add(campo);
  else conjunto.delete(campo);
  return TODOS_OS_CAMPOS.filter((c) => conjunto.has(c));
}

/**
 * 429 do envio pelo link: o texto do login ("tentativas de acesso") não serve aqui. Neutro de propósito: o 429 vem do limite
 * por IP, da verificação humana ou do teto diário da consultoria, e a API responde igual nos três.
 */
export const TEXTO_LIMITE_DA_INSCRICAO = 'Recebemos muitos envios agora. Tente de novo mais tarde.';

/** Aviso fixo do editor das perguntas da inscrição (D7): não dá para impedir por regra, porque o texto é livre. */
export const AVISO_SAUDE_NA_INSCRICAO = 'Não peça informação de saúde aqui; ela fica para a anamnese, depois do aceite.';

/**
 * Pergunta do treinador que repete o campo fixo "Instagram (opcional)" (D4 de `docs/planos/decisoes-e-pendencias-25-11.md`):
 * o texto tem "instagram", sem diferença de acento nem de caixa. Só avisa: quem remove é o treinador.
 */
export function perguntaParecidaComInstagram(texto: string | null | undefined): boolean {
  return (texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().includes('instagram');
}

/** Aviso do editor das perguntas da inscrição sobre uma pergunta parecida com o campo fixo (D4). */
export const AVISO_PERGUNTA_DO_INSTAGRAM = 'Já existe o campo fixo Instagram. Quer remover esta pergunta?';

/** Perguntas do treinador parecidas com o campo fixo Instagram, na ordem da página, com o lugar de cada uma. */
export function perguntasParecidasComInstagram(modelo: ConteudoQuestionario): { id: string; rotulo: string; secao: number }[] {
  return modelo.secoes.flatMap((s, secao) => s.perguntas.filter((p) => perguntaParecidaComInstagram(p.rotulo))
    .map((p) => ({ id: p.id, rotulo: p.rotulo, secao })));
}

/** O que vai da inscrição para o cadastro no aceite, para a frase do painel: "o nome", "o nome e o e-mail", "o nome, o e-mail e o Instagram". */
export function oQueVaiNoAceite(d: { email: string | null; instagram: string | null }): string {
  const partes = ['o nome', ...(d.email ? ['o e-mail'] : []), ...(d.instagram ? ['o Instagram'] : [])];
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

/** Campos da página pública, como a pessoa digita. */
export interface DadosDaInscricao {
  nome: string;
  whatsapp: string;
  email: string;
  /** Campo fixo opcional, sempre visível: usuário, @usuario ou link do perfil (a API guarda só o usuário). */
  instagram: string;
  objetivo: string;
  sexo: string;
  /** Qualificação rápida (opcional; vazio = não informado). */
  interesse: Interesse | '';
  modalidade: ModalidadeDesejada | '';
  previsaoInicio: PrevisaoInicio | '';
  origem: OrigemInformada | '';
  indicadoPor: string;
}

export const INSCRICAO_VAZIA: DadosDaInscricao = {
  nome: '', whatsapp: '', email: '', instagram: '', objetivo: '', sexo: '', interesse: '', modalidade: '', previsaoInicio: '', origem: '', indicadoPor: '',
};

/**
 * O que a página pública guarda no `sessionStorage` da guia: tudo o que a pessoa já respondeu, para voltar, recarregar ou o navegador
 * de dentro do Instagram recriar a página sem perder nada (pedido do Gustavo, 23/12; antes, a decisão 4 de
 * `docs/planos/comunidade-perfil-e-apelido.md` guardava só o contato). É dado pessoal: fica só nesta guia, some ao fechá-la e é
 * apagado ao enviar. A ciência do texto nunca é guardada (a pessoa marca de novo) e nada disso vai a log.
 */
export interface RascunhoDaInscricao {
  dados: DadosDaInscricao;
  respostas: RespostasAtualizacao;
  /** O plano tocado nos cartões (`null` = nenhum) e o texto de "Outro" da página completa. */
  escolhaDoPlano: string | null;
  textoDoOutroPlano: string;
}
export const rascunhoParaGuardar = (r: RascunhoDaInscricao): string =>
  JSON.stringify({ ...r.dados, respostas: r.respostas, escolhaDoPlano: r.escolhaDoPlano, textoDoOutroPlano: r.textoDoOutroPlano });

/** Lê o que foi guardado, chave por chave: tipo errado ou opção que não existe mais fica vazio, nunca derruba a página. */
export function rascunhoGuardado(salvo: string | null): RascunhoDaInscricao {
  let lido: unknown;
  try { lido = salvo ? JSON.parse(salvo) : null; } catch { lido = null; }
  const obj = lido && typeof lido === 'object' ? lido as Record<string, unknown> : {};
  const opcoes: Partial<Record<string, object>> = { interesse: INTERESSES, modalidade: MODALIDADES_DESEJADAS, previsaoInicio: PREVISOES, origem: ORIGENS_INFORMADAS };
  const textos = Object.keys(INSCRICAO_VAZIA).filter((chave) => {
    const valor = obj[chave];
    const mapa = opcoes[chave];
    return typeof valor === 'string' && (!mapa || Object.hasOwn(mapa, valor));
  }).map((chave) => [chave, obj[chave]]);
  const { respostas, escolhaDoPlano, textoDoOutroPlano } = obj;
  return {
    dados: { ...INSCRICAO_VAZIA, ...Object.fromEntries(textos) },
    respostas: respostas && typeof respostas === 'object' && !Array.isArray(respostas) ? respostas as RespostasAtualizacao : {},
    escolhaDoPlano: typeof escolhaDoPlano === 'string' ? escolhaDoPlano : null,
    textoDoOutroPlano: typeof textoDoOutroPlano === 'string' ? textoDoOutroPlano : '',
  };
}

/**
 * A página pública em duas partes (D6 de `docs/planos/auditoria-ui-ux-lote-1.md`), antes de um envio só: a 1 é o
 * contato (nome, WhatsApp, e-mail e Instagram), a 2 é todo o resto (sexo, objetivo, perguntas rápidas, perguntas do treinador,
 * ciência e envio). As chaves são as dos erros, iguais às da API; o que não é do contato (pergunta do treinador,
 * ciência, verificação, campo desconhecido) cai na parte 2, a do botão de enviar.
 */
export type ParteDaInscricao = 1 | 2;
const CHAVES_DO_CONTATO: ReadonlySet<string> = new Set(['nome', 'whatsapp', 'email', 'instagram']);
export const parteDoCampoDaInscricao = (chave: string): ParteDaInscricao => (CHAVES_DO_CONTATO.has(chave) ? 1 : 2);

/**
 * Id da pergunta "Qual plano combinou?" que a API cria na Ficha rápida (`ConfiguracaoInscricaoService.PERGUNTA_PLANO_COMBINADO`).
 * A página a desenha à parte (cartões dos planos, `dominio/planosDaInscricao`) e o texto de "Outro" é a resposta dela.
 */
export const ID_DA_PERGUNTA_DO_PLANO = 'plano_combinado';

/**
 * Só há parte 2 se sobra algo além do contato: algum fixo visível que não é o e-mail ou uma pergunta do treinador. A do
 * plano não conta (27/11): a Ficha rápida (contato + plano) fica numa página só, com o plano logo depois do contato.
 */
export function temSegundaParte(campos: readonly CampoDaInscricao[], perguntas: ConteudoQuestionario | null): boolean {
  return campos.some((c) => c !== 'EMAIL' && c !== 'INSTAGRAM')
    || !!perguntas?.secoes.some((s) => s.perguntas.some((p) => p.id !== ID_DA_PERGUNTA_DO_PLANO));
}

/** Parte a mostrar para corrigir os erros: a 1 se algum é do contato, senão a 2; `null` sem erro. */
export function parteComErro(erros: Record<string, string>): ParteDaInscricao | null {
  const chaves = Object.keys(erros);
  if (!chaves.length) return null;
  return chaves.some((c) => parteDoCampoDaInscricao(c) === 1) ? 1 : 2;
}

/** Erros que o "Continuar" da parte 1 confere: só os do contato (a ciência e as perguntas ficam para o envio). */
export function errosDoContato(d: DadosDaInscricao, campos: readonly CampoDaInscricao[] = TODOS_OS_CAMPOS, emailObrigatorio = false): Record<string, string> {
  return Object.fromEntries(Object.entries(errosDaInscricao(d, false, false, campos, emailObrigatorio)).filter(([c]) => parteDoCampoDaInscricao(c) === 1));
}

/** Máscara do WhatsApp enquanto digita: `(11) 98765-4321`. */
export const mascaraWhatsapp = (texto: string) => formatarTelefoneComPais(texto);

/**
 * Erros por campo antes de enviar (vazio = pode enviar). `exigeCiencia` quando a consultoria tem texto; `campos` são os
 * fixos visíveis (o escondido não é conferido nem enviado). `emailObrigatorio` vem da página (Ficha rápida).
 */
export function errosDaInscricao(d: DadosDaInscricao, exigeCiencia: boolean, ciencia: boolean,
  campos: readonly CampoDaInscricao[] = TODOS_OS_CAMPOS, emailObrigatorio = false): Record<string, string> {
  const mostra = (c: CampoDaInscricao) => campos.includes(c);
  const erros: Record<string, string> = {};
  const nome = d.nome.trim();
  if (!nome) erros.nome = 'Informe seu nome.';
  else if (nome.length > LIMITES_INSCRICAO.nome) erros.nome = `Use até ${LIMITES_INSCRICAO.nome} caracteres.`;
  if (!d.whatsapp.trim()) erros.whatsapp = 'Informe o WhatsApp com DDD.';
  else if (erroDoTelefonePais(d.whatsapp)) erros.whatsapp = 'WhatsApp inválido. Informe o DDD e o número.';
  const email = d.email.trim();
  // `emailObrigatorio` (Ficha rápida, `InscricaoPublica.emailObrigatorio`): o aluno já nasce com o acesso por e-mail.
  if (mostra('EMAIL') && emailObrigatorio && !email) erros.email = 'Informe o seu e-mail.';
  else if (mostra('EMAIL') && email && (!emailValido(email) || email.length > LIMITES_INSCRICAO.email)) erros.email = 'E-mail inválido.';
  // Instagram escondido não é conferido nem enviado; visível, vale a regra do cadastro do aluno (a API confere de novo e responde 422 no campo).
  const instagram = mostra('INSTAGRAM') ? d.instagram.trim() : '';
  if (instagram.length > LIMITES_INSCRICAO.instagram) erros.instagram = `Use até ${LIMITES_INSCRICAO.instagram} caracteres.`;
  else if (instagram) {
    const erro = erroDoUsuarioDaRede('instagram', instagram);
    if (erro) erros.instagram = erro;
  }
  if (mostra('OBJETIVO') && d.objetivo.trim().length > LIMITES_INSCRICAO.objetivo) erros.objetivo = `Use até ${LIMITES_INSCRICAO.objetivo} caracteres.`;
  if (exigeCiencia && !ciencia) erros.cienciaPrivacidade = 'Marque que você leu o texto acima.';
  return erros;
}

/**
 * O que vai das perguntas do treinador: só as respostas das perguntas desta versão que estão visíveis (a escondida pela
 * condição não vai; a de uma pergunta que saiu numa versão nova, também não).
 */
export function respostasDaPagina(modelo: ConteudoQuestionario, respostas: RespostasAtualizacao): RespostasAtualizacao {
  const ids = new Set(modelo.secoes.flatMap((s) => s.perguntas.map((p) => p.id)));
  return Object.fromEntries(Object.entries(respostasParaEnviar(modelo, respostas)).filter(([id]) => ids.has(id)));
}

/** As perguntas do treinador respondidas: a versão que a página mostrou e as respostas (só as visíveis vão). */
export interface RespostasDoEnvio {
  versaoId: string;
  respostas: RespostasAtualizacao;
}

/**
 * Corpo do envio: textos sem espaços nas pontas e vazio = nulo. O token só vai quando há. `textoVersao` é a do texto que
 * a página mostrou (a API recusa a ciência de um texto que mudou). Campo fixo escondido (`campos` são os visíveis) vai
 * nulo. `perguntas` nulo = a página não tinha perguntas. `codigoIndicacao` (link de um aluno), `planoComercialId` (plano
 * escolhido nos cartões; "Outro" ou nada = ausente, que a API lê como nulo) e `planoOutroTexto` (o texto de "Outro" da
 * página completa, `textoDoOutroDoEnvio`) só vão quando há.
 */
export function corpoDaInscricao(d: DadosDaInscricao, ciencia: boolean, token: string | null,
  textoVersao: string | null = null, origemLink: string | null = null,
  campos: readonly CampoDaInscricao[] = TODOS_OS_CAMPOS, perguntas: RespostasDoEnvio | null = null,
  codigoIndicacao: string | null = null, planoComercialId: string | null = null,
  planoOutroTexto: string | null = null): InscricaoPublicaRequest {
  const opcional = (t: string) => (t.trim() ? t.trim() : null);
  const mostra = (c: CampoDaInscricao) => campos.includes(c);
  const corpo: InscricaoPublicaRequest = {
    nome: d.nome.trim(),
    whatsapp: d.whatsapp.trim(),
    email: mostra('EMAIL') ? opcional(d.email) : null,
    instagram: mostra('INSTAGRAM') ? opcional(d.instagram) : null,
    objetivo: mostra('OBJETIVO') ? opcional(d.objetivo) : null,
    ...(d.sexo && mostra('SEXO') ? { sexo: d.sexo } : {}),
    interesse: mostra('INTERESSE') ? d.interesse || null : null,
    modalidade: mostra('MODALIDADE') ? d.modalidade || null : null,
    previsaoInicio: mostra('PREVISAO_INICIO') ? d.previsaoInicio || null : null,
    origem: mostra('ORIGEM') ? d.origem || null : null,
    indicadoPor: (d.origem === 'ALUNO_DO_TIME' || d.origem === 'INFLUENCIADOR') && d.indicadoPor.trim() ? d.indicadoPor.trim() : null,
    origemLink,
    cienciaPrivacidade: ciencia,
    textoVersao,
    questionarioVersaoId: perguntas?.versaoId ?? null,
    respostas: perguntas ? perguntas.respostas : null,
  };
  if (token) corpo.turnstileToken = token;
  if (codigoIndicacao) corpo.codigoIndicacao = codigoIndicacao;
  if (planoComercialId) corpo.planoComercialId = planoComercialId;
  else if (planoOutroTexto?.trim()) corpo.planoOutroTexto = planoOutroTexto.trim();
  return corpo;
}

/** Rótulo de "não mandar anamnese junto com o aceite". */
export const ROTULO_NAO_ENVIAR_ANAMNESE = 'Não enviar agora';

/** Opção do seletor da anamnese no aceite (compatível com `Escolha` e `EscolhaEmFolha`). `null` = não enviar agora. */
export interface OpcaoDeAnamneseDoAceite {
  valor: string | null;
  rotulo: string;
}

/** Anamnese que já vem marcada no aceite: a padrão publicada; sem padrão, `null` ("Não enviar agora"). */
export function anamneseInicialDoAceite(opcoes: readonly OpcaoQuestionario[]): string | null {
  return opcoes.find((o) => o.padrao)?.id ?? null;
}

/** Opções do seletor: "Não enviar agora" primeiro e depois cada anamnese publicada, a padrão com "(padrão)". */
export function opcoesDeAnamneseDoAceite(opcoes: readonly OpcaoQuestionario[]): OpcaoDeAnamneseDoAceite[] {
  return [
    { valor: null, rotulo: ROTULO_NAO_ENVIAR_ANAMNESE },
    ...opcoes.map((o) => ({ valor: o.id, rotulo: o.padrao ? `${o.nome} (padrão)` : o.nome })),
  ];
}

/**
 * Aluno apontado por um 409 do aceite: `ALUNO_JA_EXISTE` (e-mail de um aluno que já existe) ou `INSCRICAO_JA_ACEITA`
 * (aceite repetido). A API manda o id em `fieldErrors` (`alunoId`); `null` em qualquer outro erro.
 */
export function alunoDoConflito(erro: unknown): string | null {
  const codigo = codigoApi(erro);
  if (codigo !== 'ALUNO_JA_EXISTE' && codigo !== 'INSCRICAO_JA_ACEITA') return null;
  return errosPorCampo(erro).alunoId ?? null;
}

/**
 * Página da lista depois de uma mudança: a atual se ainda tem itens; vazia (a última inscrição dela saiu do filtro), a
 * última página que existe para o total, nunca abaixo de zero.
 */
export function paginaQueSobra(pagina: number, dados: { itens: readonly unknown[]; total: number } | undefined,
  tamanho: number): number {
  if (!dados || dados.itens.length > 0 || pagina === 0) return pagina;
  return Math.max(0, Math.ceil(dados.total / tamanho) - 1);
}

// ---- Respostas prontas (WhatsApp) ----

/** Variáveis aceitas nos modelos de mensagem, com o que cada uma vira. */
export const VARIAVEIS_DA_MENSAGEM: { chave: string; descricao: string }[] = [
  { chave: '{primeiro_nome}', descricao: 'primeiro nome da pessoa' },
  { chave: '{consultoria}', descricao: 'nome da consultoria' },
  { chave: '{plano}', descricao: 'plano da proposta' },
  { chave: '{valor}', descricao: 'valor da proposta' },
  { chave: '{link_pagamento}', descricao: 'link de pagamento em aberto' },
];

/**
 * O que cada variável vira nesta inscrição. Plano: o da proposta ou, sem ele, o que a pessoa escolheu (ou escreveu em
 * "Outro") na página. Valor: o proposto ou, sem ele, o de referência. Link: só enquanto está aberto. Sem dado, `null`: a variável fica no texto como pendente.
 */
export function valoresDaMensagem(d: { nome: string; proposta: PropostaInscricao; planoComercialNome: string | null; planoOutroTexto?: string | null; cobrancaOnline?: CobrancaOnline | null }, consultoria: string | null) {
  const centavos = d.proposta.valorCentavos ?? d.proposta.valorReferenciaCentavos;
  return {
    primeiroNome: primeiroNome(d.nome),
    consultoria,
    plano: d.proposta.planoNome ?? d.planoComercialNome ?? d.planoOutroTexto ?? null,
    // Vai na mensagem do WhatsApp: espaço comum, que ele mostra igual ao digitado.
    valor: centavos === null ? null : centavosParaTela(centavos).replace('\u00A0', ' '),
    linkPagamento: d.cobrancaOnline?.situacao === 'ABERTA' ? d.cobrancaOnline.urlPagamento : null,
  };
}

/**
 * Troca as variáveis do modelo. Variável sem valor fica no texto e entra em `faltando` (assim como qualquer `{...}`
 * desconhecido): a mensagem só pode ser copiada ou aberta no WhatsApp sem nada faltando.
 */
export function mensagemComVariaveis(texto: string, valores: { primeiroNome?: string | null; consultoria?: string | null; plano?: string | null; valor?: string | null; linkPagamento?: string | null }): { texto: string; faltando: string[] } {
  const mapa: Record<string, string | null | undefined> = {
    primeiro_nome: valores.primeiroNome?.trim(),
    consultoria: valores.consultoria?.trim(),
    plano: valores.plano?.trim(),
    valor: valores.valor?.trim(),
    link_pagamento: valores.linkPagamento?.trim(),
  };
  const trocado = texto.replace(/\{([^{}]*)\}/g, (inteiro, nome: string) => {
    const valor = mapa[nome.trim()];
    return valor ? valor : inteiro;
  });
  return { texto: trocado, faltando: variaveisQueFaltam(trocado) };
}

/** `{...}` que ainda estão no texto (sem repetir), na ordem em que aparecem. */
export function variaveisQueFaltam(texto: string): string[] {
  const vistas: string[] = [];
  for (const m of texto.matchAll(/\{[^{}]*\}/g)) if (!vistas.includes(m[0])) vistas.push(m[0]);
  return vistas;
}

/** Primeiro nome para a mensagem ("Ana Paula Souza" → "Ana"). */
export function primeiroNome(nome: string | null | undefined): string {
  return (nome ?? '').trim().split(/\s+/)[0] ?? '';
}

/**
 * Link do WhatsApp com o texto preparado (`wa.me/<número>?text=`). Só abre o aplicativo com o texto: quem envia é a pessoa,
 * e abrir não quer dizer que a mensagem foi enviada. Sem número válido ou sem texto, `null`.
 */
export function linkDoWhatsAppComTexto(whatsapp: string | null | undefined, texto: string | null | undefined): string | null {
  const base = linkDoWhatsApp(whatsapp);
  if (!base || !texto?.trim()) return null;
  return `${base}?text=${encodeURIComponent(texto)}`;
}

// ---- Histórico ----

const CANAIS: Record<CanalDoContato, string> = { WHATSAPP: 'WhatsApp', LIGACAO: 'Ligação', PRESENCIAL: 'Conversa presencial' };
/** "Registrar contato" sem abrir o WhatsApp: a ligação primeiro (o WhatsApp já pergunta sozinho ao abrir). */
export const OPCOES_DO_CANAL = (['LIGACAO', 'PRESENCIAL', 'WHATSAPP'] as const).map((valor) => ({ valor, rotulo: CANAIS[valor] }));

const rotuloDeCodigo = (codigo: string | null): string => {
  if (!codigo) return SEM_DADO;
  if (codigo in SITUACOES) return SITUACOES[codigo as SituacaoInscricao].texto;
  if (codigo in PAGAMENTOS) return PAGAMENTOS[codigo as PagamentoInscricao].texto;
  if (codigo in ORIGENS) return ORIGENS[codigo as Origem];
  return codigo;
};

/** Uma linha do histórico, sem autor nem data (a tela põe). Nunca o texto de uma mensagem. */
export function textoDoEvento(e: Pick<EventoInscricao, 'tipo' | 'de' | 'para' | 'motivo' | 'detalhe'>): string {
  const comDetalhe = (base: string) => (e.detalhe ? `${base}: ${e.detalhe}` : base);
  switch (e.tipo) {
    case 'CRIADA': return e.detalhe ?? 'Inscrição recebida';
    case 'ETAPA': return `Etapa: ${rotuloDeCodigo(e.de)} → ${rotuloDeCodigo(e.para)}`;
    case 'RESPONSAVEL': return `Responsável: ${e.detalhe ?? 'Sem responsável'}`;
    case 'PAGAMENTO': return `Pagamento: ${rotuloDeCodigo(e.de)} → ${rotuloDeCodigo(e.para)}`;
    case 'ENCERRADA': {
      const base = `Encerrada: ${rotuloDeCodigo(e.para)} · ${rotuloDoMotivo(e.motivo)}`;
      return e.detalhe ? `${base} (${e.detalhe})` : base;
    }
    case 'REABERTA': return comDetalhe('Reaberta');
    case 'ACEITA': return e.detalhe ? `Aceita (${e.detalhe}): virou aluno` : 'Aceita: virou aluno';
    case 'PROPOSTA': return comDetalhe('Proposta');
    case 'MENSAGEM_PREPARADA': {
      const acao = e.para === 'WHATSAPP_ABERTO' ? 'WhatsApp aberto' : 'copiada';
      return `Mensagem preparada: ${e.detalhe ?? 'texto livre'} (${acao})`;
    }
    case 'RETORNO_MARCADO': return comDetalhe('Retorno marcado');
    case 'RETORNO_ALTERADO': return comDetalhe('Retorno reagendado');
    case 'RETORNO_CONCLUIDO': return comDetalhe('Retorno concluído');
    case 'CONTATO': return `${CANAIS[e.de as CanalDoContato] ?? 'Contato'}: ${e.para === 'RESPONDEU' ? 'respondeu' : 'não respondeu'}`;
    case 'RELACIONADA': return 'Relacionada a outra inscrição';
    case 'RELACAO_DESFEITA': return 'Relação com outra inscrição desfeita';
    case 'ORIGEM': return `Origem: ${e.de ? rotuloDeCodigo(e.de) : 'Não informada'} → ${e.para ? rotuloDeCodigo(e.para) : 'Não informada'}`;
    case 'COBRANCA_ONLINE_GERADA': return comDetalhe('Link de pagamento gerado');
    case 'COBRANCA_ONLINE_CANCELADA': return 'Link de pagamento cancelado';
    case 'PAGAMENTO_ONLINE_CONFIRMADO': return comDetalhe('Pagamento online confirmado');
    default: return e.detalhe ?? 'Atualização';
  }
}

/** Item do histórico: evento ou nota, para a tela ordenar junto. */
export type ItemDoHistorico =
  | { tipo: 'evento'; evento: TipoEventoInscricao; id: string; quando: string; autor: string | null; texto: string }
  | { tipo: 'nota'; id: string; quando: string; autor: string | null; texto: string };

/** Eventos e notas juntos, do mais novo ao mais antigo (empate: nota depois do evento do mesmo instante). */
export function historicoDaInscricao(
  eventos: readonly EventoInscricao[],
  notas: readonly { id: string; texto: string; autorNome: string | null; criadaEm: string }[],
): ItemDoHistorico[] {
  const itens: ItemDoHistorico[] = [
    ...eventos.map((e) => ({ tipo: 'evento' as const, evento: e.tipo, id: e.id, quando: e.criadoEm, autor: e.autorNome, texto: textoDoEvento(e) })),
    ...notas.map((n) => ({ tipo: 'nota' as const, id: n.id, quando: n.criadaEm, autor: n.autorNome, texto: n.texto })),
  ];
  return itens.sort((a, b) => (a.quando === b.quando ? (a.tipo === b.tipo ? 0 : a.tipo === 'nota' ? -1 : 1) : a.quando < b.quando ? 1 : -1));
}

/**
 * Quem fez, na linha do tempo. Só a inscrição recebida (página pública) e o pagamento online (provedor) nascem sem autor; outro
 * evento sem autor é de um membro que saiu da equipe, e fica "—" (não se inventa a origem).
 */
export function autorDoHistorico(item: ItemDoHistorico): string {
  if (item.autor) return item.autor;
  if (item.tipo === 'evento' && item.evento === 'PAGAMENTO_ONLINE_CONFIRMADO') return 'Confirmação automática';
  return item.tipo === 'evento' && item.evento === 'CRIADA' ? 'Página de inscrição' : SEM_DADO;
}

/** Tipo de marca da linha do tempo (a tela põe ícone e cor; o rótulo vai junto, a cor nunca é o único sinal). */
export type CategoriaDoHistorico = 'inscricao' | 'etapa' | 'pagamento' | 'responsavel' | 'nota' | 'aceite' | 'encerramento' | 'atendimento';

export const ROTULO_DA_CATEGORIA: Record<CategoriaDoHistorico, string> = {
  inscricao: 'Inscrição', etapa: 'Etapa', pagamento: 'Pagamento', responsavel: 'Responsável', nota: 'Nota',
  aceite: 'Aceite', encerramento: 'Encerramento', atendimento: 'Atendimento',
};

export function categoriaDoHistorico(item: ItemDoHistorico): CategoriaDoHistorico {
  if (item.tipo === 'nota') return 'nota';
  switch (item.evento) {
    case 'CRIADA': return 'inscricao';
    case 'ETAPA': case 'REABERTA': return 'etapa';
    case 'PAGAMENTO': case 'COBRANCA_ONLINE_GERADA': case 'COBRANCA_ONLINE_CANCELADA': case 'PAGAMENTO_ONLINE_CONFIRMADO': return 'pagamento';
    case 'RESPONSAVEL': return 'responsavel';
    case 'ACEITA': return 'aceite';
    case 'ENCERRADA': return 'encerramento';
    default: return 'atendimento';
  }
}

/** Selo de pagamento do cabeçalho do detalhe (com link aberto, diz que a espera é online); "Não controlado" (o padrão) não tem selo. O mapa da lista não muda. */
export function seloDoPagamentoNoCabecalho(p: PagamentoInscricao, linkAberto = false): { texto: string; tipo: TipoDeSelo } | null {
  if (p === 'PAGO_ONLINE') return { texto: 'Pago online', tipo: 'sucesso' };
  if (p === 'CONFIRMADO_MANUAL') return { texto: 'Pagamento confirmado · manual', tipo: 'sucesso' };
  if (p === 'AGUARDANDO') return { texto: linkAberto ? 'Aguardando pagamento online' : 'Pagamento aguardando', tipo: 'atencao' };
  return null;
}

/**
 * Uma linha "pergunta → resposta": `respondida` com o texto da resposta, `semResposta` ("Não respondeu") ou `naoSeAplica`
 * (a condição escondeu a pergunta da pessoa; nunca vira "não").
 */
export interface LinhaDaResposta { id: string; pergunta: string; estado: 'respondida' | 'semResposta' | 'naoSeAplica'; resposta: string }

/** Respostas às perguntas da página em linhas, por seção, só leitura; o informativo (sem resposta) fica de fora e seção sem linha some. */
export function secoesDasRespostas(modelo: ConteudoQuestionario, respostas: RespostasAtualizacao): { titulo: string; linhas: LinhaDaResposta[] }[] {
  const { escondidas, secoesEscondidas } = avaliarRespostas(modelo, respostas);
  return modelo.secoes.flatMap((secao, i) => {
    const linhas = secao.perguntas
      .filter((p) => p.tipo !== 'INFORMATIVO' && p.tipo !== 'DATA_AUTOMATICA')
      .map((p): LinhaDaResposta => {
        if (secoesEscondidas.has(i) || escondidas.has(p.id)) return { id: p.id, pergunta: p.rotulo, estado: 'naoSeAplica', resposta: NAO_SE_APLICA };
        if (respondida(respostas[p.id])) return { id: p.id, pergunta: p.rotulo, estado: 'respondida', resposta: textoDaResposta(p, respostas[p.id]) };
        return { id: p.id, pergunta: p.rotulo, estado: 'semResposta', resposta: 'Não respondeu' };
      });
    return linhas.length ? [{ titulo: secao.titulo, linhas }] : [];
  });
}

// ---- Kanban ----

/** Destino de um cartão: outra etapa aberta (move direto), aceitar, encerrar ou reabrir (abrem a confirmação). */
export type DestinoDoCartao =
  | { tipo: 'etapa'; situacao: EtapaAberta; rotulo: string }
  | { tipo: 'aceitar'; rotulo: string }
  | { tipo: 'encerrar'; situacao: Encerramento; rotulo: string }
  | { tipo: 'reabrir'; rotulo: string };

/** Para onde o cartão pode ir: de aberta, as outras abertas, aceitar e os dois encerramentos; encerrada, reabrir. */
export function destinosDoCartao(situacao: SituacaoInscricao): DestinoDoCartao[] {
  if (estaAberta(situacao)) {
    return [
      ...ETAPAS_ABERTAS.filter((s) => s !== situacao).map((s) => ({ tipo: 'etapa' as const, situacao: s, rotulo: SITUACOES[s].texto })),
      { tipo: 'aceitar', rotulo: 'Aceitar (cadastrar aluno)' },
      { tipo: 'encerrar', situacao: 'RECUSADA', rotulo: 'Recusar' },
      { tipo: 'encerrar', situacao: 'DESISTIU', rotulo: 'Desistiu' },
    ];
  }
  if (estaEncerradaSemAluno(situacao)) return [{ tipo: 'reabrir', rotulo: 'Reabrir atendimento' }];
  return [];
}

/** Destino ao soltar o cartão numa coluna (`null` = nada a fazer: mesma coluna ou transição que não existe). */
export function destinoDaColuna(de: SituacaoInscricao, coluna: SituacaoInscricao): DestinoDoCartao | null {
  if (de === coluna) return null;
  return destinosDoCartao(de).find((d) => {
    if (d.tipo === 'etapa' || d.tipo === 'encerrar') return d.situacao === coluna;
    if (d.tipo === 'aceitar') return coluna === 'ACEITA';
    return d.tipo === 'reabrir' && estaAberta(coluna);
  }) ?? null;
}

/** Cabeçalho da coluna: o total da contagem e, se carregou menos, "Mostrando 20 de 34". */
export function textoDaColuna(carregados: number, total: number | null | undefined): string | null {
  if (total === null || total === undefined) return null;
  return carregados < total ? `Mostrando ${carregados} de ${inteiroComMilhar(total)}` : null;
}

// ---- Estados vazios ----

export function estadoVazio(p: {
  filtro: FiltroInscricoes; meus: boolean; busca: string; temFiltros: boolean; contagens?: ContagensInscricoes | null;
}): { titulo: string; texto: string; verTodas: boolean } {
  const base = estadoVazioBase(p);
  // As contagens seguem os mesmos filtros (busca, responsável...) menos a situação: se a lista está vazia mas outra
  // situação tem resultado, diz onde. Os grupos ("Em atendimento", "Encerradas") não entram: as situações deles já estão.
  const onde = p.contagens
    ? FILTROS_INSCRICOES.filter((f) => f.valor !== p.filtro && f.valor !== 'ABERTAS' && f.valor !== 'ENCERRADAS' && f.valor !== 'TODAS' && p.contagens!.porSituacao[f.valor] > 0)
      .map((f) => `${f.rotulo} (${p.contagens!.porSituacao[f.valor as SituacaoInscricao]})`)
    : [];
  return onde.length ? { titulo: base.titulo, texto: `Também há inscrições em: ${onde.join(', ')}.`, verTodas: true } : { ...base, verTodas: false };
}

function estadoVazioBase(p: { filtro: FiltroInscricoes; meus: boolean; busca: string; temFiltros: boolean }): { titulo: string; texto: string } {
  if (p.busca.trim()) return { titulo: 'Nada encontrado para esta busca.', texto: 'Confira o nome, o e-mail ou os dígitos do WhatsApp.' };
  if (p.meus) return { titulo: 'Nenhuma inscrição atribuída a você nesta lista.', texto: 'Escolha "Toda a equipe" no filtro de responsável para ver as inscrições de todos.' };
  if (p.temFiltros) return { titulo: 'Nenhuma inscrição com estes filtros.', texto: 'Tire um filtro para ver mais.' };
  if (p.filtro === 'ABERTAS') return { titulo: 'Nenhuma inscrição nesta lista', texto: 'Divulgue o link de inscrição: quem se inscrever aparece aqui.' };
  if (p.filtro === 'ACEITA') return { titulo: 'Nenhuma inscrição nesta lista', texto: 'Quem você aprovar aparece aqui.' };
  if (p.filtro === 'ENCERRADAS') return { titulo: 'Nenhuma inscrição nesta lista', texto: 'Quem for recusado ou desistir aparece aqui.' };
  return { titulo: 'Nenhuma inscrição nesta lista', texto: 'Tente outra situação.' };
}

// ---- Retornos ----

/** Selo do retorno pela data de Brasília: antes de hoje = atrasado (vermelho), hoje (âmbar), depois só a data. */
export function seloDoRetorno(data: string, hoje: string): { texto: string; tipo: TipoDeSelo } | null {
  if (data < hoje) return { texto: 'Atrasado', tipo: 'perigo' };
  if (data === hoje) return { texto: 'Hoje', tipo: 'atencao' };
  return null;
}

/** Atalhos da data no formulário do retorno, em dias a partir de hoje (Brasília). */
export const ATALHOS_DO_RETORNO: readonly { rotulo: string; dias: number }[] = [
  { rotulo: 'Hoje', dias: 0 }, { rotulo: 'Amanhã', dias: 1 }, { rotulo: '+ 3 dias', dias: 3 }, { rotulo: '+ 7 dias', dias: 7 },
];

/** Atalhos do próximo passo, logo depois de concluir um retorno. */
export const ATALHOS_DO_PROXIMO: readonly { rotulo: string; dias: number }[] = [
  { rotulo: '+ Amanhã', dias: 1 }, { rotulo: '+ 3 dias', dias: 3 }, { rotulo: '+ 7 dias', dias: 7 },
];

/**
 * O próximo retorno a partir do concluído: o mesmo texto e o mesmo responsável, daqui a `dias`. Quem saiu da equipe não
 * passa adiante (a API recusaria); com a equipe ainda sem carregar, vai o de antes.
 */
export function proximoRetorno(anterior: { descricao: string; responsavelId: string | null }, hoje: string, dias: number, equipe: readonly { id: string }[]) {
  const fora = equipe.length > 0 && !equipe.some((r) => r.id === anterior.responsavelId);
  return { descricao: anterior.descricao, data: somarDias(hoje, dias), responsavelId: fora ? null : anterior.responsavelId };
}

// ---- Proposta ----

/** Desconto da proposta sobre a referência, em % inteiro; nulo sem os dois valores ou sem desconto. */
export function descontoDaProposta(p: Pick<PropostaInscricao, 'valorReferenciaCentavos' | 'valorCentavos'>): number | null {
  const ref = p.valorReferenciaCentavos;
  const valor = p.valorCentavos;
  if (ref === null || valor === null || ref <= 0 || valor >= ref) return null;
  return Math.round(((ref - valor) / ref) * 100);
}

export const temProposta = (p: PropostaInscricao | null | undefined) =>
  !!p && (p.planoNome !== null || p.valorCentavos !== null || p.modalidade !== null || p.periodicidade !== null || !!p.condicoes);

/** Valor em reais digitado na proposta: vazio = nulo (sem valor), inválido = erro. Zero é aceito (cortesia). */
export function valorDaProposta(texto: string): { valor: number | null; erro: string | null } {
  const t = texto.trim();
  if (!t) return { valor: null, erro: null };
  if (/^(R\$\s*)?0+([,.]0{1,2})?$/i.test(t)) return { valor: 0, erro: null };
  const centavos = centavosDaTela(t);
  return centavos === null ? { valor: null, erro: 'Valor inválido. Use, por exemplo, 199,90.' } : { valor: centavos, erro: null };
}

// ---- Indicadores ----

/** Conversão de 0 a 1 em "37%"; nulo = "—". */
export function porcentagem(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return SEM_DADO;
  return `${Math.round(valor * 100)}%`;
}

/** Dias com uma casa ("3,5 dias"); nulo = "—". */
export function dias(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return SEM_DADO;
  const arredondado = Math.round(valor * 10) / 10;
  const texto = Number.isInteger(arredondado) ? String(arredondado) : arredondado.toFixed(1).replace('.', ',');
  return `${texto} ${arredondado === 1 ? 'dia' : 'dias'}`;
}

/** Períodos prontos dos indicadores, em datas de Brasília. */
/** Tempo até o 1º contato (horas): minutos abaixo de 1 h, horas até 48 h, dias depois disso; nulo = "—". */
export function tempoAteContato(horas: number | null | undefined): string {
  if (horas === null || horas === undefined || !Number.isFinite(horas)) return SEM_DADO;
  // A API arredonda a 0,1 h (6 min): zero é "menos que isso", não "na hora".
  if (horas < 0.1) return '< 6 min';
  if (horas < 1) return `${Math.round(horas * 60)} min`;
  if (horas > 48) return dias(horas / 24);
  return `${String(Math.round(horas * 10) / 10).replace('.', ',')} h`;
}

/** Funil das entradas: a situação atual de cada uma, com a parte sobre o total. */
export function linhasDoFunil(ind: Pick<IndicadoresInscricoes, 'funil' | 'entradas'>) {
  const f = ind.funil;
  const linhas: [SituacaoInscricao, number][] = [['NOVA', f.novas], ['EM_CONTATO', f.emContato], ['EM_NEGOCIACAO', f.emNegociacao],
    ['ACEITA', f.aceitas], ['RECUSADA', f.recusadas], ['DESISTIU', f.desistencias]];
  return linhas.map(([situacao, quantidade]) => ({
    situacao, rotulo: seloDaSituacao(situacao).texto, quantidade, parte: porcentagem(ind.entradas > 0 ? quantidade / ind.entradas : null),
  }));
}

/** Link público × cadastro manual: os dois sempre aparecem (zero é zero), a conversão é "—" sem entradas. */
export function linhasPorCadastro(ind: Pick<IndicadoresInscricoes, 'porOrigemCadastro'>) {
  return ([['LINK_PUBLICO', 'Link público'], ['MANUAL', 'Cadastro manual']] as const).map(([origem, rotulo]) => {
    const { entradas = 0, aceites = 0 } = ind.porOrigemCadastro.find((l) => l.origemCadastro === origem) ?? {};
    return { rotulo, entradas, aceites, conversao: porcentagem(entradas > 0 ? aceites / entradas : null) };
  });
}

export type PeriodoDosIndicadores = '30' | '90' | 'ano';
export const PERIODOS_DOS_INDICADORES: { valor: PeriodoDosIndicadores; rotulo: string }[] = [
  { valor: '30', rotulo: 'Últimos 30 dias' },
  { valor: '90', rotulo: 'Últimos 90 dias' },
  { valor: 'ano', rotulo: 'Este ano' },
];

export function intervaloDoPeriodo(periodo: PeriodoDosIndicadores, hoje: string): { de: string; ate: string } {
  if (periodo === 'ano') return { de: `${hoje.slice(0, 4)}-01-01`, ate: hoje };
  const [a, m, d] = hoje.split('-').map(Number);
  const inicio = new Date(Date.UTC(a, m - 1, d - (Number(periodo) - 1)));
  return { de: inicio.toISOString().slice(0, 10), ate: hoje };
}

/** Linhas da tabela "Por motivo", do maior ao menor (nulo = "Não informado"). */
export function linhasPorMotivo(ind: Pick<IndicadoresInscricoes, 'porMotivo'>): { rotulo: string; quantidade: number }[] {
  return [...ind.porMotivo].sort((a, b) => b.quantidade - a.quantidade).map((l) => ({ rotulo: rotuloDoMotivo(l.motivo), quantidade: l.quantidade }));
}

export function linhasPorOrigem(ind: Pick<IndicadoresInscricoes, 'porOrigem'>): { rotulo: string; entradas: number; aceites: number }[] {
  return [...ind.porOrigem].sort((a, b) => b.entradas - a.entradas).map((l) => ({ rotulo: rotuloDaOrigem(l.origem), entradas: l.entradas, aceites: l.aceites }));
}

// ---- Aprovar aluno em 1 passo (04/12, D7 e D18) ----

/** Os jeitos de aprovar; o texto é o da folha "Aprovar aluno". */
export const MODOS_DE_APROVACAO: readonly { valor: ModoFinanceiroDaAprovacao; rotulo: string; descricao: string }[] = [
  { valor: 'PAGO_AGORA', rotulo: 'Pagamento confirmado', descricao: 'Cria o plano contratado e a primeira cobrança já paga.' },
  { valor: 'COBRAR_DEPOIS', rotulo: 'Cobrar depois', descricao: 'Cria o plano contratado e a cobrança fica em aberto. Sem plano, só aceita o aluno.' },
  { valor: 'TESTE', rotulo: 'Período de teste', descricao: 'Aceita sem plano nem cobrança; o acesso fecha quando o teste acabar.' },
  { valor: 'CORTESIA', rotulo: 'Sem cobrança', descricao: 'Aceita o aluno como cortesia, sem plano nem cobrança.' },
];

/** O mesmo `@Max(90)` do `AprovarRequest.diasDeTeste` na API. */
export const MAXIMO_DE_DIAS_DE_TESTE = 90;

/** Aprovar só de etapa aberta (de encerrada, primeiro "Reabrir"), como o aceite. */
export const podeAprovar = (s: SituacaoInscricao): boolean => estaAberta(s);

/**
 * Modos que a pessoa pode escolher. Sem o Financeiro ligado ou sem `FINANCEIRO_ALTERAR`, só o teste e a cortesia (a API recusa
 * `PAGO_AGORA` sem a permissão e sem plano não há contratação). `COBRAR_DEPOIS` também pede o Financeiro (cria a cobrança).
 */
export function modosDeAprovacao(pode: { financeiroLigado: boolean; financeiroAlterar: boolean }): ModoFinanceiroDaAprovacao[] {
  return pode.financeiroLigado && pode.financeiroAlterar ? ['PAGO_AGORA', 'COBRAR_DEPOIS', 'TESTE', 'CORTESIA'] : ['TESTE', 'CORTESIA'];
}

export interface FormularioDaAprovacao {
  /** E-mail de acesso digitado; vazio = o que a inscrição já tem. */
  email: string;
  modo: ModoFinanceiroDaAprovacao;
  planoId: string | null;
  /** Valor em reais digitado; vazio = o do plano. */
  valor: string;
  motivoValor: string;
  /** Anamnese escolhida (`null` = não enviar agora). */
  anamneseId: string | null;
  /** Só em `TESTE`, como digitado. */
  diasDeTeste?: string;
  /** `false` deixa o treino da oferta pendente. */
  entregarTreino?: boolean;
}

const cobra = (modo: ModoFinanceiroDaAprovacao) => modo === 'PAGO_AGORA' || modo === 'COBRAR_DEPOIS';

function diasDoTeste(digitado: string | undefined): number | null {
  const n = Number(digitado?.trim());
  return Number.isInteger(n) && n >= 1 && n <= MAXIMO_DE_DIAS_DE_TESTE ? n : null;
}

/** O mesmo `@Size(max = 200)` do `AprovarRequest.motivoValor` na API. */
export const LIMITE_DO_MOTIVO_DO_VALOR = 200;

/** O e-mail de acesso da aprovação: vazio é aceito (o aluno entra sem acesso), mas preenchido precisa ser válido. */
export function erroDoEmailDaAprovacao(digitado: string): string | null {
  const e = digitado.trim();
  if (!e) return null;
  return emailValido(e) && e.length <= LIMITES_INSCRICAO.email ? null : 'Informe um e-mail válido, como nome@exemplo.com.';
}

/**
 * Erros por campo (`email`, `planoId`, `valor`, `motivoValor`) antes de aprovar; vazio = pode enviar. `valorDoPlano` em
 * centavos (o da lista de planos). Valor diferente do plano exige o motivo (regra de contratar, a API confere de novo).
 */
export function errosDaAprovacao(f: FormularioDaAprovacao, valorDoPlanoCentavos: number | null): Record<string, string> {
  const erros: Record<string, string> = {};
  const email = erroDoEmailDaAprovacao(f.email);
  if (email) erros.email = email;
  if (f.modo === 'PAGO_AGORA' && !f.planoId) erros.planoId = 'Escolha o plano para registrar o pagamento.';
  if (f.modo === 'TESTE' && diasDoTeste(f.diasDeTeste) === null) erros.diasDeTeste = `Informe os dias de teste, de 1 a ${MAXIMO_DE_DIAS_DE_TESTE}.`;
  if (cobra(f.modo) && f.planoId) {
    const { valor, erro } = valorDaProposta(f.valor);
    if (erro) erros.valor = erro;
    else if (valor !== null && valor <= 0) erros.valor = 'Informe um valor maior que zero ou use "Sem cobrança".';
    else if (valor !== null && valor !== valorDoPlanoCentavos) {
      const motivo = f.motivoValor.trim();
      if (!motivo) erros.motivoValor = 'Explique por que o valor é diferente do plano.';
      else if (motivo.length > LIMITE_DO_MOTIVO_DO_VALOR) erros.motivoValor = `Use até ${LIMITE_DO_MOTIVO_DO_VALOR} caracteres.`;
    }
  }
  return erros;
}

/**
 * Corpo do `POST /inscricoes/{id}/aprovar`. Cortesia nunca leva plano nem valor; valor igual ao do plano vai nulo (vale o do
 * plano, sem exigir motivo). Assume os erros já conferidos (`errosDaAprovacao`).
 */
export function corpoDaAprovacao(f: FormularioDaAprovacao, versao: number, valorDoPlanoCentavos: number | null): AprovarInscricaoRequest {
  const corpo: AprovarInscricaoRequest = {
    versao,
    email: f.email.trim() || null,
    modoFinanceiro: f.modo,
    anamneseQuestionarioId: f.anamneseId,
  };
  if (f.entregarTreino === false) corpo.entregarTreino = false;
  if (f.modo === 'TESTE') corpo.diasDeTeste = diasDoTeste(f.diasDeTeste);
  if (!cobra(f.modo) || !f.planoId) return corpo;
  corpo.planoComercialId = f.planoId;
  const { valor } = valorDaProposta(f.valor);
  if (valor !== null && valor !== valorDoPlanoCentavos) {
    corpo.valorCentavos = valor;
    corpo.motivoValor = f.motivoValor.trim();
  }
  return corpo;
}

/**
 * Mensagem de boas-vindas para o WhatsApp (sem emoji): aprovação, como entrar (e-mail e código de 6 dígitos, sem senha) e,
 * se houver, o link da anamnese. Nada além de nome, consultoria, e-mail de acesso e os dois links. Sem acesso liberado, não
 * promete o código: diz que o acesso chega em seguida.
 */
export function mensagemDeBoasVindas(a: Pick<AprovacaoResponse, 'acessoLiberado' | 'emailDeAcesso' | 'anamneseLink'>,
  d: { nome: string | null | undefined; consultoria: string | null | undefined; link?: string }): string {
  const nome = primeiroNome(d.nome);
  const consultoria = d.consultoria?.trim() || 'sua consultoria';
  const partes = [`Oi${nome ? `, ${nome}` : ''}! Seu cadastro na ${consultoria} foi aprovado.`];
  if (a.acessoLiberado && a.emailDeAcesso) {
    partes.push(`Para entrar no app: abra ${d.link ?? LINK_DE_ENTRADA_DO_ALUNO}, digite o e-mail ${a.emailDeAcesso} e toque em receber o código. Enviamos um código de ${TAMANHO_DO_CODIGO} dígitos para esse e-mail; é só digitá-lo no app. Não precisa criar senha.`);
  } else {
    partes.push('Em seguida enviamos o seu acesso ao app.');
  }
  if (a.anamneseLink) partes.push(`Antes de começar, responda a anamnese por este link (ele vale uma vez): ${a.anamneseLink}`);
  return partes.join('\n\n');
}

/** `wa.me/55...` com as boas-vindas; `null` sem WhatsApp válido (o botão fica desabilitado, e "Copiar mensagem" segue valendo). */
export const linkDasBoasVindas = (whatsapp: string | null | undefined, mensagem: string): string | null =>
  linkDoWhatsAppComTexto(whatsapp, mensagem);

/** O que o painel de depois da aprovação avisa: e-mail em uso e acesso por contingência (`null` = tudo certo). */
export function avisosDaAprovacao(a: Pick<AprovacaoResponse, 'emailEmUso' | 'acessoLiberado' | 'conviteContingencia' | 'anamneseId' | 'anamneseLink'>,
  pediuAnamnese: boolean): string[] {
  const avisos: string[] = [];
  if (a.emailEmUso) avisos.push('O e-mail informado já é de outra conta, então o aluno ficou sem acesso. Altere o e-mail ou use a senha provisória ou o convite, no menu ⋯ do acesso.');
  else if (!a.acessoLiberado) avisos.push('O aluno ficou sem acesso: faltou o e-mail. Informe o e-mail na ficha para liberar o acesso.');
  if (pediuAnamnese && !a.anamneseId) avisos.push('A anamnese não foi enviada. Envie pela ficha do aluno.');
  return avisos;
}

// ---- Cadastro à mão (quem chega fora do link) ----

export interface CadastroManual {
  nome: string;
  whatsapp: string;
  email: string;
  instagram: string;
  origem: Origem | '';
  situacaoInicial: 'NOVA' | 'EM_CONTATO';
  responsavelId: string;
  objetivo: string;
  notaInicial: string;
}

export const CADASTRO_MANUAL_VAZIO: CadastroManual = {
  nome: '', whatsapp: '', email: '', instagram: '', origem: '', situacaoInicial: 'NOVA', responsavelId: '', objetivo: '', notaInicial: '',
};

/** Erros por campo antes de salvar (vazio = pode salvar); só nome e WhatsApp são obrigatórios. */
export function errosDoCadastroManual(d: CadastroManual): Record<string, string> {
  const erros: Record<string, string> = {};
  if (d.nome.trim().length < 2) erros.nome = 'Informe o nome com pelo menos 2 letras.';
  if (!d.whatsapp.trim()) erros.whatsapp = 'Informe o WhatsApp com DDD.';
  else if (erroDoTelefonePais(d.whatsapp)) erros.whatsapp = 'WhatsApp inválido. Informe o DDD e o número.';
  if (d.email.trim() && !emailValido(d.email.trim())) erros.email = 'E-mail inválido.';
  const instagram = d.instagram.trim() ? erroDoUsuarioDaRede('instagram', d.instagram.trim()) : null;
  if (instagram) erros.instagram = instagram;
  return erros;
}

/** O corpo do `POST /inscricoes`: aparado, vazio vira nulo; responsável fora da lista da equipe = quem cadastra (nulo). */
export function corpoDoCadastroManual(d: CadastroManual, equipe: readonly { id: string }[], pedidoId: string): CriarInscricaoManualRequest {
  const texto = (v: string) => v.trim() || null;
  return {
    pedidoId,
    nome: d.nome.trim(),
    whatsapp: d.whatsapp.trim(),
    email: texto(d.email),
    instagram: texto(d.instagram),
    origem: d.origem || null,
    responsavelId: equipe.some((r) => r.id === d.responsavelId) ? d.responsavelId : null,
    situacaoInicial: d.situacaoInicial,
    objetivo: texto(d.objetivo),
    notaInicial: texto(d.notaInicial),
  };
}
