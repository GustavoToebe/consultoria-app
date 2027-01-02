import { requisicao } from "./cliente";
import type { CorpoDaLiberacao } from "./liberacaoDePlano";
import type { AniversarianteDoAluno } from "./aniversariosTipos";
import type { RelatorioDoAluno } from "./relatorioTipos";
import type { PedidoDeComparacao } from "../dominio/comparacaoDeFotos";
import type { CorpoDoCadastro } from "../dominio/cadastroDeTreinador";
import type {
  AlterarContratacaoRequest,
  BaixaEmLoteRequest,
  CancelarEmLoteRequest,
  CobrancaAvulsaRequest,
  CobrancaAvulsaResponse,
  CodigoPix,
  FormasDeRecebimento,
  FormasDeRecebimentoRequest,
  CobrancasSelecionadasRequest,
  BaixaManualRequest,
  ContratacaoResponse,
  EncerrarContratacaoRequest,
  ResultadoDoLote,
  ConferenciasDePagamento,
  FinanceiroDoAluno,
  FiltroDeSituacao,
  LancamentoRequest,
  LancamentoResponse,
  Categoria,
  CategoriaRequest,
  ContaFinanceira,
  ContaRequest,
  Contas,
  ContasAPagar,
  DadosDaConta,
  FiltroDoExtrato,
  ItensSemConta,
  PagarRequest,
  PaginaDoExtrato,
  ResultadoDoFinanceiro,
  DefinirContaRequest,
  EscopoDoLancamento,
  PadraoDoRecebimento,
  PaginaTransferencias,
  Transferencia,
  TransferenciaRequest,
  LinkDePagamento,
  MotivoRequest,
  Painel,
  MesComCobrancas,
  PaginaCobrancas,
  PreviaDoEncerramento,
  ResumoDaSaidaDoAluno,
  PaginaInadimplentes,
  OrdemDosInadimplentes,
  PendenciasDeCobranca,
  MudarVencimentoRequest,
  DescontoRequest,
  DarDescontoRequest,
  PreviaDoDesconto,
  CobrancaResponse,
  AlunosAtivosDoPlano,
  PlanoRequest,
  PlanoResponse,
  RecebimentoOnline,
  RecebimentoOnlineRequest,
  Lembretes,
  LembretesDaCobranca,
  LembretesDoAluno,
  LembretesRequest,
  VisaoGeralDoFinanceiro,
} from "./financeiroTipos";
import type {
  PerfilEquipe,
  PerfilEquipeRequest,
  PermissaoEquipe,
  MembroEquipe,
  ConviteEquipe,
  ResponsavelEquipe,
  PaginaAuditoria,
} from "./equipeTipos";
import type {
  AceiteInscricao,
  AprovacaoResponse,
  AprovarInscricaoRequest,
  OfertaDoLink,
  SalvarOfertaRequest,
  CampoDaInscricao,
  AcaoDaMensagem,
  AlterarInscricaoRequest,
  ConfiguracaoInscricao,
  ConfiguracaoInscricaoRequest,
  ContagensInscricoes,
  ContatoRequest,
  CriarInscricaoManualRequest,
  Destaques,
  EncerrarRequest,
  EtapaAberta,
  FiltroDaFila,
  IndicadoresInscricoes,
  GerarCobrancaOnlineRequest,
  InscricaoDetalhe,
  InscricaoPublica,
  InscricaoPublicaRequest,
  Origem,
  PaginaInscricoes,
  ParaFazer,
  PlanoDeReferencia,
  PropostaRequest,
  RetornoPendente,
  RetornoRequest,
  Semelhantes,
} from "./inscricoesTipos";
import type {
  AgendaPessoal,
  AgendaPessoalRequest,
  AlunoOcupado,
  AlvoDoEvento,
  AvisoDeCompromisso,
  CancelamentoRequest,
  Compromisso,
  ConfirmacaoDePresenca,
  ItemExtra,
  TipoExtra,
  CompromissoDoAluno,
  CompromissoRequest,
  ContagemDaAgenda,
  CruzamentoDeEvento,
  CruzamentoRequest,
  EscopoDaSerie,
  EventoDetalhe,
  EventoRequest,
  FiltroAlunosOcupados,
  FiltroAtualizacoes,
  FiltroCompromissos,
  FiltroEventos,
  FiltroResumo,
  HistoricoDoCompromisso,
  OcorrenciaDeEvento,
  ResumoDaAgenda,
  SituacaoDoAlunoRequest,
} from "./agendaTipos";
import type {
  AlergenosDaDieta,
  DominioDeEmail,
  Profissoes,
  ProfissoesPreenchidas,
  Atualizacao,
  AtualizacaoDaLista,
  OrdemDasAtualizacoes,
  PaginaDeAtualizacoes,
  ItemDeAtualizacao,
  OcorrenciaDaPasta,
  AtividadeRecente,
  EvolucaoRespostas,
  ConfiguracaoDeFotos,
  FotoDaLinha,
  ConfiguracaoPublica,
  CriarQuestionarioRequest,
  CriarSenhaRequest,
  EntrarComCodigoRequest,
  CredencialDaExclusao,
  LinkDaAnamnese,
  PedidoAceito,
  SolicitarCodigoRequest,
  AnamneseAtribuida,
  AnamneseDetalhe,
  AnamneseResumo,
  FinalidadeQuestionario,
  OpcaoQuestionario,
  ResultadoLote,
  ResultadoLiberarAcesso,
  ModoDasTagsEmLote,
  QuestionarioDetalhe,
  QuestionarioResumo,
  SalvarQuestionarioRequest,
  RespostasAtualizacao,
  SituacaoAtualizacao,
  Alimento,
  AlimentoRequest,
  FatoresDoAlimento,
  AcessoDoAluno,
  AlunoDetalhe,
  OrigemDoPrazo,
  EmailDeAcessoAlterado,
  AlunoRequest,
  MeusDadosRequest,
  MeusDadosResponse,
  CatalogoAlimento,
  MedidasDoCatalogoRequest,
  CatalogoExercicio,
  PaginaCatalogo,
  PaginaDeExercicios,
  ConsumoDoPlano,
  ConsultoriaResponse,
  DietaAtual,
  MobilidadeAtual,
  ConviteGerado,
  ConvitePublico,
  ConviteEquipePublico,
  DiaDeTreino,
  EuResponse,
  TermosPublicos,
  TermosVigentes,
  Exercicio,
  ExercicioRequest,
  Fonte,
  ImportacaoResultado,
  LoginResponse,
  RespostaDeEntrada,
  MfaAtivacao,
  MfaPreparacao,
  MfaStatus,
  LoteResponse,
  RegistroCardio,
  CardioDoTreinador,
  Marca,
  MinhaConta,
  NumerosDaConsultoria,
  PaginaAlunos,
  PainelAluno,
  PastaDoAluno,
  PlanosDaPasta,
  PainelTreinador,
  CopiaDePlano,
  PlanoDetalhe,
  Cuidado,
  DadosDoCuidado,
  ExportacaoDasAnotacoes,
  LiberacaoMedica,
  LiberacoesDoAluno,
  PastaResumo,
  PastaVigenteResposta,
  CopiarPastaRequest,
  CopiarPastaResposta,
  PesoSugeridoDaPasta,
  PublicarPastaRequest,
  PublicarPastaResposta,
  PlanoResumo,
  AmostraDaPlanilha,
  AnaliseDaPlanilha,
  ColunasDaImportacao,
  ReconhecimentoDoArquivo,
  DiagnosticoDoArquivo,
  ConfirmacaoDaPlanilha,
  ImportacaoDesfeita,
  PreviaDaPlanilha,
  DetalheDeImportacao,
  PaginaDeImportacao,
  PreviaDeImportacao,
  ProgressoPonto,
  Receita,
  AguaRegistrada,
  MetaDeAguaDoTreinador,
  MarcacaoDoDiaEnvio,
  MarcacoesDaDieta,
  PreferenciaDeAgua,
  PreferenciaDeAguaEnvio,
  PreferenciaDeMarcacaoEnvio,
  RegistroAguaEnvio,
  RegistroEnvio,
  RegistroMobilidadeEnvio,
  RegistroMobilidadeFeito,
  RegistroSessaoConcluidaEnvio,
  RegistroNotaEnvio,
  NotasDoAlunoResponse,
  UltimasNotasResponse,
  NotasDoExercicioParaTreinadorResponse,
  MidiasDaSessaoResponse,
  MidiaDaSessao,
  IniciarVideoRequest,
  IniciarVideoResponse,
  LinkDoVideo,
  RegistroPeso,
  ResultadoValidacao,
  SessoesConcluidasResponse,
  TreinosMarcadosVistos,
  ComparacaoDoTreino,
  PaginaDeTreinosConcluidos,
  RecordesDaSemana,
  ChaveDaTroca,
  TrocasDeExercicio,
  TrocasPendentes,
  SituacaoFiltro,
  SuplementoDaBiblioteca,
  SuplementoDaBibliotecaRequest,
  ErgogenicoDaBiblioteca,
  ErgogenicoDaBibliotecaRequest,
  EnderecoDoCep,
  DemonstracaoDoAluno,
  Tema,
  TipoPlano,
  TipoReceita,
  VersaoDetalhe,
  PreferenciaDoLembrete,
  PreferenciasDePush,
  PreferenciasDoSino,
  ReengajamentoConfiguracao,
  RegrasDeAtencaoResposta,
  RegrasDoAlunoResposta,
  SalvarRegraDoAluno,
  SalvarRegrasDeAtencao,
  PrescricaoDaAtualizacao,
  ConexaoGoogleAgenda,
  EventosDoGoogle,
  ItensGoogleAgenda,
  MudancaGoogleAgenda,
  OutraAgendaGoogle,
  RecusaGoogleAgenda,
  UsoDasCategorias,
} from "./tipos";

/**
 * Valor dinâmico num segmento do caminho (ids vindos do endereço da tela): codificado, para um "../" no endereço não
 * virar outra rota da API com o token de quem abriu o link.
 */
const seg = (valor: string | number) => encodeURIComponent(String(valor));

/** Rua, bairro, cidade e UF de um CEP de 8 dígitos (a API consulta o serviço de CEP; 404 `CEP_NAO_ENCONTRADO`, 503 se fora do ar). */
export const buscarCep = (cep: string) =>
  requisicao<EnderecoDoCep>("/enderecos/cep/consultar", {
    metodo: "POST",
    corpo: { cep },
  });

/** A mesma busca, sem login, para o cadastro de treinador: 404 também com o cadastro fechado; 429 com `Retry-After`. */
export const buscarCepDoCadastro = (cep: string) =>
  requisicao<EnderecoDoCep>("/publico/cadastro-treinador/cep", {
    metodo: "POST",
    corpo: { cep },
    semRenovar: true,
  });

export const perfisEquipe = () => requisicao<PerfilEquipe[]>("/perfis");
export const catalogoPermissoes = () =>
  requisicao<PermissaoEquipe[]>("/permissoes/catalogo");
export const criarPerfilEquipe = (corpo: PerfilEquipeRequest) =>
  requisicao<PerfilEquipe>("/perfis", { metodo: "POST", corpo });
export const alterarPerfilEquipe = (id: string, corpo: PerfilEquipeRequest) =>
  requisicao<PerfilEquipe>(`/perfis/${seg(id)}`, { metodo: "PUT", corpo });
export const duplicarPerfilEquipe = (id: string) =>
  requisicao<PerfilEquipe>(`/perfis/${seg(id)}/duplicar`, { metodo: "POST" });
export const excluirPerfilEquipe = (id: string) =>
  requisicao<void>(`/perfis/${seg(id)}`, { metodo: "DELETE" });
export const membrosEquipe = () => requisicao<MembroEquipe[]>("/usuarios");
export const pessoasAuditoria = () =>
  requisicao<ResponsavelEquipe[]>("/auditoria/pessoas");
export const convidarMembro = (corpo: {
  nome: string;
  email: string;
  perfilId: string;
}) =>
  requisicao<ConviteEquipe>("/usuarios/convites", { metodo: "POST", corpo });
export const cancelarConviteEquipe = (id: string) =>
  requisicao<void>(`/usuarios/convites/${seg(id)}`, { metodo: "DELETE" });
export const alterarMembro = (
  id: string,
  corpo: { nome: string; perfilId: string; ativo: boolean },
) => requisicao<MembroEquipe>(`/usuarios/${seg(id)}`, { metodo: "PUT", corpo });
/** Só o Administrador (204). `limite` vai sempre no corpo: `null` apaga, `{}` daria 422 (D22). */
export const definirLimiteDeAlunos = (id: string, limite: number | null) =>
  requisicao<void>(`/usuarios/${seg(id)}/limite-de-alunos`, {
    metodo: "PUT",
    corpo: { limite },
  });
/** Marca da consultoria do convite de equipe; o código vai só no corpo. Código inválido, vencido ou aceito = 404 igual. */
export const consultarConviteEquipe = (codigo: string) =>
  requisicao<ConviteEquipePublico>("/publico/convites-equipe/consultar", {
    metodo: "POST",
    corpo: { codigo },
    semRenovar: true,
  });
/** Manda o código de 6 dígitos ao e-mail do convite (o destino nunca vem daqui). 202; 404 convite inválido; 429 com `Retry-After` antes de 60 s; 503 sem e-mail. */
export const enviarCodigoDoConviteEquipe = (codigo: string) =>
  requisicao<void>("/publico/convites-equipe/enviar-codigo", {
    metodo: "POST",
    corpo: { codigo },
    semRenovar: true,
  });
/** `codigoEmail`: os 6 dígitos do e-mail; errado, vencido ou ausente = 400 `CODIGO_INVALIDO` (o convite da Central não pede). */
export const aceitarConviteEquipe = (
  codigo: string,
  senha: string,
  codigoEmail?: string,
) =>
  requisicao<LoginResponse>("/publico/convites-equipe/aceitar", {
    metodo: "POST",
    corpo: codigoEmail ? { codigo, senha, codigoEmail } : { codigo, senha },
    semRenovar: true,
  });
/** "Esqueci a senha": a API responde 202 exista a conta ou não. `turnstileToken` (uso único) só quando a verificação humana está ligada. */
export const pedirRedefinicaoDeSenha = (
  email: string,
  turnstileToken?: string,
) =>
  requisicao<void>("/auth/esqueci-senha", {
    metodo: "POST",
    corpo: turnstileToken ? { email, turnstileToken } : { email },
    semRenovar: true,
  });
/** Com o token do link do e-mail; não abre sessão. Com MFA ativo a API pede `codigoMfa` (401 `MFA_NECESSARIO`). */
export const redefinirSenha = (
  token: string,
  novaSenha: string,
  codigoMfa?: string,
) =>
  requisicao<void>("/auth/redefinir-senha", {
    metodo: "POST",
    corpo: { token, novaSenha, codigoMfa },
    semRenovar: true,
  });
export const responsaveisEquipe = () =>
  requisicao<ResponsavelEquipe[]>("/responsaveis");
export const alterarMeuPerfil = (nome: string, telefone: string | null) =>
  requisicao<EuResponse>("/eu", { metodo: "PUT", corpo: { nome, telefone } });
/** Pessoas (`usuarioId`, ids e/ou `sistema`), ações (`acao`, até 100) e ações excluídas (`acaoExceto`, até 50) vão repetidas; o resto, uma vez. */
export const listarAuditoria = (filtro: {
  de?: string;
  ate?: string;
  usuarioId?: readonly string[];
  acao?: readonly string[];
  acaoExceto?: readonly string[];
  /** Busca livre (21/12): texto aparado; vazio não vai. */
  busca?: string;
  pagina: number;
}) => {
  const q = new URLSearchParams();
  for (const [campo, valor] of Object.entries(filtro)) {
    if (Array.isArray(valor)) valor.forEach((v: string) => q.append(campo, v));
    else if (valor !== undefined && valor !== "") q.set(campo, String(valor));
  }
  return requisicao<PaginaAuditoria>(`/auditoria?${q.toString()}`);
};

// ---- Atualizações ----
export const atualizacaoAluno = () =>
  requisicao<Atualizacao>("/aluno/atualizacao");
export const atualizacoesAluno = () =>
  requisicao<Atualizacao[]>("/aluno/atualizacoes");
export const detalheAtualizacaoAluno = (id: string) =>
  requisicao<Atualizacao>(`/aluno/atualizacoes/${seg(id)}`);
/** A API confere o id da versão respondida: se o treinador publicou outra no meio, responde 409. */
/**
 * Envio pela ocorrência (`atualizacaoId`). shortcut: o `pastaId` vai junto para a cópia salva antes da V153 (sem id), que a
 * API leva à ocorrência principal da pasta (D15); sai no passo 5 de docs/planos/atualizacoes-recorrentes-11-12.md.
 */
export const enviarAtualizacao = (
  a: Pick<Atualizacao, "id" | "pastaId">,
  questionarioVersaoId: string,
  respostas: RespostasAtualizacao,
) =>
  requisicao<Atualizacao>("/aluno/atualizacao/enviar", {
    metodo: "POST",
    corpo: {
      atualizacaoId: a.id,
      pastaId: a.pastaId,
      questionarioVersaoId,
      respostas,
    },
    // Conexão ruim de academia: 15 s é pouco para um questionário inteiro, e o reenvio é idempotente.
    limiteMs: 60000,
  });
// Questionários de atualização (gestão pelo treinador; a API autoriza pelo banco).
/** `arquivados`: só os ativos (`false`), só os arquivados (`true`) ou os dois juntos (`'todos'`). */
export const listarQuestionarios = (
  arquivados: boolean | "todos" = false,
  finalidade: FinalidadeQuestionario = "ATUALIZACAO",
) =>
  requisicao<QuestionarioResumo[]>(
    `/questionarios?arquivados=${arquivados}&finalidade=${finalidade}`,
  );
export const opcoesDeQuestionario = (
  finalidade: FinalidadeQuestionario = "ATUALIZACAO",
) =>
  requisicao<OpcaoQuestionario[]>(
    `/questionarios/opcoes?finalidade=${finalidade}`,
  );
/** Imagem de pergunta ou opção: FormData com `arquivo` (PNG ou JPEG; a API regrava sem metadados). */
export const enviarImagemDeQuestionario = (arquivo: FormData) =>
  requisicao<{ id: string }>("/questionarios/imagens", {
    metodo: "POST",
    corpoBruto: arquivo,
    limiteMs: 60000,
  });
/** Equipe (quem lê questionários, anamneses ou atualizações). */
export const baixarImagemDeQuestionario = (id: string) =>
  requisicao<Blob>(`/questionarios/imagens/${seg(id)}`, {
    binario: true,
    limiteMs: 30000,
  });
/** Aluno: só as imagens do que ele responde. */
export const baixarImagemDoAluno = (id: string) =>
  requisicao<Blob>(`/aluno/questionarios/imagens/${seg(id)}`, {
    binario: true,
    limiteMs: 30000,
  });
// ---- Anamnese ----
export const anamnesesDoAluno = (alunoId: string) =>
  requisicao<AnamneseResumo[]>(`/alunos/${seg(alunoId)}/anamneses`);
/** Atribui a anamnese e já devolve o link de uso único (`no-store`; o código só aparece nesta resposta e na de `linkDaAnamnese`). */
export const atribuirAnamnese = (alunoId: string, questionarioId: string) =>
  requisicao<AnamneseAtribuida>(`/alunos/${seg(alunoId)}/anamneses`, {
    metodo: "POST",
    corpo: { questionarioId },
  });
/** Gera ou renova o link de uma anamnese `PENDENTE` (`ANAMNESE_ALTERAR` + `ALUNO_SENSIVEL_LER`); o link anterior deixa de valer. */
export const linkDaAnamnese = (id: string) =>
  requisicao<LinkDaAnamnese>(`/anamneses/${seg(id)}/link`, { metodo: "POST" });
export const detalheAnamnese = (id: string) =>
  requisicao<AnamneseDetalhe>(`/anamneses/${seg(id)}`);
export const dispensarAnamnese = (id: string, motivo: string, versao: number) =>
  requisicao<AnamneseDetalhe>(`/anamneses/${seg(id)}/dispensar`, {
    metodo: "POST",
    corpo: { motivo, versao },
  });
export const revisarAnamnese = (id: string, versao: number) =>
  requisicao<AnamneseDetalhe>(`/anamneses/${seg(id)}/revisar`, {
    metodo: "POST",
    corpo: { versao },
  });
/** Alteração do cadastro proposta pela anamnese: aplicar ou descartar (ANAMNESE_ALTERAR + a permissão do campo). */
export const aplicarAlteracaoDaAnamnese = (id: string, alteracaoId: string) =>
  requisicao<AnamneseDetalhe>(
    `/anamneses/${seg(id)}/alteracoes/${seg(alteracaoId)}/aplicar`,
    { metodo: "POST" },
  );
export const descartarAlteracaoDaAnamnese = (id: string, alteracaoId: string) =>
  requisicao<AnamneseDetalhe>(
    `/anamneses/${seg(id)}/alteracoes/${seg(alteracaoId)}/descartar`,
    { metodo: "POST" },
  );
export const baixarFotoDaAnamnese = (anamneseId: string, fotoId: string) =>
  requisicao<Blob>(`/anamneses/${seg(anamneseId)}/fotos/${seg(fotoId)}`, {
    binario: true,
    limiteMs: 60000,
  });
/** A pendente ou a última enviada; 404 = nenhuma. */
export const anamneseDoAlunoLogado = () =>
  requisicao<AnamneseDetalhe>("/aluno/anamnese");
export const enviarAnamnese = (
  id: string,
  questionarioVersaoId: string,
  respostas: RespostasAtualizacao,
) =>
  requisicao<AnamneseDetalhe>(`/aluno/anamnese/${seg(id)}/enviar`, {
    metodo: "POST",
    corpo: { questionarioVersaoId, respostas },
  });
export const criarQuestionario = (corpo: CriarQuestionarioRequest) =>
  requisicao<QuestionarioDetalhe>("/questionarios", { metodo: "POST", corpo });
export const buscarQuestionario = (id: string) =>
  requisicao<QuestionarioDetalhe>(`/questionarios/${seg(id)}`);
export const salvarQuestionario = (
  id: string,
  corpo: SalvarQuestionarioRequest,
) =>
  requisicao<QuestionarioDetalhe>(`/questionarios/${seg(id)}`, {
    metodo: "PUT",
    corpo,
  });
export const ofertaDoLink = (questionarioId: string) =>
  requisicao<OfertaDoLink>(`/questionarios/${seg(questionarioId)}/link/oferta`);
export const salvarOfertaDoLink = (questionarioId: string, corpo: SalvarOfertaRequest) =>
  requisicao<OfertaDoLink>(`/questionarios/${seg(questionarioId)}/link/oferta`, { metodo: "PUT", corpo });

/** Prazo de acesso do aluno (`ALUNO_LER` lê; `ALUNO_CONVITE` muda). Nunca gera cobrança. */
export const acessoDoAlunoAte = (alunoId: string) =>
  requisicao<AcessoDoAluno>(`/alunos/${seg(alunoId)}/acesso-ate`);
export const definirPrazoDeAcesso = (alunoId: string, corpo: { ate: string | null; origem: OrigemDoPrazo | null }) =>
  requisicao<AcessoDoAluno>(`/alunos/${seg(alunoId)}/acesso-ate`, { metodo: "PUT", corpo });

export const publicarQuestionario = (
  id: string,
  versao: number,
  confirmarAvisos: boolean,
) =>
  requisicao<QuestionarioDetalhe>(`/questionarios/${seg(id)}/publicar`, {
    metodo: "POST",
    corpo: { versao, confirmarAvisos },
  });
export const duplicarQuestionario = (id: string) =>
  requisicao<QuestionarioDetalhe>(`/questionarios/${seg(id)}/duplicar`, {
    metodo: "POST",
  });
export const definirQuestionarioPadrao = (id: string) =>
  requisicao<QuestionarioDetalhe>(`/questionarios/${seg(id)}/padrao`, {
    metodo: "POST",
  });
export const arquivarQuestionario = (id: string) =>
  requisicao<QuestionarioDetalhe>(`/questionarios/${seg(id)}/arquivar`, {
    metodo: "POST",
  });
export const desarquivarQuestionario = (id: string) =>
  requisicao<QuestionarioDetalhe>(`/questionarios/${seg(id)}/desarquivar`, {
    metodo: "POST",
  });
export const excluirQuestionario = (id: string) =>
  requisicao<void>(`/questionarios/${seg(id)}`, { metodo: "DELETE" });
/** `null` volta ao padrão (aluno) ou ao questionário do aluno (pasta). */
export const escolherQuestionarioDoAluno = (
  alunoId: string,
  questionarioId: string | null,
) =>
  requisicao<AlunoDetalhe>(`/alunos/${seg(alunoId)}/questionario`, {
    metodo: "PUT",
    corpo: { questionarioId },
  });
// Atualizações da pasta (itens e ocorrências).
export const adicionarAtualizacaoNaPasta = (
  pastaId: string,
  item: Omit<ItemDeAtualizacao, "id">,
) =>
  requisicao<PastaResumo>(`/pastas/${seg(pastaId)}/atualizacoes/itens`, {
    metodo: "POST",
    corpo: item,
  });
/** Só o questionário muda; para trocar a frequência, remove-se e cria-se outro. */
export const trocarQuestionarioDaAtualizacao = (
  pastaId: string,
  itemId: string,
  questionarioId: string | null,
) =>
  requisicao<PastaResumo>(
    `/pastas/${seg(pastaId)}/atualizacoes/itens/${seg(itemId)}`,
    { metodo: "PUT", corpo: { questionarioId } },
  );
export const removerAtualizacaoDaPasta = (pastaId: string, itemId: string) =>
  requisicao<PastaResumo>(
    `/pastas/${seg(pastaId)}/atualizacoes/itens/${seg(itemId)}`,
    { metodo: "DELETE" },
  );
export const ocorrenciasDaPasta = (pastaId: string) =>
  requisicao<OcorrenciaDaPasta[]>(`/pastas/${seg(pastaId)}/atualizacoes`);
/** Mesma regra do envio para `atualizacaoId` e `pastaId`. */
export const avisarAtrasoAtualizacao = (
  a: Pick<Atualizacao, "id" | "pastaId">,
  novaData: string,
  motivo?: string,
) =>
  requisicao<Atualizacao>("/aluno/atualizacao/atraso", {
    metodo: "POST",
    corpo: { atualizacaoId: a.id, pastaId: a.pastaId, novaData, motivo },
  });
export const marcarFeedbackVisto = (id: string) =>
  requisicao<void>(`/aluno/atualizacoes/${seg(id)}/feedback-visto`, {
    metodo: "POST",
  });
/**
 * `responsavel` (um membro da equipe) e `meus` juntos dão 400 `FILTRO_INVALIDO`, então com `responsavel` o `meus` não vai;
 * `de`/`ate` vão só em par (até 366 dias).
 */
/** Filtros comuns da lista e das contagens de atualizações (responsáveis repetidos; a API recusa `meus` com `responsavel`). */
function filtroDeAtualizacoes(
  meus: boolean,
  filtro: FiltroAtualizacoes,
  inicio: Record<string, string> = {},
): URLSearchParams {
  const q = new URLSearchParams(inicio);
  const responsaveis =
    typeof filtro.responsavel === "string"
      ? [filtro.responsavel]
      : [...(filtro.responsavel ?? [])];
  if (responsaveis.length)
    responsaveis.forEach((r) => q.append("responsavel", r));
  else q.set("meus", String(meus));
  if (filtro.busca?.trim()) q.set("busca", filtro.busca.trim());
  if (filtro.de && filtro.ate) {
    q.set("de", filtro.de);
    q.set("ate", filtro.ate);
  }
  if (filtro.comAtencao) q.set("comAtencao", "true");
  return q;
}
export const listarAtualizacoes = (
  situacao: SituacaoAtualizacao,
  meus = false,
  filtro: FiltroAtualizacoes = {},
) => {
  const q = filtroDeAtualizacoes(meus, filtro, { situacao });
  return requisicao<AtualizacaoDaLista[]>(`/atualizacoes?${q.toString()}`);
};
export const TAMANHO_DA_PAGINA_DE_ATUALIZACOES = 30;
/** Uma página da lista (`GET /atualizacoes/pagina`): na `ordem` pedida (sem ela, pela data da atualização), com o total da situação e dos filtros. */
export const listarAtualizacoesPagina = (
  situacao: SituacaoAtualizacao,
  pagina: number,
  meus = false,
  filtro: FiltroAtualizacoes = {},
  ordem?: OrdemDasAtualizacoes,
) => {
  const q = filtroDeAtualizacoes(meus, filtro, {
    situacao,
    ...(ordem ? { ordem } : {}),
    pagina: String(pagina),
    tamanho: String(TAMANHO_DA_PAGINA_DE_ATUALIZACOES),
  });
  return requisicao<PaginaDeAtualizacoes>(
    `/atualizacoes/pagina?${q.toString()}`,
  );
};
/** Quantas há em cada situação (o número das abas) com os mesmos filtros da lista. */
export const contagensAtualizacoes = (
  meus = false,
  filtro: FiltroAtualizacoes = {},
) =>
  requisicao<Record<SituacaoAtualizacao, number>>(
    `/atualizacoes/contagens?${filtroDeAtualizacoes(meus, filtro).toString()}`,
  );
export const atualizacoesDoAluno = (id: string) =>
  requisicao<Atualizacao[]>(`/alunos/${seg(id)}/atualizacoes`);
export const atualizacaoDoAluno = (id: string) =>
  requisicao<Atualizacao>(`/alunos/${seg(id)}/atualizacao`);
export const evolucaoRespostasDoAluno = (id: string) =>
  requisicao<EvolucaoRespostas>(`/alunos/${seg(id)}/atualizacoes/evolucao`);
/** Últimos acontecimentos do aluno (Resumo da ficha); o servidor corta o limite em 1 a 20 e confere a permissão de cada tipo. */
export const atividadeRecenteDoAluno = (id: string, limite = 5) =>
  requisicao<AtividadeRecente>(
    `/alunos/${seg(id)}/atividade-recente?limite=${limite}`,
  );

// ---- Reengajamento automático (push para quem sumiu; `MARCA_ALTERAR` e perfil Administrador, para ler e para salvar; `dias` só 3, 7 ou 14) ----

export const reengajamentoConfiguracao = () =>
  requisicao<ReengajamentoConfiguracao>("/reengajamento/configuracao");
export const salvarReengajamento = (corpo: ReengajamentoConfiguracao) =>
  requisicao<ReengajamentoConfiguracao>("/reengajamento/configuracao", {
    metodo: "PUT",
    corpo,
  });

// ---- Regras de atenção do treinador (só com `regrasAtencaoHabilitada`; desligada, 503; `docs/planos/regras-de-atencao.md`) ----

/** As regras, a versão da lista, o teto e as perguntas que a tela oferece (`ATUALIZACAO_LER`). */
export const obterRegrasDeAtencao = () =>
  requisicao<RegrasDeAtencaoResposta>("/regras-de-atencao");
/** Lote atômico (C1, `REGRA_ATENCAO_ALTERAR`): monte o corpo com `corpoDoLote` de `dominio/regrasDeAtencao`. */
export const salvarRegrasDeAtencao = (corpo: SalvarRegrasDeAtencao) =>
  requisicao<RegrasDeAtencaoResposta>("/regras-de-atencao", {
    metodo: "PUT",
    corpo,
  });
/** Preferência da conta do membro (C7): o aviso no celular quando a atualização de um aluno tem pontos de atenção. */
export const obterPreferenciasDePush = () =>
  requisicao<PreferenciasDePush>("/eu/preferencias-de-push");
export const salvarPreferenciasDePush = (corpo: PreferenciasDePush) =>
  requisicao<PreferenciasDePush>("/eu/preferencias-de-push", {
    metodo: "PUT",
    corpo,
  });
export const obterPreferenciasDoSino = () =>
  requisicao<PreferenciasDoSino>("/notificacoes/preferencias");
export const salvarPreferenciasDoSino = (corpo: Partial<PreferenciasDoSino>) =>
  requisicao<PreferenciasDoSino>("/notificacoes/preferencias", {
    metodo: "PUT",
    corpo,
  });
/** Token do aparelho do membro da equipe (C7; o do aluno é `/aluno/push-token`): só no corpo, idempotente. */
export const registrarPushTokenDoTreinador = (
  token: string,
  plataforma: "ANDROID" | "IOS",
) =>
  requisicao<void>("/eu/push-token", {
    metodo: "PUT",
    corpo: { token, plataforma },
  });
/** Apaga o token informado; sem token o servidor apaga todos os do usuário (os outros aparelhos também). */
export const removerPushTokenDoTreinador = (token?: string) =>
  requisicao<void>(
    "/eu/push-token",
    token
      ? { metodo: "DELETE", corpo: { token }, semRepetir: true }
      : { metodo: "DELETE", semRepetir: true },
  );
/** Etapa 2 (C8): as regras ligadas e a exceção do aluno em cada uma. */
export const obterRegrasDeAtencaoDoAluno = (alunoId: string) =>
  requisicao<RegrasDoAlunoResposta>(
    `/alunos/${seg(alunoId)}/regras-de-atencao`,
  );
/** Etapa 2: outro número ou desligada só para este aluno (vale a partir do próximo envio). */
export const salvarRegraDeAtencaoDoAluno = (
  alunoId: string,
  regraId: string,
  corpo: SalvarRegraDoAluno,
) =>
  requisicao<RegrasDoAlunoResposta>(
    `/alunos/${seg(alunoId)}/regras-de-atencao/${seg(regraId)}`,
    { metodo: "PUT", corpo },
  );
/** Etapa 2: volta à regra geral (apaga a exceção). */
export const voltarRegraDeAtencaoDoAlunoAGeral = (
  alunoId: string,
  regraId: string,
) =>
  requisicao<void>(
    `/alunos/${seg(alunoId)}/regras-de-atencao/${seg(regraId)}`,
    { metodo: "DELETE" },
  );

// ---- Fotos da atualização (bytes só pela API, com token; nada de link direto para o bucket) ----

export const configuracaoDeFotos = () =>
  requisicao<ConfiguracaoDeFotos>("/aluno/fotos/configuracao");

/** `arquivo`: FormData com o campo `arquivo` (JPEG já sem EXIF); `pastaId` vai junto. */
/** Destino da foto pendente: a pasta (atualização) ou a anamnese. */
export type DestinoDaFoto = { pastaId: string } | { anamneseId: string };
export const enviarFoto = (destino: DestinoDaFoto, arquivo: FormData) =>
  requisicao<{ id: string }>(
    `/aluno/fotos?${"pastaId" in destino ? `pastaId=${encodeURIComponent(destino.pastaId)}` : `anamneseId=${encodeURIComponent(destino.anamneseId)}`}`,
    { metodo: "POST", corpoBruto: arquivo, limiteMs: 60000 },
  );

export const removerFoto = (id: string) =>
  requisicao<void>(`/aluno/fotos/${seg(id)}`, { metodo: "DELETE" });

export const baixarFotoDoAluno = (id: string) =>
  requisicao<Blob>(`/aluno/fotos/${seg(id)}`, {
    binario: true,
    limiteMs: 60000,
  });

// ---- Foto de perfil do aluno (opcional; bytes só pela API, com token) ----

/** `arquivo`: FormData com o campo `arquivo` (JPEG já reduzido e sem EXIF). Troca a foto atual, se houver. */
export const trocarFotoDePerfil = (arquivo: FormData) =>
  requisicao<{ atualizadaEm: string }>("/aluno/foto-perfil", {
    metodo: "PUT",
    corpoBruto: arquivo,
    limiteMs: 60000,
  });

export const removerFotoDePerfil = () =>
  requisicao<void>("/aluno/foto-perfil", { metodo: "DELETE" });

export const meusDados = () =>
  requisicao<MeusDadosResponse>("/aluno/meus-dados");
export const salvarMeusDados = (corpo: MeusDadosRequest) =>
  requisicao<MeusDadosResponse>("/aluno/meus-dados", { metodo: "PUT", corpo });

export const cicloDaAluna = () =>
  requisicao<import("./tipos").CicloDaAluna>("/aluno/ciclo");
/** Liga, religa ou revisa o texto antigo. */
export const ativarCiclo = (corpo: {
  consentimentoVersao: number;
  duracaoHabitual: number | null;
  compartilhamento: import("../dominio/cicloMenstrual").CompartilhamentoDoCiclo;
  momento: import("./tipos").MomentoDoCicloApi;
}) =>
  requisicao<import("./tipos").CicloDaAluna>("/aluno/ciclo/ativar", {
    metodo: "POST",
    corpo,
  });
export const desativarCiclo = () =>
  requisicao<import("./tipos").CicloDaAluna>("/aluno/ciclo/desativar", {
    metodo: "POST",
  });
export const configurarCiclo = (
  duracaoHabitual: number | null,
  mostrarFases: boolean,
) =>
  requisicao<import("./tipos").CicloDaAluna>("/aluno/ciclo/configuracao", {
    metodo: "PUT",
    corpo: { duracaoHabitual, mostrarFases },
  });
export const gravarRegistroDeCiclo = (
  id: string,
  inicio: string,
  fim: string | null,
) =>
  requisicao<import("./tipos").RegistroDeCicloApi>("/aluno/ciclo/registros", {
    metodo: "POST",
    corpo: { id, inicio, fim },
  });
export const alterarRegistroDeCiclo = (
  id: string,
  inicio: string,
  fim: string | null,
) =>
  requisicao<import("./tipos").RegistroDeCicloApi>(
    `/aluno/ciclo/registros/${seg(id)}`,
    { metodo: "PUT", corpo: { id, inicio, fim } },
  );
export const apagarRegistroDeCiclo = (id: string) =>
  requisicao<void>(`/aluno/ciclo/registros/${seg(id)}`, { metodo: "DELETE" });
export const apagarCiclo = () =>
  requisicao<void>("/aluno/ciclo", { metodo: "DELETE" });
export const gravarDiaDeCiclo = (
  data: string,
  corpo: {
    id: string;
    fluxo: string | null;
    colica: string | null;
    sintomas: string[];
    observacao: string | null;
    /** Só depois do aceite do texto atual. O PUT substitui o dia inteiro: o que não for mandado sai. */
    energia?: import("../dominio/cicloMenstrual").EnergiaDoDia | null;
    sono?: import("../dominio/cicloMenstrual").SonoDoDia | null;
    humor?: import("../dominio/cicloMenstrual").HumorDoDia | null;
  },
) =>
  // A data vai no corpo: o endereço cai em log, e o dia do ciclo é dado de saúde.
  requisicao<import("./tipos").DiaDeCicloApi>("/aluno/ciclo/dias", {
    metodo: "PUT",
    corpo: { data, ...corpo },
  });
export const apagarDiaDeCiclo = (data: string) =>
  requisicao<void>("/aluno/ciclo/dias/apagar", { metodo: "POST", corpo: { data } });
export const cicloDoAluno = (alunoId: string) =>
  requisicao<import("./tipos").CicloDoTreinador>(
    `/alunos/${seg(alunoId)}/ciclo`,
  );
export const compartilharCiclo = (
  compartilhamento: import("../dominio/cicloMenstrual").CompartilhamentoDoCiclo,
) =>
  requisicao<import("./tipos").CicloDaAluna>("/aluno/ciclo/compartilhamento", {
    metodo: "PUT",
    corpo: { compartilhamento },
  });
export const gravarMomentoDoCiclo = (
  momento: import("./tipos").MomentoDoCicloApi,
) =>
  requisicao<import("./tipos").CicloDaAluna>("/aluno/ciclo/momentos", {
    metodo: "POST",
    corpo: momento,
  });
export const alterarMomentoDoCiclo = (
  momento: import("./tipos").MomentoDoCicloApi,
) =>
  requisicao<import("./tipos").CicloDaAluna>(
    `/aluno/ciclo/momentos/${seg(momento.id)}`,
    { metodo: "PUT", corpo: momento },
  );
export const apagarMomentoDoCiclo = (id: string) =>
  requisicao<import("./tipos").CicloDaAluna>(
    `/aluno/ciclo/momentos/${seg(id)}`,
    { metodo: "DELETE" },
  );
/** "Agora não" no convite, e o aviso de revisão já visto. Vale em todos os aparelhos. */
export const dispensarConviteDoCiclo = () =>
  requisicao<void>("/aluno/ciclo/convite/dispensar", { metodo: "POST" });
/** O arquivo é da titular: não passa por tela nem fica em memória além do download. */
export const exportarMeuCiclo = () =>
  requisicao<Pick<import("./tipos").CicloDaAluna, "momentos" | "registros" | "dias">>("/aluno/ciclo/exportacao");

/** 404 = sem foto. */
export const baixarFotoDePerfil = () =>
  requisicao<Blob>("/aluno/foto-perfil", { binario: true, limiteMs: 30000 });

/** Equipe (ALUNO_LER); 404 = sem foto. */
export const baixarFotoDePerfilDoAluno = (alunoId: string) =>
  requisicao<Blob>(`/alunos/${seg(alunoId)}/foto-perfil`, {
    binario: true,
    limiteMs: 30000,
  });

/** Equipe (ALUNO_ALTERAR): troca a foto de perfil do aluno. `arquivo`: FormData com `arquivo` (JPEG já reduzido e sem EXIF). */
export const trocarFotoDePerfilDoAluno = (alunoId: string, arquivo: FormData) =>
  requisicao<{ atualizadaEm: string }>(`/alunos/${seg(alunoId)}/foto-perfil`, {
    metodo: "PUT",
    corpoBruto: arquivo,
    limiteMs: 60000,
  });

/** Equipe (ALUNO_ALTERAR): apaga a foto de perfil do aluno (204, mesmo sem foto). */
export const removerFotoDePerfilDoAluno = (alunoId: string) =>
  requisicao<void>(`/alunos/${seg(alunoId)}/foto-perfil`, { metodo: "DELETE" });

export const baixarFotoDoTreinador = (atualizacaoId: string, fotoId: string) =>
  requisicao<Blob>(`/atualizacoes/${seg(atualizacaoId)}/fotos/${seg(fotoId)}`, {
    binario: true,
    limiteMs: 60000,
  });

/** Equipe (`FOTO_HISTORICA_ALTERAR`): foto antiga do aluno. `dados`: FormData com `arquivo` (JPEG já reduzido), `data` (AAAA-MM-DD) e `posicao`. */
export const enviarFotoAntiga = (alunoId: string, dados: FormData) =>
  requisicao<{ id: string }>(`/alunos/${seg(alunoId)}/fotos/historicas`, { metodo: "POST", corpoBruto: dados, limiteMs: 60000 });
export const removerFotoAntiga = (alunoId: string, fotoId: string) =>
  requisicao<void>(`/alunos/${seg(alunoId)}/fotos/historicas/${seg(fotoId)}`, { metodo: "DELETE" });
export const baixarFotoAntiga = (alunoId: string, fotoId: string) =>
  requisicao<Blob>(`/alunos/${seg(alunoId)}/fotos/historicas/${seg(fotoId)}`, { binario: true, limiteMs: 60000 });
/** Guardar no aparelho: qualquer foto de evolução, e a auditoria registra quem baixou. */
export const baixarArquivoDaFoto = (alunoId: string, fotoId: string) =>
  requisicao<Blob>(`/alunos/${seg(alunoId)}/fotos/${seg(fotoId)}/download`, { metodo: "POST", binario: true, limiteMs: 60000 });
/** Foto enviada pelo aluno (atualização ou anamnese); a antiga sai por `removerFotoAntiga`. */
export const excluirFotoDoAluno = (alunoId: string, fotoId: string) =>
  requisicao<void>(`/alunos/${seg(alunoId)}/fotos/${seg(fotoId)}`, { metodo: "DELETE" });

export const fotosDoAluno = (id: string) =>
  requisicao<FotoDaLinha[]>(`/alunos/${seg(id)}/fotos`);
export const linhaDoTempoDeFotos = () =>
  requisicao<FotoDaLinha[]>("/aluno/fotos/linha-do-tempo");
/** Link de inscrição com a indicação do próprio aluno (código no fragmento). 404 sem link aberto. Nunca em log. */
export const linkDeIndicacao = () =>
  requisicao<{ link: string }>("/aluno/indicacao");
export const usoDeImagem = () =>
  requisicao<{ autorizadoEm: string | null }>("/aluno/uso-de-imagem");
export const definirUsoDeImagem = (autorizado: boolean) =>
  requisicao<{ autorizadoEm: string | null }>("/aluno/uso-de-imagem", {
    metodo: "PUT",
    corpo: { autorizado },
  });
/** "Uso do que você escreve" (item 45): só o próprio aluno lê e grava. `autorizadoEm` nulo = desligado; `texto` é o que se aceita. `podeAutorizar` falso (menor de 18 ou sem data de nascimento): só retira. */
export interface FeedbackEmPost { autorizadoEm: string | null; versao: number; texto: string; podeAutorizar: boolean }
export const feedbackEmPost = () =>
  requisicao<FeedbackEmPost>("/aluno/feedback-em-post");
export const definirFeedbackEmPost = (autorizado: boolean, versao?: number) =>
  requisicao<FeedbackEmPost>("/aluno/feedback-em-post", {
    metodo: "PUT",
    corpo: { autorizado, versao },
  });
/** Para a revisão da atualização: dá para usar em um post o que este aluno escreveu? */
export const feedbackEmPostDaAtualizacao = (id: string) =>
  requisicao<{ autorizado: boolean }>(`/atualizacoes/${seg(id)}/feedback-em-post`);
export const gerarComparacao = (alunoId: string, pedido: PedidoDeComparacao) =>
  requisicao<Blob>(`/alunos/${seg(alunoId)}/fotos/comparacao`, {
    metodo: "POST",
    corpo: pedido,
    binario: true,
    limiteMs: 60000,
  });
export const detalheAtualizacao = (id: string) =>
  requisicao<Atualizacao>(`/atualizacoes/${seg(id)}`);
export const responderAtualizacao = (
  id: string,
  texto: string,
  versao: number,
) =>
  requisicao<Atualizacao>(`/atualizacoes/${seg(id)}/feedback`, {
    metodo: "PUT",
    corpo: { texto, versao },
  });
/** Revisada sem feedback: sai de "Para revisar"; idempotente na API. */
export const marcarAtualizacaoRevisada = (id: string, versao: number) =>
  requisicao<Atualizacao>(`/atualizacoes/${seg(id)}/revisar`, {
    metodo: "POST",
    corpo: { versao },
  });

/** Uma função por rota da API. As telas não montam URL nem método. */

// ---- Sessão ----

/**
 * `turnstileToken`: token de uso único do widget, só quando a verificação humana está ligada (vale no 1º envio e no do MFA).
 * `novaSenha`: só no passo "Crie sua senha" (a `senha` é a provisória que o treinador passou).
 */
export const entrar = (
  email: string,
  senha: string,
  codigoMfa?: string,
  turnstileToken?: string,
  novaSenha?: string,
) =>
  requisicao<RespostaDeEntrada>("/auth/login", {
    metodo: "POST",
    corpo: {
      email,
      senha,
      ...(codigoMfa ? { codigoMfa } : {}),
      ...(turnstileToken ? { turnstileToken } : {}),
      ...(novaSenha ? { novaSenha } : {}),
    },
    semRenovar: true,
  });

/**
 * Termina o "Entrar como": abre a sessão da conta escolhida com o `token` da `EscolhaDeConta`. A resposta é a do login de uma
 * conta, inclusive 401 `MFA_NECESSARIO`/`MFA_CODIGO_INVALIDO` (mande de novo com `codigoMfa`) e `TROCA_DE_SENHA_NECESSARIA`
 * (mande de novo com `novaSenha`), que não gastam o token. 401 `ESCOLHA_INVALIDA`: venceu, já foi usada ou a conta mudou; volte
 * ao login. 429 `LOGIN_LIMITADO` como no login.
 */
export const escolherConta = (
  token: string,
  usuarioId: string,
  codigoMfa?: string,
  novaSenha?: string,
) =>
  requisicao<LoginResponse>("/auth/login/escolher", {
    metodo: "POST",
    corpo: {
      token,
      usuarioId,
      ...(codigoMfa ? { codigoMfa } : {}),
      ...(novaSenha ? { novaSenha } : {}),
    },
    semRenovar: true,
  });

// ---- Verificação em duas etapas (treinador) ----

export const mfaStatus = () => requisicao<MfaStatus>("/eu/mfa");
export const mfaPreparar = (senha: string) =>
  requisicao<MfaPreparacao>("/eu/mfa/preparar", {
    metodo: "POST",
    corpo: { senha },
  });
export const mfaAtivar = (senha: string, codigo: string) =>
  requisicao<MfaAtivacao>("/eu/mfa/ativar", {
    metodo: "POST",
    corpo: { senha, codigo },
  });
export const mfaDesativar = (senha: string, codigo: string) =>
  requisicao<LoginResponse>("/eu/mfa/desativar", {
    metodo: "POST",
    corpo: { senha, codigo },
  });

export const sairDaApi = (refreshToken: string | null) =>
  requisicao<void>("/auth/logout", {
    metodo: "POST",
    corpo: refreshToken ? { refreshToken } : undefined,
    semRenovar: true,
  });

/**
 * Pede o cadastro de treinador (sem senha) com os dados de cobrança: 202 `{aceito:true}` sempre, exista o e-mail ou não; a API
 * manda o link `/cadastro-confirmar#codigo=...` ao e-mail. 400 `DADOS_INVALIDOS` com `fieldErrors` por campo, 404 = cadastro
 * fechado, 503 `CADASTRO_INDISPONIVEL`, 429 com `Retry-After`.
 */
export const cadastrarTreinador = (dados: CorpoDoCadastro) =>
  requisicao<{ aceito: boolean }>("/auth/cadastro-treinador", {
    metodo: "POST",
    corpo: dados,
    semRenovar: true,
  });

/** O nome digitado no pedido, para a tela do link; não gasta o código. 404 `CADASTRO_LINK_INVALIDO`. */
export const consultarCadastroTreinador = (codigo: string) =>
  requisicao<{ nome: string }>("/auth/cadastro-treinador/consultar", {
    metodo: "POST",
    corpo: { codigo },
    semRenovar: true,
  });

/** Confirma o cadastro pelo código do link (sempre no corpo) e cria a conta: devolve a sessão. 404 `CADASTRO_LINK_INVALIDO`, 409 `CADASTRO_CONVITE_DA_CONTRATACAO` ou `TERMOS_DESATUALIZADOS`. */
export const confirmarCadastroTreinador = (dados: {
  codigo: string;
  senha: string;
  /** A caixa de aceite dos termos e da privacidade: a API só cria a conta com `true`. */
  aceitouTermos: boolean;
  /** A versão lida (`GET /publico/termos`): só a vigente é aceita. */
  versaoTermos: string;
}) =>
  requisicao<LoginResponse>("/auth/cadastro-treinador/confirmar", {
    metodo: "POST",
    corpo: dados,
    semRenovar: true,
  });

export const eu = () => requisicao<EuResponse>("/eu");

/** Troca o código de suporte da Central (sempre no corpo) pelo token de suporte: 30 min, sem refresh. 404 = inválido, usado ou vencido; 429 com `Retry-After`. */
export const trocarCodigoDeSuporte = (codigo: string) =>
  requisicao<LoginResponse>("/auth/suporte/trocar", {
    metodo: "POST",
    corpo: { codigo },
    semRenovar: true,
  });

/** "Sair" do modo suporte: o token deixa de valer no servidor e a saída vai para a auditoria da consultoria. */
export const sairDoSuporte = () =>
  requisicao<void>("/auth/suporte/sair", { metodo: "POST", semRenovar: true });

/** Modo do editor de treino da conta (só treinador): nulo volta a seguir o padrão da consultoria. A resposta é o gravado. */
export const alterarModoDoEditorDaConta = (
  modoDoEditor: import("../dominio/preferencias").ModoDoEditor | null,
) =>
  requisicao<{
    modoDoEditor: import("../dominio/preferencias").ModoDoEditor | null;
  }>("/eu/modo-do-editor", { metodo: "PUT", corpo: { modoDoEditor } });

export const termos = () => requisicao<TermosVigentes>("/termos");

/** Página pública de Privacidade e de Termos de uso (sem login); o texto é sempre o da API. */
export const termosPublicos = () =>
  // Sem o cache HTTP: a versão enviada no aceite e o texto aberto têm de ser os vigentes.
  requisicao<TermosPublicos>("/publico/termos", { semRenovar: true, semCache: true });

export const aceitarTermos = (versao: string) =>
  requisicao<TermosVigentes>("/termos/aceite", {
    metodo: "POST",
    corpo: { versao },
  });

export const trocarSenha = (senhaAtual: string, senhaNova: string) =>
  requisicao<LoginResponse>("/eu/senha", {
    metodo: "PUT",
    corpo: { senhaAtual, senhaNova },
    // Troca as credenciais e devolve sessão nova: repetir depois de um 502 já aplicado daria 400 na senha atual.
    // Sem `semRenovar`: a rota é autenticada e precisa renovar o token vencido no 401.
    semRepetir: true,
  });

/** Aluno sem senha: envia o código de 6 dígitos ao e-mail para "Criar senha" (202 sempre; 409 `SENHA_JA_DEFINIDA` com senha). */
export const pedirCodigoParaCriarSenha = () =>
  requisicao<PedidoAceito>("/eu/senha/codigo", { metodo: "POST" });
/** Cria a primeira senha com o código do e-mail: devolve a sessão nova (as outras caem). 409 `SENHA_JA_DEFINIDA`. */
export const criarSenhaComCodigo = (dados: CriarSenhaRequest) =>
  requisicao<LoginResponse>("/eu/senha/criar", {
    metodo: "POST",
    corpo: dados,
  });

// ---- Login do aluno por código de 6 dígitos (OTP) ----

/**
 * Pede o código ao e-mail (D19, 05/12): 202 `{aceito:true}` só quando o código foi enviado; 404 `OTP_EMAIL_SEM_ACESSO` sem acesso
 * liberado, 429 `LOGIN_LIMITADO` (com `Retry-After`) e 503 `CODIGO_INDISPONIVEL` sem e-mail de verdade. Nunca em log: e-mail nem código.
 */
export const solicitarCodigoDeAcesso = (dados: SolicitarCodigoRequest) =>
  requisicao<PedidoAceito>("/auth/otp/solicitar", {
    metodo: "POST",
    corpo: {
      email: dados.email.trim(),
      ...(dados.turnstileToken ? { turnstileToken: dados.turnstileToken } : {}),
    },
    semRenovar: true,
  });

/**
 * Confere o código e abre a sessão (a mesma resposta do login, inclusive a escolha quando o código vale em mais de uma conta de
 * aluno do e-mail). 401 `CREDENCIAIS_INVALIDAS` uniforme; 429 `LOGIN_LIMITADO`.
 */
export const entrarComCodigo = (dados: EntrarComCodigoRequest) =>
  requisicao<RespostaDeEntrada>("/auth/otp/verificar", {
    metodo: "POST",
    corpo: { email: dados.email.trim(), codigo: dados.codigo },
    semRenovar: true,
  });

// ---- Push do Expo (aviso de compromisso no celular) ----

/** Registra o token deste aparelho (idempotente). O valor do token nunca vai a log. */
export const registrarPushToken = (
  token: string,
  plataforma: "ANDROID" | "IOS",
) =>
  requisicao<void>("/aluno/push-token", {
    metodo: "PUT",
    corpo: { token, plataforma },
  });
/** Apaga o token informado. Sem token (o aparelho não o devolveu), o servidor apaga todos os do próprio usuário da sessão. */
export const removerPushToken = (token?: string) =>
  requisicao<void>(
    "/aluno/push-token",
    token
      ? { metodo: "DELETE", corpo: { token }, semRepetir: true }
      : { metodo: "DELETE", semRepetir: true },
  );
export const obterPreferenciaDoLembrete = () =>
  requisicao<PreferenciaDoLembrete>("/aluno/preferencias-de-push");
export const salvarPreferenciaDoLembrete = (lembreteDiario: boolean) =>
  requisicao<PreferenciaDoLembrete>("/aluno/preferencias-de-push", {
    metodo: "PUT",
    corpo: { lembreteDiario },
  });

/**
 * "Excluir minha conta" do aluno: 204 e a sessão deixa de valer no servidor (a do aparelho sai pelo `encerrarLocal`).
 * `credencial` texto = a senha (forma antiga); objeto = `{senha}` ou `{codigoOtp}` (aluno sem senha só tem o código).
 */
export const excluirMinhaConta = (
  credencial: string | CredencialDaExclusao,
  confirmacao: string,
) =>
  requisicao<void>("/aluno/conta/excluir", {
    metodo: "POST",
    corpo: {
      ...(typeof credencial === "string" ? { senha: credencial } : credencial),
      confirmacao,
    },
    valeSemSessao: true,
  });
/** Envia o código de 6 dígitos ao e-mail do aluno para confirmar a exclusão (202; `ALUNO`; mesmo limite do login). */
export const pedirCodigoParaExcluirConta = () =>
  requisicao<PedidoAceito>("/aluno/conta/excluir/codigo", { metodo: "POST" });

// ---- Configuração pública ----

/** O que o app precisa saber antes do login (verificação humana e a chave pública do widget). `semCache` na busca de conferência. */
export const configuracaoPublica = (semCache = false) =>
  // Conferência forçada: além de `cache: 'no-store'` (o fetch do celular pode ignorar), um parâmetro novo fura o `max-age` da resposta.
  requisicao<ConfiguracaoPublica>(
    semCache
      ? `/publico/configuracao?r=${Date.now()}`
      : "/publico/configuracao",
    {
      semRenovar: true,
      semCache,
    },
  );

/** Chamada leve só para saber se a API responde: sem sessão e sem repetir. Quem decide é `aoResponderApi`, não o resultado. */
export const conferirConexao = () =>
  requisicao<unknown>("/actuator/health", { semRenovar: true, semCache: true, limiteMs: 8000 }).then(
    () => undefined,
    () => undefined,
  );

// ---- Convite (público) ----

/** O código vai só no corpo (no caminho ficaria em log de acesso e no histórico). */
export const consultarConvite = (codigo: string) =>
  requisicao<ConvitePublico>("/publico/convites/consultar", {
    metodo: "POST",
    corpo: { codigo },
    semRenovar: true,
  });

export const aceitarConvite = (codigo: string, email: string, senha: string) =>
  requisicao<LoginResponse>("/publico/convites/aceitar", {
    metodo: "POST",
    corpo: { codigo, email, senha },
    semRenovar: true,
  });

// ---- Inscrição pelo link (pública) ----

/** O código é o do link que a consultoria divulga (não é segredo de uso único): vai no caminho, sempre por `seg()`. */
export const inscricaoPublica = (codigo: string) =>
  requisicao<InscricaoPublica>(`/publico/inscricoes/${seg(codigo)}`, {
    semRenovar: true,
  });

export const enviarInscricao = (
  codigo: string,
  corpo: InscricaoPublicaRequest,
) =>
  requisicao<{ mensagem: string; proximoQuestionarioCodigo?: string | null }>(
    `/publico/inscricoes/${seg(codigo)}`,
    { metodo: "POST", corpo, semRenovar: true },
  );

// ---- Treinador: interessados (fila de inscrições) ----

// Link do formulário de inscrição PADRÃO (os mesmos de `/questionarios/{id}/link*`, que a API resolve pelo padrão; 404 sem
// padrão). Toda escrita leva a `versao` lida (`linkVersao`, começa em 0): outra pessoa ou aba mudou antes = 409 `CONFLITO_EDICAO`.
export const configuracaoInscricao = () =>
  requisicao<ConfiguracaoInscricao>("/inscricoes/configuracao");

export const alterarConfiguracaoInscricao = (
  corpo: ConfiguracaoInscricaoRequest,
) =>
  requisicao<ConfiguracaoInscricao>("/inscricoes/configuracao", {
    metodo: "PUT",
    corpo,
  });

/** Campos fixos escondidos da página pública (lista inteira; vazia = todos visíveis). */
export const esconderCamposDaInscricao = (
  camposOcultos: CampoDaInscricao[],
  versao: number,
) =>
  requisicao<ConfiguracaoInscricao>("/inscricoes/configuracao/campos-ocultos", {
    metodo: "PUT",
    corpo: { camposOcultos, versao },
  });

/** Troca o código: o link anterior para de valer na hora. */
export const novoLinkInscricao = (versao: number) =>
  requisicao<ConfiguracaoInscricao>("/inscricoes/configuracao/novo-link", {
    metodo: "POST",
    corpo: { versao },
  });

/** Parâmetros comuns da lista, das contagens e do Kanban (busca, responsáveis, origens e os dois períodos). */
function filtroDaFila(
  filtro: Omit<FiltroDaFila, "situacao" | "pagina">,
): URLSearchParams {
  const q = new URLSearchParams();
  q.set("meus", String(filtro.meus));
  if (filtro.busca?.trim()) q.set("busca", filtro.busca.trim());
  if (!filtro.meus)
    filtro.responsavel?.forEach((r) => q.append("responsavel", r));
  filtro.origem?.forEach((o) => q.append("origem", o));
  filtro.profissao?.forEach((p) => q.append("profissao", p));
  for (const chave of ["de", "ate", "atividadeDe", "atividadeAte"] as const) {
    const valor = filtro[chave];
    if (valor) q.set(chave, valor);
  }
  if (filtro.semRetorno) q.set("semRetorno", "true");
  if (filtro.esfriando) q.set("esfriando", "true");
  filtro.destaque?.forEach((d) => q.append("destaque", d));
  if (filtro.passoPendente) q.set("passoPendente", "true");
  return q;
}

export const listarInscricoes = (filtro: FiltroDaFila) => {
  const q = filtroDaFila(filtro);
  q.set("situacao", filtro.situacao);
  q.set("pagina", String(filtro.pagina));
  if (filtro.tamanho) q.set("tamanho", String(filtro.tamanho));
  if (filtro.ordem && filtro.ordem !== "FILA") q.set("ordem", filtro.ordem);
  return requisicao<PaginaInscricoes>(`/inscricoes?${q.toString()}`);
};
/** Opções do filtro "Profissão" nos outros filtros da fila (o de profissão a API ignora). */
export const profissoesDaFila = (filtro: Omit<FiltroDaFila, "pagina">) => {
  const q = filtroDaFila(filtro);
  q.set("situacao", filtro.situacao);
  return requisicao<Profissoes>(`/inscricoes/profissoes?${q.toString()}`);
};
/** Profissões dos alunos da situação (e, com `meus`, dos meus): sugestões ao digitar e opções do filtro. */
export const profissoesDosAlunos = (filtro: { situacao?: SituacaoFiltro; meus?: boolean } = {}) =>
  requisicao<Profissoes>(
    `/alunos/profissoes?situacao=${filtro.situacao ?? "ATIVO"}&meus=${filtro.meus ?? false}`,
  );
/** Preenche a profissão de quem já tinha respondido (só o vazio); pode repetir. */
export const preencherProfissoes = () =>
  requisicao<ProfissoesPreenchidas>("/alunos/profissoes/preencher", { metodo: "POST" });

/** Quantas há em cada situação com os mesmos filtros da lista (sem a situação) e os retornos pendentes. */
export const contagensInscricoes = (
  filtro: Omit<FiltroDaFila, "situacao" | "pagina">,
) =>
  requisicao<ContagensInscricoes>(
    `/inscricoes/contagens?${filtroDaFila(filtro).toString()}`,
  );

/** Troca o responsável de até 100 inscrições (nulo = sem responsável); tudo ou nada. */
export const responsavelDasInscricoes = (ids: string[], responsavelId: string | null) =>
  requisicao<{ alteradas: number }>("/inscricoes/lote/responsavel", {
    metodo: "PUT",
    corpo: { ids, responsavelId },
  });

/** Recusa ou desistência de até 100 inscrições abertas, com um motivo só; tudo ou nada. */
export const encerrarInscricoes = (ids: string[], corpo: Omit<EncerrarRequest, "versao">) =>
  requisicao<{ alteradas: number }>("/inscricoes/lote/encerrar", {
    metodo: "POST",
    corpo: { ids, ...corpo },
  });

/** Retornos pendentes das inscrições em atendimento, do mais antigo ao mais novo; com `periodo`, só os dele (até 366 dias). */
export const retornosPendentes = (meus: boolean, periodo?: { de: string; ate: string }) =>
  requisicao<RetornoPendente[]>(
    `/inscricoes/retornos?meus=${meus}${periodo ? `&de=${seg(periodo.de)}&ate=${seg(periodo.ate)}` : ""}`,
  );

/** "Para fazer agora": uma linha por pessoa, da mais urgente à menos (até 100 por página). */
export const paraFazerAgora = (meus: boolean, tamanho: number) =>
  requisicao<ParaFazer>(`/inscricoes/para-fazer?meus=${meus}&pagina=0&tamanho=${tamanho}`);

/** Registra o resultado de um contato (409 `INSCRICAO_ENCERRADA` fora do atendimento). */
export const registrarContato = (id: string, corpo: ContatoRequest) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/${seg(id)}/contatos`, { metodo: "POST", corpo });

export const destaquesDaInscricao = () => requisicao<Destaques>("/inscricoes/destaques");

/** Grava a lista inteira das perguntas em destaque (até 3; vazia = nenhuma). */
export const escolherDestaques = (perguntaIds: string[]) =>
  requisicao<Destaques>("/inscricoes/destaques", { metodo: "PUT", corpo: { perguntaIds } });

/** Indicadores do período (`AAAA-MM-DD`, Brasília, até 366 dias). */
export const indicadoresInscricoes = (de: string, ate: string) =>
  requisicao<IndicadoresInscricoes>(
    `/inscricoes/indicadores?de=${seg(de)}&ate=${seg(ate)}`,
  );

/** Planos do Financeiro para a proposta; vazio com o Financeiro desligado. */
export const planosDeReferencia = () =>
  requisicao<PlanoDeReferencia[]>("/inscricoes/planos-de-referencia");

/** Cadastro à mão de quem chegou fora do link (`INSCRICAO_ALTERAR`); devolve o detalhe novo. */
export const criarInscricaoManual = (corpo: CriarInscricaoManualRequest) =>
  requisicao<InscricaoDetalhe>("/inscricoes", { metodo: "POST", corpo });

export const inscricao = (id: string) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/${seg(id)}`);

/** A inscrição que virou este aluno (`INSCRICAO_LER` e `ALUNO_LER`); 404 = ele não veio de uma. */
export const inscricaoDoAluno = (alunoId: string) =>
  requisicao<InscricaoDetalhe>(`/alunos/${seg(alunoId)}/inscricao`);

export const alterarInscricao = (id: string, corpo: AlterarInscricaoRequest) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/${seg(id)}`, {
    metodo: "PUT",
    corpo,
  });

export const notaNaInscricao = (id: string, texto: string) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/${seg(id)}/notas`, {
    metodo: "POST",
    corpo: { texto },
  });

/** Só entre as etapas abertas (Kanban e "Mover para"). */
export const etapaDaInscricao = (
  id: string,
  situacao: EtapaAberta,
  versao: number,
) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/${seg(id)}/etapa`, {
    metodo: "PUT",
    corpo: { situacao, versao },
  });

/** Recusar ou "desistiu", sempre com motivo. */
export const encerrarInscricao = (id: string, corpo: EncerrarRequest) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/${seg(id)}/encerrar`, {
    metodo: "POST",
    corpo,
  });

/** Volta ao atendimento um encerramento (novo ciclo; o anterior fica no histórico). */
export const reabrirInscricao = (id: string, motivo: string, versao: number) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/${seg(id)}/reabrir`, {
    metodo: "POST",
    corpo: { motivo, versao },
  });

export const propostaDaInscricao = (id: string, corpo: PropostaRequest) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/${seg(id)}/proposta`, {
    metodo: "PUT",
    corpo,
  });

export const origemDaInscricao = (
  id: string,
  origem: Origem | null,
  versao: number,
) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/${seg(id)}/origem`, {
    metodo: "PUT",
    corpo: { origem, versao },
  });

export const marcarRetorno = (id: string, corpo: RetornoRequest) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/${seg(id)}/retornos`, {
    metodo: "POST",
    corpo,
  });

export const alterarRetorno = (
  retornoId: string,
  corpo: RetornoRequest & { versao: number },
) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/retornos/${seg(retornoId)}`, {
    metodo: "PUT",
    corpo,
  });

export const concluirRetorno = (retornoId: string, versao: number) =>
  requisicao<InscricaoDetalhe>(
    `/inscricoes/retornos/${seg(retornoId)}/concluir`,
    { metodo: "POST", corpo: { versao } },
  );

export const inscricoesSemelhantes = (id: string) =>
  requisicao<Semelhantes>(`/inscricoes/${seg(id)}/semelhantes`);

/** A equipe confirma que esta inscrição é da mesma pessoa de outra (anterior). Nada é juntado nem apagado. */
export const relacionarInscricao = (
  id: string,
  outraId: string,
  versao: number,
) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/${seg(id)}/relacao`, {
    metodo: "PUT",
    corpo: { outraId, versao },
  });

export const desfazerRelacaoDaInscricao = (id: string, versao: number) =>
  requisicao<InscricaoDetalhe>(
    `/inscricoes/${seg(id)}/relacao?versao=${seg(versao)}`,
    { metodo: "DELETE" },
  );

/** Gera o link de pagamento do interessado, no valor da proposta ou do plano (`INSCRICAO_ALTERAR` + `FINANCEIRO_ALTERAR`). */
export const gerarLinkDaInscricao = (
  id: string,
  corpo: GerarCobrancaOnlineRequest,
) =>
  requisicao<InscricaoDetalhe>(`/inscricoes/${seg(id)}/cobranca-online`, {
    metodo: "POST",
    corpo,
  });

export const cancelarLinkDaInscricao = (id: string, cobrancaId: string) =>
  requisicao<InscricaoDetalhe>(
    `/inscricoes/${seg(id)}/cobranca-online/${seg(cobrancaId)}`,
    { metodo: "DELETE" },
  );

/** Registra que a mensagem foi preparada (copiada ou WhatsApp aberto); nunca "enviada". O texto não vai à API. */
export const mensagemPreparada = (
  id: string,
  modeloId: string | null,
  acao: AcaoDaMensagem,
) =>
  requisicao<void>(`/inscricoes/${seg(id)}/mensagens`, {
    metodo: "POST",
    corpo: { modeloId, acao },
  });

/**
 * Cria o aluno; com `convidar`, o convite de acesso vem na resposta (o código só aparece aqui). Com
 * `anamneseQuestionarioId`, a API atribui essa anamnese ao aluno na mesma operação; o campo vai sempre no corpo
 * (`null` = não enviar).
 */
export const aceitarInscricao = (
  id: string,
  dados: {
    convidar: boolean;
    anamneseQuestionarioId: string | null;
    versao: number;
  },
) =>
  requisicao<AceiteInscricao>(`/inscricoes/${seg(id)}/aceitar`, {
    metodo: "POST",
    corpo: {
      convidar: dados.convidar,
      anamneseQuestionarioId: dados.anamneseQuestionarioId,
      versao: dados.versao,
    },
  });

/**
 * Aprova em 1 passo: aluno (com WhatsApp) + acesso por e-mail + contratação/cobrança opcional + anamnese com link, numa
 * transação (`INSCRICAO_ALTERAR` + `ALUNO_ALTERAR`; `PAGO_AGORA` exige `FINANCEIRO_ALTERAR`; anamnese exige `ANAMNESE_ALTERAR` +
 * `ALUNO_SENSIVEL_LER`). `no-store`: o link da anamnese só vem aqui.
 */
export const aprovarInscricao = (id: string, corpo: AprovarInscricaoRequest) =>
  requisicao<AprovacaoResponse>(`/inscricoes/${seg(id)}/aprovar`, {
    metodo: "POST",
    corpo,
  });

// ---- Treinador: agenda presencial (AGENDA_LER / AGENDA_ALTERAR) ----

/** Compromissos que tocam os dias `de`..`ate` (Brasília, até 62 dias; com `busca`, 366). */
export const listarCompromissos = (filtro: FiltroCompromissos) => {
  const q = new URLSearchParams({ de: filtro.de, ate: filtro.ate });
  if (filtro.responsavel) q.set("responsavel", filtro.responsavel);
  for (const s of filtro.situacoes ?? []) q.append("situacao", s);
  if (filtro.busca) q.set("busca", filtro.busca);
  return requisicao<Compromisso[]>(`/agenda/compromissos?${q.toString()}`);
};
/** `?escopo=` só quando não é `ESTA` (o padrão da API); compromisso avulso aceita só `ESTA`. */
const comEscopo = (caminho: string, escopo?: EscopoDaSerie) =>
  escopo && escopo !== "ESTA" ? `${caminho}?escopo=${escopo}` : caminho;

/** Marca o compromisso (com `repeticao`, a série inteira; responde com a primeira ocorrência). */
export const criarCompromisso = (corpo: CompromissoRequest) =>
  requisicao<Compromisso>("/agenda/compromissos", { metodo: "POST", corpo });
/** Remarca: `alunoIds` troca a lista inteira; `repeticao` não vale aqui (400). */
export const alterarCompromisso = (
  id: string,
  corpo: CompromissoRequest,
  escopo?: EscopoDaSerie,
) =>
  requisicao<Compromisso>(
    comEscopo(`/agenda/compromissos/${seg(id)}`, escopo),
    { metodo: "PUT", corpo },
  );
/** Cancela o compromisso inteiro (`cancelado: true`) ou o reabre (`false`). */
export const alterarCancelamentoCompromisso = (
  id: string,
  corpo: CancelamentoRequest,
  escopo?: EscopoDaSerie,
) =>
  requisicao<Compromisso>(
    comEscopo(`/agenda/compromissos/${seg(id)}/situacao`, escopo),
    { metodo: "POST", corpo },
  );
/** Exclui de vez o que já está cancelado (na série, os cancelados do escopo); 409 `COMPROMISSO_NAO_CANCELADO` nos outros. */
export const excluirCompromisso = (
  id: string,
  versao: number,
  escopo: EscopoDaSerie = "ESTA",
) =>
  requisicao<void>(
    `/agenda/compromissos/${seg(id)}?versao=${versao}&escopo=${escopo}`,
    { metodo: "DELETE" },
  );
/** A situação de um aluno no compromisso (realizado e falta só em `ESTA`, depois do início). */
export const alterarSituacaoDoAluno = (
  id: string,
  alunoId: string,
  corpo: SituacaoDoAlunoRequest,
  escopo?: EscopoDaSerie,
) =>
  requisicao<Compromisso>(
    comEscopo(
      `/agenda/compromissos/${seg(id)}/alunos/${seg(alunoId)}/situacao`,
      escopo,
    ),
    { metodo: "POST", corpo },
  );
/** Quais alunos já têm outro compromisso que sobrepõe o horário (só aviso). */
export const listarAlunosOcupados = (filtro: FiltroAlunosOcupados) => {
  const q = new URLSearchParams({
    data: filtro.data,
    hora: filtro.hora,
    duracaoMinutos: String(filtro.duracaoMinutos),
  });
  for (const id of filtro.alunoIds) q.append("alunoIds", id);
  if (filtro.ignorar) q.set("ignorar", filtro.ignorar);
  return requisicao<AlunoOcupado[]>(
    `/agenda/compromissos/alunos-ocupados?${q.toString()}`,
  );
};
/** Um compromisso só (o cartão "Mudou no Google": o nome do aluno e a `versao` de quem aplica). */
export const detalheDoCompromisso = (id: string) =>
  requisicao<Compromisso>(`/agenda/compromissos/${seg(id)}`);
/** Criado, remarcado, realizado, falta, cancelado e reaberto, do mais antigo ao mais novo. */
export const historicoDoCompromisso = (id: string) =>
  requisicao<HistoricoDoCompromisso>(
    `/agenda/compromissos/${seg(id)}/historico`,
  );

// ---- Google Agenda do próprio membro (AGENDA_LER; só com a chave ligada, senão 503) ----
export const obterGoogleAgenda = () => requisicao<ConexaoGoogleAgenda>("/agenda/google");
/** Devolve o endereço da tela de consentimento do Google (com o `state` de uso único). */
export const autorizarGoogleAgenda = () => requisicao<{ url: string }>("/agenda/google/autorizacao", { metodo: "POST" });
export const conectarGoogleAgenda = (codigo: string, estado: string) =>
  requisicao<ConexaoGoogleAgenda>("/agenda/google/conexao", { metodo: "POST", corpo: { codigo, estado } });
export const desconectarGoogleAgenda = () => requisicao<void>("/agenda/google/conexao", { metodo: "DELETE" });
/** O `error` que o Google devolveu no retorno (ex.: `access_denied`): explica e gera o código de suporte. */
export const registrarRecusaGoogleAgenda = (motivo: string) =>
  requisicao<RecusaGoogleAgenda>("/agenda/google/recusa", { metodo: "POST", corpo: { motivo } });
export const salvarPreferenciasGoogleAgenda = (mostrarTitulo: boolean) =>
  requisicao<ConexaoGoogleAgenda>("/agenda/google/preferencias", { metodo: "PUT", corpo: { mostrarTitulo } });
/** "Sincronizar agora" e ao abrir a Agenda; repetida em menos de 30 s não chama o Google. */
export const sincronizarGoogleAgenda = () => requisicao<ConexaoGoogleAgenda>("/agenda/google/sincronizar", { metodo: "POST" });
export const listarMudancasGoogleAgenda = () => requisicao<MudancaGoogleAgenda[]>("/agenda/google/mudancas");
/** "Manter": o app volta a mandar o dele. "Aplicar no app" usa as rotas de sempre do compromisso ou retorno. */
export const manterMudancaGoogleAgenda = (itemId: string) =>
  requisicao<void>(`/agenda/google/mudancas/${seg(itemId)}/manter`, { metodo: "POST" });
export const listarItensGoogleAgenda = () => requisicao<ItensGoogleAgenda>("/agenda/google/itens");
/** As outras agendas (só leitura, só para quem conectou). A volta do Google usa `conectarGoogleAgenda` e `registrarRecusaGoogleAgenda`. */
export const autorizarOutrasAgendasGoogle = () => requisicao<{ url: string }>("/agenda/google/outras/autorizacao", { metodo: "POST" });
export const listarOutrasAgendasGoogle = () => requisicao<OutraAgendaGoogle[]>("/agenda/google/outras/agendas");
/** Até 20; vazio = nenhuma. */
export const escolherOutrasAgendasGoogle = (escolhidas: readonly string[]) =>
  requisicao<OutraAgendaGoogle[]>("/agenda/google/outras/agendas", { metodo: "PUT", corpo: { escolhidas } });
/** Até 62 dias por pedido. */
export const listarEventosDoGoogle = ({ de, ate }: { de: string; ate: string }) =>
  requisicao<EventosDoGoogle>(`/agenda/google/outras/eventos?de=${de}&ate=${ate}`);
/** Desliga e apaga o que foi lido; a agenda "Overtraining" continua conectada. */
export const desligarOutrasAgendasGoogle = () => requisicao<void>("/agenda/google/outras", { metodo: "DELETE" });

// ---- Treinador: calendário (agendas pessoais e eventos sem aluno; AGENDA_LER / AGENDA_ALTERAR) ----

/** As minhas agendas pessoais, em ordem alfabética. */
export const listarAgendasPessoais = () =>
  requisicao<AgendaPessoal[]>("/agenda/agendas");
export const criarAgendaPessoal = (corpo: AgendaPessoalRequest) =>
  requisicao<AgendaPessoal>("/agenda/agendas", { metodo: "POST", corpo });
/** Renomeia ou recolore: `versao` é a da agenda lida (409 `CONFLITO_EDICAO`). */
export const alterarAgendaPessoal = (id: string, corpo: AgendaPessoalRequest) =>
  requisicao<AgendaPessoal>(`/agenda/agendas/${seg(id)}`, {
    metodo: "PUT",
    corpo,
  });
/** Quantos eventos a agenda tem: o número da confirmação de apagar. */
export const contarEventosDaAgenda = (id: string) =>
  requisicao<ContagemDaAgenda>(`/agenda/agendas/${seg(id)}/contagem`);
/** Apaga a agenda e os eventos dela. */
export const apagarAgendaPessoal = (id: string, versao: number) =>
  requisicao<void>(`/agenda/agendas/${seg(id)}?versao=${versao}`, {
    metodo: "DELETE",
  });

/** Ocorrências já expandidas dos meus eventos que tocam `de`..`ate` (até 62 dias; com `busca`, 366). Sem `agendas`, todas as minhas. */
export const listarEventos = (filtro: FiltroEventos) => {
  const q = new URLSearchParams({ de: filtro.de, ate: filtro.ate });
  for (const id of filtro.agendas ?? []) q.append("agendas", id);
  if (filtro.busca) q.set("busca", filtro.busca);
  return requisicao<OcorrenciaDeEvento[]>(`/agenda/eventos?${q.toString()}`);
};
/** O evento (a regra) e a ocorrência `ocorrencia` (`dataOriginal`, AAAA-MM-DD); sem ela, a primeira. */
export const detalheDoEvento = (id: string, ocorrencia?: string | null) =>
  requisicao<EventoDetalhe>(
    `/agenda/eventos/${seg(id)}${ocorrencia ? `?ocorrencia=${encodeURIComponent(ocorrencia)}` : ""}`,
  );
export const criarEvento = (corpo: EventoRequest) =>
  requisicao<EventoDetalhe>("/agenda/eventos", { metodo: "POST", corpo });
/** Só leitura (POST por causa do corpo): o evento que está sendo montado cruza outro meu em até um ano? Nunca grava. */
export const cruzamentosDoEvento = (corpo: CruzamentoRequest) =>
  requisicao<CruzamentoDeEvento>("/agenda/eventos/cruzamentos", {
    metodo: "POST",
    corpo,
  });
/** `escopo` e `ocorrencia` só em série; num evento avulso vale só `ESTA` (o padrão da API, que não vai na rota). */
const comAlvo = (
  caminho: string,
  alvo: AlvoDoEvento,
  extra: URLSearchParams = new URLSearchParams(),
) => {
  if (alvo.escopo && alvo.escopo !== "ESTA") extra.set("escopo", alvo.escopo);
  if (alvo.ocorrencia) extra.set("ocorrencia", alvo.ocorrencia);
  const texto = extra.toString();
  return texto ? `${caminho}?${texto}` : caminho;
};
export const alterarEvento = (
  id: string,
  corpo: EventoRequest,
  alvo: AlvoDoEvento = {},
) =>
  requisicao<EventoDetalhe>(comAlvo(`/agenda/eventos/${seg(id)}`, alvo), {
    metodo: "PUT",
    corpo,
  });
export const excluirEvento = (
  id: string,
  versao: number,
  alvo: AlvoDoEvento = {},
) =>
  requisicao<void>(
    comAlvo(
      `/agenda/eventos/${seg(id)}`,
      alvo,
      new URLSearchParams({ versao: String(versao) }),
    ),
    { metodo: "DELETE" },
  );

/** Cobranças a vencer, fim de contrato e aniversários do período (até 366 dias); cada tipo pede a permissão dele. */
export const extrasDaAgenda = (filtro: { de: string; ate: string; tipos: readonly TipoExtra[]; responsavel?: string | null }) => {
  const q = new URLSearchParams({ de: filtro.de, ate: filtro.ate });
  for (const t of filtro.tipos) q.append("tipo", t);
  if (filtro.responsavel) q.set("responsavel", filtro.responsavel);
  return requisicao<ItemExtra[]>(`/agenda/extras?${q}`);
};
/** Contagem por dia de compromissos e eventos (sem texto), até 366 dias: o Ano. */
export const resumoDaAgenda = (filtro: FiltroResumo) => {
  const q = new URLSearchParams({ de: filtro.de, ate: filtro.ate });
  if (filtro.responsavel) q.set("responsavel", filtro.responsavel);
  for (const s of filtro.situacoes ?? []) q.append("situacao", s);
  for (const id of filtro.agendas ?? []) q.append("agendas", id);
  return requisicao<ResumoDaAgenda>(`/agenda/resumo?${q.toString()}`);
};

// ---- Treinador: marca e configuração ----

export const consultoria = () =>
  requisicao<ConsultoriaResponse>("/consultoria");

/** Domínio de e-mail próprio (`MARCA_ALTERAR`); 503 `DOMINIO_DE_EMAIL_INDISPONIVEL` com a chave desligada. */
export const dominioDeEmail = () =>
  requisicao<DominioDeEmail>("/consultoria/dominio-de-email", { semCache: true });

/** Cadastra (sem `versao`) ou troca só o endereço antes do @ (com a `versao` lida). */
export const salvarDominioDeEmail = (corpo: { dominio: string; endereco: string; versao?: number | null }) =>
  requisicao<DominioDeEmail>("/consultoria/dominio-de-email", { metodo: "PUT", corpo });

export const verificarDominioDeEmail = () =>
  requisicao<DominioDeEmail>("/consultoria/dominio-de-email/verificar", { metodo: "POST" });

export const removerDominioDeEmail = (versao?: number | null) =>
  requisicao<void>(
    `/consultoria/dominio-de-email${versao === null || versao === undefined ? "" : `?versao=${seg(versao)}`}`,
    { metodo: "DELETE" },
  );

export const alterarMarca = (dados: {
  nome: string;
  corPrimaria: string;
  fonteTitulo: Fonte;
  temaPadrao: Tema;
  versao: number;
  diasAtualizacaoPadrao: number | null;
  textosFasesCiclo?: import("./tipos").TextosDasFases | null;
  /** Ausente mantém a gravada. */
  metaDoPeso?: import("./tipos").MetaDoPeso;
  /** Contato: na API, nulo ou ausente mantém o gravado, em branco apaga e preenchido valida e grava (cada campo sozinho). A tela manda os três em todo PUT. */
  whatsapp: string;
  emailRemetenteNome: string;
  emailResponderPara: string;
  /** Redes sociais: nulo ou ausente mantém, em branco apaga, preenchido valida (`@usuario` ou link; 422 `MARCA_INVALIDA` por campo) e grava o link https. */
  redesSociais?: Partial<Record<import("./tipos").RedeDaConsultoria, string>>;
  /** "via Overtraining" nos cartões do aluno (D8). Ausente mantém o gravado (`MarcaService`: só grava quando vem não nulo). */
  mostrarViaOvertraining?: boolean;
  /** O aluno pode trocar por qualquer exercício da biblioteca. Ausente mantém o gravado. */
  alunoTrocaLivre?: boolean;
  /** Modo padrão do editor de treino. Ausente ou nulo mantém o gravado. */
  modoDoEditor?: import("../dominio/preferencias").ModoDoEditor;
  /** A lista de atualizações de toda pasta nova (substitui a gravada). Ausente ou nulo mantém; só a tela dos Padrões manda. */
  atualizacoesPadrao?: import("./tipos").ItemDeAtualizacaoPadrao[];
}) =>
  requisicao<ConsultoriaResponse>("/consultoria/marca", {
    metodo: "PUT",
    corpo: dados,
  });

/** "Alunos anotam aquecimento e feeder", o padrão da consultoria. Pede a permissão de editar metodologias, não a da marca. */
export const alterarAlunosAnotamAquecimento = (alunosAnotamAquecimento: boolean) =>
  requisicao<unknown>("/consultoria/alunos-anotam-aquecimento", {
    metodo: "PUT",
    corpo: { alunosAnotamAquecimento },
  });

/** `arquivo`: FormData já montado (web: File; nativo: objeto com bytes(), `anexarArquivoDoAparelho`). */
/** `escura`: a segunda logo, para fundo escuro. */
export const enviarLogo = (arquivo: FormData, escura = false) =>
  requisicao<Marca>(`/consultoria/marca/logo${escura ? "?escura=true" : ""}`, {
    metodo: "PUT",
    corpoBruto: arquivo,
  });

export const removerLogo = (escura = false) =>
  requisicao<Marca>(`/consultoria/marca/logo${escura ? "?escura=true" : ""}`, { metodo: "DELETE" });

/** Grava modelo e sobrescritas dos PDFs; `versao` é a da consultoria lida (409 `CONFLITO_EDICAO` se outra pessoa gravou antes). */
export const alterarDocumentosPdf = (dados: {
  modelo: import("../dominio/configuracaoPdf").ModeloPdf;
  opcoes: import("../dominio/configuracaoPdf").OpcoesPdf;
  versao: number;
}) =>
  requisicao<ConsultoriaResponse>("/consultoria/documentos-pdf", {
    metodo: "PUT",
    corpo: dados,
  });

// ---- Treinador: início ----

export const painelTreinador = (meus = false, diasSemRegistro = 7) =>
  requisicao<PainelTreinador>(`/painel?meus=${meus}&dias=${diasSemRegistro}`);

/** Relatório da consultoria (`PAINEL_VER`): contagens dos últimos 6 meses, sem nomes. */
export const numerosDaConsultoria = () =>
  requisicao<NumerosDaConsultoria>("/numeros");

// ---- Treinador: alunos ----

/**
 * `filtros`: os filtros avançados já montados por `dominio/filtrosDeAlunos.pedidoDaApi` (situação, meus ou responsável,
 * acesso, atualização, plano, pasta e registro; repetidos quando são várias opções). Sem eles, situação e meus simples.
 */
export const listarAlunos = (filtro: {
  busca?: string;
  situacao?: SituacaoFiltro;
  pagina?: number;
  tamanho?: number;
  meus?: boolean;
  filtros?: readonly [string, string][];
}) => {
  const q = new URLSearchParams();
  if (filtro.busca) q.set("busca", filtro.busca);
  if (filtro.filtros) {
    for (const [chave, valor] of filtro.filtros) q.append(chave, valor);
  } else {
    q.set("situacao", filtro.situacao ?? "ATIVO");
    q.set("meus", String(filtro.meus ?? false));
  }
  q.set("pagina", String(filtro.pagina ?? 0));
  // Sem `tamanho` vale o padrão da API (30).
  if (filtro.tamanho) q.set("tamanho", String(filtro.tamanho));
  return requisicao<PaginaAlunos>(`/alunos?${q.toString()}`);
};

export const criarAluno = (dados: AlunoRequest) =>
  requisicao<AlunoDetalhe>("/alunos", { metodo: "POST", corpo: dados });

export const aluno = (id: string) =>
  requisicao<AlunoDetalhe>(`/alunos/${seg(id)}`);

export const alterarAluno = (id: string, dados: AlunoRequest) =>
  requisicao<AlunoDetalhe>(`/alunos/${seg(id)}`, {
    metodo: "PUT",
    corpo: dados,
  });

export const alterarSituacaoAluno = (id: string, ativo: boolean) =>
  requisicao<AlunoDetalhe>(`/alunos/${seg(id)}/situacao`, {
    metodo: "PATCH",
    corpo: { ativo },
  });

/**
 * Ações em lote da lista de alunos: `alterados` deixa de fora quem já estava como pedido. O desativar pula quem tem contrato
 * fechado vigente (vai em `recusados`) e aplica nos outros; erro da requisição = nada mudou.
 */
export const trocarResponsavelEmLote = (
  alunoIds: string[],
  responsavelId: string,
) =>
  requisicao<ResultadoLote>("/alunos/lote/responsavel", {
    metodo: "POST",
    corpo: { alunoIds, responsavelId },
  });

export const trocarQuestionarioEmLote = (
  alunoIds: string[],
  questionarioId: string | null,
) =>
  requisicao<ResultadoLote>("/alunos/lote/questionario", {
    metodo: "POST",
    corpo: { alunoIds, questionarioId },
  });

export const desativarEmLote = (alunoIds: string[]) =>
  requisicao<ResultadoLote>("/alunos/lote/desativar", {
    metodo: "POST",
    corpo: { alunoIds },
  });

/** Reativa o cadastro (`ALUNO_ALTERAR`); quem passa do limite (plano ou responsável) ou é anonimizado vem em `recusados`. */
export const reativarEmLote = (alunoIds: string[]) =>
  requisicao<ResultadoLote>("/alunos/lote/reativar", {
    metodo: "POST",
    corpo: { alunoIds },
  });

/** Acesso pelo e-mail do cadastro (`ALUNO_CONVITE`), como o acesso automático do aluno novo; resposta só com contagens. */
export const liberarAcessoEmLote = (alunoIds: string[]) =>
  requisicao<ResultadoLiberarAcesso>("/alunos/lote/acesso/liberar", {
    metodo: "POST",
    corpo: { alunoIds },
  });

/** Desativa o acesso (motivo MANUAL, encerra as sessões; `ALUNO_CONVITE`). */
export const desativarAcessoEmLote = (alunoIds: string[]) =>
  requisicao<ResultadoLote>("/alunos/lote/acesso/desativar", {
    metodo: "POST",
    corpo: { alunoIds },
  });

/** Reativa o acesso (`ALUNO_CONVITE`; aluno pausado por atraso exige também `FINANCEIRO_ALTERAR`, senão 403 sem efeito). */
export const reativarAcessoEmLote = (alunoIds: string[]) =>
  requisicao<ResultadoLote>("/alunos/lote/acesso/reativar", {
    metodo: "POST",
    corpo: { alunoIds },
  });

/** "Nunca pausar automaticamente" em lote (`FINANCEIRO_ALTERAR`, financeiro ligado); `nunca: false` volta à regra. */
export const pausaAutomaticaEmLote = (alunoIds: string[], nunca: boolean) =>
  requisicao<ResultadoLote>("/alunos/lote/pausa-automatica", {
    metodo: "POST",
    corpo: { alunoIds, nunca },
  });

/** Tags em lote (`ALUNO_ALTERAR`). */
export const tagsEmLote = (
  alunoIds: string[],
  modo: ModoDasTagsEmLote,
  tagIds: readonly string[],
) =>
  requisicao<ResultadoLote>("/alunos/lote/tags", {
    metodo: "POST",
    corpo: { alunoIds, modo, tagIds },
  });

/** Tudo o que a consultoria guarda do aluno; o app só grava o arquivo, sem interpretar. */
export const exportarAluno = (id: string) =>
  requisicao<Record<string, unknown>>(`/alunos/${seg(id)}/exportacao`);

/** As anotações internas dos cuidados de saúde, à parte: só para a equipe, nunca para o aluno. */
export const exportarAnotacoesInternas = (id: string) =>
  requisicao<ExportacaoDasAnotacoes>(`/alunos/${seg(id)}/exportacao/anotacoes-internas`);

export const anonimizarAluno = (id: string, nomeConfirmado: string) =>
  requisicao<AlunoDetalhe>(`/alunos/${seg(id)}/anonimizar`, {
    metodo: "POST",
    corpo: { nomeConfirmado },
  });

export const gerarConvite = (id: string) =>
  requisicao<ConviteGerado>(`/alunos/${seg(id)}/convite`, { metodo: "POST" });

/** Treinador define e-mail de login e senha provisória (o aluno troca no primeiro login); com conta, encerra as sessões dele. */
export const definirAcessoDoAluno = (
  id: string,
  dados: { email: string; senha: string },
) =>
  requisicao<AlunoDetalhe>(`/alunos/${seg(id)}/acesso`, {
    metodo: "PUT",
    corpo: dados,
  });

/**
 * Troca só o e-mail de login (a senha não muda): 409 `EMAIL_EM_USO`, `ALUNO_SEM_ACESSO`, `ALUNO_INATIVO`; encerra as sessões
 * do aluno e avisa por e-mail se o envio está ligado. `ALUNO_CONVITE`.
 */
export const alterarEmailDeAcessoDoAluno = (id: string, email: string) =>
  requisicao<EmailDeAcessoAlterado>(`/alunos/${seg(id)}/acesso/email`, {
    metodo: "PUT",
    corpo: { email },
  });

/** Desativa o acesso (o aluno não entra mais, sessões encerradas, nada é apagado; em `ATRASO`, troca para `MANUAL`). `ALUNO_CONVITE`. */
export const desativarAcessoDoAluno = (
  id: string,
  motivo: "MANUAL" = "MANUAL",
) =>
  requisicao<AlunoDetalhe>(`/alunos/${seg(id)}/acesso/desativar`, {
    metodo: "POST",
    corpo: { motivo },
  });

/** Tira a desativação de qualquer motivo (`ALUNO_CONVITE`); 409 `ALUNO_INATIVO` com o aluno inativo. */
export const reativarAcessoDoAluno = (id: string) =>
  requisicao<AlunoDetalhe>(`/alunos/${seg(id)}/acesso/reativar`, {
    metodo: "POST",
  });

/** Pausa por atraso, motivo `ATRASO` (`FINANCEIRO_ALTERAR`); 409 `SEM_COBRANCA_VENCIDA`, `ALUNO_INATIVO` e `ACESSO_JA_DESATIVADO` (MANUAL); já pausado = 200. */
export const pausarAcessoDoAluno = (id: string) =>
  requisicao<AlunoDetalhe>(`/alunos/${seg(id)}/pausar-acesso`, {
    metodo: "POST",
  });

/** Tira só a pausa por atraso (`FINANCEIRO_ALTERAR`); MANUAL = 409 `ACESSO_JA_DESATIVADO` (sai por `reativarAcessoDoAluno`). */
export const reativarAcessoPausadoDoAluno = (id: string) =>
  requisicao<AlunoDetalhe>(`/alunos/${seg(id)}/reativar-acesso`, {
    metodo: "POST",
  });

export const execucoesDoAluno = (id: string, de: string, ate: string) =>
  requisicao<DiaDeTreino[]>(`/alunos/${seg(id)}/execucoes?de=${de}&ate=${ate}`);

/** Relatório da ficha: a mesma resposta serve à prévia e ao PDF. `de` nulo = desde o início. Nada é gravado nem publicado. */
export const relatorioDoAluno = (id: string, de: string | null, ate: string) =>
  requisicao<RelatorioDoAluno>(`/alunos/${seg(id)}/relatorio?${de ? `de=${de}&` : ""}ate=${ate}`);

export const mobilidadeFeitaDoAluno = (id: string, de: string, ate: string) =>
  requisicao<RegistroMobilidadeFeito[]>(
    `/alunos/${seg(id)}/mobilidade/registros?de=${de}&ate=${ate}`,
  );

/** Água que o aluno marcou (dado de dieta: `REGISTRO_LER` + `ALUNO_SENSIVEL_LER`). */
export const aguaDoAlunoParaTreinador = (id: string, de: string, ate: string) =>
  requisicao<AguaRegistrada[]>(`/alunos/${seg(id)}/agua?de=${de}&ate=${ate}`);

/** Treinador (`DIETA_LER`): a meta de água que ele definiu para o aluno no cadastro, sem precisar de dieta. */
export const metaDeAguaDoAluno = (alunoId: string) =>
  requisicao<MetaDeAguaDoTreinador>(`/alunos/${seg(alunoId)}/agua/meta`);

/** Treinador (`DIETA_ALTERAR`): define ou troca a meta (100 a 20000 ml; fora disso 422 em `metaMl`); repetir o valor não muda nada. */
export const definirMetaDeAgua = (alunoId: string, metaMl: number) =>
  requisicao<MetaDeAguaDoTreinador>(`/alunos/${seg(alunoId)}/agua/meta`, { metodo: "PUT", corpo: { metaMl } });

/** Treinador (`DIETA_ALTERAR`): remove a meta (204; sem meta também é 204). */
export const removerMetaDeAgua = (alunoId: string) =>
  requisicao<void>(`/alunos/${seg(alunoId)}/agua/meta`, { metodo: "DELETE" });

export const sessoesConcluidasDoAlunoParaTreinador = (
  id: string,
  de: string,
  ate: string,
) =>
  requisicao<SessoesConcluidasResponse>(
    `/alunos/${seg(id)}/sessoes-concluidas?de=${de}&ate=${ate}`,
  );

/** "Visto" do treinador num treino concluído (Engajamento 0.5, `REGISTRO_REAGIR`); idempotente. */
export const marcarTreinoVisto = (alunoId: string, sessaoConcluidaId: string) =>
  requisicao<{ vistoEm: string }>(
    `/alunos/${seg(alunoId)}/sessoes-concluidas/${seg(sessaoConcluidaId)}/visto`,
    { metodo: "PUT", corpo: {} },
  );

export const desmarcarTreinoVisto = (
  alunoId: string,
  sessaoConcluidaId: string,
) =>
  requisicao<void>(
    `/alunos/${seg(alunoId)}/sessoes-concluidas/${seg(sessaoConcluidaId)}/visto`,
    { metodo: "DELETE" },
  );

/** "Marcar todos como vistos" (até 100 ids, `REGISTRO_REAGIR` + `ALUNO_SENSIVEL_LER`); o servidor nunca marca por aqui treino em que o aluno fala de dor. */
export const marcarTreinosVistos = (alunoId: string, ids: readonly string[]) =>
  requisicao<TreinosMarcadosVistos>(
    `/alunos/${seg(alunoId)}/sessoes-concluidas/vistos`,
    { metodo: "POST", corpo: { ids } },
  );

/** O plano inteiro da sessão, a última carga de cada exercício e os recordes do treino (`REGISTRO_LER`), para o "Ver treino". */
export const comparacaoDoTreino = (alunoId: string, sessaoConcluidaId: string) =>
  requisicao<ComparacaoDoTreino>(
    `/alunos/${seg(alunoId)}/sessoes-concluidas/${seg(sessaoConcluidaId)}/comparacao`,
  );

/** "Recordes da semana" no Início (`meus` = só os alunos do usuário) e na ficha. */
export const recordesDaSemana = (meus: boolean) =>
  requisicao<RecordesDaSemana>(`/recordes/semana${meus ? "?meus=true" : ""}`);

export const recordesDaSemanaDoAluno = (id: string) =>
  requisicao<RecordesDaSemana>(`/alunos/${seg(id)}/recordes/semana`);

/** Treinos concluídos dos últimos 7 dias dos alunos do escopo, com os filtros da tela (Frente 5; `REGISTRO_LER` + `ALUNO_LER`). */
export const treinosConcluidos = (consulta: string) =>
  requisicao<PaginaDeTreinosConcluidos>(`/treinos-concluidos?${consulta}`);

/** Trocas "só hoje" do aluno nos últimos 7 dias, com o `vistoEm` (`REGISTRO_LER`). */
export const trocasDeExercicioDoAluno = (id: string) =>
  requisicao<TrocasDeExercicio>(`/alunos/${seg(id)}/trocas-de-exercicio`);

/** Aniversariantes dos próximos `dias` (0 a 38), só nome, dia e mês (`ALUNO_LER`; `meus` = só os alunos do usuário). */
export const aniversariantesDosAlunos = (dias: number, meus: boolean) =>
  requisicao<AniversarianteDoAluno[]>(
    `/alunos/aniversariantes?dias=${dias}${meus ? "&meus=true" : ""}`,
  );

/** Pendência do Início: trocas dos últimos 7 dias sem "Visto" (`meus` = só os alunos do usuário). */
export const trocasPendentes = (meus: boolean) =>
  requisicao<TrocasPendentes>(
    `/trocas-de-exercicio/pendentes${meus ? "?meus=true" : ""}`,
  );

/** "Visto" numa troca (`REGISTRO_REAGIR`); a chave vai no corpo, também no `DELETE`. Idempotentes. */
export const marcarTrocaVista = (alunoId: string, chave: ChaveDaTroca) =>
  requisicao<{ vistoEm: string }>(
    `/alunos/${seg(alunoId)}/trocas-de-exercicio/visto`,
    { metodo: "PUT", corpo: chave },
  );

export const desmarcarTrocaVista = (alunoId: string, chave: ChaveDaTroca) =>
  requisicao<void>(`/alunos/${seg(alunoId)}/trocas-de-exercicio/visto`, {
    metodo: "DELETE",
    corpo: chave,
  });

export const pesosDoAluno = (id: string) =>
  requisicao<RegistroPeso[]>(`/alunos/${seg(id)}/pesos`);

export const registrarPeso = (
  id: string,
  dados: { data: string; pesoKg: number; observacao: string | null },
) =>
  requisicao<RegistroPeso[]>(`/alunos/${seg(id)}/pesos`, {
    metodo: "POST",
    corpo: dados,
  });

// Cuidados de saúde e liberações médicas (só a equipe; ALUNO_SENSIVEL_LER, e para gravar também ALUNO_SENSIVEL_ALTERAR).
export const listarCuidados = (alunoId: string) =>
  requisicao<Cuidado[]>(`/alunos/${seg(alunoId)}/cuidados`);

/** Alimentos que o aluno não pode (sem ALUNO_SENSIVEL_LER, sem o motivo); pede DIETA_LER. */
export const alergenosDoAluno = (alunoId: string) =>
  requisicao<AlergenosDaDieta>(`/alunos/${seg(alunoId)}/cuidados/alimentos`);

export const registrarCuidado = (alunoId: string, dados: DadosDoCuidado) =>
  requisicao<Cuidado>(`/alunos/${seg(alunoId)}/cuidados`, {
    metodo: "POST",
    corpo: dados,
  });

/** `versao` é a que veio na leitura: 409 `CONFLITO_EDICAO` se outra pessoa gravou no meio. */
export const alterarCuidado = (alunoId: string, id: string, dados: DadosDoCuidado & { versao: number }) =>
  requisicao<Cuidado>(`/alunos/${seg(alunoId)}/cuidados/${seg(id)}`, {
    metodo: "PUT",
    corpo: dados,
  });

/** `fim` nulo mantém o que já havia. */
export const resolverCuidado = (alunoId: string, id: string, dados: { fim: string | null; versao: number }) =>
  requisicao<Cuidado>(`/alunos/${seg(alunoId)}/cuidados/${seg(id)}/resolver`, {
    metodo: "POST",
    corpo: dados,
  });

export const excluirCuidado = (alunoId: string, id: string) =>
  requisicao<void>(`/alunos/${seg(alunoId)}/cuidados/${seg(id)}`, {
    metodo: "DELETE",
  });

export const listarLiberacoes = (alunoId: string) =>
  requisicao<LiberacoesDoAluno>(`/alunos/${seg(alunoId)}/liberacoes-medicas`);

/** Multipart com `data`, `validade` (ISO), `arquivo` (PDF ou JPEG, até 10 MB) e `pedidoId`; data ou arquivo tem de vir. */
export const registrarLiberacao = (alunoId: string, dados: FormData) =>
  requisicao<LiberacaoMedica>(`/alunos/${seg(alunoId)}/liberacoes-medicas`, {
    metodo: "POST",
    corpoBruto: dados,
    limiteMs: 180000,
  });

export const baixarAnexoDaLiberacao = (alunoId: string, id: string) =>
  requisicao<Blob>(`/alunos/${seg(alunoId)}/liberacoes-medicas/${seg(id)}/arquivo`, {
    binario: true,
    aceita: "application/pdf,image/jpeg",
    limiteMs: 180000,
  });

export const excluirLiberacao = (alunoId: string, id: string) =>
  requisicao<void>(`/alunos/${seg(alunoId)}/liberacoes-medicas/${seg(id)}`, {
    metodo: "DELETE",
  });

export const excluirPeso = (id: string, pesoId: string) =>
  requisicao<void>(`/alunos/${seg(id)}/pesos/${seg(pesoId)}`, {
    metodo: "DELETE",
  });

// ---- Treinador: biblioteca ----

const busca = (texto?: string) =>
  texto ? `?busca=${encodeURIComponent(texto)}` : "";

export const listarExercicios = (texto?: string) =>
  requisicao<Exercicio[]>(`/exercicios${busca(texto)}`);
export const TAMANHO_DA_PAGINA_DE_EXERCICIOS = 30;
/**
 * Uma página da aba Exercícios: busca sem acento, grupos (OU), modalidades (OU), vídeo e imagem (`true` só com, `false`
 * só sem, ausente = todos) no servidor; `grupos` e `modalidades` do retorno não aplicam filtro nenhum.
 */
export const listarExerciciosPagina = (filtro: {
  texto?: string;
  grupos?: readonly string[];
  modalidades?: readonly string[];
  video?: boolean;
  imagem?: boolean;
  pagina: number;
  /** Padrão 30; o "Selecionar todos" pede até 200 (o teto da API) de uma vez. */
  tamanho?: number;
}) => {
  const q = new URLSearchParams({
    pagina: String(filtro.pagina),
    tamanho: String(filtro.tamanho ?? TAMANHO_DA_PAGINA_DE_EXERCICIOS),
  });
  if (filtro.texto) q.append("busca", filtro.texto);
  for (const g of filtro.grupos ?? []) q.append("grupo", g);
  for (const m of filtro.modalidades ?? []) q.append("modalidade", m);
  if (filtro.video !== undefined) q.append("video", String(filtro.video));
  if (filtro.imagem !== undefined) q.append("imagem", String(filtro.imagem));
  return requisicao<PaginaDeExercicios>(`/exercicios/pagina?${q.toString()}`);
};
export const similaresDeExercicio = (nome: string, cardio: boolean, grupo = '') =>
  requisicao<Exercicio[]>(`/exercicios/similares?nome=${seg(nome)}&cardio=${cardio}&grupo=${seg(grupo)}`);
export const criarExercicioNaMontagem = (dados: ExercicioRequest, finalidade?: Exercicio["finalidade"]) =>
  requisicao<Exercicio>(`/exercicios?criadoNaMontagem=true${finalidade ? `&finalidade=${seg(finalidade)}` : ""}`,
    { metodo: "POST", corpo: dados });
export const criarExercicio = (dados: ExercicioRequest) =>
  requisicao<Exercicio>("/exercicios", { metodo: "POST", corpo: dados });
export const alterarExercicio = (id: string, dados: ExercicioRequest) =>
  requisicao<Exercicio>(`/exercicios/${seg(id)}`, {
    metodo: "PUT",
    corpo: dados,
  });
export const inativarExercicio = (id: string) =>
  requisicao<void>(`/exercicios/${seg(id)}`, { metodo: "DELETE" });
/** Tira vários de uma vez (até 200, 204); o lote inteiro é recusado (404) se algum id não existe mais. */
export const inativarExerciciosEmLote = (ids: string[]) =>
  requisicao<void>("/exercicios/inativar-em-lote", {
    metodo: "POST",
    corpo: { ids },
  });

// ---- Imagem ou GIF do exercício (bytes só pela API, com token; as fotos do catálogo vêm do próprio site) ----

/** `arquivo`: FormData com o campo `arquivo`. GIF vai como está (a API tira os metadados e confere pelos bytes). */
export const enviarImagemDoExercicio = (id: string, arquivo: FormData) =>
  requisicao<Exercicio>(`/exercicios/${seg(id)}/imagem`, {
    metodo: "PUT",
    corpoBruto: arquivo,
    limiteMs: 60000,
  });
export const removerImagemDoExercicio = (id: string) =>
  requisicao<Exercicio>(`/exercicios/${seg(id)}/imagem`, { metodo: "DELETE" });
/** Equipe (BIBLIOTECA_LER); 404 = sem imagem própria. */
export const baixarImagemDoExercicio = (id: string) =>
  requisicao<Blob>(`/exercicios/${seg(id)}/imagem`, {
    binario: true,
    limiteMs: 30000,
  });
// ---- Vídeo próprio do exercício: o arquivo vai do aparelho direto ao bucket (`urlPut`), sem token nem cookie nossos ----

export const usoDosVideosDosExercicios = () =>
  requisicao<import("./tipos").UsoDosVideos>("/exercicios/videos/uso");
export const iniciarVideoDoExercicio = (id: string, corpo: IniciarVideoRequest) =>
  requisicao<IniciarVideoResponse & { videoId: string }>(`/exercicios/${seg(id)}/video/iniciar`, { metodo: "POST", corpo });
/** O servidor baixa e confere o arquivo. Repetir devolve o mesmo resultado. */
export const confirmarVideoDoExercicio = (id: string, videoId: string) =>
  requisicao<Exercicio>(`/exercicios/${seg(id)}/video/${seg(videoId)}/confirmar`, { metodo: "POST", limiteMs: 60000 });
export const removerVideoDoExercicio = (id: string) =>
  requisicao<Exercicio>(`/exercicios/${seg(id)}/video`, { metodo: "DELETE" });
/** Leitura de 5 min, pedida só no toque; nunca guardada. */
export const linkDoVideoDoExercicio = (id: string) =>
  requisicao<LinkDoVideo & { videoId: string }>(`/exercicios/${seg(id)}/video/link`);
export const linkDoVideoDoExercicioDoAluno = (id: string) =>
  requisicao<LinkDoVideo & { videoId: string }>(`/aluno/exercicios/${seg(id)}/video/link`);
/** Aluno: o que há para mostrar dos exercícios dos planos dele. */
export const demonstracoesDoAluno = () =>
  requisicao<DemonstracaoDoAluno[]>("/aluno/exercicios/demonstracoes");
/** Aluno: busca na biblioteca da consultoria para "Trocar por outro exercício". 403 `TROCA_LIVRE_DESLIGADA` com a opção desligada; só ativos e compatíveis com `paraExercicioId`. */
export const buscarExerciciosParaTroca = (q: string, paraExercicioId: string) =>
  requisicao<import("./tipos").ExercicioParaTroca[]>(
    `/aluno/exercicios/busca?q=${encodeURIComponent(q)}&paraExercicioId=${seg(paraExercicioId)}`,
  );
/** Aluno: a escolha kg ⇄ placas e o peso da placa dos exercícios dele. */
export const placasDoAluno = () =>
  requisicao<import("./tipos").PlacasDoExercicio[]>("/aluno/placas");
/** Aluno: `emPlacas` e `pesoDaPlacaKg` ausentes mantêm; `alteradoNoAparelhoEm` mais antigo que o gravado é ignorado (devolve o gravado). */
export const guardarPlacasDoAluno = (
  exercicioId: string,
  corpo: {
    emPlacas?: boolean;
    pesoDaPlacaKg?: number;
    alteradoNoAparelhoEm: string;
  },
) =>
  requisicao<import("./tipos").PlacasDoExercicio>(
    `/aluno/placas/${seg(exercicioId)}`,
    { metodo: "PUT", corpo },
  );
/** Aluno: a academia da conta (anilhas, pesos soltos, halteres e o equipamento de cada exercício); `versao` 0 = nada ainda. */
export const academiaDoAluno = () => requisicao<import("../dominio/academiaSincronizada").AcademiaNaConta>("/aluno/academia");
/** Aluno: grava a academia sobre `versaoBase`. Reenviar o mesmo não sobe a versão; versão antiga e diferente volta `CONFLITO`. */
export const enviarAcademiaDoAluno = (corpo: import("../dominio/academiaSincronizada").EnvioDaAcademia) =>
  requisicao<import("../dominio/academiaSincronizada").RespostaDaAcademia>("/aluno/academia", { metodo: "POST", corpo });
/** Aluno: os aparelhos dele, com a versão e a última montagem de cada exercício. */
export const aparelhosDoAluno = () =>
  requisicao<import("../dominio/aparelhoSincronizado").AparelhoDoServidor[]>("/aluno/aparelhos");
/** Aluno: edições do cadastro de aparelhos (até 100). Reenviar o mesmo não duplica; versão antiga e diferente volta `CONFLITO`. */
export const enviarAparelhosDoAluno = (aparelhos: import("../dominio/aparelhoSincronizado").EdicaoDoAparelho[]) =>
  requisicao<{ resultados: import("../dominio/aparelhoSincronizado").ResultadoDoAparelho[] }>("/aluno/aparelhos", {
    metodo: "POST",
    corpo: { aparelhos },
  });
/** Treinador (`REGISTRO_LER`): a escolha e o peso da placa dos exercícios do aluno. */
export const placasDoAlunoParaTreinador = (alunoId: string) =>
  requisicao<import("./tipos").PlacasDoExercicio[]>(
    `/alunos/${seg(alunoId)}/placas`,
  );
/** Treinador (`ALUNO_ALTERAR`): ajusta o peso da placa; vale dali para a frente, com auditoria `PESO_DA_PLACA_ALTERADO`. */
export const ajustarPesoDaPlacaDoAluno = (
  alunoId: string,
  exercicioId: string,
  pesoDaPlacaKg: number,
) =>
  requisicao<import("./tipos").PlacasDoExercicio>(
    `/alunos/${seg(alunoId)}/placas/${seg(exercicioId)}`,
    { metodo: "PUT", corpo: { pesoDaPlacaKg } },
  );
/** Aluno: 404 se o exercício não está num plano publicado dele ou não tem imagem própria. */
export const baixarImagemDoExercicioDoAluno = (id: string) =>
  requisicao<Blob>(`/aluno/exercicios/${seg(id)}/imagem`, {
    binario: true,
    limiteMs: 30000,
  });

/** Objetivos já escritos nas dietas da consultoria, os mais usados primeiro: sugestão do campo Objetivo. */
export const objetivosDeDieta = () => requisicao<string[]>("/objetivos-de-dieta");
export const listarAlimentos = (
  texto?: string,
  tipo?: "ALIMENTO" | "SUPLEMENTO",
) => {
  const q = new URLSearchParams();
  if (texto) q.set("busca", texto);
  if (tipo) q.set("tipo", tipo);
  const s = q.toString();
  return requisicao<Alimento[]>(`/alimentos${s ? `?${s}` : ""}`);
};
/** Fatores atuais dos alimentos (até 200 ids) para a lista de compras do editor da dieta; id de fora fica sem resposta. */
export const fatoresDosAlimentos = (ids: string[]) =>
  requisicao<FatoresDoAlimento[]>(
    `/alimentos/fatores?ids=${ids.map(seg).join(",")}`,
  );
export const similaresDeAlimento = (nome: string, grupo = '') =>
  requisicao<Alimento[]>(`/alimentos/similares?nome=${seg(nome)}&grupo=${seg(grupo)}`);
/** Os da TACO parecidos com o nome do "Criar alimento" (até 3), fora o que a biblioteca já tem. */
export const similaresDaTaco = (nome: string, grupo = '') =>
  requisicao<CatalogoAlimento[]>(`/catalogo/alimentos/similares?nome=${seg(nome)}&grupo=${seg(grupo)}`);
export const criarAlimentoNaMontagem = (dados: AlimentoRequest, estadoPreparo?: Alimento["estadoPreparo"]) =>
  requisicao<Alimento>(`/alimentos?criadoNaMontagem=true${estadoPreparo ? `&estadoPreparo=${seg(estadoPreparo)}` : ""}`,
    { metodo: "POST", corpo: dados });
export const criarAlimento = (dados: AlimentoRequest) =>
  requisicao<Alimento>("/alimentos", { metodo: "POST", corpo: dados });
export const alterarAlimento = (id: string, dados: AlimentoRequest) =>
  requisicao<Alimento>(`/alimentos/${seg(id)}`, {
    metodo: "PUT",
    corpo: dados,
  });
export const inativarAlimento = (id: string) =>
  requisicao<void>(`/alimentos/${seg(id)}`, { metodo: "DELETE" });
/** Tira vários de uma vez (até 200, 204); o lote inteiro é recusado (404) se algum id não existe mais. */
export const inativarAlimentosEmLote = (ids: string[]) =>
  requisicao<void>("/alimentos/inativar-em-lote", {
    metodo: "POST",
    corpo: { ids },
  });

/**
 * Filtros do catálogo, todos na API (a lista vem cortada no limite). `grupo`, `modalidade` e `unidade` repetidos, um por valor (vale
 * "ou"; a vírgula do nome "Verduras, hortaliças e derivados" vai codificada); `imagem` e `naBiblioteca` ausentes = todos.
 */
export interface FiltroDoCatalogo {
  texto?: string;
  grupos?: readonly string[];
  modalidades?: readonly string[];
  unidades?: readonly string[];
  imagem?: boolean;
  naBiblioteca?: boolean;
  /** Itens por página (a API usa 50 sem ele, no máximo 200). */
  limite?: number;
}
const consultaDoCatalogo = ({
  texto,
  grupos = [],
  modalidades = [],
  unidades = [],
  imagem,
  naBiblioteca,
  limite,
}: FiltroDoCatalogo) => {
  const q = new URLSearchParams();
  if (texto) q.append("busca", texto);
  for (const g of grupos) q.append("grupo", g);
  for (const m of modalidades) q.append("modalidade", m);
  for (const u of unidades) q.append("unidade", u);
  if (imagem !== undefined) q.append("imagem", String(imagem));
  if (naBiblioteca !== undefined)
    q.append("naBiblioteca", String(naBiblioteca));
  if (limite !== undefined) q.append("limite", String(limite));
  const montada = q.toString();
  return montada ? `?${montada}` : "";
};

export const catalogoExercicios = (
  filtro: Omit<FiltroDoCatalogo, "unidades">,
) =>
  requisicao<PaginaCatalogo<CatalogoExercicio>>(
    `/catalogo/exercicios${consultaDoCatalogo(filtro)}`,
  );
export const catalogoAlimentos = (
  filtro: Omit<FiltroDoCatalogo, "modalidades" | "imagem">,
) =>
  requisicao<PaginaCatalogo<CatalogoAlimento>>(
    `/catalogo/alimentos${consultaDoCatalogo(filtro)}`,
  );
/**
 * A TACO como base de leitura direta (17/12): o catálogo sem o que a consultoria já tem (a cópia esconde o original, pelo
 * nome, `naBiblioteca=false`). Pede o teto da página (200) porque o catálogo também tem o Batel Grill, que quem chama tira.
 */
export const buscarNaTaco = (texto: string) =>
  catalogoAlimentos({ texto, naBiblioteca: false, limite: 200 });
/** Itens do catálogo pelo id (até 100 por chamada): os alimentos da TACO que uma dieta usa sem cópia na biblioteca. */
export const catalogoAlimentosPorIds = (ids: readonly string[]) =>
  requisicao<CatalogoAlimento[]>(
    `/catalogo/alimentos/por-ids?ids=${ids.map(seg).join(",")}`,
  );
/** Ajusta as medidas caseiras de um alimento do catálogo só para esta consultoria (Fase 2 da TACO; `BIBLIOTECA_ALTERAR`). */
export const salvarMedidasDoCatalogo = (id: string, corpo: MedidasDoCatalogoRequest) =>
  requisicao<CatalogoAlimento>(`/catalogo/alimentos/${seg(id)}/medidas`, { metodo: "PUT", corpo });
/** Apaga o ajuste da consultoria: as medidas voltam a ser as da base. */
export const restaurarMedidasDoCatalogo = (id: string, versao?: string | null) =>
  requisicao<CatalogoAlimento>(`/catalogo/alimentos/${seg(id)}/medidas${versao ? `?versao=${seg(versao)}` : ''}`, { metodo: "DELETE" });
export const gruposDoCatalogo = (tipo: TipoBiblioteca) =>
  requisicao<string[]>(`/catalogo/${seg(tipo)}/grupos`);

export type TipoBiblioteca = "exercicios" | "alimentos";

export const importarDoCatalogo = (tipo: TipoBiblioteca, ids: string[]) =>
  requisicao<ImportacaoResultado>(`/${seg(tipo)}/importar-catalogo`, {
    metodo: "POST",
    corpo: { ids },
  });

/** `destino` e `situacao` vão repetidos (`?destino=alunos&destino=pesos`); `arquivo`, `de` e `ate`, um de cada. */
export const listarImportacoes = (filtro: {
  destino?: readonly string[];
  situacao?: readonly string[];
  arquivo?: "xlsx" | "csv";
  de?: string;
  ate?: string;
  pagina: number;
}) => {
  const q = new URLSearchParams();
  for (const campo of ["destino", "situacao"] as const)
    for (const v of filtro[campo] ?? []) q.append(campo, v);
  for (const campo of ["arquivo", "de", "ate"] as const) {
    const valor = filtro[campo];
    if (valor) q.set(campo, valor);
  }
  q.set("pagina", String(filtro.pagina));
  return requisicao<PaginaDeImportacao>(`/importacoes?${q}`);
};
export const detalheDaImportacao = (id: string) =>
  requisicao<DetalheDeImportacao>(`/importacoes/${seg(id)}`);
export const csvDeErrosDaImportacao = (id: string) =>
  requisicao<string>(`/importacoes/${seg(id)}/erros.csv`, {
    aceita: "text/csv",
  });
/** Sem `linhaDoCabecalho` a API detecta a linha e a devolve na resposta. */
/** Envio de planilha e confirmação passam dos 15 s padrão em rede lenta ou arquivo grande (revisão de 28/11, 0.5). */
const ENVIO_DE_ARQUIVO_MS = 60_000;
const CONFIRMACAO_MS = 120_000;
export const colunasDaImportacao = (
  destino: string,
  arquivo: FormData,
  aba: number,
  linhaDoCabecalho?: number,
) =>
  requisicao<ColunasDaImportacao>(
    `/importacoes/${seg(destino)}/colunas?aba=${aba}${linhaDoCabecalho === undefined ? "" : `&linhaDoCabecalho=${linhaDoCabecalho}`}`,
    { metodo: "POST", corpoBruto: arquivo, limiteMs: ENVIO_DE_ARQUIVO_MS },
  );
/** Entrada única da importação manual: diz se o arquivo é a planilha completa, uma aba (com o destino) ou nada conhecido. */
export const reconhecerArquivo = (arquivo: FormData) =>
  requisicao<ReconhecimentoDoArquivo>("/importacoes/reconhecer", {
    metodo: "POST",
    corpoBruto: arquivo,
    limiteMs: ENVIO_DE_ARQUIVO_MS,
  });
export const previaDaImportacao = (destino: string, arquivo: FormData) =>
  requisicao<PreviaDeImportacao>(`/importacoes/${seg(destino)}/previa`, {
    metodo: "POST",
    corpoBruto: arquivo,
    limiteMs: ENVIO_DE_ARQUIVO_MS,
  });
export const confirmarImportacao = (
  destino: string,
  arquivo: FormData,
  hash: string,
) =>
  requisicao<DetalheDeImportacao>(
    `/importacoes/${seg(destino)}?hash=${encodeURIComponent(hash)}`,
    { metodo: "POST", corpoBruto: arquivo, limiteMs: CONFIRMACAO_MS },
  );
/** Planilha completa: a análise e a prévia só leem; a confirmação grava em rascunho; o desfazer apaga o intocado. */
export const analisarPlanilhaCompleta = (arquivo: FormData) =>
  requisicao<AnaliseDaPlanilha>("/importacoes/planilha-completa/analisar", {
    metodo: "POST",
    corpoBruto: arquivo,
    limiteMs: ENVIO_DE_ARQUIVO_MS,
  });
export const previaDaPlanilhaCompleta = (arquivo: FormData) =>
  requisicao<PreviaDaPlanilha>("/importacoes/planilha-completa/previa", {
    metodo: "POST",
    corpoBruto: arquivo,
    limiteMs: ENVIO_DE_ARQUIVO_MS,
  });
/**
 * Os alunos desmarcados na amostra vão no corpo (parte `chavesIgnoradas` do FormData, montada por quem chama): a chave pode ser
 * `nome:<nome>` e a query vai para o log de acesso do proxy. Ficam fora do `hash`: marcar não invalida a prévia.
 */
export const confirmarPlanilhaCompleta = (arquivo: FormData, hash: string) =>
  requisicao<ConfirmacaoDaPlanilha>(
    `/importacoes/planilha-completa/confirmar?hash=${encodeURIComponent(hash)}`,
    { metodo: "POST", corpoBruto: arquivo, limiteMs: CONFIRMACAO_MS },
  );
/** Migração assistida, fase 1: diz o que dá para importar do arquivo. Não grava nada (503 `MIGRACAO_INDISPONIVEL` com a chave desligada). */
export const diagnosticarArquivo = (arquivo: FormData) =>
  requisicao<DiagnosticoDoArquivo>("/importacoes/diagnostico", {
    metodo: "POST",
    corpoBruto: arquivo,
    limiteMs: ENVIO_DE_ARQUIVO_MS,
  });
/** Migração assistida, fase 2: a amostra revisável (5 alunos a partir de `inicio`); só lê, e o `hash` serve à confirmação (503 `MIGRACAO_INDISPONIVEL` com a chave desligada). */
export const amostraDaPlanilhaCompleta = (arquivo: FormData, inicio = 0) =>
  requisicao<AmostraDaPlanilha>(
    `/importacoes/planilha-completa/amostra?inicio=${inicio}`,
    { metodo: "POST", corpoBruto: arquivo, limiteMs: ENVIO_DE_ARQUIVO_MS },
  );
export const desfazerImportacao = (id: string) =>
  requisicao<ImportacaoDesfeita>(`/importacoes/${seg(id)}/desfazer`, {
    metodo: "POST",
  });
/** Esquece as respostas guardadas das importações anteriores da planilha completa (a próxima análise vem sem marcas). */
export const esquecerRespostasDaPlanilha = () =>
  requisicao<{ apagadas: number }>(
    "/importacoes/planilha-completa/respostas-salvas",
    { metodo: "DELETE" },
  );

// ---- Treinador: receitas ----

type ReceitaRequest = {
  tipo: TipoReceita;
  nome: string;
  descricao: string | null;
  conteudo: unknown;
  pastaId?: string | null;
  versao?: number;
};

export const listarReceitas = (tipo?: TipoReceita) =>
  requisicao<Receita[]>(`/receitas${tipo ? `?tipo=${tipo}` : ""}`);

export const criarReceita = (dados: ReceitaRequest) =>
  requisicao<Receita>("/receitas", { metodo: "POST", corpo: dados });

export const alterarReceita = (id: string, dados: ReceitaRequest) =>
  requisicao<Receita>(`/receitas/${seg(id)}`, { metodo: "PUT", corpo: dados });

export const excluirReceita = (id: string) =>
  requisicao<void>(`/receitas/${seg(id)}`, { metodo: "DELETE" });

// ---- Treinador: planos de treino, dieta e mobilidade (mesmas rotas, trocando o prefixo) ----

const PREFIXOS: Record<TipoPlano, string> = {
  treino: "planos-treino",
  dieta: "planos-dieta",
  mobilidade: "planos-mobilidade",
};
const prefixo = (tipo: TipoPlano) => PREFIXOS[tipo];

export interface DadosPasta {
  titulo: string;
  inicio: string | null;
  fim: string | null;
}

export interface NovoPlano {
  titulo: string;
  inicio: string | null;
  fim: string | null;
  receitaId?: string;
  copiarDoPlanoId?: string;
  /** Cria dentro da pasta: o período dela vale (inicio/fim daqui são ignorados). */
  pastaId?: string;
}

export const listarPastas = (alunoId: string) =>
  requisicao<PastaResumo[]>(`/alunos/${seg(alunoId)}/pastas`);
export const pastaVigenteDoAluno = (alunoId: string) =>
  requisicao<PastaVigenteResposta>(`/alunos/${seg(alunoId)}/pastas/vigente`);

export const criarPasta = (alunoId: string, dados: DadosPasta) =>
  requisicao<PastaResumo>(`/alunos/${seg(alunoId)}/pastas`, {
    metodo: "POST",
    corpo: dados,
  });

export const atualizarPasta = (id: string, dados: DadosPasta) =>
  requisicao<PastaResumo>(`/pastas/${seg(id)}`, {
    metodo: "PUT",
    corpo: dados,
  });

/**
 * `finalizarOrigem`: conclui a pasta de origem no mesmo passo (sem peso); omitido = não finaliza. `iniciar`: publica a
 * pasta nova na mesma transação (início depois de hoje agenda; `liberarEm` vem na resposta); omitido = rascunho.
 * `avisarAluno` (omitido = avisa) e `confirmarAvisos` só valem com `iniciar`. Recusas sem criar nada: 422
 * `PLANO_INVALIDO` ou `CONFIRMAR_AVISOS`, 409 `PLANOS_PENDENTES_DUPLICADOS` `PASTA_SEM_PLANOS` ou `PASTA_JA_FINALIZADA` (com `finalizarOrigem`, origem já concluída), 403.
 */
export const replicarPasta = (
  id: string,
  dados: DadosPasta & { finalizarOrigem?: boolean; iniciar?: boolean; avisarAluno?: boolean; confirmarAvisos?: boolean; assinaturaDosAlertas?: string },
) =>
  requisicao<PastaResumo>(`/pastas/${seg(id)}/replicar`, {
    metodo: "POST",
    corpo: dados,
  });

export const finalizarPasta = (
  id: string,
  dados: import("./tipos").FinalizarPastaRequest,
) =>
  requisicao<PastaResumo>(`/pastas/${seg(id)}/finalizar`, {
    metodo: "POST",
    corpo: dados,
  });

/**
 * Publica o rascunho de treino, dieta e mobilidade da pasta de uma vez. 422 `PLANO_INVALIDO`/`CONFIRMAR_AVISOS` traz a lista
 * por plano em `fieldErrors` (`treino.<caminho>`); 409 `CONFLITO_EDICAO` (versão que a tela leu não é mais a do plano, ou
 * chamada simultânea perdida) e 409 `PLANOS_PENDENTES_DUPLICADOS` (dois pendentes do mesmo tipo). Em todos, nada é publicado.
 */
export const publicarPasta = (id: string, dados: PublicarPastaRequest) =>
  requisicao<PublicarPastaResposta>(`/pastas/${seg(id)}/publicar`, {
    metodo: "POST",
    corpo: dados,
  });

/** Copia a pasta para outro aluno: pasta nova no destino, tudo em rascunho, sem ergogênicos e sem o questionário escolhido. */
export const copiarPastaParaAluno = (id: string, dados: CopiarPastaRequest) =>
  requisicao<CopiarPastaResposta>(`/pastas/${seg(id)}/copiar-para-aluno`, {
    metodo: "POST",
    corpo: dados,
  });

/** Peso da atualização enviada da pasta (`ALUNO_SENSIVEL_LER` + `ATUALIZACAO_LER`); sem peso, ambos `null`. */
export const pesoSugeridoDaPasta = (id: string) =>
  requisicao<PesoSugeridoDaPasta>(`/pastas/${seg(id)}/peso-sugerido`);

export const reabrirPasta = (id: string) =>
  requisicao<PastaResumo>(`/pastas/${seg(id)}/reabrir`, { metodo: "POST" });

export const listarPlanos = (tipo: TipoPlano, alunoId: string) =>
  requisicao<PlanoResumo[]>(`/alunos/${seg(alunoId)}/${seg(prefixo(tipo))}`);

export const criarPlano = <C>(
  tipo: TipoPlano,
  alunoId: string,
  dados: NovoPlano,
) =>
  requisicao<PlanoDetalhe<C>>(`/alunos/${seg(alunoId)}/${seg(prefixo(tipo))}`, {
    metodo: "POST",
    corpo: dados,
  });

export const plano = <C>(tipo: TipoPlano, id: string) =>
  requisicao<PlanoDetalhe<C>>(`/${seg(prefixo(tipo))}/${seg(id)}`);

export const salvarRascunho = <C>(
  tipo: TipoPlano,
  id: string,
  dados: {
    titulo: string;
    inicio: string | null;
    fim: string | null;
    conteudo: C;
    versao: number;
  },
) =>
  requisicao<PlanoDetalhe<C>>(`/${seg(prefixo(tipo))}/${seg(id)}/rascunho`, {
    metodo: "PUT",
    corpo: dados,
  });

export const validarPlano = (tipo: TipoPlano, id: string) =>
  requisicao<ResultadoValidacao>(`/${seg(prefixo(tipo))}/${seg(id)}/validar`, {
    metodo: "POST",
  });

/** `liberacao` (bloco E): `{}` = libera na hora e avisa o aluno (o padrão da API); ver `api/liberacaoDePlano.ts`. */
export const publicarPlano = <C>(
  tipo: TipoPlano,
  id: string,
  versao: number,
  confirmarAvisos: boolean,
  liberacao: CorpoDaLiberacao = {},
  assinaturaDosAlertas?: string,
) =>
  requisicao<PlanoDetalhe<C>>(`/${seg(prefixo(tipo))}/${seg(id)}/publicar`, {
    metodo: "POST",
    corpo: { versao, confirmarAvisos, ...liberacao, ...(assinaturaDosAlertas ? { assinaturaDosAlertas } : {}) },
  });

export const replicarPlano = <C>(
  tipo: TipoPlano,
  id: string,
  dados: Omit<NovoPlano, "receitaId" | "copiarDoPlanoId">,
) =>
  requisicao<PlanoDetalhe<C>>(`/${seg(prefixo(tipo))}/${seg(id)}/replicar`, {
    metodo: "POST",
    corpo: dados,
  });

/** Sem `pastaId`, nasce uma pasta nova no destino (com `titulo`, `inicio` e `fim`); com ele, o período é o da pasta. */
export const copiarPlanoParaAluno = (
  tipo: TipoPlano,
  id: string,
  dados: {
    alunoId: string;
    pastaId: string | null;
    titulo: string;
    inicio: string | null;
    fim: string | null;
  },
) =>
  requisicao<CopiaDePlano>(
    `/${seg(prefixo(tipo))}/${seg(id)}/copiar-para-aluno`,
    { metodo: "POST", corpo: dados },
  );

export const salvarPlanoComoReceita = (
  tipo: TipoPlano,
  id: string,
  nome: string,
  descricao: string | null,
) =>
  requisicao<Receita>(`/${seg(prefixo(tipo))}/${seg(id)}/salvar-como-receita`, {
    metodo: "POST",
    corpo: { nome, descricao },
  });

// ---- Aluno (sempre o aluno do token) ----

/** Próximos compromissos presenciais do aluno (só leitura; sem observação). */
export const compromissosDoAluno = () =>
  requisicao<CompromissoDoAluno[]>("/aluno/compromissos");
/**
 * "Vou" / "Não posso" do próprio aluno, com o `inicio` que ele viu; 409 `CONFIRMACAO_ENCERRADA` depois do início ou
 * cancelado e `COMPROMISSO_REMARCADO` quando o horário mudou.
 */
export const confirmarPresencaNoCompromisso = (id: string, resposta: ConfirmacaoDePresenca, inicio: string) =>
  requisicao<void>(`/aluno/compromissos/${seg(id)}/confirmacao`, { metodo: "POST", corpo: { resposta, inicio } });

/** Avisos de compromisso não vistos do aluno (até 20, mais novos primeiro). */
export const avisosDeCompromisso = () =>
  requisicao<AvisoDeCompromisso[]>("/aluno/avisos-de-compromisso");
/** Marca o aviso como visto (idempotente; 204). */
export const marcarAvisoDeCompromissoVisto = (id: string) =>
  requisicao<void>(`/aluno/avisos-de-compromisso/${seg(id)}/visto`, {
    metodo: "POST",
  });

/** `perfilDeResistencia`: este app conhece o campo; sem o parâmetro o servidor o tira do treino, para o app antigo não recusar o pacote. */
export const painelAluno = () => requisicao<PainelAluno>("/aluno/painel?perfilDeResistencia=true");

export const pastasDoAluno = () => requisicao<PastaDoAluno[]>("/aluno/pastas");

export const planosDaPastaAluno = (id: string) =>
  requisicao<PlanosDaPasta>(`/aluno/pastas/${seg(id)}`);

export const mobilidadeAluno = () =>
  requisicao<MobilidadeAtual>("/aluno/mobilidade");

export const dietaAluno = (opcoes?: { semRepetir?: boolean }) =>
  requisicao<DietaAtual>("/aluno/dieta", opcoes);

export const enviarRegistros = (registros: RegistroEnvio[]) =>
  requisicao<LoteResponse>("/aluno/execucoes/lote", {
    metodo: "POST",
    corpo: { registros },
  });

export const enviarRegistrosMobilidade = (
  registros: RegistroMobilidadeEnvio[],
) =>
  requisicao<LoteResponse>("/aluno/mobilidade/registros", {
    metodo: "POST",
    corpo: { registros },
  });

export const registrosMobilidadeDoAluno = (de: string, ate: string) =>
  requisicao<RegistroMobilidadeFeito[]>(
    `/aluno/mobilidade/registros?de=${de}&ate=${ate}`,
  );

export const enviarAgua = (registros: RegistroAguaEnvio[]) =>
  requisicao<LoteResponse>("/aluno/agua", {
    metodo: "POST",
    corpo: { registros },
  });

export const aguaDoAluno = (de: string, ate: string) =>
  requisicao<AguaRegistrada[]>(`/aluno/agua?de=${de}&ate=${ate}`);

export const preferenciaDeAguaDoAluno = () => requisicao<PreferenciaDeAgua>("/aluno/agua/preferencia");

export const enviarPreferenciaDeAgua = (preferencia: PreferenciaDeAguaEnvio) =>
  requisicao<void>("/aluno/agua/preferencia", {
    metodo: "PUT",
    corpo: preferencia,
  });

export const enviarMarcacoesDaDieta = (registros: MarcacaoDoDiaEnvio[]) =>
  requisicao<LoteResponse>("/aluno/marcacoes-da-dieta", {
    metodo: "POST",
    corpo: { registros },
  });

export const marcacoesDaDietaDoAluno = (de: string, ate: string) =>
  requisicao<MarcacoesDaDieta>(`/aluno/marcacoes-da-dieta?de=${de}&ate=${ate}`);

export const enviarPreferenciaDeMarcacao = (preferencia: PreferenciaDeMarcacaoEnvio) =>
  requisicao<void>("/aluno/marcacoes-da-dieta/preferencia", {
    metodo: "PUT",
    corpo: preferencia,
  });

export const marcacoesDaDietaParaTreinador = (id: string, de: string, ate: string) =>
  requisicao<MarcacoesDaDieta>(`/alunos/${seg(id)}/marcacoes-da-dieta?de=${de}&ate=${ate}`);

export const enviarCardios = (registros: RegistroCardio[]) =>
  requisicao<LoteResponse>("/aluno/cardios", {
    metodo: "POST",
    corpo: { registros },
  });

export const cardiosDoAluno = (de: string, ate: string) =>
  requisicao<RegistroCardio[]>(`/aluno/cardios?de=${de}&ate=${ate}`);

export const cardiosParaTreinador = (alunoId: string, de: string, ate: string) =>
  requisicao<CardioDoTreinador[]>(`/alunos/${seg(alunoId)}/cardios?de=${de}&ate=${ate}`);

export const enviarSessoesConcluidas = (
  registros: RegistroSessaoConcluidaEnvio[],
) =>
  requisicao<LoteResponse>("/aluno/sessoes-concluidas", {
    metodo: "POST",
    corpo: { registros },
  });

export const sessoesConcluidasDoAluno = (de: string, ate: string) =>
  requisicao<SessoesConcluidasResponse>(
    `/aluno/sessoes-concluidas?de=${de}&ate=${ate}`,
  );

// ---- Notas do exercício (D5): o texto é dado do aluno, nunca vai a log ----

export const enviarNotasDeExercicio = (registros: RegistroNotaEnvio[]) =>
  requisicao<LoteResponse>("/aluno/notas-de-exercicio", {
    metodo: "POST",
    corpo: { registros },
  });

export const notasDeExercicioDoAluno = (de: string, ate: string) =>
  requisicao<NotasDoAlunoResponse>(
    `/aluno/notas-de-exercicio?de=${de}&ate=${ate}`,
  );

/** A última nota de cada exercício da biblioteca (até 200), para o "Última vez" funcionar sem internet. */
export const ultimasNotasDoAluno = () =>
  requisicao<UltimasNotasResponse>("/aluno/notas-de-exercicio/ultimas");

/** Notas do aluno para o treinador (`REGISTRO_LER`; `texto` nulo sem `ALUNO_SENSIVEL_LER`). */
export const notasDeExercicioDoAlunoParaTreinador = (
  alunoId: string,
  de: string,
  ate: string,
) =>
  requisicao<NotasDoExercicioParaTreinadorResponse>(
    `/alunos/${seg(alunoId)}/notas-de-exercicio?de=${de}&ate=${ate}`,
  );

/** "Visto" das notas do treino concluído (o aluno vê "Visto"): a folha do treinador chama ao abrir. `REGISTRO_LER` + `ALUNO_SENSIVEL_LER`; 204. */
export const marcarNotasVistas = (alunoId: string, sessaoConcluidaId: string) =>
  requisicao<void>(
    `/alunos/${seg(alunoId)}/sessoes-concluidas/${seg(sessaoConcluidaId)}/notas/visto`,
    { metodo: "PUT", corpo: {} },
  );

// ---- Mídia da sessão concluída (D6): a sessão tem de existir no servidor antes ----

const midiasDaSessao = (sessaoId: string) =>
  `/aluno/sessoes-concluidas/${seg(sessaoId)}/midias`;
const midiasDaSessaoDoAluno = (alunoId: string, sessaoId: string) =>
  `/alunos/${seg(alunoId)}/sessoes-concluidas/${seg(sessaoId)}/midias`;

/** Foto (JPEG ≤ 1 MB, campo `arquivo`; até 4 por sessão); idempotente pelo `midiaId`. */
export const enviarFotoDaSessao = (
  sessaoId: string,
  midiaId: string,
  arquivo: FormData,
) =>
  requisicao<MidiaDaSessao>(`${midiasDaSessao(sessaoId)}/${seg(midiaId)}`, {
    metodo: "PUT",
    corpoBruto: arquivo,
    limiteMs: 60000,
  });

/** Vídeo, passo 1: pede o endereço de envio do bucket. O PUT dos bytes NÃO passa por aqui (sem token nem cookie nosso). */
export const iniciarVideoDaSessao = (
  sessaoId: string,
  midiaId: string,
  corpo: IniciarVideoRequest,
) =>
  requisicao<IniciarVideoResponse>(
    `${midiasDaSessao(sessaoId)}/${seg(midiaId)}/video/iniciar`,
    { metodo: "POST", corpo },
  );

/** Vídeo, passo 3: depois do PUT ao bucket, o servidor confere o objeto e registra. */
export const confirmarVideoDaSessao = (sessaoId: string, midiaId: string) =>
  requisicao<MidiaDaSessao>(
    `${midiasDaSessao(sessaoId)}/${seg(midiaId)}/video/confirmar`,
    { metodo: "POST", corpo: {} },
  );

export const midiasDaSessaoDoAlunoLogado = (sessaoId: string) =>
  requisicao<MidiasDaSessaoResponse>(midiasDaSessao(sessaoId));

/** Foto: os bytes (com token, só pela API). */
export const arquivoDaFotoDaSessao = (sessaoId: string, midiaId: string) =>
  requisicao<Blob>(`${midiasDaSessao(sessaoId)}/${seg(midiaId)}/arquivo`, {
    binario: true,
    limiteMs: 60000,
  });

/** Vídeo: endereço de leitura curto (o app abre fora, sem token). */
export const linkDoVideoDaSessao = (sessaoId: string, midiaId: string) =>
  requisicao<LinkDoVideo>(`${midiasDaSessao(sessaoId)}/${seg(midiaId)}/link`);

/** Só o próprio aluno apaga. */
export const apagarMidiaDaSessao = (sessaoId: string, midiaId: string) =>
  requisicao<void>(`${midiasDaSessao(sessaoId)}/${seg(midiaId)}`, {
    metodo: "DELETE",
  });

/** Treinador (`REGISTRO_LER`): lista, bytes da foto e link do vídeo (rotas `/arquivo` e `/link` sob o mesmo prefixo; confirmar com a API). */
export const midiasDaSessaoParaTreinador = (
  alunoId: string,
  sessaoId: string,
) =>
  requisicao<MidiasDaSessaoResponse>(midiasDaSessaoDoAluno(alunoId, sessaoId));

export const arquivoDaFotoParaTreinador = (
  alunoId: string,
  sessaoId: string,
  midiaId: string,
) =>
  requisicao<Blob>(
    `${midiasDaSessaoDoAluno(alunoId, sessaoId)}/${seg(midiaId)}/arquivo`,
    { binario: true, limiteMs: 60000 },
  );

export const linkDoVideoParaTreinador = (
  alunoId: string,
  sessaoId: string,
  midiaId: string,
) =>
  requisicao<LinkDoVideo>(
    `${midiasDaSessaoDoAluno(alunoId, sessaoId)}/${seg(midiaId)}/link`,
  );

export const historicoAluno = (de: string, ate: string) =>
  requisicao<DiaDeTreino[]>(`/aluno/execucoes?de=${de}&ate=${ate}`);

export const progressoAluno = (exercicioId: string) =>
  requisicao<ProgressoPonto[]>(
    `/aluno/progresso?exercicioId=${encodeURIComponent(exercicioId)}`,
  );

export const pesosAluno = () => requisicao<RegistroPeso[]>("/aluno/pesos");

export const versaoPlano = <C>(tipo: TipoPlano, id: string, numero: number) =>
  requisicao<VersaoDetalhe<C>>(
    `/${seg(prefixo(tipo))}/${seg(id)}/versoes/${seg(numero)}`,
  );

/** A versão da pasta da atualização que o aluno via no envio (revisão do treinador). */
export const prescricaoDaAtualizacao = <C>(
  id: string,
  tipo: TipoPlano,
) =>
  requisicao<PrescricaoDaAtualizacao<C>>(
    `/atualizacoes/${seg(id)}/prescricao/${tipo}`,
  );

export const receita = (id: string) =>
  requisicao<Receita>(`/receitas/${seg(id)}`);
export const salvarConteudoReceita = (
  id: string,
  /** `descricao`: ausente ou nula mantém a gravada; vazia apaga; até 300. */
  dados: { nome: string; conteudo: unknown; versao: number; descricao?: string | null },
) =>
  requisicao<Receita>(`/receitas/${seg(id)}/conteudo`, {
    metodo: "PUT",
    corpo: dados,
  });
export const duplicarReceita = (id: string) =>
  requisicao<Receita>(`/receitas/${seg(id)}/duplicar`, { metodo: "POST" });
export const listarPastasModelos = () =>
  requisicao<import("./tipos").PastaModelo[]>("/pastas-modelos");
export const criarPastaModelo = (nome: string) =>
  requisicao<import("./tipos").PastaModelo>("/pastas-modelos", {
    metodo: "POST",
    corpo: { nome },
  });
export const alterarPastaModelo = (id: string, nome: string, versao: number) =>
  requisicao<import("./tipos").PastaModelo>(`/pastas-modelos/${seg(id)}`, {
    metodo: "PUT",
    corpo: { nome, versao },
  });
export const excluirPastaModelo = (id: string) =>
  requisicao<void>(`/pastas-modelos/${seg(id)}`, { metodo: "DELETE" });
export const aplicarModelo = (
  id: string,
  dados: {
    alunoId: string;
    pastaId: string | null;
    titulo: string;
    inicio: string | null;
    fim: string | null;
  },
) =>
  requisicao<{ pastaId: string; planoId: string | null; tipo: string }>(
    `/receitas/${seg(id)}/aplicar`,
    { metodo: "POST", corpo: dados },
  );
export const salvarPastaComoModelo = (
  id: string,
  nome: string,
  descricao: string | null,
) =>
  requisicao<Receita>(`/pastas/${seg(id)}/salvar-como-modelo`, {
    metodo: "POST",
    corpo: { nome, descricao },
  });
/** `somenteVazia`: a API recusa (409 `PASTA_COM_PLANOS`) se a pasta ganhou um plano nesse meio tempo. */
export const excluirPasta = (id: string, somenteVazia = false) =>
  requisicao<void>(`/pastas/${seg(id)}${somenteVazia ? "?somenteVazia=true" : ""}`, { metodo: "DELETE" });
/** O `inicio` e o `fim` são os que a confirmação mostrou: se a pasta mudou de período, a API recusa. */
export const moverPlano = (tipo: TipoPlano, id: string, destino: { id: string; inicio: string | null; fim: string | null }, versao: number) =>
  requisicao<import("./tipos").MoverPlanoResposta>(`/${seg(prefixo(tipo))}/${seg(id)}/mover`, {
    metodo: "POST",
    corpo: { pastaId: destino.id, versao, inicio: destino.inicio, fim: destino.fim },
  });
export const excluirPlano = (tipo: TipoPlano, id: string) =>
  requisicao<void>(`/${seg(prefixo(tipo))}/${seg(id)}`, { metodo: "DELETE" });

export const minhaConta = () => requisicao<MinhaConta>("/minha-conta");
/** Completa os dados de cobrança/contato de uma consultoria em teste (modal bloqueante, V159). */
export const atualizarDadosCobranca = (corpo: {
  tipoPessoa: "PF" | "PJ";
  documento: string;
  nomeCobranca: string;
  whatsapp: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  uf: string;
}) =>
  requisicao<void>("/minha-conta/dados-cobranca", {
    metodo: "PUT",
    corpo,
  });
export const consumoDoPlano = () =>
  requisicao<ConsumoDoPlano>("/minha-conta/consumo");
/** Link do checkout (Mercado Pago) de uma cobrança aberta; o app abre fora dele, sem token. */
export const linkDePagamento = (cobrancaId: string) =>
  requisicao<{ url: string }>(
    `/minha-conta/cobrancas/${seg(cobrancaId)}/pagar`,
    { metodo: "POST" },
  );

/** A lista de suplementos é a de alimentos com tipo SUPLEMENTO; a tela continua falando em categoria. */
export function suplementoDaResposta(a: Alimento): SuplementoDaBiblioteca {
  return {
    id: a.id,
    nome: a.nome,
    marca: a.marca ?? null,
    categoria: a.grupo ?? null,
    porcao: a.porcao ?? null,
    porcoesPorEmbalagem: a.porcoesPorEmbalagem ?? null,
    sabores: a.sabores ?? [],
    link: a.link ?? null,
    cupom: a.cupom ?? null,
  };
}

function pedidoDeSuplemento(
  dados: SuplementoDaBibliotecaRequest,
): AlimentoRequest {
  return {
    nome: dados.nome,
    tipo: "SUPLEMENTO",
    marca: dados.marca,
    grupo: dados.categoria,
    porcao: dados.porcao,
    porcoesPorEmbalagem: dados.porcoesPorEmbalagem,
    sabores: dados.sabores,
    link: dados.link,
    cupom: dados.cupom,
    baseQuantidade: null,
    baseUnidade: null,
    kcal: null,
    proteina: null,
    carboidrato: null,
    gordura: null,
    gramasPorUnidade: null,
    fonte: null,
    fatorCorrecao: null,
    fatorCoccao: null,
    fibra: null, // suplemento fica sem fibra (V089)
  };
}

export const listarSuplementos = () =>
  listarAlimentos(undefined, "SUPLEMENTO").then((lista) =>
    lista.map(suplementoDaResposta),
  );
export const criarSuplemento = (dados: SuplementoDaBibliotecaRequest) =>
  criarAlimento(pedidoDeSuplemento(dados)).then(suplementoDaResposta);
export const alterarSuplemento = (
  id: string,
  dados: SuplementoDaBibliotecaRequest,
) => alterarAlimento(id, pedidoDeSuplemento(dados)).then(suplementoDaResposta);
export const inativarSuplemento = (id: string) => inativarAlimento(id);

export const listarErgogenicos = () =>
  requisicao<ErgogenicoDaBiblioteca[]>("/ergogenicos");
export const criarErgogenico = (dados: ErgogenicoDaBibliotecaRequest) =>
  requisicao<ErgogenicoDaBiblioteca>("/ergogenicos", {
    metodo: "POST",
    corpo: dados,
  });
export const alterarErgogenico = (
  id: string,
  dados: ErgogenicoDaBibliotecaRequest,
) =>
  requisicao<ErgogenicoDaBiblioteca>(`/ergogenicos/${seg(id)}`, {
    metodo: "PUT",
    corpo: dados,
  });
export const inativarErgogenico = (id: string) =>
  requisicao<void>(`/ergogenicos/${seg(id)}`, { metodo: "DELETE" });
/** Tira vários de uma vez (até 200, 204); o lote inteiro é recusado (404) se algum id não existe mais. */
export const inativarErgogenicosEmLote = (ids: string[]) =>
  requisicao<void>("/ergogenicos/inativar-em-lote", {
    metodo: "POST",
    corpo: { ids },
  });

// ---- Financeiro: pagamentos do aluno ao treinador (só com `pagamentosHabilitados`) ----
// O app nunca envia valor de cobrança: ele sai do plano ou da contratação, no servidor.

function consultaFinanceiro(
  filtro: Record<string, string | number | boolean | undefined | null>,
): string {
  const q = new URLSearchParams();
  for (const [campo, valor] of Object.entries(filtro)) {
    if (valor !== undefined && valor !== null && valor !== "")
      q.set(campo, String(valor));
  }
  const texto = q.toString();
  return texto ? `?${texto}` : "";
}

export const listarPlanosComerciais = (arquivados = false) =>
  requisicao<PlanoResponse[]>(
    `/financeiro/planos${consultaFinanceiro({ arquivados })}`,
  );
/** Quantos alunos ativos há em cada plano; o plano sem ninguém não vem. Pede também `ALUNO_LER`. */
export const listarAlunosAtivosPorPlano = () =>
  requisicao<AlunosAtivosDoPlano[]>("/financeiro/planos/alunos-ativos");
export const criarPlanoComercial = (corpo: PlanoRequest) =>
  requisicao<PlanoResponse>("/financeiro/planos", { metodo: "POST", corpo });
export const alterarPlanoComercial = (id: string, corpo: PlanoRequest) =>
  requisicao<PlanoResponse>(`/financeiro/planos/${seg(id)}`, {
    metodo: "PUT",
    corpo,
  });
export const arquivarPlanoComercial = (id: string, versao: number) =>
  requisicao<PlanoResponse>(`/financeiro/planos/${seg(id)}/arquivar`, {
    metodo: "POST",
    corpo: { versao },
  });

export const desarquivarPlanoComercial = (id: string, versao: number) =>
  requisicao<PlanoResponse>(`/financeiro/planos/${seg(id)}/desarquivar`, { metodo: "POST", corpo: { versao } });

export const listarContratacoesDoAluno = (alunoId: string) =>
  requisicao<ContratacaoResponse[]>(`/alunos/${seg(alunoId)}/contratacoes`);
export const alterarContratacao = (
  id: string,
  corpo: AlterarContratacaoRequest,
) =>
  requisicao<ContratacaoResponse>(`/contratacoes/${seg(id)}`, {
    metodo: "PUT",
    corpo,
  });
/** O que a troca de plano faria, sem gravar (recusa com os mesmos erros da troca). */
export const previaDaTrocaDePlano = (id: string, corpo: import("./financeiroTipos").TrocarPlanoRequest) =>
  requisicao<import("./financeiroTipos").TrocaDePlanoResponse>(`/contratacoes/${seg(id)}/trocar-plano/previa`, {
    metodo: "POST",
    corpo,
  });
export const trocarPlanoDaContratacao = (id: string, corpo: import("./financeiroTipos").TrocarPlanoRequest) =>
  requisicao<import("./financeiroTipos").TrocaDePlanoResponse>(`/contratacoes/${seg(id)}/trocar-plano`, {
    metodo: "POST",
    corpo,
  });
/** As próximas mensalidades, em aberto; a prévia não grava. */
export const previaDoAdiantamento = (id: string, corpo: import("./financeiroTipos").AdiantarRequest) =>
  requisicao<import("./financeiroTipos").AdiantamentoResponse>(`/contratacoes/${seg(id)}/adiantar/previa`, {
    metodo: "POST",
    corpo,
  });
export const previaDoDescontoPorCobrancas = (id: string, corpo: import("./financeiroTipos").DescontoPorNRequest) =>
  requisicao<import("./financeiroTipos").DescontoPorNResponse>(`/contratacoes/${seg(id)}/desconto/previa`, {
    metodo: "POST",
    corpo,
  });
export const darDescontoPorCobrancas = (id: string, corpo: import("./financeiroTipos").DescontoPorNRequest) =>
  requisicao<import("./financeiroTipos").DescontoPorNResponse>(`/contratacoes/${seg(id)}/desconto`, {
    metodo: "POST",
    corpo,
  });
export const cancelarDescontoPorCobrancas = (id: string, pedidoId: string) =>
  requisicao<import("./financeiroTipos").ContratacaoResponse>(`/contratacoes/${seg(id)}/desconto/cancelar`, {
    metodo: "POST",
    corpo: { pedidoId },
  });
export const previaDoPagamentoParcial = (id: string, valorCentavos: number) =>
  requisicao<import("./financeiroTipos").PreviaDoParcial>(`/cobrancas/${seg(id)}/pagamento-parcial/previa`, {
    metodo: "POST",
    corpo: { valorCentavos },
  });
export const registrarPagamentoParcial = (id: string, corpo: import("./financeiroTipos").ParcialRequest) =>
  requisicao<import("./financeiroTipos").ParcialResponse>(`/cobrancas/${seg(id)}/pagamento-parcial`, {
    metodo: "POST",
    corpo,
  });
export const adiantarMensalidades = (id: string, corpo: import("./financeiroTipos").AdiantarRequest) =>
  requisicao<import("./financeiroTipos").AdiantamentoResponse>(`/contratacoes/${seg(id)}/adiantar`, {
    metodo: "POST",
    corpo,
  });
/** Renovar a parcela única; a prévia não grava. */
export const previaDaRenovacao = (id: string, corpo: import("./financeiroTipos").RenovarRequest) =>
  requisicao<import("./financeiroTipos").RenovacaoResponse>(`/contratacoes/${seg(id)}/renovar/previa`, {
    metodo: "POST",
    corpo,
  });
export const renovarContratacao = (id: string, corpo: import("./financeiroTipos").RenovarRequest) =>
  requisicao<import("./financeiroTipos").RenovacaoResponse>(`/contratacoes/${seg(id)}/renovar`, {
    metodo: "POST",
    corpo,
  });
export const mudarSituacaoDaContratacao = (
  id: string,
  acao: "pausar" | "retomar",
  versao: number,
) =>
  requisicao<ContratacaoResponse>(`/contratacoes/${seg(id)}/${acao}`, {
    metodo: "POST",
    corpo: { versao },
  });
/** O que encerrar faria agora (só leitura; contratação já encerrada = 409 `CONTRATACAO_ENCERRADA`). */
export const previaDoEncerramento = (id: string) =>
  requisicao<PreviaDoEncerramento>(
    `/contratacoes/${seg(id)}/previa-de-encerramento`,
  );
/** Encerrar, com cobrança de saída opcional (`saida`); sem `saida` encerra como sempre, mantendo as abertas. */
export const encerrarContratacao = (
  id: string,
  corpo: EncerrarContratacaoRequest,
) =>
  requisicao<ContratacaoResponse>(`/contratacoes/${seg(id)}/encerrar`, {
    metodo: "POST",
    corpo,
  });
/** O que inativar o aluno faz com o financeiro (painel de inativar; `FINANCEIRO_LER`, 503 com o financeiro desligado). */
export const resumoDaSaidaDoAluno = (alunoId: string) =>
  requisicao<ResumoDaSaidaDoAluno>(`/alunos/${seg(alunoId)}/resumo-da-saida`);

export const listarCobrancasDoAluno = (alunoId: string) =>
  requisicao<CobrancaResponse[]>(`/alunos/${seg(alunoId)}/cobrancas`);
/**
 * Cobranças filtradas: `situacoes` repetidas (vazio = todas; "Em aberto" inclui as vencidas), vencimento `de`/`ate`,
 * `busca` no nome do aluno, `alunoId`, `planoId` e `forma` da baixa.
 */
export interface FiltroDaListaDeCobrancas {
  situacoes?: readonly FiltroDeSituacao[];
  de?: string;
  ate?: string;
  meus?: boolean;
  busca?: string;
  alunoId?: string;
  planoId?: string;
  forma?: "MANUAL" | "ONLINE";
  /** Emissão (dia em que a cobrança foi gerada) e pagamento (data da baixa), dias de Brasília. */
  emissaoDe?: string;
  emissaoAte?: string;
  pagoDe?: string;
  pagoAte?: string;
}
const consultaDeCobrancas = (filtro: FiltroDaListaDeCobrancas) => {
  const q = new URLSearchParams();
  (filtro.situacoes ?? [])
    .filter((s) => s !== "TODAS")
    .forEach((s) => q.append("situacao", s));
  const resto = {
    de: filtro.de,
    ate: filtro.ate,
    busca: filtro.busca?.trim(),
    alunoId: filtro.alunoId,
    planoId: filtro.planoId,
    forma: filtro.forma,
    emissaoDe: filtro.emissaoDe,
    emissaoAte: filtro.emissaoAte,
    pagoDe: filtro.pagoDe,
    pagoAte: filtro.pagoAte,
    meus: filtro.meus ? "true" : undefined,
  };
  for (const [campo, valor] of Object.entries(resto))
    if (valor) q.set(campo, valor);
  return q;
};
export const listarCobrancas = (
  filtro: FiltroDaListaDeCobrancas & { pagina?: number },
) => {
  const q = consultaDeCobrancas(filtro);
  q.set("pagina", String(filtro.pagina ?? 0));
  return requisicao<PaginaCobrancas>(`/financeiro/cobrancas?${q.toString()}`);
};
/** Quantas cobranças vencem em cada mês, com os filtros da lista menos o vencimento (o seletor de mês); só os meses com alguma. */
export const mesesDasCobrancas = (filtro: FiltroDaListaDeCobrancas) =>
  requisicao<MesComCobrancas[]>(
    `/financeiro/cobrancas/meses?${consultaDeCobrancas({ ...filtro, de: undefined, ate: undefined }).toString()}`,
  );
/** CSV como texto de todas as cobranças da lista filtrada (até 5.000; acima, 422 `EXPORTACAO_GRANDE_DEMAIS`). */
export const exportarCobrancasFiltradas = (filtro: FiltroDaListaDeCobrancas) =>
  requisicao<string>(
    `/financeiro/exportacao/cobrancas?${consultaDeCobrancas(filtro).toString()}`,
    { aceita: "text/csv" },
  );
export const registrarPagamentoManual = (
  id: string,
  corpo: BaixaManualRequest,
) =>
  requisicao<CobrancaResponse>(`/cobrancas/${seg(id)}/baixa-manual`, {
    metodo: "POST",
    corpo,
  });
/** Registrar pagamentos em lote: um resultado por item, na ordem do pedido; o que falha não desfaz o resto. */
export const registrarPagamentosEmLote = (corpo: BaixaEmLoteRequest) =>
  requisicao<ResultadoDoLote>("/cobrancas/baixa-em-lote", {
    metodo: "POST",
    corpo,
  });
/** Cancelar em lote (1 a 100, com a `versao` de cada): um resultado por item, na ordem do pedido. Não tem volta. */
export const cancelarCobrancasEmLote = (corpo: CancelarEmLoteRequest) =>
  requisicao<ResultadoDoLote>("/cobrancas/cancelar-em-lote", {
    metodo: "POST",
    corpo,
  });
/** Gerar o link de pagamento de várias (1 a 100): `url` em cada item `ok`. */
export const gerarLinksEmLote = (corpo: CobrancasSelecionadasRequest) =>
  requisicao<ResultadoDoLote>("/cobrancas/link-em-lote", {
    metodo: "POST",
    corpo,
  });
/** CSV como texto das cobranças escolhidas (1 a 100), com as colunas da exportação por período. */
export const exportarCobrancasSelecionadas = (
  corpo: CobrancasSelecionadasRequest,
) =>
  requisicao<string>("/financeiro/exportacao/selecionadas", {
    metodo: "POST",
    corpo,
    aceita: "text/csv",
  });
/** Cobrança avulsa para 1 a 100 alunos, tudo ou nada; `valorCentavos` é o de cada parcela de cada aluno (exceção D5). */
export const criarCobrancasAvulsas = (corpo: CobrancaAvulsaRequest) =>
  requisicao<CobrancaAvulsaResponse>("/financeiro/cobrancas-avulsas", {
    metodo: "POST",
    corpo,
  });
export const desfazerBaixaDaCobranca = (id: string, corpo: MotivoRequest) =>
  requisicao<CobrancaResponse>(`/cobrancas/${seg(id)}/desfazer-baixa`, {
    metodo: "POST",
    corpo,
  });
export const cancelarCobranca = (id: string, corpo: MotivoRequest) =>
  requisicao<CobrancaResponse>(`/cobrancas/${seg(id)}/cancelar`, {
    metodo: "POST",
    corpo,
  });
export const estornarCobranca = (id: string, corpo: MotivoRequest) =>
  requisicao<CobrancaResponse>(`/cobrancas/${seg(id)}/estornar`, {
    metodo: "POST",
    corpo,
  });
export const contestarCobranca = (id: string, corpo: MotivoRequest) =>
  requisicao<CobrancaResponse>(`/cobrancas/${seg(id)}/contestar`, {
    metodo: "POST",
    corpo,
  });
/** A contestação terminou a favor do treinador: a cobrança volta a ficar paga. */
export const manterCobrancaPaga = (id: string, corpo: MotivoRequest) =>
  requisicao<CobrancaResponse>(`/cobrancas/${seg(id)}/manter-paga`, {
    metodo: "POST",
    corpo,
  });

export const painelFinanceiro = (filtro: {
  de: string;
  ate: string;
  meus: boolean;
}) =>
  requisicao<Painel>(
    `/financeiro/painel${consultaFinanceiro({ de: filtro.de, ate: filtro.ate, meus: filtro.meus ? true : undefined })}`,
  );
/** Renovações próximas e projeção anual: da consultoria inteira ou, com `meus`, só dos alunos do responsável (a rota não filtra por período). */
export const visaoGeralDoFinanceiro = ({ meus }: { meus: boolean }) =>
  requisicao<VisaoGeralDoFinanceiro>(
    `/financeiro/visao-geral${consultaFinanceiro({ meus: meus ? true : undefined })}`,
  );
export const listarInadimplentes = (filtro: {
  meus: boolean;
  pagina?: number;
  ordem?: OrdemDosInadimplentes;
}) =>
  requisicao<PaginaInadimplentes>(
    `/financeiro/inadimplentes/por-aluno${consultaFinanceiro({ meus: filtro.meus ? true : undefined, pagina: filtro.pagina ?? 0, ordem: filtro.ordem })}`,
  );
/** Pendências do Início: atraso acima do limite configurado e vencida sem pagamento depois do último lembrete. */
export const pendenciasDeCobranca = (meus: boolean) =>
  requisicao<PendenciasDeCobranca>(
    `/financeiro/pendencias-de-cobranca${consultaFinanceiro({ meus: meus ? true : undefined })}`,
  );
export const mudarVencimento = (id: string, corpo: MudarVencimentoRequest) =>
  requisicao<CobrancaResponse>(`/cobrancas/${seg(id)}/vencimento`, {
    metodo: "POST",
    corpo,
  });
export const previaDoDesconto = (id: string, corpo: DescontoRequest) =>
  requisicao<PreviaDoDesconto>(`/cobrancas/${seg(id)}/desconto/previa`, {
    metodo: "POST",
    corpo,
  });
export const darDesconto = (id: string, corpo: DarDescontoRequest) =>
  requisicao<CobrancaResponse>(`/cobrancas/${seg(id)}/desconto`, {
    metodo: "POST",
    corpo,
  });
/** "Não usar IA com os dados de saúde deste aluno" (`ALUNO_ALTERAR` e `ALUNO_SENSIVEL_LER`). */
export const definirIaNaSaude = (alunoId: string, naoUsar: boolean) =>
  requisicao<AlunoDetalhe>(`/alunos/${seg(alunoId)}/ia-nos-dados-de-saude`, {
    metodo: "PUT",
    corpo: { naoUsar },
  });
/** "Nunca pausar automaticamente este aluno" (`FINANCEIRO_ALTERAR`). */
export const definirPausaAutomatica = (alunoId: string, nunca: boolean) =>
  requisicao<AlunoDetalhe>(`/alunos/${seg(alunoId)}/pausa-automatica`, {
    metodo: "PUT",
    corpo: { nunca },
  });
/** CSV do extrato do período, como texto, sem nome de aluno. 422 se passar de 5.000 linhas. */
export const exportarExtratoDoFinanceiro = (de: string, ate: string) =>
  requisicao<string>(`/financeiro/exportacao/extrato${consultaFinanceiro({ de, ate })}`, { aceita: "text/csv" });

/** O extrato: pagamentos, lançamentos, transferências e taxas, paginado e somado pelo servidor. */
export const extratoDoFinanceiro = (filtro: FiltroDoExtrato = {}) => {
  const q = new URLSearchParams();
  const resto = { de: filtro.de, ate: filtro.ate, conta: filtro.conta, categoria: filtro.categoria, tipo: filtro.tipo, busca: filtro.busca?.trim() };
  for (const [campo, valor] of Object.entries(resto)) if (valor) q.set(campo, valor);
  q.set("pagina", String(filtro.pagina ?? 0));
  return requisicao<PaginaDoExtrato>(`/financeiro/extrato?${q.toString()}`);
};
export const contasAPagar = () => requisicao<ContasAPagar>("/financeiro/a-pagar");
/** Resultado por categoria de um mês (`AAAA-MM`; sem ele, o corrente), comparado com `comparar` (sem ele, o anterior). */
export const resultadoDoFinanceiro = (mes?: string, comparar?: string) =>
  requisicao<ResultadoDoFinanceiro>(`/financeiro/resultado${consultaFinanceiro({ mes, comparar })}`);
/** O mesmo resultado em CSV, como texto. 429 depois de 30 por hora. */
export const exportarResultadoDoFinanceiro = (mes?: string) =>
  requisicao<string>(`/financeiro/exportacao/resultado${consultaFinanceiro({ mes })}`, { aceita: "text/csv" });
export const pagarLancamento = (id: string, corpo: PagarRequest) =>
  requisicao<LancamentoResponse>(`/financeiro/lancamentos/${seg(id)}/pagar`, { metodo: "POST", corpo });
export const desfazerPagamentoDoLancamento = (id: string, versao: number) =>
  requisicao<LancamentoResponse>(`/financeiro/lancamentos/${seg(id)}/desfazer-pagamento`, { metodo: "POST", corpo: { versao } });
export const criarLancamento = (corpo: LancamentoRequest) =>
  requisicao<LancamentoResponse>("/financeiro/lancamentos", {
    metodo: "POST",
    corpo,
  });
export const alterarLancamento = (id: string, corpo: LancamentoRequest) =>
  requisicao<LancamentoResponse>(`/financeiro/lancamentos/${seg(id)}`, {
    metodo: "PUT",
    corpo,
  });
/** A versão vai na query, não no corpo. `escopo` só num item que se repete. */
export const excluirLancamento = (id: string, versao: number, escopo?: EscopoDoLancamento) =>
  requisicao<void>(
    `/financeiro/lancamentos/${seg(id)}${consultaFinanceiro({ versao, escopo })}`,
    { metodo: "DELETE" },
  );
/** `arquivo`: FormData com o campo `arquivo` (PDF, ou JPEG já reduzido), até 5 MB. */
export const anexarComprovante = (id: string, arquivo: FormData) =>
  requisicao<LancamentoResponse>(`/financeiro/lancamentos/${seg(id)}/comprovante`, { metodo: "POST", corpo: arquivo });
/** Endereço de leitura curto, pedido no toque. */
export const linkDoComprovante = (id: string) =>
  requisicao<{ url: string; expiraEm: string }>(`/financeiro/lancamentos/${seg(id)}/comprovante`);
export const removerComprovante = (id: string) =>
  requisicao<LancamentoResponse>(`/financeiro/lancamentos/${seg(id)}/comprovante`, { metodo: "DELETE" });

// Contas, "onde cai cada recebimento", transferências e categorias (Movimentações).
export const contasDoFinanceiro = () => requisicao<Contas>("/financeiro/contas");
export const criarConta = (corpo: ContaRequest) =>
  requisicao<ContaFinanceira>("/financeiro/contas", { metodo: "POST", corpo });
export const alterarConta = (id: string, corpo: ContaRequest) =>
  requisicao<ContaFinanceira>(`/financeiro/contas/${seg(id)}`, { metodo: "PUT", corpo });
/** "Copiar dados": a única leitura com titular, agência e número (ALTERAR; fica na auditoria). */
export const dadosDaConta = (id: string) =>
  requisicao<DadosDaConta>(`/financeiro/contas/${seg(id)}/dados`, { metodo: "POST" });
export const arquivarConta = (id: string, arquivar: boolean) =>
  requisicao<ContaFinanceira>(`/financeiro/contas/${seg(id)}/${arquivar ? "arquivar" : "desarquivar"}`, { metodo: "POST" });
export const excluirConta = (id: string, versao: number) =>
  requisicao<void>(`/financeiro/contas/${seg(id)}${consultaFinanceiro({ versao })}`, { metodo: "DELETE" });
export const definirContaPadrao = (corpo: PadraoDoRecebimento) =>
  requisicao<void>("/financeiro/contas/padroes", { metodo: "PUT", corpo });
export const definirContaDoQueEstaSemConta = (id: string, corpo: DefinirContaRequest) =>
  requisicao<{ pagamentos: number; lancamentos: number }>(`/financeiro/contas/${seg(id)}/definir-sem-conta`, { metodo: "POST", corpo });
export const definirContaNosItens = (id: string, corpo: ItensSemConta) =>
  requisicao<{ pagamentos: number; lancamentos: number }>(`/financeiro/contas/${seg(id)}/definir-sem-conta-itens`, { metodo: "POST", corpo });
export const listarTransferencias = (pagina = 0) =>
  requisicao<PaginaTransferencias>(`/financeiro/transferencias${consultaFinanceiro({ pagina })}`);
export const transferir = (corpo: TransferenciaRequest) =>
  requisicao<Transferencia>("/financeiro/transferencias", { metodo: "POST", corpo });
export const alterarTransferencia = (id: string, corpo: TransferenciaRequest) =>
  requisicao<Transferencia>(`/financeiro/transferencias/${seg(id)}`, { metodo: "PUT", corpo });
export const excluirTransferencia = (id: string, versao: number) =>
  requisicao<void>(`/financeiro/transferencias/${seg(id)}${consultaFinanceiro({ versao })}`, { metodo: "DELETE" });
export const categoriasDoFinanceiro = () => requisicao<Categoria[]>("/financeiro/categorias");
export const usoDasCategorias = () => requisicao<UsoDasCategorias>("/financeiro/categorias/uso");
export const criarCategoria = (corpo: CategoriaRequest) =>
  requisicao<Categoria>("/financeiro/categorias", { metodo: "POST", corpo });
export const alterarCategoria = (id: string, corpo: CategoriaRequest) =>
  requisicao<Categoria>(`/financeiro/categorias/${seg(id)}`, { metodo: "PUT", corpo });
export const arquivarCategoria = (id: string, arquivar: boolean) =>
  requisicao<Categoria>(`/financeiro/categorias/${seg(id)}/${arquivar ? "arquivar" : "desarquivar"}`, { metodo: "POST" });

/** O que o aluno vê do próprio plano e das cobranças. `plano` nulo = nada contratado. */
export const financeiroDoAluno = () =>
  requisicao<FinanceiroDoAluno>("/aluno/financeiro");

// ---- Recebimento online (InfinitePay): só com `recebimentoOnlineHabilitado`; desligado no servidor, as rotas dão 503 ----

/** A API Key nunca volta: só `apiKeyConfigurada`. `versao` nula = nada configurado. */
export const buscarRecebimentoOnline = () =>
  requisicao<RecebimentoOnline>("/financeiro/recebimento-online");
export const salvarRecebimentoOnline = (corpo: RecebimentoOnlineRequest) =>
  requisicao<RecebimentoOnline>("/financeiro/recebimento-online", {
    metodo: "PUT",
    corpo,
  });
/** A versão vai na query, não no corpo. */
export const removerRecebimentoOnline = (versao?: number | null) =>
  requisicao<void>(
    `/financeiro/recebimento-online${consultaFinanceiro({ versao })}`,
    { metodo: "DELETE" },
  );

// ---- Formas de recebimento (InfinitePay, link próprio, Pix, Manual): atrás do financeiro, não da InfinitePay ----

/** A chave Pix nunca volta inteira (`chaveMascarada`). `versao` nula = a consultoria nunca gravou (vale o padrão). Ler pede também `ALUNO_LER`. */
export const buscarFormasDeRecebimento = () =>
  requisicao<FormasDeRecebimento>("/financeiro/formas-de-recebimento");
/** `pixConfig.chave` só quando o treinador digitou uma nova; `pix: false` vai sem `pixConfig` (o servidor mantém a gravada). */
export const salvarFormasDeRecebimento = (corpo: FormasDeRecebimentoRequest) =>
  requisicao<FormasDeRecebimento>("/financeiro/formas-de-recebimento", {
    metodo: "PUT",
    corpo,
  });

// ---- Lembretes de cobrança por e-mail (atrás do financeiro: desligado, 503) ----

/** Sem configuração gravada vem desligada com os padrões e `versao` nula. */
export const buscarLembretes = () =>
  requisicao<Lembretes>("/financeiro/lembretes");
export const salvarLembretes = (corpo: LembretesRequest) =>
  requisicao<Lembretes>("/financeiro/lembretes", { metodo: "PUT", corpo });
/** Os lembretes de uma cobrança e a mensagem pronta do WhatsApp (só em aberto). */
export const lembretesDaCobranca = (id: string) =>
  requisicao<LembretesDaCobranca>(`/cobrancas/${seg(id)}/lembretes`);

/**
 * O aluno liga ou desliga, só para si, os lembretes de pagamento por e-mail (sempre o da sessão; atrás do financeiro:
 * desligado, 503 `FINANCEIRO_INDISPONIVEL`). Nada fica no aparelho.
 */
export const lembretesDoAluno = () =>
  requisicao<LembretesDoAluno>("/aluno/lembretes-de-cobranca");
export const definirLembretesDoAluno = (receber: boolean) =>
  requisicao<LembretesDoAluno>("/aluno/lembretes-de-cobranca", {
    metodo: "PUT",
    corpo: { receber },
  });

/** Link de pagamento de uma cobrança em aberto, para o treinador copiar e mandar ao aluno. */
export const linkDaCobranca = (id: string) =>
  requisicao<LinkDePagamento>(`/cobrancas/${seg(id)}/link`, { metodo: "POST" });
/** Link de pagamento de uma cobrança do próprio aluno (o "Pagar"; no celular só com a chave da plataforma ligada). */
export const linkDePagamentoDoAluno = (id: string) =>
  requisicao<LinkDePagamento>(`/aluno/financeiro/cobrancas/${seg(id)}/link`, {
    metodo: "POST",
  });
/**
 * O Pix copia e cola de uma cobrança em aberto do próprio aluno, montado pelo servidor (`no-store`). O código leva a chave Pix
 * do treinador: só vai à área de transferência, nunca a log, cache ou armazenamento do aparelho. 409 `PIX_INDISPONIVEL`.
 */
export const codigoPixDoAluno = (id: string) =>
  requisicao<CodigoPix>(`/aluno/financeiro/cobrancas/${seg(id)}/pix`, {
    metodo: "POST",
  });
/**
 * A volta do navegador depois do pagamento (a InfinitePay manda o aluno a `/aluno/conta` com os NSU na query): avisa a API,
 * que consulta a InfinitePay e dá a baixa se for o caso. 204; cobrança de outro aluno = 404. Nada fica no aparelho.
 */
export const retornoDoPagamento = (
  corpo: import("./financeiroTipos").RetornoDoPagamento,
) =>
  requisicao<void>("/aluno/financeiro/retorno-pagamento", {
    metodo: "POST",
    corpo,
  });

/** Pagamentos que o provedor avisou e não deram baixa sozinhos. */
export const listarConferencias = () =>
  requisicao<ConferenciasDePagamento>("/financeiro/conferencias");
export const marcarConferido = (id: string) =>
  requisicao<void>(`/financeiro/conferencias/${seg(id)}/conferido`, {
    metodo: "POST",
  });

/** Avaliação física (circunferências): a equipe lê com ALUNO_SENSIVEL_LER e grava com ela e ALUNO_SENSIVEL_ALTERAR. */
export const avaliacoesFisicasDoAluno = (alunoId: string) =>
  requisicao<import("./avaliacaoFisicaTipos").AvaliacaoFisica[]>(
    `/alunos/${seg(alunoId)}/avaliacoes-fisicas`,
  );
export const registrarAvaliacaoFisica = (
  alunoId: string,
  corpo: import("./avaliacaoFisicaTipos").DadosAvaliacaoFisica,
) =>
  requisicao<import("./avaliacaoFisicaTipos").AvaliacaoFisica>(
    `/alunos/${seg(alunoId)}/avaliacoes-fisicas`,
    { metodo: "POST", corpo },
  );
export const alterarAvaliacaoFisica = (
  id: string,
  corpo: import("./avaliacaoFisicaTipos").DadosAvaliacaoFisica,
) =>
  requisicao<import("./avaliacaoFisicaTipos").AvaliacaoFisica>(
    `/avaliacoes-fisicas/${seg(id)}`,
    { metodo: "PUT", corpo },
  );
/** Com a versão que está na tela: outra aba que editou antes faz o excluir voltar 409. */
export const excluirAvaliacaoFisica = (id: string, versao: number) =>
  requisicao<void>(`/avaliacoes-fisicas/${seg(id)}?versao=${seg(versao)}`, {
    metodo: "DELETE",
  });

// Blocos do formulário, coleta e fotos da avaliação (mesmas permissões da avaliação; o aluno só a própria).
export const configuracaoDaAvaliacao = () =>
  requisicao<import("./avaliacaoFisicaTipos").ConfiguracaoDaAvaliacao>("/avaliacao-configuracao");
export const salvarConfiguracaoDaAvaliacao = (
  corpo: import("./avaliacaoFisicaTipos").ConfiguracaoDaAvaliacao,
) =>
  requisicao<import("./avaliacaoFisicaTipos").ConfiguracaoDaAvaliacao>("/avaliacao-configuracao", {
    metodo: "PUT",
    corpo,
  });
export const coletasDeAvaliacaoDoAluno = (alunoId: string) =>
  requisicao<import("./avaliacaoFisicaTipos").ColetaDeAvaliacao[]>(
    `/alunos/${seg(alunoId)}/coletas-de-avaliacao`,
  );
export const pedirColetaDeAvaliacao = (
  alunoId: string,
  corpo: import("./avaliacaoFisicaTipos").PedidoDeColeta,
) =>
  requisicao<import("./avaliacaoFisicaTipos").ColetaDeAvaliacao>(
    `/alunos/${seg(alunoId)}/coletas-de-avaliacao`,
    { metodo: "POST", corpo },
  );
export const gerarConviteDeColeta = (id: string) =>
  requisicao<{ link: string; expiraEm: string }>(
    `/coletas-de-avaliacao/${seg(id)}/link`,
    { metodo: "POST" },
  );
export const cancelarColetaDeAvaliacao = (id: string, versao: number) =>
  requisicao<void>(`/coletas-de-avaliacao/${seg(id)}/cancelar`, {
    metodo: "POST",
    corpo: { versao },
  });
export const recusarColetaDeAvaliacao = (id: string, versao: number) =>
  requisicao<void>(`/coletas-de-avaliacao/${seg(id)}/recusar`, {
    metodo: "POST",
    corpo: { versao },
  });
export const incorporarColetaDeAvaliacao = (
  id: string,
  versao: number,
  data: string | null,
) =>
  requisicao<void>(`/coletas-de-avaliacao/${seg(id)}/incorporar`, {
    metodo: "POST",
    corpo: { versao, data },
  });
export const enviarFotoDaAvaliacao = (
  avaliacaoId: string,
  vista: import("./avaliacaoFisicaTipos").VistaDaFoto,
  arquivo: FormData,
) =>
  requisicao<{ id: string }>(
    `/avaliacoes-fisicas/${seg(avaliacaoId)}/fotos?vista=${vista}`,
    { metodo: "POST", corpoBruto: arquivo, limiteMs: 60000 },
  );
export const baixarFotoDeAvaliacao = (alunoId: string, fotoId: string) =>
  requisicao<Blob>(
    `/alunos/${seg(alunoId)}/avaliacao-fotos/${seg(fotoId)}`,
    { binario: true, limiteMs: 30000 },
  );
export const excluirFotoDeAvaliacao = (alunoId: string, fotoId: string) =>
  requisicao<void>(
    `/alunos/${seg(alunoId)}/avaliacao-fotos/${seg(fotoId)}`,
    { metodo: "DELETE" },
  );
/** 204 (sem corpo) = nenhuma coleta para agora. */
export const minhaColetaDeAvaliacao = () =>
  requisicao<import("./avaliacaoFisicaTipos").ColetaDeAvaliacao | undefined>("/aluno/coleta-de-avaliacao");
export const enviarFotoDaMinhaColeta = (
  id: string,
  vista: import("./avaliacaoFisicaTipos").VistaDaFoto,
  arquivo: FormData,
) =>
  requisicao<{ id: string }>(
    `/aluno/coleta-de-avaliacao/${seg(id)}/fotos?vista=${vista}`,
    { metodo: "POST", corpoBruto: arquivo, limiteMs: 60000 },
  );
export const excluirFotoDaMinhaColeta = (id: string, fotoId: string) =>
  requisicao<void>(
    `/aluno/coleta-de-avaliacao/${seg(id)}/fotos/${seg(fotoId)}`,
    { metodo: "DELETE" },
  );
export const enviarMinhaColeta = (
  id: string,
  corpo: import("./avaliacaoFisicaTipos").EnvioDaColeta,
) =>
  requisicao<void>(`/aluno/coleta-de-avaliacao/${seg(id)}/enviar`, {
    metodo: "POST",
    corpo,
  });
export const baixarMinhaFotoDeAvaliacao = (fotoId: string) =>
  requisicao<Blob>(`/aluno/avaliacao-fotos/${seg(fotoId)}`, {
    binario: true,
    limiteMs: 30000,
  });
/** As do próprio aluno, só leitura. */
export const minhasAvaliacoesFisicas = () =>
  requisicao<import("./avaliacaoFisicaTipos").AvaliacaoFisica[]>(
    "/aluno/avaliacoes-fisicas",
  );

// ---- Vitrine da consultoria (só com `vitrineHabilitada`; `VITRINE_LER`/`VITRINE_ALTERAR`; plano `docs/planos/vitrine-e-loja.md`) ----
/** Todos os itens (ativos e inativos), na ordem da vitrine; no máximo 30. */
export const itensDaVitrine = () =>
  requisicao<import("./vitrineTipos").ItemDaVitrine[]>("/vitrine/itens");
/** 422 `VITRINE_ITEM_INVALIDO` com `fieldErrors`; 409 `VITRINE_LIMITE` no teto de 30. */
export const criarItemDaVitrine = (
  corpo: import("./vitrineTipos").DadosDoItem,
) =>
  requisicao<import("./vitrineTipos").ItemDaVitrine>("/vitrine/itens", {
    metodo: "POST",
    corpo,
  });
/** O corpo leva `versao`; 409 `CONFLITO_EDICAO` se outra aba editou antes. */
export const alterarItemDaVitrine = (
  id: string,
  corpo: import("./vitrineTipos").DadosDoItem,
) =>
  requisicao<import("./vitrineTipos").ItemDaVitrine>(
    `/vitrine/itens/${seg(id)}`,
    { metodo: "PUT", corpo },
  );
export const excluirItemDaVitrine = (id: string, versao: number) =>
  requisicao<void>(`/vitrine/itens/${seg(id)}?versao=${seg(versao)}`, {
    metodo: "DELETE",
  });
/** Subir/Descer: manda todos os ids na nova ordem. */
export const ordenarItensDaVitrine = (ids: readonly string[]) =>
  requisicao<void>("/vitrine/itens/ordem", { metodo: "PUT", corpo: { ids } });
/** `arquivo`: FormData com `arquivo` (JPEG já reduzido a 1600 px e sem EXIF, até 300 KB). Troca a foto atual. */
export const trocarFotoDoItem = (id: string, arquivo: FormData) =>
  requisicao<import("./vitrineTipos").ItemDaVitrine>(
    `/vitrine/itens/${seg(id)}/foto`,
    { metodo: "PUT", corpoBruto: arquivo, limiteMs: 60000 },
  );
export const removerFotoDoItem = (id: string) =>
  requisicao<void>(`/vitrine/itens/${seg(id)}/foto`, { metodo: "DELETE" });
/** Equipe (`VITRINE_LER`); 404 = sem foto. */
export const baixarFotoDoItem = (id: string) =>
  requisicao<Blob>(`/vitrine/itens/${seg(id)}/foto`, {
    binario: true,
    limiteMs: 30000,
  });
/** Do aluno: só itens ativos da própria consultoria. */
export const vitrineDoAluno = () =>
  requisicao<import("./vitrineTipos").ItemDaVitrineDoAluno[]>("/aluno/vitrine");
/** Do aluno: 404 = sem foto ou item que ele não vê. */
export const baixarFotoDoItemDoAluno = (id: string) =>
  requisicao<Blob>(`/aluno/vitrine/itens/${seg(id)}/foto`, {
    binario: true,
    limiteMs: 30000,
  });

// ---- Página pública da loja (F2a; configuração com `VITRINE_LER`/`VITRINE_ALTERAR`; leitura pública sem login) ----
/** Configuração da página (`paginaLigada`, `codigo`, `versao`); sem configuração ainda, tudo nulo e desligada. */
export const paginaDaVitrine = () =>
  requisicao<import("./vitrineTipos").PaginaDaVitrine>("/vitrine/configuracao");
/** Grava o estado inteiro: o corpo exige `paginaLigada` e `noMarketplace` (ausente = falso na API). 409 `CONFLITO_EDICAO` (recarregar); 422 `VITRINE_PAGINA_INVALIDA` no campo `paginaLigada`. */
export const gravarPaginaDaVitrine = (
  corpo: import("./vitrineTipos").DadosDaPagina,
) =>
  requisicao<import("./vitrineTipos").PaginaDaVitrine>(
    "/vitrine/configuracao",
    { metodo: "PUT", corpo },
  );
/** Código novo: o link antigo passa a dar 404. 409 `CONFLITO_EDICAO`. */
export const novoLinkDaVitrine = (versao: number) =>
  requisicao<import("./vitrineTipos").PaginaDaVitrine>(
    "/vitrine/configuracao/novo-link",
    { metodo: "POST", corpo: { versao } },
  );
/** Pública (molde de `inscricaoPublica`): o código vem de `codigoDaLoja`. 404 igual para inexistente, desligada e malformado; 429 com `Retry-After`. */
export const lojaPublica = (codigo: string) =>
  requisicao<import("./vitrineTipos").LojaPublica>(
    `/publico/loja/${seg(codigo)}`,
    { semRenovar: true },
  );
/**
 * Caminho (não a imagem) da foto pública do item, para `urlDaApi` num `<Image>`: sem token. `versao` = `fotoAtualizadaEm`,
 * chave para buscar de novo depois da troca (a API ignora o parâmetro).
 */
export const caminhoDaFotoDaLoja = (
  codigo: string,
  itemId: string,
  versao?: string | null,
  /** Versão reduzida (4G); sem ela vai o arquivo inteiro. */
  largura?: 480 | 800 | 1200,
) => {
  const q = [largura ? `largura=${largura}` : null, versao ? `v=${seg(versao)}` : null].filter(Boolean).join("&");
  return `/publico/loja/${seg(codigo)}/itens/${seg(itemId)}/foto${q ? `?${q}` : ""}`;
};
/**
 * Lista pública de consultorias (F3), sem login: `pagina` base 0, `tamanho` até 100 (o servidor corta). 503 `MARKETPLACE_INDISPONIVEL`
 * (chave desligada) e 404 viram "Página não encontrada."; 429 com `Retry-After`. A foto do item é a da loja (`caminhoDaFotoDaLoja`).
 */
export const lojasPublicas = (pagina: number, tamanho: number) =>
  requisicao<import("./vitrineTipos").MarketplaceResposta>(
    `/publico/lojas?pagina=${seg(pagina)}&tamanho=${seg(tamanho)}`,
    { semRenovar: true },
  );

// ---- Novidades do painel do treinador: estado "já vi" por usuário (o conteúdo vem do app, `src/novidades/`) ----
export const estadoDasNovidades = () =>
  requisicao<import("./tipos").EstadoDasNovidades>("/novidades/estado");
/** Até 200 ids por chamada (`dominio` em `novidades/regras.emLotes`); repetir é inofensivo. */
export const marcarNovidadesVistas = (ids: string[]) =>
  requisicao<import("./tipos").EstadoDasNovidades>("/novidades/vistas", {
    metodo: "POST",
    corpo: { ids },
  });
/** "Marcar como não lida" no sino: devolve as novidades às não vistas. */
export const desmarcarNovidadesVistas = (ids: string[]) =>
  requisicao<import("./tipos").EstadoDasNovidades>("/novidades/nao-vistas", {
    metodo: "POST",
    corpo: { ids },
  });
/** "Ver amanhã": a janela de entrada não abre de novo hoje. */
export const adiarNovidades = () =>
  requisicao<import("./tipos").EstadoDasNovidades>("/novidades/adiar", {
    metodo: "POST",
  });

// ---- Primeiros passos do Início do treinador (os passos moram em `dominio/primeirosPassos`) ----
export const primeirosPassos = () =>
  requisicao<import("./tipos").PrimeirosPassosDaApi>("/primeiros-passos");
/** "Já conferi" (vale para a consultoria toda) ou `DISPENSADO` (só para a pessoa). Repetir é inofensivo. */
export const marcarPrimeiroPasso = (
  marca: import("./tipos").MarcaDosPrimeirosPassos | "DISPENSADO",
) =>
  requisicao<void>(`/primeiros-passos/marcas/${seg(marca)}`, { metodo: "PUT" });
/** Ajuda: "Mostrar no Início de novo". */
export const mostrarPrimeirosPassosDeNovo = () =>
  requisicao<void>("/primeiros-passos/marcas/DISPENSADO", { metodo: "DELETE" });

// ---- Sino (central de notificações): avisos do sistema e comunicados da Central, só os do usuário da sessão ----
/**
 * Mais novos primeiro (`criadaEm` e depois `id`, decrescentes); `limite` de 1 a 100 (padrão 30). A página seguinte manda o
 * cursor do ÚLTIMO item da anterior: `antes` = `criadaEm` e `antesId` = `id` (sem `antes`, a API ignora o `antesId`).
 */
export const listarNotificacoes = (opcoes: { limite?: number; antes?: string; antesId?: string } = {}) => {
  const query = [
    opcoes.limite === undefined ? "" : `limite=${seg(opcoes.limite)}`,
    opcoes.antes === undefined ? "" : `antes=${seg(opcoes.antes)}`,
    opcoes.antes === undefined || opcoes.antesId === undefined ? "" : `antesId=${seg(opcoes.antesId)}`,
  ].filter(Boolean);
  return requisicao<import("./tipos").ListaDoSino>(
    `/notificacoes${query.length ? `?${query.join("&")}` : ""}`,
  );
};
export const contagemDeNotificacoes = () =>
  requisicao<import("./tipos").ContagemDoSino>("/notificacoes/contagem");
/** Aviso ou comunicado; idempotente. Item de outro usuário ou que não existe é 404. */
export const marcarNotificacaoLida = (id: string) =>
  requisicao<void>(`/notificacoes/${seg(id)}/lida`, { metodo: "POST" });
/** Desfaz a leitura; idempotente, com o mesmo 404. */
export const desmarcarNotificacaoLida = (id: string) =>
  requisicao<void>(`/notificacoes/${seg(id)}/lida`, { metodo: "DELETE" });
/** Avisos e comunicados; as novidades têm a rota delas (`marcarNovidadesVistas`). */
export const marcarTodasNotificacoesLidas = () =>
  requisicao<void>("/notificacoes/lidas", { metodo: "POST" });

// ---- Assistente de IA do treinador (só com `agenteHabilitado` e AGENTE_USAR; desligado, 503 `AGENTE_INDISPONIVEL`) ----

/** Sem repetição na troca de versão: cada envio cria conversa ou edita rascunho, e repetir faria duas vezes. */
export const criarConversaDoAgente = (alunoId: string | null, sinal?: AbortSignal) =>
  requisicao<{ id: string }>("/agente/conversas", { metodo: "POST", corpo: { alunoId }, semRepetir: true, sinal });
/** As da própria pessoa, as mais recentes primeiro (até 50). */
export const conversasDoAgente = () =>
  requisicao<import("./tipos").ResumoDaConversa[]>("/agente/conversas");
export const conversaDoAgente = (id: string) =>
  requisicao<import("./tipos").ConversaDoAgente>(`/agente/conversas/${seg(id)}`);
/** A resposta chega inteira (sem fluxo): o servidor trabalha até 90 s, então o prazo aqui é maior que o dele. */
export const enviarAoAgente = (conversaId: string, corpo: { texto: string; forca?: import("./tipos").ForcaDoOver }, sinal?: AbortSignal) =>
  requisicao<import("./tipos").RespostaDoAgente>(`/agente/conversas/${seg(conversaId)}/mensagens`, {
    metodo: "POST",
    corpo,
    semRepetir: true,
    limiteMs: 110_000,
    sinal,
  });
export const saudeDoAlunoNoAgente = (alunoId: string) =>
  requisicao<{ bloqueada: boolean }>(`/agente/alunos/${seg(alunoId)}/saude`);
export const saldoDoAgente = () =>
  requisicao<import("./tipos").SaldoDoAgente>("/agente/creditos");
export const desfazerAlteracaoDoAgente = (id: string) =>
  requisicao<import("./tipos").AlteracaoDoAgente>(`/agente/alteracoes/${seg(id)}/desfazer`, { metodo: "POST", semRepetir: true });

// Proposta de alteração no rascunho: 404 para quem não é dono dela. Confirmar não leva corpo (aplica o que a prévia mostrou).
export const propostaDoAgente = (id: string) =>
  requisicao<import("./tipos").PropostaDoPlano>(`/agente/propostas/${seg(id)}`);
export const confirmarPropostaDoAgente = (id: string) =>
  requisicao<import("./tipos").PropostaDoPlano>(`/agente/propostas/${seg(id)}/confirmar`, { metodo: "POST", semRepetir: true });
/** Plano novo: o que a pessoa escolheu para cada item não encontrado na biblioteca (de 1 a 200). */
export const escolherNaPropostaDoAgente = (id: string, escolhas: import("./tipos").EscolhaDoItem[]) =>
  requisicao<import("./tipos").PropostaDoPlano>(`/agente/propostas/${seg(id)}/escolhas`, { metodo: "POST", corpo: { escolhas }, semRepetir: true });
export const recusarPropostaDoAgente = (id: string) =>
  requisicao<import("./tipos").PropostaDoPlano>(`/agente/propostas/${seg(id)}/recusar`, { metodo: "POST", semRepetir: true });

export const identidadeDoAgente = () =>
  requisicao<import("./tipos").IdentidadeDoAgente>("/agente/configuracao");
/** MARCA_ALTERAR. O nome é "Over" para todos, e a API ignora o que vier. */
export const salvarIdentidadeDoAgente = (corpo: Partial<Pick<import("./tipos").IdentidadeDoAgente, "tom" | "forca">>) =>
  requisicao<import("./tipos").IdentidadeDoAgente>("/agente/configuracao", { metodo: "PUT", corpo });

/** Um combinado do "Como eu trabalho" de cada vez (Começo rápido e "Guardar isso?"). MARCA_ALTERAR e AGENTE_USAR; o texto que já existe volta como está. */
export const guardarCombinado = (corpo: import("./tipos").CombinadoDoAgente) =>
  requisicao<import("./tipos").PreferenciaDoAgente>("/agente/preferencias", { metodo: "POST", corpo });
export const trocarCombinado = (id: string, corpo: import("./tipos").CombinadoDoAgente) =>
  requisicao<import("./tipos").PreferenciaDoAgente>(`/agente/preferencias/${seg(id)}`, { metodo: "PUT", corpo });

/** Como eu trabalho e O que o Over percebeu. Ver: TREINO_ALTERAR, DIETA_ALTERAR ou MARCA_ALTERAR; gravar: MARCA_ALTERAR e AGENTE_USAR. */
export const comoEuTrabalho = () =>
  requisicao<import("./tipos").ComoEuTrabalho>("/agente/como-eu-trabalho");
export const salvarSecaoDoMetodo = (secao: import("./tipos").SecaoDoMetodo, corpo: Pick<import("./tipos").TextoDaSecao, "texto" | "versao">) =>
  requisicao<import("./tipos").TextoDaSecao>(`/agente/como-eu-trabalho/${seg(secao)}`, { metodo: "PUT", corpo });
export const sugestoesDoAgente = () =>
  requisicao<import("./tipos").SugestoesDoAgente>("/agente/sugestoes");
export const ligarSugestoesDoAgente = (ativas: boolean) =>
  requisicao<import("./tipos").SugestoesDoAgente>("/agente/sugestoes/ativas", { metodo: "PUT", corpo: { ativas } });
/** Sem `corpo`, guarda a sugestão como está; com ele, o que a pessoa editou. */
export const aceitarSugestaoDoAgente = (id: string, corpo?: import("./tipos").CombinadoDoAgente) =>
  requisicao<import("./tipos").SugestaoDoAgente>(`/agente/sugestoes/${seg(id)}/aceitar`, { metodo: "POST", corpo });
export const recusarSugestaoDoAgente = (id: string) =>
  requisicao<void>(`/agente/sugestoes/${seg(id)}/recusar`, { metodo: "POST" });

/** Um PDF de 10 MB numa rede lenta de celular. */
const LIMITE_DA_FONTE_MS = 180_000;
/** Fontes do Over. Ver: TREINO_ALTERAR, DIETA_ALTERAR ou MARCA_ALTERAR; gravar e prever: MARCA_ALTERAR e AGENTE_USAR. As mais novas primeiro. */
export const fontesDoAgente = () =>
  requisicao<import("./tipos").FonteDoAgente[]>("/agente/fontes");
export const detalheDaFonte = (id: string) =>
  requisicao<import("./tipos").DetalheDaFonte>(`/agente/fontes/${seg(id)}`);
/** `dados`: FormData com `arquivo`. Lê sem gravar nada. */
export const preverFonte = (dados: FormData) =>
  requisicao<import("./tipos").PrevisaoDaFonte>("/agente/fontes/previsao", { metodo: "POST", corpoBruto: dados, limiteMs: LIMITE_DA_FONTE_MS });
/** `dados`: FormData com `arquivo`, `pedidoId` (o mesmo na nova tentativa não grava nem cobra de novo), `possoUsar` e os três usos. */
export const enviarFonte = (dados: FormData) =>
  requisicao<import("./tipos").FonteDoAgente>("/agente/fontes", { metodo: "POST", corpoBruto: dados, limiteMs: LIMITE_DA_FONTE_MS });
export const enviarTextoComoFonte = (corpo: { pedidoId: string; nome: string; texto: string; possoUsar: boolean } & import("./tipos").UsosDaFonte) =>
  requisicao<import("./tipos").FonteDoAgente>("/agente/fontes/texto", { metodo: "POST", corpo });
export const alterarFonte = (id: string, corpo: Pick<import("./tipos").FonteDoAgente, "versao" | "nome" | "ligada" | keyof import("./tipos").UsosDaFonte>) =>
  requisicao<import("./tipos").FonteDoAgente>(`/agente/fontes/${seg(id)}`, { metodo: "PUT", corpo });
export const corrigirTrechoDaFonte = (id: string, trechoId: string, corpo: Pick<import("./tipos").TrechoDaFonte, "versao" | "titulo" | "texto">) =>
  requisicao<import("./tipos").TrechoDaFonte>(`/agente/fontes/${seg(id)}/trechos/${seg(trechoId)}`, { metodo: "PUT", corpo });
export const excluirFonte = (id: string) =>
  requisicao<void>(`/agente/fontes/${seg(id)}`, { metodo: "DELETE" });

// ---- Tarefas do treinador (só no app de computador) ----

export const listarTarefas = () => requisicao<import("./tipos").Tarefa[]>("/tarefas");
/** Idempotente pelo `pedidoId`. */
export const criarTarefa = (corpo: import("./tipos").TarefaNova) =>
  requisicao<import("./tipos").Tarefa>("/tarefas", { metodo: "POST", corpo });
export const alterarTarefa = (id: string, corpo: import("./tipos").TarefaDados & { versao: number }) =>
  requisicao<import("./tipos").Tarefa>(`/tarefas/${seg(id)}`, { metodo: "PUT", corpo });
/** Idempotente; se a tarefa se repete, a API cria só a próxima. */
export const concluirTarefa = (id: string) =>
  requisicao<import("./tipos").Tarefa>(`/tarefas/${seg(id)}/concluir`, { metodo: "POST" });
export const reabrirTarefa = (id: string) =>
  requisicao<import("./tipos").Tarefa>(`/tarefas/${seg(id)}/reabrir`, { metodo: "POST" });

export const previaDoReajuste = (planoId: string) =>
  requisicao<import("./financeiroTipos").ReajusteResponse>(`/financeiro/planos/${seg(planoId)}/reajustar/previa`, { metodo: "POST" });
export const reajustarPlano = (planoId: string, corpo: import("./financeiroTipos").ReajusteRequest) =>
  requisicao<import("./financeiroTipos").ReajusteResponse>(`/financeiro/planos/${seg(planoId)}/reajustar`, { metodo: "POST", corpo, limiteMs: 120_000 });
export const repasseDoMes = (mes: string) =>
  requisicao<import("./financeiroTipos").RepasseResponse>(`/financeiro/repasse?mes=${seg(mes)}`);
export const previaDoRepasse = (usuarioId: string, mes: string, percentual: number | null) =>
  requisicao<import("./financeiroTipos").LinhaDoRepasse>(`/financeiro/repasse/${seg(usuarioId)}/previa?mes=${seg(mes)}`, {
    metodo: "POST",
    corpo: { percentual },
  });
export const definirRepasse = (usuarioId: string, percentual: number | null) =>
  requisicao<void>(`/financeiro/repasse/${seg(usuarioId)}`, { metodo: "PUT", corpo: { percentual } });
/** Mensagens (WhatsApp). Ver: WHATSAPP_CONVERSAS_VER; enviar e arquivar: WHATSAPP_CONVERSAS_RESPONDER. 503 com a chave desligada. */
export const conversasDoWhatsApp = (filtro: import("./tipos").FiltroDasConversas, cursor?: string) =>
  requisicao<import("./tipos").PaginaDeConversas>(`/whatsapp/conversas?filtro=${filtro}${cursor ? `&cursor=${seg(cursor)}` : ""}`);
/** O termo (nome ou telefone) vai no corpo, nunca no endereço. Inclui as arquivadas. */
export const buscarConversasDoWhatsApp = (termo: string) =>
  requisicao<import("./tipos").PaginaDeConversas>("/whatsapp/conversas/buscar", { metodo: "POST", corpo: { termo } });
export const contadorDeConversas = () =>
  requisicao<{ naoLidas: number }>("/whatsapp/conversas/contadores");
export const situacaoDasConversas = () =>
  requisicao<{ situacao: import("./tipos").SituacaoDaConexaoDoWhatsApp }>("/whatsapp/conversas/situacao");
export const conversaDoWhatsApp = (id: string) =>
  requisicao<import("./tipos").ConversaResumo>(`/whatsapp/conversas/${seg(id)}`);
/** Sem nada, as últimas 50; `antes`, a página anterior; `depois`, o que mudou desde o `sincronizadoAte` da última resposta. */
export const mensagensDaConversa = (id: string, desde: { antes?: string; depois?: string } = {}) =>
  requisicao<import("./tipos").PaginaDeMensagens>(`/whatsapp/conversas/${seg(id)}/mensagens${desde.antes ? `?antes=${seg(desde.antes)}` : desde.depois ? `?depois=${seg(desde.depois)}` : ""}`);
/** O mesmo `idDoAparelho` na nova tentativa não envia de novo. */
export const enviarMensagemDoWhatsApp = (id: string, corpo: { idDoAparelho: string; texto: string }) =>
  requisicao<import("./tipos").MensagemDaConversa>(`/whatsapp/conversas/${seg(id)}/mensagens`, { metodo: "POST", corpo });
export const reenviarMensagemDoWhatsApp = (id: string, mensagemId: string) =>
  requisicao<import("./tipos").MensagemDaConversa>(`/whatsapp/conversas/${seg(id)}/mensagens/${seg(mensagemId)}/reenviar`, { metodo: "POST" });
export const marcarConversaLida = (id: string, lida: boolean) =>
  requisicao<void>(`/whatsapp/conversas/${seg(id)}/${lida ? "lida" : "nao-lida"}`, { metodo: "PUT" });
/** O dono confirma a sugestão (RESPONDER e INSCRICAO_LER). */
export const vincularConversa = (id: string, inscricaoId: string) =>
  requisicao<import("./tipos").ConversaResumo>(`/whatsapp/conversas/${seg(id)}/vinculo`, { metodo: "PUT", corpo: { inscricaoId } });
export const arquivarConversa = (id: string, arquivada: boolean) =>
  requisicao<void>(`/whatsapp/conversas/${seg(id)}/arquivada`, { metodo: "PUT", corpo: { arquivada } });

// Cada parte das Mensagens acrescenta só embaixo da própria âncora (docs/planos/whatsapp-conversas.md).

// Mensagens · T-003
/** Endereço de 5 minutos do bucket: pedido no toque, usado fora do cliente da API (sem token nem cookie). */
export const linkDaMidia = (id: string, mensagemId: string) =>
  requisicao<{ url: string; expiraEm: string }>(`/whatsapp/conversas/${seg(id)}/mensagens/${seg(mensagemId)}/midia`);
export const iniciarEnvioDeMidia = (id: string, corpo: import("./tipos").PedidoDeMidia) =>
  requisicao<import("./tipos").EnvioDeMidiaIniciado>(`/whatsapp/conversas/${seg(id)}/midias`, { metodo: "POST", corpo });
export const concluirEnvioDeMidia = (id: string, mensagemId: string) =>
  requisicao<import("./tipos").MensagemDaConversa>(`/whatsapp/conversas/${seg(id)}/midias/${seg(mensagemId)}/concluir`, { metodo: "POST" });

// Mensagens · T-004
export const historicoDasConversas = () =>
  requisicao<import("./tipos").HistoricoDasConversas>("/whatsapp/conversas/historico");

// Mensagens · T-005
export const sobreAConversa = (id: string) =>
  requisicao<import("./tipos").SobreAConversa>(`/whatsapp/conversas/${seg(id)}/sobre`);
/** Liga a conversa a um cadastro; `{}` desfaz (só o dono). */
export const vincularCadastro = (id: string, cadastro: import("./tipos").CadastroDaConversa | Record<string, never>) =>
  requisicao<import("./tipos").ConversaResumo>(`/whatsapp/conversas/${seg(id)}/vinculo`, { metodo: "PUT", corpo: cadastro });
export const esconderConversa = (id: string) =>
  requisicao<void>(`/whatsapp/conversas/${seg(id)}/esconder`, { metodo: "POST" });
export const trazerConversaDeVolta = (id: string) =>
  requisicao<void>(`/whatsapp/conversas/${seg(id)}/esconder`, { metodo: "DELETE" });
/** Mensagens e arquivos de quem não é aluno; não tem volta. */
export const apagarConversa = (id: string) =>
  requisicao<void>(`/whatsapp/conversas/${seg(id)}`, { metodo: "DELETE" });
export const criarInteressadoDaConversa = (id: string, nome: string) =>
  requisicao<import("./tipos").ConversaResumo>(`/whatsapp/conversas/${seg(id)}/interessado`, { metodo: "POST", corpo: { nome } });
export const conversaDoCadastro = (cadastro: import("./tipos").CadastroDaConversa) =>
  requisicao<{ conversaId: string | null }>("/whatsapp/conversas/por-cadastro", { metodo: "POST", corpo: cadastro });

// Mensagens · T-006
export const respostasProntas = () =>
  requisicao<import("./tipos").RespostaPronta[]>("/whatsapp/conversas/respostas");
export const criarRespostaPronta = (corpo: import("./tipos").DadosDaRespostaPronta) =>
  requisicao<import("./tipos").RespostaPronta>("/whatsapp/conversas/respostas", { metodo: "POST", corpo });
export const alterarRespostaPronta = (id: string, corpo: import("./tipos").DadosDaRespostaPronta) =>
  requisicao<import("./tipos").RespostaPronta>(`/whatsapp/conversas/respostas/${seg(id)}`, { metodo: "PUT", corpo });
export const apagarRespostaPronta = (id: string) =>
  requisicao<void>(`/whatsapp/conversas/respostas/${seg(id)}`, { metodo: "DELETE" });
export const modelosDoWhatsApp = () =>
  requisicao<import("./tipos").ModeloDoWhatsApp[]>("/whatsapp/conversas/modelos");
export const enviarModeloDoWhatsApp = (id: string, corpo: import("./tipos").EnvioDeModelo) =>
  requisicao<import("./tipos").MensagemDaConversa>(`/whatsapp/conversas/${seg(id)}/modelos`, { metodo: "POST", corpo });

// Mensagens · T-007
export const conexaoDasConversas = () =>
  requisicao<import("./tipos").ConexaoDasConversas>("/whatsapp/conversas/conexao");
export const iniciarCadastroNaMeta = () =>
  requisicao<import("./tipos").InicioDoCadastroDaMeta>("/whatsapp/conversas/conexao/inicio", { metodo: "POST" });
export const concluirCadastroNaMeta = (corpo: import("./tipos").CadastroNaMeta) =>
  requisicao<import("./tipos").ConexaoDasConversas>("/whatsapp/conversas/conexao/cadastro", { metodo: "POST", corpo });
export const desconectarConversas = (versao: number) =>
  requisicao<void>(`/whatsapp/conversas/conexao?versao=${seg(versao)}`, { metodo: "DELETE" });
