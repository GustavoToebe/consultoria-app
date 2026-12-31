import type { ConteudoQuestionario, ConviteGerado, Marca, RedeDaConsultoria, RespostasAtualizacao } from './tipos';

/** Espelho dos DTOs de `inscricoes/InscricaoDtos` da API (inscrição por link e CRM de interessados). */
export type SituacaoInscricao = 'NOVA' | 'EM_CONTATO' | 'EM_NEGOCIACAO' | 'ACEITA' | 'RECUSADA' | 'DESISTIU';
/** Etapas abertas do atendimento (as colunas do Kanban); "Em atendimento" é o agrupamento delas. */
export type EtapaAberta = 'NOVA' | 'EM_CONTATO' | 'EM_NEGOCIACAO';
/** Encerramentos sem aluno: pedem motivo. */
export type Encerramento = 'RECUSADA' | 'DESISTIU';
/** `PAGO_ONLINE` só o servidor grava, quando o provedor confirma o link: nunca vai num `PUT` como mudança. */
export type PagamentoInscricao = 'NAO_CONTROLADO' | 'AGUARDANDO' | 'CONFIRMADO_MANUAL' | 'PAGO_ONLINE';
export type ProvedorDoLink = 'ASAAS' | 'INFINITEPAY';
/** Filtro da lista: `ABERTAS` (nova, em contato, em negociação), `ENCERRADAS` (recusadas e desistentes, sem as aceitas), `TODAS` ou uma situação. */
export type FiltroInscricoes = 'ABERTAS' | 'ENCERRADAS' | 'TODAS' | SituacaoInscricao;

/** Como a inscrição entrou: pela página do link ou cadastrada à mão pela equipe. */
export type OrigemCadastro = 'LINK_PUBLICO' | 'MANUAL';
/** Motivo de perda ou desistência (lista fixa). Registros antigos vêm nulos ("Não informado"). */
export type MotivoEncerramento = 'PRECO' | 'SEM_RETORNO' | 'MOMENTO' | 'OUTRO_SERVICO' | 'SERVICO_INCOMPATIVEL' | 'OUTRO';
export type Modalidade = 'ONLINE' | 'PRESENCIAL' | 'HIBRIDO';
export type Periodicidade = 'MENSAL' | 'TRIMESTRAL' | 'SEMESTRAL' | 'ANUAL' | 'PARCELA_UNICA';
/** Respostas da qualificação do formulário público (todas opcionais). */
export type Interesse = 'TREINO' | 'DIETA' | 'TREINO_E_DIETA' | 'NAO_SEI';
export type ModalidadeDesejada = Modalidade | 'NAO_SEI';
export type PrevisaoInicio = 'AGORA' | 'ESTE_MES' | 'PROXIMO_MES' | 'SO_DE_PASSAGEM' | 'NAO_SEI';
/** "Como conheceu" respondido no formulário. */
export type OrigemInformada = 'INDICACAO' | 'INSTAGRAM' | 'GOOGLE' | 'YOUTUBE' | 'TIKTOK' | 'INFLUENCIADOR' | 'ALUNO_DO_TIME' | 'OUTRA';
/** Origem da equipe (pode corrigir a informada): as mesmas da respondida e campanha (que só vem do link). */
export type Origem = OrigemInformada | 'CAMPANHA';

/**
 * Campos fixos da página "Quero ser aluno" que o treinador pode esconder (D4 de
 * `docs/planos/inscricao-com-perguntas-proprias.md`). Nome, WhatsApp e a ciência do texto nunca se escondem.
 */
export type CampoDaInscricao = 'EMAIL' | 'INSTAGRAM' | 'SEXO' | 'OBJETIVO' | 'INTERESSE' | 'MODALIDADE' | 'PREVISAO_INICIO' | 'ORIGEM';

/** Perguntas do treinador na página pública: só o necessário para responder; `versaoId` volta no envio. */
export interface PerguntasDaInscricao {
  versaoId: string;
  conteudo: ConteudoQuestionario;
}

export interface InscricaoPublica {
  /** A marca e as redes da consultoria (`MarcaComRedes` da API: link https normalizado ou nulo por rede; só nesta página). */
  consultoria: Marca & { redes?: Partial<Record<RedeDaConsultoria, string | null>> | null };
  /** Texto de apresentação e privacidade da consultoria; com texto, a ciência é obrigatória. */
  texto: string | null;
  /** Identifica o texto mostrado; volta no envio para a API conferir que a ciência é do texto atual. */
  textoVersao: string | null;
  aberta: boolean;
  /** Campos fixos visíveis (os que o treinador não escondeu). */
  campos: CampoDaInscricao[];
  /** Perguntas do padrão de inscrição publicado; nulo sem padrão. */
  perguntas: PerguntasDaInscricao | null;
  /** Planos comerciais ativos da consultoria (vazio com o Financeiro desligado ou sem plano: a página fica sem cartões). */
  planos: PlanoDaPagina[];
  /** "Mostrar o preço dos planos" do link; desligada, `valorCentavos` vem nulo em todos. */
  mostrarPrecoDosPlanos: boolean;
  /**
   * "Perguntar o plano" do link: desligada, `planos` vem vazio e a página some com toda a seção do plano (inclusive a
   * pergunta `plano_combinado` da Ficha rápida). Ausente = ligada.
   */
  perguntarPlano?: boolean;
  /** A Ficha rápida pede o e-mail (o aluno já nasce com o acesso por e-mail): sem ele o envio é 422 no campo `email`. Ausente = opcional. */
  emailObrigatorio?: boolean;
  /** Oferta do link (plano, teste, treino); nulo = inscrição comum. */
  oferta?: OfertaPublica | null;
}

/** A oferta como a pessoa interessada a vê. O teste conta da aprovação e nada é cobrado no envio. */
export interface OfertaPublica {
  /** Só na página pública: volta no envio (409 `OFERTA_ALTERADA` se mudou). */
  versao?: number;
  categoria: string | null;
  descricao: string | null;
  diasDeTeste: number | null;
  /** Último dia para se inscrever. */
  validaAte: string | null;
  /** Plano fixo (sempre com preço); nulo = a pessoa escolhe ou a inscrição não fala de plano. */
  plano: PlanoDaPagina | null;
  temTreino: boolean;
  temAnamnese: boolean;
}

/** `GET/PUT /questionarios/{id}/link/oferta`. `versao` nula = o link nunca teve oferta. */
export interface OfertaDoLink {
  versao: number | null;
  ativa: boolean;
  planoComercialId: string | null;
  categoria: string | null;
  descricao: string | null;
  diasDeTeste: number | null;
  modeloReceitaId: string | null;
  modeloNome: string | null;
  /** O modelo mudou depois de aprovado: a oferta segue com a cópia até atualizar. */
  modeloDesatualizado: boolean;
  publicarModelo: boolean;
  anamneseQuestionarioId: string | null;
  validaAte: string | null;
  limiteEntradas: number | null;
  /** Inscrições que já vieram por oferta neste link; nulo com a trava "só os próprios alunos". */
  entradas: number | null;
}

export type SalvarOfertaRequest = Pick<OfertaDoLink, 'versao' | 'ativa' | 'planoComercialId' | 'categoria' | 'descricao'
  | 'diasDeTeste' | 'modeloReceitaId' | 'publicarModelo' | 'anamneseQuestionarioId' | 'validaAte' | 'limiteEntradas'>
  & { atualizarModelo: boolean };

/** Plano oferecido na página pública: só o necessário para escolher. `valorCentavos` nulo = sem preço na página. */
export interface PlanoDaPagina {
  id: string;
  nome: string;
  periodicidade: Periodicidade;
  valorCentavos: number | null;
}

export interface InscricaoPublicaRequest {
  nome: string;
  whatsapp: string;
  email: string | null;
  /** Campo fixo opcional "Instagram" depois dos de contato: usuário, @usuario ou link do perfil (a API guarda só o usuário; 422 `INSCRICAO_INVALIDA` no campo `instagram` se não for um perfil válido). */
  instagram?: string | null;
  objetivo: string | null;
  sexo?: string | null;
  interesse?: Interesse | null;
  modalidade?: ModalidadeDesejada | null;
  previsaoInicio?: PrevisaoInicio | null;
  origem?: OrigemInformada | null;
  indicadoPor?: string | null;
  /** Parâmetro `?origem=` do link (só `[a-z0-9_-]{1,40}`; outro valor a API ignora). */
  origemLink?: string | null;
  cienciaPrivacidade: boolean;
  /** `textoVersao` da página que a pessoa leu (409 `TEXTO_ALTERADO` se a equipe trocou o texto nesse meio-tempo). */
  textoVersao: string | null;
  /** `oferta.versao` da página; nulo = a página não tinha oferta. */
  ofertaVersao?: number | null;
  turnstileToken?: string;
  /** Código do link de indicação de um aluno (UUID, do fragmento do endereço); a API confere em silêncio e nunca recusa por ele. */
  codigoIndicacao?: string;
  /** `perguntas.versaoId` da página (409 `PERGUNTAS_ALTERADAS` se a consultoria trocou as perguntas); nulo sem perguntas. */
  questionarioVersaoId: string | null;
  respostas: RespostasAtualizacao | null;
  /** Plano escolhido nos cartões (tem de ser um dos `planos` da página: 422 `INSCRICAO_INVALIDA` no campo, senão). Vale mais que o texto de "Outro". */
  planoComercialId?: string | null;
  /** Texto de "Outro" da página completa (até 120; com `planoComercialId` a API o descarta; 422 `INSCRICAO_INVALIDA` no campo acima do limite). */
  planoOutroTexto?: string | null;
}

/** `GET /inscricoes/configuracao` (= `GET /questionarios/{id}/link` do formulário padrão; 404 se não há padrão). */
export interface ConfiguracaoInscricao {
  aberta: boolean;
  /** Nulos até o link ser aberto pela primeira vez. */
  codigo: string | null;
  link: string | null;
  responsavelId: string | null;
  texto: string | null;
  /** Campos fixos escondidos da página. */
  camposOcultos: CampoDaInscricao[];
  /** `linkVersao` do questionário (começa em 0): vai de volta em toda escrita; diferente = 409 `CONFLITO_EDICAO`. */
  versao: number;
  /** Opção do link: o preço dos planos aparece nos cartões da página (padrão desligada; ausente = desligada). */
  mostrarPrecoDosPlanos?: boolean;
  /** Opção do link: a página pergunta o plano (padrão ligada; ausente = ligada). Só vale com `perguntarPlano`: o preço. */
  perguntarPlano?: boolean;
}

export interface ConfiguracaoInscricaoRequest {
  aberta: boolean;
  responsavelId: string | null;
  texto: string | null;
  versao: number;
  /** Ausente = a API mantém o gravado. */
  mostrarPrecoDosPlanos?: boolean;
  /** Ausente (ou nulo) = a API mantém o gravado. */
  perguntarPlano?: boolean | null;
}

/** `GET /inscricoes/links`: todos os links públicos de inscrição (o padrão e os extras, como a Ficha rápida). */
export interface LinkDeInscricao {
  id: string;
  nome: string;
  padrao: boolean;
  aberta: boolean;
  codigo: string | null;
  link: string | null;
  responsavelId: string | null;
  proximoQuestionarioId?: string | null;
  texto: string | null;
  camposOcultos: CampoDaInscricao[];
  versao: number | null;
  /** Ausente = ligada. */
  perguntarPlano?: boolean;
  mostrarPrecoDosPlanos?: boolean;
}

/**
 * Só aviso: aluno com o mesmo e-mail (`alunoId` só para quem vê alunos), outras inscrições em atendimento e anteriores
 * (encerradas ou aceitas) com o mesmo e-mail ou WhatsApp. Nada é juntado sozinho.
 */
export interface DuplicidadeInscricao {
  alunoExistente: boolean;
  alunoId: string | null;
  outrasInscricoesAbertas: number;
  outrasInscricoesAnteriores: number;
}

/** Retorno marcado (próxima ação): data em Brasília (`AAAA-MM-DD`). */
export interface RetornoInscricao {
  id: string;
  descricao: string;
  data: string;
  responsavelId: string | null;
  responsavelNome: string | null;
  concluidoEm: string | null;
  concluidoPorNome: string | null;
  criadoEm: string;
  versao: number;
}

/** Próximo retorno pendente, para a linha e o cartão do Kanban. */
export interface ProximoRetorno {
  id: string;
  data: string;
  descricao: string;
  /** Data antes de hoje (Brasília). */
  atrasado: boolean;
}

/** Retorno pendente de uma inscrição em atendimento (lista "Retornos" da tela). */
export interface RetornoPendente extends RetornoInscricao {
  inscricaoId: string;
  inscricaoNome: string;
  situacao: SituacaoInscricao;
  atrasado: boolean;
}

export interface InscricaoResumo {
  id: string;
  nome: string;
  objetivo: string | null;
  whatsapp: string;
  email: string | null;
  situacao: SituacaoInscricao;
  pagamento: PagamentoInscricao;
  aceitaSemCobranca?: boolean;
  responsavelId: string | null;
  responsavelNome: string | null;
  /** Só com `ALUNO_LER`. */
  alunoId: string | null;
  /** Quando virou aluno; nulo fora de `ACEITA`. */
  aceitaEm: string | null;
  criadaEm: string;
  ultimaAtividadeEm: string;
  ciclo: number;
  origem: Origem | null;
  propostaPlanoNome: string | null;
  proximoRetorno: ProximoRetorno | null;
  indicadoPor?: string | null;
  versao: number;
  duplicidade: DuplicidadeInscricao;
  /** Plano comercial que a pessoa escolheu na página; o nome vem resolvido (nulo se não escolheu ou o plano foi apagado). */
  planoComercialId: string | null;
  planoComercialNome: string | null;
  /** Texto de "Outro" que a pessoa escreveu na página completa (V116); nulo sem ele. */
  planoOutroTexto?: string | null;
  origemCadastro: OrigemCadastro;
  /** Há retorno pendente de hoje em diante (com ele a inscrição não está esfriando). */
  temRetornoEmDia: boolean;
  /** A resposta da inscrição; na aceita, a da ficha e, na falta, a resposta (sem `ALUNO_LER`, nula). */
  profissao?: string | null;
  /** "Não respondeu" seguidos desde a última resposta, no ciclo atual. */
  tentativasSemResposta: number;
  /** Respostas às perguntas em destaque, na ordem escolhida (quem não respondeu não vem; aceita sem `ALUNO_SENSIVEL_LER`, vazio). */
  destaques: RespostaDestaque[];
  /** Só nas aceitas e com `ALUNO_LER`. */
  primeirosPassos: PrimeirosPassos | null;
  /** Desistente com data combinada para tentar de novo (`AAAA-MM-DD`). */
  chamarDeNovoEm: string | null;
}

/** Resposta a uma pergunta em destaque, com os textos da versão respondida. */
export interface RespostaDestaque {
  perguntaId: string;
  pergunta: string;
  valor: string;
  texto: string;
}

/** Os primeiros passos de quem foi aceito, na ordem; passo que não se aplica não vem. */
export type PassoDoAluno = 'ENTROU_NO_APP' | 'ANAMNESE_RESPONDIDA' | 'TREINO_PUBLICADO' | 'PRIMEIRO_TREINO';
export interface PrimeirosPassos {
  passos: { passo: PassoDoAluno; feito: boolean }[];
  /** O próximo que falta; nulo = tudo pronto. */
  proximo: PassoDoAluno | null;
}

/** Pergunta que pode virar destaque (escolha única ou sim/não). Rótulo e tipo nulos: saiu do formulário e ninguém respondeu. */
export interface PerguntaDeDestaque {
  perguntaId: string;
  rotulo: string | null;
  tipo: 'ESCOLHA_UNICA' | 'SIM_NAO' | null;
  opcoes: { valor: string; rotulo: string }[];
  /** Ainda está num formulário publicado. */
  noFormulario: boolean;
}

/** `GET/PUT /inscricoes/destaques`: as escolhidas (até 3, na ordem) e todas as que dá para escolher. */
export interface Destaques {
  escolhidas: PerguntaDeDestaque[];
  disponiveis: PerguntaDeDestaque[];
}

export type MotivoParaFazer = 'PAGOU_FALTA_APROVAR' | 'RETORNO_ATRASADO' | 'NOVA_SEM_CONTATO' | 'RETORNO_HOJE' | 'CHAMAR_DE_NOVO' | 'PARADA_SEM_RETORNO';
export type AcaoParaFazer = 'APROVAR' | 'ABRIR_WHATSAPP' | 'MARCAR_RETORNO' | 'REABRIR_E_CHAMAR';

/** Uma pessoa da fila "Para fazer agora", pelo motivo mais urgente. */
export interface ItemParaFazer {
  inscricaoId: string;
  nome: string;
  whatsapp: string;
  situacao: SituacaoInscricao;
  versao: number;
  motivo: MotivoParaFazer;
  acao: AcaoParaFazer;
  ultimaAtividadeEm: string;
  /** Os três do retorno só nos motivos de retorno. */
  retornoId: string | null;
  retornoData: string | null;
  retornoDescricao: string | null;
  responsavelId: string | null;
  responsavelNome: string | null;
  /** Os dois só em `CHAMAR_DE_NOVO`. */
  motivoEncerramento: MotivoEncerramento | null;
  chamarDeNovoEm: string | null;
}

export interface ParaFazer {
  itens: ItemParaFazer[];
  total: number;
}

export type CanalDoContato = 'WHATSAPP' | 'LIGACAO' | 'PRESENCIAL';
export type ResultadoDoContato = 'RESPONDEU' | 'NAO_RESPONDEU';

/** "Como foi?": `pedidoId` nasce com a pergunta e vai de novo no reenvio (não duplica a tentativa). */
export interface ContatoRequest {
  pedidoId: string;
  canal: CanalDoContato;
  resultado: ResultadoDoContato;
}

export interface PaginaInscricoes {
  itens: InscricaoResumo[];
  total: number;
}

/** Filtros da lista e do Kanban (os mesmos nos dois). */
export interface FiltroDaFila {
  situacao: FiltroInscricoes;
  meus: boolean;
  /** Nome, e-mail ou WhatsApp (4 dígitos ou mais). */
  busca?: string;
  /** Ids de membros e/ou `nenhum` (sem responsável). Nunca junto de `meus` (a API recusa). */
  responsavel?: readonly string[];
  /** Origens e/ou `NAO_INFORMADA`. */
  origem?: readonly (Origem | 'NAO_INFORMADA')[];
  /** Entrada (`AAAA-MM-DD`, Brasília, cada ponta opcional). */
  de?: string;
  ate?: string;
  /** Última atividade (`AAAA-MM-DD`, Brasília, cada ponta opcional). */
  atividadeDe?: string;
  atividadeAte?: string;
  /** Sem nenhum retorno pendente. */
  semRetorno?: boolean;
  /** Etapa aberta sem atividade (regra de `seloEsfriando`). */
  esfriando?: boolean;
  /** Profissões (várias = qualquer uma; acento e caixa não contam) e/ou `NAO_INFORMADA`. */
  profissao?: readonly string[];
  /** `perguntaId:valor` das perguntas em destaque (`SEM_RESPOSTA` = não respondeu): OU na mesma pergunta, E entre elas. */
  destaque?: readonly string[];
  /** Só aceitas com algum primeiro passo faltando. */
  passoPendente?: boolean;
  /** Só da lista; ausente = `FILA`. */
  ordem?: OrdemDaFila;
  pagina: number;
  tamanho?: number;
}

/** Contagens no escopo dos filtros (sem a situação): cada etapa, as abertas e os retornos pendentes. */
export interface ContagensInscricoes {
  porSituacao: Record<SituacaoInscricao, number>;
  abertas: number;
  /** Recusadas e desistentes. */
  encerradas: number;
  todas: number;
  retornosAtrasados: number;
  retornosHoje: number;
  /** Soma das propostas com valor em cada situação, em centavos. */
  /** Nulo com a trava "só os próprios alunos" (soma a fila inteira). */
  valorPropostasPorSituacao: Record<SituacaoInscricao, number> | null;
}

/** Ordem da lista: mais novas, há mais tempo sem atividade, entrada ou próximo retorno. */
export type OrdemDaFila = 'FILA' | 'SEM_ATIVIDADE' | 'ENTRADA' | 'RETORNO';

export interface NotaInscricao {
  id: string;
  texto: string;
  autorId: string | null;
  autorNome: string | null;
  criadaEm: string;
}

export type TipoEventoInscricao =
  | 'CRIADA'
  | 'ETAPA'
  | 'RESPONSAVEL'
  | 'PAGAMENTO'
  | 'ENCERRADA'
  | 'REABERTA'
  | 'ACEITA'
  | 'PROPOSTA'
  | 'MENSAGEM_PREPARADA'
  | 'RETORNO_MARCADO'
  | 'RETORNO_ALTERADO'
  | 'RETORNO_CONCLUIDO'
  | 'CONTATO'
  | 'RELACIONADA'
  | 'RELACAO_DESFEITA'
  | 'ORIGEM'
  | 'COBRANCA_ONLINE_GERADA'
  | 'COBRANCA_ONLINE_CANCELADA'
  | 'PAGAMENTO_ONLINE_CONFIRMADO';

/**
 * Evento do histórico: quem, quando e o que mudou. `de`/`para` são códigos (situação, pagamento, origem); `motivo` só no
 * encerramento; `detalhe` é texto curto da equipe (motivo da reabertura, detalhe do encerramento) ou um resumo fixo da
 * API (proposta, retorno, nome do modelo de mensagem). Nunca o texto da mensagem.
 */
export interface EventoInscricao {
  id: string;
  tipo: TipoEventoInscricao;
  ciclo: number;
  de: string | null;
  para: string | null;
  motivo: MotivoEncerramento | null;
  detalhe: string | null;
  autorNome: string | null;
  criadoEm: string;
}

/** Proposta negociada: cópia dos termos (mudar o plano no Financeiro não muda a proposta). Valores em centavos. */
export interface PropostaInscricao {
  planoId: string | null;
  planoNome: string | null;
  modalidade: Modalidade | null;
  periodicidade: Periodicidade | null;
  valorReferenciaCentavos: number | null;
  valorCentavos: number | null;
  condicoes: string | null;
  atualizadaEm: string | null;
  atualizadaPorNome: string | null;
}

export interface PropostaRequest {
  /** Plano do Financeiro (só com ele ligado): a API copia nome, periodicidade e valor de referência dele. */
  planoId: string | null;
  planoNome: string | null;
  modalidade: Modalidade | null;
  periodicidade: Periodicidade | null;
  valorReferenciaCentavos: number | null;
  valorCentavos: number | null;
  condicoes: string | null;
  versao: number;
}

/** Plano do Financeiro oferecido como referência na proposta (lista vazia com o Financeiro desligado). */
export interface PlanoDeReferencia {
  id: string;
  nome: string;
  valorCentavos: number;
  periodicidade: Periodicidade;
}

/** Link de pagamento antes do aceite. `urlPagamento` só com ele aberto; `pagaEm` é o dia (`AAAA-MM-DD`). */
export interface CobrancaOnline {
  id: string;
  provedor: ProvedorDoLink;
  urlPagamento: string | null;
  valorCentavos: number;
  situacao: 'ABERTA' | 'PAGA' | 'CANCELADA' | 'EXPIRADA';
  pagaEm: string | null;
  /** Há pagamento desta pessoa esperando conferência no Financeiro. */
  paraConferir: boolean;
}

export interface GerarCobrancaOnlineRequest {
  versao: number;
  provedor: ProvedorDoLink | undefined;
  /** Só no Overtraining Pay: vai ao provedor e não fica guardado. */
  cpfPagador: string | null;
}

export interface InscricaoDetalhe {
  id: string;
  nome: string;
  whatsapp: string;
  email: string | null;
/** Só o usuário (sem @), já normalizado pela API; entra nas redes do aluno ao aceitar a inscrição. `null` = não informou. */
  instagram: string | null;
  objetivo: string | null;
  observacao: string | null;
  sexo?: string | null;
  interesse: Interesse | null;
  indicadoPor?: string | null;
  /** Nome do aluno que indicou (com `ALUNO_LER`), "Um aluno" sem ela; nulo sem indicação. */
  indicadoPorAluno?: string | null;
  modalidadeDesejada: ModalidadeDesejada | null;
  previsaoInicio: PrevisaoInicio | null;
  origemInformada: OrigemInformada | null;
  origemLink: string | null;
  origem: Origem | null;
  cienciaEm: string | null;
  cienciaTexto: string | null;
  situacao: SituacaoInscricao;
  ciclo: number;
  motivoEncerramento: MotivoEncerramento | null;
  motivoDetalhe: string | null;
  encerradaEm: string | null;
  encerradaPorNome: string | null;
  pagamento: PagamentoInscricao;
  pagamentoConfirmadoPorNome: string | null;
  pagamentoConfirmadoEm: string | null;
  aceitaSemCobranca?: boolean;
  /** Oferta do link por onde entrou; nulo sem oferta. */
  oferta?: {
    categoria: string | null; diasDeTeste: number | null; planoComercialId: string | null;
    anamneseQuestionarioId: string | null; modeloNome: string | null; publicarModelo: boolean;
  } | null;
  responsavelId: string | null;
  responsavelNome: string | null;
  alunoId: string | null;
  aceitaEm: string | null;
  /** Inscrição anterior que a equipe confirmou ser da mesma pessoa. */
  relacionadaA: { id: string; nome: string; situacao: SituacaoInscricao; criadaEm: string } | null;
  proposta: PropostaInscricao;
  /** Plano comercial que a pessoa escolheu na página (pré-seleciona o "Plano do Financeiro" da proposta). */
  planoComercialId: string | null;
  planoComercialNome: string | null;
  /** Texto de "Outro" que a pessoa escreveu na página completa (V116); nulo sem ele. */
  planoOutroTexto?: string | null;
  /**
   * Campos fixos que o formulário desta inscrição não perguntava (a ficha rápida esconde seis); a ficha do treinador não os
   * mostra. Ausente (API antiga) ou vazio = o formulário perguntou tudo.
   */
  camposOcultos?: CampoDaInscricao[];
  origemCadastro: OrigemCadastro;
  /** Quem cadastrou à mão; nulo nas do link (ou se a pessoa saiu da equipe). */
  criadaPorNome: string | null;
  criadaEm: string;
  atualizadaEm: string;
  ultimaAtividadeEm: string;
  versao: number;
  duplicidade: DuplicidadeInscricao;
  notas: NotaInscricao[];
  retornos: RetornoInscricao[];
  eventos: EventoInscricao[];
  /**
   * Respostas às perguntas do treinador, com a versão respondida (`modelo`). Nulo sem respostas ou, na inscrição aceita,
   * para quem não lê dado sensível do aluno.
   */
  respostas: RespostasDaInscricao | null;
  /** O link de pagamento mais recente; `null` se nunca houve. */
  cobrancaOnline: CobrancaOnline | null;
  /** Por onde dá para gerar um link agora, o preferido primeiro; vazio = não dá (sem recebimento online, permissão ou já resolvida). */
  provedoresDoLink: ProvedorDoLink[];
  /** Como na lista (`InscricaoResumo.profissao`). */
  profissao?: string | null;
  /** Os três como na lista. */
  tentativasSemResposta: number;
  destaques: RespostaDestaque[];
  chamarDeNovoEm: string | null;
}

export interface RespostasDaInscricao {
  questionarioVersaoId: string;
  questionarioVersaoNumero: number;
  modelo: ConteudoQuestionario;
  respostas: RespostasAtualizacao;
}

export interface AlterarInscricaoRequest {
  /** Só uma etapa aberta (ou a situação atual, se encerrada ou aceita). */
  situacao: SituacaoInscricao;
  pagamento: PagamentoInscricao;
  responsavelId: string | null;
  versao: number;
}

/** `POST /inscricoes`: cadastro à mão. Só nome e WhatsApp são obrigatórios. */
export interface CriarInscricaoManualRequest {
  /** UUID que nasce ao abrir a folha: tentar de novo não duplica (200 com a mesma inscrição). */
  pedidoId: string;
  nome: string;
  whatsapp: string;
  email: string | null;
  instagram: string | null;
  origem: Origem | null;
  /** Nulo = quem cadastra. */
  responsavelId: string | null;
  situacaoInicial: 'NOVA' | 'EM_CONTATO';
  objetivo: string | null;
  notaInicial: string | null;
}

export interface EncerrarRequest {
  situacao: Encerramento;
  motivo: MotivoEncerramento;
  detalhe: string | null;
  versao: number;
  /** Obrigatório (true) quando a pessoa já pagou online; sem ele, 409 `PAGAMENTO_ONLINE_RECEBIDO`. */
  cienteDoPagamento?: boolean;
  /** Só em `DESISTIU`, de amanhã até hoje + 179 dias (422 `INSCRICAO_INVALIDA` no campo). */
  chamarDeNovoEm?: string | null;
}

export interface RetornoRequest {
  descricao: string;
  data: string;
  responsavelId: string | null;
}

/** Inscrição com o mesmo e-mail ou WhatsApp (outra pessoa pode compartilhar o contato: é só possível). */
export interface InscricaoSemelhante {
  id: string;
  nome: string;
  situacao: SituacaoInscricao;
  criadaEm: string;
  coincide: ('EMAIL' | 'WHATSAPP')[];
  /** Esta inscrição já está relacionada a ela (confirmado pela equipe). */
  relacionada: boolean;
}

export interface Semelhantes {
  inscricoes: InscricaoSemelhante[];
  /** Aluno com o mesmo e-mail (id só para quem vê alunos). */
  aluno: { id: string | null; nome: string | null } | null;
}

/** O app só prepara a mensagem: copiar ou abrir o WhatsApp não quer dizer que foi enviada. */
export type AcaoDaMensagem = 'COPIADA' | 'WHATSAPP_ABERTO';

/** Indicadores do período (Brasília). `null` = sem dado, nunca zero inventado. */
export interface IndicadoresInscricoes {
  de: string;
  ate: string;
  /** Inscrições criadas no período (as recusadas e desistentes antigas saem pela retenção de 180 dias). */
  entradas: number;
  /** Pessoas diferentes entre as entradas (pelo WhatsApp). */
  pessoas: number;
  aceites: number;
  recusadas: number;
  desistencias: number;
  reaberturas: number;
  /** Inscrições em atendimento com pagamento aguardando confirmação. */
  aguardandoPagamento?: number;
  /** Inscrições no período com pagamento confirmado manualmente. */
  pagaram?: number;
  /** Inscrições aceitas sem cobrança (cortesia) no período. */
  cortesias?: number;
  /** Das entradas do período, quantas já viraram aluno. */
  aceitesDasEntradas: number;
  /** aceitesDasEntradas ÷ entradas, de 0 a 1; nulo sem entradas. */
  conversao: number | null;
  /** Dias da entrada ao aceite, dos aceites do período; nulos sem aceite. */
  diasAteAceite: { mediana: number | null; media: number | null };
  porMotivo: { motivo: MotivoEncerramento | null; quantidade: number }[];
  porOrigem: { origem: Origem | null; entradas: number; aceites: number }[];
  /** Horas da entrada ao primeiro contato registrado (primeiro ciclo), das entradas do período; nulas sem registro. */
  horasAtePrimeiroContato: { mediana: number | null; media: number | null };
  /** Situação atual das entradas do período. */
  funil: { novas: number; emContato: number; emNegociacao: number; aceitas: number; recusadas: number; desistencias: number };
  porOrigemCadastro: { origemCadastro: OrigemCadastro; entradas: number; aceites: number }[];
  /** Entradas do período pelo responsável atual (`responsavelId` nulo = sem responsável). */
  porResponsavel: { responsavelId: string | null; responsavelNome: string | null; entradas: number; aceites: number; conversao: number }[];
  /** Valor proposto em aberto hoje e aceito no período; centavos nulos sem proposta com valor. */
  propostas: { abertasCentavos: number | null; abertasQuantidade: number; aceitasCentavos: number | null; aceitasQuantidade: number };
  /** Contatos registrados no período e os respondidos; `taxa` de 0 a 1, nula sem registro. */
  contatos: { registrados: number; respondidos: number; taxa: number | null };
  /** Entradas do período por resposta das perguntas em destaque; vazio sem destaque ou sem `ALUNO_SENSIVEL_LER`. */
  porResposta: { perguntaId: string; pergunta: string; opcoes: { valor: string; rotulo: string; entradas: number; aceites: number; conversao: number | null }[] }[];
}

export interface AceiteInscricao {
  id: string;
  alunoId: string;
  convite: ConviteGerado | null;
  /** Anamnese enviada junto com o aceite; `null` quando nenhuma foi enviada. */
  anamneseId: string | null;
  aceitaSemCobranca?: boolean;
  /** Plano comercial que a pessoa escolheu na página (nome resolvido na hora; nulo se não escolheu). */
  planoComercialId?: string | null;
  planoComercialNome?: string | null;
}

/**
 * Aprovar em 1 passo (`POST /inscricoes/{id}/aprovar`): cria aluno com acesso por e-mail, contratação/cobrança (opcional) e
 * a anamnese com link, numa transação. `PAGO_AGORA` exige `FINANCEIRO_ALTERAR`; `CORTESIA` aceita sem cobrança.
 */
export type ModoFinanceiroDaAprovacao = 'PAGO_AGORA' | 'COBRAR_DEPOIS' | 'CORTESIA' | 'TESTE';

export interface AprovarInscricaoRequest {
  /** `versao` lida da inscrição (409 `CONFLITO_EDICAO` se mudou). */
  versao: number;
  /** E-mail de acesso, se a inscrição veio sem (ou para corrigir); nulo = o da inscrição. */
  email?: string | null;
  modoFinanceiro: ModoFinanceiroDaAprovacao;
  planoComercialId?: string | null;
  /** Valor diferente do plano exige `motivoValor`; sem valor, vale o do plano. Centavos inteiros. */
  valorCentavos?: number | null;
  motivoValor?: string | null;
  /** Anamnese a atribuir já com link; nulo = não enviar. */
  anamneseQuestionarioId?: string | null;
  /** Só em `TESTE`; sem ele vale o da oferta. */
  diasDeTeste?: number | null;
  /** `false` deixa o treino da oferta pendente (quem não altera treino). */
  entregarTreino?: boolean | null;
}

/** Resposta da aprovação (`no-store`). `anamneseLink` e `conviteContingencia` só para a tela; nunca em log. */
export interface AprovacaoResponse {
  inscricaoId: string;
  alunoId: string;
  /** WhatsApp da inscrição, copiado ao aluno; base do botão "Enviar boas-vindas no WhatsApp". */
  whatsapp: string | null;
  /** E-mail de acesso liberado; nulo = o acesso não foi liberado. */
  emailDeAcesso: string | null;
  acessoLiberado: boolean;
  /** Veio e-mail mas ele já é de outra conta: o aluno foi salvo sem acesso. */
  emailEmUso: boolean;
  contratacaoId: string | null;
  anamneseId: string | null;
  anamneseLink: string | null;
  /** O acesso não foi liberado: a equipe usa o convite ou a senha provisória no menu ⋯ do cartão de acesso. */
  conviteContingencia: boolean;
  /** Treino da oferta: publicado, em rascunho ou pendente (não entregue); nulo sem modelo. */
  treino?: 'PUBLICADO' | 'RASCUNHO' | 'PENDENTE' | null;
  /** Último dia do teste. */
  acessoAte?: string | null;
}
