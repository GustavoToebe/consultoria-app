import type { EuResponse, Marca, PerfilDaEquipe, UsuarioResumo, OrigemDoPrazo } from '../api/tipos';
import { MOTIVO_ATRASO_PAGAMENTO, soParaAssinar } from './testeEncerrado';

/**
 * Perfil guardado na sessão (e no aparelho, para abrir sem internet): o que o `GET /eu` diz de quem entrou e das chaves
 * da plataforma. As chaves ausentes (perfil antigo ou offline) valem como desligadas, menos `funcionalidadesDoPlano`
 * (ausente = tudo liberado).
 */
export interface PerfilDaSessao {
  perfil?: PerfilDaEquipe;
  permissoes?: string[];
  funcionalidadesDoPlano?: string[];
  pagamentosHabilitados?: boolean;
  recebimentoOnlineHabilitado?: boolean;
  overtrainingPayHabilitado?: boolean;
  kiwifyHabilitada?: boolean;
  pagarNoIos?: boolean;
  pagarNoAndroid?: boolean;
  cicloHabilitado?: boolean;
  /** Só do aluno: o ciclo existe para o sexo do cadastro? Fica no perfil salvo no aparelho no lugar do sexo; ausente = o servidor decide. */
  cicloPeloSexo?: boolean;
  retornoHabilitado?: boolean;
  vitrineHabilitada?: boolean;
  lojaHabilitada?: boolean;
  marketplaceHabilitado?: boolean;
  pushHabilitado?: boolean;
  unidadeDeCargaHabilitada?: boolean;
  migracaoAssistidaHabilitada?: boolean;
  whatsappHabilitado?: boolean;
  whatsappConversasHabilitado?: boolean;
  googleAgendaHabilitado?: boolean;
  emailDominioProprioHabilitado?: boolean;
  contratosHabilitados?: boolean;
  regrasAtencaoHabilitada?: boolean;
  agenteHabilitado?: boolean;
  cardioIntervaladoHabilitado?: boolean;
  importacaoPorImagemHabilitada?: boolean;
  /** Teste grátis em curso (`GET /eu` `emTeste`): logo, importação assistida e IA mostram o aviso e ficam desabilitadas. */
  emTeste?: boolean;
  /** Só para o treinador com CONTA_LER em teste que ainda não preencheu dados de cobrança/contato (`GET /eu` `dadosCobrancaPendentes`). */
  dadosCobrancaPendentes?: boolean;
  /** Só do aluno (dígitos, sem 55); ausente = a consultoria não tem número. */
  whatsappDaConsultoria?: string;
  emailDaConsultoria?: string | null;
  /** Só do aluno: links das redes preenchidas da consultoria (públicos); ausente = nenhuma. */
  redesSociaisDaConsultoria?: EuResponse['redesSociaisDaConsultoria'];
  /** Só do aluno: o que entra nos totais de volume e séries; ausente = TODAS. */
  totaisContam?: EuResponse['totaisContam'];
  /** Só do aluno: pode trocar o exercício do dia por qualquer um da biblioteca; ausente = ligada. */
  alunoTrocaLivre?: boolean;
  /** Só do aluno: o padrão da consultoria para "Anotar aquecimento e feeder"; ausente = desligado. */
  alunosAnotamAquecimento?: boolean;
  /** Só do treinador: modo do editor gravado na conta; nulo = segue o padrão da consultoria (o `/eu` omite a chave nula). */
  modoDoEditor?: EuResponse['modoDoEditor'];
  /** Só do aluno: pausado por atraso (`eu.aluno.acessoDesativadoMotivo === 'ATRASO'` ou o 403 `ACESSO_PAUSADO_POR_ATRASO`); salvo no aparelho para bloquear também offline. */
  acessoPausado?: boolean;
  /** Só do aluno: prazo de acesso (`eu.aluno.acessoAte`); salvo no aparelho para fechar no dia certo mesmo offline. */
  acessoAte?: string;
  acessoOrigem?: OrigemDoPrazo;
  /** Só do aluno: a API respondeu 403 `ACESSO_ENCERRADO`; o próximo `/eu` tira a marca. */
  acessoEncerrado?: boolean;
  /** Só do aluno: contrato pendente com o prazo vencido (`eu.aluno.contratoPendenteVencido`); salvo no aparelho para travar também offline. */
  contratoPendenteVencido?: boolean;
  /** Só do treinador: o teste da consultoria acabou e a pessoa entra só para assinar (`GET /eu` `bloqueio`, ou o 403 do teste encerrado). */
  testeEncerrado?: boolean;
  /** Só com o teste encerrado: a Central disse que o e-mail já tinha usado o teste grátis (`bloqueio.testeJaUsado`). */
  testeJaUsado?: boolean;
  /** Só do treinador: a assinatura está em atraso e a pessoa entra só para pagar (`bloqueio`, ou o 403 do atraso). */
  pagamentoAtrasado?: boolean;
  usuario: UsuarioResumo;
  marca: Marca;
  termosPendentes?: boolean;
  /** Sessão de suporte da Central (`dominio/sessaoDeSuporte`): nunca é salva no aparelho. */
  suporte?: EuResponse['suporte'];
}

export function perfilDoEu(eu: EuResponse): PerfilDaSessao {
  return {
    usuario: eu.usuario,
    marca: eu.marca,
    perfil: eu.perfil,
    permissoes: eu.permissoes,
    funcionalidadesDoPlano: eu.funcionalidadesDoPlano,
    pagamentosHabilitados: eu.pagamentosHabilitados,
    recebimentoOnlineHabilitado: eu.recebimentoOnlineHabilitado,
    overtrainingPayHabilitado: eu.overtrainingPayHabilitado ?? false,
    kiwifyHabilitada: eu.kiwifyHabilitada,
    pagarNoIos: eu.pagarNoIos,
    pagarNoAndroid: eu.pagarNoAndroid,
    cicloHabilitado: eu.cicloHabilitado,
    cicloPeloSexo: eu.aluno?.sexo === undefined ? undefined : eu.aluno.sexo === 'FEMININO',
    retornoHabilitado: eu.retornoHabilitado,
    vitrineHabilitada: eu.vitrineHabilitada,
    lojaHabilitada: eu.lojaHabilitada,
    marketplaceHabilitado: eu.marketplaceHabilitado,
    pushHabilitado: eu.pushHabilitado,
    unidadeDeCargaHabilitada: eu.unidadeDeCargaHabilitada,
    migracaoAssistidaHabilitada: eu.migracaoAssistidaHabilitada,
    whatsappHabilitado: eu.whatsappHabilitado,
    whatsappConversasHabilitado: eu.whatsappConversasHabilitado,
    googleAgendaHabilitado: eu.googleAgendaHabilitado,
    emailDominioProprioHabilitado: eu.emailDominioProprioHabilitado,
    contratosHabilitados: eu.contratosHabilitados,
    regrasAtencaoHabilitada: eu.regrasAtencaoHabilitada,
    agenteHabilitado: eu.agenteHabilitado,
    cardioIntervaladoHabilitado: eu.cardioIntervaladoHabilitado,
    importacaoPorImagemHabilitada: eu.importacaoPorImagemHabilitada,
    emTeste: eu.emTeste === true,
    dadosCobrancaPendentes: eu.dadosCobrancaPendentes === true,
    whatsappDaConsultoria: eu.whatsappDaConsultoria,
    emailDaConsultoria: eu.emailDaConsultoria,
    redesSociaisDaConsultoria: eu.redesSociaisDaConsultoria,
    totaisContam: eu.totaisContam,
    alunoTrocaLivre: eu.alunoTrocaLivre,
    alunosAnotamAquecimento: eu.alunosAnotamAquecimento,
    modoDoEditor: eu.modoDoEditor ?? null,
    acessoPausado: eu.aluno?.acessoDesativadoMotivo === 'ATRASO',
    acessoAte: eu.aluno?.acessoAte ?? undefined,
    acessoOrigem: eu.aluno?.acessoOrigem ?? undefined,
    contratoPendenteVencido: eu.aluno?.contratoPendenteVencido === true,
    testeEncerrado: soParaAssinar(eu),
    testeJaUsado: soParaAssinar(eu) && eu.bloqueio?.testeJaUsado === true,
    pagamentoAtrasado: eu.bloqueio?.motivo === MOTIVO_ATRASO_PAGAMENTO,
    termosPendentes: eu.termosPendentes,
    suporte: eu.suporte,
  };
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * O perfil depois de um `/eu` novo, ou nulo se nada mudou (a sessão não troca o estado, então nenhuma tela redesenha nem
 * pisca). Quando algo mudou, as partes iguais mantêm o mesmo objeto (`usuario`, `marca`, `perfil`, listas), para quem
 * depende delas não reagir à toa.
 */
export function perfilAtualizado(atual: PerfilDaSessao, novo: PerfilDaSessao): PerfilDaSessao | null {
  if (igual(atual, novo)) return null;
  const manter = <T,>(a: T, b: T): T => (igual(a, b) ? a : b);
  return {
    ...novo,
    usuario: manter(atual.usuario, novo.usuario),
    marca: manter(atual.marca, novo.marca),
    perfil: manter(atual.perfil, novo.perfil),
    permissoes: manter(atual.permissoes, novo.permissoes),
    funcionalidadesDoPlano: manter(atual.funcionalidadesDoPlano, novo.funcionalidadesDoPlano),
  };
}

/** Intervalo mínimo entre duas buscas automáticas do `/eu` (app de volta à tela ou internet de volta). */
export const INTERVALO_RECARGA_DO_PERFIL_MS = 5 * 60_000;

/**
 * Piso entre duas releituras do `/eu` pela troca de tela (R1130-C27/C28): a permissão dada a um perfil vale na próxima
 * tela, sem F5, e quem navega rápido não faz um `/eu` a cada toque.
 */
export const PISO_RELEITURA_AO_TROCAR_DE_TELA_MS = 10_000;

/**
 * Busca automática do perfil, uma por vez. `talvez` (app de volta à tela, internet de volta) busca no máximo uma por
 * {@link INTERVALO_RECARGA_DO_PERFIL_MS}; `aoTrocarDeTela` ignora esse intervalo e respeita só o piso de
 * {@link PISO_RELEITURA_AO_TROCAR_DE_TELA_MS}. O prazo é um só e conta da última tentativa, com sucesso ou não: falha sem
 * conexão não vira uma busca a cada volta do app. Erro é engolido (o perfil que já estava fica).
 */
export function criarRecargaDoPerfil(recarregar: () => Promise<void>, agora: () => number = Date.now, intervaloMs = INTERVALO_RECARGA_DO_PERFIL_MS, pisoMs = PISO_RELEITURA_AO_TROCAR_DE_TELA_MS) {
  let ultima: number | null = null;
  let emAndamento: Promise<void> | null = null;
  const buscarSePassou = (prazo: number): Promise<boolean> => {
    if (emAndamento) return emAndamento.then(() => false);
    const t = agora();
    if (ultima !== null && t - ultima < prazo) return Promise.resolve(false);
    ultima = t;
    emAndamento = recarregar().catch(() => undefined).finally(() => {
      emAndamento = null;
    });
    return emAndamento.then(() => true);
  };
  return {
    /** Começa a contar a partir de agora (o perfil acabou de vir do servidor, na abertura da sessão). */
    marcar(): void {
      ultima = agora();
    },
    /** Busca se já passou o intervalo; devolve se buscou. */
    talvez: (): Promise<boolean> => buscarSePassou(intervaloMs),
    /** A pessoa abriu outra tela: busca se já passou o piso; devolve se buscou. */
    aoTrocarDeTela: (): Promise<boolean> => buscarSePassou(pisoMs),
  };
}
