/**
 * Contratos do financeiro do aluno ao treinador (`api/.../pagamentos/PagamentosDtos.java`). Dinheiro sempre em
 * **centavos** inteiros; datas civis `AAAA-MM-DD`; `null` = sem dado (nunca zero inventado). O app nunca envia valor de
 * cobrança: ele sai do plano ou da contratação, no servidor.
 */

export type PeriodoDoPlano = 'MENSAL' | 'TRIMESTRAL' | 'SEMESTRAL' | 'ANUAL' | 'PARCELA_UNICA';
export type SituacaoDaContratacao = 'ATIVA' | 'PAUSADA' | 'ENCERRADA';
/** `RENEGOCIADA` (D14): entrou num acordo; fica fora de totais, vencido, lembretes e "Pagar" (contrato em `financeiroRenegociar.ts`). */
export type SituacaoDaCobranca = 'ABERTA' | 'PAGA' | 'CANCELADA' | 'ESTORNADA' | 'CONTESTADA' | 'RENEGOCIADA';
/**
 * As quatro primeiras são do registro manual; `PIX` e `CARTAO` só vêm do recebimento online (InfinitePay) e `KIWIFY`, da
 * baixa automática da assinatura na Kiwify (contrato em `financeiroKiwify.ts`).
 */
export type FormaDePagamento = 'DINHEIRO' | 'PIX_DIRETO' | 'TRANSFERENCIA' | 'OUTRO' | 'PIX' | 'CARTAO' | 'KIWIFY';
/** Quem cobra a cobrança sozinho (D18): `KIWIFY` = mensalidade de plano com "Assinatura cobrada pela Kiwify"; nulo = ninguém. */
export type CobrancaAutomatica = 'KIWIFY';
export type TipoDeLancamento = 'ENTRADA' | 'SAIDA';
/**
 * `SAIDA` é a cobrança de saída (criada ao encerrar o plano); não tem link de pagamento. `AVULSA` é a lançada pelo treinador
 * para vários alunos (sem contratação nem plano: `descricao` diz o que é). `RENEGOCIACAO` é a parcela de um acordo (D14),
 * com as regras da avulsa e a descrição fixa do servidor. Não confundir com `TipoDeLancamento`.
 */
export type TipoDaCobranca = 'MENSALIDADE' | 'SAIDA' | 'AVULSA' | 'RENEGOCIACAO';
/** As formas de recebimento que o treinador liga (e que o aluno vê em `FinanceiroDoAluno.formasDePagamento`). `MANUAL` só informa. */
export type FormaDeRecebimento = 'INFINITEPAY' | 'LINK_PROPRIO' | 'PIX' | 'MANUAL';
export type TipoDeChavePix = 'CPF' | 'CNPJ' | 'EMAIL' | 'TELEFONE' | 'ALEATORIA';

// ---- Plano comercial ----

/**
 * Opcionais nulos viram o padrão do servidor. `versao` só na edição. `tempoMinimoMeses` (1 a 60) só em plano `MENSAL`: em
 * outra periodicidade vai nulo (a API responde 422 `PLANO_INVALIDO` no campo). `regraDeSaida` é o texto do contrato (até 500;
 * em branco vira nulo no servidor). O `PUT` substitui inteiro: ao alterar, reenvie os dois com o valor atual.
 */
export interface PlanoRequest {
  nome: string;
  valorCentavos: number;
  periodicidade: PeriodoDoPlano;
  tempoMinimoMeses?: number | null;
  regraDeSaida?: string | null;
  /** Link de pagamento próprio (https, opcional, até 500). O `PUT` substitui inteiro: nulo APAGA, então reenvie o atual. */
  linkDePagamento?: string | null;
  /** O que o plano inclui (D13): obrigatórios; pelo menos um `true`, senão 422 `PLANO_INVALIDO` no `incluiTreino` (ausente vale `true`). */
  incluiTreino: boolean;
  incluiDieta: boolean;
  /** "Assinatura cobrada pela Kiwify" (só plano mensal). O `PUT` substitui inteiro: reenvie o gravado (`financeiroKiwify.ts`). */
  kiwifyAssinatura?: boolean;
  /** O id do produto na Kiwify: obrigatório com `kiwifyAssinatura`; nulo sem ela. */
  kiwifyProdutoId?: string | null;
  /** O plano aparece na página pública de inscrição e na Ficha rápida. Ausente ou nulo: no `PUT` a API mantém o gravado, no `POST` vale `true`. */
  mostrarNaInscricao?: boolean | null;
  versao?: number | null;
}

export interface PlanoResponse {
  id: string;
  nome: string;
  valorCentavos: number;
  periodicidade: PeriodoDoPlano;
  arquivado: boolean;
  criadoEm: string;
  versao: number;
  /** Mínimo em meses (só plano mensal); nulo = sem mínimo. */
  tempoMinimoMeses: number | null;
  /** Lembrete da regra de saída do contrato (texto do treinador); nulo = sem regra. Nunca vai ao aluno. */
  regraDeSaida: string | null;
  /** Link de pagamento próprio do plano (https); nulo = sem link. */
  linkDePagamento: string | null;
  /** O que o plano inclui (D13; os planos antigos nascem com os dois ligados). */
  incluiTreino: boolean;
  incluiDieta: boolean;
  /** Assinatura cobrada pela Kiwify (D17); opcional só no tipo (fixtures antigas): ausente = desligada. */
  kiwifyAssinatura?: boolean;
  kiwifyProdutoId?: string | null;
  /** Aparece na inscrição pública (planos internos, como "Free", ficam desmarcados); ausente = aparece. */
  mostrarNaInscricao?: boolean;
}

/** `GET /financeiro/planos/alunos-ativos`: plano sem nenhum aluno ativo fica fora da lista. */
export interface AlunosAtivosDoPlano {
  planoId: string;
  alunosAtivos: number;
}

export interface VersaoRequest {
  versao: number;
}

// ---- Contratação ----

/** `valorCentavos` nulo = o valor do plano; valor diferente do plano exige `motivoValor`. */
export interface ContratarRequest {
  planoComercialId: string;
  valorCentavos?: number | null;
  motivoValor?: string | null;
  inicio: string;
  diaVencimento: number;
  primeiroPeriodoPago?: boolean;
}

/**
 * O `PUT` substitui inteiro: `minimoAte` é sempre enviado (o atual, ou outro `AAAA-MM-DD`); nulo APAGA o mínimo. Entre o início
 * da contratação e 60 meses depois, só em contratação mensal (422 `CONTRATACAO_INVALIDA` no campo `minimoAte`).
 */
export interface AlterarContratacaoRequest {
  valorCentavos: number;
  motivoValor?: string | null;
  diaVencimento: number;
  minimoAte: string | null;
  versao: number;
}

export interface ContratacaoResponse {
  id: string;
  alunoId: string;
  alunoNome?: string | null;
  alunoTelefone?: string | null;
  planoComercialId: string;
  planoNome: string | null;
  periodicidade: PeriodoDoPlano;
  valorCentavos: number;
  motivoValor: string | null;
  inicio: string;
  diaVencimento: number;
  situacao: SituacaoDaContratacao;
  encerradaEm: string | null;
  terminoVigencia?: string | null;
  diasRestantesVigencia?: number | null;
  alertaRenovacao?: 'EM_DIA' | 'PROXIMO_VENCIMENTO' | null;
  criadoEm: string;
  versao: number;
  /** Fim do tempo mínimo (`AAAA-MM-DD`); nulo = sem mínimo. É a competência N+1 (início + N meses), não o último dia. */
  minimoAte: string | null;
  /** Contrato fechado (`docs/planos/contrato-fechado.md`): nulo ou ausente no recorrente. Toda conta é do servidor. */
  contrato?: ResumoDoContrato | null;
  /** Desconto pendente nas próximas a gerar; nulo sem ele (e nunca vai ao aluno). Opcional só no tipo. */
  desconto?: DescontoPendente | null;
}

/**
 * `POST /contratacoes/{id}/trocar-plano` e `/trocar-plano/previa` (mesmo corpo; `FINANCEIRO_ALTERAR`). A periodicidade é a do
 * plano novo. `valorCentavos` ausente = o do plano novo (diferente dele exige `motivoValor`); `diaVencimento` ausente = o atual.
 */
export type EfeitoDaTroca = 'PROXIMO_CICLO' | 'IMEDIATO';

export interface TrocarPlanoRequest {
  planoComercialId: string;
  valorCentavos?: number;
  motivoValor?: string;
  diaVencimento?: number;
  efeito: EfeitoDaTroca;
  versao: number;
}

export interface TermosDaContratacao {
  planoComercialId: string;
  planoNome: string;
  periodicidade: PeriodoDoPlano;
  valorCentavos: number;
  diaVencimento: number;
  minimoAte: string | null;
  incluiTreino: boolean;
  incluiDieta: boolean;
}

/** Só as mensalidades abertas que ainda não venceram (e a que a troca cria): pagas e vencidas não aparecem nem mudam. */
export interface MudancaNaCobranca {
  /** Nulo na `CRIADA`. */
  cobrancaId: string | null;
  competencia: string;
  acao: 'REFEITA' | 'CANCELADA' | 'CRIADA' | 'MANTIDA';
  /** Só na `MANTIDA`. */
  motivo: 'CICLO_EM_CURSO' | 'COM_DESCONTO' | 'PAGA_EM_PARTE' | 'SEM_MUDANCA' | null;
  valorAntesCentavos: number | null;
  vencimentoAntes: string | null;
  valorDepoisCentavos: number | null;
  vencimentoDepois: string | null;
  /** Havia link ou pagamento gerado no provedor e ele sai do app (na InfinitePay o link antigo ainda aceita pagamento). */
  pagamentoGeradoDeixaDeValer: boolean;
}

export interface TrocaDePlanoResponse {
  /** Nula na prévia. */
  contratacao: ContratacaoResponse | null;
  antes: TermosDaContratacao;
  depois: TermosDaContratacao;
  cobrancas: MudancaNaCobranca[];
}

/**
 * `POST /contratacoes/{id}/adiantar` e `/adiantar/previa` (`FINANCEIRO_ALTERAR`): gera as próximas 1 a 6 mensalidades, em
 * aberto (nada é cobrado nem enviado). A confirmação manda a `primeiraCompetencia` que a prévia mostrou: repetir devolve as
 * mesmas, sem gerar outras (`repetido`).
 */
export interface AdiantarRequest {
  quantidade: number;
  versao: number;
  /** Obrigatória na confirmação; a prévia a ignora. */
  primeiraCompetencia?: string;
}

export interface CobrancaGerada {
  /** Nulo na prévia. */
  cobrancaId: string | null;
  competencia: string;
  vencimento: string;
  valorCentavos: number;
}

export interface GrupoDeAbertasDaContratacao { quantidade: number; valorCentavos: number }

export interface AdiantamentoResponse {
  novas: CobrancaGerada[];
  /** As mensalidades que já estavam em aberto (inclusive vencidas) antes do pedido. */
  jaEmAberto: CobrancaGerada[];
  /** Soma das `novas`. */
  totalCentavos: number;
  abertasAntes: GrupoDeAbertasDaContratacao;
  abertasDepois: GrupoDeAbertasDaContratacao;
  repetido: boolean;
}

/**
 * `POST /contratacoes/{id}/renovar` e `/renovar/previa` (`FINANCEIRO_ALTERAR`): só parcela única. Encerra a contratação e
 * abre o ciclo seguinte com o mesmo plano. A confirmação manda o `valorCentavos` que a prévia mostrou (mudou = 409
 * `VALOR_DA_RENOVACAO_MUDOU`).
 */
export interface RenovarRequest {
  versao: number;
  /** Obrigatório na confirmação; a prévia o ignora. */
  valorCentavos?: number;
}

export interface CicloDaContratacao {
  planoComercialId: string;
  planoNome: string;
  periodicidade: PeriodoDoPlano;
  valorCentavos: number;
  diaVencimento: number;
  inicio: string;
  terminoVigencia: string;
}

export interface RenovacaoResponse {
  /** A contratação nova; nula na prévia. */
  contratacao: ContratacaoResponse | null;
  antes: CicloDaContratacao;
  depois: CicloDaContratacao;
  /** A cobrança do ciclo novo. */
  cobranca: CobrancaGerada;
  /** Mensalidades da contratação anterior que seguem em aberto. */
  abertasQueContinuam: GrupoDeAbertasDaContratacao;
}

/** Como a contratação cobra (D1): ausente no corpo do contratar = `RECORRENTE`. */
export type ModoDeCobranca = 'RECORRENTE' | 'PARCELADO_FIXO' | 'SALDO_ABERTO';

/**
 * O bloco `contrato` da contratação fechada, todo calculado no servidor (D5): `saldoCentavos` = total − pagas (nunca
 * negativo); `limiteDeLancamentoCentavos` = total − pagas − abertas − contestadas (o teto de um novo pagamento do saldo);
 * `vencidas`/`valorVencidoCentavos` = abertas vencidas (Brasília); `maisAntigaVencida` nula sem vencida.
 */
export interface ResumoDoContrato {
  modo: Exclude<ModoDeCobranca, 'RECORRENTE'>;
  valorTotalCentavos: number;
  pagoCentavos: number;
  saldoCentavos: number;
  limiteDeLancamentoCentavos: number;
  cobrancasPagas: number;
  cobrancasTotal: number;
  vencidas: number;
  valorVencidoCentavos: number;
  maisAntigaVencida: { cobrancaId: string; descricao: string; vencimento: string; diasDeAtraso: number } | null;
}

// ---- Encerrar com cobrança de saída ----

export type OpcaoDeSaida = 'FALTAM' | 'VIGENTE' | 'OUTRO' | 'NAO_COBRAR';

/**
 * `FALTAM` e `VIGENTE`: o servidor confere `valorCentavos` com a conta dele (409 `VALOR_DA_SAIDA_MUDOU` se mudou); `FALTAM`
 * leva também `cobrancasACancelar` (os ids da prévia; `VIGENTE` com lista dá o mesmo 409). `OUTRO`: valor digitado, maior que
 * zero até 100.000.000 (R$ 1.000.000,00), sem cancelar nada. `vencimento` (`AAAA-MM-DD`) nulo = hoje; vai de hoje a hoje + 1 ano.
 */
export interface SaidaRequest {
  opcao: OpcaoDeSaida;
  valorCentavos?: number | null;
  vencimento?: string | null;
  cobrancasACancelar?: string[] | null;
}

/**
 * `saida` ausente (ou `NAO_COBRAR`) encerra como sempre: as cobranças abertas ficam. `versao` é a da contratação.
 * Contrato fechado (`contrato` não nulo): `saida` é obrigatória, `NAO_COBRAR` ou `OUTRO` (a multa, SAIDA sem link), sempre com
 * `cobrancasACancelar` = os ids da prévia; ausente ou lista diferente = 409 `VALOR_DA_SAIDA_MUDOU`; `FALTAM`/`VIGENTE` = 422.
 */
export interface EncerrarContratacaoRequest {
  versao: number;
  saida?: SaidaRequest | null;
}

export interface GrupoDeAbertas {
  quantidade: number;
  valorCentavos: number;
}

/** `motivo` (texto pronto) só quando indisponível; `valorCentavos` só em `FALTAM` e `VIGENTE` disponíveis. */
export interface OpcaoDaPrevia {
  opcao: OpcaoDeSaida;
  disponivel: boolean;
  valorCentavos: number | null;
  motivo: string | null;
}

/**
 * `GET /contratacoes/{id}/previa-de-encerramento` (`FINANCEIRO_LER`; contratação já encerrada = 409 `CONTRATACAO_ENCERRADA`).
 * `vencidas` ficam em aberto; `aVencerNoMinimo` são as que `FALTAM` cancela (ids em `cobrancasACancelar`, `comLinkVivo` delas
 * têm link ainda válido); `aVencerQueFicam` são as abertas a vencer que NENHUMA opção cancela (competência a partir de
 * `minimoAte` ou, sem mínimo, todas as a vencer). `mesesQueFaltam` = `aVencerNoMinimo.quantidade` + `mesesNaoGerados`.
 * `regraDeSaida` é o lembrete do contrato (texto do treinador). Todos os números são da API: a tela só desenha.
 */
export interface PreviaDoEncerramento {
  contratacaoId: string;
  periodicidade: PeriodoDoPlano;
  situacao: SituacaoDaContratacao;
  minimoAte: string | null;
  mesesQueFaltam: number;
  regraDeSaida: string | null;
  vencidas: GrupoDeAbertas;
  aVencerNoMinimo: GrupoDeAbertas;
  aVencerQueFicam: GrupoDeAbertas;
  cobrancasACancelar: string[];
  comLinkVivo: number;
  mesesNaoGerados: number;
  valorDosNaoGeradosCentavos: number;
  opcoes: OpcaoDaPrevia[];
  /** Só no contrato fechado (D7): as abertas de hoje em diante, que encerrar SEMPRE cancela. */
  aCancelar?: CobrancaDoEncerramento[] | null;
  /** Só no contrato fechado: as abertas vencidas, que continuam em aberto depois de encerrar. */
  vencidasQueFicam?: CobrancaDoEncerramento[] | null;
}

/** Uma cobrança da prévia do encerramento do contrato fechado (descrição fixa do servidor, ex.: "Parcela 3/3"). */
export interface CobrancaDoEncerramento {
  cobrancaId: string;
  descricao: string;
  vencimento: string;
  valorCentavos: number;
}

/**
 * `GET /alunos/{id}/resumo-da-saida` (`FINANCEIRO_LER`; 503 com o financeiro desligado): o que inativar o aluno faz com o
 * financeiro (todas as contratações). `aCancelar` = mensalidades abertas que ainda não venceram; `emAberto` = fica (vencidas e
 * cobrança de saída). `mesesQueFaltam` > 0 = o mínimo se perde sem cobrança de saída. `minimoAte` nulo = sem mínimo.
 * `contratoFechadoVigente` preenchido = o inativar é recusado (409 `CONTRATO_FECHADO_VIGENTE`, D13 do contrato fechado).
 */
export interface ResumoDaSaidaDoAluno {
  aCancelar: GrupoDeAbertas;
  emAberto: GrupoDeAbertas;
  minimoAte: string | null;
  mesesQueFaltam: number;
  contratoFechadoVigente: { contratacaoId: string } | null;
}

// ---- Cobrança ----

/** Desconto nas próximas mensalidades ainda a gerar; `valorCentavos` ou `percentual`, o outro nulo. */
export interface DescontoPendente {
  pedidoId: string;
  valorCentavos: number | null;
  percentual: number | null;
  quantidade: number;
  restantes: number;
}

/**
 * `POST /contratacoes/{id}/desconto` e `/desconto/previa` (`FINANCEIRO_ALTERAR`). Exatamente um de `valorCentavos` (o desconto)
 * ou `percentual`. `pedidoId` e `vistas` (as abertas que a prévia descontou) só na confirmação: repetir o pedido devolve 200.
 */
export interface DescontoPorNRequest {
  quantidade: number;
  valorCentavos?: number;
  percentual?: number;
  motivo?: string;
  versao: number;
  pedidoId?: string;
  vistas?: { cobrancaId: string; versao: number }[];
}

export type MantidaSemDesconto = 'COM_DESCONTO' | 'PAGA_EM_PARTE' | 'PAGAMENTO_EM_ANDAMENTO';

export interface ItemDoDesconto {
  /** Nulos = ainda vai ser gerada. */
  cobrancaId: string | null;
  versao: number | null;
  competencia: string;
  vencimento: string;
  valorAntesCentavos: number;
  valorDepoisCentavos: number;
  /** Preenchida = não muda e não conta entre as N. */
  mantida: MantidaSemDesconto | null;
  pagamentoGeradoDeixaDeValer: boolean;
}

export interface DescontoPorNResponse {
  /** Nula na prévia. */
  contratacao: ContratacaoResponse | null;
  cobrancas: ItemDoDesconto[];
  /** Quantas das N ainda vão nascer com desconto. */
  pendentes: number;
  totalAntesCentavos: number;
  totalDepoisCentavos: number;
  repetido: boolean;
}

/** `POST /cobrancas/{id}/pagamento-parcial/previa` `{valorCentavos}`: só leitura. */
export interface PreviaDoParcial {
  valorAtualCentavos: number;
  recebidoCentavos: number;
  restanteCentavos: number;
  vencimento: string;
  jaRecebidoCentavos: number;
  linkDeixaDeValer: boolean;
}

/** `POST /cobrancas/{id}/pagamento-parcial`: `pedidoId` nasce ao abrir a folha; o mesmo de novo não lança outra vez. */
export interface ParcialRequest {
  pedidoId: string;
  versao: number;
  valorCentavos: number;
  data: string;
  forma: FormaDePagamento;
  observacao?: string | null;
  contaId?: string | null;
}

export interface ParcialResponse {
  cobranca: CobrancaResponse;
  recebimento: CobrancaResponse;
}

export interface BaixaManualRequest {
  data: string;
  forma: FormaDePagamento;
  observacao?: string | null;
  versao: number;
  /** "Entrou na conta"; omitida = a padrão da forma. */
  contaId?: string | null;
}

/** Desfazer a baixa e cancelar a cobrança: motivo obrigatório, versão conferida. */
export interface MotivoRequest {
  motivo: string;
  versao: number;
}

/** `vencida` e `diasDeAtraso` vêm calculados pela API (Brasília): a tela nunca decide vencida pela data do aparelho. */
export interface CobrancaResponse {
  id: string;
  /** Nulo só na `AVULSA` (como `planoNome` e `competencia`). */
  contratacaoId: string | null;
  alunoId: string;
  alunoNome: string | null;
  planoNome: string | null;
  competencia: string | null;
  vencimento: string;
  valorCentavos: number;
  situacao: SituacaoDaCobranca;
  vencida: boolean;
  diasDeAtraso: number | null;
  forma: FormaDePagamento | null;
  provedor: string | null;
  pagoEm: string | null;
  baixaPor: string | null;
  baixaPorNome: string | null;
  observacao: string | null;
  motivo: string | null;
  versao: number;
  /** Quando a linha da cobrança foi gerada (a "Emissão"). Opcional só no tipo (fixtures antigas); a API sempre manda. */
  criadoEm?: string;
  /** A transação no provedor (pagamento online); nulo na baixa manual. */
  idExterno?: string | null;
  /** CPF do aluno, só com `ALUNO_SENSIVEL_LER` (nulo sem ela ou sem CPF). Dado sensível: nunca em log nem no endereço. */
  alunoCpf?: string | null;
  /** `SAIDA` = cobrança de saída: sem link de pagamento; no app do aluno nunca se chama "Mensalidade". */
  tipo: TipoDaCobranca;
  /** O que é a cobrança, só na `AVULSA` (até 150 com o "(Parcela k/n)") e na `RENEGOCIACAO` (texto fixo); nulo nas outras. */
  descricao: string | null;
  /** O acordo de renegociação (D14): nas originais RENEGOCIADA e nas parcelas RENEGOCIACAO. Opcional só no tipo (fixtures antigas). */
  acordoId?: string | null;
  /** `KIWIFY` = mensalidade cobrada pela Kiwify (D18); nulo ou ausente = não. */
  cobrancaAutomatica?: CobrancaAutomatica | null;
  /** Preenchidos na primeira mudança de valor (desconto) ou de vencimento; nulo = nunca ajustada. O valor inclui as partes já recebidas. Opcionais só no tipo (fixtures antigas). */
  valorOriginalCentavos?: number | null;
  vencimentoOriginal?: string | null;
  /** Na linha paga de um pagamento parcial: a cobrança que segue aberta. */
  parcialDeId?: string | null;
  /** A situação dela: `ABERTA`, a linha só se desfaz; nas demais, só se estorna ou contesta. */
  parcialDeSituacao?: SituacaoDaCobranca | null;
  /** Quanto a cobrança já recebeu em partes; o `valorCentavos` dela é o resto. */
  recebidoEmParteCentavos?: number | null;
  /** Se a equipe pode mudar o vencimento e dar desconto, cada um com o seu motivo (Kiwify, pagamento em andamento, contrato fechado, acordo). */
  ajuste?: AjusteDaCobranca;
}

export interface AjusteDaCobranca {
  /** "Mudar vencimento"; `motivo` escreve por que não. */
  permitido: boolean;
  motivo: string | null;
  /** "Dar desconto"; falso também na parcela de contrato fechado ou de acordo (só o vencimento muda). */
  descontoPermitido: boolean;
  descontoMotivo: string | null;
  /** "Pagamento parcial"; só mensalidade e avulsa abertas. Opcional só no tipo (fixtures antigas). */
  parcialPermitido?: boolean;
  parcialMotivo?: string | null;
}

/** `POST /cobrancas/{id}/vencimento`. `vencimento` AAAA-MM-DD, de hoje até 1 ano; `motivo` opcional (até 300, nunca ao aluno). */
export interface MudarVencimentoRequest {
  vencimento: string;
  motivo?: string;
  versao: number;
}

/** Exatamente um dos dois: `valorCentavos` (inteiro) ou `percentual` (0,01 a 100, 2 casas). */
export interface DescontoRequest {
  valorCentavos?: number;
  percentual?: number;
}

/** `POST /cobrancas/{id}/desconto`: o corpo da prévia mais `motivo` e `versao`. */
export interface DarDescontoRequest extends DescontoRequest {
  motivo?: string;
  versao: number;
}

/** `POST /cobrancas/{id}/desconto/previa`: só leitura; o app nunca calcula o valor final. */
export interface PreviaDoDesconto {
  valorAtualCentavos: number;
  descontoCentavos: number;
  valorFinalCentavos: number;
}

/** `POST /cobrancas/baixa-em-lote`: o mesmo registro manual de cada cobrança, sem valor (o servidor decide), 1 a 100 itens. */
export interface BaixaEmLoteRequest {
  itens: { cobrancaId: string; versao: number }[];
  data: string;
  forma: FormaDePagamento;
  observacao?: string | null;
  contaId?: string | null;
}

/**
 * `codigo` nulo quando deu certo; senão o código estável da recusa (o mesmo da baixa individual). `url` só no lote de links
 * (`POST /cobrancas/link-em-lote`), nos itens `ok`.
 */
export interface ResultadoDoItemDoLote {
  cobrancaId: string;
  ok: boolean;
  codigo: string | null;
  url?: string | null;
}

/** `POST /cobrancas/cancelar-em-lote`: o mesmo cancelamento de cada cobrança, 1 a 100 itens, com `versao` e um motivo comum. */
export interface CancelarEmLoteRequest {
  itens: { cobrancaId: string; versao: number }[];
  motivo?: string | null;
}

/** `POST /cobrancas/link-em-lote` e `POST /financeiro/exportacao/selecionadas` (esta devolve o CSV): 1 a 100 ids. */
export interface CobrancasSelecionadasRequest {
  cobrancaIds: string[];
}

/** `POST /financeiro/cobrancas-avulsas`: `valorCentavos` é o de CADA cobrança (cada parcela, cada aluno); segunda exceção da regra do valor do servidor. */
export interface CobrancaAvulsaRequest {
  /** UUID do pedido, criado ao abrir a Folha (D11): repetido, a API devolve 200 com o que já gerou, sem gerar de novo. */
  pedidoId: string;
  alunoIds: string[];
  descricao: string;
  valorCentavos: number;
  primeiroVencimento: string;
  parcelas: number;
}

/** 201 (ou 200 quando o `pedidoId` já foi gerado): só contagens (tudo ou nada). */
export interface CobrancaAvulsaResponse {
  alunos: number;
  cobrancas: number;
}

export interface ResultadoDoLote {
  resultados: ResultadoDoItemDoLote[];
}

/** Calculados pelo servidor sobre o filtro inteiro (todas as páginas); cancelada e estornada ficam fora, em aberto inclui a vencida. */
export interface TotaisDasCobrancas {
  totalCentavos: number;
  pagoCentavos: number;
  emAbertoCentavos: number;
  vencidoCentavos: number;
  /**
   * Alunos distintos com cobrança vencida no filtro inteiro (ABERTA com vencimento antes de hoje, Brasília). Opcional até a
   * API trazer o campo: ausente, o cartão "Inadimplentes" não aparece (nunca uma contagem da página).
   */
  alunosInadimplentes?: number;
}

export interface PaginaCobrancas {
  itens: CobrancaResponse[];
  total: number;
  pagina: number;
  totais: TotaisDasCobrancas;
  /** Opcional até a API publicada trazer o campo: ausente, o segmentado aparece sem números. */
  contagens?: ContagensDasCobrancas;
}

/** Quantas cobranças cada segmento do topo mostra, com os mesmos filtros da lista menos a situação. */
export interface ContagensDasCobrancas {
  aReceber: number;
  inadimplentes: number;
  pagas: number;
  todas: number;
}

/** Um mês de vencimento (`AAAA-MM`) com cobrança e quantas são (`GET /financeiro/cobrancas/meses`). */
export interface MesComCobrancas {
  mes: string;
  quantidade: number;
}

/**
 * `VENCIDA` e `A_VENCER` são só filtro: ABERTA com vencimento antes de hoje (Brasília) e de hoje em diante. `ABERTA` inclui as
 * duas (A_VENCER + VENCIDA = ABERTA).
 */
export type FiltroDeSituacao = 'TODAS' | 'ABERTA' | 'A_VENCER' | 'VENCIDA' | 'PAGA' | 'CANCELADA' | 'ESTORNADA' | 'RENEGOCIADA' | 'CONTESTADA';

// ---- Lançamentos avulsos ----

export type SituacaoDeLancamento = 'PAGO' | 'A_PAGAR';
export type Repeticao = 'MENSAL' | 'ANUAL' | 'PARCELADO';
export type EscopoDoLancamento = 'SO_ESTA' | 'ESTA_E_PROXIMAS';
export type FormaDoLancamento = 'DINHEIRO' | 'PIX' | 'BOLETO' | 'CARTAO' | 'TRANSFERENCIA' | 'OUTRO';

/**
 * O PUT substitui o lançamento (`situacao` omitida mantém a atual). `data`: quando saiu ou entrou; a pagar, o vencimento.
 * `valorCentavos`: no parcelado, o de cada parcela.
 */
export interface LancamentoRequest {
  data: string;
  descricao: string;
  valorCentavos: number;
  tipo: TipoDeLancamento;
  /** Texto livre; a API o liga à categoria cadastrada quando não vem `categoriaId`. */
  categoria?: string | null;
  versao?: number | null;
  /** Mande sempre ao criar: o mesmo de novo não duplica (com outro conteúdo, 409 `PEDIDO_JA_USADO`). */
  pedidoId?: string;
  categoriaId?: string | null;
  contaId?: string | null;
  /** Mande sempre ao editar: sem ela, conta, para quem, forma e observação omitidos ficam como estão. */
  situacao?: SituacaoDeLancamento | null;
  /** Só ao criar uma saída. `parcelas` (2 a 24) só no parcelado. */
  repeticao?: Repeticao | null;
  parcelas?: number | null;
  /** Só ao editar um item que se repete. */
  escopo?: EscopoDoLancamento | null;
  paraQuem?: string | null;
  forma?: FormaDoLancamento | null;
  observacao?: string | null;
}

export interface LancamentoResponse {
  id: string;
  data: string;
  descricao: string;
  valorCentavos: number;
  tipo: TipoDeLancamento;
  categoria: string | null;
  criadoEm: string;
  versao: number;
  categoriaId: string | null;
  contaId: string | null;
  situacao: SituacaoDeLancamento;
  vencimento: string | null;
  paraQuem: string | null;
  forma: FormaDoLancamento | null;
  observacao: string | null;
  temComprovante: boolean;
  /** Nulos quando não se repete. */
  repeticao: Repeticao | null;
  parcela: number | null;
  parcelas: number | null;
}

// ---- Extrato e contas a pagar ----

export type OrigemDoExtrato = 'COBRANCA' | 'TAXA' | 'LANCAMENTO' | 'TRANSFERENCIA';
export type TipoNoExtrato = TipoDeLancamento | 'TRANSFERENCIA';

/**
 * Uma linha do extrato. `tipo` é o sinal (nulo na transferência sem conta filtrada, fora dos totais). Vem só o registro da própria
 * origem (a taxa traz a cobrança dela).
 */
export interface ItemDoExtrato {
  origem: OrigemDoExtrato;
  id: string;
  data: string;
  tipo: TipoDeLancamento | null;
  valorCentavos: number;
  contaId: string | null;
  destinoId: string | null;
  categoria: string | null;
  grupo: GrupoDeCategoria | null;
  descricao: string | null;
  alunoNome: string | null;
  cobranca: CobrancaResponse | null;
  lancamento: LancamentoResponse | null;
  transferencia: Transferencia | null;
}

/** Os três totais são do filtro inteiro, não só da página. */
export interface PaginaDoExtrato {
  itens: ItemDoExtrato[];
  total: number;
  pagina: number;
  entrouCentavos: number;
  saiuCentavos: number;
  diferencaCentavos: number;
}

export interface FiltroDoExtrato {
  de?: string | null;
  ate?: string | null;
  /** Id da conta ou `SEM`. */
  conta?: string | null;
  categoria?: string | null;
  tipo?: TipoNoExtrato | null;
  busca?: string;
  pagina?: number;
}

export interface GrupoDoAPagar {
  valorCentavos: number;
  quantidade: number;
}

/** As saídas que faltam pagar, da mais antiga à mais distante; `proximos7` vai de amanhã a hoje + 7. */
export interface ContasAPagar {
  itens: LancamentoResponse[];
  atrasadas: GrupoDoAPagar;
  hoje: GrupoDoAPagar;
  proximos7: GrupoDoAPagar;
  depois: GrupoDoAPagar;
}

export interface PagarRequest {
  data: string;
  valorCentavos: number;
  contaId: string | null;
  versao: number;
}

export interface ItensSemConta {
  cobrancaIds: string[];
  lancamentoIds: string[];
}

// ---- Resultado do mês ----

export interface TotaisDoResultado {
  receitasCentavos: number;
  /** Taxas incluídas. */
  despesasCentavos: number;
  /** Receitas menos despesas; a retirada do dono fica fora. */
  resultadoCentavos: number;
  retiradasCentavos: number;
}

export interface CategoriaDoResultado {
  categoriaId: string | null;
  /** Nulo = lançamento sem categoria. */
  categoria: string | null;
  grupo: GrupoDeCategoria;
  valorCentavos: number;
  /** Nulo = o mês anterior não tem dado. */
  anteriorCentavos: number | null;
}

export interface ResultadoDoFinanceiro {
  /** `AAAA-MM`. */
  mes: string;
  /** Mês corrente, somado só até hoje; o anterior vem sempre inteiro. */
  parcial: boolean;
  periodo: { de: string; ate: string };
  periodoAnterior: { de: string; ate: string };
  /** Nulo = mês sem dado (anterior à consultoria e sem nada); o mesmo no anterior. */
  totais: TotaisDoResultado | null;
  totaisAnteriores: TotaisDoResultado | null;
  /** Por grupo (receita, despesa, retirada), da maior para a menor. */
  categorias: CategoriaDoResultado[];
}

// ---- Contas, transferências e categorias (Movimentações) ----

export type TipoDeConta = 'BANCO' | 'DINHEIRO' | 'RECEBIMENTO';
export type OrigemDoRecebimento = 'OVERTRAINING_PAY' | 'INFINITEPAY' | 'KIWIFY' | 'PIX_DIRETO' | 'DINHEIRO' | 'TRANSFERENCIA' | 'OUTRO';
export type GrupoDeCategoria = 'RECEITA' | 'DESPESA' | 'RETIRADA';

export interface ContaRequest {
  nome: string;
  tipo: TipoDeConta;
  saldoInicialCentavos: number;
  dataInicial: string;
  versao?: number | null;
  /** Sempre no POST: o mesmo id com o mesmo conteúdo não cria outra conta. */
  pedidoId?: string;
  /** Três dígitos (`dominio/bancos`). Aqui e em `dados`: omitido mantém, vazio apaga. "Em mãos" apaga tudo. */
  bancoCodigo?: string;
  dados?: Partial<Record<'titular' | 'agencia' | 'numero', string>> & { modalidade?: ModalidadeDaConta | '' };
  /** Apaga os dados guardados (não o banco); o que vier em `dados` entra no lugar. */
  removerDados?: boolean;
}

export type ModalidadeDaConta = 'CORRENTE' | 'POUPANCA' | 'PAGAMENTO';

/** Os dados inteiros: só por `POST /financeiro/contas/{id}/dados`, que fica na auditoria. */
export interface DadosDaConta { titular: string | null; agencia: string | null; numero: string | null; modalidade: ModalidadeDaConta | null }

export interface ContaFinanceira {
  id: string;
  nome: string;
  tipo: TipoDeConta;
  saldoInicialCentavos: number;
  dataInicial: string;
  arquivada: boolean;
  /** O registrado no app, não o do banco. */
  saldoCentavos: number;
  /** Com movimentação, só arquivar. */
  temMovimentacao: boolean;
  versao: number;
  bancoCodigo: string | null;
  /** Só o que há guardado: nunca o titular, a agência nem o número inteiro. */
  dados: { temTitular: boolean; temAgencia: boolean; finalDaConta: string | null; modalidade: ModalidadeDaConta | null };
}

export interface PadraoDoRecebimento {
  origem: OrigemDoRecebimento;
  /** Nulo tira o padrão. */
  contaId: string | null;
}

export interface Contas {
  contas: ContaFinanceira[];
  /** Só as não arquivadas. */
  saldoSomadoCentavos: number;
  padroes: PadraoDoRecebimento[];
  semConta: { pagamentos: number; lancamentos: number };
  comprovanteDisponivel: boolean;
}

/** Com `origem`, só os pagamentos daquela forma. */
export interface DefinirContaRequest {
  de?: string | null;
  ate?: string | null;
  origem?: OrigemDoRecebimento | null;
}

export interface TransferenciaRequest {
  pedidoId?: string;
  origemId: string;
  destinoId: string;
  valorCentavos: number;
  data: string;
  descricao?: string | null;
  versao?: number | null;
}

export interface Transferencia {
  id: string;
  origemId: string;
  destinoId: string;
  valorCentavos: number;
  data: string;
  descricao: string | null;
  versao: number;
}

export interface PaginaTransferencias {
  itens: Transferencia[];
  total: number;
  pagina: number;
}

export interface CategoriaRequest {
  nome: string;
  grupo: GrupoDeCategoria;
  versao?: number | null;
}

export interface Categoria {
  id: string;
  nome: string;
  grupo: GrupoDeCategoria;
  /** Só nas prontas. */
  codigo: string | null;
  arquivada: boolean;
  /** Usada ou pronta: o grupo não muda. */
  usada: boolean;
  versao: number;
}

// ---- Painel ----

export interface PeriodoDoPainel {
  de: string;
  ate: string;
}

export interface ValorEQuantidade {
  valorCentavos: number | null;
  cobrancas: number;
}

export interface CartoesDoPainel {
  recebidoCentavos: number | null;
  aReceberCentavos: number | null;
  /** Todas as vencidas (ABERTA com vencimento antes de hoje), sem recorte de período: o mesmo número do cartão "Vencidas" do Início. */
  vencidas: ValorEQuantidade;
  /** Só as que venceram dentro do período do painel (o antigo `emAtraso`). Na tela: "Venceu neste período". */
  venceuNoPeriodo: ValorEQuantidade;
  // A API ainda manda `emAtraso` (deprecado, só para o app antigo): este app não o lê.
  receitaRecorrenteMensalCentavos: number | null;
  alunosPagantes: number | null;
  valorMedioPorAlunoCentavos: number | null;
}

/**
 * Um mês da série (`mes` = `AAAA-MM`). `previstoCentavos` só de hoje em diante; as avulsas são nulas com o filtro "meus".
 * `resultadoCentavos` é nulo se faltar o recebido, as entradas ou as saídas (nunca soma ausência como zero).
 */
export interface MesDoPainel {
  mes: string;
  parcial: boolean;
  recebidoCentavos: number | null;
  previstoCentavos: number | null;
  entradasAvulsasCentavos: number | null;
  saidasAvulsasCentavos: number | null;
  resultadoCentavos: number | null;
}

/** `percentual` de 0 a 100 com uma casa; nulo quando nada venceu no período. */
export interface InadimplenciaDoPainel {
  percentual: number | null;
  vencidoCentavos: number | null;
  cobradoCentavos: number | null;
}

export interface PorForma {
  forma: FormaDePagamento;
  cobrancas: number;
  valorCentavos: number;
}

/** A linha "Avulsas e acordos" (pagas sem contratação) tem `planoId` nulo: as linhas somam o "Recebido". */
export interface PorPlano {
  planoId: string | null;
  nome: string;
  cobrancas: number;
  valorCentavos: number;
}

export interface MovimentoDeAlunos {
  mes: string;
  contratacoesNovas: number | null;
  contratacoesEncerradas: number | null;
}

export interface ProximosRecebimentos {
  /** De onde vem o previsto (`VENCIMENTO` na Fase 1; um provedor, depois). */
  fonte: string;
  em7Dias: ValorEQuantidade;
  em30Dias: ValorEQuantidade;
}

/**
 * Rótulo fixo "entradas − saídas registradas": não é lucro. Avulsas nulas com o filtro "meus"; `resultadoCentavos` é nulo
 * se faltar o recebido, as entradas ou as saídas.
 */
export interface ResultadoDoMes {
  rotulo: string;
  mes: string;
  recebidoCentavos: number | null;
  entradasAvulsasCentavos: number | null;
  saidasAvulsasCentavos: number | null;
  resultadoCentavos: number | null;
}

/** Só o que tem líquido informado pelo provedor, já sem a retenção da plataforma; nada é estimado. */
export interface Liquido {
  /** Sempre falso, para o app antigo não mostrar o bruto como líquido: decida por `liquidoCentavos`. */
  disponivel: boolean;
  motivo: string | null;
  brutoCentavos: number | null;
  liquidoCentavos: number | null;
  cobrancasSemLiquido: number;
}

/**
 * `GET /financeiro/visao-geral` (`FINANCEIRO_LER`): sem período; com `meus`, só os alunos do responsável autenticado (renovações e projeção anual). `renovacoesProximas*`:
 * contratações ATIVAS cujo fim do ciclo cai nos próximos 40 dias (conta da API; nunca "já venceu"); `projecaoAnualCentavos`: valor ×
 * parcelas por ano das ATIVAS (parcela única fica fora). `encerraramSemRenovar*` é um grupo à parte, nunca somado às renovações: parcela
 * única ATIVA cujo término passou há até 30 dias (a mais recente primeiro, até 50 itens; `Count` é o total). Pausada e encerrada à mão não entram.
 */
export interface VisaoGeralDoFinanceiro {
  renovacoesProximasCount: number;
  renovacoesProximasCentavos: number;
  projecaoAnualCentavos: number;
  encerraramSemRenovarCount: number;
  encerraramSemRenovar: EncerradoSemRenovar[];
}

export interface EncerradoSemRenovar {
  contratacaoId: string;
  alunoId: string;
  alunoNome: string | null;
  /** AAAA-MM-DD: o fim do único ciclo (início + 1 mês). */
  terminoVigencia: string;
  valorCentavos: number;
  /** Parcela única: "Renovar" vale. Contrato fechado também entra na lista e não se renova. */
  renovavel: boolean;
}

export interface Painel {
  periodo: PeriodoDoPainel;
  somenteMeus: boolean;
  cartoes: CartoesDoPainel;
  serie: MesDoPainel[];
  inadimplencia: InadimplenciaDoPainel;
  porForma: PorForma[];
  porPlano: PorPlano[];
  movimentoDeAlunos: MovimentoDeAlunos[];
  proximosRecebimentos: ProximosRecebimentos;
  resultadoDoMes: ResultadoDoMes;
  liquido: Liquido;
  /**
   * Contratações ativas cujo fim da vigência cai de hoje ao fim do mês corrente (plano mensal não conta: renova todo mês). Não
   * depende do período; respeita o `meus`. Ausente na API antiga: a tela não mostra.
   */
  contratosTerminamNoMes?: number;
  /**
   * Informativo (13/11): `true` quando parte do histórico financeiro da consultoria foi removida numa limpeza anterior. Não
   * muda valor, fórmula nem permissão e nunca diz quais períodos estão completos; ausente (API antiga, mocks) vale `false`.
   */
  historicoFinanceiroParcial?: boolean;
}

/** Um aluno com cobrança vencida (agrupado: o total devido, quantas estão em aberto e o maior atraso). */
export interface Inadimplente {
  alunoId: string;
  alunoNome: string | null;
  totalCentavos: number;
  cobrancasEmAberto: number;
  maiorAtrasoDias: number;
  /** A cobrança vencida mais antiga: é nela que Registrar pagamento, Renegociar e o WhatsApp agem. */
  cobrancaMaisAntigaId: string;
  /** Quando saiu o último lembrete por e-mail dessa cobrança; nulo = nenhum enviado. */
  ultimoLembreteEm: string | null;
}

export type OrdemDosInadimplentes = 'DIAS' | 'VALOR';

export interface PaginaInadimplentes {
  itens: Inadimplente[];
  /** Quantidade de ALUNOS inadimplentes. */
  total: number;
  /** Quantidade de COBRANÇAS vencidas (o cartão "Vencidas" do Início usa esta com `valorTotalCentavos`). */
  cobrancas: number;
  valorTotalCentavos: number | null;
  pagina: number;
}

export type TipoDePendenciaDeCobranca = 'ATRASO' | 'SEM_PAGAMENTO_APOS_LEMBRETE';

/** `GET /financeiro/pendencias-de-cobranca`: um item por aluno, mais atrasados primeiro (até 50). */
export interface PendenciaDeCobranca {
  tipo: TipoDePendenciaDeCobranca;
  alunoId: string;
  alunoNome: string | null;
  cobrancaId: string;
  diasDeAtraso: number;
  ultimoLembreteEm: string | null;
}

export interface PendenciasDeCobranca {
  itens: PendenciaDeCobranca[];
  total: number;
}

// ---- Aluno ----

/** O que o aluno vê do próprio plano: sem observação interna, motivo nem quem deu a baixa. */
export interface PlanoDoAluno {
  contratacaoId: string;
  planoNome: string | null;
  valorCentavos: number;
  periodicidade: PeriodoDoPlano;
  situacao: SituacaoDaContratacao;
  proximoVencimento: string | null;
  /**
   * Contrato fechado (entrada + parcelas ou saldo livre): `valorCentavos` é o total do contrato e a periodicidade não se
   * aplica. Sem saldo para o aluno (D12). Ausente = falso (campo novo da API).
   */
  contratoFechado?: boolean;
  /** Link de pagamento próprio do plano (https), aberto fora do app, sem token; nulo = sem link. */
  linkDePagamento: string | null;
  /** Vigência: só com a contratação ativa e fora do mensal; senão nulos. */
  terminoVigencia?: string | null;
  diasRestantesVigencia?: number | null;
  alertaRenovacao?: 'PROXIMO_VENCIMENTO' | 'EM_DIA' | null;
}

export interface CobrancaDoAluno {
  id: string;
  /** Nulo na `AVULSA`. */
  competencia: string | null;
  /** O que é a cobrança, só na `AVULSA`. Fora do contrato escrito (confirmar com a API); ausente ou nulo = sem descrição. */
  descricao?: string | null;
  vencimento: string;
  valorCentavos: number;
  situacao: SituacaoDaCobranca;
  vencida: boolean;
  forma: FormaDePagamento | null;
  pagoEm: string | null;
  /** `SAIDA`: só informa (sem botão de pagar nem link; a API responde 409 `COBRANCA_SEM_LINK`). */
  tipo: TipoDaCobranca;
  /** `KIWIFY`: a Kiwify cobra sozinha (D18): o aluno vê só "Cobrança automática pela Kiwify". Nulo ou ausente = não. */
  cobrancaAutomatica?: CobrancaAutomatica | null;
  /** Cobrança de contrato fechado ("Entrada", "Parcela k/n", "Pagamento do saldo"): a descrição é o rótulo, sem selo de tipo. */
  doContrato?: boolean;
  /** O link do plano cobra exatamente este valor. Falso ou ausente (parcial, desconto, valor combinado): o link não é oferecido. */
  aceitaLinkProprio?: boolean;
}

/**
 * `plano` nulo = nenhum plano comercial contratado. `pagamentoOnline`: a consultoria tem o recebimento online configurado
 * e ligado (a InfiniteTag nunca vai ao aluno); só então o "Pagar" aparece (na web sempre; no celular, só com a chave da
 * plataforma ligada, `pagarNoIos`/`pagarNoAndroid` do `/eu`).
 */
export interface FinanceiroDoAluno {
  plano: PlanoDoAluno | null;
  abertas: CobrancaDoAluno[];
  historico: CobrancaDoAluno[];
  pagamentoOnline: boolean;
  /** As formas que o treinador ligou e que se aplicam às cobranças do aluno (`MANUAL` só informa). */
  formasDePagamento: FormaDeRecebimento[];
  /** Aviso prévio da pausa automática (3 dias antes); nulo = nada a avisar. */
  avisoDePausa?: AvisoDePausa | null;
}

export interface AvisoDePausa {
  /** Data (AAAA-MM-DD) em que o acesso será pausado se a cobrança não for paga. */
  pausaEm: string;
  diasRestantes: number;
  valorCentavos: number;
}

/** `POST /aluno/financeiro/cobrancas/{id}/pix`: o BR Code copia e cola, montado pelo servidor (só cobrança ABERTA do próprio aluno). */
export interface CodigoPix {
  codigo: string;
}

// ---- Recebimento online (InfinitePay, conta do treinador) ----

/** O que a API guarda do recebimento online. A API Key nunca volta: só `apiKeyConfigurada`. `versao` nula = nada configurado. */
export interface RecebimentoOnline {
  habilitado: boolean;
  configurado: boolean;
  infiniteTag: string | null;
  apiKeyConfigurada: boolean;
  /** Quem paga os juros do parcelamento no cartão; nulo quando não há credencial. */
  jurosDoParcelamento: JurosDoParcelamento | null;
  versao: number | null;
  /** Links de interessados que a InfinitePay continua aceitando mesmo se a conta for trocada ou removida. */
  linksDeInteressadosAbertos: number | null;
}

/** `TREINADOR` (ele absorve os juros) só vale com a API Key configurada. */
export type JurosDoParcelamento = 'ALUNO' | 'TREINADOR';

/**
 * `apiKey` ausente mantém a que existe; `removerApiKey` a apaga (não mande as duas). `versao` fica nula ao criar e é
 * obrigatória (a que a API devolveu) ao alterar.
 */
export interface RecebimentoOnlineRequest {
  infiniteTag: string;
  apiKey?: string;
  removerApiKey?: boolean;
  /** Omitido ao criar = `ALUNO`; omitido ao alterar = não muda. `TREINADOR` sem API Key dá 422 no campo. */
  jurosDoParcelamento?: JurosDoParcelamento;
  versao?: number | null;
}

/** O que a volta do navegador depois do pagamento manda à API (`POST /aluno/financeiro/retorno-pagamento`, 204). */
export interface RetornoDoPagamento {
  orderNsu: string;
  transactionNsu: string;
  slug?: string;
  captureMethod?: string;
}

/** Link de pagamento de uma cobrança em aberto (`https`, aberto fora do app, sem token). */
export interface LinkDePagamento {
  url: string;
}

// ---- Formas de recebimento (`GET/PUT /financeiro/formas-de-recebimento`) ----

/** A chave Pix nunca volta inteira: só `chaveMascarada` e `chaveConfigurada`. É dado pessoal (CPF): nunca em log nem mensagem. */
export interface PixConfigResponse {
  tipoChave: TipoDeChavePix;
  chaveMascarada: string | null;
  chaveConfigurada: boolean;
  nomeRecebedor: string;
  cidade: string;
}

/** `pixConfig` nulo = Pix nunca configurado. `versao` nula = a consultoria nunca gravou as formas (vale o padrão de hoje). */
export interface FormasDeRecebimento {
  /** Overtraining Pay (checkout no aplicativo). Ausente em payloads antigos = `false`. */
  overtrainingPay?: boolean;
  infinitePay: boolean;
  linkProprio: boolean;
  pix: boolean;
  /** Sempre ligado. */
  manual: boolean;
  pixConfig: PixConfigResponse | null;
  versao: number | null;
}

/** `chave` só quando o treinador digitou uma nova (ausente mantém a gravada). Nome do recebedor até 25 e cidade até 15. */
export interface PixConfigRequest {
  tipoChave: TipoDeChavePix;
  chave?: string;
  nomeRecebedor: string;
  cidade: string;
}

/** `manual` sempre `true`; `pixConfig` obrigatório com `pix` ligado. */
export interface FormasDeRecebimentoRequest {
  overtrainingPay?: boolean;
  infinitePay: boolean;
  linkProprio: boolean;
  pix: boolean;
  manual: true;
  pixConfig?: PixConfigRequest;
  versao: number | null;
}

// ---- Pagamentos para conferir ----

/**
 * Por que um pagamento recebido pelo provedor não deu baixa sozinho. Nada é baixado: o treinador decide. `ESTORNO_INFORMADO`:
 * um pagamento já baixado que a InfinitePay informou estornado; a cobrança continua PAGA e o treinador a ajusta à mão.
 */
export type MotivoDaConferencia =
  | 'COBRANCA_CANCELADA'
  | 'COBRANCA_JA_PAGA'
  | 'VALOR_DIFERENTE'
  | 'LINK_DIFERENTE'
  | 'FORMA_DESCONHECIDA'
  | 'COBRANCA_NAO_ENCONTRADA'
  | 'CONSULTA_FALHOU'
  | 'PAGO_SEM_AVISO'
  | 'ESTORNO_INFORMADO'
  // Kiwify (D19; `financeiroKiwify.ts`). `VALOR_DIFERENTE` e `CONSULTA_FALHOU` também valem para ela.
  | 'KIWIFY_EMAIL_SEM_ALUNO'
  | 'KIWIFY_EMAIL_DE_VARIOS_ALUNOS'
  | 'KIWIFY_SEM_CONTRATACAO_NO_PLANO'
  | 'KIWIFY_SEM_MENSALIDADE_ABERTA'
  | 'KIWIFY_ASSINATURA_CANCELADA'
  | 'KIWIFY_REEMBOLSO'
  | 'KIWIFY_CHARGEBACK';

/** Quem avisou o pagamento. Ausente (fixtures antigas) = InfinitePay. */
export type ProvedorDaConferencia = 'INFINITEPAY' | 'KIWIFY';

/**
 * `alunoId`, `alunoNome`, `cobrancaId`, `competencia` e `valorCobrancaCentavos` são nulos quando o pagamento não casou com
 * uma cobrança desta consultoria (a API só acha o aluno pela cobrança). `valorPagoCentavos` é o que o provedor confirmou:
 * nulo quando a consulta ao provedor falhou ou não trouxe o valor. `competencia` é a data civil `AAAA-MM-DD` da cobrança e `recebidoEm`, o
 * instante ISO-8601 em UTC do aviso.
 */
export interface ConferenciaDePagamento {
  id: string;
  alunoId: string | null;
  alunoNome: string | null;
  cobrancaId: string | null;
  competencia: string | null;
  valorCobrancaCentavos: number | null;
  valorPagoCentavos: number | null;
  motivo: MotivoDaConferencia;
  recebidoEm: string;
  provedor?: ProvedorDaConferencia;
  /** A venda no provedor (`order_id` da Kiwify, `transaction_nsu` da InfinitePay), para achá-la no painel dele; nulo se não veio. */
  idExterno?: string | null;
}

export interface ConferenciasDePagamento {
  itens: ConferenciaDePagamento[];
}

// ---- Lembretes de cobrança por e-mail ----

/**
 * Configuração dos lembretes (`GET/PUT /financeiro/lembretes`). Sem configuração gravada vem desligada, com 3 dias antes, no
 * dia e 3 dias depois, e `versao` nula. `emailDisponivel` falso = o e-mail do app está desligado e nenhum lembrete sai.
 */
export interface Lembretes {
  ligado: boolean;
  diasAntes: number;
  noDia: boolean;
  diasDepois: number;
  versao: number | null;
  emailDisponivel: boolean;
  /** A regra "Pagamento atrasado": pendência no Início e push quando uma cobrança passa de `atrasoAvisoDias` dias vencida. */
  atrasoAvisoLigado: boolean;
  /** De 1 a 60 (padrão 3). */
  atrasoAvisoDias: number;
  /** Pausa o acesso do aluno depois de `pausaAutomaticaDias` dias de atraso. Desligada por padrão. */
  pausaAutomaticaLigada: boolean;
  /** De 3 a 60 (padrão 10). */
  pausaAutomaticaDias: number;
}

/** `diasAntes` de 0 a 15 e `diasDepois` de 0 a 30 (0 = aquele lembrete não sai). `versao` nula só ao criar. */
export interface LembretesRequest {
  ligado: boolean;
  diasAntes: number;
  noDia: boolean;
  diasDepois: number;
  versao: number | null;
  /** O aviso de atraso é a regra "Pagamento atrasado": ausente mantém o gravado. */
  atrasoAvisoLigado?: boolean;
  atrasoAvisoDias?: number;
  pausaAutomaticaLigada: boolean;
  pausaAutomaticaDias: number;
}

export type TipoDeLembrete = 'ANTES' | 'NO_DIA' | 'DEPOIS';
export type SituacaoDoLembrete = 'PENDENTE' | 'ENVIADO' | 'FALHOU' | 'CANCELADO';

/** Um lembrete da cobrança. `motivo` só no cancelado (código fixo, ver `dominio/lembretesDeCobranca`). */
export interface LembreteDaCobranca {
  id: string;
  tipo: TipoDeLembrete;
  situacao: SituacaoDoLembrete;
  motivo: string | null;
  dataPrevista: string;
  enviadoEm: string | null;
  atualizadoEm: string;
}

/** Por que `whatsapp` veio nulo (código fixo da API; ver `dominio/lembretesDeCobranca`). */
export type MotivoSemWhatsapp = 'COBRANCA_NAO_ABERTA' | 'ALUNO_ANONIMIZADO' | 'ALUNO_INATIVO';

/**
 * Os lembretes de uma cobrança e a mensagem pronta para o WhatsApp (o mesmo texto do e-mail, para hoje; o da saída é próprio).
 * `whatsapp` nulo = cobrança que não está em aberto, aluno anonimizado ou inativo com mensalidade ainda não vencida (de inativo
 * só a vencida e a de saída têm mensagem); `motivoSemWhatsapp` diz qual e vem nulo quando há mensagem; `telefone` nulo = o aluno
 * não tem telefone.
 */
export interface LembretesDaCobranca {
  itens: LembreteDaCobranca[];
  whatsapp: { telefone: string | null; mensagem: string } | null;
  motivoSemWhatsapp: MotivoSemWhatsapp | null;
  /** O aluno desligou os lembretes por e-mail para si (`PUT /aluno/lembretes-de-cobranca`); o WhatsApp manual segue valendo. */
  alunoDesligou: boolean;
  /**
   * O aluno tem responsável financeiro (D15) com e-mail válido e/ou telefone: os lembretes vão a ele (cada canal cai no aluno
   * sozinho, e `whatsapp.telefone` já é o do responsável quando ele tem telefone). O nome dele nunca vem aqui.
   */
  paraResponsavel: boolean;
}

/** `GET/PUT /aluno/lembretes-de-cobranca`: se o aluno quer receber os lembretes de pagamento por e-mail (ligado por padrão). */
export interface LembretesDoAluno {
  receber: boolean;
}

// Reajuste em lote e repasse por membro (item 24 parte 4).
export type MantidaNoReajuste = 'OUTRO_VALOR' | 'COM_DESCONTO' | 'PAGA_EM_PARTE' | 'PAGAMENTO_EM_ANDAMENTO' | 'CANCELAMENTO_FALHOU';
export type MotivoForaDoReajuste = 'VALOR_COMBINADO' | 'PAUSADA' | 'PERIODICIDADE_DIFERENTE' | 'CONTRATO_FECHADO' | 'DESCONTO_MAIOR';
export interface CobrancaNoReajuste {
  cobrancaId: string;
  versao: number;
  vencimento: string;
  valorAntesCentavos: number;
  valorDepoisCentavos: number;
  mantida: MantidaNoReajuste | null;
  pagamentoGeradoDeixaDeValer: boolean;
}
export interface ContratacaoNoReajuste {
  contratacaoId: string;
  versao: number;
  alunoNome: string;
  valorAntesCentavos: number;
  valorDepoisCentavos: number;
  cobrancas: CobrancaNoReajuste[];
}
export interface ReajusteResponse {
  valorNovoCentavos: number;
  contratacoes: ContratacaoNoReajuste[];
  fora: { contratacaoId: string; alunoNome: string; valorCentavos: number; motivo: MotivoForaDoReajuste }[];
  jaNoValor: number;
  totalAntesCentavos: number;
  totalDepoisCentavos: number;
  repetido: boolean;
}
export interface ReajusteRequest {
  valorCentavos: number;
  contratacoes: { id: string; versao: number }[];
  cobrancas: { id: string; versao: number }[];
}
/** `usuarioId` nulo é a linha "Sem responsável"; sem porcentagem, `repasseCentavos` é nulo. */
export interface LinhaDoRepasse {
  usuarioId: string | null;
  nome: string;
  ativo: boolean;
  percentual: number | null;
  alunos: number;
  recebidoCentavos: number;
  repasseCentavos: number | null;
}
/** Um mês de onde a primeira porcentagem pode valer; sem nada recebido nele, `repasseCentavos` é nulo. */
export interface MesDoRepasse {
  mes: string;
  recebidoCentavos: number;
  repasseCentavos: number | null;
}
/** O "depois" da confirmação. `meses` (o atual primeiro) só vem na primeira definição da porcentagem do membro. */
export interface PreviaDoRepasse extends LinhaDoRepasse {
  meses: MesDoRepasse[];
}
export interface RepasseResponse {
  mes: string;
  parcial: boolean;
  recebidoCentavos: number;
  repasseCentavos: number;
  linhas: LinhaDoRepasse[];
}
