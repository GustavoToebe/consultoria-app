import Constants from 'expo-constants';
import { Platform } from 'react-native';

import {
  MENSAGEM_SEM_CONEXAO,
  ErroApi,
  cabecalhosDeCredencial,
  caminhoDaApi,
  comRenovacao,
  corpoDoErro,
  desfechoDoRefresh,
  deveRenovar,
  erroApiDaResposta,
  lerCookie as lerCookieDoTexto,
  umaPorVez,
} from '@plataforma/web';

import { ehAcessoPausado } from '../dominio/acessoPausado';
import { ehAcessoEncerrado } from '../dominio/acessoEncerrado';
import { ehContratoPendente } from '../dominio/travaDoContrato';
import { ehCicloDesligado } from '../dominio/cicloDesligado';
import { ehLojaDesligada } from '../dominio/lojaDesligada';
import { ehMarketplaceDesligado } from '../dominio/marketplaceDesligado';
import { corpoComEspera } from '../dominio/otpAluno';
import { ehVitrineDesligada } from '../dominio/vitrineDesligada';
import { ehRetornoDesligado } from '../dominio/retornoDesligado';
import { CODIGO_ACESSO_BLOQUEADO, ehAtrasoDePagamento, ehTesteEncerrado } from '../dominio/testeEncerrado';
import { ehDesktop } from '../plataforma/ambiente';
import {
  ErroPonteDesktop,
  invocarComandoDesktop,
  ouvirEventoDesktop,
} from '../plataforma/ponteDesktop';
import { versaoDoCliente } from '../plataforma/versaoDoCliente';
import { apagarRefresh, lerRefresh, salvarRefresh } from '../sessao/armazenamentoSeguro';
import { CABECALHO_DO_DONO, CODIGO_DE_OUTRA_CONTA, donoDaChamada, informarSessao } from './dono';
import {
  devoRepetir,
  entrarNaTroca,
  esperaDaTentativa,
  FAIXA_DEPOIS_MS,
  PRAZO_DA_TROCA_MS,
  temChaveDeIdempotencia,
} from './repetirNaTroca';
import type { LoginResponse } from './tipos';

export { ErroApi };

/**
 * Cliente HTTP da API.
 * - Token, cookies e XSRF só vão para a própria API (`caminhoDaApi`).
 * - Web: access token em memória, refresh no cookie HttpOnly, `credentials: 'include'` e header XSRF.
 * - Nativo: access em memória, refresh no SecureStore e no corpo, `credentials: 'omit'`.
 * - 401: um único refresh compartilhado; repete a requisição uma vez. Refresh recusado (401/403): sessão encerrada.
 * A lógica de sessão (destino, XSRF, renovação, leitura do erro) é do `@plataforma/web`; aqui ficam só o `fetch`, o
 * timeout, a plataforma, o SecureStore e o que é deste app (cookie XSRF, cabeçalho, códigos que não renovam).
 */

const DESKTOP = ehDesktop();
const WEB_NAVEGADOR = Platform.OS === 'web' && !DESKTOP;
const TIMEOUT_MS = 15000;
const COOKIE_XSRF = 'TREINOS-XSRF-TOKEN';
const EVENTO_SESSAO_ALTERADA = 'desktop://sessao-alterada';

export const API_URL = resolverApiUrl();

function resolverApiUrl(): string {
  const configurada = process.env.EXPO_PUBLIC_API_URL;
  if (configurada) {
    return configurada.replace(/\/+$/, '');
  }
  if (DESKTOP) {
    if (
      typeof window !== 'undefined' &&
      (window.location.port === '8081' || window.location.hostname === 'localhost')
    ) {
      return `${window.location.protocol}//${window.location.hostname}:8088/api`;
    }
    return 'https://overtraining.app/api';
  }
  if (WEB_NAVEGADOR) {
    // Servido pelo Caddy: mesma origem. No `expo start --web` (Metro na 8081), a API do Docker fica na 8088.
    if (typeof window !== 'undefined' && window.location.port === '8081') {
      return `${window.location.protocol}//${window.location.hostname}:8088/api`;
    }
    return '/api';
  }
  // Build ou OTA sem a variável (o `eas update` não lê o `eas.json`): a API de produção, nunca localhost.
  if (!__DEV__) return 'https://overtraining.app/api';
  // Expo Go em desenvolvimento: mesmo host do Metro, porta do Caddy.
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:8088/api`;
}

/** Base para resolver URLs relativas: a página na web; a própria API no nativo e no desktop. */
function base(): string {
  return WEB_NAVEGADOR && typeof window !== 'undefined' ? window.location.origin : API_URL;
}

export interface EventoSessaoAlteradaDesktop {
  tipo: 'encerrada' | 'renovada' | 'autenticada';
  motivo?: string;
}

interface ParteMultipartDesktop {
  nome: string;
  valorTexto?: string;
  arquivoBase64?: string;
  nomeArquivo?: string;
  tipoConteudo?: string;
}

interface RespostaApiDesktop {
  status: number;
  ok: boolean;
  contentType?: string;
  corpoJson?: unknown;
  corpoTexto?: string;
  corpoBase64?: string;
  sessaoEncerrada: boolean;
  trocaDeUsuario: boolean;
  acessoRetirado?: boolean;
  erroRedeCodigo?: string;
  erroRedeMensagem?: string;
  dataServidor?: string;
}

type RespostaRenovacaoDesktop =
  | { situacao: 'renovada'; sessao: LoginResponse }
  | { situacao: 'encerrada'; acessoRetirado?: boolean }
  | { situacao: 'troca_de_usuario' }
  | { situacao: 'sem_conexao'; codigo: string; mensagem: string };

type OuvinteDeResposta = (saiuEm: number, ok: boolean) => void;
const ouvintesDeResposta = new Set<OuvinteDeResposta>();

/**
 * Avisa cada resposta que veio da API pela rede (`saiuEm`: quando o pedido saiu; `ok`: 2xx): quem se achava sem internet
 * volta a ter, mesmo sem o aparelho avisar. Devolve como parar.
 */
export function aoResponderApi(ouvinte: OuvinteDeResposta): () => void {
  ouvintesDeResposta.add(ouvinte);
  return () => void ouvintesDeResposta.delete(ouvinte);
}

/** Não conta o que o cache do navegador pode ter respondido (`max-age`) nem a página de erro do proxy (502 ou mais, sem JSON). */
function avisarResposta(saiuEm: number, status: number, tipo: string, doCache: string) {
  if (/max-age=[1-9]/.test(doCache) || (status >= 502 && !tipo.includes('json'))) return;
  for (const ouvinte of [...ouvintesDeResposta]) ouvinte(saiuEm, status >= 200 && status < 300);
}

let accessToken: string | null = null;
let aoEncerrarSessao: (() => void) | null = null;
let aoCicloDesligadoSessao: (() => void) | null = null;
let aoRetornoDesligadoSessao: (() => void) | null = null;
let aoVitrineDesligadaSessao: (() => void) | null = null;
let aoLojaDesligadaSessao: (() => void) | null = null;
let aoMarketplaceDesligadoSessao: (() => void) | null = null;
let aoAcessoPausadoSessao: (() => void) | null = null;
let aoAcessoEncerradoSessao: (() => void) | null = null;
let aoContratoPendenteSessao: (() => void) | null = null;
let aoTesteEncerradoSessao: ((atraso: boolean) => void) | null = null;
/** O 403 `ACESSO_BLOQUEADO` da última renovação recusada (consultoria bloqueada), para a entrada dizer o porquê; some ao abrir sessão. */
let bloqueioDaRenovacao: ErroApi | null = null;
/** Quem está com a sessão aberta nesta aba; a renovação que devolve outra pessoa não é aceita. */
let usuarioEsperado: string | null = null;
informarSessao(() => usuarioEsperado);
let recusaPorTroca = false;
/** Por que a sessão acabou, quando o que está no aparelho deve sair junto (`saiu` só no desktop); some ao abrir outra. */
let fimDefinitivo: 'retirado' | 'saiu' | null = null;
/** Sessão de suporte da Central: sem refresh; o 401 encerra direto, sem tocar no cookie de renovação de quem usa o navegador. */
let semRenovacao = false;
/**
 * Sobe ao limpar a sessão local e ao trocar de usuário: o pedido que está repetindo na troca de versão confere antes de
 * cada tentativa e desiste se mudou, para nunca mandar o pedido de A com o token de B (nem o de A depois do "Sair").
 */
let geracaoDaSessao = 0;
/** Para quem guarda envio para depois: compare com a de quando o guardou. A renovação da mesma pessoa não a muda. */
export const geracaoAtualDaSessao = () => geracaoDaSessao;
let canceladorEventoDesktop: (() => void) | null = null;
let ouvinteDesktopIniciado = false;
let encerrandoVoluntariamente = false;

function iniciarOuvinteSessaoDesktop(): void {
  if (!DESKTOP || ouvinteDesktopIniciado) {
    return;
  }
  ouvinteDesktopIniciado = true;
  void ouvirEventoDesktop<EventoSessaoAlteradaDesktop>(EVENTO_SESSAO_ALTERADA, (evento) => {
    if (evento.tipo === 'encerrada') {
      accessToken = null;
      if (evento.motivo === 'troca_de_usuario') {
        recusaPorTroca = true;
      }
      if (evento.motivo === 'acesso_retirado') {
        fimDefinitivo = 'retirado';
      } else if (evento.motivo === 'sair' && !encerrandoVoluntariamente) {
        fimDefinitivo = 'saiu';
      }
      if (!encerrandoVoluntariamente) {
        aoEncerrarSessao?.();
      }
    }
  })
    .then((cancelar) => {
      canceladorEventoDesktop = cancelar;
    })
    .catch(() => {
      ouvinteDesktopIniciado = false;
    });
}

export function desconectarOuvinteSessaoDesktop(): void {
  canceladorEventoDesktop?.();
  canceladorEventoDesktop = null;
  ouvinteDesktopIniciado = false;
}

if (DESKTOP) {
  iniciarOuvinteSessaoDesktop();
}

export function definirSessaoSemRenovacao(valor: boolean) {
  semRenovacao = valor;
}

/** O SessaoProvider é avisado quando o refresh falha no meio do uso. */
export function aoEncerrar(callback: (() => void) | null) {
  aoEncerrarSessao = callback;
  if (callback && DESKTOP) {
    iniciarOuvinteSessaoDesktop();
  }
}

/**
 * O SessaoProvider é avisado quando uma rota do ciclo responde 503 `CICLO_INDISPONIVEL_NO_APP` (módulo desligado na
 * plataforma, com o perfil salvo ainda dizendo que estava ligado). O erro continua sendo lançado para quem chamou.
 */
export function aoCicloDesligado(callback: (() => void) | null) {
  aoCicloDesligadoSessao = callback;
}

/**
 * O SessaoProvider é avisado quando qualquer rota responde 503 `RETORNO_INDISPONIVEL` ("Concluir treino" desligado na
 * plataforma, com o perfil salvo ainda dizendo que estava ligado). O erro continua sendo lançado para quem chamou.
 */
export function aoRetornoDesligado(callback: (() => void) | null) {
  aoRetornoDesligadoSessao = callback;
}

/**
 * O SessaoProvider é avisado quando qualquer rota responde 503 `VITRINE_INDISPONIVEL` (vitrine desligada na plataforma,
 * com o perfil salvo ainda dizendo que estava ligada). O erro continua sendo lançado para quem chamou.
 */
export function aoVitrineDesligada(callback: (() => void) | null) {
  aoVitrineDesligadaSessao = callback;
}

/**
 * O SessaoProvider é avisado quando qualquer rota responde 503 `LOJA_INDISPONIVEL` (página pública da loja desligada na
 * plataforma, com o perfil salvo ainda dizendo que estava ligada). O erro continua sendo lançado para quem chamou.
 */
export function aoLojaDesligada(callback: (() => void) | null) {
  aoLojaDesligadaSessao = callback;
}

/**
 * O SessaoProvider é avisado quando qualquer rota responde 503 `MARKETPLACE_INDISPONIVEL` (lista de consultorias desligada na
 * plataforma, com o perfil salvo ainda dizendo que estava ligada). O erro continua sendo lançado para quem chamou.
 */
export function aoMarketplaceDesligado(callback: (() => void) | null) {
  aoMarketplaceDesligadoSessao = callback;
}

/**
 * O SessaoProvider é avisado quando uma rota do aluno responde 403 `ACESSO_PAUSADO_POR_ATRASO`. O perfil da sessão
 * passa a `acessoPausado: true` sem deslogar o aluno, e o erro continua sendo lançado para quem chamou.
 */
export function aoAcessoPausado(callback: (() => void) | null) {
  aoAcessoPausadoSessao = callback;
}

/** O SessaoProvider é avisado quando uma rota do aluno responde 403 `ACESSO_ENCERRADO` (teste ou liberação terminou). */
export function aoAcessoEncerrado(callback: (() => void) | null) {
  aoAcessoEncerradoSessao = callback;
}

/**
 * O SessaoProvider é avisado quando uma rota do aluno responde 403 `CONTRATO_PENDENTE` (contrato com o prazo vencido): o perfil
 * passa a `contratoPendenteVencido: true` e a tela de assinar aparece, sem deslogar o aluno.
 */
export function aoContratoPendente(callback: (() => void) | null) {
  aoContratoPendenteSessao = callback;
}

/**
 * O SessaoProvider é avisado quando uma rota responde 403 `ACESSO_BLOQUEADO` com o motivo `TESTE_ENCERRADO` (o teste acabou com
 * a sessão do Administrador aberta): o perfil passa a mostrar só a tela de bloqueio e a Minha conta, sem deslogar. Vale
 * também para o motivo `ATRASO_PAGAMENTO` (`atraso` verdadeiro).
 */
export function aoTesteEncerrado(callback: ((atraso: boolean) => void) | null) {
  aoTesteEncerradoSessao = callback;
}

/** O 403 `ACESSO_BLOQUEADO` que encerrou a sessão na última renovação, ou `null` (a entrada mostra a mensagem do servidor). */
export function bloqueioDaUltimaRenovacao(): ErroApi | null {
  return bloqueioDaRenovacao;
}

/** A pessoa leu o aviso e vai tentar outra conta: a entrada volta ao formulário de sempre. */
export function esquecerBloqueioDaRenovacao(): void {
  bloqueioDaRenovacao = null;
}

export async function guardarSessao(resposta: LoginResponse): Promise<void> {
  bloqueioDaRenovacao = null;
  fimDefinitivo = null;
  // Outra pessoa (ou o login depois de anônimo): o que estava repetindo não sai com este token. A renovação do mesmo usuário não mexe.
  // O dono muda junto com o token (o `SessaoProvider` só confirma depois do `/eu`).
  if (resposta.usuario?.id && resposta.usuario.id !== usuarioEsperado) {
    geracaoDaSessao += 1;
    usuarioEsperado = resposta.usuario.id;
  }
  if (DESKTOP) {
    // No desktop, tokens ficam exclusivamente sob custódia do processo Rust (memória + cofre nativo do SO).
    accessToken = null;
    if (resposta.accessToken) {
      await invocarComandoDesktop('sessao_definir_tokens', {
        entrada: {
          accessToken: resposta.accessToken,
          refreshToken: resposta.refreshToken ?? null,
          usuarioId: resposta.usuario?.id ?? null,
          consultoriaId: resposta.marca?.id ?? null,
        },
      });
    }
    return;
  }
  accessToken = resposta.accessToken;
  if (!WEB_NAVEGADOR && resposta.refreshToken) {
    await salvarRefresh(resposta.refreshToken);
  }
}

/** `retirado`: a API confirmou que o acesso saiu. `saiu`: a pessoa tocou em "Sair" em outra janela (só no desktop). */
export function fimDefinitivoDaSessao(): 'retirado' | 'saiu' | null {
  return fimDefinitivo;
}

/**
 * Na web o cookie de renovação é um só por navegador: entrar com outra conta em outra aba troca a sessão desta. Sem
 * conferir, a aba do aluno renovava como treinador e as rotas do aluno respondiam 403 ("Seu perfil não permite esta
 * ação"). O SessaoProvider diz quem abriu a sessão; a renovação de outra pessoa vira recusa.
 */
export function definirUsuarioDaSessao(id: string | null) {
  if (id !== usuarioEsperado) geracaoDaSessao += 1;
  usuarioEsperado = id;
}

/** A última recusa foi porque a renovação devolveu outra pessoa (lê e zera). */
export function recusadaPorTrocaDeUsuario(): boolean {
  const houve = recusaPorTroca;
  recusaPorTroca = false;
  return houve;
}

export async function sair(motivo = 'sair'): Promise<void> {
  if (DESKTOP) {
    encerrandoVoluntariamente = true;
    try {
      await invocarComandoDesktop<void>('sessao_encerrar', {
        entrada: { motivo, revogarRemoto: true },
      });
    } catch {
      // Sem conexão na revogação remota: segue para limpeza local.
    } finally {
      geracaoDaSessao += 1;
      accessToken = null;
      usuarioEsperado = null;
      semRenovacao = false;
      encerrandoVoluntariamente = false;
    }
    return;
  }
  await limparSessaoLocal();
}

export async function limparSessaoLocal(): Promise<void> {
  geracaoDaSessao += 1;
  accessToken = null;
  semRenovacao = false;
  if (DESKTOP) {
    encerrandoVoluntariamente = true;
    try {
      await invocarComandoDesktop<void>('sessao_encerrar', {
        entrada: { motivo: 'limpeza_local', revogarRemoto: false },
      });
    } catch {
      // Ignora falha caso a ponte já esteja sendo encerrada.
    } finally {
      encerrandoVoluntariamente = false;
    }
    return;
  }
  await apagarRefresh();
}

/**
 * Origem do próprio site (sem `/api`), de onde saem os arquivos públicos como as fotos do catálogo. Na web vazia
 * quando a API é `/api` (o caminho relativo fica na mesma origem); no celular, o host de `EXPO_PUBLIC_API_URL`.
 */
export function origemDoSite(): string {
  return API_URL.replace(/\/api$/, '');
}

export function urlDaApi(caminho: string): string {
  return `${API_URL}${caminho.startsWith('/') ? caminho : `/${caminho}`}`;
}

/** Erros de regra de negócio: nunca disparam refresh nem repetição automática. */
const CODIGOS_SEM_REPETICAO = [
  'CONFLITO_EDICAO',
  'PLANO_INVALIDO',
  'CONFIRMAR_AVISOS',
  'MFA_CODIGO_INVALIDO',
  'MFA_SENHA_INVALIDA',
];

export interface Opcoes {
  metodo?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  corpo?: unknown;
  /** Corpo já pronto (texto CSV, FormData). */
  corpoBruto?: BodyInit;
  tipoConteudo?: string;
  /** Rotas de sessão (login, refresh...) não tentam renovar no 401 e, fora das públicas (`/publico/`), não repetem na troca de versão. */
  semRenovar?: boolean;
  /** Não repete na troca de versão da API (`repetirNaTroca`): falha na hora, como o "Sair" precisa. */
  semRepetir?: boolean;
  /** A resposta é uma imagem: devolve o `Blob` em vez de JSON (erros continuam vindo em JSON). */
  binario?: boolean;
  /** Prazo da chamada; o padrão é de 15 s (envio de foto em rede lenta pede mais). */
  limiteMs?: number;
  /** Quem chamou desistiu de esperar (o "Parar" do assistente): vira "sem conexão" sem repetir; o servidor pode ter atendido. */
  sinal?: AbortSignal;
  /** Ignora o cache HTTP do navegador (a configuração pública vem com `max-age`; a conferência depois de um 400 precisa da atual). */
  semCache?: boolean;
  /** Tipo aceito na resposta, quando não é JSON (CSV de exportação; com `binario`, troca o padrão de imagem e ZIP). Erros continuam vindo em JSON. */
  aceita?: string;
  /** Cabeçalhos a mais (ex.: `Idempotency-Key`); os de credencial e de cliente continuam sendo do app. */
  cabecalhos?: Record<string, string>;
  /** O sucesso vale mesmo que a sessão tenha acabado com o pedido no ar (exclusão da conta: o servidor já fez). */
  valeSemSessao?: boolean;
}

const deOutraConta = () => new ErroApi(0, CODIGO_DE_OUTRA_CONTA, MENSAGEM_SEM_CONEXAO);

export async function requisicao<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  // Lidos no ato, antes de qualquer espera. Sem dono declarado, vale quem está com a sessão agora (rotas de sessão não têm).
  const donoDoEnvio = donoDaChamada();
  const dono = donoDoEnvio ?? (opcoes.semRenovar ? null : usuarioEsperado);
  /** Trocou de conta: o pedido de um não sai, não renova e não é aceito com a sessão do outro. */
  const exigirDono = () => {
    if (dono !== null && dono !== usuarioEsperado) throw deOutraConta();
  };
  const comCabecalho = donoDoEnvio ? { ...opcoes, cabecalhos: { ...opcoes.cabecalhos, [CABECALHO_DO_DONO]: donoDoEnvio } } : opcoes;
  // Também sem access em memória: a sessão pode ter aberto sem internet e ter refresh guardado.
  try {
    exigirDono();
    if (DESKTOP) {
      const doComputador = await requisicaoDesktop<T>(caminho, comCabecalho, donoDoEnvio, exigirDono);
      if (!opcoes.valeSemSessao) exigirDono();
      return doComputador;
    }
    const resposta = await comRenovacao(() => enviar(caminho, comCabecalho, exigirDono), {
      deveRenovar: async (r) => {
        if (r.status !== 401 || opcoes.semRenovar) {
          return false;
        }
        const { codigo } = corpoDoErro(await lerCorpo(r.clone()), r.status);
        return deveRenovar({ status: r.status, codigo }, { codigosSemRenovar: CODIGOS_SEM_REPETICAO });
      },
      renovar: async () => {
        // Antes de renovar: o pedido de quem saiu não renova (nem encerra) a sessão de quem entrou.
        exigirDono();
        return !semRenovacao && (await renovarSessao()) !== null;
      },
      aoEncerrar: () => aoEncerrarSessao?.(),
    });
    const resultado = await tratar<T>(resposta, opcoes, caminho);
    if (!opcoes.valeSemSessao) exigirDono();
    return resultado;
  } catch (erro) {
    // Resposta que chega depois da troca não mexe no perfil de quem está agora (os avisos abaixo).
    exigirDono();
    // Recusa da API: sai como "sem conexão", para toda fila guardar o item e tentar quando o dono voltar.
    if (erro instanceof ErroApi && erro.codigo === CODIGO_DE_OUTRA_CONTA) throw deOutraConta();
    if (ehCicloDesligado(erro)) {
      aoCicloDesligadoSessao?.();
    }
    if (ehRetornoDesligado(erro)) {
      aoRetornoDesligadoSessao?.();
    }
    if (ehVitrineDesligada(erro)) {
      aoVitrineDesligadaSessao?.();
    }
    if (ehLojaDesligada(erro)) {
      aoLojaDesligadaSessao?.();
    }
    if (ehMarketplaceDesligado(erro)) {
      aoMarketplaceDesligadoSessao?.();
    }
    if (ehAcessoPausado(erro)) {
      aoAcessoPausadoSessao?.();
    }
    if (ehAcessoEncerrado(erro)) {
      aoAcessoEncerradoSessao?.();
    }
    if (ehContratoPendente(erro)) {
      aoContratoPendenteSessao?.();
    }
    const atraso = ehAtrasoDePagamento(erro);
    if (atraso || ehTesteEncerrado(erro)) {
      aoTesteEncerradoSessao?.(atraso);
    }
    throw erro;
  }
}

const NOME_TRAVA_RENOVACAO = 'treinos:renovacao';

/** O que o cliente usa do `navigator.locks` (Web Locks API). */
interface GerenteDeTravas {
  request<T>(nome: string, tarefa: () => Promise<T>): Promise<T>;
}

/**
 * Na web, o cookie de renovação é um só por navegador e gira a cada refresh; duas abas renovando ao mesmo tempo
 * mandam o mesmo cookie, e a segunda conta como reuso (todas as sessões caem). Com a trava, a aba que chega depois
 * espera a primeira gravar o cookie novo e manda o refresh já rotacionado. Sem `navigator.locks` (e no nativo, que tem
 * um só processo) segue direto.
 */
export function entreAbas<T>(tarefa: () => Promise<T>): Promise<T> {
  const travas = WEB_NAVEGADOR && typeof navigator !== 'undefined' ? (navigator as { locks?: GerenteDeTravas }).locks : undefined;
  return travas ? travas.request(NOME_TRAVA_RENOVACAO, tarefa) : tarefa();
}

const renovacaoCompartilhada = umaPorVez(() => entreAbas(fazerRefresh));

/**
 * Um refresh por vez: chamadas simultâneas da aba esperam o mesmo e, na web, as outras abas esperam a vez. Devolve a sessão nova, `null` se o servidor recusou
 * (sessão encerrada) e lança {@link ErroApi} com `semConexao` se não deu para falar com o servidor.
 */
export function renovarSessao(): Promise<LoginResponse | null> {
  return renovacaoCompartilhada();
}

async function fazerRefresh(): Promise<LoginResponse | null> {
  if (DESKTOP) {
    return fazerRefreshDesktop();
  }
  // A resposta de uma renovação que começou antes de sair ou trocar de conta não vale mais: nem grava nem encerra.
  const geracao = geracaoDaSessao;
  const exigirMesmaSessao = () => {
    if (geracao !== geracaoDaSessao) throw new ErroApi(0, 'SEM_CONEXAO', MENSAGEM_SEM_CONEXAO);
  };
  let corpo: unknown;
  if (WEB_NAVEGADOR) {
    await garantirXsrf();
  } else {
    const refresh = await lerRefresh();
    if (!refresh) {
      return null;
    }
    corpo = { refreshToken: refresh };
  }
  const resposta = await enviar('/auth/refresh', { metodo: 'POST', corpo, semRenovar: true });
  exigirMesmaSessao();
  if (desfechoDoRefresh(resposta.status) === 'encerrar') {
    const recusa = erroApiDaResposta(resposta.status, await lerCorpo(resposta));
    exigirMesmaSessao();
    // Consultoria bloqueada (equipe e aluno no teste encerrado): guarda o porquê para a entrada, sem renovar de novo.
    if (resposta.status === 403) {
      bloqueioDaRenovacao = recusa.codigo === CODIGO_ACESSO_BLOQUEADO ? recusa : null;
    } else if (recusa.codigo === 'ACESSO_RETIRADO') {
      fimDefinitivo = 'retirado';
    }
    await limparSessaoLocal();
    return null;
  }
  // 429 (limite por IP) e 5xx não encerram a sessão: o servidor não recusou a credencial, só não atendeu agora. Saem
  // como "sem conexão" (status 0) com a mensagem do servidor, para a abertura do app seguir com o perfil salvo e tentar
  // de novo em 30 s, como sem internet. Antes a abertura caía em "Entrar" sem aviso (e a sessão ainda valia).
  if (resposta.status === 429 || resposta.status >= 500) {
    const erro = erroApiDaResposta(resposta.status, await lerCorpo(resposta));
    throw new ErroApi(0, erro.codigo, erro.message);
  }
  const sessao = await tratar<LoginResponse>(resposta);
  exigirMesmaSessao();
  if (usuarioEsperado && sessao.usuario?.id && sessao.usuario.id !== usuarioEsperado) {
    recusaPorTroca = true;
    geracaoDaSessao += 1;
    accessToken = null;
    return null;
  }
  await guardarSessao(sessao);
  return sessao;
}

async function fazerRefreshDesktop(): Promise<LoginResponse | null> {
  try {
    const resultado = await invocarComandoDesktop<RespostaRenovacaoDesktop>('sessao_renovar', {
      usuarioEsperado,
    });
    if (resultado.situacao === 'renovada') {
      return resultado.sessao;
    }
    if (resultado.situacao === 'troca_de_usuario') {
      recusaPorTroca = true;
      geracaoDaSessao += 1;
      accessToken = null;
      return null;
    }
    if (resultado.situacao === 'sem_conexao') {
      throw new ErroApi(0, resultado.codigo, resultado.mensagem);
    }
    if (resultado.acessoRetirado) {
      fimDefinitivo = 'retirado';
    }
    accessToken = null;
    return null;
  } catch (erro) {
    if (erro instanceof ErroApi) {
      throw erro;
    }
    if (erro instanceof ErroPonteDesktop) {
      throw new ErroApi(0, erro.codigo, erro.mensagem);
    }
    throw new ErroApi(0, 'SEM_CONEXAO', MENSAGEM_SEM_CONEXAO);
  }
}

function bytesParaBase64(bytes: Uint8Array): string {
  let binario = '';
  const tamanhoBloco = 0x8000;
  for (let i = 0; i < bytes.length; i += tamanhoBloco) {
    binario += String.fromCharCode(...bytes.subarray(i, i + tamanhoBloco));
  }
  if (typeof btoa === 'function') {
    return btoa(binario);
  }
  return Buffer.from(bytes).toString('base64');
}

function base64ParaBlob(base64: string, tipo: string): Blob {
  let bytes: Uint8Array;
  if (typeof atob === 'function') {
    const decodificado = atob(base64);
    bytes = new Uint8Array(decodificado.length);
    for (let i = 0; i < decodificado.length; i += 1) {
      bytes[i] = decodificado.charCodeAt(i);
    }
  } else {
    bytes = new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Blob([buffer], { type: tipo });
}

async function serializarCorpoDesktop(opcoes: Opcoes): Promise<{
  corpoJson?: unknown;
  corpoTexto?: string;
  corpoBase64?: string;
  corpoMultipart?: ParteMultipartDesktop[];
  tipoConteudo?: string;
}> {
  if (opcoes.corpoBruto !== undefined) {
    const bruto = opcoes.corpoBruto;
    if (typeof FormData !== 'undefined' && bruto instanceof FormData) {
      const partes: ParteMultipartDesktop[] = [];
      for (const [nome, valor] of bruto.entries()) {
        if (typeof valor === 'string') {
          partes.push({ nome, valorTexto: valor });
        } else if (typeof Blob !== 'undefined' && valor instanceof Blob) {
          const arrayBuffer = await valor.arrayBuffer();
          const nomeArquivo =
            'name' in valor && typeof valor.name === 'string' && valor.name.length > 0
              ? valor.name
              : 'arquivo';
          partes.push({
            nome,
            arquivoBase64: bytesParaBase64(new Uint8Array(arrayBuffer)),
            nomeArquivo,
            tipoConteudo: valor.type || undefined,
          });
        }
      }
      return { corpoMultipart: partes };
    }
    if (typeof bruto === 'string') {
      return { corpoTexto: bruto, tipoConteudo: opcoes.tipoConteudo };
    }
    if (typeof Blob !== 'undefined' && bruto instanceof Blob) {
      const arrayBuffer = await bruto.arrayBuffer();
      return {
        corpoBase64: bytesParaBase64(new Uint8Array(arrayBuffer)),
        tipoConteudo: opcoes.tipoConteudo ?? (bruto.type || undefined),
      };
    }
    if (bruto instanceof ArrayBuffer) {
      return {
        corpoBase64: bytesParaBase64(new Uint8Array(bruto)),
        tipoConteudo: opcoes.tipoConteudo,
      };
    }
    if (ArrayBuffer.isView(bruto)) {
      return {
        corpoBase64: bytesParaBase64(new Uint8Array(bruto.buffer, bruto.byteOffset, bruto.byteLength)),
        tipoConteudo: opcoes.tipoConteudo,
      };
    }
  }
  if (opcoes.corpo !== undefined) {
    return { corpoJson: opcoes.corpo };
  }
  return {};
}

/** Só no app de computador: a hora do servidor (cabeçalho `Date`), para não confiar no relógio do PC. Nula = sem resposta. */
export async function horaDoServidorDesktop(): Promise<number | null> {
  try {
    const { dataServidor } = await invocarComandoDesktop<RespostaApiDesktop>('sessao_requisicao_api', {
      entrada: { caminho: '/actuator/health', metodo: 'GET', aceita: 'application/json', semRenovar: true, binario: false, semCache: true, limiteMs: 8000 },
    });
    const hora = Date.parse(dataServidor ?? '');
    return Number.isFinite(hora) ? hora : null;
  } catch {
    return null;
  }
}

async function requisicaoDesktop<T>(caminho: string, opcoes: Opcoes, donoDoEnvio: string | null, exigirDono: () => void): Promise<T> {
  const metodo = opcoes.metodo ?? 'GET';
  if (caminho === '/auth/logout' && metodo === 'POST') {
    await sair('sair');
    return undefined as T;
  }

  const aceita = opcoes.binario
    ? `${opcoes.aceita ?? 'image/jpeg, application/zip'}, application/json`
    : opcoes.aceita
      ? `${opcoes.aceita}, application/json`
      : 'application/json';
  const corpo = await serializarCorpoDesktop(opcoes);
  exigirDono();

  let resposta: RespostaApiDesktop;
  const saiuEm = Date.now();
  try {
    resposta = await invocarComandoDesktop<RespostaApiDesktop>('sessao_requisicao_api', {
      entrada: {
        caminho,
        metodo,
        ...corpo,
        aceita,
        semRenovar: opcoes.semRenovar ?? false,
        binario: opcoes.binario ?? false,
        semCache: opcoes.semCache ?? false,
        limiteMs: opcoes.limiteMs ?? TIMEOUT_MS,
        usuarioEsperado,
        donoDoEnvio,
      },
    });
  } catch (erro) {
    if (erro instanceof ErroPonteDesktop) {
      if (erro.codigo === 'URL_API_NAO_PERMITIDA' || erro.codigo === 'CONFIGURACAO_INVALIDA') {
        throw new ErroApi(400, erro.codigo, erro.mensagem);
      }
      throw new ErroApi(0, erro.codigo, erro.mensagem);
    }
    throw new ErroApi(0, 'SEM_CONEXAO', MENSAGEM_SEM_CONEXAO);
  }

  if (resposta.status === 0) {
    throw new ErroApi(
      0,
      resposta.erroRedeCodigo ?? 'SEM_CONEXAO',
      resposta.erroRedeMensagem ?? MENSAGEM_SEM_CONEXAO,
    );
  }

  avisarResposta(saiuEm, resposta.status, resposta.contentType ?? '', '');

  if (resposta.ok) {
    if (resposta.status === 204) {
      return undefined as T;
    }
    if (opcoes.binario) {
      return base64ParaBlob(
        resposta.corpoBase64 ?? '',
        resposta.contentType ?? 'application/octet-stream',
      ) as T;
    }
    if (resposta.corpoJson !== undefined) {
      return resposta.corpoJson as T;
    }
    return (resposta.corpoTexto ?? '') as T;
  }

  if (resposta.sessaoEncerrada) {
    // "Troca de usuário" num pedido de quem já saiu não encerra a sessão de quem entrou.
    exigirDono();
    if (resposta.trocaDeUsuario) {
      recusaPorTroca = true;
    }
    if (resposta.acessoRetirado) {
      fimDefinitivo = 'retirado';
    }
    accessToken = null;
    aoEncerrarSessao?.();
  }

  throw erroApiDaResposta(resposta.status, resposta.corpoJson);
}

/** O cookie XSRF é de sessão do navegador: depois de fechar e abrir, pede um novo antes do refresh. */
async function garantirXsrf(): Promise<void> {
  if (!cookieXsrf()) {
    await enviar('/actuator/health', { semRenovar: true });
  }
}

/**
 * Envia e, na troca de versão da API (deploy), repete o MESMO pedido com espera crescente por até 2 min
 * (`repetirNaTroca`): quem chamou só vê o erro depois disso, e a faixa "Estamos atualizando" aparece depois de 3 s.
 * Devolve a última resposta (o erro normal sai do `tratar`) ou lança "sem conexão" se a última tentativa não teve resposta.
 * Rotas de sessão (refresh, login, health, sair: `semRenovar` fora de `/publico/`) e `semRepetir` não repetem: o
 * refresh repetido pode contar como reuso, e a abertura do app sem a API segue offline na hora, como antes.
 */
async function enviar(caminho: string, opcoes: Opcoes, exigirDono: () => void = () => undefined): Promise<Response> {
  const metodo = opcoes.metodo ?? 'GET';
  const chave = temChaveDeIdempotencia(opcoes.corpo);
  // O corpo é montado uma vez: toda tentativa leva exatamente o mesmo.
  const corpo = opcoes.corpoBruto ?? (opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined);
  exigirDono();
  if (opcoes.semRepetir || (opcoes.semRenovar && !caminho.startsWith('/publico/'))) return enviarUmaVez(caminho, opcoes, corpo);
  const geracao = geracaoDaSessao;
  const inicio = Date.now();
  let relogioDaFaixa: ReturnType<typeof setTimeout> | null = null;
  let sairDaTroca: (() => void) | null = null;
  try {
    for (let tentativas = 1; ; tentativas++) {
      // A sessão mudou durante a espera ("Sair", outro usuário): desiste sem enviar.
      if (geracao !== geracaoDaSessao) throw new ErroApi(0, 'SEM_CONEXAO', MENSAGEM_SEM_CONEXAO);
      exigirDono();
      let resposta: Response;
      try {
        resposta = await enviarUmaVez(caminho, opcoes, corpo);
      } catch (erro) {
        const falha = {
          metodo, status: 0, prazoEsgotado: porPrazoEsgotado.has(erro as object), temCorpoJson: false, temChaveDeIdempotencia: chave,
          tentativas, decorridoMs: Date.now() - inicio,
        };
        // Sem rede no aparelho não é troca de versão: falha na hora e o app segue offline como sempre.
        if (!devoRepetir(falha) || (await semRede())) throw erro;
        relogioDaFaixa ??= setTimeout(() => { sairDaTroca = entrarNaTroca(); }, FAIXA_DEPOIS_MS);
        await esperarAntesDe(tentativas, inicio);
        continue;
      }
      const temCorpoJson = (resposta.headers.get('Content-Type') ?? '').includes('json');
      if (!devoRepetir({ metodo, status: resposta.status, prazoEsgotado: false, temCorpoJson, temChaveDeIdempotencia: chave, tentativas, decorridoMs: Date.now() - inicio })) {
        return resposta;
      }
      relogioDaFaixa ??= setTimeout(() => { sairDaTroca = entrarNaTroca(); }, FAIXA_DEPOIS_MS);
      await esperarAntesDe(tentativas, inicio);
    }
  } finally {
    if (relogioDaFaixa) clearTimeout(relogioDaFaixa);
    (sairDaTroca as (() => void) | null)?.();
  }
}

function esperarAntesDe(tentativas: number, inicio: number): Promise<void> {
  const resta = Math.max(0, PRAZO_DA_TROCA_MS - (Date.now() - inicio));
  return new Promise((pronto) => setTimeout(pronto, Math.min(esperaDaTentativa(tentativas), resta)));
}

/** O aparelho diz que está sem rede (web: `navigator.onLine`; nativo: NetInfo). Na dúvida (NetInfo falhou), sem rede. */
export async function semRede(): Promise<boolean> {
  if (WEB_NAVEGADOR) return typeof navigator !== 'undefined' && navigator.onLine === false;
  try {
    // require sob demanda: o NetInfo exige o módulo nativo ao carregar, e o cliente é importado por quase todo teste do Jest.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const NetInfo = (require('@react-native-community/netinfo') as typeof import('@react-native-community/netinfo')).default;
    const estado = await NetInfo.fetch();
    return estado.isConnected === false || estado.isInternetReachable === false;
  } catch {
    return true;
  }
}

async function enviarUmaVez(caminho: string, opcoes: Opcoes, body: BodyInit | undefined): Promise<Response> {
  const url = urlDaApi(caminho);
  const daApi = caminhoDaApi(url, API_URL, base()) !== null;
  const headers: Record<string, string> = {
    // Imagem: o erro continua vindo em JSON, então o servidor precisa aceitar os dois tipos.
    Accept: opcoes.binario ? `${opcoes.aceita ?? 'image/jpeg, application/zip'}, application/json` : opcoes.aceita ? `${opcoes.aceita}, application/json` : 'application/json',
    ...opcoes.cabecalhos,
    'X-Treinos-Cliente': WEB_NAVEGADOR ? 'web' : 'nativo',
  };
  const versao = versaoDoCliente();
  if (versao) headers['X-Treinos-Versao'] = versao;
  if (opcoes.corpoBruto !== undefined) {
    if (opcoes.tipoConteudo) {
      headers['Content-Type'] = opcoes.tipoConteudo;
    }
  } else if (opcoes.corpo !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (daApi) {
    Object.assign(headers, cabecalhosDeCredencial({ token: accessToken, xsrf: cookieXsrf(), metodo: opcoes.metodo ?? 'GET' }));
  }
  const controle = new AbortController();
  const desistir = () => controle.abort();
  const limite = setTimeout(desistir, opcoes.limiteMs ?? TIMEOUT_MS);
  if (opcoes.sinal?.aborted) desistir();
  opcoes.sinal?.addEventListener('abort', desistir);
  const saiuEm = Date.now();
  let resposta: Response;
  try {
    resposta = await fetch(url, {
      method: opcoes.metodo ?? 'GET',
      headers,
      body,
      credentials: WEB_NAVEGADOR && daApi ? 'include' : 'omit',
      ...(opcoes.semCache ? { cache: 'no-store' as const } : {}),
      signal: controle.signal,
    });
  } catch {
    const erro = new ErroApi(0, 'SEM_CONEXAO', MENSAGEM_SEM_CONEXAO);
    if (controle.signal.aborted) porPrazoEsgotado.add(erro);
    throw erro;
  } finally {
    clearTimeout(limite);
    opcoes.sinal?.removeEventListener('abort', desistir);
  }
  // `?.`: resposta simulada em teste pode vir sem cabeçalhos.
  avisarResposta(saiuEm, resposta.status, resposta.headers?.get('Content-Type') ?? '', opcoes.semCache ? '' : (resposta.headers?.get('Cache-Control') ?? ''));
  return resposta;
}

/** "Sem conexão" que veio do prazo do próprio cliente (o pedido pode estar sendo processado): não repete. */
const porPrazoEsgotado = new WeakSet<object>();

/** O laudo (anexar arquivo e ler) e a liberação médica: os únicos envios acima de 1 MB, como no proxy e no `LimiteDeUploadFilter`. */
const ENVIO_DE_LAUDO = /\/exames\/([^/]+\/arquivos|leituras)$/;
const ENVIO_DE_LIBERACAO = /\/liberacoes-medicas$/;

/**
 * 413 sem o limite no texto: o proxy responde sem corpo JSON e a API diz só `CORPO_EXCEDIDO`. Os dois viram o mesmo erro, com o
 * limite da rota; 413 com código próprio (`EXAME_ARQUIVO_GRANDE`) já explica e fica como veio.
 */
function corpoDoEnvioGrande(corpo: unknown, caminho: string, comArquivo: boolean): unknown {
  const { codigo } = corpoDoErro(corpo, 413);
  if (codigo && codigo !== 'CORPO_EXCEDIDO') return corpo;
  const message = ENVIO_DE_LAUDO.test(caminho)
    ? 'O arquivo é grande demais. O limite é de 10 MB por arquivo e 20 MB somados na leitura do laudo.'
    : ENVIO_DE_LIBERACAO.test(caminho) ? 'O arquivo é grande demais. O limite é de 10 MB.'
    : `${comArquivo ? 'O arquivo é grande demais' : 'O conteúdo é grande demais para enviar'}. O limite é de 1 MB.`;
  return { codigo: 'CORPO_EXCEDIDO', message };
}

async function tratar<T>(resposta: Response, opcoes: Opcoes = {}, caminho = ''): Promise<T> {
  if (resposta.ok) {
    if (resposta.status === 204) {
      return undefined as T;
    }
    if (opcoes.binario) {
      return (await resposta.blob()) as T;
    }
    const tipo = resposta.headers.get('Content-Type') ?? '';
    return (tipo.includes('application/json') ? await resposta.json() : await resposta.text()) as T;
  }
  const espera = resposta.headers.get('Retry-After');
  let corpo = await lerCorpo(resposta);
  if (resposta.status === 429) corpo = corpoComEspera(corpo, espera);
  if (resposta.status === 413) corpo = corpoDoEnvioGrande(corpo, caminho, opcoes.corpoBruto !== undefined);
  const erro = erroApiDaResposta(resposta.status, corpo);
  if (espera) retryAfterDosErros.set(erro, espera);
  throw erro;
}

/** `Retry-After` cru de cada erro (429, 503), sem mudar o `ErroApi` do pacote; some com o erro. */
const retryAfterDosErros = new WeakMap<object, string>();

/** O `Retry-After` da resposta que deu este erro (o texto do cabeçalho, como veio), ou `null`. */
export function retryAfterDe(erro: unknown): string | null {
  return typeof erro === 'object' && erro !== null ? retryAfterDosErros.get(erro) ?? null : null;
}

/** Corpo JSON da resposta; `undefined` se não é JSON (o pacote cai no texto padrão do status). */
async function lerCorpo(resposta: Response): Promise<unknown> {
  try {
    return await resposta.json();
  } catch {
    return undefined;
  }
}

function cookieXsrf(): string | null {
  return WEB_NAVEGADOR && typeof document !== 'undefined' ? lerCookieDoTexto(document.cookie, COOKIE_XSRF) : null;
}
