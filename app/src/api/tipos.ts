/**
 * Tipos dos contratos da API (espelho dos records Java). Mudou um DTO na API, muda aqui junto.
 */

import type { OpcoesPdf } from '../dominio/configuracaoPdf';
import type { EstiloDoPost } from './posts';
import type { ModoDoEditor } from '../dominio/preferencias';
import type { CargaExtra } from '../dominio/unidadeDeCarga';
import type { MontagemDoAparelho } from '../dominio/aparelho';

export type Papel ='TREINADOR' | 'ALUNO';
export type Fonte = 'PADRAO' | 'METAL' | 'ESPORTIVA' | 'CONDENSADA' | 'BLOCO' | 'IMPACTO' | 'VELOCIDADE' | 'TECNICA' | 'MILITAR' | 'GOTICA'
  | 'PINCEL' | 'UNIVERSITARIA' | 'ELEGANTE' | 'ARREDONDADA' | 'FUTURISTA' | 'QUADRINHOS';
/** Paletas da marca (`temaPadrao` da consultoria); cada uma tem modo fixo em `tema/tokens.PALETAS`. */
export type Tema = 'ESCURO' | 'MEIA_NOITE' | 'AMEIXA' | 'OCEANO' | 'CLARO' | 'AREIA' | 'LAVANDA' | 'CEU' | 'ROSA';

export interface Marca {
  id: string;
  nome: string;
  corPrimaria: string;
  fonteTitulo: Fonte;
  temaPadrao: Tema;
  /** Relativo à API (o app junta com a URL base). */
  logoUrl: string | null;
  /** A segunda logo, para fundo escuro; nula ou ausente sem ela. */
  logoEscuraUrl?: string | null;
  /** Modelo dos PDFs da consultoria (`ModeloPdf`); ausente ou desconhecido = `CLASSICO`. */
  temaPdf?: string | null;
  /** Sobrescritas do modelo dos PDFs (`dominio/configuracaoPdf`); nulo ou ausente = as do modelo. */
  opcoesPdf?: OpcoesPdf | null;
  /** "via Overtraining" nos cartões de compartilhar (D8); ausente (pacote salvo antes do campo) = `true`, ver `dominio/viaOvertraining`. */
  mostrarViaOvertraining?: boolean;
  /** Estilo em que os posts novos começam ("Usar este estilo em tudo"); ausente = `MINIMALISTA`. */
  estiloDosPosts?: EstiloDoPost;
}

export interface UsuarioResumo {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  telefone?: string | null;
}

export interface LoginResponse {
  accessToken: string;
  expiresIn: number;
  /** Só no cliente nativo; a web recebe cookie HttpOnly. */
  refreshToken?: string;
  usuario: UsuarioResumo;
  marca: Marca;
}

/** Uma conta da escolha "Entrar como". `consultoriaLogoUrl` é relativo à API (como `Marca.logoUrl`); nulo sem logo. */
export interface ContaDaEscolha { usuarioId: string; papel: Papel; consultoriaNome: string; consultoriaLogoUrl: string | null }
/**
 * A senha (ou o código do e-mail) bateu em mais de uma conta do mesmo e-mail (uma por consultoria): sem sessão. `token` vale
 * 5 minutos e abre uma sessão só, por `POST /auth/login/escolher`; só fica na memória da tela.
 */
export interface EscolhaDeConta { token: string; contas: ContaDaEscolha[] }
/** `POST /auth/login` e `POST /auth/otp/verificar`: a sessão de uma conta ou a escolha entre várias. */
export type RespostaDeEntrada = LoginResponse | { escolha: EscolhaDeConta };

/** Verificação em duas etapas do treinador (`/eu/mfa`). */
export interface MfaStatus { ativo: boolean; configurado: boolean; codigosRestantes: number }
/** O segredo e o link aparecem uma vez: QR code, texto para copiar e link `otpauth://` para abrir no mesmo aparelho. */
export interface MfaPreparacao { segredo: string; expiraEm: string; otpauthUri: string }
export interface MfaAtivacao { codigosDeRecuperacao: string[]; sessao: LoginResponse }

export interface PerfilDaEquipe { id:string; nome:string; acessoTotal:boolean; soAlunosProprios?:boolean }

/** O que entra nos totais de volume e séries do treino (consultoria inteira). */
export type TotaisContam = 'TODAS' | 'SO_TRABALHO';

export interface EuResponse {
  /** Só na sessão de suporte da Central (acesso do Administrador, 30 min, sem renovação): quem é o operador e até quando vale. */
  suporte?: { operadorNome: string; expiraEm: string };
  /**
   * Só quando a consultoria está bloqueada e a pessoa entra apenas para assinar (hoje `TESTE_ENCERRADO`, o Administrador); some fora
   * disso. `testeJaUsado`: a Central disse que o e-mail já tinha usado o teste grátis (o teste nasceu encerrado).
   */
  bloqueio?: { motivo: string; testeJaUsado: boolean };
  /** O usuário tem senha definida; falso = só entra por código (aluno criado pelo acesso por e-mail). Ausente = tem senha. */
  temSenha?: boolean;
  perfil?: PerfilDaEquipe;
  permissoes?: string[];
  /** Funcionalidades ligadas no plano da consultoria (`MOBILIDADE`, `PDF`, `EQUIPE`); ausente = tudo liberado. */
  funcionalidadesDoPlano?: string[];
  /** Módulo de pagamentos do aluno ao treinador ligado para a consultoria; falso ou ausente = o app esconde tudo dele. */
  pagamentosHabilitados?: boolean;
  /** Módulo de pagamentos E a InfinitePay ligados na consultoria; falso ou ausente = o app esconde o recebimento online. */
  recebimentoOnlineHabilitado?: boolean;
  /** Módulo de pagamentos E o Overtraining Pay (Asaas) ligados na plataforma; falso ou ausente = o app esconde a homologação e o checkout no aplicativo. */
  overtrainingPayHabilitado?: boolean;
  /** Kiwify automática ligada na plataforma (`TREINOS_PAGAMENTOS_KIWIFY_HABILITADO`); falso ou ausente = o app esconde tudo dela. */
  kiwifyHabilitada?: boolean;
  /** Chaves da plataforma: o "Pagar" aparece no iOS / no Android só com a respectiva ligada (a web sempre tem). Ausente = desligada. */
  pagarNoIos?: boolean;
  pagarNoAndroid?: boolean;
  /** Acompanhamento do ciclo menstrual ligado na plataforma; falso ou ausente = o app esconde tudo dele e não o consulta. */
  cicloHabilitado?: boolean;
  /** "Concluir treino" (retorno ao aluno) ligado na plataforma; falso ou ausente = o app esconde tudo e não consulta nem envia. */
  retornoHabilitado?: boolean;
  /** Vitrine da consultoria (itens do treinador para os alunos) ligada na plataforma; falso ou ausente = o app esconde tudo e não consulta. */
  vitrineHabilitada?: boolean;
  /** Página pública da loja ligada (efetiva: vitrine E loja ligadas); falso ou ausente = o app esconde a configuração da página e o interruptor do item. */
  lojaHabilitada?: boolean;
  /** Lista pública de consultorias ligada (efetiva: vitrine E loja E marketplace); falso ou ausente = o app esconde o interruptor da consultoria, a escolha por item e a entrada pública `/profissionais`. */
  marketplaceHabilitado?: boolean;
  /** Aviso no celular por push do Expo ligado na plataforma; falso ou ausente = o app não oferece o interruptor. */
  pushHabilitado?: boolean;
  /** Escolha de kg ou lb para ver e digitar a carga ligada na plataforma; falso ou ausente = o app esconde a escolha e usa kg. */
  unidadeDeCargaHabilitada?: boolean;
  /** Migração assistida (diagnóstico do arquivo antes de importar) ligada na plataforma; falso ou ausente = o app esconde tudo. */
  migracaoAssistidaHabilitada?: boolean;
  /** Avisos pelo WhatsApp oficial da Meta ligados na plataforma; falso ou ausente = o app esconde tudo. */
  whatsappHabilitado?: boolean;
  /** Conversas pelo WhatsApp dentro do app; desligadas, nada delas aparece. */
  whatsappConversasHabilitado?: boolean;
  /** Sincronização com o Google Agenda ligada na plataforma (só equipe); falso ou ausente = o app esconde tudo. */
  googleAgendaHabilitado?: boolean;
  /** Domínio de e-mail próprio da consultoria ligado na plataforma; falso ou ausente = o app esconde tudo. */
  emailDominioProprioHabilitado?: boolean;
  /** Contrato digital ligado na plataforma; falso ou ausente = o app esconde tudo e não consulta. */
  contratosHabilitados?: boolean;
  /** Regras de atenção do treinador ligadas na plataforma (`TREINOS_REGRAS_ATENCAO_HABILITADO`); falso ou ausente = o app esconde tudo e não consulta. */
  regrasAtencaoHabilitada?: boolean;
  /** Assistente de IA do treinador ligado na plataforma (`TREINOS_AGENTE_HABILITADO`); falso ou ausente = o app esconde tudo e não consulta. */
  agenteHabilitado?: boolean;
  /** Cardio intervalado novo liberado (`TREINOS_CARDIO_INTERVALADO_HABILITADO`, D16); falso ou ausente = o editor só oferece o contínuo. */
  cardioIntervaladoHabilitado?: boolean;
  /** Importação assistida aceita JPG/PNG e manda o PDF sem texto inteiro ao provedor de IA (4.2); falso ou ausente = só PDF, DOCX, XLSX, CSV e texto. */
  importacaoPorImagemHabilitada?: boolean;
  /** Teste grátis em curso (situação TRIAL da consultoria): logo, importação assistida e IA ficam para depois da assinatura (403 `RECURSO_FORA_DO_TESTE`). Ausente = não está em teste. */
  emTeste?: boolean;
  prazoTeste?: { terminaEm: string; servidorEm: string };
  /** Só para o treinador com CONTA_LER quando a consultoria entrou em teste antes do cadastro com dados de cobrança obrigatórios (V159). */
  dadosCobrancaPendentes?: boolean;
  /** Só do aluno: WhatsApp da consultoria em dígitos (DDD + número, sem 55); ausente = sem número, sem "Falar com o treinador". */
  whatsappDaConsultoria?: string;
  /** Só do aluno: e-mail de contato da consultoria, para quando não há WhatsApp (ex.: tela de acesso pausado). Nulo ou ausente = sem e-mail. */
  emailDaConsultoria?: string | null;
  /** Só do aluno: links das redes da consultoria que estão preenchidas (a API só manda as preenchidas); ausente = nenhuma. */
  redesSociaisDaConsultoria?: Partial<Record<RedeDaConsultoria, string>>;
  /** Só do aluno, sempre presente na API: o que entra nos totais de volume e séries. Ausente = perfil antigo salvo no aparelho (vale TODAS). */
  totaisContam?: TotaisContam;
  /** Só do aluno: pode trocar o exercício do dia por qualquer um da biblioteca da consultoria (V131). Ausente = ligada (padrão). */
  alunoTrocaLivre?: boolean;
  /** Só do aluno: o padrão da consultoria para "Anotar aquecimento e feeder". Ausente = desligado. */
  alunosAnotamAquecimento?: boolean;
  /** Só do treinador: modo do editor de treino da conta. A API omite a chave quando é nula: ausente = segue o padrão da consultoria. */
  modoDoEditor?: ModoDoEditor | null;
  usuario: UsuarioResumo;
  marca: Marca;
  /**
   * `acessoDesativadoMotivo` (só `ATRASO` chega aqui: o MANUAL nem entra): pausado pelo treinador por atraso, o app mostra só a tela das cobranças.
   * `contratoPendenteVencido`: há contrato pendente com o prazo vencido (D5; as outras rotas dão 403 `CONTRATO_PENDENTE`); com a chave desligada, `false`.
   */
  aluno?: {
    id: string; nome: string; sexo?: string | null; acessoDesativadoMotivo?: 'ATRASO' | null; contratoPendenteVencido?: boolean;
    /** Prazo de acesso que vale (teste ou liberação por fora), último dia inclusivo; nulo = sem prazo. */
    acessoAte?: string | null; acessoOrigem?: OrigemDoPrazo | null;
  };
  termosPendentes: boolean;
  termosVersao: string;
}

export interface DocumentoDeTermos {
  id: 'TERMO_USO' | 'AVISO_PRIVACIDADE';
  titulo: string;
  texto: string;
}

/** Termo de uso e aviso de privacidade vigentes; `rascunho` = ainda sem revisão do advogado. */
export interface TermosVigentes {
  versao: string;
  rascunho: boolean;
  aceito: boolean;
  /** Instante do aceite da versão vigente por este usuário (nulo = ainda não aceitou). */
  aceitoEm?: string | null;
  /** Os dois documentos já vêm com o contato da consultoria montado (`ContatoDosTermos` na API) e sem as notas internas. */
  documentos: DocumentoDeTermos[];
  /** Notas para a revisão do advogado: só a equipe as recebe (o aluno, lista vazia); nunca estão no texto. */
  notasInternas?: NotaInternaDosTermos[];
}

export interface NotaInternaDosTermos {
  documentoId: DocumentoDeTermos['id'];
  documentoTitulo: string;
  texto: string;
}

/** `GET /publico/termos` (sem login): os mesmos documentos do `GET /termos` (com o contato genérico), sem o aceite. */
export type TermosPublicos = Omit<TermosVigentes, 'aceito' | 'aceitoEm' | 'notasInternas'>;

/**
 * `POST /publico/convites-equipe/consultar`: a marca da consultoria, o papel (nome do perfil), o e-mail convidado mascarado
 * ("m***@exemplo.com") e se o aceite pede o código de 6 dígitos do e-mail (o convite da Central não pede).
 */
export interface ConviteEquipePublico {
  consultoria: Marca;
  papel: string;
  emailMascarado: string;
  exigeCodigo: boolean;
}

export interface ConvitePublico {
  consultoria: Marca;
  primeiroNomeAluno: string;
}

/** `GET /publico/configuracao`: com `verificacaoHumana` ligada, entrar, cadastro e "esqueci a senha" pedem o `turnstileToken`. */
export interface ConfiguracaoPublica {
  verificacaoHumana: boolean;
  /** Chave pública do widget (vazia com a verificação desligada). */
  siteKey: string;
  /** Cadastro público de treinador aberto (só com o envio de e-mail de verdade ligado: a conta nasce na confirmação pelo link). */
  cadastroAberto: boolean;
  /** Prazo do link de confirmação do cadastro, em horas. */
  cadastroValidadeHoras?: number;
  /** E-mail de verdade ligado: `/aluno/entrar` oferece o código de 6 dígitos. Falso ou ausente = só senha e convite. */
  otpEmailDisponivel?: boolean;
  /** APK atual para oferecer no Android; ausente = sem APK, o aluno recebe o PWA. */
  androidApkUrl?: string;
}

/** `POST /auth/otp/solicitar` (202 só com o código enviado; 404, 429 e 503 explícitos, D19) e as rotas de código da conta (202 sempre). */
export interface PedidoAceito { aceito: boolean }
/** `POST /auth/otp/solicitar` (aluno). `turnstileToken` só com a verificação humana ligada. */
export interface SolicitarCodigoRequest { email: string; turnstileToken?: string }
/** `POST /auth/otp/verificar`: devolve a mesma `RespostaDeEntrada` do login (sessão ou escolha da conta). */
export interface EntrarComCodigoRequest { email: string; codigo: string }
/** `POST /eu/senha/criar` (aluno sem senha, confirmado pelo código enviado por `POST /eu/senha/codigo`): devolve sessão nova. */
export interface CriarSenhaRequest { codigo: string; senhaNova: string }
/**
 * `POST /aluno/conta/excluir`: com senha definida vale `senha` OU `codigoOtp` (pedido por `POST /aluno/conta/excluir/codigo`);
 * sem senha, só `codigoOtp`. `confirmacao` é a palavra EXCLUIR.
 */
export interface ExcluirContaRequest { senha?: string; codigoOtp?: string; confirmacao: string }
/** O que prova quem exclui: `{senha}` ou `{codigoOtp}` (sem a palavra de confirmação, que a tela junta). */
export type CredencialDaExclusao = Omit<ExcluirContaRequest, 'confirmacao'>;

// ---- Marca e configuração ----

/** Papel fixo de um tipo de série: decide a carga e o esforço padrão no editor e quem dá nome ao "% da WS". */
export type PapelDaSerie = 'AQUECIMENTO' | 'PREPARACAO' | 'TRABALHO' | 'POS_TRABALHO' | 'OUTRO';

export interface FaixaRepeticoes {
  min: number;
  max: number;
}

/** Uma série da regra de percentuais: "85" (`max` nulo) ou "85 a 90", sempre em % da série de trabalho. */
export interface FaixaPercentual {
  min: number;
  max: number | null;
}

/**
 * Tipo de série da metodologia: `codigo` estável (o que `Serie.tipo` grava; `[A-Z0-9_]`, até 30, único; gerado do nome
 * na criação e imutável), nome livre exibido, papel fixo e os padrões que o editor preenche ao criar a série ou trocar
 * o tipo (repetições, carga, esforço e, só em preparação, a regra de % por quantidade de
 * séries). A explicação é o que o aluno lê ao tocar no tipo. Espelho de `ConfiguracaoConsultoria.TipoDeSerie`.
 */
export type RegraDeProgressao = 'ATINGIR_TOPO' | 'ULTRAPASSAR_FAIXA' | 'SUPERAR_VOLUME';

export interface TipoDeSerie {
  codigo: string;
  nome: string;
  papel: PapelDaSerie;
  repeticoes: FaixaRepeticoes | null;
  cargaPadrao: Carga | null;
  esforcoPadrao: Esforco | null;
  /** Só `PREPARACAO`: chave = quantas séries ("1" a "10"); valor = a faixa de cada uma. */
  regraPercentuais: Record<string, FaixaPercentual[]> | null;
  explicacao: string | null;
  /** Opção antiga do tipo: lida sem erro, não decide mais nada (23/12; vale `alunosAnotamAquecimento` da consultoria). */
  somenteGuia?: boolean | null;
  /** Cor do tipo escolhida pelo treinador (`#RRGGBB`, um HEX só para todos os temas); nulo/ausente = a cor padrão do papel. */
  cor?: string | null;
}

/** Nome exibido, explicação e padrão (parcial) de uma técnica do catálogo. Descritiva leva `padrao` nulo. */
export interface TecnicaDaMetodologia {
  tipo: TipoDeTecnica;
  nome: string;
  explicacao: string | null;
  padrao: Tecnica | null;
}

/** Nome exibido e explicação de uma combinação de exercícios do catálogo (as sete de sempre; a metodologia escolhe quais usa). */
export interface CombinacaoDaMetodologia {
  tipo: TecnicaDeGrupo;
  nome: string;
  explicacao: string | null;
}

/** Metodologia da consultoria (receita `METODOLOGIA` e cópia em `ConteudoTreino.metodologia`). */
export interface Configuracao {
  /** 1 a 20 tipos; ao menos um `TRABALHO` (o primeiro dá nome ao "% da WS"). */
  tipos: TipoDeSerie[];
  /** De zero a dezessete técnicas do catálogo, sem repetir o tipo. */
  tecnicas: TecnicaDaMetodologia[];
  /** De zero a sete combinações do catálogo, sem repetir o tipo. */
  combinacoes: CombinacaoDaMetodologia[];
  arredondamentoKg: number;
  /** Ausente/nulo = ATINGIR_TOPO. */
  regraDeProgressao?: RegraDeProgressao | null;
  instrucoesTreino: string | null;
  rodapePdf: string | null;
}

/** Direção do peso que o treinador quer; o app só pinta a variação (`dominio/corDaVariacaoDoPeso`). */
export type MetaDoPeso = 'REDUZIR' | 'AUMENTAR' | 'SEM_META';

export interface ConsultoriaResponse {
  marca: Marca;
  versao: number;
  /** Totais de volume e séries: TODAS (padrão) ou SO_TRABALHO; PUT /consultoria/marca: ausente mantém, null volta a TODAS. */
  totaisContam?: TotaisContam;
  /** O aluno pode trocar o exercício do dia por qualquer um da biblioteca (padrão ligada); PUT /consultoria/marca: ausente mantém. */
  alunoTrocaLivre?: boolean;
  /** "Alunos anotam aquecimento e feeder" (padrão desligada); grava pelo PUT /consultoria/alunos-anotam-aquecimento. */
  alunosAnotamAquecimento?: boolean;
  /** Modo padrão do editor de treino para quem não escolheu o próprio; PUT /consultoria/marca: ausente ou nulo mantém. A API sempre manda; ausente (API antiga) = Avançado. */
  modoDoEditor?: ModoDoEditor;
  /** Ciclo de atualização padrão (1 a 365 dias): aluno sem valor próprio usa este; nulo = sem padrão. */
  diasAtualizacaoPadrao: number | null;
  /** A lista de atualizações que toda pasta nova recebe; PUT /consultoria/marca: ausente ou nulo mantém. Ausente na API antiga. */
  atualizacoesPadrao?: ItemDeAtualizacaoPadrao[];
  /** Meta do peso padrão dos alunos (nasce `REDUZIR`). */
  metaDoPeso: MetaDoPeso;
  /** Textos opcionais das fases do ciclo. Ausente ou campo vazio = a fase aparece só com o nome. */
  textosFasesCiclo?: TextosDasFases | null;
  /** Contato (bloco da Marca): WhatsApp `(45) 99999-8888`, nome do remetente e "responder para" dos e-mails; nulo = vazio. */
  whatsapp?: string | null;
  emailRemetenteNome?: string | null;
  emailResponderPara?: string | null;
  /** Redes sociais da consultoria (Configurações › Contato): links https já normalizados pela API; campo vazio = nulo. */
  redesSociais?: RedesSociaisDaConsultoria | null;
}

/**
 * Redes que a consultoria divulga ao aluno (26/11: + Facebook, LinkedIn e Telegram). A API aceita `@usuário` ou link e
 * devolve o link https normalizado. As do aluno são estas menos X e site (`dominio/redesSociais.REDES_SOCIAIS_DO_ALUNO`).
 */
export type RedeDaConsultoria = 'instagram' | 'tiktok' | 'youtube' | 'facebook' | 'linkedin' | 'telegram' | 'x' | 'site';
/** A API manda as oito; Facebook, LinkedIn e Telegram opcionais aqui só para não quebrar as fixtures antigas (leia com `?? null`). */
export type RedesSociaisDaConsultoria = Record<'instagram' | 'tiktok' | 'youtube' | 'x' | 'site', string | null>
  & Partial<Record<'facebook' | 'linkedin' | 'telegram', string | null>>;

export interface TextosDasFases {
  menstrual: string | null;
  folicular: string | null;
  ovulatoria: string | null;
  lutea: string | null;
}

export interface RegistroDeCicloApi {
  id: string;
  inicio: string;
  fim: string | null;
}

export interface DiaDeCicloApi {
  id: string;
  data: string;
  fluxo: string | null;
  colica: string | null;
  sintomas: string[];
  observacao: string | null;
  energia?: import('../dominio/cicloMenstrual').EnergiaDoDia | null;
  sono?: import('../dominio/cicloMenstrual').SonoDoDia | null;
  humor?: import('../dominio/cicloMenstrual').HumorDoDia | null;
}

export interface CicloDaAluna {
  disponivel: boolean;
  ativo?: boolean | null;
  consentimentoVersaoAtual?: number | null;
  duracaoHabitual?: number | null;
  mostrarFases?: boolean | null;
  registros?: RegistroDeCicloApi[] | null;
  dias?: DiaDeCicloApi[] | null;
  textosDasFases?: TextosDasFases | null;
  /** Do mais novo ao mais antigo; vazio = ela ainda não informou. */
  momentos?: MomentoDoCicloApi[] | null;
  /** O que o treinador vê hoje. */
  compartilhamento?: import('../dominio/cicloMenstrual').CompartilhamentoDoCiclo | null;
  /** Instante em que ela escolheu o nível; ausente para quem nunca escolheu. A equipe não recebe. */
  compartilhamentoEm?: string | null;
  /** A versão do texto que ela aceitou. */
  consentimentoVersao?: number | null;
  /** Ligada com um texto antigo: o app convida a revisar, sem desligar nada. */
  revisaoPendente?: boolean | null;
  /** Convite do Início (E3): nunca ligou e não tocou em "Agora não". */
  mostrarConvite?: boolean | null;
  /** Aviso de revisão no Início (E3), uma vez: sai com `dispensarConviteDoCiclo`. */
  avisoDeRevisaoNoInicio?: boolean | null;
}

export interface MomentoDoCicloApi {
  id: string;
  tipo: import('../dominio/cicloMenstrual').TipoDeMomento;
  inicio: string;
}

/**
 * O que a equipe lê: a API corta pelo nível que a aluna escolheu. "Nada" chega igual a quem não usa. `dias` e `momentos` só existem
 * em "Tudo": ausente quer dizer "ela não liberou", e a tela não mostra nem como vazio.
 */
export type CicloDoTreinador =
  | { situacao: 'INDISPONIVEL' | 'NAO_COMPARTILHA' }
  | CicloCompartilhado;

export interface CicloCompartilhado {
  situacao: 'COMPARTILHA';
  /** Nulo = ela ainda não informou. */
  momento: Omit<MomentoDoCicloApi, 'id'> | null;
  duracaoHabitual: number | null;
  mostrarFases: boolean;
  registros: Omit<RegistroDeCicloApi, 'id'>[];
  dias?: DiaDeCicloApi[];
  momentos?: MomentoDoCicloApi[];
}

// ---- Alunos ----

export type SituacaoFiltro = 'ATIVO' | 'INATIVO' | 'TODOS';

/**
 * Resposta das ações em lote: quantos alunos foram escolhidos e em quantos algo mudou de fato. `recusados`: quem a API não
 * alterou e por quê (só o desativar recusa, com `CONTRATO_FECHADO_VIGENTE`; os outros lotes mandam a lista vazia).
 */
export interface ResultadoLote { selecionados: number; alterados: number; recusados?: { alunoId: string; codigo: string; mensagem: string }[] }

/*
 * Manutenção coletiva (`docs/planos/manutencao-coletiva-alunos.md`): os formatos ficam todos aqui, para ajustar num lugar
 * só se a API mudar um nome. Cada chamada leva até 100 ids, numa transação própria (o app fatia e soma,
 * `dominio/manutencaoColetiva`). Fora o liberar, todas respondem o `ResultadoLote`; os `recusados` trazem o código
 * (`ALUNO_ANONIMIZADO`, `ALUNO_INATIVO`, `LIMITE_DO_PLANO`, `LIMITE_DO_TREINADOR`, `TAGS_LIMITE`, `CONTRATO_FECHADO_VIGENTE`).
 */
/**
 * `POST /alunos/lote/acesso/liberar` (`ALUNO_CONVITE`): só contagens, cada aluno num contador só (somam `selecionados`).
 * E-mail repetido: igual ao de outro aluno ativo sem conta da consultoria (não só da seleção); nenhum deles ganha conta.
 */
export interface ResultadoLiberarAcesso {
  selecionados: number; liberados: number; jaTinhamAcesso: number; semEmail: number; emailEmUso: number;
  emailRepetidoNaSelecao: number; inativosOuDesativados: number; anonimizados: number;
}
/** `POST /alunos/lote/tags`: `SUBSTITUIR` com a lista vazia tira todas. */
export type ModoDasTagsEmLote = 'ADICIONAR' | 'REMOVER' | 'SUBSTITUIR';

export interface AlunoResumo {
  id: string;
  nome: string;
  ativo: boolean;
  temAcesso: boolean;
  /** Acesso desativado pela equipe (`MANUAL`) ou pausado por atraso (`ATRASO`); nulo = acesso normal. */
  acessoDesativadoMotivo?: 'MANUAL' | 'ATRASO' | null;
  /** Maior atraso (em dias) entre as cobranças vencidas; nulo sem atraso ou sem `FINANCEIRO_LER`. */
  diasDeAtraso?: number | null;
  planoAtivo: { id: string; titulo: string } | null;
  ultimoRegistro: string | null;
  responsavelId?: string | null;
  /** Atualização da pasta vigente; nula sem permissão de ler atualizações ou sem pasta com período. */
  atualizacao?: SituacaoDaAtualizacao | null;
  /** Tags do aluno (`docs/planos/tags-de-aluno.md`); a API sempre manda a lista (vazia sem tags); opcional aqui só para não quebrar as fixtures antigas, leia com `?? []`. */
  tags?: TagDeAluno[];
  /** O mesmo da ficha, para o WhatsApp da linha da lista; nulo sem telefone. Dado pessoal: nunca em log nem no aparelho. */
  telefone?: string | null;
}

/** Cor livre da tag: hex `#RRGGBB` em maiúsculas (a API normaliza; fora do formato, 422 `TAG_INVALIDA` em `cor`). Atalhos e chip: `dominio/tagsDeAluno.COR_DAS_TAGS` e `dominio/corDaTag`. */
export type CorDaTag = string;

/** Tag como o aluno a carrega (`AlunoDetalhe.tags`, `AlunoResumo.tags`, resposta de `PUT /alunos/{id}/tags`). */
export interface TagDeAluno { id: string; nome: string; cor: CorDaTag }

/** Tag da lista da consultoria (`GET /tags-de-alunos`); `versao` vai de volta ao renomear e ao apagar. */
export interface TagDaConsultoria extends TagDeAluno { totalAlunos: number; versao: number }

/** Mesmos campos de {@link AtualizacaoDaLista} que {@link statusAtualizacaoTreinador} usa, sem o nome do aluno. */
export type SituacaoDaAtualizacao = Omit<AtualizacaoDaLista, 'pastaId' | 'alunoId' | 'nomeAluno'>;

export interface PaginaAlunos {
  itens: AlunoResumo[];
  total: number;
}

/** Rua, bairro, cidade e UF de um CEP (`GET /enderecos/cep/{cep}`, `cep/EnderecoDoCep`); rua e bairro podem vir vazios (CEP geral da cidade). */
export interface EnderecoDoCep { logradouro: string; bairro: string; cidade: string; uf: string }

/** Endereço do aluno (`alunos/dto/AlunoDtos.Endereco`): todos os campos são opcionais; CEP e UF vêm formatados. */
export interface EnderecoDoAluno {
  cep: string | null; logradouro: string | null; numero: string | null; complemento: string | null;
  bairro: string | null; cidade: string | null; uf: string | null;
}

/**
 * "Meus dados" do aluno (`GET`/`PUT /aluno/meus-dados`, sempre o aluno da sessão). Nome, e-mail do cadastro e e-mail de
 * acesso são só leitura; `versao` vai de volta no `PUT` (409 `CONFLITO_EDICAO` se o treinador salvou antes). Dado
 * pessoal: nunca em log nem em mensagem de erro, e nada fica no aparelho.
 */
export interface MeusDadosResponse {
  /** Outro aluno vê as redes no perfil da Comunidade (V129; desligado por padrão, ausente = desligado). */
  mostrarRedesNaComunidade?: boolean;
  /** Meta de peso em kg definida pelo treinador (só leitura); nula = sem. */
  metaDoPesoKg?: number | null;
  nome: string;
  email: string;
  emailDeAcesso?: string | null;
  telefone?: string | null;
  cpf?: string | null;
  /** `AAAA-MM-DD`; vazia, o aluno preenche uma vez (corrigir é com o treinador). */
  dataNascimento?: string | null;
  endereco?: EnderecoDoAluno | null;
  /** `MASCULINO`, `FEMININO` ou `OUTRO`. Ausente ou nulo = não informado. */
  sexo?: string | null;
  /** Apelido da Comunidade: só se lê aqui; troca-se em `PUT /aluno/comunidade/apelido`. */
  apelido?: string | null;
  /** Usuário (sem `@`) no Instagram e no TikTok, opcionais; a API normaliza `@usuario` e link para só o usuário. */
  instagram?: string | null;
  tiktok?: string | null;
  /** Link https normalizado pela API (até 200); nulo = sem a rede. */
  youtube?: string | null;
  facebook?: string | null;
  linkedin?: string | null;
  telegram?: string | null;
  /** Ausente ou nula = não informada. */
  profissao?: string | null;
  versao: number;
}

/**
 * Corpo do `PUT /aluno/meus-dados`. Telefone, endereço e sexo SUBSTITUEM (telefone em branco e endereço vazio apagam;
 * sexo nulo = não informado). `cpf` nulo = sem efeito (o aluno só preenche se estava vazio).
 */
export interface MeusDadosRequest {
  /** Exceção ao "substitui": ausente mantém a escolha gravada; o app só o manda quando muda. */
  mostrarRedesNaComunidade?: boolean;
  telefone: string | null;
  cpf: string | null;
  /** Como o CPF: só vai quando o cadastro está vazio e o aluno preencheu; ausente = não mexe. */
  dataNascimento?: string;
  endereco: EnderecoDoAluno | null;
  sexo: string | null;
  /** Substituem (em branco apaga); a API aceita `@usuario`, usuário ou link e grava só o usuário. */
  instagram: string | null;
  tiktok: string | null;
  /** Como o Instagram (em branco apaga), mas a API grava o link https normalizado. Ausente = não mexe. */
  youtube?: string | null;
  facebook?: string | null;
  linkedin?: string | null;
  telegram?: string | null;
  /** Até 80. Ausente ou `null` mantém; em branco apaga. */
  profissao?: string | null;
  versao: number;
}

/** Resposta de `PUT /alunos/{id}/acesso/email`: o aluno com o e-mail novo e se o aviso foi mesmo enviado ao e-mail novo (nunca é `true` com o envio desligado ou com falha do provedor). */
export interface EmailDeAcessoAlterado {
  aluno: AlunoDetalhe;
  emailEnviado: boolean;
}

/** Uma profissão já usada (grafia mais comum; acento e caixa não separam) e quantos a têm. */
export interface OpcaoDeProfissao { nome: string; total: number }

/** `GET /alunos/profissoes` e `GET /inscricoes/profissoes`: opções do filtro (e sugestões ao digitar). */
export interface Profissoes { itens: OpcaoDeProfissao[]; naoInformada: number }

/** `POST /alunos/profissoes/preencher`: só quantidades; `acimaDoLimite` ficou sem, por a resposta passar de 80. */
export interface ProfissoesPreenchidas { pelaAnamnese: number; pelaInscricao: number; acimaDoLimite: number }

export interface AlunoDetalhe {
  id: string;
  nome: string;
  email: string | null;
  /** Omitida quando não há (`ALUNO_LER`). */
  profissao?: string | null;
  /** Do usuário do aluno (só depois que ele cria o acesso); visível com `ALUNO_LER`. */
  telefone?: string | null;
  objetivo?: string | null;
  observacoes?: string | null;
  /** Dados sensíveis (`ALUNO_SENSIVEL_LER`): a API omite sem a permissão. */
  cpf?: string | null;
  endereco?: EnderecoDoAluno | null;
  /** Meta própria do aluno (`ALUNO_SENSIVEL_LER`): a API omite sem a permissão e quando vale a da consultoria. */
  metaDoPeso?: MetaDoPeso | null;
  /** Meta de peso em kg (número); omitida sem `ALUNO_SENSIVEL_LER` e quando não há. */
  metaDoPesoKg?: number | null;
  ativo: boolean;
  temAcesso: boolean;
  conviteExpiraEm: string | null;
  versao: number;
  diasAtualizacao: number | null;
  responsavelId?: string | null;
  /** Questionário de atualização escolhido para o aluno; nulo = vale o padrão. */
  questionarioId?: string | null;
  /** Dados pessoais apagados (LGPD): o cadastro não é mais editado nem reativado. */
  anonimizado: boolean;
  /** E-mail de login do aluno (pode ser outro que o do cadastro); nulo sem acesso ou sem `ALUNO_LER`. */
  emailDeAcesso: string | null;
  /** O treinador definiu uma senha provisória e o aluno ainda não entrou para trocá-la. */
  aguardandoPrimeiroAcesso: boolean;
  /** Só `false` quer dizer "conta só com código por e-mail" (nunca definiu senha); ausente = não se sabe. Só com `ALUNO_LER`. */
  temSenhaDefinida?: boolean;
  /** Desde quando o acesso está desativado ou pausado (instante ISO), sem apagar nada; nulo = acesso normal. Só com `ALUNO_LER`. */
  acessoDesativadoEm?: string | null;
  /** `MANUAL` = a equipe desativou (o aluno não entra); `ATRASO` = pausado até quitar (entra e vê só as cobranças). Nulo com o acesso normal. */
  acessoDesativadoMotivo?: 'MANUAL' | 'ATRASO' | null;
  /** `true` = nunca pausar este aluno automaticamente por atraso. Só com `FINANCEIRO_LER`; ausente = falso. */
  pausaAutomaticaNunca?: boolean;
  /** "Não usar IA com os dados de saúde deste aluno". Só com `ALUNO_SENSIVEL_LER`; ausente = falso. */
  semIaNaSaude?: boolean;
  /** App usado por último (ficha); ausente sem registro ou sem como afirmar. `apkUrl`: destino da migração, se houver APK. */
  appDoAluno?: { situacao: 'ATUALIZADO' | 'DESATUALIZADO' | 'ANDROID_ANTIGO'; desde?: string; apkUrl?: string };
  /** Usuário (sem `@`) no Instagram e no TikTok; opcionais, só quem lê dados de contato (`ALUNO_LER`). */
  instagram?: string | null;
  tiktok?: string | null;
  /** Link https normalizado pela API (até 200), com a mesma permissão; nulo = sem a rede. */
  youtube?: string | null;
  facebook?: string | null;
  linkedin?: string | null;
  telegram?: string | null;
  /** Quando o aluno autorizou o uso das fotos. Ausente ou nulo = não autorizado. Só com `ALUNO_SENSIVEL_LER`. */
  usoDeImagemAutorizadoEm?: string | null;
  /** Quando o aluno autorizou usar em posts o que escreveu, e a versão do texto aceito. */
  feedbackEmPostAutorizadoEm?: string | null;
  feedbackEmPostVersao?: number | null;
  /** `MASCULINO`, `FEMININO` ou `OUTRO`. Ausente ou nulo = não informado. Lê com `ALUNO_LER`. */
  sexo?: string | null;
  /** `AAAA-MM-DD`, opcional; só a equipe a lê (`ALUNO_LER`). Nunca vai a tela de colega, log nem outro aluno. */
  dataNascimento?: string | null;
  /** Grupo (pod) da comunidade em que o aluno está; nulo = sem grupo. Só vem preenchido com `COMUNIDADE_MODERAR`. */
  podId?: string | null;
  podNome?: string | null;
  /** Tags do aluno (`ALUNO_LER`); a API sempre manda a lista (vazia sem tags); opcional aqui só para não quebrar as fixtures antigas, leia com `?? []`. */
  tags?: TagDeAluno[];
  /** Última alteração do cadastro (instante ISO). Ausente ou nulo = a linha do cabeçalho não aparece. */
  cadastroAlteradoEm?: string | null;
  /** Último uso do app (`ACESSO`) ou, sem esse registro, o último login (`LOGIN`); nunca chamar login de acesso. Nulo = nenhum. */
  ultimoAcesso?: { tipo: 'ACESSO' | 'LOGIN'; em: string } | null;
  /** Só para quem lê o tipo do plano (`TREINO_LER` ou `DIETA_LER`). `porNome` nulo = sem autor gravado. */
  ultimoPlanoPublicado?: { em: string; porNome: string | null } | null;
  /**
   * O que a contratação ATIVA inclui (D13; só os dois booleanos, com `ALUNO_LER`). Nulo ou ausente = sem contratação ativa,
   * pausada ou Financeiro desligado: a ficha e os editores não dizem nada (nunca "não contratou").
   */
  planosAtivos?: { incluiTreino: boolean; incluiDieta: boolean } | null;
}

/** Foto já enviada na linha do tempo (`GET /alunos/{id}/fotos` e `GET /aluno/fotos/linha-do-tempo`). */
export interface FotoDaLinha {
  fotoId: string;
  /** `HISTORICO` = foto antiga que a equipe adicionou (V171): `origemId` é a própria foto e `perguntaId` o grupo da posição. */
  origem: 'ATUALIZACAO' | 'ANAMNESE' | 'HISTORICO';
  origemId: string;
  data: string;
  perguntaId: string;
  posicao: string;
  ordem: number;
  pesoKg: number | null;
}

export interface AlunoRequest {
  responsavelId?:string|null;
  nome: string;
  email: string | null;
  /** Até 80. Ausente ou `null` não mexe; em branco apaga. */
  profissao?: string | null;
  /** Sem acesso fica no cadastro e passa ao acesso quando o aluno entrar. Ausente/`null` não mexe; texto em branco apaga. */
  telefone?: string | null;
  objetivo?: string | null;
  observacoes?: string | null;
  /** CPF e endereço só seguem com `ALUNO_SENSIVEL_ALTERAR`; sem a permissão a API ignora e preserva o que está salvo. */
  cpf?: string | null;
  endereco?: EnderecoDoAluno | null;
  /** Ausente ou `null` não mexe; em branco apaga; `@usuario`, usuário ou link valem (a API grava só o usuário). */
  instagram?: string | null;
  tiktok?: string | null;
  /** Mesma regra (ausente não mexe, em branco apaga), mas a API grava o link https normalizado. */
  youtube?: string | null;
  facebook?: string | null;
  linkedin?: string | null;
  telegram?: string | null;
  /**
   * Meta do peso do aluno. Ausente ou `null` = não mexe; `PADRAO_DA_CONSULTORIA` volta ao padrão (a API grava nulo). Como
   * CPF e endereço, só vale com `ALUNO_SENSIVEL_ALTERAR`. Conversão do campo em `dominio/metaDoPesoNaFicha`.
   */
  metaDoPeso?: MetaDoPeso | 'PADRAO_DA_CONSULTORIA' | null;
  /**
   * Meta de peso em kg como TEXTO com ponto (`dominio/metaDoPesoNaFicha.metaEmKgParaEnvio`): ausente ou `null` não mexe,
   * `''` apaga; fora de (0, 500) ou com mais de duas casas = 422 no campo. Só vale com `ALUNO_SENSIVEL_ALTERAR`.
   */
  metaDoPesoKg?: string | null;
  versao?: number | null;
  /** Dias do ciclo do aluno (1 a 365): sugere o fim do período ao criar uma pasta. */
  diasAtualizacao?: number | null;
  /** `null` apaga. Fora do enum a API responde 422 no campo. */
  sexo?: string | null;
  /** `AAAA-MM-DD` de 1900 até hoje. Ausente ou `null` não mexe; texto em branco apaga (`dominio/cadastroDoAluno.nascimentoParaEnvio`). */
  dataNascimento?: string | null;
}

export interface ConviteGerado {
  codigo: string;
  link: string;
  expiraEm: string;
}

// ---- Biblioteca ----

export type Modalidade = 'LIVRE' | 'MAQUINA' | 'ELASTICO' | 'PESO_CORPORAL' | 'CARDIO' | 'OUTRO';
/** Tipo do exercício de cardio da biblioteca (só com modalidade `CARDIO`; nulo = não informado). */
export type TipoDeCardio = 'ESTEIRA' | 'BIKE' | 'ELIPTICO' | 'ESCADA' | 'REMO' | 'CORRIDA_AO_AR_LIVRE' | 'NATACAO' | 'OUTRO';
/** Medidas que fazem sentido no cardio (o editor mostra só estas, além de duração e zona). */
export type MedidaDeCardio = 'DISTANCIA' | 'RITMO';

export interface Exercicio {
  criadoNaMontagem?: boolean;
  finalidade?: 'MUSCULACAO' | 'CARDIO' | 'MOBILIDADE' | null;
  id: string;
  nome: string;
  grupoMuscular: string | null;
  equipamento: string | null;
  modalidade: Modalidade;
  videoUrl: string | null;
  observacoes: string | null;
  origem: string;
  /** Fotos do catálogo de onde veio (`<id>/0.jpg`, no máximo duas); vazio = não veio do catálogo. */
  imagens: string[];
  /** Quando a imagem ou GIF próprio foi enviado; nulo = não tem. Os bytes só pela rota autenticada. */
  imagemPropriaEm: string | null;
  /** Vídeo que a equipe enviou; o endereço só pela rota `/video/link`, no toque. */
  videoProprio?: VideoProprio | null;
  /** Só em `CARDIO` (docs/planos/cardio-e-hiit.md); opcional até a API (passo P1) devolver. */
  tipoDeCardio?: TipoDeCardio | null;
  /** Só em `CARDIO`; vazio fora dele. Exercício antigo vem com as duas. */
  medidasDeCardio?: MedidaDeCardio[];
}

/** Vídeo próprio do exercício. `videoId` muda a cada envio: é a chave da cópia no aparelho. */
export interface VideoProprio {
  videoId: string;
  /** Bytes. */
  tamanho: number;
  duracaoSegundos: number;
  enviadoEm: string;
}

/** Quanto os vídeos da consultoria ocupam. `habilitado` falso = envio desligado no servidor. */
export interface UsoDosVideos { usadoBytes: number; limiteBytes: number; habilitado: boolean }

/** O que o aluno pode mostrar de um exercício do plano dele (só entram os que têm imagem ou vídeo próprio). */
export interface DemonstracaoDoAluno {
  exercicioId: string;
  imagens: string[];
  imagemPropriaEm: string | null;
  /** Ausente na lista guardada no aparelho antes de existir. */
  videoProprio?: VideoProprio | null;
}

export interface ExercicioRequest {
  nome: string;
  grupoMuscular: string | null;
  equipamento: string | null;
  modalidade: Modalidade;
  videoUrl: string | null;
  observacoes: string | null;
  /** Só em `CARDIO` (fora dele a API ignora); em `CARDIO` a API grava `grupoMuscular` e `equipamento` nulos. */
  tipoDeCardio?: TipoDeCardio | null;
  /** Ausente: na criação, as duas; na edição, mantém as gravadas. */
  medidasDeCardio?: MedidaDeCardio[] | null;
}

export type UnidadeAlimento = 'g' | 'ml' | 'un';

export interface Alimento {
  criadoNaMontagem?: boolean;
  estadoPreparo?: 'CRU' | 'COZIDO' | null;
  id: string;
  nome: string;
  baseQuantidade: number | null;
  baseUnidade: UnidadeAlimento | null;
  kcal: number | null;
  /** Ausente no alimento comum. `SUPLEMENTO` entra na mesma lista, com busca `?tipo=SUPLEMENTO`. */
  tipo?: 'ALIMENTO' | 'SUPLEMENTO';
  marca?: string | null;
  link?: string | null;
  cupom?: string | null;
  sabores?: string[];
  porcoesPorEmbalagem?: string | null;
  /** Texto do rótulo. Sem kcal, a tela mostra isto em vez da base de armazenamento. */
  porcao?: string | null;
  /** Nulo quando a fonte só publicou a caloria. Ausente não vira zero. */
  proteina: number | null;
  carboidrato: number | null;
  gordura: number | null;
  /** Fibra (g por base), opcional (V089): nulo ou ausente = "—", nunca zero; não entra na kcal. */
  fibra?: number | null;
  /** Nutrientes da fonte em traço (`Tr`), vindos do catálogo na cópia: o valor é 0 e a tela mostra "Tr". Ausente ou vazia = nenhum. */
  tracos?: string[];
  gramasPorUnidade: number | null;
  fonte: string | null;
  origem: string;
  /** Fator de correção (peso bruto ÷ líquido, 1 a 20) que o treinador digitou; nulo = não informado (nunca 1). */
  fatorCorrecao: number | null;
  /** Fator de cocção (peso pronto ÷ cru, 0,1 a 10) que o treinador digitou; nulo = não informado. */
  fatorCoccao: number | null;
  /** Grupo do alimento ("Carnes e derivados"), texto livre até 60; agrupa a lista de compras. Nulo = sem grupo. */
  grupo: string | null;
  /** Medidas caseiras (V155): "colher de sopa" = 25 na unidade da base. Ausente ou vazia = nenhuma. */
  medidasCaseiras?: MedidaCaseira[];
}

/** Medida caseira do alimento: o nome no singular ("colher de sopa") e o peso de uma medida na unidade da base (g ou ml). */
export interface MedidaCaseira {
  nome: string;
  quantidade: number;
  /** A medida padrão da TACO (a da planilha de porções); no máximo uma por lista. Ausente = não. */
  padrao?: boolean;
  /** Rótulo original da porção; o peso continua sendo o da porção inteira. */
  descricao?: string | null;
}

/** No envio, `medidasCaseiras` ausente (ou nula) mantém as gravadas; a lista vazia apaga. */
export type AlimentoRequest = Omit<Alimento, 'id' | 'origem'>;

export interface CatalogoExercicio {
  id: string;
  nome: string;
  grupoMuscular: string | null;
  equipamento: string | null;
  modalidade: Modalidade;
  instrucoes: string | null;
  fonte: string | null;
  /** Caminhos das fotos (`<id>/0.jpg` e `1.jpg`), servidas pelo próprio site em `/catalogo/exercicios/`. */
  imagens: string[];
  /** A consultoria já tem um exercício ativo com este nome (a importação o ignoraria); ausente = não. */
  naBiblioteca?: boolean;
}

export interface CatalogoAlimento {
  id: string;
  nome: string;
  baseQuantidade: number;
  baseUnidade: string;
  /** Nula quando a fonte não publicou a caloria (V161: um item da TACO só tem outros valores): "—", nunca zero. */
  kcal: number | null;
  /** Nulo quando a fonte só publicou a caloria. Ausente não vira zero. */
  proteina: number | null;
  carboidrato: number | null;
  gordura: number | null;
  /** Fibra da fonte (g por base); nulo ou ausente = "—" (sem análise), nunca zero. */
  fibra?: number | null;
  /** Sódio da fonte (mg por base, V161); nulo ou ausente = "—", nunca zero; `Tr` vem 0 com `sodio` em `tracos`. */
  sodio?: number | null;
  fonte: string | null;
  grupo: string | null;
  codigoFonte: string | null;
  /** Nutrientes que a fonte marca como traço (`Tr`; depois dos macros pode vir `fibra`); o valor vem 0 e a tela mostra "Tr". */
  tracos: string[];
  /** Fator de correção que a fonte do catálogo publicou; nulo = não informado (nunca 1). */
  fatorCorrecao: number | null;
  /** Fator de cocção estimado; junto com o de correção, vem do perfil nativo. */
  fatorCoccao: number | null;
  /** A consultoria já tem um alimento ativo com este nome (a importação o ignoraria); ausente = não. */
  naBiblioteca?: boolean;
  /**
   * Medidas caseiras EFETIVAS (Fase 2 da TACO): as que a consultoria ajustou, quando há ajuste, senão as da base; copiadas na
   * importação. Ausente ou vazia = nenhuma.
   */
  medidasCaseiras?: MedidaCaseira[];
  /** A consultoria ajustou as medidas deste alimento (`PUT /catalogo/alimentos/{id}/medidas`); ausente = não. */
  medidasAjustadas?: boolean;
  /** As medidas da base (TACO), para "Restaurar padrão da base"; ausente = as mesmas de `medidasCaseiras`. */
  medidasDaBase?: MedidaCaseira[];
  versaoDasMedidas?: string | null;
}

/** Corpo do `PUT /catalogo/alimentos/{id}/medidas`: a lista inteira (vazia = sem medidas para esta consultoria). */
export interface MedidasDoCatalogoRequest {
  medidas: MedidaCaseira[];
  versao?: string | null;
}

/** Página de exercícios da consultoria; `grupos` e `modalidades` são todos os dela, sem filtro nenhum. */
export interface PaginaDeExercicios {
  itens: Exercicio[];
  total: number;
  grupos: string[];
  modalidades: Modalidade[];
}

/** `total` é quantos itens casaram com a busca; `itens` vem limitado. */
export interface PaginaCatalogo<T> {
  itens: T[];
  total: number;
}

export interface ImportacaoResultado {
  importados: number;
  ignorados: number;
}

export interface ErroDeImportacao { linha: number; campo: string; motivo: string }
export interface ItemDeImportacao {
  id: string; destino: string; nomeArquivo: string; criadoEm: string;
  linhas: number; novos: number; atualizados: number; ignorados: number; comErro: number; situacao: string;
}
export interface PaginaDeImportacao { itens: ItemDeImportacao[]; total: number; pagina: number }
export interface PreviaDeImportacao {
  hash: string; linhas: number; novos: number; atualizados: number; ignorados: number; comErro: number; naoCasaram?: number; abertas?: number; pagas?: number; abertasVencidas?: number; abertasNaJanelaDeLembrete?: number; pausaAutomaticaLigada?: boolean;
  erros: ErroDeImportacao[]; errosAlem: number; amostra: { linha: number; campos: Record<string, string> }[];
}
/** Campo sugerido para uma coluna: `PARECIDA` (nome só parecido) a tela marca para conferir. */
export interface SugestaoDeColuna { campo: string; coluna: number; confianca: 'EXATA' | 'SINONIMO' | 'PARECIDA' }
/** Colunas da aba, o total de linhas de dados e a amostra (texto de cada célula, para a tela). */
export interface ColunasDaImportacao {
  abas: string[]; aba: number; colunas: string[]; linhas: number; amostra: string[][];
  /** A linha do cabeçalho usada (a pedida ou, sem pedido, a detectada pela API). */ linhaDoCabecalho: number;
  /** Mapeamento sugerido pela API (nome, sinônimo ou semelhança). */ sugestoes: SugestaoDeColuna[];
  /** Número de cada linha da amostra no arquivo. */ numerosDasLinhas: number[];
  /** O teto da amostra (1.000 linhas, 20.000 células) cortou o arquivo. */ amostraCortada: boolean;
  /** Pares [posição na amostra, coluna] cujo texto veio cortado em 120 caracteres: não se editam na tela. */ celulasCortadas: number[][];
}
/** Reconhecimento do arquivo (entrada única da importação manual): só tipos, destinos e contagens, nunca valor de célula. */
export interface ReconhecimentoDoArquivo {
  trilha: 'COMPLETA' | 'UMA_ABA' | 'DESCONHECIDA';
  abas: { indice: number; nome: string; destino: string | null; tipoNaPlanilhaCompleta: string | null; linhaDoCabecalho: number; linhas: number }[];
  /** Na trilha `UMA_ABA`, a aba e o destino sugeridos. */ aba: number | null; destino: string | null;
}
export interface DetalheDeImportacao extends ItemDeImportacao {
  configuracao: Record<string, unknown>; erros: ErroDeImportacao[];
  /**
   * Linhas gravadas com ressalva: na importação de alunos, aluno novo cujo e-mail já é de outra conta (salvo sem acesso ao app).
   * Só na resposta da confirmação; o histórico não guarda (vem vazio).
   */
  avisos: ErroDeImportacao[];
}

// ---- Importação: planilha completa (várias abas ligadas) ----

/** Tipo de aba reconhecido pela API (`TipoDeAba`). */
export type TipoDeAbaDaPlanilha = 'ALUNOS' | 'PESOS' | 'TREINO' | 'ROTINAS' | 'DIETA' | 'PLANOS_DE_DIETA' | 'SUPLEMENTOS'
  | 'LISTA_DE_EXERCICIOS' | 'TABELA_DE_ALIMENTOS' | 'DESCONHECIDA';
/** `TABELA` (liga por coluna), `UM_ALUNO` (a aba é de um aluno, pelo nome dela) ou `BLOCOS` (vários alunos, nome em cima de cada tabela). */
export type FormatoDaAbaDaPlanilha = 'TABELA' | 'UM_ALUNO' | 'BLOCOS';
/** De quem é o aluno do bloco: da aba de alunos, um que já existe, novo (só com o nome), ambíguo (não entra) ou sem aluno. */
export type SituacaoDoAlunoDoBloco = 'PLANILHA' | 'EXISTENTE' | 'NOVO' | 'AMBIGUO' | 'SEM_ALUNO';
/** Uma tabela da aba de um aluno ou em blocos. O nome do aluno vem da própria planilha do treinador (não é guardado). */
export interface BlocoDaAbaDaPlanilha {
  linha: number; tipo: TipoDeAbaDaPlanilha; aluno: string | null; situacao: SituacaoDoAlunoDoBloco; titulo: string | null; linhas: number;
}
export interface AbaDaPlanilha {
  indice: number; nome: string; tipo: TipoDeAbaDaPlanilha; linhaDoCabecalho: number; linhas: number;
  campos: Record<string, number>; avisos: { codigo: string; linha: number; coluna: number }[];
  formato: FormatoDaAbaDaPlanilha; blocos: BlocoDaAbaDaPlanilha[];
  /** O tipo dado a esta aba (pelos títulos das colunas) numa importação anterior; nulo sem resposta salva. */
  tipoSalvo: TipoDeAbaDaPlanilha | 'IGNORAR' | null;
}
export interface LinhaAmbiguaDaPlanilha { linha: number; candidatas: number[] }
export interface LigacaoDaPlanilha {
  abaFilha: number; colunaFilha: number; abaMae: number; colunaMae: number; por: 'CODIGO' | 'NOME';
  ligadas: number; naoLigadas: number; ambiguas: number; pendentes: LinhaAmbiguaDaPlanilha[];
}
export interface ProblemaDaPlanilha { aba: string; linha: number; campo: string | null; tipo: string }
/** Nome que pede resposta: `PROVAVEL` (com a sugestão) ou `NENHUM`. */
export interface PerguntaDaPlanilha {
  nome: string; nivel: 'PROVAVEL' | 'NENHUM'; sugestao: string | null; origem: string | null; nota: number; ocorrencias: number;
  /** A resposta dada a este nome numa importação anterior (e o item da biblioteca, em `BIBLIOTECA`); nula sem resposta salva. */
  respostaSalva: AcaoDoNome | null; idSalvo: string | null;
}
export interface PerguntaDeSuplementoDaPlanilha {
  nome: string; sugestao: 'SUPLEMENTO' | 'SENSIVEL' | null; ocorrencias: number;
  /** O destino dado a este nome numa importação anterior; nulo sem resposta salva. */
  destinoSalvo: 'SUPLEMENTO' | 'SENSIVEL' | null;
}
/** Palavra de situação que a regra não decide ("Pausado"), com quantos alunos a usam; sem resposta, os alunos novos com ela não entram. */
export interface PerguntaDeSituacaoDaPlanilha { palavra: string; alunos: number }
export type SituacaoDoAlunoDaPlanilha = 'ATIVO' | 'INATIVO';
export interface ContagemDeNomes { certo: number; provavel: number; nenhum: number }
export interface ResumoDaPlanilha {
  alunos: number; alunosInativos: number; pesos: number; pesosIniciais: number; pesosIniciaisNoHistorico: number;
  treinos: number; exercicios: number; refeicoes: number; itensDeDieta: number; suplementos: number; exerciciosNaLista: number;
  nomesDeExercicio: ContagemDeNomes; nomesDeAlimento: ContagemDeNomes; prescricoes: number; prescricoesNaoEntendidas: number;
  prescricoesComSobra: number; faixasRecuperadasDeData: number;
}
/** Resposta de `analisar`: só contagens, tipos, linhas e nomes de exercício, alimento e suplemento; nunca dado de aluno. */
export interface AnaliseDaPlanilha {
  abas: AbaDaPlanilha[]; ligacoes: LigacaoDaPlanilha[]; resumo: ResumoDaPlanilha; problemas: ProblemaDaPlanilha[];
  problemasAlem: number; problemasPorTipo: Record<string, number>; exercicios: PerguntaDaPlanilha[];
  alimentos: PerguntaDaPlanilha[]; suplementos: PerguntaDeSuplementoDaPlanilha[]; situacoes: PerguntaDeSituacaoDaPlanilha[];
  /** Quantas respostas de importações anteriores a consultoria tem guardadas. */
  respostasSalvas: number;
}
/** O que o arquivo parece ser, pelas abas reconhecidas (migração assistida, fase 1). */
export type TipoDoArquivoDiagnosticado = 'CADASTRO_DE_ALUNOS' | 'PLANILHA_COMPLETA' | 'TREINO' | 'DIETA' | 'OUTRO' | 'DESCONHECIDO';
/** `nome` nulo = o cabeçalho não foi reconhecido: a tela mostra "Coluna X". `campo` = campo reconhecido da planilha completa, ou nulo. */
export interface ColunaDiagnosticada { letra: string; nome?: string | null; campo?: string | null }
export interface ProblemaDiagnosticado { codigo: string; quantidade: number }
export interface AbaDiagnosticada {
  indice: number; tipo: TipoDeAbaDaPlanilha; linhas: number; linhasVazias: number; linhasSemNome: number;
  emailsInvalidos: number; emailsDuplicados: number; datasInvalidas: number; celulasComErro: number;
  colunas: ColunaDiagnosticada[]; problemas: ProblemaDiagnosticado[];
}
/** Resposta de `POST /importacoes/diagnostico`: só contagens, códigos de problema e nomes de coluna conhecidos; nunca valor de célula nem nome de aba. */
export interface DiagnosticoDoArquivo {
  tipo: TipoDoArquivoDiagnosticado; linhas: number; abas: AbaDiagnosticada[]; problemas: ProblemaDiagnosticado[];
}
export type AcaoDoNome = 'ACEITAR' | 'BIBLIOTECA' | 'CRIAR' | 'MANTER';
export type DestinoDoSuplemento = 'SUPLEMENTO' | 'SENSIVEL';
/** O que o treinador respondeu (parte `respostas` da prévia e da confirmação). */
export interface RespostasDaPlanilha {
  abas: { indice: number; tipo: TipoDeAbaDaPlanilha | 'IGNORAR' }[];
  ligacoes: { aba: number; linha: number; linhaDaMae: number }[];
  exercicios: { nome: string; acao: AcaoDoNome; id?: string }[];
  alimentos: { nome: string; acao: AcaoDoNome; id?: string }[];
  suplementos: { nome: string; destino: DestinoDoSuplemento }[];
  situacoes: { palavra: string; situacao: SituacaoDoAlunoDaPlanilha }[];
}
export interface CriacaoDaPlanilha {
  alunosNovos: number; alunosNovosInativos: number; alunosReaproveitados: number; pesos: number; pesosIniciais: number;
  pesosJaRegistrados: number; exercicios: number; pastas: number; treinos: number; sessoes: number; exerciciosNosTreinos: number;
  exerciciosLigados: number; series: number; dietas: number; refeicoes: number; itens: number; itensLigados: number;
  suplementos: number; ergogenicos: number; ergogenicosPulados: number; faixasRecuperadasDeData: number;
}
export interface PartePuladaDaPlanilha { parte: string; permissao: string }
export interface PendenciasDaPlanilha { exerciciosProvaveis: number; alimentosProvaveis: number; ligacoesAmbiguas: number; suplementosSemClassificacao: number; situacoesSemResposta: number }
export interface ValidacaoDosTreinos { erros: number; avisos: number }
export interface PreviaDaPlanilha {
  hash: string; criacao: CriacaoDaPlanilha; partesPuladas: PartePuladaDaPlanilha[]; pendencias: PendenciasDaPlanilha;
  validacaoDosTreinos: ValidacaoDosTreinos; problemas: ProblemaDaPlanilha[]; problemasAlem: number; problemasPorTipo: Record<string, number>;
}
export interface ConfirmacaoDaPlanilha {
  importacaoId: string; situacao: string; criados: CriacaoDaPlanilha; partesPuladas: PartePuladaDaPlanilha[];
  validacaoDosTreinos: ValidacaoDosTreinos; problemas: number; problemasPorTipo: Record<string, number>;
  /** Aluno novo da aba de alunos salvo sem acesso ao app porque o e-mail já é de outra conta (só nesta resposta; o histórico não guarda). */
  avisos: ErroDeImportacao[];
}
/**
 * Migração assistida, fase 2: o que a confirmação gravaria (em rascunho) para até 5 alunos. `treino`, `dieta`, `pesos` e o cadastro
 * só vêm quando a confirmação vai gravá-los (nulo/0 sem a permissão). `ativo` e o cadastro são nulos no aluno `EXISTENTE`.
 */
export interface AlunoDaAmostra {
  numero: number; situacao: 'NOVO' | 'EXISTENTE'; nome: string | null; ativo: boolean | null; email: string | null;
  telefone: string | null; objetivo: string | null; observacoes: string | null; pesos: number;
  ultimosPesos: { data: string; kg: number }[]; treino: ConteudoTreino | null; dieta: ConteudoDieta | null;
  /** Identifica o aluno na planilha mesmo que a posição mude (`linha:N`, `nome:<nome>`): vai em `chavesIgnoradas` na confirmação. Pode ter o nome: nunca em endereço. */
  chave: string;
}
export interface AmostraDaPlanilha { hash: string; total: number; inicio: number; pasta: string; alunos: AlunoDaAmostra[] }
export type TipoDesfeito = 'PLANO_TREINO' | 'PLANO_DIETA' | 'PASTA' | 'PESO' | 'EXERCICIO' | 'ALUNO';
export interface ParteDesfeita { tipo: TipoDesfeito; apagados: number; ficaram: number; motivos: Record<string, number> }
export interface ImportacaoDesfeita {
  importacaoId: string; partes: ParteDesfeita[]; ficaram: { tipo: TipoDesfeito; id: string; motivo: string }[]; ficaramAlem: number;
}

// ---- Receitas ----

export type TipoReceita = 'SERIES' | 'PLANO_TREINO' | 'PLANO_DIETA' | 'METODOLOGIA' | 'SESSAO_TREINO' | 'REFEICAO' | 'PASTA_PLANO' | 'MOBILIDADE';

/** Quem criou a receita (V115): `PADRAO` do sistema, `CONSULTORIA` da equipe (aba "Da consultoria"). Só o servidor decide. */
export type OrigemReceita = 'PADRAO' | 'CONSULTORIA';

export interface Receita {
  id: string;
  tipo: TipoReceita;
  origem: OrigemReceita;
  nome: string;
  descricao: string | null;
  conteudo: unknown;
  ordem: number;
  pastaId: string | null;
  versao: number;
}

// ---- Planos ----

export type TipoSessao = 'TREINO' | 'DESCANSO_ATIVO' | 'DESCANSO' | 'ACESSORIOS';

/**
 * Formas de carga. Percentual é sempre da série de trabalho (WS); 1RM não existe. `CARGA_TRABALHO` é a série de trabalho
 * (a referência do dia). `CARGA_FIXA` = o peso em kg que o treinador escreveu (`valorKg`): não é série de trabalho e não
 * serve de referência para percentual. `ACIMA_DA_ANTERIOR` = "acima da série anterior" (o Top set): faixa em percentual
 * (1 a 100) ou em kg (`kgMin`/`kgMax`), nunca as duas, os dois valores de uma forma ou nenhum (nenhum = automático pela
 * modalidade, em %, `percentuais.FAIXA_ACIMA_DA_ANTERIOR`); não é série de trabalho nem referência de percentual.
 */
export type ModoDeCarga = 'CARGA_TRABALHO' | 'PERCENTUAL_WS' | 'ACIMA_DA_ANTERIOR' | 'CARGA_FIXA' | 'NENHUMA';

/**
 * Carga da série. `percentualMin`/`percentualMax` formam a faixa de `PERCENTUAL_WS` (1 a 200); máximo nulo = valor
 * único. `valorKg` só vale em `CARGA_FIXA` (maior que zero, até 1000, no máximo 2 casas; sem percentual). `kgMin`/`kgMax`
 * só valem em `ACIMA_DA_ANTERIOR`: quanto subir da série anterior em kg (maior que zero, até 100, no máximo 2 casas; sem
 * percentual). O servidor só manda `valorKg`, `kgMin` e `kgMax` quando existem. Nula (a série inteira) = `NENHUMA`.
 */
export interface Carga {
  modo: ModoDeCarga;
  percentualMin?: number | null;
  percentualMax?: number | null;
  valorKg?: number | null;
  kgMin?: number | null;
  kgMax?: number | null;
}

/** Esforço da série: `rir` (0 a 10; 0 = até a falha) ou `rpe` (1 a 10, de meio em meio), nunca os dois. */
export interface Esforco {
  rir?: number | null;
  rpe?: number | null;
}

/** Intervalado de uma série de cardio: `voltas` de `trabalhoSeg` de esforço e `descansoSeg` de descanso. */
export interface IntervalosDeCardio {
  trabalhoSeg: number | null;
  descansoSeg: number | null;
  voltas: number | null;
}

/** Modo do bloco de cardio (docs/planos/cardio-e-hiit.md). Só o intervalado novo grava `modo`; ausente = contínuo, ou intervalado antigo se há `intervalos`. */
export type ModoDeCardio = 'CONTINUO' | 'INTERVALADO';
/** Protocolo do intervalado: HIIT de intervalo curto, de intervalo longo, SIT, RST ou personalizado (sem faixa). */
export type ProtocoloDeCardio = 'CURTO' | 'LONGO' | 'SIT' | 'RST' | 'PERSONALIZADO';
export type TipoDeRecuperacao = 'ATIVA' | 'PASSIVA';

/**
 * Prescrição de um bloco de cardio: cada série de um exercício `CARDIO` é um bloco. Contínuo (sem `modo` e sem
 * `intervalos`): duração ou distância, ritmo e zona. Intervalado antigo (sem `modo`, com `intervalos`): as regras antigas. Intervalado:
 * `intervalos` (estímulo = `trabalhoSeg`, recuperação = `descansoSeg`, `voltas`), `protocolo`, aquecimento e
 * desaquecimento em segundos, tipo da recuperação e esforço (`zona` ou `esforcoMaximo`, nunca os dois). Os campos novos
 * só vêm no JSON quando preenchidos (o pacote offline do app instalado confere as chaves).
 */
export interface Cardio {
  duracaoMin?: number | null;
  distanciaKm?: number | null;
  ritmo?: string | null;
  zona?: number | null;
  intervalos?: IntervalosDeCardio | null;
  modo?: ModoDeCardio | null;
  protocolo?: ProtocoloDeCardio | null;
  aquecimentoSeg?: number | null;
  desaquecimentoSeg?: number | null;
  recuperacaoTipo?: TipoDeRecuperacao | null;
  /** "Máximo / all-out": só `true` ou ausente. */
  esforcoMaximo?: boolean | null;
}

/**
 * Uma série. `tipo` é o CÓDIGO do tipo na metodologia (`WORKING`, `BACK_OFF`...), obrigatório fora do cardio; nunca o
 * nome exibido. `repsMin`/`repsMax` juntos ou nenhum; `amrap` (o máximo de repetições, só quando pedido) exclui as
 * repetições. Em série de cardio (exercício `CARDIO`) só `cardio` vale: `tipo`, `repsMin`, `repsMax`, `carga`, `esforco` e
 * `tecnica` ficam nulos. `alvoExtra`: texto curto do treinador (até 120).
 */
export interface Serie {
  uid: string;
  tipo: string | null;
  repsMin: number | null;
  repsMax: number | null;
  amrap?: boolean | null;
  carga: Carga | null;
  esforco: Esforco | null;
  descansoSegundos: number | null;
  /** Como executar (catálogo de técnicas); nulo = série simples. */
  tecnica?: Tecnica | null;
  cardio?: Cardio | null;
  alvoExtra?: string | null;
  /** Perfil de resistência só desta série: vale no lugar do do exercício. Ausente = segue o exercício. */
  perfilDeResistencia?: PerfilPrescrito | null;
}

/** Um ponto da divisão do peso; `percentual` nulo = ainda não digitado. */
export interface PontoDaDivisao {
  nome: string;
  percentual?: number | null;
}

/** O que o treinador pede de perfil de resistência (`dominio/perfilDeResistencia`). Campo ausente = não pedido. */
export interface PerfilPrescrito {
  divisao?: PontoDaDivisao[] | null;
  /** Recado para o aluno (até 120). */
  recado?: string | null;
}

export type TipoDeTecnica =
  | 'REST_PAUSE'
  | 'CLUSTER'
  | 'DROP_SET'
  | 'MYO_REPS'
  | 'PARTIAL_REPS'
  | 'FORCED_REPS'
  | 'NEGATIVA'
  | 'SUPER_SLOW'
  | 'VINTE_E_UM'
  | 'EMOM'
  | 'PIRAMIDE_CRESCENTE'
  | 'PIRAMIDE_DECRESCENTE'
  | 'PIRAMIDE_TRUNCADA'
  | 'DUPLA_PROGRESSAO'
  | 'GVT'
  | 'FST7'
  | 'ESPECIALIZACAO';

/** Região das repetições parciais. */
export type RegiaoDasParciais = 'ALONGADA' | 'ENCURTADA' | 'LIVRE';

/**
 * Técnica da série. A pausa é em `pausaSegundos` ou `pausaRespiracoes` (ao menos uma no rest pause, cluster e
 * myo-reps). Rest pause: `pausas` (1 a 5, padrão 1), sem repetições prescritas nas retomadas. Cluster: `blocos` de
 * repetições ("4+2" = `[4, 2]`); as repetições da série são a soma. Drop-set: `quedas`, `reducaoPercentual` (nulo = sem
 * fixar), `repsPorQueda` (nulo = até a falha) e `pausaSegundos` entre as quedas (0 = sem pausa). Myo-reps:
 * `miniSeries` (2 a 10) de `repsPorMiniSerie` (1 a 50); a ativação é a própria série. Partial reps: `repsParciais` (1 a
 * 30) na `regiao`. Forced reps: `repsAssistidas` (1 a 5; exige parceiro). As onze descritivas (negativa, super-slow,
 * 21s, EMOM, pirâmides, dupla progressão, GVT, FST-7, especialização) não têm campo próprio: o que não vale fica nulo.
 * O aluno registra a série inteira.
 */
export interface Tecnica {
  tipo: TipoDeTecnica;
  pausaSegundos?: number | null;
  pausaRespiracoes?: number | null;
  pausas?: number | null;
  blocos?: number[] | null;
  quedas?: number | null;
  reducaoPercentual?: number | null;
  repsPorQueda?: number | null;
  miniSeries?: number | null;
  repsPorMiniSerie?: number | null;
  repsParciais?: number | null;
  regiao?: RegiaoDasParciais | null;
  repsAssistidas?: number | null;
  /** Só no Cluster: a carga de cada bloco, na ordem dos `blocos` (nulo = todos com a carga da série). */
  cargasDosBlocos?: CargaDaEtapa[] | null;
  /** Só no Rest-pause: meta e carga de cada retomada, uma por pausa (nulo = mesma carga até a falha). */
  retomadas?: Retomada[] | null;
}

/**
 * Carga de uma etapa (docs/series-etapas.md): `DA_SERIE` segue a carga da série; `PERCENTUAL_WS` é um percentual (1 a 200)
 * da referência externa da série, a mesma para todas as etapas e congelada quando o aluno registra a primeira.
 */
export type ModoDaCargaDaEtapa = 'DA_SERIE' | 'PERCENTUAL_WS';
export interface CargaDaEtapa {
  modo: ModoDaCargaDaEtapa;
  percentual?: number | null;
}

/** Meta de uma retomada do Rest-pause: exata (mínimo = máximo), faixa ou AMRAP, e a carga (obrigatória). */
export interface Retomada {
  repsMin?: number | null;
  repsMax?: number | null;
  amrap?: boolean | null;
  carga: CargaDaEtapa | null;
}

/** Técnicas de grupo de exercícios da sessão. */
export type TecnicaDeGrupo = 'SUPERSET' | 'AGONISTA_ANTAGONISTA' | 'TRI_SET' | 'GIANT_SET' | 'CIRCUITO' | 'PRE_EXAUSTAO' | 'POS_EXAUSTAO';

/**
 * Grupo de exercícios feitos em sequência. Os membros (`ExercicioPlano.grupoUid`) ficam um ao lado do outro na sessão.
 * `descansoAposSegundos` é o descanso depois de cada volta do grupo (não vale em pré/pós-exaustão, onde cada série
 * mantém o próprio descanso); `voltas` só conta no circuito.
 */
export interface Grupo {
  uid: string;
  tecnica: TecnicaDeGrupo;
  descansoAposSegundos: number | null;
  voltas: number | null;
}

/** Alternativa de troca do dia: cópia da biblioteca feita no salvar (o aluno lê offline). Herda séries, unidade e grupo do principal. */
export interface AlternativaDeExercicio {
  exercicioId: string;
  nome: string;
  videoUrl: string | null;
}

export interface ExercicioPlano {
  uid: string;
  exercicioId: string | null;
  nome: string;
  /** `CARDIO` troca a prescrição das séries por `Serie.cardio`. */
  modalidade: string | null;
  videoUrl: string | null;
  observacao: string | null;
  progressao: boolean;
  unidade: 'kg' | 'nenhuma';
  series: Serie[];
  /** Cadência em 4 partes (descida-pausa embaixo-subida-pausa em cima), ex.: "3-1-1-0"; nulo = sem cadência. */
  cadencia?: string | null;
  /** Segundos de isometria ("segure N s", no ponto que a observação disser); nulo = sem isometria. */
  isometriaSegundos?: number | null;
  /** Grupo da sessão a que o exercício pertence (`Sessao.grupos`); nulo = feito sozinho. */
  grupoUid?: string | null;
  /** Copiado da biblioteca na publicação (nunca digitado no plano); ausente em versão antiga ou exercício sem equipamento. */
  equipamento?: string | null;
  /** Até 3 trocas que o aluno pode fazer só naquele dia (`dominio/exercicioDoDia`); ausente = sem alternativa. */
  alternativas?: AlternativaDeExercicio[];
  /** Perfil de resistência de todas as séries; a série pode ter o próprio. */
  perfilDeResistencia?: PerfilPrescrito | null;
}

export interface Sessao {
  uid: string;
  nome: string;
  diaSemana: number | null;
  tipo: TipoSessao;
  frequenciaSemanal: number | null;
  observacao: string | null;
  /** Texto livre antigo: fica só como observação existente; a prescrição de cardio é a da série do exercício `CARDIO`. */
  cardio: string | null;
  exercicios: ExercicioPlano[];
  grupos: Grupo[];
}

/** Uma semana do treino separado por semanas (o nome na tela é "Semana N", pela posição). */
export interface SemanaDoTreino {
  sessoes: Sessao[];
}

/**
 * Treino por semanas (docs/planos/treino-semanas-14-12.md): com uma semana só, `sessoes` e sem `semanas`; com 2 a 8,
 * cada semana leva as suas em `semanas[i].sessoes` e `sessoes` fica vazia. Quem lê o plano inteiro usa
 * `todasAsSessoes` (`dominio/semanasDoTreino`), nunca `sessoes` direto.
 */
export interface ConteudoTreino {
  metodologia?: { id: string; nome: string; configuracao: Configuracao } | null;
  objetivo: string | null;
  orientacoes: string | null;
  sessoes: Sessao[];
  semanas?: SemanaDoTreino[];
}

/** Fatores e grupo atuais de um alimento da biblioteca (`GET /alimentos/fatores`), para a prévia da lista de compras. */
export interface FatoresDoAlimento {
  alimentoId: string;
  fatorCorrecao: number | null;
  fatorCoccao: number | null;
  grupo: string | null;
  /** Nome do alimento na biblioteca (vira o `nomeBiblioteca` da prévia, como a publicação faz). */
  nome?: string | null;
}

/**
 * Alimento que o aluno pode usar no lugar do item (D3, lote 3A): nome, quantidade equivalente (sugerida pelo editor,
 * editável), unidade e a kcal dessa quantidade (o aluno vê quando o modo de exibição mostra kcal; ausente nos antigos). Sem
 * macros: nunca soma no dia, na refeição nem na lista de compras.
 */
export interface SubstitutoDieta {
  alimentoId: string | null;
  nome: string;
  quantidade: number | null;
  unidade: UnidadeAlimento;
  kcal?: number | null;
  /** Macros da quantidade do substituto (para o aluno que marca "comi o substituto"); ausentes nos antigos. */
  proteina?: number | null;
  carboidrato?: number | null;
  gordura?: number | null;
}

export interface ItemDieta {
  uid: string;
  alimentoId: string | null;
  nome: string;
  quantidade: number | null;
  unidade: UnidadeAlimento;
  kcal: number | null;
  proteina: number | null;
  carboidrato: number | null;
  gordura: number | null;
  /** Fibra do item (g), calculada como os macros; nulo ou ausente (versão antiga) = "—", nunca zero; não entra na kcal. */
  fibra?: number | null;
  /** Observação do treinador sobre o alimento (até 300; vazio = nulo; ausente em versão antiga = nulo). Só se mostra: nada é calculado. */
  observacao?: string | null;
  manual: boolean;
  /**
   * Fatores do alimento da biblioteca, copiados pelo servidor ao publicar (só na versão publicada; no rascunho o que
   * houver é ignorado e regravado). Usados só na lista de compras do aluno. Nulo = não informado.
   */
  fatorCorrecao?: number | null;
  fatorCoccao?: number | null;
  /** Grupo do alimento, copiado pelo servidor ao publicar, como os fatores; agrupa a lista de compras. Nulo = sem grupo. */
  grupo?: string | null;
  /**
   * Medida caseira (D4, lote 3A): "colher de sopa" e quantas ("4"). `quantidade` continua sendo o peso real em g ou ml; a
   * medida só se mostra ("4 colheres de sopa (100 g)"). Nulas = sem medida.
   */
  medidaCaseira?: string | null;
  medidaCaseiraQtd?: number | null;
  /** Até 6 substitutos (D3); ausente ou vazia = nenhum. Nunca entram em total. */
  substitutos?: SubstitutoDieta[];
  /** Nome do alimento na biblioteca, gravado pelo servidor na publicação (nulo no manual); a lista de compras estima por ele. */
  nomeBiblioteca?: string | null;
}

export interface OpcaoRefeicao {
  uid: string;
  rotulo: string;
  itens: ItemDieta[];
}

export interface Refeicao {
  uid: string;
  nome: string;
  horario: string | null;
  observacao: string | null;
  /** Alternativas da refeição: o aluno escolhe uma (o total do dia usa só a primeira). */
  opcoes: OpcaoRefeicao[];
  /**
   * Modo de preparo (receita) que o treinador escreveu: texto livre até 2000 caracteres, com as quebras de linha.
   * Só se mostra; nada é calculado (sem rendimento, porção nem conversão). Nulo ou ausente = não aparece (opcional no
   * tipo para as fixtures que não o têm; `normalizarDieta` sempre o preenche).
   */
  modoDePreparo?: string | null;
}

export interface Suplemento {
  uid: string;
  nome: string;
  dose: string;
  horario: string;
  observacao: string;
  /** Link https do produto (copiado da biblioteca); nulo quando não há. */
  link: string | null;
  /** Cupom de desconto do produto (copiado da biblioteca, até 40); nulo ou ausente quando não há. */
  cupom?: string | null;
  /** O suplemento escolhido na biblioteca, para o alerta de alérgeno; ausente no escrito à mão. */
  alimentoId?: string | null;
}

/** Medicação ou ergogênico da dieta do aluno (dado sensível). Dose, horário e prescrição são texto do treinador. */
export interface ItemErgogenico {
  uid: string;
  nome: string;
  principioAtivo: string;
  concentracao: string;
  dose: string;
  horario: string;
  observacao: string;
  prescricao: string;
}

/**
 * Variação da dieta por dia da semana (ciclo de carbo): rótulo livre do treinador (até 40) e os dias em que vale
 * (1 = segunda ... 7 = domingo, o mesmo do treino). Orientações, suplementação, ergogênicos e água ficam na raiz do conteúdo.
 */
export interface VariacaoDaDieta {
  uid: string;
  rotulo: string;
  dias: number[];
  refeicoes: Refeicao[];
}

export interface ConteudoDieta {
  objetivo: string | null;
  dataInicio: string | null;
  profissional: string | null;
  /** Sem variações, as refeições valem nos 7 dias; com variações, a raiz fica vazia (o servidor recusa as duas juntas). */
  refeicoes: Refeicao[];
  /** Vazia = dieta sem variação; `normalizarDieta` sempre a preenche. */
  variacoes: VariacaoDaDieta[];
  orientacoes: { titulo: string; texto: string }[];
  observacoes: string | null;
  suplementacao: Suplemento[];
  /** Nulo para quem não tem ERGOGENICO_LER (a API não envia) e em modelos; lista para quem vê. */
  ergogenicos: ItemErgogenico[] | null;
  /** Água por dia que o treinador escreveu (0,1 a 20 L); nulo não aparece. Nada é calculado. */
  aguaLitros: number | null;
  /** O que o aluno vê dos valores (D1 de 14/12; tela, prévia e PDF). Ausente = `COMPLETO`; o editor sempre mostra tudo. */
  exibicaoValores?: ExibicaoValores;
}

/** Valores da dieta para o aluno: tudo, sem a kcal (macros e fibra ficam) ou só alimentos e quantidades. */
export type ExibicaoValores = 'COMPLETO' | 'SEM_KCAL' | 'SO_QUANTIDADES';

/** Mobilidade como a API entrega (campos de texto opcionais vêm nulos); o editor usa `dominio/mobilidade`. */
export interface ConteudoMobilidadeApi {
  orientacoes: string | null;
  secoes: { uid: string; titulo: string | null; itens: { uid: string; nome: string; prescricao: string | null; videoUrl: string | null; observacao?: string | null }[] }[];
}

export type TipoPlano = 'treino' | 'dieta' | 'mobilidade';

export interface PastaResumo {
  id: string;
  alunoId: string;
  titulo: string;
  inicio: string | null;
  fim: string | null;
  /** Instante em que o treinador finalizou a pasta; nulo = aberta. */
  concluidaEm: string | null;
  /**
   * O questionário do item "No fim do período" (nulo = vale o do aluno). shortcut: espelho para o app instalado sem OTA (D15);
   * o app novo lê `atualizacoes`. Sai no passo 5 de docs/planos/atualizacoes-recorrentes-11-12.md.
   */
  questionarioId?: string | null;
  /** O aluno já enviou alguma atualização desta pasta (quem lê só a pasta não lê as atualizações). */
  atualizacaoRespondida?: boolean;
  /** Menor data de liberação entre os planos agendados da pasta (bloco E); nulo = nenhum agendado ou resposta sem o cálculo. */
  liberarEm?: string | null;
  /** As atualizações vivas da pasta (V152); toda pasta nasce com a lista padrão da consultoria. */
  atualizacoes?: ItemDeAtualizacao[];
}

/** Frequência de uma atualização da pasta: no fim do período, a cada N semanas, todo mês (pelo dia do início) ou numa data. */
export type TipoDeAtualizacao = 'FIM' | 'SEMANAS' | 'MENSAL' | 'DATA';
/** Item de atualização da pasta; `questionarioId` nulo = vale o do aluno. `semanas` só em SEMANAS (1 a 12), `data` só em DATA. */
export interface ItemDeAtualizacao { id: string; tipo: TipoDeAtualizacao; semanas: number | null; data: string | null; questionarioId: string | null }
/** Item da lista padrão da consultoria (`atualizacoesPadrao`): sem data avulsa. */
export interface ItemDeAtualizacaoPadrao { tipo: Exclude<TipoDeAtualizacao, 'DATA'>; semanas?: number | null; questionarioId?: string | null }
/** `GET /pastas/{id}/atualizacoes`: cada ocorrência gravada da pasta, em ordem de data (a do fim tem sequência 0). */
export interface OcorrenciaDaPasta {
  id: string; itemId: string; sequencia: number; data: string; fase: FaseAtualizacao;
  diasParaData: number; diasDeAtraso: number; atrasoAte: string | null;
}

/** Pasta que o aluno está usando agora (a do treino ativo, senão a da dieta ativa); nula = nenhuma. */
export interface PastaVigenteResposta {
  pasta: PastaResumo | null;
}

/** Peso e observação são opcionais e vão para o registro de peso do aluno (a observação só com o peso). */
export interface FinalizarPastaRequest {
  data: string | null;
  pesoKg: number | null;
  observacao: string | null;
}

/**
 * Publicar tudo: `confirmarAvisos` tem o sentido da publicação de um plano só. `versoes` é obrigatório: `{planoId:
 * versao}` (a `versao` do `PlanoResumo`, o lock do rascunho) de cada plano pendente que a tela leu. Pendente com versão
 * diferente ou ausente = 409 `CONFLITO_EDICAO` e nada é publicado; pode ser `{}` só em pasta sem pendentes.
 */
export interface PublicarPastaRequest {
  confirmarAvisos: boolean;
  versoes: Record<string, number>;
  /** Uma data (`AAAA-MM-DD`, de amanhã em Brasília) para todos os planos publicados agora; ausente = libera na hora. */
  liberarEm?: string;
  /** Ausente = avisa o aluno. */
  avisarAluno?: boolean;
  /** A que veio no 422 `CONFIRMAR_AVISOS` da dieta com alerta de cuidado de saúde. */
  assinaturaDosAlertas?: string;
}

/** Versão que a pasta publicou de cada plano; `tipo` em minúsculas, como o prefixo dos erros (`treino.<caminho>`). */
export interface PlanoPublicadoNaPasta {
  tipo: TipoPlano;
  planoId: string;
  versao: number;
  /** Nulo = liberado na hora. */
  liberarEm?: string | null;
}

/** Plano que ficou como estava: já publicado e sem alteração no rascunho depois disso. */
export interface PlanoPuladoNaPasta {
  tipo: TipoPlano;
  planoId: string;
}

/** Listas vazias nas duas = nada a publicar. `pulados` traz só os tipos que a pessoa pode ler. */
export interface PublicarPastaResposta {
  publicados: PlanoPublicadoNaPasta[];
  pulados: PlanoPuladoNaPasta[];
}

/** O destino recebe uma pasta nova com este título e período (opcionais, como em `DadosPasta`). */
export interface CopiarPastaRequest {
  alunoId: string;
  titulo: string;
  inicio: string | null;
  fim: string | null;
}

/** Tipo que a cópia deixou de fora: hoje só a mobilidade, quando a funcionalidade não está no plano da consultoria. */
export interface PlanoPuladoNaCopia {
  tipo: TipoPlano;
  motivo: 'FUNCIONALIDADE_FORA_DO_PLANO';
}

/** A cópia leva a versão publicada de cada plano (o rascunho, se nunca foi publicado), sempre como rascunho no destino. */
export interface CopiarPastaResposta {
  pastaId: string;
  planos: { tipo: TipoPlano; planoId: string }[];
  pulados: PlanoPuladoNaCopia[];
}

/** Peso e data gravados pela atualização enviada da pasta; ambos `null` quando não há (nunca zero). */
export interface PesoSugeridoDaPasta {
  pesoKg: number | null;
  data: string | null;
}

/** `POST /planos-{tipo}/{id}/mover`. `origemVazia`: a pasta de onde o plano saiu ficou sem plano nenhum. */
export interface MoverPlanoResposta {
  plano: PlanoResumo;
  origemVazia: boolean;
}
export interface PlanoResumo {
  id: string;
  alunoId: string;
  /** Pasta do plano; `null` em plano criado antes das pastas. */
  pastaId: string | null;
  titulo: string;
  inicio: string | null;
  fim: string | null;
  ativo: boolean;
  /** 0 = nunca publicado. */
  versaoPublicada: number;
  publicadoEm: string | null;
  rascunhoAlteradoDepoisDePublicar: boolean;
  /** Lock otimista do rascunho. A rotina de liberação, "Alterar data" e "Liberar agora" também a sobem. */
  versao: number;
  /** Versão que o aluno vê (0 = nenhuma). */
  versaoLiberada?: number;
  /** Não nulo = há versão publicada agendada para este dia (Brasília): selo "Agendado para dd/mm". */
  liberarEm?: string | null;
  /** Avisar o aluno quando a versão agendada for liberada; só importa com `liberarEm`. */
  avisarNaLiberacao?: boolean;
}

export interface VersaoResumo {
  id: string;
  numero: number;
  publicadoEm: string;
}

export interface PlanoDetalhe<C> {
  /** Só o modelo do Planejamento tem (`dominio/modelos.detalheDoModelo`); plano de aluno não. */
  descricao?: string | null;
  plano: PlanoResumo;
  rascunho: C;
  versoes: VersaoResumo[];
}

/** Cópia de um plano para outro aluno: sempre rascunho, na pasta indicada ou numa pasta nova. */
export interface CopiaDePlano {
  pastaId: string;
  planoId: string;
}

export interface Problema {
  caminho: string;
  mensagem: string;
}

export interface ResultadoValidacao {
  erros: Problema[];
  avisos: Problema[];
}

// ---- Início e acompanhamento ----

export interface PainelTreinador {
  /** As quatro contagens de atualização: nulo sem `ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER` (nunca 0 no lugar da permissão). */
  atualizacoesParaRevisar: number | null;
  atualizacoesAtrasadas: number | null;
  atualizacoesAvisaramAtraso: number | null;
  atualizacoesProximas: number | null;
  alunosAtivos: number;
  /**
   * `avisoEnviadoEm`: instante do push de reengajamento deste sumiço (nulo ou ausente = não foi avisado). `dias`: há quantos dias
   * (do último registro ou, sem nenhum, do primeiro treino publicado, `planoDesde`, 14/12). Mais dias primeiro.
   */
  alunosSemRegistro: { id: string; nome: string; ultimoRegistro: string | null; avisoEnviadoEm?: string | null; planoDesde?: string | null; dias?: number }[];
  ultimasExecucoes: { aluno: { id: string; nome: string }; data: string; sessao: string; series: number }[];
  planosTerminando: { plano: { id: string; titulo: string }; aluno: { id: string; nome: string }; fim: string }[];
  /** Pastas a renovar (termina em até 7 dias ou já terminou, sem a seguinte; `precisaRenovar`): total sem teto. `null` sem `TREINO_LER`. */
  pastasARenovar: number | null;
  /** As mesmas pastas, até 20, do fim mais antigo ao mais novo; vazia sem `TREINO_LER`. */
  pastasParaRenovar: { pasta: { id: string; titulo: string }; aluno: { id: string; nome: string }; fim: string }[];
  /** Alunos ativos sem pasta vigente com período (grupo "Sem pasta com período"). `null` sem `TREINO_LER`. */
  alunosSemPastaComPeriodo: number | null;
  /** Total de `alunosSemRegistro`, sem o teto de 20. `null` sem `REGISTRO_LER`. */
  alunosSemRegistroTotal: number | null;
  /** Alunos ativos sem conta de acesso (`!temAcesso`); subconjunto de `alunosAtivos`. */
  alunosSemAcesso: number;
  /** Alunos inativos e não anonimizados, do mesmo escopo do `meus`; só o número. Nunca nulo (como `alunosAtivos`): 0 quando não há. */
  alunosInativos: number;
  /** Treinos concluídos (completos e parciais) nos últimos 7 dias, dos mesmos alunos; só o número. `null` com o retorno desligado ou sem `REGISTRO_LER`; 0 com o retorno ligado e nenhum. */
  sessoesConcluidas7Dias: number | null;
}

/**
 * `GET /numeros`: relatório da consultoria, só contagens (sem nomes). Seis meses, do mais antigo ao mais recente; o último
 * é o mês corrente (`parcial`, "até hoje"). `null` = sem dado (a tela mostra "—"); zero só quando a API manda 0.
 */
export interface MesDeNumeros {
  /** `AAAA-MM`. */
  mes: string;
  parcial: boolean;
  alunosAtivos: number | null;
  atualizacoesNoPrazo: number | null;
  atualizacoesAtrasadas: number | null;
}

/**
 * Uma linha da tabela da equipe em Números (supervisão, D1 e D16): um membro ativo, os alunos ativos dele **hoje** e o
 * limite ao lado (nulo = sem limite). As duas contagens de atualização ficam `null` sem `ATUALIZACAO_LER` +
 * `ALUNO_SENSIVEL_LER`. Nunca nome nem id de aluno.
 */
export interface LinhaDaEquipeNosNumeros {
  usuarioId: string;
  nome: string;
  alunosAtivos: number;
  limiteDeAlunos: number | null;
  atualizacoesAtrasadas: number | null;
  atualizacoesParaRevisar: number | null;
}

/** A linha "Sem responsável": alunos sem responsável ou com responsável que não é mais membro ativo. */
export interface SemResponsavelNosNumeros {
  alunosAtivos: number;
  atualizacoesAtrasadas: number | null;
  atualizacoesParaRevisar: number | null;
}

export interface NumerosDaConsultoria {
  meses: MesDeNumeros[];
  /** Só com `EQUIPE_LER` (D17); sem ela `null` (não lista vazia) e a seção some. */
  equipe: LinhaDaEquipeNosNumeros[] | null;
  semResponsavel: SemResponsavelNosNumeros | null;
}

export interface SerieFeita {
  id: string;
  serieUid: string;
  tipo: string;
  /** Papel do tipo da série na metodologia da versão executada; nulo no cardio ou com código fora dela; ausente em histórico de cache antigo. */
  papel?: 'AQUECIMENTO' | 'PREPARACAO' | 'TRABALHO' | 'POS_TRABALHO' | 'OUTRO' | null;
  trabalho: boolean;
  carga: number | null;
  unidade: string | null;
  repeticoes: number | null;
  concluida: boolean;
  observacao: string | null;
  /** Etapas registradas; nulo = registro da série inteira (ou antigo, sem detalhe). Com etapas, total e carga são do servidor. */
  etapas?: EtapaRegistrada[] | null;
  referenciaCarga?: number | null;
  referenciaOrigem?: OrigemDaReferencia | null;
  /** Registro em placas: quantas e o peso que cada uma tinha NAQUELE registro; a `carga` em kg é placas × peso. Nulos = em kg. */
  placas?: number | null;
  pesoDaPlacaKg?: number | null;
  /** Carga extra (base + adicional, cada um na unidade digitada): a `carga` em kg é a soma. Nulo/ausente = carga simples. */
  cargaExtra?: CargaExtra | null;
  /** Aparelho, ajustes e anilhas daquele dia (`dominio/aparelho`); nulo/ausente = sem aparelho ou sem `ALUNO_SENSIVEL_LER`. */
  montagem?: MontagemDoAparelho | null;
  /** O grupo de comparação: a máquina e, em registro antigo, a posição da alavanca, sem o nome (vem mesmo sem a permissão); nulo/ausente = sem informação. */
  perfilId?: string | null;
  /** O peso por ponto que o plano executado pedia nesta série; ausente = não pedia, foi outro exercício no lugar ou sem `ALUNO_SENSIVEL_LER`. */
  divisaoPedida?: PontoDaDivisao[] | null;
}

export interface DiaDeTreino {
  data: string;
  sessoes: {
    sessaoUid: string;
    sessao: string;
    planoVersaoId: string;
    /** Alguma série foi feita no plano antigo que ainda estava no aparelho (`dominio/planoConcluido`). */
    planoAnterior?: boolean;
    exercicios: { exercicioUid: string; exercicioId: string | null; nome: string; grupoMuscular?: string | null; series: SerieFeita[] }[];
  }[];
}

/** Um ponto por data e posição da alavanca de resistência. */
export interface ProgressoPonto {
  data: string;
  maiorCargaTrabalho: number | null;
  repeticoes: number | null;
  perfilId?: string | null;
  /** "Inclinado A · Perfil 5"; texto do aluno: nulo para quem não lê dado sensível. */
  perfil?: string | null;
}

// ---- Cuidados de saúde (V627; espelho de `CuidadoDtos.java`). Dado de saúde: só na tela, nunca em log, URL ou mensagem. ----

export type TipoDeCuidado =
  | 'ALERGIA_ALIMENTAR' | 'INTOLERANCIA' | 'OUTRA_ALERGIA' | 'LESAO' | 'DOR' | 'CONDICAO_DE_SAUDE' | 'CIRURGIA' | 'MEDICAMENTO'
  | 'GESTACAO_E_POS_PARTO' | 'OUTRA_RESTRICAO';
export type SituacaoDoCuidado = 'INFORMADO' | 'CONFIRMADO' | 'RESOLVIDO' | 'DESCARTADO';
export type NivelDoCuidado = 'NAO_USAR' | 'COM_CUIDADO' | 'SO_INFORMAR';
export type RegiaoDoCorpo =
  | 'OMBRO' | 'COTOVELO' | 'PUNHO' | 'CERVICAL' | 'TORACICA' | 'LOMBAR' | 'QUADRIL' | 'JOELHO' | 'TORNOZELO' | 'PE' | 'OUTRA';
export type LadoDoCorpo = 'DIREITO' | 'ESQUERDO' | 'AMBOS';
export type Alergeno =
  | 'TRIGO' | 'TRIGO_SARRACENO' | 'CENTEIO' | 'CEVADA' | 'AVEIA' | 'CRUSTACEOS' | 'OVOS' | 'PEIXES' | 'AMENDOIM' | 'SOJA' | 'LEITE' | 'AMENDOA'
  | 'AVELA' | 'CASTANHA_DE_CAJU' | 'CASTANHA_DO_PARA' | 'MACADAMIA' | 'NOZES' | 'PECA' | 'PISTACHE' | 'PINOLI'
  | 'CASTANHA_PORTUGUESA' | 'GERGELIM' | 'TREMOCO' | 'MOSTARDA' | 'AIPO' | 'MOLUSCOS' | 'LACTOSE' | 'GLUTEN';

/** Corpo do cadastro e da edição (a edição leva também a `versao` lida). A equipe só grava Confirmado e Resolvido. */
export interface DadosDoCuidado {
  tipo: TipoDeCuidado;
  codigo: Alergeno | null;
  alimentoId: string | null;
  catalogoAlimentoId: string | null;
  grupoDoAlimento: string | null;
  /** Em alergia alimentar é obrigatório. Com item escolhido o servidor grava o nome dele; sem item, vale o que vai aqui. */
  nomeDoAlimento: string | null;
  /** O detalhe, à parte do nome do alimento. */
  oQue: string | null;
  regiao: RegiaoDoCorpo | null;
  regiaoTexto: string | null;
  lado: LadoDoCorpo | null;
  gravidadeInformada: string | null;
  /** 0 a 10, só em dor. */
  intensidade: number | null;
  inicio: string | null;
  fim: string | null;
  situacao: 'CONFIRMADO' | 'RESOLVIDO';
  emRecuperacao: boolean;
  nivel: NivelDoCuidado | null;
  orientacao: string | null;
  /** Só a equipe vê. */
  anotacaoInterna: string | null;
  /** Só no cadastro: nasce ao abrir a folha e vai igual no reenvio, que não duplica. */
  pedidoId?: string;
}

export interface Cuidado extends Omit<DadosDoCuidado, 'situacao' | 'pedidoId'> {
  id: string;
  situacao: SituacaoDoCuidado;
  origem: OrigemDoCuidado;
  informadoPor: string | null;
  informadoEm: string;
  confirmadoEm: string | null;
  revisao: number;
  versao: number;
  /** Observação trazida da lesão antiga que o treinador ainda não revisou. */
  anotacaoARevisar?: boolean;
  /** Os "Senti dor" que caíram neste cuidado, do mais antigo para o mais novo. */
  relatos?: RelatoDeDor[];
  /** O texto que o aluno mandou e a equipe ainda não respondeu. */
  correcaoPedida?: string | null;
}

/** `FICHA`: a equipe; `ALUNO`: o aluno pelo app; `TREINO`: "Senti dor". */
export type OrigemDoCuidado = 'FICHA' | 'ALUNO' | 'TREINO';

export interface RelatoDeDor { em: string; intensidade: number; exercicio: string | null }

/** O que o aluno informa (`/aluno/cuidados`): sem nível, orientação nem anotação. */
export interface CuidadoInformado {
  tipo: TipoDeCuidado;
  codigo?: Alergeno | null;
  nomeDoAlimento?: string | null;
  oQue?: string | null;
  regiao?: RegiaoDoCorpo | null;
  regiaoTexto?: string | null;
  lado?: LadoDoCorpo | null;
  gravidadeInformada?: string | null;
  inicio?: string | null;
  versao?: number;
  pedidoId?: string;
}

/** A resposta do aluno: nunca a anotação interna, o nível nem o motivo do descarte. */
export interface CuidadoDoAluno {
  id: string;
  tipo: TipoDeCuidado;
  codigo: Alergeno | null;
  nomeDoAlimento: string | null;
  oQue: string | null;
  regiao: RegiaoDoCorpo | null;
  regiaoTexto: string | null;
  lado: LadoDoCorpo | null;
  gravidadeInformada: string | null;
  intensidade: number | null;
  inicio: string | null;
  situacao: SituacaoDoCuidado;
  orientacao: string | null;
  origem: OrigemDoCuidado;
  informadoPor: string | null;
  informadoEm: string;
  versao: number;
  correcaoPedida: boolean;
  grupoDoAlimento: string | null;
}

export interface DorRelatada {
  pedidoId: string;
  regiao: RegiaoDoCorpo;
  regiaoTexto: string | null;
  lado: LadoDoCorpo | null;
  intensidade: number;
  data: string;
  exercicioId: string | null;
}

export interface ParaRevisar {
  alunoId: string;
  alunoNome: string;
  motivo: 'FALTA_CONFIRMAR' | 'SENTI_DOR' | 'CORRECAO_PEDIDA' | 'LIBERACAO_VENCIDA';
  titulo: string;
  em: string;
}

export type AlvoDaOrientacao = 'ALERGENO' | 'REGIAO' | 'CONDICAO';
export type MarcaDeExercicio = 'IMPACTO' | 'ACIMA_DA_CABECA' | 'CARGA_NA_COLUNA';

export interface OrientacaoDeCuidado {
  alvoTipo: AlvoDaOrientacao;
  alvoCodigo: string;
  texto: string | null;
  nivelPadrao: NivelDoCuidado | null;
  evitar: string | null;
  preferir: string | null;
  evitarMarcas: MarcaDeExercicio[];
  /** Exercícios ligados (não vale para alérgeno): avisam como os da região. */
  evitarExercicios?: string[];
  preferirExercicios?: string[];
  versao: number;
}

export interface AlertasDoTreino {
  /** Quem não vê dados sensíveis recebe só os ids, sem motivo. */
  restrito: boolean;
  cuidados: {
    id: string; titulo: string; nivel: NivelDoCuidado | null; informadoPor: string | null; origem: OrigemDoCuidado; informadoEm: string;
    orientacao: string | null; orientacaoDaConsultoria: string | null;
    preferidos?: { exercicioId: string; nome: string }[];
  }[];
  /** Lesão ou dor em região sem exercício classificado: não gera aviso. */
  semAlerta: string[];
  exercicios: { exercicioId: string; naoUsar: boolean; motivos: MotivoNoAviso[] }[];
  /** Exercícios sem classificação: "Regiões não informadas". */
  semRegioes: string[];
  /** Movimentos da mobilidade a conferir; `nome` em minúsculas, sem espaço nas pontas. */
  movimentos?: { nome: string; naoUsar: boolean; motivos: MotivoNoAviso[] }[];
}

export interface MotivoNoAviso { cuidadoId: string; como: 'PRINCIPAL' | 'APOIO' | 'MARCA' | 'ITEM'; detalhe: string }

/** `GET /alunos/{id}/exportacao/anotacoes-internas`: só a equipe; nunca entregue ao aluno. */
export interface ExportacaoDasAnotacoes {
  alunoId: string;
  geradoEm: string;
  anotacoes: { cuidadoId: string; tipo: TipoDeCuidado; titulo: string; situacao: SituacaoDoCuidado; anotacaoInterna: string }[];
}

export interface LiberacaoMedica {
  id: string;
  data: string | null;
  validade: string | null;
  /** Só com anexo, que se baixa pela rota do arquivo. */
  arquivoTipo: 'PDF' | 'JPEG' | null;
  registradoPor: string | null;
  criadoEm: string;
}

export interface LiberacoesDoAluno {
  /** Sem o bucket ligado, só dá para registrar com a data. */
  arquivoHabilitado: boolean;
  liberacoes: LiberacaoMedica[];
}

export interface RegistroPeso {
  id: string;
  data: string;
  pesoKg: number;
  variacao: number | null;
  observacao: string | null;
  /** O próprio aluno informou (na atualização ou na anamnese): a equipe vê e não muda. */
  registradoPeloAluno?: boolean;
  /** Meta efetiva do aluno (a dele ou a da consultoria), igual em todos os itens; ausente = sem cor. */
  metaDoPeso?: MetaDoPeso;
  /** Meta de peso em kg do aluno, igual em todos os itens; nula = sem. Texto por `dominio/metaDoPesoNaFicha`. */
  metaDoPesoKg?: number | null;
}

// ---- Aluno ----

export interface TreinoAtual {
  planoId: string;
  versaoId: string;
  numero: number;
  titulo: string;
  inicio: string | null;
  fim: string | null;
  publicadoEm: string;
  conteudo: ConteudoTreino;
}

export interface UltimaCarga {
  carga: number | null;
  repeticoes: number | null;
  data: string;
  /** Em placas: o que foi feito ("6 placas") e o peso da placa daquele registro; nulos = em kg. */
  placas?: number | null;
  pesoDaPlacaKg?: number | null;
  /** Carga extra (base + adicional, cada um na unidade digitada): a `carga` em kg é a soma. Nulo/ausente = carga simples. */
  cargaExtra?: CargaExtra | null;
  /** Máquina e, em registro antigo, posição da alavanca naquele registro; nulo/ausente = sem informação. */
  perfilId?: string | null;
}

/**
 * Escolha kg ⇄ placas e peso da placa de um exercício do aluno (`GET /aluno/placas`, `GET /alunos/{id}/placas`). Vale em todos os
 * aparelhos do aluno. `pesoDaPlacaKg` nulo = ninguém informou (a conta usa 5 kg e o app avisa). `alteradoEm`: o mais novo vence.
 */
export interface PlacasDoExercicio {
  exercicioId: string;
  emPlacas: boolean;
  pesoDaPlacaKg: number | null;
  alteradoEm: string;
}

/** Exercício da biblioteca da consultoria na busca da troca livre do aluno (`GET /aluno/exercicios/busca`). */
export interface ExercicioParaTroca {
  id: string;
  nome: string;
  grupoMuscular: string | null;
  /** Mesma modalidade do exercício que ele substitui (cardio só por cardio): a API só devolve os compatíveis. */
  modalidade: string | null;
}

/** Pasta do aluno com plano publicado. `concluidaEm` nulo = ativa; `atual` = a do plano vigente (o do pacote offline). */
export interface PastaDoAluno {
  id: string;
  titulo: string;
  inicio: string | null;
  fim: string | null;
  concluidaEm: string | null;
  atual: boolean;
  temTreino: boolean;
  temDieta: boolean;
  /** Ausente em servidor anterior à mobilidade. */
  temMobilidade?: boolean;
}

/** Um alimento que o aluno não pode. `contem`: alérgenos da classificação do sistema; `sempre`: alergia ao próprio alimento ou ao grupo. */
export interface AlimentoComAlergeno {
  alimentoId: string;
  /** Ausente para quem não vê dados sensíveis (o nome diria o motivo). */
  nome?: string | null;
  contem: string[];
  sempre: string[];
  /** Nível "Não usar" (vermelho); senão "Com cuidado". */
  naoUsar: boolean;
}

/**
 * Alertas de alérgeno da dieta; calculado na hora, vai junto com a dieta e fica no aparelho. `alergias`: o que o alimento fora
 * da lista mostra como "Não conferido". `restrito`: equipe sem ALUNO_SENSIVEL_LER, vem sem o motivo. `grupos`: cuidado com um
 * grupo, para marcar o item escrito à mão. Não existe "não contém".
 */
export interface AlergenosDaDieta {
  restrito: boolean;
  alergias: string[];
  semAlerta: string[];
  alimentos: AlimentoComAlergeno[];
  /** Ausente no que foi guardado antes do campo. */
  grupos?: { grupo: string; naoUsar: boolean }[];
}

/** Treino, dieta e mobilidade publicados de uma pasta; cada um é nulo se a pasta não tem aquele tipo publicado. */
export interface PlanosDaPasta {
  pastaId: string;
  treino: TreinoAtual | null;
  dieta: VersaoDetalhe<ConteudoDieta> | null;
  /** Nulo = sem cuidado que marque alimento; ausente no que foi guardado antes do campo. */
  alergenos?: AlergenosDaDieta | null;
  /** Ausente em servidor anterior à mobilidade. */
  mobilidade?: VersaoDetalhe<ConteudoMobilidadeApi> | null;
}

/**
 * Configuração do pacote do aluno. `tipoTrabalho` é só o RÓTULO do tipo de trabalho ("WS") para os textos de % da WS: NUNCA
 * comparar com `Serie.tipo` (que é código); a série de trabalho é a de `carga.modo === 'CARGA_TRABALHO'`.
 */
export interface ConfiguracaoAluno {
  arredondamentoKg: number;
  regraDeProgressao?: RegraDeProgressao | null;
  tipoTrabalho: string;
  /** Falta em pacote salvo antes desta versão. */
  instrucoesTreino?: string | null;
}

/** Mais repetições já feitas com uma carga (recordes pessoais). */
export interface RepeticoesNaCarga {
  carga: number;
  repeticoes: number;
}

/** Os melhores valores de um exercício em séries simples (Engajamento 0.2, `dominio/recordesPessoais`). */
export interface MelhoresDoExercicio {
  maiorCarga: number;
  maiorVolume: number;
  /** Uma linha por carga, em ordem crescente. */
  repeticoesPorCarga: RepeticoesNaCarga[];
}

/**
 * Recordes no pacote: os melhores de antes de `ate` (hoje de Brasília quando o pacote foi gerado; exclusivo), por
 * `exercicioId` da biblioteca. Exercício sem série simples antes de `ate` não aparece.
 */
export interface RecordesDoPacote {
  ate: string;
  exercicios: Record<string, MelhoresDoExercicio>;
}

/** Uma série da última vez (coluna "Anterior", Engajamento 0.3): onde ela fica no exercício e o que foi registrado. */
export interface SerieAnterior {
  /** Código do tipo (`WORKING`...). */
  tipo: string;
  /** Ordem dentro do tipo no exercício (1 = a primeira série daquele tipo). */
  ordem: number;
  carga: number | null;
  repeticoes: number | null;
  /** Etapas (Cluster, Rest-pause); nulo = série registrada inteira. */
  etapas: EtapaRegistrada[] | null;
  /** Em placas: o que foi feito e o peso da placa daquele registro; nulos/ausentes = em kg. */
  placas?: number | null;
  pesoDaPlacaKg?: number | null;
  /** Carga extra (base + adicional, cada um na unidade digitada): a `carga` em kg é a soma. Nulo/ausente = carga simples. */
  cargaExtra?: CargaExtra | null;
  /** Aparelho, ajustes e anilhas daquele dia (`dominio/aparelho`); nulo/ausente = sem aparelho. */
  montagem?: MontagemDoAparelho | null;
}

/** A última vez de um exercício: a data e as séries feitas, na ordem do plano. */
export interface AnteriorDoExercicio {
  data: string;
  series: SerieAnterior[];
}

/** A última vez de cada exercício da biblioteca antes de `ate` (hoje de Brasília quando o pacote foi gerado). */
export interface AnterioresDoPacote {
  ate: string;
  exercicios: Record<string, AnteriorDoExercicio>;
}

/** Tudo o que o app guarda para o aluno treinar sem internet. `treino` nulo = sem plano publicado. */
export interface PainelAluno {
  /** Recordes pessoais (P10): ausente com "Concluir treino" desligado (`TREINOS_RETORNO_HABILITADO`). */
  recordes?: RecordesDoPacote;
  /** Coluna "Anterior" (Engajamento 0.3): ausente com "Concluir treino" desligado. */
  anteriores?: AnterioresDoPacote;
  /** Ausente nos pacotes anteriores ao check-in. */
  atualizacao?: Atualizacao | null;
  marca: Marca;
  aluno: { nome: string };
  treino: TreinoAtual | null;
  /** Por `exercicioId` da biblioteca: última carga em série de trabalho. */
  ultimasCargas: Record<string, UltimaCarga>;
  /** Por uid do exercicio livre (sem exercicioId). */
  ultimasCargasLivres?: Record<string, UltimaCarga>;
  /** `instrucoesTreino` falta em pacote salvo antes desta versão. */
  configuracao: ConfiguracaoAluno;
  /** Exercícios que o aluno não escolhe sozinho na troca (cuidado de saúde), sem o motivo; ausente sem nenhum. */
  exerciciosBloqueados?: string[];
  /** Por `exercicioId` do plano: o tipo do cardio. Sem a chave (pacote antigo, exercício sem tipo) o aluno escolhe no resumo. */
  tiposDeCardio?: Record<string, TipoDeCardio>;
  /**
   * Só no aparelho, nunca vem da API: há versão nova e `treino` ainda é a anterior, por causa do treino em andamento
   * (`dominio/pacoteNoTreino`). `terminar` são os `sessao|data` já começados; `treino` é o que entra depois.
   */
  retencao?: { terminar: string[]; treino: TreinoAtual };
  geradoEm: string;
}

// ---- Registro do cardio (docs/planos/cardio-registro-e-imagem.md; regras puras em `dominio/registroDeCardio`) ----

/** Lista própria do registro: a da biblioteca mais a caminhada. */
export type TipoDeRegistroDeCardio = TipoDeCardio | 'CAMINHADA';

/**
 * `POST /aluno/cardios` (`{registros}`, até 100, responde `LoteResponse`) e `GET /aluno/cardios?de=&ate=` (só os não
 * removidos). Do plano = `planoVersaoId`, `sessaoUid`, `exercicioUid` e `serieUid` (os quatro ou nenhum); avulso, só o `id`.
 */
export interface RegistroCardio {
  /** Gerado no aparelho. */
  id: string;
  data: string;
  tipo: TipoDeRegistroDeCardio;
  planoVersaoId?: string | null;
  sessaoUid?: string | null;
  exercicioUid?: string | null;
  serieUid?: string | null;
  exercicioId?: string | null;
  duracaoSeg: number;
  distanciaM?: number | null;
  inclinacao?: number | null;
  nivel?: number | null;
  andares?: number | null;
  /** Saúde. Com `BATIMENTO_E_CALORIAS_LIBERADOS` falso o app não mostra nem envia este e `calorias`. */
  batimentoMedio?: number | null;
  calorias?: number | null;
  esforco?: number | null;
  removido: boolean;
  alteradoNoAparelhoEm: string;
}

/** `GET /alunos/{alunoId}/cardios?de=&ate=`. `restrito` (sem `ALUNO_SENSIVEL_LER`) = batimento, calorias e esforço nulos. */
export interface CardioDoTreinador extends RegistroCardio {
  doPlano: boolean;
  exercicioNome: string | null;
  restrito: boolean;
  /** Cardio do plano feito no plano antigo que ainda estava no aparelho. */
  planoAnterior?: boolean;
  /** O que a versão executada pedia; nulo no avulso ou se o bloco não diz tempo nem distância. */
  pedido?: PedidoDoCardio | null;
}

/** Intervalado: `duracaoSeg` é o tempo total calculado (`tempoTotalDoBloco`). */
export interface PedidoDoCardio {
  duracaoSeg?: number | null;
  distanciaM?: number | null;
}

export interface VersaoDetalhe<C> {
  id: string;
  planoId: string;
  numero: number;
  titulo: string;
  inicio: string | null;
  fim: string | null;
  publicadoEm: string;
  conteudo: C;
}

/** `GET /atualizacoes/{id}/prescricao/{treino|dieta|mobilidade}`: a versão que o aluno via em `referencia` (o envio; sem envio, agora). `versao` nula = nada publicado na pasta até lá. */
export interface PrescricaoDaAtualizacao<C> {
  referencia: string;
  versao: VersaoDetalhe<C> | null;
  /** A versão publicada na mesma pasta agora (só para avisar que o plano mudou depois do envio); nula = nada publicado. */
  atual?: { planoId: string; numero: number } | null;
}

/**
 * Etapa de uma série registrada (bloco do Cluster, etapa inicial ou retomada do Rest-pause), pela posição na versão (1 a
 * N). Etapa ausente = ainda não feita; `NAO_REALIZADA` é explícita e sem números; repetições vazias = não informadas.
 */
export type SituacaoDaEtapa = 'FEITA' | 'NAO_REALIZADA';

export interface EtapaRegistrada {
  posicao: number;
  repeticoes: number | null;
  carga: number | null;
  situacao: SituacaoDaEtapa;
  /** A composição da carga desta etapa (série com etapas; a série em si não leva `cargaExtra`). `carga` é a soma em kg. */
  cargaExtra?: CargaExtra | null;
}

/** De onde veio a referência da carga congelada ao registrar a primeira etapa. */
export type OrigemDaReferencia = 'WS_ANTERIOR' | 'BASE_DO_DIA';

export interface RegistroEnvio {
  id: string;
  planoVersaoId: string;
  sessaoUid: string;
  exercicioUid: string;
  /** Exercício feito na série: o principal ou uma alternativa da versão (troca do dia); a API recusa outro. Nulo/ausente = o principal. */
  exercicioId?: string | null;
  serieUid: string;
  data: string;
  carga: number | null;
  repeticoes: number | null;
  concluida: boolean;
  observacao: string | null;
  alteradoNoAparelhoEm: string;
  /** Obrigatória nas séries com etapas (Cluster, Rest-pause), vazia = nada feito; nula nas outras. */
  etapas: EtapaRegistrada[] | null;
  referenciaCarga: number | null;
  referenciaOrigem: OrigemDaReferencia | null;
  /** Em placas: quantas e o peso da placa deste registro (sempre juntos); `carga` = placas × peso. Nulos = em kg. */
  placas?: number | null;
  pesoDaPlacaKg?: number | null;
  /** Carga extra (base + adicional, cada um na unidade digitada): a `carga` em kg é a soma. Nulo/ausente = carga simples. */
  cargaExtra?: CargaExtra | null;
  /** Aparelho, ajustes e anilhas daquele dia (`dominio/aparelho`); nulo/ausente = sem aparelho. */
  montagem?: MontagemDoAparelho | null;
}

/** Item da mobilidade marcado (ou desmarcado) no aparelho; o `id` nasce no aparelho e torna o reenvio idempotente. */
export interface RegistroMobilidadeEnvio {
  id: string;
  planoVersaoId: string;
  secaoUid: string;
  itemUid: string;
  data: string;
  feito: boolean;
  alteradoNoAparelhoEm: string;
}

/** O que o servidor devolve de um item: só a marca, sem id nem situação. */
export interface RegistroMobilidadeFeito {
  planoVersaoId: string;
  secaoUid: string;
  itemUid: string;
  data: string;
  feito: boolean;
  /** Marcado no plano antigo que ainda estava no aparelho. */
  planoAnterior?: boolean;
}

/** Uma marcação de água do dia (18/12, `docs/planos/agua-recipientes-18-12.md`): `hora` é instante ISO em UTC, `ml` 1 a 5000. */
export interface MarcacaoDeAgua {
  id: string;
  hora: string;
  ml: number;
}

/**
 * Água de um dia, como está no aparelho (em mililitros); `id` nasce no aparelho e torna o reenvio idempotente. Com
 * `registros`, o servidor grava a soma deles e troca a lista do dia inteira (`[]` zera o dia); sem o campo (dia gravado
 * antes das marcações), vale o `aguaMl` e as marcações guardadas ficam como estão.
 */
export interface RegistroAguaEnvio {
  id: string;
  data: string;
  aguaMl: number;
  registros?: MarcacaoDeAgua[];
  alteradoNoAparelhoEm: string;
}

/**
 * O que o servidor devolve da água: o dia, os mililitros (dia sem linha = não registrou, nunca zero) e as marcações. Se a
 * soma delas for menor que `aguaMl` (dia mexido por aparelho antigo), `aguaMl` é o total. Servidor antigo não manda `registros`.
 */
export interface AguaRegistrada {
  data: string;
  aguaMl: number;
  registros?: MarcacaoDeAgua[];
}

/** Um recipiente do aluno ("Copo · 250 ml"): `id` 1 a 64, `nome` 1 a 30 depois de aparar, `ml` 1 a 5000. */
export interface RecipienteDeAgua {
  id: string;
  nome: string;
  ml: number;
}

/**
 * `GET /aluno/agua/preferencia`: os recipientes na ordem da tela (até 3) e a meta do próprio aluno (500 a 10000 ml ou nula).
 * `metaDoTreinadorMl` é a meta que o treinador definiu no cadastro (100 a 20000 ml; nula ou ausente = nenhuma): SÓ LEITURA, o
 * aluno nunca a altera e ela nunca vai no `PUT`.
 */
export interface PreferenciaDeAgua {
  recipientes: RecipienteDeAgua[];
  metaMl: number | null;
  metaDoTreinadorMl?: number | null;
}

/** `PUT /aluno/agua/preferencia` (204): a lista inteira; o último `alteradoNoAparelhoEm` vence. Sem `metaDoTreinadorMl`. */
export interface PreferenciaDeAguaEnvio extends Omit<PreferenciaDeAgua, 'metaDoTreinadorMl'> {
  alteradoNoAparelhoEm: string;
}

/** `GET`/`PUT /alunos/{id}/agua/meta`: a meta de água que o treinador definiu para o aluno (sem meta, os dois campos vêm nulos). */
export interface MetaDeAguaDoTreinador {
  metaMl: number | null;
  atualizadaEm: string | null;
}

/**
 * Uma refeição que o aluno marcou como feita (marcação por refeição, 18/12). Os valores são os do momento da marcação (a
 * primeira opção da refeição): republicar a dieta não muda o que já foi marcado. Nunca vai a log.
 */
export interface RefeicaoMarcada {
  refeicaoUid: string;
  kcal: number | null;
  proteina: number | null;
  carboidrato: number | null;
  gordura: number | null;
}

/** Uma refeição planejada no dia da marcação (o que a dieta pedia), para a adesão sair sem reabrir a dieta de então. */
export interface RefeicaoDoDiaMarcado {
  uid: string;
  nome: string;
  itens: number;
}

/** As refeições marcadas de um dia, como estão no aparelho; `id` nasce no aparelho e torna o reenvio idempotente. O dia inteiro é um registro (o último a chegar vence). */
export interface MarcacaoDoDiaEnvio {
  id: string;
  data: string;
  refeicoesMarcadas: RefeicaoMarcada[];
  refeicoes: RefeicaoDoDiaMarcado[];
  alteradoNoAparelhoEm: string;
}

/** O que o servidor devolve de um dia (dia sem linha = não marcou, nunca zero). */
export interface MarcacaoDoDia {
  data: string;
  refeicoesMarcadas: RefeicaoMarcada[];
  refeicoes: RefeicaoDoDiaMarcado[];
}

/** `ativa` falsa = o aluno desligou "Marcar alimentos da dieta" (a ficha diz "não usa marcação", nunca 0%); sem linha, ligada. */
export interface MarcacoesDaDieta {
  ativa: boolean;
  dias: MarcacaoDoDia[];
}

export interface PreferenciaDeMarcacaoEnvio {
  ativa: boolean;
  alteradoNoAparelhoEm: string;
}

/** Treino concluído (ou reaberto) no aparelho; `id` nasce no aparelho e torna o reenvio idempotente. Reabrir é o mesmo registro com `concluida` falso. */
export interface RegistroSessaoConcluidaEnvio {
  id: string;
  planoVersaoId: string;
  sessaoUid: string;
  data: string;
  concluida: boolean;
  /** Nulo quando `concluida` é falso. */
  resultado: 'COMPLETA' | 'PARCIAL' | null;
  /** Segundos (60 a 21600) ou nulo; sempre nulo quando `concluida` é falso. */
  duracaoSegundos: number | null;
  /** Dado do aluno: nunca em log. Até 1000 (D3). */
  comentario: string | null;
  /** Nome do treino editado na conclusão (≤ 120); nulo = o da sessão. Ausente = não mexeu (servidor antigo ignora). */
  nome?: string | null;
  /** Instante ISO do início (editável); nulo = não informado. */
  inicioEm?: string | null;
  /** Esforço percebido, inteiro de 0 a 10; nulo = não informou. */
  esforco?: number | null;
  alteradoNoAparelhoEm: string;
}

/** O que o servidor devolve de uma conclusão: sem id nem situação. */
export interface SessaoConcluidaDoServidor {
  /** Id do aparelho (é o que o "Visto" usa); ausente na conclusão que ainda só existe no aparelho. */
  id?: string;
  planoVersaoId: string;
  sessaoUid: string;
  /** Nome da sessão na versão executada (o treinador lê); nulo se a versão não existe mais. */
  sessaoNome?: string | null;
  data: string;
  concluida: boolean;
  resultado: 'COMPLETA' | 'PARCIAL' | null;
  duracaoSegundos: number | null;
  comentario: string | null;
  /** Nome editado do treino; nulo = o da sessão (`sessaoNome`). */
  nome?: string | null;
  inicioEm?: string | null;
  esforco?: number | null;
  /** Há nota de exercício com texto naquela sessão e dia (vale mesmo sem `ALUNO_SENSIVEL_LER`; o texto não vem aqui). */
  comNota?: boolean;
  /** Quantas fotos e vídeos a sessão tem. */
  midias?: number;
  /** Quando o treinador marcou "Visto" (Engajamento 0.5); nulo = não marcou. */
  vistoEm?: string | null;
  /** Quem marcou o "Visto" (só na leitura do treinador); nulo se não foi visto ou se quem viu saiu da equipe. */
  vistoPorNome?: string | null;
  /**
   * O comentário geral ou alguma nota de exercício do treino menciona dor (a mesma lista das "Notas para ver", lida no servidor);
   * nulos sem `ALUNO_SENSIVEL_LER`. Só na leitura do treinador.
   */
  comentarioComDor?: boolean | null;
  notaComDor?: boolean | null;
  /** Séries marcadas e previstas na versão executada (nulo sem a versão): "3 de 21 séries". Só na leitura do treinador. */
  seriesFeitas?: number;
  seriesPrevistas?: number | null;
  /** A mídia da miniatura: a primeira foto ou, sem foto, o vídeo; nula sem mídia ou restrito. Só na leitura do treinador. */
  capa?: { id: string; tipo: MidiaDaSessao['tipo'] } | null;
  /**
   * Equipe sem `ALUNO_SENSIVEL_LER` (decisão de 30/11): comentário, esforço e mídias não vêm (`midias` 0) e as notas ficam só no
   * `comNota`; nome, data, duração e resultado continuam. Sempre falso para o aluno.
   */
  restrito?: boolean;
  /** Conclusão só de guia sem série: aparece concluída, mas não conta como treino com carga (frequência e total). */
  soGuia?: boolean;
}

// ---- Notas do exercício (D5): do aluno, ao treinador ----

/** Nota de um exercício num dia, como está no aparelho; `id` nasce no aparelho (idempotente). `texto` nulo = nota apagada. Dado do aluno: nunca em log. */
export interface RegistroNotaEnvio {
  id: string;
  planoVersaoId: string;
  sessaoUid: string;
  exercicioUid: string;
  /** Exercício da biblioteca do dia (a alternativa, se trocado); nulo = exercício livre. */
  exercicioId: string | null;
  data: string;
  texto: string | null;
  alteradoNoAparelhoEm: string;
}

/**
 * `GET /aluno/notas-de-exercicio?de&ate`. `vistoEm` = quando o treinador (que lê o texto) abriu o treino com a nota; nulo se
 * não abriu ou se o texto mudou depois. Só as notas do próprio aluno.
 */
export interface NotasDoAlunoResponse {
  notas: (RegistroNotaEnvio & { vistoEm?: string | null })[];
}

/** A última nota de cada exercício da biblioteca (até 200): o "Última vez" do aparelho. */
export interface UltimasNotasResponse {
  ultimas: { exercicioId: string; data: string; texto: string }[];
}

/** `GET /alunos/{id}/notas-de-exercicio?de&ate` (`REGISTRO_LER`); `texto` nulo sem `ALUNO_SENSIVEL_LER`. */
export interface NotaDoExercicioParaTreinador {
  id: string;
  sessaoUid: string;
  exercicioUid: string;
  exercicioId: string | null;
  exercicioNome: string | null;
  data: string;
  texto: string | null;
  /** O texto menciona dor (a lista das "Notas para ver"); nulo sem `ALUNO_SENSIVEL_LER`. */
  dor?: boolean | null;
}

/** `GET /alunos/{id}/sessoes-concluidas/{sessaoId}/comparacao` (`REGISTRO_LER`): o que o "Ver treino" junta às séries feitas. */
export interface ComparacaoDoTreino {
  /**
   * Todos os exercícios da sessão na versão executada, na ordem do plano, com o exercício do plano (o `principal`, não o da troca);
   * nulo sem a versão. `pedeRegistro` falso = só guia (aquecimento sem marcação): ficar sem série não é "não fez".
   */
  plano: { exercicioUid: string; exercicioId: string | null; nome: string; pedeRegistro: boolean }[] | null;
  /**
   * Por `exercicioUid` feito neste treino: a última carga de trabalho do MESMO exercício (o da biblioteca que o aluno fez; livre, o
   * `exercicioUid`) num dia anterior ao deste treino, pela regra das cargas do aluno (a maior do dia; no empate, mais repetições).
   */
  anteriores: Record<string, UltimaCarga>;
  /** `exercicioUid` com recorde neste treino, pela regra dos recordes pessoais contra tudo o que veio antes. */
  recordes: string[];
}

/** `POST /alunos/{id}/sessoes-concluidas/vistos` (`REGISTRO_REAGIR` + `ALUNO_SENSIVEL_LER`): treino com dor não é marcado e volta em `mantidasPorDor`. */
export interface TreinosMarcadosVistos {
  vistoEm: string;
  marcadas: string[];
  mantidasPorDor: string[];
}

export interface NotasDoExercicioParaTreinadorResponse {
  notas: NotaDoExercicioParaTreinador[];
  /** A regra de atenção "Nota no treino" vale para este aluno; nula com as regras de atenção desligadas no servidor. */
  regraNotaNoTreino?: boolean | null;
}

// ---- Mídia da sessão concluída (D6) ----

export interface MidiaDaSessao {
  id: string;
  tipo: 'FOTO' | 'VIDEO';
  ordem: number;
  tamanho: number;
  duracaoSegundos?: number | null;
}

export interface MidiasDaSessaoResponse {
  midias: MidiaDaSessao[];
}

/** `POST .../video/iniciar`. */
export interface IniciarVideoRequest {
  tamanho: number;
  contentType: string;
  duracaoSegundos: number;
}

/** O endereço de envio é do bucket: sem o token nem o cookie da API. `cabecalhos` vão como vierem. */
export interface IniciarVideoResponse {
  urlPut: string;
  cabecalhos: Record<string, string>;
  expiraEm: string;
}

/** Leitura curta do vídeo (`.../video/link`). */
export interface LinkDoVideo {
  url: string;
  expiraEm: string;
}

/** Um recorde batido (a mesma forma de `Recorde` de `dominio/recordesPessoais`). */
export interface RecordeBatido {
  tipo: 'MAIOR_CARGA' | 'MAIS_REPETICOES' | 'MAIOR_VOLUME';
  carga: number;
  repeticoes: number;
  valor: number;
}

/** Uma série com recorde nos últimos 7 dias (Engajamento 0.5). */
export interface SerieComRecorde {
  alunoId: string;
  alunoNome: string;
  data: string;
  exercicioId: string;
  exercicioNome: string;
  recordes: RecordeBatido[];
}

/** "Recordes da semana": período (`de` a `ate`), quantas séries bateram recorde e as mais recentes (até 50). */
export interface RecordesDaSemana {
  de: string;
  ate: string;
  total: number;
  series: SerieComRecorde[];
}

/** Uma série com recorde de um treino concluído: o exercício e o que bateu. */
export interface RecordeDoTreino {
  exercicioId: string;
  exercicioNome: string;
  recordes: RecordeBatido[];
}

/**
 * Um treino da lista do quadro "Concluídos" do Início (`GET /treinos-concluidos`, Frente 5). `sessao` é a mesma linha da ficha
 * (o "Ver treino" a abre como está); `sessaoDiaSemana` = dia fixo da sessão no plano (1 = segunda; nulo sem dia);
 * `seriesPrevistas` nulo = a versão não existe mais; `recordes` = séries com recorde (a conta do `/recordes/semana`);
 * `comObservacao` = o aluno deixou nota de exercício com texto ou, para quem tem `ALUNO_SENSIVEL_LER`, comentário geral (D15);
 * restrito, o comentário não conta.
 */
export interface TreinoConcluidoDaLista {
  aluno: { id: string; nome: string };
  sessao: SessaoConcluidaDoServidor;
  sessaoDiaSemana: number | null;
  seriesFeitas: number;
  seriesPrevistas: number | null;
  recordes: RecordeDoTreino[];
  comObservacao: boolean;
}

/**
 * Página da lista de treinos concluídos (página da API começa em 0). `totalDoPeriodo` = todos do período no escopo (o número do
 * cartão); `total` = os que passam nos filtros; `alunos` = quem concluiu algum treino no período (opções do filtro de aluno).
 */
export interface PaginaDeTreinosConcluidos {
  de: string;
  ate: string;
  totalDoPeriodo: number;
  total: number;
  pagina: number;
  tamanho: number;
  alunos: { id: string; nome: string }[];
  itens: TreinoConcluidoDaLista[];
}

/** Exercício de uma troca "só hoje": só o nome, como o plano publicado o guardou. */
export interface ExercicioDaTroca {
  exercicioId: string;
  nome: string | null;
}

/**
 * Troca de exercício lida das séries concluídas (`GET /alunos/{id}/trocas-de-exercicio`, `REGISTRO_LER`): o exercício do
 * plano (`principal`) e o que o aluno fez no lugar (`alternativa`), num dia. `vistoEm` nulo = o treinador ainda não viu.
 */
export interface TrocaDeExercicio {
  data: string;
  planoVersaoId: string;
  sessaoUid: string;
  sessao: string | null;
  exercicioUid: string;
  principal: ExercicioDaTroca;
  alternativa: ExercicioDaTroca;
  series: number;
  vistoEm: string | null;
}

export interface TrocasDeExercicio {
  de: string;
  ate: string;
  trocas: TrocaDeExercicio[];
}

/** Pendências do Início (`GET /trocas-de-exercicio/pendentes?meus=`): `total` sem visto e as mais recentes (até 50). */
export interface TrocasPendentes {
  de: string;
  ate: string;
  total: number;
  trocas: { alunoId: string; alunoNome: string; troca: TrocaDeExercicio }[];
}

/** Chave natural da troca, o corpo do `PUT`/`DELETE .../trocas-de-exercicio/visto`. */
export interface ChaveDaTroca {
  data: string;
  planoVersaoId: string;
  exercicioUid: string;
  alternativaId: string;
}

/** `totalConcluidos` = treinos concluídos do aluno em todo o histórico (não só na janela de `sessoes`). */
export interface SessoesConcluidasResponse {
  totalConcluidos: number;
  sessoes: SessaoConcluidaDoServidor[];
  /** Só na ficha: o último sinal de treino em andamento. */
  ultimoSinalAoVivoEm?: string | null;
}

export type SituacaoEnvio = 'ACEITO' | 'IGNORADO_ANTIGO' | 'RECUSADO';

export interface LoteResponse {
  /**
   * `codigo` só numa recusa tratada à parte (`SEM_SERIES_MARCADAS` na conclusão sem série, `dominio/conclusaoComSeries`,
   * definitiva como toda RECUSADO); nas outras é nulo.
   */
  resultados: { id: string; situacao: SituacaoEnvio; motivo: string | null; codigo?: string | null }[];
}

/**
 * `GET /aluno/mobilidade`: a versão vigente e a pasta dela (`pastaConcluidaEm` nulo = aberta ou sem pasta; `pastaAtual`),
 * para a tela não oferecer o plano anterior, mesmo sem internet (`dominio/planoConcluido.travadoPelaConclusao`).
 */
export interface MobilidadeAtual {
  mobilidade: VersaoDetalhe<ConteudoMobilidadeApi>;
  pastaConcluidaEm: string | null;
  pastaAtual: boolean;
}

/**
 * `GET /aluno/dieta`: a dieta vigente (nula = sem dieta publicada) e a pasta dela, como na mobilidade. `pastaAtual` falso =
 * dieta de outra pasta que não a atual; a tela Dieta só avisa com essa pasta concluída (`dietaDoPlanoAnterior`).
 */
export interface DietaAtual {
  dieta: VersaoDetalhe<ConteudoDieta> | null;
  pastaConcluidaEm: string | null;
  pastaAtual: boolean;
  /** Nulo = sem cuidado que marque alimento; ausente no que foi guardado antes do campo. */
  alergenos?: AlergenosDaDieta | null;
}

/** A dieta que o aparelho guarda: a versão com a pasta dela (ausente no que foi salvo antes do campo = sem faixa). */
export type DietaDoAluno = VersaoDetalhe<ConteudoDieta> & Partial<Omit<DietaAtual, 'dieta'>>;

/** A mobilidade que o aparelho guarda: a versão com a pasta dela (ausente no que foi salvo antes do campo = não trava). */
export type MobilidadeDoAluno = VersaoDetalhe<ConteudoMobilidadeApi> & Partial<Omit<MobilidadeAtual, 'mobilidade'>>;

export interface PastaModelo { id: string; nome: string; versao: number }
export type FaseAtualizacao = 'NENHUMA' | 'AVISO' | 'ABERTA' | 'ATRASADA' | 'ENVIADA' | 'REVISADA';
export type SituacaoAtualizacao = 'PARA_REVISAR' | 'ATRASADAS' | 'AVISARAM_ATRASO' | 'PROXIMAS';
/** NOTAS_POR_DIA = dia → nota; GRADE = linha → coluna; ENDERECO = campo do endereço → texto. */
export type RespostaAtualizacao = string | number | boolean | string[] | null | Record<string, number | null> | Record<string, string>;
export type RespostasAtualizacao = Record<string, RespostaAtualizacao>;
/** Mesmos valores de `TipoPergunta` no Java (`questionarios/TipoPergunta`). */
export type TipoPergunta = 'DATA_AUTOMATICA' | 'PESO' | 'NOTA' | 'TEXTO' | 'TEXTO_LONGO' | 'NOTAS_POR_DIA' | 'FOTOS'
  | 'ESCOLHA_UNICA' | 'MULTIPLA_ESCOLHA' | 'NUMERO' | 'SIM_NAO'
  | 'DATA' | 'TELEFONE' | 'EMAIL' | 'GRADE' | 'ENDERECO' | 'ACEITE' | 'INFORMATIVO' | 'ITENS_DO_PLANO'
  /** Só na anamnese; a resposta é `CuidadoInformado[]`. */
  | 'CUIDADOS_DE_SAUDE';
/** ITENS_DO_PLANO: de onde vêm os itens da lista (versão liberada da pasta e registros do aluno). */
export type FonteDeItens = 'ALIMENTOS_DA_DIETA' | 'EXERCICIOS_DO_TREINO' | 'DIAS_TREINADOS';
/** ITENS_DO_PLANO: se cada item leva um motivo escrito pelo aluno; ausente = `NENHUM`. */
export type MotivoDeItens = 'NENHUM' | 'OPCIONAL' | 'OBRIGATORIO';
/**
 * Item escolhido na pergunta ITENS_DO_PLANO. O aluno envia só `{id, motivo?}`; o servidor grava `{id, nome, motivo?}` com o
 * `nome` lido da lista (nunca o que o cliente mandou), e a resposta devolvida já traz o `nome`.
 */
export interface ItemEscolhido { id: string; motivo?: string | null; nome?: string }
/** ITENS_DO_PLANO guarda `ItemEscolhido[]` em `RespostasAtualizacao` pelos ajudantes `itensDaResposta` e `respostaDeItens` (`dominio/respostasAtualizacao`); o tipo da união não o inclui para não mexer na leitura das outras respostas. */
/** Item que o aluno pode escolher: `id` é o que vai no envio (uid do item no plano ou data ISO); `nome` é o texto legível. */
export interface ItemDaLista { id: string; nome: string }
/** Lista de cada fonte (a que o servidor aceita; o app a monta pelo pacote salvo e pelos registros locais). */
export type ItensDisponiveis = Partial<Record<FonteDeItens, readonly ItemDaLista[]>>;
/** Opção de escolha (com imagem opcional) e também linha/coluna da GRADE (sem imagem). */
export interface OpcaoPergunta { id: string; rotulo: string; imagemId?: string; valorNoCadastro?: string }
/**
 * Condição simples: a pergunta (ou seção) só aparece se a resposta da pergunta `perguntaId` (anterior, de escolha) for um
 * dos `valores` (ids de opção; `sim`/`nao` no SIM_NAO). Escondida não é obrigatória e a resposta dela não é enviada.
 */
export interface CondicaoPergunta { perguntaId: string; valores: string[] }
/**
 * Campo do cadastro que uma pergunta da anamnese alimenta (`questionarios/DestinoNoPerfil`): PESO (pergunta PESO →
 * registro de peso), OBJETIVO e CPF (pergunta TEXTO → objetivo ou CPF do aluno), TELEFONE (pergunta TELEFONE → telefone do
 * usuário do aluno), ENDERECO (pergunta ENDERECO → os 7 campos do endereço) e PROFISSAO (pergunta TEXTO → profissão,
 * o único que também vale na inscrição). Nome e e-mail nunca.
 */
export type DestinoNoPerfil = 'PESO' | 'ALTURA' | 'NOME' | 'EMAIL' | 'TELEFONE' | 'CPF' | 'ENDERECO' | 'DATA_NASCIMENTO' | 'SEXO' | 'OBJETIVO' | 'OBSERVACOES' | 'FOTO_PERFIL' | 'PROFISSAO';
export interface PerguntaAtualizacao {
  id: string;
  tipo: TipoPergunta;
  rotulo: string;
  obrigatoria: boolean;
  ajuda?: string;
  /** Vai para o resumo do treinador (até 4; só NOTA, NUMERO, SIM_NAO e ESCOLHA_UNICA). */
  destaque?: boolean;
  rotuloCurto?: string;
  ajudaAutomatica?: 'MEDIA_DIAS_TREINO';
  dias?: number[];
  opcoes?: OpcaoPergunta[];
  unidade?: string;
  /** NUMERO: faixa da resposta. NOTA: ponta de baixo (0 ou 1) e de cima (2 a 10); sem elas, 0 a 10. FOTOS: `max` = fotos aceitas (1 a 6; sem ele, 6). */
  min?: number;
  /** ITENS_DO_PLANO: itens por resposta (1 a 20; vazio ou fora da regra vale 20). */
  max?: number;
  casas?: number;
  /** ITENS_DO_PLANO: de onde vêm os itens (obrigatória), se cada item leva motivo (ausente = NENHUM) e a pergunta do motivo (até 60; só com motivo; vazia = "Motivo"). */
  fonte?: FonteDeItens;
  motivo?: MotivoDeItens;
  rotuloMotivo?: string;
  /** NOTA: texto curto embaixo das pontas da escala ("Nada", "Muito"); até 40 cada. */
  rotuloMin?: string;
  rotuloMax?: string;
  /** FOTOS: nomes dos lugares (1 a 40 caracteres, sem repetir, no máximo `max`/6); a foto de posição i é o lugar i e as fotos aceitas passam a ser `lugares.length`. */
  lugares?: string[];
  /** Imagem (PNG/JPEG da consultoria), vista pela API com token. */
  imagemId?: string;
  /** DATA: só hoje ou antes. */
  somentePassado?: boolean;
  /** GRADE. */
  linhas?: OpcaoPergunta[];
  colunas?: OpcaoPergunta[];
  /** ACEITE (obrigatório) e INFORMATIVO (opcional). */
  texto?: string;
  /** ACEITE: "Li e concordo...". */
  declaracao?: string;
  mostrarSe?: CondicaoPergunta;
  /** Só na anamnese: campo do cadastro que a resposta alimenta. */
  destino?: DestinoNoPerfil;
  /** PESO com destino: id da pergunta DATA ("só hoje ou antes") com a data da pesagem; sem ela, a data do envio. */
  destinoData?: string;
}
/**
 * `descricao`: texto da seção (até 4000), mostrado embaixo do título, com o mesmo formato simples do texto do INFORMATIVO e do
 * ACEITE (`dominio/textoFormatado`: `**negrito**`, `__sublinhado__`, quebras de linha).
 */
export interface SecaoAtualizacao { uid?: string; titulo: string; descricao?: string; perguntas: PerguntaAtualizacao[]; mostrarSe?: CondicaoPergunta }
/** Conteúdo (formato 2) de um questionário: o rascunho e cada versão publicada. */
export interface ConteudoQuestionario { formato?: number; instrucoes: string[]; secoes: SecaoAtualizacao[] }
export interface Atualizacao {
  /** Id da ocorrência; nulo só sem pasta vigente com período (e na cópia salva pelo app antes da V153). */
  id: string | null;
  pastaId: string | null;
  /** A ocorrência: o item (frequência) e a sequência dele (0 no fim do período). Ausentes na API antiga. */
  itemId?: string | null;
  tipo?: TipoDeAtualizacao | null;
  semanas?: number | null;
  sequencia?: number | null;
  /** Questionário respondido (só para a equipe; nulo para o aluno). */
  questionarioId?: string | null;
  /** Só para o aluno: as outras não enviadas que já abriram ou atrasaram, mais a próxima de cada item. */
  outras?: OutraAtualizacao[] | null;
  alunoId: string;
  nomeAluno: string | null;
  dataAtualizacao: string | null;
  fase: FaseAtualizacao;
  diasParaData: number;
  diasDeAtraso: number;
  atrasoAte: string | null;
  atrasoMotivo: string | null;
  /** Número da versão do questionário em uso (0 sem pasta). */
  questionarioVersaoNumero: number;
  /** Versão do questionário em uso (a fixada no envio, ou a que vale hoje enquanto aberta); nula sem pasta. */
  questionarioVersaoId: string | null;
  questionarioNome: string | null;
  modelo: ConteudoQuestionario | null;
  respostas: RespostasAtualizacao | null;
  enviadaEm: string | null;
  feedback: { texto: string; em: string; editadoEm: string | null; naoLido: boolean; nomeAutor?: string | null } | null;
  versao: number | null;
  resumo: { diasComTreino: number; mediaDiasPorSemana: number | null; pesoAnterior: number | null } | null;
  /** Só no detalhe do treinador (`GET /atualizacoes/{id}`): os fatos que bateram nas regras de atenção no envio. Nulo ou ausente para o aluno, sem regra ou com a chave desligada. */
  atencao?: FatoDeAtencao[] | null;
}
/**
 * `GET /alunos/{id}/atualizacoes/evolucao`: respostas NOTA e NUMERO das últimas `limite` atualizações enviadas ou
 * revisadas, uma série por id de pergunta (rótulo, unidade e casas da versão mais recente). Sem resposta não é ponto.
 */
export interface PontoDeResposta { atualizacaoId: string; data: string; valor: number }
export interface SerieDeResposta {
  perguntaId: string;
  tipo: 'NOTA' | 'NUMERO';
  rotulo: string;
  rotuloCurto: string | null;
  unidade: string | null;
  casas: number | null;
  /** Escala da NOTA na versão mais recente (0 a 10 quando a pergunta não traz); nulos no NUMERO. */
  min: number | null;
  max: number | null;
  /** Do mais antigo ao mais novo. */
  pontos: PontoDeResposta[];
}
export interface EvolucaoRespostas { limite: number; atualizacoes: number; series: SerieDeResposta[] }
/**
 * `GET /alunos/{id}/atividade-recente?limite=5` (padrão 5, de 1 a 20): os últimos acontecimentos do aluno, do mais novo ao mais
 * antigo. Título fixo da API (nunca peso, resposta, lesão nem nome de exercício). `ATUALIZACAO_ENVIADA` já inclui o peso e as
 * fotos enviados com ela. `destino` só existe onde há tela de detalhe: a atualização (`/treinador/atualizacoes/[id]`) ou a pasta
 * (`?pastaId=` da ficha).
 */
export type TipoDeAtividade = 'ATUALIZACAO_ENVIADA' | 'TREINO_CONCLUIDO' | 'PLANO_PUBLICADO' | 'PESO_REGISTRADO';
export interface DestinoDeAtividade { tipo: 'ATUALIZACAO' | 'PASTA'; id: string }
export interface ItemDeAtividade { tipo: TipoDeAtividade; titulo: string; quando: string; destino: DestinoDeAtividade | null }
export interface AtividadeRecente { itens: ItemDeAtividade[] }
/** `GET /aluno/fotos/configuracao`: o que o servidor aceita (os limites também valem lá). */
export interface ConfiguracaoDeFotos { habilitado: boolean; maximoPorPergunta: number; bytesMaximo: number; porDia: number }
/** Outra ocorrência do aluno, além da que ele responde agora (`Atualizacao.outras`). */
export interface OutraAtualizacao { id: string; data: string; atrasoAte: string | null; fase: FaseAtualizacao; tipo: TipoDeAtualizacao; semanas: number | null }
/** Item das listas do treinador (`GET /atualizacoes`): sem modelo, respostas nem resumo, que só vêm no detalhe. */
export type AtualizacaoDaLista = Pick<Atualizacao, 'id' | 'pastaId' | 'alunoId' | 'nomeAluno' | 'dataAtualizacao' | 'fase' | 'diasParaData' | 'diasDeAtraso' | 'atrasoAte' | 'tipo' | 'semanas'> & {
  /** Quantos pontos de atenção a atualização teve no envio; nulo sem permissão ou com a chave desligada (nunca 0 inventado). */
  pontosDeAtencao?: number | null;
  /** Enviada de uma pasta que não é mais a vigente (só em "Para revisar"); a lista diz "Plano anterior". */
  pastaAnterior?: boolean;
  /** Responsável do aluno (id de membro); nulo sem responsável. */
  responsavelId?: string | null;
  fimDaPasta?: string | null;
  /** Quando o aluno enviou; nulo sem envio. */
  enviadaEm?: string | null;
  /** Só nos itens de `/pagina`: o início da pasta e os pontos descritos (nulo sem envio ou com a chave desligada). */
  inicioDaPasta?: string | null;
  /** Dias com treino registrado no período da atualização; só nos itens de `/pagina`, nulo sem envio. */
  diasComTreino?: number | null;
  atencao?: PontoDaLista[] | null;
};
/** Um ponto de atenção na linha da lista: o fato e o rótulo da pergunta na versão respondida (nulo sem pergunta ou fora dela). */
export type PontoDaLista = Pick<FatoDeAtencao, 'tipo' | 'perguntaId' | 'limiteVigente' | 'valorObservado'> & { rotulo: string | null };
/** Uma página de `GET /atualizacoes/pagina`; `total` é o da situação com os mesmos filtros e `variosResponsaveis`, o da lista inteira. */
export interface PaginaDeAtualizacoes { itens: AtualizacaoDaLista[]; total: number; variosResponsaveis?: boolean }
/** Ordem de `GET /atualizacoes/pagina`; sem ela, pela data da atualização. */
export type OrdemDasAtualizacoes = 'ENVIO' | 'FIM_DA_PASTA' | 'NOME';

/**
 * Regras de atenção do treinador (`docs/planos/regras-de-atencao.md`, R1 a R9 e C1 a C8). O servidor avalia no envio e
 * congela o resultado; o app só mostra (nunca reavalia nem sugere número). Regras puras em `dominio/regrasDeAtencao` e
 * `dominio/pontosDeAtencao`.
 */
export type TipoDeRegraDeAtencao = 'NOTA_ABAIXO' | 'NOTA_CAIU' | 'SIM' | 'PESO_MUDOU' | 'POUCOS_TREINOS' | 'ITEM_MARCADO' | 'NOTA_NO_TREINO' | 'PAGAMENTO_ATRASADO' | 'NOTA_BAIXA';
/** Tipo da pergunta que uma regra pode usar (NOTA_ABAIXO = NOTA, SIM = SIM_NAO, ITEM_MARCADO = ITENS_DO_PLANO). */
export type TipoDePerguntaDaRegra = 'NOTA' | 'SIM_NAO' | 'ITENS_DO_PLANO';
/** Uma regra gravada. `perguntaId` só nos tipos com pergunta e `limite` só nos tipos com número; desligada = `ativa:false`. */
export interface RegraDeAtencao {
  id: string;
  tipo: TipoDeRegraDeAtencao;
  perguntaId: string | null;
  limite: number | null;
  ativa: boolean;
  /** Etapa 2: quantos alunos têm exceção nesta regra (só a contagem). */
  alunosComExcecao?: number | null;
}
/** Pergunta que a tela oferece (C2): NOTA, SIM_NAO e ITENS_DO_PLANO dos questionários de atualização publicados e ativos. */
export interface PerguntaDaRegra {
  perguntaId: string;
  tipo: TipoDePerguntaDaRegra;
  rotulo: string;
  /** Escala da NOTA; nula nos outros tipos. */
  escala: { min: number; max: number } | null;
  questionarios: { id: string; nome: string }[];
}
/**
 * Reengajamento automático: `GET /reengajamento/configuracao` e o `PUT` (`MARCA_ALTERAR` + Administrador), que recebe e
 * responde o mesmo formato; versão velha = 409 `CONFLITO_EDICAO`. Regras do texto em `dominio/reengajamento`.
 */
export interface ReengajamentoConfiguracao {
  ligado: boolean;
  /** Dias sem registro antes do aviso (as opções do cartão "Sem registro há N dias"). */
  dias: number;
  /** Até 300 caracteres; só `{primeiro_nome}` e `{consultoria}`. */
  texto: string;
  /** Nula enquanto a consultoria nunca salvou (o GET traz o padrão); vai de volta como veio. */
  versao: number | null;
}
/** `GET /regras-de-atencao` (`ATUALIZACAO_LER`); o `PUT` responde igual. */
export interface RegrasDeAtencaoResposta {
  versao: number;
  /** Máximo de regras por consultoria (50). */
  teto: number;
  regras: RegraDeAtencao[];
  perguntas: PerguntaDaRegra[];
}
/** Uma regra no corpo do lote: sem `id` = nova; regra gravada que sai do corpo é apagada (com as exceções). */
export interface RegraDeAtencaoEnvio {
  id?: string;
  tipo: TipoDeRegraDeAtencao;
  perguntaId: string | null;
  limite: number | null;
  ativa: boolean;
}
/** `PUT /regras-de-atencao` (`REGRA_ATENCAO_ALTERAR`): lote atômico; 409 `CONFLITO_EDICAO` pela versão, 422 `REGRA_INVALIDA` em `regras[i].perguntaId|limite`. */
export interface SalvarRegrasDeAtencao { versao: number; regras: RegraDeAtencaoEnvio[] }
/**
 * Um fato gravado no envio (R3, R4, C6). `perguntaId`: a pergunta da regra; no PESO_MUDOU, a pergunta PESO quando o peso veio
 * dela, senão nulo; no POUCOS_TREINOS, nulo. `valorObservado` com sinal, nulo no SIM e no ITEM_MARCADO.
 */
export interface FatoDeAtencao {
  tipo: TipoDeRegraDeAtencao;
  perguntaId: string | null;
  limiteVigente: number | null;
  valorObservado: number | null;
  /** Nomes dos itens marcados (ITEM_MARCADO), se a API os mandar; senão o app lê da resposta. */
  itensMarcados?: string[] | null;
}
/** `GET|PUT /eu/preferencias-de-push`: os avisos no celular do membro da equipe (pontos de atenção, interessados e retornos). */
export interface PreferenciasDePush { atencao: boolean; inscricao: boolean; inscricaoPaga: boolean; retornos: boolean }
/** `GET|PUT /notificacoes/preferencias`: o que o membro quer ver no próprio sino. */
export interface PreferenciasDoSino { atraso: boolean; mensagem: boolean; contrato: boolean; cobrancaPaga: boolean; interessado: boolean }
/** `GET|PUT /aluno/preferencias-de-push`: o lembrete diário da aluna (V214). `lembreteDisponivel` falso = não oferecer. */
export interface PreferenciaDoLembrete { lembreteDiario: boolean; lembreteDisponivel: boolean }
/** Etapa 2 (C8): a exceção do aluno numa regra; nula = vale a regra geral. */
export interface ExcecaoDaRegra { ativa: boolean; limite: number | null; versao?: number | null }
/** Etapa 2: `GET /alunos/{id}/regras-de-atencao` (`ATUALIZACAO_LER` + `ALUNO_SENSIVEL_LER`): as regras ligadas e a exceção do aluno. */
export interface RegraDoAluno {
  regraId: string;
  tipo: TipoDeRegraDeAtencao;
  perguntaId: string | null;
  /** O número da regra geral. */
  limite: number | null;
  excecao: ExcecaoDaRegra | null;
}
export interface RegrasDoAlunoResposta { regras: RegraDoAluno[] }
/** Etapa 2: `PUT /alunos/{id}/regras-de-atencao/{regraId}` (`REGRA_ATENCAO_ALTERAR` + `ALUNO_ALTERAR`). */
export interface SalvarRegraDoAluno { ativa: boolean; limite: number | null; versao?: number | null }

/** Gestão dos questionários (`questionarios/dto/QuestionarioDtos`). */
export type OrigemQuestionario = 'VAZIO' | 'FABRICA';
/** Check-in de cada período ou anamnese atribuída ao aluno. */
export type FinalidadeQuestionario = 'ATUALIZACAO' | 'ANAMNESE' | 'INSCRICAO';
export interface UsoQuestionario { alunos: number; pastas: number; envios: number }
export interface QuestionarioResumo {
  id: string; nome: string; descricao: string | null; finalidade: FinalidadeQuestionario; padrao: boolean; arquivado: boolean;
  /** 0 = nunca publicado. */
  versaoPublicada: number; publicadoEm: string | null; alteradoDesdePublicacao: boolean;
  rascunhoAlteradoEm: string | null; uso: UsoQuestionario | null;
  /** Link público (só finalidade INSCRICAO; a escrita é de `/questionarios/{id}/link`, com `INSCRICAO_ALTERAR`). */
  codigoPublico?: string | null; publicoAberto?: boolean | null; responsavelPadraoId?: string | null; proximoQuestionarioId?: string | null;
  textoApresentacao?: string | null; camposOcultos?: string[]; linkVersao?: number;
}
export interface QuestionarioDetalhe extends QuestionarioResumo {
  /** Trava otimista do rascunho. */
  versao: number; rascunho: ConteudoQuestionario; versoes: { numero: number; publicadoEm: string }[];
}
export interface OpcaoQuestionario { id: string; nome: string; padrao: boolean }
/** Modelos prontos do servidor (`ModelosDeQuestionarioFabrica`): cria o rascunho já preenchido. `PADRAO` = o de sempre da finalidade. */
export type ModeloDeFabrica = 'PADRAO' | 'ANAMNESE_COMPLETA' | 'ANAMNESE_ESSENCIAL' | 'INSCRICAO_CAPTACAO' | 'INSCRICAO_FICHA_RAPIDA';
export interface CriarQuestionarioRequest {
  nome: string; descricao: string | null; origem: OrigemQuestionario; finalidade: FinalidadeQuestionario;
  /** Só com `origem: 'FABRICA'`; ausente = `PADRAO`. */
  modeloFabrica?: ModeloDeFabrica;
}

/** Anamnese atribuída ao aluno (`anamneses/AnamneseDtos`). A versão do questionário é a da atribuição e nunca muda. */
export type SituacaoAnamnese = 'PENDENTE' | 'ENVIADA' | 'REVISADA' | 'DISPENSADA';
export interface AnamneseResumo {
  id: string; situacao: SituacaoAnamnese; questionarioNome: string; questionarioVersaoNumero: number;
  atribuidaEm: string; enviadaEm: string | null; revisadaEm: string | null; dispensadaEm: string | null;
  dispensaMotivo: string | null; versao: number;
  /** Alterações do cadastro propostas pela anamnese e ainda não aplicadas nem descartadas. */
  alteracoesParaRevisar: number;
}
export type SituacaoAlteracaoDoCadastro = 'PENDENTE' | 'APLICADA' | 'DESCARTADA';
/** Valor de uma alteração do cadastro: `{texto}` no objetivo, CPF e telefone, `{pesoKg, data}` no peso, `{endereco}` no endereço. */
export interface ValorDoCadastro { texto?: string; pesoKg?: number; data?: string; endereco?: EnderecoDoAluno; numero?: number; fotoId?: string }
/**
 * O que a anamnese fez no cadastro (`AnamneseDtos.AlteracaoDoCadastro`): PENDENTE = o cadastro tinha outro valor
 * (`valorAtual`), APLICADA (`automatica` = campo vazio preenchido no envio) ou DESCARTADA. Só para a equipe.
 */
export interface AlteracaoDoCadastro {
  id: string; destino: DestinoNoPerfil; perguntaId: string; valor: ValorDoCadastro; valorAtual: ValorDoCadastro | null;
  situacao: SituacaoAlteracaoDoCadastro; automatica: boolean; criadaEm: string; resolvidaEm: string | null; resolvidaPorNome: string | null;
}
/**
 * `POST /alunos/{id}/anamneses` (e a atribuição do aceite): a anamnese e o link de uso único `APP_URL/anamnese#codigo=...`
 * (`no-store`; o código só aparece aqui e em `POST /anamneses/{id}/link`: nunca em log, caminho ou query).
 */
export interface AnamneseAtribuida { anamnese: AnamneseDetalhe; link: string }
/** `POST /anamneses/{id}/link`: gera ou renova o link de uma anamnese `PENDENTE` (o anterior deixa de valer). */
export interface LinkDaAnamnese { link: string }
/** Nas rotas do aluno, nome do questionário, nomes da equipe e motivo vêm nulos. */
export interface AnamneseDetalhe {
  id: string; alunoId: string; nomeAluno: string | null; situacao: SituacaoAnamnese; questionarioVersaoId: string;
  questionarioVersaoNumero: number; questionarioNome: string | null; modelo: ConteudoQuestionario;
  respostas: RespostasAtualizacao; atribuidaEm: string; atribuidaPorNome: string | null; enviadaEm: string | null;
  revisadaEm: string | null; revisadaPorNome: string | null; dispensadaEm: string | null; dispensadaPorNome: string | null;
  dispensaMotivo: string | null; versao: number;
  /** Só para a equipe (nulo nas rotas do aluno). */
  alteracoes: AlteracaoDoCadastro[] | null;
}
export interface SalvarQuestionarioRequest {
  nome: string;
  descricao: string | null;
  conteudo: ConteudoQuestionario;
  versao: number;
  proximoQuestionarioId?: string | null;
}
export interface ConteudoPastaModelo { planos: { titulo: string; treino: ConteudoTreino | null; dieta: ConteudoDieta | null; mobilidade?: ConteudoMobilidadeApi | null }[] }

export type PeriodicidadeDaConta = 'MENSAL' | 'TRIMESTRAL' | 'SEMESTRAL' | 'ANUAL';
export type SituacaoComercial = 'TRIAL' | 'ATIVA' | 'INADIMPLENTE' | 'BLOQUEADA' | 'CANCELADA';
export type SituacaoDaCobranca = 'ABERTA' | 'PAGA' | 'CANCELADA' | 'ISENTA';
export interface ContatoDaConta { nome: string | null; email: string | null; telefone: string | null; principal: boolean }
export interface EnderecoDaConta {
  logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null;
  cidade: string | null; uf: string | null; cep: string | null;
}
export interface CobrancaDaConta {
  id: string; competenciaInicio: string; competenciaFim: string; vencimento: string; valor: number;
  situacao: SituacaoDaCobranca; vencida: boolean; pagoEm: string | null;
}
/** `GET /minha-conta`. `previa` = dados de demonstração das tabelas locais (a Central ainda não está ligada). */
export interface MinhaConta {
  cliente: { nome: string | null; documento: string | null; endereco: EnderecoDaConta | null; contatos: ContatoDaConta[] };
  contratacao: {
    planoNome: string | null; periodicidade: PeriodicidadeDaConta | null; valor: number | null; diaVencimento: number | null;
    inicio: string | null; vigenteAte: string | null; situacaoComercial: SituacaoComercial | null;
    nomeInstancia: string | null; adicionais: { nome: string; quantidade: number }[];
  };
  cobrancas: CobrancaDaConta[];
  previa: boolean;
}
export type EstadoDoConsumo = 'SEM_LIMITE_CONFIGURADO' | 'DISPONIVEL' | 'ATENCAO' | 'ATINGIDO' | 'EXCEDIDO';
export interface ItemDoConsumo {
  codigo: string; nome: string; usado: number; limite: number | null; disponivel: number | null; unidade: string;
  estado: EstadoDoConsumo;
}
/** `GET /minha-conta/consumo`. */
export interface ConsumoDoPlano {
  planoNome: string | null; versaoDireitos: number | null; direitosConfirmadosEm: string | null; consultadoEm: string;
  itens: ItemDoConsumo[];
}

/** Suplemento da biblioteca: só nome, marca, categoria, porção, sabores, link e cupom. Sem valor nutricional nem dose. */
export interface SuplementoDaBiblioteca {
  id: string;
  nome: string;
  marca: string | null;
  categoria: string | null;
  porcao: string | null;
  porcoesPorEmbalagem: string | null;
  sabores: string[];
  link: string | null;
  /** Texto livre até 40 caracteres, opcional; mais que isso a API responde 422 no campo `cupom`. */
  cupom: string | null;
}
export type SuplementoDaBibliotecaRequest = Omit<SuplementoDaBiblioteca, 'id'>;

/**
 * Item da biblioteca de medicação e ergogênicos (dado sensível, só com ERGOGENICO_LER): o que está no rótulo.
 * Sem dose, ciclo nem indicação.
 */
export interface ErgogenicoDaBiblioteca {
  id: string;
  /** Texto livre do treinador (até 60), opcional. */
  categoria: string | null;
  nome: string;
  principioAtivo: string | null;
  concentracao: string | null;
  apresentacao: string | null;
  observacao: string | null;
}
export type ErgogenicoDaBibliotecaRequest = Omit<ErgogenicoDaBiblioteca, 'id'>;

/** Fato dos Primeiros passos que a API diz ter acontecido na consultoria (`dominio/primeirosPassos.PASSOS`). */
export type FatoDosPrimeirosPassos =
  | 'MARCA' | 'ALUNO' | 'PLANO' | 'ANAMNESE' | 'FREQUENCIA' | 'VER_COMO_ALUNO' | 'ACESSO' | 'RECEBER' | 'PLANO_COMERCIAL' | 'CONTRATO'
  | 'LEMBRETES' | 'REENGAJAMENTO' | 'AGENDA' | 'EQUIPE' | 'METODOLOGIA' | 'ALIMENTOS' | 'COMUNIDADE' | 'LINK' | 'TREINO' | 'DIETA';
/** Os que não têm dado que os prove: a pessoa abriu ou disse que já conferiu, e vale para a consultoria toda. */
export type MarcaDosPrimeirosPassos = 'VER_COMO_ALUNO' | 'FREQUENCIA' | 'ACESSO' | 'METODOLOGIA' | 'ALIMENTOS';
/** `GET /primeiros-passos`: o que a consultoria já fez (só o que o perfil pode saber) e se esta pessoa dispensou. */
export interface PrimeirosPassosDaApi {
  feitos: FatoDosPrimeirosPassos[];
  dispensado: boolean;
  /** Aluno ativo ao alcance da pessoa, para montar o plano e mandar o acesso; `null` sem nenhum. */
  alunoId: string | null;
  /** O último plano publicado ao alcance da pessoa, para o "Ver como o aluno". */
  plano: { tipo: TipoPlano; id: string } | null;
}

/** Estado "já vi" das novidades do painel, por usuário (`GET /novidades/estado`; os dois POST devolvem o estado novo). */
export interface EstadoDasNovidades {
  /** Ids (`id` do frontmatter) já vistos por este usuário. */
  vistas: string[];
  /** "Ver amanhã" foi tocado hoje (dia de Brasília): a janela de entrada não abre. */
  adiadoHoje: boolean;
}

/**
 * Item do sino (`GET /notificacoes`): aviso do sistema (`NOTIFICACAO`, texto fixo e genérico, sem dado pessoal) ou comunicado da
 * Central (`COMUNICADO`: `texto` é o resumo e `corpo` o Markdown limitado, só https e nunca HTML). `tipo` é o do `TipoDePush` (COMPROMISSO,
 * PLANO_LIBERADO, ATUALIZACAO_ATENCAO, NOTA_NO_TREINO, COBRANCA_ATRASADA, ACESSO_PAUSADO, REENGAJAMENTO, SATISFACAO) ou COMUNICADO.
 * `destino` é rota interna do app (validada de novo em `dominio/notificacoes.destinoValido` antes de navegar), nunca URL externa.
 */
export interface ItemDoSino {
  id: string;
  origem: 'NOTIFICACAO' | 'COMUNICADO';
  tipo: string;
  titulo: string;
  texto: string;
  corpo: string | null;
  destino: string | null;
  urgente: boolean;
  /** Instante ISO (data de criação do aviso ou `publicarEm` do comunicado). */
  criadaEm: string;
  lida: boolean;
}

/** `GET /notificacoes`: `naoLidas` soma avisos e comunicados; `novidades` só vem para o treinador (o aluno recebe `null`). */
export interface ListaDoSino {
  itens: ItemDoSino[];
  naoLidas: number;
  novidades: EstadoDasNovidades | null;
}

/** `GET /notificacoes/contagem`: avisos e comunicados ainda não lidos (o número do sino; as novidades não entram). */
export interface ContagemDoSino {
  naoLidas: number;
}

// ---- Assistente de IA do treinador (`agenteHabilitado` + AGENTE_USAR; `docs/planos/assistente-operacional-ia.md`) ----

export type EstiloDoAgente = 'ORBE' | 'PRISMA' | 'PULSO' | 'ESCUDO' | 'LOGO_CONSULTORIA' | 'AVATAR_PROPRIO';
export type TomDoAgente = 'DIRETO' | 'DETALHISTA' | 'PARCEIRO';
/** Quanto o Over se esforça, e quanto gasta. O servidor escolhe o modelo: o app só manda a força. */
export type ForcaDoOver = 'RAPIDO' | 'EQUILIBRADO' | 'FORTE';
/** A identidade que a consultoria deu ao assistente (`GET /agente/configuracao`). */
export interface IdentidadeDoAgente {
  nome: string;
  estiloAvatar: EstiloDoAgente;
  tom: TomDoAgente;
  /** O padrão da consultoria; a conversa e o post podem trocar. */
  forca: ForcaDoOver;
  temAvatarProprio: boolean;
  /** Nula enquanto ninguém mudou o padrão. */
  versao: number | null;
}

export type CategoriaDaPreferencia = 'TREINO' | 'DIETA' | 'APELIDO' | 'ESTILO';
export type SecaoDoMetodo = 'DIVISAO' | 'VOLUME' | 'DESCANSO' | 'TECNICAS' | 'EXERCICIOS' | 'DIETA' | 'JEITO_DE_FALAR' | 'OUTROS' | 'POSTS';
/** Um combinado do "Como eu trabalho", como `POST /agente/preferencias` o devolve. */
export interface PreferenciaDoAgente {
  id: string;
  categoria: CategoriaDaPreferencia;
  secao: SecaoDoMetodo;
  texto: string;
}
/** O que se manda para guardar um combinado: também é o cartão "Guardar isso?" da conversa. */
export type CombinadoDoAgente = Pick<PreferenciaDoAgente, 'secao' | 'texto'>;
/** Uma seção do "Como eu trabalho" (A3): um combinado por linha. */
export interface TextoDaSecao {
  secao: SecaoDoMetodo;
  titulo: string;
  texto: string;
  /** Vai de volta ao salvar (409 `CONFLITO_EDICAO` se a seção mudou antes). */
  versao: string;
}
/** Uma pergunta do Começo rápido: cada opção já é o combinado. */
export interface PerguntaRapida {
  secao: SecaoDoMetodo;
  pergunta: string;
  opcoes: string[];
}
export interface ComoEuTrabalho {
  /** As oito, na ordem, mesmo as vazias. */
  secoes: TextoDaSecao[];
  total: number;
  maximo: number;
  comecoRapido: PerguntaRapida[];
}
/** "O que o Over percebeu": só vira combinado pelo aceite; a recusada não volta. */
export interface SugestaoDoAgente extends CombinadoDoAgente {
  id: string;
  motivo: string;
  origem: 'PLANOS' | 'AJUSTE' | 'RECUSA' | 'FONTE';
}
export interface SugestoesDoAgente {
  ativas: boolean;
  /** Vazia com as sugestões desligadas. */
  itens: SugestaoDoAgente[];
}

export type TipoDaFonte = 'PDF' | 'DOCX' | 'PLANILHA' | 'TEXTO' | 'IMAGEM' | 'PDF_ESCANEADO';
export type DadoOcultado = 'CPF' | 'EMAIL' | 'TELEFONE' | 'CEP' | 'NOME_DE_ALUNO';
export interface UsosDaFonte {
  usarEmTreinos: boolean;
  usarEmDietas: boolean;
  usarEmPosts: boolean;
}
/** Material da consultoria que o Over leu (`docs/planos/over-do-treinador-24-12.md`, A1): já sem documento, contato e nome de aluno. */
export interface FonteDoAgente extends UsosDaFonte {
  id: string;
  /** Vai de volta em toda alteração (409 `CONFLITO_EDICAO` se outra pessoa mudou antes). */
  versao: number;
  nome: string;
  tipo: TipoDaFonte;
  situacao: 'LENDO' | 'PRONTA' | 'FALHOU';
  /** Só com `FALHOU`. */
  motivo: string | null;
  resumo: string | null;
  /** Até 3, prontas para o chat. */
  perguntas: string[];
  resumoPendente: boolean;
  ligada: boolean;
  paginas: number | null;
  caracteres: number;
  creditosGastos: number;
  trechosBloqueados: number;
  nomesAConferir: number;
  enviadaEm: string;
  confirmadaPor: string | null;
  confirmadaEm: string;
}
export interface TrechoDaFonte {
  id: string;
  versao: number;
  ordem: number;
  titulo: string | null;
  pagina: number | null;
  texto: string;
  /** Fala de hormônio ou ergogênico: o Over não usa. */
  bloqueado: boolean;
}
export interface DetalheDaFonte {
  fonte: FonteDoAgente;
  /** Quantos saíram de cada tipo; o valor não é guardado. */
  ocultado: Partial<Record<DadoOcultado, number>>;
  nomesAConferir: string[];
  trechos: TrechoDaFonte[];
}
/** O que o envio vai custar, sem gravar nada. */
export interface PrevisaoDaFonte {
  tipo: TipoDaFonte;
  /** Imagem e PDF escaneado: o arquivo vai inteiro ao provedor de IA. */
  precisaDoProvedor: boolean;
  paginas: number | null;
  creditosPrevistos: number;
  creditosDisponiveis: number;
  envioPermitido: boolean;
}

/** O registro que o Desfazer de uma proposta aplicada usa. */
export interface AlteracaoDoAgente {
  id: string;
  tipo: 'TREINO' | 'DIETA';
  planoId: string;
  alunoId: string;
  desfeita: boolean;
}

export interface DiferencaDoPlano {
  onde: string;
  /** Nulo = não existia. */
  antes: string | null;
  /** Nulo = sai do plano. */
  depois: string | null;
}
/** `VENCIDA` e `CONFLITO` (o plano mudou depois da prévia) não dão mais para aplicar. */
export type SituacaoDaProposta = 'ABERTA' | 'APLICADA' | 'RECUSADA' | 'VENCIDA' | 'CONFLITO';
/** O plano novo inteiro que o assistente montou. Só o conteúdo do tipo da proposta vem; campo nulo pode não vir. */
export interface PlanoNovo {
  treino?: ConteudoTreino | null;
  dieta?: ConteudoDieta | null;
  porQue: string[];
  fontes: { id: string; nome: string }[];
  /** Está no conteúdo com o mesmo `uid` e sem o id da biblioteca; a pessoa escolhe ou tira antes de aplicar. */
  naoEncontrados: ItemNaoEncontrado[];
}
export interface ItemNaoEncontrado { uid: string; onde: string; nome: string; candidatos: { id: string; nome: string }[] }
/** `bibliotecaId` nulo = tirar o item do plano. */
export interface EscolhaDoItem { uid: string; bibliotecaId: string | null }

/** Alteração no rascunho que o assistente propôs (`docs/planos/seguranca-over.md`): nada muda antes de a pessoa aplicar. */
export interface PropostaDoPlano {
  id: string;
  tipo: 'TREINO' | 'DIETA';
  /** No plano novo, só depois de aplicar. */
  planoId?: string | null;
  alunoId: string;
  aluno: string;
  plano: string;
  diferencas: DiferencaDoPlano[];
  /** "O que levei em conta": o dado e a origem, que o servidor conferiu ter sido lida. */
  consideracoes?: { dado: string; origem: string }[];
  situacao: SituacaoDaProposta;
  expiraEm: string;
  /** Depois de aplicada: o registro que o Desfazer usa. */
  alteracaoId: string | null;
  desfeita: boolean;
  /** Só na proposta de plano novo, que não tem `diferencas`. */
  novo?: PlanoNovo | null;
}

export interface SaldoDoAgente {
  franquiaMensal: number;
  usadosNoCiclo: number;
  disponivelMensal: number;
  saldoAvulso: number;
  disponivelTotal: number;
  percentualDisponivel: number;
  /** AAAA-MM-DD. */
  renovaEm: string;
}

/** O trecho de uma fonte que sustenta a resposta: `numero` é o "[1]" do texto. Fonte excluída: só o número, o resto nulo. */
export interface CitacaoDoAgente {
  numero: number;
  fonteId: string | null;
  trechoId: string | null;
  /** O nome da fonte. */
  fonte: string | null;
  titulo: string | null;
  pagina: number | null;
}

/** `planoAtivo`, `ultimoRegistro` e `telefone` distinguem quem tem o mesmo nome. Dado pessoal: nunca em log nem no aparelho. */
export interface AlunoSugerido { id: string; nome: string; planoAtivo: string | null; ultimoRegistro: string | null; telefone: string | null }

/** Espelho de `DestinoNoApp` da API; o endereço de cada uma está em `dominio/destinoDoOver`. */
export type TelaDoDestino =
  | 'PLANOS_DO_ALUNO' | 'CADASTRO_DO_ALUNO' | 'ACESSO_DO_ALUNO' | 'COBRANCAS' | 'COMO_EU_TRABALHO' | 'NOVO_ALUNO' | 'AGENDA' | 'BIBLIOTECA' | 'PLANEJAMENTO' | 'POSTS' | 'EQUIPE';
/** `alunoId` e `aluno` só nas telas de um aluno. */
export interface DestinoDoAgente { tela: TelaDoDestino; alunoId: string | null; aluno: string | null }

export interface RespostaDoAgente {
  mensagemId: string;
  resposta: string;
  /** Vazia quando a resposta não usou fonte. */
  citacoes: CitacaoDoAgente[];
  proposta: PropostaDoPlano | null;
  /** Só na conversa geral: o aluno citado, para a pessoa continuar na conversa dele; mais de um = ela escolhe qual. */
  alunosSugeridos?: AlunoSugerido[];
  /** A tela que faz o que o assistente não faz; não volta numa conversa relida. */
  destino?: DestinoDoAgente | null;
  /** O cartão "Guardar isso?": nada foi gravado, e ele não volta numa conversa relida. */
  combinado?: CombinadoDoAgente | null;
  creditos: Pick<SaldoDoAgente, 'disponivelTotal' | 'disponivelMensal' | 'saldoAvulso' | 'percentualDisponivel'> & { consumidos: number };
}

export interface ConversaDoAgente {
  id: string;
  /** O aluno fixado na criação; nulo = conversa geral. */
  alunoContextoId: string | null;
  /** A força trocada nesta conversa; nula = a da consultoria. */
  forca: ForcaDoOver | null;
  /** `oculta`: o acesso de agora não permite mais ler; vem sem `texto`. `creditos`: o que a resposta gastou; nulo quando nada. */
  mensagens: { id: string; papel: 'USUARIO' | 'ASSISTENTE'; texto: string | null; citacoes: CitacaoDoAgente[]; oculta?: boolean; criadoEm: string; proposta: PropostaDoPlano | null; creditos?: number | null }[];
}

/** Uma linha de `GET /agente/conversas`: só as da própria pessoa. `titulo` = o começo do primeiro pedido. */
export interface ResumoDaConversa {
  id: string;
  /** Nulo ou vazio quando `oculta`. */
  titulo: string | null;
  oculta?: boolean;
  alunoContextoId: string | null;
  criadoEm: string;
  atualizadoEm: string;
}

/** Um registro que a dona do domínio cria no DNS; `prioridade` só no MX. */
export interface RegistroDns {
  finalidade: string;
  tipo: string;
  nome: string;
  valor: string;
  prioridade?: number | null;
  verificado: boolean;
}

/** `GET /consultoria/dominio-de-email`; sem domínio, só `configurado: false`. */
export interface DominioDeEmail {
  configurado: boolean;
  dominio?: string | null;
  /** A parte antes do `@`. */
  endereco?: string | null;
  situacao?: 'PENDENTE' | 'VERIFICADO' | 'FALHOU' | null;
  verificacaoPedidaEm?: string | null;
  registros: RegistroDns[];
  versao?: number | null;
}

/**
 * `REVOGADO` e `AGENDA_APAGADA`: parou de sincronizar, é preciso conectar de novo. `DESCONECTANDO`: o Google ainda não
 * confirmou. `FALHA_NO_ENVIO`: ligada, mas algum compromisso não chegou ao Google. `NAO_TERMINOU`: a autorização venceu
 * sem uso, foi recusada ou não foi concluída.
 */
export type SituacaoGoogleAgenda = 'DESCONECTADA' | 'CONECTADA' | 'DESCONECTANDO' | 'FALHA_NO_ENVIO' | 'REVOGADO' | 'AGENDA_APAGADA' | 'NAO_TERMINOU';

/**
 * A última falha, para mostrar com "Copiar código". Nas recusas ao conectar, o código vem em `ErroApi.campos`, no campo
 * `codigoDeSuporte`.
 */
export interface FalhaGoogleAgenda {
  codigo: string | null;
  tipo: 'GOOGLE_FORA' | 'LEITURA' | 'CONTA_RECUSADA' | 'ITEM_IGNORADO' | 'LIMITE_DE_EVENTOS' | 'FALHA_NO_ENVIO' | 'REVOGADO' | 'AGENDA_APAGADA';
  mensagem: string;
  oQueFazer: string;
}

/** `GET /agenda/google` (e a resposta de conectar, preferências e sincronizar). */
export interface ConexaoGoogleAgenda {
  situacao: SituacaoGoogleAgenda;
  conectadoEm: string | null;
  /** Última leitura que entrou inteira. */
  sincronizadoEm: string | null;
  mostrarTitulo: boolean;
  /** Falso: sem `AGENDA_ALTERAR`, o que mudar no Google não entra no app. */
  sincronizaDeVolta: boolean;
  /** Quantas mudanças do Google esperam decisão. */
  mudancas: number;
  falha: FalhaGoogleAgenda | null;
  /** "Ver meus outros compromissos". Nulo: a consultoria não está liberada e a tela não mostra nada da opção. */
  outrasAgendas?: { ligadas: boolean } | null;
}

/** Uma agenda do Google da qual a pessoa é dona. `id` é opaco (nunca o do Google). */
export interface OutraAgendaGoogle {
  id: string;
  nome: string;
  cor: string | null;
  escolhida: boolean;
}

/** Compromisso de uma agenda escolhida, só leitura. No dia inteiro `inicio` e `fim` são datas, e o fim não entra. */
export interface EventoDoGoogle {
  titulo: string | null;
  inicio: string;
  fim: string;
  diaInteiro: boolean;
  /** O nome da agenda. */
  agenda: string;
  cor: string | null;
  link: string | null;
}

export interface EventosDoGoogle {
  eventos: EventoDoGoogle[];
  /** Alguma agenda não respondeu ou tem compromissos demais no período. */
  incompleto: boolean;
}

export interface HorarioGoogleAgenda {
  data: string;
  /** Nulo no retorno (só tem data). */
  hora: string | null;
  duracaoMinutos: number | null;
  local: string | null;
}

/** Compromisso ou retorno mudado no Google: nada muda no app até a pessoa decidir. `depois` nulo = apagado lá. */
export interface MudancaGoogleAgenda {
  /** Id do compromisso ou do retorno. */
  id: string;
  origem: 'COMPROMISSO' | 'RETORNO';
  /** Tipo do compromisso, ou `RETORNO`. */
  tipo: string;
  apagado: boolean;
  antes: HorarioGoogleAgenda;
  depois: HorarioGoogleAgenda | null;
}

/** Ids do app que estão no Google (ícone); `somenteNoGoogle`: eventos que não se editam aqui ("Edite no Google"). */
export interface ItensGoogleAgenda {
  sincronizados: string[];
  somenteNoGoogle: string[];
}

export interface RecusaGoogleAgenda {
  codigo: string;
  mensagem: string;
  oQueFazer: string;
}

/** De onde veio o prazo de acesso do aluno. */
export type OrigemDoPrazo = 'TESTE' | 'LIBERACAO';

/** `GET/PUT /alunos/{id}/acesso-ate`: o que a ficha mostra em "Como paga", "Até quando acessa" e "Quando renovar". */
export interface AcessoDoAluno {
  /** O que barra o aluno hoje; nulo = entra. */
  motivoBloqueio: 'MANUAL' | 'ATRASO' | OrigemDoPrazo | null;
  ate: string | null;
  origem: OrigemDoPrazo | null;
  /** Só com o Financeiro ligado e `FINANCEIRO_LER`; `renovaEm` é o fim do ciclo (exclusivo). */
  contrato: { plano: string | null; modo: string; renovaEm: string | null; recorrente: boolean } | null;
  financeiroVisivel: boolean;
}

/** `GET /financeiro/categorias/uso`: o realizado no mês corrente, igual ao Extrato filtrado pela categoria entre `de` e `ate`. */
export interface UsoDasCategorias {
  de: string;
  ate: string;
  /** Só as que já tiveram movimento; zerada = nada neste mês. */
  categorias: { categoriaId: string; quantidade: number; valorCentavos: number }[];
}

// ---- Tarefas do treinador (app de computador) ----

export type RepeticaoDaTarefa = 'NUNCA' | 'DIARIA' | 'SEMANAL' | 'MENSAL';

export type DiaDaTarefa = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';

/** `id` e `nome` nulos: quem vê perdeu o acesso à pessoa (sem nome e sem link). */
export interface PessoaDaTarefa {
  tipo: 'ALUNO' | 'INTERESSADO';
  id: string | null;
  nome: string | null;
}

/** `GET /tarefas`: só as de quem pede. `data` AAAA-MM-DD e `hora` HH:MM, de Brasília. */
export interface Tarefa {
  id: string;
  titulo: string;
  observacao: string | null;
  data: string | null;
  hora: string | null;
  repeticao: RepeticaoDaTarefa;
  diasDaSemana: DiaDaTarefa[];
  pessoa: PessoaDaTarefa | null;
  concluidaEm: string | null;
  versao: number;
}

/** O que se escreve numa tarefa: no máximo um entre `alunoId` e `inscricaoId`; os dois nulos mantêm o vínculo que não se vê. */
export interface TarefaDados {
  titulo: string;
  observacao?: string | null;
  data?: string | null;
  hora?: string | null;
  repeticao?: RepeticaoDaTarefa;
  diasDaSemana?: DiaDaTarefa[];
  alunoId?: string | null;
  inscricaoId?: string | null;
}

/** `pedidoId` (`novoUid()`): o mesmo na nova tentativa não cria outra. */
export interface TarefaNova extends TarefaDados {
  pedidoId: string;
}

/** Mensagens (conversas pelo WhatsApp dentro do app, `ConversasDtos`): só com `whatsappConversasHabilitado`. */
export type FiltroDasConversas = 'TODAS' | 'NAO_LIDAS' | 'ALUNOS' | 'INTERESSADOS' | 'SEM_CADASTRO';
export type VinculoDaConversa = 'ALUNO' | 'INTERESSADO' | 'SEM_CADASTRO';
export type TipoDaMensagem =
  | 'TEXTO' | 'IMAGEM' | 'VIDEO' | 'AUDIO' | 'DOCUMENTO' | 'FIGURINHA' | 'LOCALIZACAO' | 'CONTATO' | 'REACAO' | 'MODELO' | 'NAO_SUPORTADA';
export type SituacaoDaMensagem = 'RECEBIDA' | 'ENVIANDO' | 'ENVIADA' | 'ENTREGUE' | 'LIDA' | 'NAO_ENVIADA' | 'CONFERIR';
export type SituacaoDaConexaoDoWhatsApp = 'NAO_CONECTADA' | 'CONECTANDO' | 'TRAZENDO' | 'CONECTADA' | 'ATENCAO' | 'DESCONECTADA' | 'ERRO' | 'SUSPENSA';

export interface ConversaResumo {
  id: string;
  nome: string | null;
  /** Só dígitos, com o país na frente, como a Meta manda. Nulo quando ela não informou. */
  telefone: string | null;
  vinculo: VinculoDaConversa;
  alunoId: string | null;
  inscricaoId: string | null;
  previa: { tipo: TipoDaMensagem; texto: string | null; daConsultoria: boolean; apagada: boolean } | null;
  ultimaMensagemEm: string;
  naoLidas: number;
  arquivada: boolean;
  /** Até quando dá para responder com texto livre (24 h da última mensagem da pessoa). Nulo = ela nunca escreveu. */
  respostaLivreAte: string | null;
  /** Inscrições com o mesmo telefone, para o dono ligar à mão. Só na resposta de uma conversa; na lista vem vazia. */
  sugestoes: { inscricaoId: string; nome: string; jaEhAluno: boolean }[];
}

export interface PaginaDeConversas {
  conversas: ConversaResumo[];
  proximoCursor: string | null;
}

export interface MensagemDaConversa {
  id: string;
  /** O id que o app deu ao enviar: reenviar o mesmo não duplica. */
  idDoAparelho: string | null;
  origem: 'CONTATO' | 'APP' | 'CELULAR' | 'AVISO';
  tipo: TipoDaMensagem;
  situacao: SituacaoDaMensagem;
  /** Código do que houve com o envio (`dominio/mensagens`, `motivoDoEnvio`). */
  motivo: string | null;
  /** O texto, a legenda da mídia ou, na `REACAO`, o emoji. */
  texto: string | null;
  autorId: string | null;
  autorNome: string | null;
  /** A mensagem citada ou, na `REACAO`, a que recebeu o emoji. */
  respondeA: string | null;
  importada: boolean;
  enviadaEm: string;
  editadaEm: string | null;
  apagadaEm: string | null;
  midia?: MidiaDaMensagem | null;
}

export interface PaginaDeMensagens {
  /** Da mais antiga para a mais nova. */
  mensagens: MensagemDaConversa[];
  /** Cursor da página anterior; nulo = não há mais antigas. */
  antes: string | null;
  /** O `depois` da próxima consulta das mudanças. */
  sincronizadoAte: string;
}

// Cada parte das Mensagens acrescenta só embaixo da própria âncora (docs/planos/whatsapp-conversas.md).

// Mensagens · T-003
/** O arquivo da mensagem; `pronta` = já dá para abrir. Sem ele, só no celular. */
export interface MidiaDaMensagem {
  conversaId: string;
  tipoMime: string;
  bytes: number;
  nome: string | null;
  pronta: boolean;
}
export interface PedidoDeMidia {
  /** Repetir com o mesmo não duplica. */
  idDoAparelho: string;
  tipoMime: string;
  bytes: number;
  nome?: string;
  legenda?: string;
}
export interface EnvioDeMidiaIniciado {
  mensagemId: string;
  /** Endereço do bucket para o PUT; nulo = o arquivo já tinha chegado. */
  urlDeEnvio: string | null;
}

// Mensagens · T-004

// Mensagens · T-005
/** `GET /whatsapp/conversas/{id}/sobre`: cada bloco vem só com a permissão da rota de origem; dentro dele, nulo = não há. */
export interface SobreAConversa {
  vinculo: VinculoDaConversa;
  alunoId: string | null;
  inscricaoId: string | null;
  /** Só o dono desfaz o vínculo. */
  podeDesfazer: boolean;
  /** Sem cadastro: os alunos (que a pessoa alcança) com o mesmo telefone. */
  candidatos: { alunoId: string; nome: string }[];
  aluno?: { nome: string; desde: string };
  interessado?: { nome: string; situacao: import("./inscricoesTipos").SituacaoInscricao };
  ultimoTreino?: { data: string | null; sessao: string | null; series: number | null };
  atualizacao?: { id: string | null; data: string | null; esperandoRevisao: boolean };
  plano?: { nome: string | null; proximoVencimento: string | null; diasDeAtraso: number | null };
  compromisso?: { inicio: string | null; tipo: import("./agendaTipos").TipoDeCompromisso | null };
  observacoes?: { texto: string | null };
}
/** O cadastro de onde se abre uma conversa ou ao qual ela se liga. */
export type CadastroDaConversa = { alunoId: string } | { inscricaoId: string };

// Mensagens · T-006

// Mensagens · T-007
