import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import {
  aoAcessoEncerrado,
  aoAcessoPausado,
  aoContratoPendente,
  aoTesteEncerrado,
  aoCicloDesligado,
  aoRetornoDesligado,
  aoVitrineDesligada,
  aoLojaDesligada,
  aoMarketplaceDesligado,
  aoEncerrar,
  definirSessaoSemRenovacao,
  definirUsuarioDaSessao,
  ErroApi,
  fimDefinitivoDaSessao,
  guardarSessao,
  horaDoServidorDesktop,
  limparSessaoLocal,
  recusadaPorTrocaDeUsuario,
  renovarSessao,
} from '../api/cliente';
import { encerrarSinalAberto } from '../api/treinoAoVivo';
import * as rotas from '../api/rotas';
import type { CredencialDaExclusao, EscolhaDeConta, EuResponse, LoginResponse, RespostaDeEntrada, Marca, UsuarioResumo, PerfilDaEquipe, OrigemDoPrazo } from '../api/tipos';
import { copiaSemUsoDeveSair } from '../dominio/copiaSemUso';
import { apagarDadosDaSessaoLocal, type MotivoDoEncerramento } from '../dominio/encerrarSessaoLocal';
import { mesmaMarca } from '../dominio/marcaDaSessao';
import { ancorarPrazoTeste, type RelogioDoTeste } from '../dominio/prazoTeste';
import { prazoVenceu } from '../dominio/prazoDeAcesso';
import { criarRecargaDoPerfil, perfilAtualizado, perfilDoEu, type PerfilDaSessao } from '../dominio/perfilDaSessao';
import type { CorpoDadosCobranca } from '../dominio/dadosCobrancaPendentes';
import { temFuncionalidade as conferirFuncionalidade } from '../dominio/funcionalidadesDoPlano';
import { pode as conferirPermissao, podeNaSessao } from '../dominio/permissoes';
import { esquecerFilaRetida, varrerFilasRetidas } from '../offline/filasRetidas';
import { CHAVES_DA_FILA_RETIDA, filaRetidaVenceu, prefixoDoUsuario } from '../offline/repositorioLocal';
import { avisoNoCelularLigado } from '../aluno/push/avisoLigado';
import { registrarPushDoAparelho, removerPushDoAparelho } from '../aluno/push/pushNativo';
import { registrarPushDoTreinador, removerPushDoTreinadorAoSair } from '../treinador/push/pushDoTreinador';
import { recebePushDaEquipe } from '../treinador/push/regraDoPushDoTreinador';
import { apagarTodasAsMidiasLocais, conciliarMidiasLocais } from '../offline/arquivoDeMidia';
import { apagarArquivosDoAluno, limparDadosDoAluno } from '../offline/limparDadosDoAluno';
import { apagarRascunhosDeTentativa, reabilitarRascunhos } from '../offline/rascunhosDeTentativa';
import { encerrarLembretesDeCompromisso } from '../aluno/compromissos/lembretes';
import { useHojeEmBrasilia } from '../aluno/useDiaDeHoje';
import { apagarArquivosTemporarios } from '../offline/arquivosTemporarios';
import {
  abrirBancoContaDesktop,
  apagarBancoContaDesktop,
  apagarBancoSemPendenciaDesktop,
  chaveValorDesktop,
  type ContaDoBancoDesktop,
  fecharBancoContaDesktop,
  registrarAutorizacaoOnlineDesktop,
  situacaoDoBancoDesktop,
  verificarDesbloqueioOfflineDesktop,
} from '../offline/repositorioDesktop';
import { apagarCopiaDoInicio, conciliarCopiaDoInicio } from '../offline/copiaDoInicio';
import { ehDesktop } from '../plataforma/ambiente';
import {
  invocarComandoDesktop,
  type AmbienteExecucaoDesktop,
  type InfoAmbienteDesktop,
} from '../plataforma/ponteDesktop';
import { avisarBancoMaisNovo } from '../desktop/estadoDaAtualizacao';
import { cacheImagensDesktop } from '../desktop/cacheImagensDesktop';
import { esquecerFeedbacks } from '../dominio/feedbackEmPost';
import { limparLogosEmMemoria } from '../pdf/logoEmMemoria';
import { CHAVE_PERFIL } from './chavePerfil';
import { lerRefresh } from './armazenamentoSeguro';

/**
 * Sessão do app. Ao abrir, tenta renovar com o refresh guardado (cookie na web, SecureStore no nativo):
 * - servidor aceitou: sessão aberta;
 * - servidor recusou (401): volta para "Entrar";
 * - sem conexão: abre offline com o último perfil salvo (o aluno precisa treinar sem internet).
 * O perfil salvo (nome, papel e marca) serve só para isso e é apagado ao sair.
 * Sessão recusada pelo servidor no meio do uso apaga os dados do aparelho como o "Sair", menos a fila de registros de
 * treino ainda não enviados (`MotivoDoEncerramento`). Com o acesso retirado pela API não fica nada. No desktop a recusa
 * comum não apaga nada do banco cifrado, que só sai do disco no "Sair" (o do aluno com envio pendente fica até
 * `DIAS_FILA_RETIDA` dias), na exclusão da conta e com o acesso retirado (no computador compartilhado ele é em memória).
 */
export type Situacao = 'carregando' | 'anonimo' | 'autenticado';

/**
 * Perfil da sessão (`dominio/perfilDaSessao`): ausente (perfil antigo ou offline), cada chave da plataforma vale como
 * desligada, menos `funcionalidadesDoPlano` (tudo liberado). `termosPendentes` é guardado para abrir offline.
 */
type Perfil = PerfilDaSessao;

interface ValorSessao {
  /** Pendente de aceite: o app só mostra a tela dos termos até aceitar. */
  termosPendentes: boolean;
  aceitarTermos: (versao: string) => Promise<void>;
  perfilEquipe: PerfilDaEquipe | null;
  /** Perfil com a trava "Só os próprios alunos" (`GET /eu`, `perfil.soAlunosProprios`); a API recorta e fecha o resto. */
  soAlunosProprios: boolean;
  pode: (codigo:string) => boolean;
  /** A funcionalidade (`MOBILIDADE`, `PDF`, `EQUIPE`) está ligada no plano? Só apresentação; a API barra. */
  temFuncionalidade: (codigo: string) => boolean;
  /** Lista de liberadas para filtros puros (`undefined` = tudo). */
  funcionalidadesDoPlano: readonly string[] | undefined;
  /** Módulo de pagamentos ligado? Desligado ou desconhecido, o app esconde o financeiro e não o consulta. */
  pagamentosHabilitados: boolean;
  /** Pagamentos E InfinitePay ligados? Desligado ou desconhecido, o app esconde o recebimento online e não o consulta. */
  recebimentoOnlineHabilitado: boolean;
  /** Pagamentos E Overtraining Pay ligados? Desligado ou desconhecido, o app esconde a homologação e o checkout no aplicativo. */
  overtrainingPayHabilitado: boolean;
  /** Pagamentos E Kiwify ligados? Desligado ou desconhecido, o app esconde tudo da Kiwify e não a consulta. */
  kiwifyHabilitada: boolean;
  /** Chave da plataforma ligada para o iOS? Sem ela o celular não tem "Pagar" (a web sempre tem). */
  pagarNoIos: boolean;
  pagarNoAndroid: boolean;
  /** Ciclo menstrual ligado? Desligado ou desconhecido, o app esconde tudo dele e não o consulta. */
  cicloHabilitado: boolean;
  /** Só do aluno: falso = o sexo do cadastro não é Feminino, e nada do ciclo aparece nem é consultado. */
  cicloPeloSexo: boolean;
  /** Feminino dito pelo /eu (sem a folga de `cicloPeloSexo`): quem pôde registrar o ciclo. */
  femininoNoCadastro: boolean;
  /** "Concluir treino" ligado? Desligado ou desconhecido, o app esconde tudo e nunca consulta nem enfileira conclusões. */
  retornoHabilitado: boolean;
  /** Vitrine da consultoria ligada? Desligada ou desconhecida, o app esconde tudo dela e não a consulta. */
  vitrineHabilitada: boolean;
  /** Página pública da loja ligada? Desligada ou desconhecida, o app esconde a configuração da página e o interruptor do item. */
  lojaHabilitada: boolean;
  /** Lista pública de consultorias ligada? Desligada ou desconhecida, o app esconde o interruptor da consultoria e a escolha por item. */
  marketplaceHabilitado: boolean;
  /** Aviso de compromisso por push ligado? Desligado ou desconhecido, o app não oferece o interruptor. */
  pushHabilitado: boolean;
  /** Escolha de kg/lb ligada? Desligado ou desconhecido, a carga é sempre kg e a escolha não aparece. */
  unidadeDeCargaHabilitada: boolean;
  /** Diagnóstico do arquivo antes de importar ligado? Desligado ou desconhecido, a tela de importação não o mostra. */
  migracaoAssistidaHabilitada: boolean;
  /** Avisos pelo WhatsApp oficial da Meta ligados? Desligado ou desconhecido, o app esconde a configuração e o opt-in. */
  whatsappHabilitado: boolean;
  /** Conversas do WhatsApp dentro do app ligadas? Desligado ou desconhecido, nada delas aparece. */
  whatsappConversasHabilitado: boolean;
  /** Sincronização com o Google Agenda ligada? Desligada ou desconhecida, o cartão e a tela dela não existem. */
  googleAgendaHabilitado: boolean;
  /** Domínio de e-mail próprio ligado? Desligado ou desconhecido, o cartão dele some de Configurações. */
  emailDominioProprioHabilitado: boolean;
  /** Contrato digital ligado? Desligado ou desconhecido, o app esconde tudo dele e não o consulta. */
  contratosHabilitados: boolean;
  /** Regras de atenção do treinador ligadas? Desligado ou desconhecido, o app esconde tudo delas e não as consulta. */
  regrasAtencaoHabilitada: boolean;
  /** Assistente de IA ligado? Desligado ou desconhecido, o app esconde tudo dele e não o consulta. */
  agenteHabilitado: boolean;
  /** Cardio intervalado novo liberado? Desligado ou desconhecido, o editor de cardio só oferece o contínuo (D16). */
  cardioIntervaladoHabilitado: boolean;
  /** Importação assistida aceita JPG/PNG (4.2)? Desligado ou desconhecido, o envio só aceita PDF, DOCX, XLSX, CSV e texto. */
  importacaoPorImagemHabilitada: boolean;
  /** Teste grátis em curso: logo, importação assistida e IA mostram "Disponível depois de assinar um plano." e ficam desabilitadas. */
  emTeste: boolean;
  prazoTeste: RelogioDoTeste | null;
  /** Só para o treinador com CONTA_LER em teste sem dados de cobrança/contato (V159): abre o modal bloqueante. */
  dadosCobrancaPendentes: boolean;
  /** Envia os dados de cobrança/contato faltantes (`PUT /minha-conta/dados-cobranca`) e recarrega o perfil. */
  concluirDadosCobranca: (dados: CorpoDadosCobranca) => Promise<void>;
  /** Só do aluno: WhatsApp da consultoria em dígitos; nulo = sem "Falar com o treinador". */
  whatsappDaConsultoria: string | null;
  emailDaConsultoria: string | null;
  /** Só do aluno: links das redes preenchidas da consultoria; nulo = nenhuma (a fileira não aparece). */
  redesSociaisDaConsultoria: EuResponse['redesSociaisDaConsultoria'] | null;
  /** Só do aluno: o que entra nos totais de volume e séries; nulo = ainda sem perfil novo (vale TODAS). */
  totaisContam: EuResponse['totaisContam'] | null;
  /** Só do aluno: "Trocar por outro exercício" da biblioteca liberado pela consultoria; ausente ou sem perfil = ligada (padrão). */
  alunoTrocaLivre: boolean;
  /** Só do aluno: o padrão da consultoria para "Anotar aquecimento e feeder"; ausente ou sem perfil = desligado. */
  alunosAnotamAquecimento: boolean;
  /**
   * Só do treinador: o modo do editor gravado na conta (`GET /eu`; nulo = segue o padrão da consultoria). Offline é o do
   * perfil salvo, velho: quem sincroniza (`TemaProvider`) só o usa com a sessão confirmada no servidor.
   */
  modoDoEditorDaConta: EuResponse['modoDoEditor'] | null;
  /** Só do aluno: acesso pausado manualmente por atraso; verdadeiro = mostra apenas a tela de regularização. */
  acessoPausado: boolean;
  /** Só do aluno: o prazo de acesso terminou (de onde ele veio); nulo = dentro do prazo ou sem prazo. */
  acessoEncerrado: OrigemDoPrazo | null;
  /** Só do aluno: contrato pendente com o prazo vencido (D3/D5) e a chave dos contratos ligada; verdadeiro = só a tela de assinar. */
  contratoPendenteVencido: boolean;
  /** Só do treinador: teste da consultoria encerrado; verdadeiro = só a tela de bloqueio e a Minha conta (para assinar). */
  testeEncerrado: boolean;
  /** Com o teste encerrado: o e-mail já tinha usado o teste grátis (a tela de bloqueio diz isso e oferece o WhatsApp da equipe). */
  testeJaUsado: boolean;
  /** Só do treinador: assinatura em atraso; verdadeiro = só a tela de bloqueio e a Minha conta (para pagar). */
  pagamentoAtrasado: boolean;
  recarregarPerfil: () => Promise<void>;
  /**
   * A pessoa abriu outra tela (layout do treinador): relê o `/eu` com piso de 10 s, para a permissão dada ao perfil valer
   * sem F5 (R1130-C27/C28). Offline não relê (vale o perfil salvo); perfil igual não redesenha nada (`perfilAtualizado`).
   */
  relerAoTrocarDeTela: () => void;
  situacao: Situacao;
  usuario: UsuarioResumo | null;
  marca: Marca | null;
  /** Aberta sem confirmar com o servidor (sem conexão). */
  offline: boolean;
  /**
   * Abre a sessão e devolve `null`; quando a senha bate em mais de uma conta do e-mail (uma por consultoria), não abre nada e devolve
   * a `EscolhaDeConta` para a tela "Entrar como", que termina em `escolherConta`.
   */
  entrar: (email: string, senha: string, codigoMfa?: string, turnstileToken?: string, novaSenha?: string) => Promise<EscolhaDeConta | null>;
  /** Login do aluno pelo código de 6 dígitos do e-mail (`/auth/otp/verificar`): como o `entrar`, inclusive a escolha. 401 e 429 sobem como `ErroApi`. */
  entrarComCodigo: (email: string, codigo: string) => Promise<EscolhaDeConta | null>;
  /**
   * "Entrar como": abre a sessão da conta escolhida (`rotas.escolherConta`). 401 `MFA_NECESSARIO`, `MFA_CODIGO_INVALIDO` e
   * `TROCA_DE_SENHA_NECESSARIA` sobem como `ErroApi` e não gastam o token; `ESCOLHA_INVALIDA` manda de volta ao login.
   */
  escolherConta: (token: string, usuarioId: string, codigoMfa?: string, novaSenha?: string) => Promise<void>;
  /** Cria a conta do treinador pelo código do link do e-mail e abre a sessão (o pedido do cadastro não abre sessão). */
  confirmarCadastroTreinador: (codigo: string, senha: string, aceitouTermos: boolean, versaoTermos: string) => Promise<void>;
  aceitarConvite: (codigo: string, email: string, senha: string) => Promise<void>;
  aceitarConviteEquipe: (codigo:string,senha:string,codigoEmail?:string) => Promise<void>;
  trocarSenha: (atual: string, nova: string) => Promise<void>;
  /** Aluno sem senha: define a primeira com o código enviado ao e-mail (`rotas.pedirCodigoParaCriarSenha`); abre a sessão nova. */
  criarSenha: (codigo: string, senhaNova: string) => Promise<void>;
  /** Sessão de suporte da Central aberta (operador e prazo); nula fora dela. Age como o Administrador e cada ação vai para a auditoria com o operador. */
  suporte: PerfilDaSessao['suporte'] | null;
  /** Troca o código do link da Central (`/suporte#codigo=`) pela sessão de suporte; 404 e 429 sobem como `ErroApi`. */
  entrarComoSuporte: (codigo: string) => Promise<void>;
  /** Ativa a verificação em duas etapas; devolve os códigos de recuperação (mostrados uma vez). As outras sessões caem. */
  ativarMfa: (senha: string, codigo: string) => Promise<string[]>;
  desativarMfa: (senha: string, codigo: string) => Promise<void>;
  /**
   * "Excluir minha conta" (só aluno): a API anonimiza e encerra as sessões; aqui sai tudo do aparelho como no "Sair",
   * inclusive a fila de envio (os registros não teriam mais dono). `credencial` texto = a senha; objeto = `{senha}` ou
   * `{codigoOtp}` (o aluno sem senha confirma pelo código que `rotas.pedirCodigoParaExcluirConta` envia).
   */
  excluirConta: (credencial: string | CredencialDaExclusao, confirmacao: string) => Promise<void>;
  atualizarMarca: (marca: Marca) => void;
  /**
   * `apagar` (aluno, "Sair e apagar deste aparelho"): nada do aluno fica, nem a fila por enviar. Rejeita quando não
   * consegue apagar, e aí a sessão continua aberta.
   */
  sair: (opcoes?: { apagar?: boolean }) => Promise<void>;
  /**
   * Limpezas extras ao sair (ex.: dados offline do aluno). Recebem o motivo: `sair` apaga tudo; `recusada` (servidor
   * derrubou a sessão) apaga o que é dado sensível e preserva a fila de envio. Devolve a função que remove o registro.
   * `dadosDoAluno`: a limpeza do `AlunoProvider`; sem nenhuma registrada, o próprio SessaoProvider limpa o aluno.
   */
  aoSair: (limpeza: (usuarioId: string, motivo: MotivoDoEncerramento) => Promise<void>, dadosDoAluno?: boolean) => () => void;
}

/** Mesma chave persistida por `TelaSobreEDiagnostico` para o modo computador compartilhado no desktop. */
const CHAVE_COMPUTADOR_COMPARTILHADO = 'overtraining:desktop:computador_compartilhado';

export async function lerComputadorCompartilhadoDesktop(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(CHAVE_COMPUTADOR_COMPARTILHADO)) === 'true';
  } catch {
    return false;
  }
}

async function resolverAmbienteDesktop(): Promise<AmbienteExecucaoDesktop> {
  try {
    const info = await invocarComandoDesktop<InfoAmbienteDesktop>('obter_info_ambiente');
    if (info?.ambiente === 'producao' || info?.ambiente === 'piloto' || info?.ambiente === 'dev') {
      return info.ambiente;
    }
  } catch {
    // Fallback seguro quando o comando de info de ambiente não está disponível.
  }
  return 'producao';
}

/**
 * Abre o SQLite isolado da conta no Overtraining Desktop e, quando validado online,
 * renova o marcador de autorização online (janela de desbloqueio offline de 8h).
 * Fora do desktop (`!ehDesktop()`), é no-op completo.
 */
async function abrirBancoDesktopParaPerfil(
  alvo: Perfil,
  opcoes: { validadoOnline: boolean },
): Promise<void> {
  if (!ehDesktop()) return;
  const conta = contaDoBanco(alvo);
  if (!conta) return;
  // Exclusão que ficou devida sai antes de abrir: depois levaria junto o que for gravado agora.
  await apagarBancosPendentes();
  try {
    const [ambiente, computadorCompartilhado] = await Promise.all([
      resolverAmbienteDesktop(),
      lerComputadorCompartilhadoDesktop(),
    ]);
    await abrirBancoContaDesktop({
      ambiente,
      ...conta,
      computadorCompartilhado,
    });
    avisarBancoMaisNovo(false);
    // O dono entrou: o que o "Sair" guardou volta a ser dele, sem prazo. A marca vazia fica, para o computador compartilhado
    // saber que este banco existe (sessão recusada depois não anota nada).
    if (!computadorCompartilhado) {
      await AsyncStorage.setItem(chaveDoBancoRetido(conta), '').catch(() => undefined);
      await esquecerFilaRetida(conta.usuarioId).catch(() => undefined);
    }
    if (opcoes.validadoOnline) {
      await registrarAutorizacaoOnlineDesktop();
    }
  } catch (erro) {
    // Falha ao abrir o banco local não impede a interface de exibir o estado da sessão.
    if ((erro as { codigo?: string } | null)?.codigo === 'BANCO_MAIS_NOVO') avisarBancoMaisNovo(true);
  }
  // Antes de a tela montar: a cópia do Início feita com outro acesso não aparece.
  await conciliarCopiaDoInicio(alvo).catch(() => undefined);
}

function contaDoBanco(perfil: Perfil | null): ContaDoBancoDesktop | null {
  const usuarioId = perfil?.usuario?.id?.trim();
  return usuarioId ? { usuarioId, consultoriaId: perfil?.marca?.id?.trim() || usuarioId } : null;
}

/** Banco que tem de sair do disco e ainda não saiu (app fechado no meio, arquivo preso). Uma chave por conta, só ids. */
const PREFIXO_BANCO_A_APAGAR = 'treinos:banco_a_apagar:';
const chaveDoBancoAApagar = (conta: ContaDoBancoDesktop) => `${PREFIXO_BANCO_A_APAGAR}${conta.consultoriaId}:${conta.usuarioId}`;
/** Banco que fica no aparelho: vazia = o dono entrou (sem prazo); com data = o "Sair" do aluno o guardou com envio pendente e, vencida, ele sai ao abrir o app. */
const PREFIXO_BANCO_RETIDO = 'treinos:banco_retido:';
const chaveDoBancoRetido = (conta: ContaDoBancoDesktop) => `${PREFIXO_BANCO_RETIDO}${conta.consultoriaId}:${conta.usuarioId}`;

/** Sem a data da fila vale a já anotada: "Sair" de novo não renova o prazo. */
async function marcarBancoRetido(conta: ContaDoBancoDesktop, desde?: string): Promise<void> {
  const chave = chaveDoBancoRetido(conta);
  const data = (desde ?? (await AsyncStorage.getItem(chave).catch(() => null))) || new Date().toISOString();
  await AsyncStorage.setItem(chave, data).catch(() => undefined);
}

/** O que há por enviar no banco aberto; nulo = nada. Sem conseguir ler (banco fechado), vale que há. */
async function filaNoBanco(usuarioId: string): Promise<{ desde?: string } | null> {
  try {
    const prefixo = prefixoDoUsuario(usuarioId);
    const chaves = await chaveValorDesktop.chaves();
    if (!CHAVES_DA_FILA_RETIDA.some((nome) => chaves.includes(`${prefixo}${nome}`))) return null;
    const marca = await chaveValorDesktop.ler(`${prefixo}filaRetida`);
    return marca ? (JSON.parse(marca) as { desde?: string }) : {};
  } catch {
    return {};
  }
}

/** A marca que leva também o foco e os alarmes (conta excluída, acesso retirado). No "Sair" eles ficam guardados. */
const COM_RELOGIO = 'relogio';

async function marcarBancoAApagar(conta: ContaDoBancoDesktop, comRelogio = false): Promise<void> {
  const chave = chaveDoBancoAApagar(conta);
  // A marca que leva tudo não vira a menor: o "Sair" pode vir depois dela.
  if (!comRelogio && (await AsyncStorage.getItem(chave).catch(() => null)) === COM_RELOGIO) return;
  await AsyncStorage.setItem(chave, comRelogio ? COM_RELOGIO : '1').catch(() => undefined);
}

/** As marcas só saem com o banco apagado; falhando, a próxima abertura tenta de novo. */
async function apagarBancoMarcado(conta: ContaDoBancoDesktop): Promise<void> {
  try {
    await apagarBancoContaDesktop(conta, (await AsyncStorage.getItem(chaveDoBancoAApagar(conta))) === COM_RELOGIO);
    await AsyncStorage.removeItem(chaveDoBancoAApagar(conta));
    await AsyncStorage.removeItem(chaveDoBancoRetido(conta));
    await esquecerFilaRetida(conta.usuarioId);
  } catch {
    // Fica marcada.
  }
}

async function apagarBancosPendentes(): Promise<void> {
  const chaves = await AsyncStorage.getAllKeys().catch(() => []);
  // Computador compartilhado: o banco que um "Sair" guardou não espera o prazo.
  const compartilhado = await lerComputadorCompartilhadoDesktop();
  for (const chave of chaves) {
    const prefixo = [PREFIXO_BANCO_A_APAGAR, PREFIXO_BANCO_RETIDO].find((p) => chave.startsWith(p));
    if (!prefixo) continue;
    const [consultoriaId = '', usuarioId = ''] = chave.slice(prefixo.length).split(':');
    const conta = { consultoriaId, usuarioId };
    if (prefixo === PREFIXO_BANCO_RETIDO) {
      if (!compartilhado) {
        const desde = await AsyncStorage.getItem(chave).catch(() => null);
        if (!desde || !filaRetidaVenceu(desde, new Date())) continue;
      }
      // Foto e vídeo da fila ficam fora do banco e saem com ela.
      await apagarTodasAsMidiasLocais(usuarioId).catch(() => undefined);
      await marcarBancoAApagar(conta);
      // Recusado pelo Rust (outra conta aberta), fica só a marca "a apagar": repetir a da mídia limparia a memória da aba.
      await AsyncStorage.removeItem(chave).catch(() => undefined);
    }
    await apagarBancoMarcado(conta);
  }
}

/**
 * Cópia sem uso há 90 dias (`dominio/copiaSemUso`) sai, se nada esperar envio. Só os bancos sem prazo (marca vazia): os com
 * data seguem `apagarBancosPendentes`. "Uso" é a última autorização online gravada no próprio banco.
 */
async function apagarCopiasSemUso(): Promise<void> {
  let agoraServidor: number | null = null;
  for (const chave of await AsyncStorage.getAllKeys()) {
    if (!chave.startsWith(PREFIXO_BANCO_RETIDO) || (await AsyncStorage.getItem(chave))) continue;
    const [consultoriaId = '', usuarioId = ''] = chave.slice(PREFIXO_BANCO_RETIDO.length).split(':');
    const conta = { consultoriaId, usuarioId };
    try {
      const banco = await situacaoDoBancoDesktop(conta);
      if (!banco) continue;
      const sinais = {
        ultimoUso: banco.ultimaAutorizacaoOnlineUtc === null ? null : banco.ultimaAutorizacaoOnlineUtc * 1000,
        agoraPc: Date.now(),
        esperandoEnvio: banco.porEnviar > 0,
      };
      // O servidor só é consultado quando o relógio do PC já diz que venceu.
      if (!copiaSemUsoDeveSair({ ...sinais, agoraServidor: sinais.agoraPc })) continue;
      agoraServidor ??= await horaDoServidorDesktop();
      if (!copiaSemUsoDeveSair({ ...sinais, agoraServidor }) || !(await apagarBancoSemPendenciaDesktop(conta))) continue;
      await AsyncStorage.removeItem(chave);
      await esquecerFilaRetida(usuarioId);
    } catch {
      // Sem conseguir ler ou apagar, a cópia fica; a próxima abertura tenta de novo.
    }
  }
}

/**
 * Fecha o banco SQLite da conta no desktop; com `apagar`, remove arquivos e chave do cofre pelo id da conta (o banco pode
 * não estar aberto: abertura do app, ou outra janela já o fechou). Fora do desktop (`!ehDesktop()`), é no-op completo.
 */
async function encerrarBancoDesktop(conta: ContaDoBancoDesktop | null, apagar: boolean, comRelogio = false): Promise<void> {
  if (!ehDesktop()) return;
  if (apagar && conta) {
    await marcarBancoAApagar(conta, comRelogio);
    await apagarBancoMarcado(conta);
    return;
  }
  await fecharBancoContaDesktop(false).catch(() => undefined);
}

/**
 * Sessão recusada ao abrir o app: o banco da conta fica guardado (fechado), mas a cópia do Início sai. Abre só para isso,
 * sem o resto de `abrirBancoDesktopParaPerfil`, que desfaria o prazo do que o "Sair" guardou.
 */
async function apagarCopiaDoInicioDaConta(conta: ContaDoBancoDesktop, fechar = true): Promise<void> {
  try {
    await abrirBancoContaDesktop({ ambiente: await resolverAmbienteDesktop(), ...conta, computadorCompartilhado: false });
    await apagarCopiaDoInicio();
  } catch {
    // Sem abrir, a cópia continua cifrada no banco da própria conta.
  } finally {
    if (fechar) await fecharBancoContaDesktop(false).catch(() => undefined);
  }
}

/** Grava o perfil para abrir offline; a sessão de suporte da Central nunca fica no aparelho (sem renovação, morre ao recarregar). */
function salvarPerfil(perfil: Perfil): Promise<void> {
  if (perfil.suporte) return Promise.resolve();
  return AsyncStorage.setItem(CHAVE_PERFIL, JSON.stringify(perfil)).catch(() => undefined);
}

/** De quem é o encerramento, anotado no pedido: depois de uma recusa já não há perfil de onde ler. */
interface Alvo {
  usuarioId: string | undefined;
  papel: UsuarioResumo['papel'] | undefined;
  conta: ContaDoBancoDesktop | null;
  /** Suporte da Central: o perfil salvo no aparelho é de quem usa o navegador, não desta sessão. */
  suporte: boolean;
}
const alvoDe = (perfil: Perfil | null): Alvo => ({ usuarioId: perfil?.usuario.id, papel: perfil?.usuario.papel, conta: contaDoBanco(perfil), suporte: !!perfil?.suporte });

/** O perfil salvo (texto do AsyncStorage) com o dono; nulo se não há ou está ilegível. */
function perfilComDono(salvo: string | null): Perfil | null {
  if (!salvo) return null;
  try {
    const perfil = JSON.parse(salvo) as Perfil;
    return perfil.usuario?.id ? perfil : null;
  } catch {
    return null;
  }
}
const Contexto = createContext<ValorSessao | null>(null);

/** Aluno com o push ligado na plataforma e o aviso ligado neste aparelho: só ele fala com o Expo (registrar, apagar). */
async function comAvisoNoCelular(perfil: Perfil | null): Promise<boolean> {
  return perfil?.usuario.papel === 'ALUNO' && perfil.pushHabilitado === true && (await avisoNoCelularLigado(perfil.usuario.id));
}

/** Treinador que registra o token do push da equipe (C7): a mesma regra do `SincronizarPushDoTreinador`. */
function treinadorRecebePush(perfil: Perfil | null): boolean {
  return perfil?.usuario.papel === 'TREINADOR' && recebePushDaEquipe({
    os: Platform.OS, pushHabilitado: perfil.pushHabilitado === true, regrasAtencaoHabilitada: perfil.regrasAtencaoHabilitada === true,
    podeVer: conferirPermissao(perfil.permissoes, 'ATUALIZACAO_LER') && conferirPermissao(perfil.permissoes, 'ALUNO_SENSIVEL_LER'),
    atendeInteressados: conferirPermissao(perfil.permissoes, 'INSCRICAO_LER'),
  });
}

/**
 * A API apaga os tokens de push do usuário ao trocar ou criar a senha: quem tem o aviso ligado registra o deste aparelho de
 * novo. O do treinador também (C7), só se o aparelho já deixa notificar; com a chave desligada o PUT daria 503.
 */
async function registrarPushDepoisDeMudarASenha(perfil: Perfil | null): Promise<void> {
  if (await comAvisoNoCelular(perfil)) await registrarPushDoAparelho().catch(() => undefined);
  else if (treinadorRecebePush(perfil)) await registrarPushDoTreinador().catch(() => undefined);
}

/**
 * Para APAGAR o token ("Sair") basta o aluno ter ligado o aviso neste aparelho, com ou sem a chave da plataforma: se ela foi
 * desligada depois, o token continua no servidor e o `DELETE /aluno/push-token` não depende dela.
 */
async function ligouOAvisoNesteAparelho(perfil: Perfil | null): Promise<boolean> {
  return perfil?.usuario.papel === 'ALUNO' && (await avisoNoCelularLigado(perfil.usuario.id));
}

/**
 * Na web, outra conta entrou em outra aba do mesmo navegador (o cookie de renovação é um só): esta aba já limpou a
 * sessão antiga como recusada e recarrega para abrir com a conta que está no navegador, em vez de mostrar 403.
 */
function recarregarSeTrocouDeConta() {
  if (recusadaPorTrocaDeUsuario() && Platform.OS === 'web' && typeof window !== 'undefined') {
    window.location.reload();
  }
}

export function SessaoProvider({ children }: { children: ReactNode }) {
  const hoje = useHojeEmBrasilia();
  const [situacao, setSituacao] = useState<Situacao>('carregando');
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [prazoTeste, setPrazoTeste] = useState<ValorSessao['prazoTeste']>(null);
  const [offline, setOffline] = useState(false);
  const limpezas = useRef(new Set<(usuarioId: string, motivo: MotivoDoEncerramento) => Promise<void>>());
  const limpezasDoAluno = useRef(new Set<(usuarioId: string, motivo: MotivoDoEncerramento) => Promise<void>>());
  const perfilAtual = useRef<Perfil | null>(null);

  useEffect(() => {
    perfilAtual.current = perfil;
  }, [perfil]);

  // Perfil de novo do servidor durante o uso (treinador e aluno). Antes só o treinador recarregava, e para o aluno as chaves
  // do `/eu` (plano, pagamentos, ciclo, "Concluir treino") só mudavam ao reabrir o app. Sem mudança, nada é regravado nem
  // redesenhado; a resposta de outra pessoa (troca de conta noutra aba) é ignorada.
  const recarregarPerfil=useCallback(async()=>{
    const atual=perfilAtual.current;if(!atual) return;
    const eu=await rotas.eu();
    const agora=perfilAtual.current;
    if(agora !== atual || agora.usuario.id!==eu.usuario.id) return;
    if (ehDesktop()) {
      void registrarAutorizacaoOnlineDesktop().catch(() => undefined);
    }
    setPrazoTeste(ancorarPrazoTeste(eu.prazoTeste));
    const novo=perfilAtualizado(agora,perfilDoEu(eu));
    if(!novo) return;
    perfilAtual.current=novo;
    // Sem `await`: um encerramento no meio não pode ser desfeito pelo `setPerfil`.
    void conciliarCopiaDoInicio(novo).catch(() => undefined);
    setPerfil(novo);
    await salvarPerfil(novo);
  },[]);
  // Busca automática: app de volta à tela ou internet de volta, no máximo uma a cada 5 min (efeito mais abaixo).
  // Criada na primeira chamada (fora do render: a recarga lê a ref do perfil).
  const recargaRef=useRef<ReturnType<typeof criarRecargaDoPerfil>|null>(null);
  const recarga=useCallback(()=>(recargaRef.current??=criarRecargaDoPerfil(recarregarPerfil)),[recarregarPerfil]);

  const abrir = useCallback(async (resposta: LoginResponse) => {
    await guardarSessao(resposta);
    const eu = await rotas.eu();
    if (perfilAtual.current && perfilAtual.current.usuario.id !== eu.usuario.id) {
      cacheImagensDesktop.limparTudo();
    }
    const novo: Perfil = perfilDoEu(eu);
    // Outra conta entrando por cima: a cópia do Início da anterior sai enquanto o banco dela ainda é o aberto.
    const anterior = contaDoBanco(perfilAtual.current);
    const proxima = contaDoBanco(novo);
    if (anterior && (anterior.usuarioId !== proxima?.usuarioId || anterior.consultoriaId !== proxima.consultoriaId)) {
      await apagarCopiaDoInicio().catch(() => undefined);
    }
    setPrazoTeste(ancorarPrazoTeste(eu.prazoTeste));
    perfilAtual.current=novo;
    recarga().marcar();
    definirUsuarioDaSessao(eu.usuario.id);
    definirSessaoSemRenovacao(!!eu.suporte);
    await abrirBancoDesktopParaPerfil(novo, { validadoOnline: true });
    setPerfil(novo);
    setOffline(false);
    setSituacao('autenticado');
    await salvarPerfil(novo);
    // Filas retidas de sessões recusadas: apaga as que passaram do prazo (de qualquer usuário; nunca envia nada).
    void varrerFilasRetidas({ exceto: eu.usuario.id }).catch(() => undefined);
  }, [recarga]);

  /** Resposta do login ou do código: a escolha volta para a tela sem abrir nada; a sessão abre. */
  const abrirOuEscolher = useCallback(async (resposta: RespostaDeEntrada): Promise<EscolhaDeConta | null> => {
    if ('escolha' in resposta) return resposta.escolha;
    await abrir(resposta);
    return null;
  }, [abrir]);

  // Um encerramento por vez: "Sair" e o servidor recusando a sessão (várias requisições podem avisar juntas) dividem
  // a mesma execução. O id vem da ref na hora da chamada, não de uma cópia do registro do callback. Se a sessão já
  // está sendo encerrada como `recusada` e a pessoa pede "Sair", este segundo pedido roda depois (no desktop o "Sair" faz
  // mais que a recusa; a fila guardada fica).
  const encerrando = useRef<{ motivo: MotivoDoEncerramento; alvo: Alvo; execucao: Promise<void> } | null>(null);
  const iniciarEncerramento = useCallback((motivo: MotivoDoEncerramento, pedido: MotivoDoEncerramento, alvo: Alvo, apagarBanco: boolean): Promise<void> => {
    const execucao = (async () => {
      const { usuarioId, papel, conta } = alvo;
      // Na web o cookie de renovação é um só por navegador: a retirada pode ser da conta que entrou em outra aba (o perfil
      // salvo é o dela), e aí a fila desta fica.
      const deOutraAba = motivo === 'excluida' && pedido !== 'excluida' && Platform.OS === 'web' && !ehDesktop()
        && perfilComDono(await AsyncStorage.getItem(CHAVE_PERFIL).catch(() => null))?.usuario.id !== usuarioId;
      const efetivo = deOutraAba ? pedido : motivo;
      // `AlunoProvider` fora da árvore (acesso pausado, termos por aceitar): ninguém registrou a limpeza nem avisou da fila não
      // enviada, então sai tudo menos ela, como na sessão recusada.
      const alunoSemProvedor = papel === 'ALUNO' && limpezasDoAluno.current.size === 0;
      const retirado = !deOutraAba && fimDefinitivoDaSessao() === 'retirado';
      const compartilhado = ehDesktop() && (await lerComputadorCompartilhadoDesktop());
      // Desktop: sessão recusada só pede novo login e não apara os dados do aluno: a fila e os rascunhos ficam no banco
      // cifrado; fotos e vídeos ficam no IndexedDB, fora dele.
      const guardar = ehDesktop() && efetivo === 'recusada' && !compartilhado;
      // O "Sair" do aluno preserva a fila (abaixo), que no desktop mora no banco; no computador compartilhado não.
      let apagar = apagarBanco || retirado || (efetivo === 'sair' && (papel !== 'ALUNO' || (compartilhado && !alunoSemProvedor)));
      const retem = ehDesktop() && !apagar && !compartilhado && efetivo === 'sair';
      // Marcado antes de a credencial sair: se o app fechar no meio, a próxima abertura termina.
      if (ehDesktop() && apagar && conta) await marcarBancoAApagar(conta, apagarBanco || retirado);
      if (retem && conta) await marcarBancoRetido(conta);
      try {
        await apagarDadosDaSessaoLocal({
          usuarioId,
          motivo: efetivo,
          limparSessaoLocal,
          // O salvo pode ser de outra pessoa (suporte da Central, ou quem entrou em outra aba): removê-lo derrubaria a aba dela.
          removerPerfilSalvo: async () => {
            if (alvo.suporte) return;
            const dono = perfilComDono(await AsyncStorage.getItem(CHAVE_PERFIL).catch(() => null))?.usuario.id;
            if (!dono || dono === usuarioId) await AsyncStorage.removeItem(CHAVE_PERFIL);
          },
          limpezas: guardar ? [...limpezas.current].filter((limpeza) => !limpezasDoAluno.current.has(limpeza)) : limpezas.current,
        });
        // As limpezas do aluno não rodam ao guardar o banco, mas o rascunho do campeonato sai em toda saída da conta.
        if (guardar && papel === 'ALUNO' && usuarioId) await apagarRascunhosDeTentativa(usuarioId).catch(() => undefined);
        // Computador compartilhado: foto e vídeo do treino não sobram no disco, qualquer que seja o motivo.
        if (compartilhado && papel === 'ALUNO' && usuarioId) await apagarTodasAsMidiasLocais(usuarioId).catch(() => undefined);
        if (alunoSemProvedor && usuarioId && !guardar) await limparDadosDoAluno(usuarioId, retirado || efetivo === 'excluida' ? 'excluida' : 'recusada').catch(() => undefined);
        // Na tela de bloqueio o `LembretesDoTreinador`, que registra esta limpeza, não está montado.
        if (papel === 'TREINADOR' && usuarioId) await encerrarLembretesDeCompromisso(usuarioId).catch(() => undefined);
        // PDFs e exportação LGPD gravados para o compartilhar: nada de dado de aluno sobrando no cache.
        try { apagarArquivosTemporarios(); } catch { /* sem a pasta, nada a apagar */ }
      } finally {
        // Depois das limpezas e com o banco ainda aberto: sem nada a enviar, ele sai na hora.
        if (retem && conta) {
          const sobrou = await filaNoBanco(conta.usuarioId);
          if (sobrou) await marcarBancoRetido(conta, sobrou.desde);
          else apagar = true;
        }
        // Banco que fica (sessão recusada, "Sair" com fila): a cópia do Início não fica com ele.
        if (!apagar) await apagarCopiaDoInicio().catch(() => undefined);
        await encerrarBancoDesktop(conta, apagar, apagarBanco || retirado);
        // Mesmo se apagar falhar, a pessoa sai: manter a tela aberta com a sessão morta é pior.
        limparLogosEmMemoria();
        esquecerFeedbacks();
        cacheImagensDesktop.limparTudo();
        definirUsuarioDaSessao(null);
        perfilAtual.current = null;
        setPerfil(null);
        setPrazoTeste(null);
        setOffline(false);
        setSituacao('anonimo');
      }
    })().finally(() => {
      encerrando.current = null;
    });
    encerrando.current = { motivo, alvo, execucao };
    return execucao;
  }, []);
  const encerrarLocal = useCallback(
    (pedido: MotivoDoEncerramento, apagarBanco = false, alvo?: Alvo): Promise<void> => {
      // Desktop: "Sair" em outra janela vale como "Sair" nesta. Acesso retirado pela API não deixa nada, em qualquer plataforma.
      const fim = fimDefinitivoDaSessao();
      const motivo = pedido === 'excluida' || fim === 'retirado' ? 'excluida' : fim ? 'sair' : pedido;
      const andamento = encerrando.current;
      if (!andamento) return iniciarEncerramento(motivo, pedido, alvo ?? alvoDe(perfilAtual.current), apagarBanco);
      if ((motivo === 'sair' && andamento.motivo === 'recusada') || (motivo === 'excluida' && andamento.motivo !== 'excluida')) {
        return andamento.execucao.then(() => iniciarEncerramento(motivo, pedido, alvo ?? andamento.alvo, apagarBanco));
      }
      return andamento.execucao;
    },
    [iniciarEncerramento],
  );

  useEffect(() => {
    let ativo = true;
    void AsyncStorage.getItem(CHAVE_PERFIL).catch(() => null)
      .then((salvo) => varrerFilasRetidas({ dono: perfilComDono(salvo)?.usuario.id }))
      .catch(() => undefined);
    aoEncerrar(() => {
      // O refresh foi recusado (401/403) no meio do uso: sessão encerrada no servidor, sem a pessoa ter pedido. Apaga os
      // dados do aparelho como no "Sair", mas guarda os registros de treino ainda não enviados. Erro de rede ou 5xx
      // não chega aqui (o cliente só avisa quando o servidor recusa).
      // Desktop sem perfil: a abertura do app (abaixo) cuida da própria recusa, com o perfil salvo ainda no lugar.
      if (ehDesktop() && !perfilAtual.current) return;
      void encerrarLocal('recusada').then(recarregarSeTrocouDeConta, () => undefined);
    });
    (async () => {
      try {
        if (ehDesktop()) await apagarBancosPendentes();
        const sessao = await renovarSessao();
        if (!ativo) return;
        if (sessao) {
          await abrir(sessao);
        } else {
          // O servidor recusou a sessão guardada (ou ela já não existia). Com um perfil salvo, é sessão derrubada na
          // ausência: do aluno, apaga o que é dado sensível e guarda só a fila de registros não enviados; do treinador,
          // cancela os lembretes de compromisso agendados no aparelho.
          const salvo = await AsyncStorage.getItem(CHAVE_PERFIL).catch(() => null);
          const anterior = perfilComDono(salvo);
          const dono = anterior?.usuario;
          const retirado = fimDefinitivoDaSessao() === 'retirado';
          // Antes de o perfil salvo sair: é dele que vem a conta.
          if (retirado) await encerrarBancoDesktop(contaDoBanco(anterior), true, true);
          const compartilhado = ehDesktop() && (await lerComputadorCompartilhadoDesktop());
          const guardar = ehDesktop() && !retirado && !compartilhado;
          const contaAnterior = contaDoBanco(anterior);
          if (guardar && contaAnterior && dono?.papel === 'TREINADOR') await apagarCopiaDoInicioDaConta(contaAnterior);
          // Só depois da cópia: com o app fechado no meio, a próxima abertura ainda sabe de que conta apagar.
          await AsyncStorage.removeItem(CHAVE_PERFIL).catch(() => undefined);
          if (compartilhado && dono?.papel === 'ALUNO') await apagarTodasAsMidiasLocais(dono.id).catch(() => undefined);
          if (dono?.papel === 'ALUNO' && guardar) await apagarRascunhosDeTentativa(dono.id).catch(() => undefined);
          if (dono?.papel === 'ALUNO' && !guardar) await limparDadosDoAluno(dono.id, retirado ? 'excluida' : 'recusada').catch(() => undefined);
          else if (dono?.papel === 'TREINADOR') await encerrarLembretesDeCompromisso(dono.id).catch(() => undefined);
          if (ehDesktop() && salvo) cacheImagensDesktop.limparTudo();
          if (!ativo) return;
          setSituacao('anonimo');
        }
      } catch (erro) {
        if (!ativo) return;
        const salvo = await AsyncStorage.getItem(CHAVE_PERFIL).catch(() => null);
        if (erro instanceof ErroApi && erro.semConexao && salvo) {
          const offlinePerfil = JSON.parse(salvo) as Perfil;
          definirUsuarioDaSessao(offlinePerfil.usuario?.id ?? null);
          await abrirBancoDesktopParaPerfil(offlinePerfil, { validadoOnline: false });
          if (ehDesktop()) {
            const resultadoDesbloqueio = await verificarDesbloqueioOfflineDesktop().catch(() => ({
              permitido: false,
            }));
            if (!ativo) return;
            if (!resultadoDesbloqueio.permitido) {
              await apagarCopiaDoInicio().catch(() => undefined);
              await fecharBancoContaDesktop(false).catch(() => undefined);
              definirUsuarioDaSessao(null);
              perfilAtual.current = null;
              setPerfil(null);
              setOffline(false);
              setSituacao('anonimo');
              return;
            }
          }
          if (!ativo) return;
          setPerfil(offlinePerfil);
          setOffline(true);
          setSituacao('autenticado');
        } else {
          // A renovação deu certo e o `/eu` falhou: no Entrar pode vir outra conta, e o Rust só abre o banco desta enquanto a
          // sessão é dela.
          const anterior = perfilComDono(salvo);
          const conta = contaDoBanco(anterior);
          if (ehDesktop() && conta && anterior?.usuario.papel === 'TREINADOR' && !(await lerComputadorCompartilhadoDesktop())) {
            // Sem fechar: o banco é um só para todas as janelas, e outra pode estar escrevendo nele com esta sessão.
            await apagarCopiaDoInicioDaConta(conta, false);
            if (!ativo) return;
          }
          setSituacao('anonimo');
        }
      }
    })()
      // Depois de a abertura decidir a sessão, sem segurar a tela: a conta que entrou já está aberta e o Rust a recusa.
      .then(async () => { if (ehDesktop()) await apagarCopiasSemUso(); })
      .catch(() => undefined);
    return () => {
      ativo = false;
      aoEncerrar(null);
    };
  }, [abrir, encerrarLocal]);

  // Web: outra aba saiu (o perfil salvo sumiu). Esta também encerra, senão seguiria regravando plano e dieta.
  useEffect(() => {
    if (Platform.OS !== 'web' || ehDesktop() || typeof window === 'undefined' || !window.addEventListener) return;
    const saiuEmOutraAba = (evento: StorageEvent) => {
      const aberto = perfilAtual.current;
      if (evento.key !== CHAVE_PERFIL || evento.newValue !== null || !aberto || aberto.suporte) return;
      // A varredura tira da lista de filas retidas quem ficou sem nada.
      void encerrarLocal('recusada').then(() => varrerFilasRetidas()).then(recarregarSeTrocouDeConta, () => undefined);
    };
    window.addEventListener('storage', saiuEmOutraAba);
    return () => window.removeEventListener('storage', saiuEmOutraAba);
  }, [encerrarLocal]);

  // Aberta sem internet: tenta renovar quando a rede volta (e a cada 30 s). Recusada no servidor, é sessão derrubada:
  // volta para "Entrar" e o aparelho guarda só a fila de registros (o mesmo aluno, ao entrar de novo, envia o que ficou).
  useEffect(() => {
    if (!offline) return;
    let ativo = true;
    // Uma tentativa por vez: a volta da rede pode avisar duas vezes, e cada aviso abriria a sessão de novo.
    let tentando = false;
    const tentar = () => {
      // No meio do "Sair" não se renova: a resposta regravaria o perfil que acabou de ser apagado.
      if (tentando || encerrando.current) return;
      tentando = true;
      renovarSessao()
        .then(async (sessao) => {
          if (!ativo) return;
          if (sessao) await abrir(sessao);
          // Recusada no servidor: o mesmo que no meio do uso (dados sensíveis saem, a fila de envio fica).
          else await encerrarLocal('recusada').then(recarregarSeTrocouDeConta);
        })
        .catch(() => undefined)
        .finally(() => { tentando = false; });
    };
    const cancelarRede = NetInfo.addEventListener((estado) => {
      if (estado.isConnected) tentar();
    });
    const relogio = setInterval(tentar, 30_000);
    return () => {
      ativo = false;
      cancelarRede();
      clearInterval(relogio);
    };
  }, [offline, abrir, encerrarLocal]);

  // Sessão aberta com o servidor: o perfil é buscado de novo quando o app volta à tela (no celular, ao sair do segundo
  // plano; na web, ao voltar à aba) e quando a internet volta, no máximo uma vez a cada 5 min (`criarRecargaDoPerfil`).
  // Offline, quem cuida é a renovação acima (ela abre a sessão com o `/eu` novo).
  useEffect(() => {
    if (situacao !== 'autenticado' || offline) return;
    const app = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') void recarga().talvez();
    });
    const rede = NetInfo.addEventListener((estado) => {
      if (estado.isConnected) void recarga().talvez();
    });
    return () => {
      app.remove();
      rede();
    };
  }, [situacao, offline, recarga]);
  // Troca de tela (layout do treinador): estável enquanto a sessão não muda de situação, para o efeito do layout depender só do caminho.
  const relerAoTrocarDeTela = useCallback(() => {
    if (situacao === 'autenticado' && !offline) void recarga().aoTrocarDeTela();
  }, [situacao, offline, recarga]);
  const aceitarTermos = useCallback(async (versao: string) => {
    await rotas.aceitarTermos(versao);
    setPerfil((atual) => {
      if (!atual) return atual;
      const novo = { ...atual, termosPendentes: false };
      perfilAtual.current = novo;
      salvarPerfil(novo);
      return novo;
    });
  }, []);
  const concluirDadosCobranca = useCallback(async (dados: CorpoDadosCobranca) => {
    await rotas.atualizarDadosCobranca(dados);
    try {
      await recarregarPerfil();
    } catch {
      // Se o /eu falhar por rede logo após o 204, libera a tela localmente; o próximo /eu confirma.
      setPerfil((atual) => {
        if (!atual || atual.dadosCobrancaPendentes !== true) return atual;
        const novo = { ...atual, dadosCobrancaPendentes: false };
        perfilAtual.current = novo;
        salvarPerfil(novo);
        return novo;
      });
    }
  }, [recarregarPerfil]);
  // Estável e sem efeito com a marca igual: o AlunoProvider chama a cada painel baixado e depende dela na abertura.
  const atualizarMarca = useCallback((marca: Marca) => {
    setPerfil((atual) => {
      if (!atual || mesmaMarca(atual.marca, marca)) return atual;
      const novo = { ...atual, marca };
      perfilAtual.current = novo;
      salvarPerfil(novo);
      return novo;
    });
  }, []);
  // O servidor respondeu 503 `CICLO_INDISPONIVEL_NO_APP` (módulo desligado na plataforma) com o perfil ainda dizendo que
  // estava ligado (ligado no `/eu` de uma sessão anterior): a chave vira falsa na sessão e no perfil salvo, e os cartões
  // do ciclo somem. Sem efeito, nem regravação, se já está falsa.
  useEffect(() => {
    aoCicloDesligado(() => {
      setPerfil((atual) => {
        if (!atual || atual.cicloHabilitado !== true) return atual;
        const novo = { ...atual, cicloHabilitado: false };
        perfilAtual.current = novo;
        salvarPerfil(novo);
        return novo;
      });
    });
    return () => aoCicloDesligado(null);
  }, []);
  // O servidor respondeu 503 `RETORNO_INDISPONIVEL` ("Concluir treino" desligado na plataforma) com o perfil ainda dizendo que
  // estava ligado: a chave vira falsa na sessão e no perfil salvo. As conclusões na fila ficam como estão (LOCAL) e voltam
  // a ser enviadas quando a abertura da sessão regravar o valor do `/eu`. Sem efeito, nem regravação, se já está falsa.
  useEffect(() => {
    aoRetornoDesligado(() => {
      setPerfil((atual) => {
        if (!atual || atual.retornoHabilitado !== true) return atual;
        const novo = { ...atual, retornoHabilitado: false };
        perfilAtual.current = novo;
        salvarPerfil(novo);
        return novo;
      });
    });
    return () => aoRetornoDesligado(null);
  }, []);
  // O servidor respondeu 503 `VITRINE_INDISPONIVEL` (vitrine desligada na plataforma) com o perfil ainda dizendo que estava
  // ligada: a chave vira falsa na sessão e no perfil salvo, e o menu, o cartão do Início e a tela do aluno somem. Sem
  // efeito, nem regravação, se já está falsa.
  useEffect(() => {
    aoVitrineDesligada(() => {
      setPerfil((atual) => {
        if (!atual || atual.vitrineHabilitada !== true) return atual;
        const novo = { ...atual, vitrineHabilitada: false };
        perfilAtual.current = novo;
        salvarPerfil(novo);
        return novo;
      });
    });
    return () => aoVitrineDesligada(null);
  }, []);
  // Idem para a página pública da loja: 503 `LOJA_INDISPONIVEL` com o perfil dizendo que estava ligada.
  useEffect(() => {
    aoLojaDesligada(() => {
      setPerfil((atual) => {
        if (!atual || atual.lojaHabilitada !== true) return atual;
        const novo = { ...atual, lojaHabilitada: false };
        perfilAtual.current = novo;
        salvarPerfil(novo);
        return novo;
      });
    });
    return () => aoLojaDesligada(null);
  }, []);
  // Idem para a lista de consultorias: 503 `MARKETPLACE_INDISPONIVEL` com o perfil dizendo que estava ligada.
  useEffect(() => {
    aoMarketplaceDesligado(() => {
      setPerfil((atual) => {
        if (!atual || atual.marketplaceHabilitado !== true) return atual;
        const novo = { ...atual, marketplaceHabilitado: false };
        perfilAtual.current = novo;
        salvarPerfil(novo);
        return novo;
      });
    });
    return () => aoMarketplaceDesligado(null);
  }, []);
  // O servidor respondeu 403 `ACESSO_PAUSADO_POR_ATRASO` em uma rota do aluno: marca `acessoPausado: true` na sessão e no
  // perfil salvo sem deslogar o aluno, levando-o imediatamente à tela de regularização (também se reabrir offline).
  useEffect(() => {
    aoAcessoPausado(() => {
      setPerfil((atual) => {
        if (!atual || atual.acessoPausado === true) return atual;
        const novo = { ...atual, acessoPausado: true };
        perfilAtual.current = novo;
        salvarPerfil(novo);
        return novo;
      });
    });
    return () => aoAcessoPausado(null);
  }, []);
  // 403 `ACESSO_ENCERRADO`: o teste ou a liberação terminou com a sessão aberta.
  useEffect(() => {
    aoAcessoEncerrado(() => {
      setPerfil((atual) => {
        if (!atual || atual.acessoEncerrado === true) return atual;
        const novo = { ...atual, acessoEncerrado: true };
        perfilAtual.current = novo;
        salvarPerfil(novo);
        return novo;
      });
    });
    return () => aoAcessoEncerrado(null);
  }, []);
  // 403 `CONTRATO_PENDENTE`: o prazo do contrato venceu depois do último `/eu`; marca o perfil salvo e a tela de assinar entra na hora.
  useEffect(() => {
    aoContratoPendente(() => {
      setPerfil((atual) => {
        if (!atual || atual.contratoPendenteVencido === true) return atual;
        const novo = { ...atual, contratoPendenteVencido: true };
        perfilAtual.current = novo;
        salvarPerfil(novo);
        return novo;
      });
    });
    return () => aoContratoPendente(null);
  }, []);
  // 403 `ACESSO_BLOQUEADO` do teste encerrado (ou do atraso) numa rota fora da lista: o bloqueio chegou com a sessão aberta.
  // Marca o perfil e a tela de bloqueio entra na hora; o `GET /eu` sem `bloqueio` (depois de pagar) tira a marca.
  useEffect(() => {
    aoTesteEncerrado((atraso) => {
      setPerfil((atual) => {
        const marca = atraso ? 'pagamentoAtrasado' : 'testeEncerrado';
        if (!atual || atual[marca] === true) return atual;
        const novo = { ...atual, [marca]: true };
        perfilAtual.current = novo;
        salvarPerfil(novo);
        return novo;
      });
    });
    return () => aoTesteEncerrado(null);
  }, []);
  const valor = useMemo<ValorSessao>(
    () => ({
      termosPendentes: perfil?.termosPendentes ?? false,
      aceitarTermos,
      perfilEquipe:perfil?.perfil??null,
      soAlunosProprios:perfil?.perfil?.soAlunosProprios===true,
      aceitarConviteEquipe:async(codigo,senha,codigoEmail)=>abrir(await rotas.aceitarConviteEquipe(codigo,senha,codigoEmail)),
      pode:(codigo)=>podeNaSessao(perfil,codigo),
      temFuncionalidade:(codigo)=>conferirFuncionalidade(perfil?.funcionalidadesDoPlano,codigo),
      funcionalidadesDoPlano:perfil?.funcionalidadesDoPlano,
      pagamentosHabilitados:perfil?.pagamentosHabilitados===true,
      recebimentoOnlineHabilitado:perfil?.pagamentosHabilitados===true&&perfil?.recebimentoOnlineHabilitado===true,
      overtrainingPayHabilitado:perfil?.pagamentosHabilitados===true&&perfil?.overtrainingPayHabilitado===true,
      kiwifyHabilitada:perfil?.pagamentosHabilitados===true&&perfil?.kiwifyHabilitada===true,
      pagarNoIos:perfil?.pagarNoIos===true,
      pagarNoAndroid:perfil?.pagarNoAndroid===true,
      cicloHabilitado:perfil?.cicloHabilitado===true,
      cicloPeloSexo:perfil?.cicloPeloSexo!==false,
      femininoNoCadastro:perfil?.cicloPeloSexo===true,
      retornoHabilitado:perfil?.retornoHabilitado===true,
      vitrineHabilitada:perfil?.vitrineHabilitada===true,
      lojaHabilitada:perfil?.lojaHabilitada===true,
      marketplaceHabilitado:perfil?.marketplaceHabilitado===true,
      pushHabilitado:perfil?.pushHabilitado===true,
      unidadeDeCargaHabilitada:perfil?.unidadeDeCargaHabilitada===true,
      migracaoAssistidaHabilitada:perfil?.migracaoAssistidaHabilitada===true,
      whatsappHabilitado:perfil?.whatsappHabilitado===true,
      whatsappConversasHabilitado:perfil?.whatsappConversasHabilitado===true,
      googleAgendaHabilitado:perfil?.googleAgendaHabilitado===true,
      emailDominioProprioHabilitado:perfil?.emailDominioProprioHabilitado===true,
      contratosHabilitados:perfil?.contratosHabilitados===true,
      regrasAtencaoHabilitada:perfil?.regrasAtencaoHabilitada===true,
      agenteHabilitado:perfil?.agenteHabilitado===true,
      cardioIntervaladoHabilitado:perfil?.cardioIntervaladoHabilitado===true,
      importacaoPorImagemHabilitada:perfil?.importacaoPorImagemHabilitada===true,
      emTeste:perfil?.emTeste===true,
      prazoTeste,
      dadosCobrancaPendentes:perfil?.dadosCobrancaPendentes===true,
      concluirDadosCobranca,
      whatsappDaConsultoria:perfil?.whatsappDaConsultoria??null,
      emailDaConsultoria: perfil?.emailDaConsultoria ?? null,
      redesSociaisDaConsultoria:perfil?.redesSociaisDaConsultoria??null,
      totaisContam:perfil?.totaisContam??null,
      alunoTrocaLivre:perfil?.alunoTrocaLivre!==false,
      alunosAnotamAquecimento:perfil?.alunosAnotamAquecimento===true,
      modoDoEditorDaConta:perfil?.modoDoEditor??null,
      acessoPausado:perfil?.acessoPausado===true,
      // Pelo dia de Brasília também sem internet: o prazo salvo no aparelho fecha no dia certo.
      acessoEncerrado:perfil?.acessoEncerrado===true||prazoVenceu(perfil?.acessoAte,hoje)?perfil?.acessoOrigem??'LIBERACAO':null,
      contratoPendenteVencido:perfil?.contratosHabilitados===true&&perfil?.contratoPendenteVencido===true,
      testeEncerrado:perfil?.testeEncerrado===true,
      testeJaUsado:perfil?.testeEncerrado===true&&perfil?.testeJaUsado===true,
      pagamentoAtrasado:perfil?.pagamentoAtrasado===true,
      recarregarPerfil,
      relerAoTrocarDeTela,
      situacao,
      usuario: perfil?.usuario ?? null,
      marca: perfil?.marca ?? null,
      offline,
      entrar: async (email, senha, codigoMfa, turnstileToken, novaSenha) =>
        abrirOuEscolher(await rotas.entrar(email.trim(), senha, codigoMfa, turnstileToken, novaSenha)),
      escolherConta: async (token, usuarioId, codigoMfa, novaSenha) =>
        abrir(await rotas.escolherConta(token, usuarioId, codigoMfa, novaSenha)),
      confirmarCadastroTreinador: async (codigo, senha, aceitouTermos, versaoTermos) =>
        abrir(await rotas.confirmarCadastroTreinador({ codigo, senha, aceitouTermos, versaoTermos })),
      aceitarConvite: async (codigo, email, senha) => abrir(await rotas.aceitarConvite(codigo, email.trim(), senha)),
      entrarComCodigo: async (email, codigo) => abrirOuEscolher(await rotas.entrarComCodigo({ email, codigo })),
      trocarSenha: async (atual, nova) => {
        await abrir(await rotas.trocarSenha(atual, nova));
        await registrarPushDepoisDeMudarASenha(perfilAtual.current);
      },
      criarSenha: async (codigo, senhaNova) => {
        await abrir(await rotas.criarSenhaComCodigo({ codigo, senhaNova }));
        await registrarPushDepoisDeMudarASenha(perfilAtual.current);
      },
      ativarMfa: async (senha, codigo) => {
        const ativacao = await rotas.mfaAtivar(senha, codigo);
        await abrir(ativacao.sessao);
        return ativacao.codigosDeRecuperacao;
      },
      desativarMfa: async (senha, codigo) => abrir(await rotas.mfaDesativar(senha, codigo)),
      excluirConta: async (credencial, confirmacao) => {
        // Anotado antes: a sessão recusada pode chegar antes da resposta.
        const alvo = alvoDe(perfilAtual.current);
        await rotas.excluirMinhaConta(credencial, confirmacao);
        // Como no "Sair": com a sessão já encerrada pela recusa, a credencial pode ser de quem entrou depois. Sai só o que é
        // de quem excluiu (no desktop o banco fica marcado e sai quando o Rust deixar).
        if (!encerrando.current && perfilAtual.current?.usuario.id !== alvo.usuarioId) {
          if (alvo.usuarioId) await limparDadosDoAluno(alvo.usuarioId, 'excluida').catch(() => undefined);
          if (ehDesktop() && alvo.conta) {
            await marcarBancoAApagar(alvo.conta, true);
            await apagarBancosPendentes();
          }
          return;
        }
        await encerrarLocal('excluida', true, alvo);
      },
      atualizarMarca,
      suporte: perfil?.suporte ?? null,
      entrarComoSuporte: async (codigo) => abrir(await rotas.trocarCodigoDeSuporte(codigo)),
      sair: async (opcoes) => {
        // Suporte da Central: encerra a sessão dele no servidor; nunca chama o `/auth/logout`, que na web levaria o cookie de
        // renovação de quem usa o navegador. Sem conexão, o token morre sozinho em 30 min.
        if (perfilAtual.current?.suporte) {
          // Uma nova tentativa se o POST falhar (sem ela a auditoria fica sem a saída); o token sai da memória de qualquer forma.
          await rotas.sairDoSuporte().catch(() => rotas.sairDoSuporte()).catch(() => undefined);
          await encerrarLocal('sair');
          return;
        }
        // Desktop: a exclusão fica marcada antes de qualquer chamada, e antes de a credencial sair (`sairDaApi`). O aluno
        // preserva o banco, menos no computador compartilhado com o `AlunoProvider` (mesma regra do encerramento).
        const alvo = alvoDe(perfilAtual.current);
        // Lido antes: "Sair e apagar" leva junto a chave do aviso ligado.
        const comAviso = await ligouOAvisoNesteAparelho(perfilAtual.current);
        // "Sair e apagar deste aparelho": apaga com a sessão ainda aberta. Falhou, lança, e a pessoa não sai achando que apagou.
        const apagar = opcoes?.apagar === true && alvo.papel === 'ALUNO' && !!alvo.usuarioId;
        if (apagar) {
          try {
            await apagarArquivosDoAluno(alvo.usuarioId!);
            try {
              for (const limpar of [...limpezasDoAluno.current]) await limpar(alvo.usuarioId!, 'excluida');
            } catch (erro) {
              // A pessoa continua na conta: sem isto a próxima foto ficaria só na memória e sumiria calada.
              await conciliarMidiasLocais(alvo.usuarioId!, async () => []).catch(() => undefined);
              throw erro;
            }
          } catch (erro) {
            reabilitarRascunhos(alvo.usuarioId!);
            throw erro;
          }
        }
        const compartilhado = ehDesktop() && (await lerComputadorCompartilhadoDesktop());
        const preservaAFila = !apagar && alvo.papel === 'ALUNO' && (limpezasDoAluno.current.size === 0 || !compartilhado);
        if (ehDesktop() && alvo.conta && !preservaAFila) await marcarBancoAApagar(alvo.conta);
        else if (ehDesktop() && alvo.conta && !compartilhado) await marcarBancoRetido(alvo.conta);
        // Aluno que ligou o aviso neste aparelho: apaga o token dele na API enquanto a sessão ainda vale, mesmo com a chave
        // da plataforma desligada depois. Quem não ligou nem toca no Expo. Falha ou demora não bloqueiam a saída (o token sem
        // uso vence sozinho no servidor em 30 dias).
        if (comAviso) await removerPushDoAparelho().catch(() => undefined);
        // Treinador: só o token deste aparelho (`DELETE /eu/push-token` com corpo), com ou sem a chave ligada, sem bloquear.
        else if (perfilAtual.current?.usuario.papel === 'TREINADOR') await removerPushDoTreinadorAoSair().catch(() => undefined);
        // Aluno no meio do treino: o fim do "Treinando agora" vai enquanto a sessão ainda vale.
        await encerrarSinalAberto();
        try {
          await rotas.sairDaApi(await lerRefresh());
        } catch {
          // Sem conexão: a sessão local é apagada mesmo assim; o refresh expira no servidor.
        }
        // A recusa pode ter encerrado esta sessão com a saída no ar, e outra conta já ter entrado: o banco aberto é o dela. As
        // marcas anotadas acima bastam.
        if (!encerrando.current && perfilAtual.current?.usuario.id !== alvo.usuarioId) {
          // A recusa já terminou e guardou a fila: quem pediu para apagar não a deixa para trás.
          if (apagar) await limparDadosDoAluno(alvo.usuarioId!, 'excluida').catch(() => undefined);
          if (ehDesktop()) await apagarBancosPendentes();
          return;
        }
        await encerrarLocal(apagar ? 'excluida' : 'sair', apagar, alvo);
      },
      aoSair: (limpeza, dadosDoAluno) => {
        limpezas.current.add(limpeza);
        if (dadosDoAluno) limpezasDoAluno.current.add(limpeza);
        return () => {
          limpezas.current.delete(limpeza);
          limpezasDoAluno.current.delete(limpeza);
        };
      },
    }),
    [situacao, perfil, prazoTeste, offline, abrir, abrirOuEscolher, encerrarLocal,recarregarPerfil,relerAoTrocarDeTela,aceitarTermos,concluirDadosCobranca,atualizarMarca,hoje],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSessao(): ValorSessao {
  const valor = useContext(Contexto);
  if (!valor) {
    throw new Error('useSessao fora do SessaoProvider');
  }
  return valor;
}
