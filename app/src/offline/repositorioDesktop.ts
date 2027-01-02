import {
  invocarComandoDesktop,
  ouvirEventoDesktop,
  type AmbienteExecucaoDesktop,
} from '../plataforma/ponteDesktop';
import type { ChaveValor } from './armazenamento';
import { RepositorioChaveValor, type RepositorioLocal } from './repositorioLocal';

/** Evento emitido pelo backend Tauri sempre que o resumo da fila local muda. */
export const EVENTO_SYNC_ESTADO_DESKTOP = 'desktop://sync-estado';

export type EstadoRascunhoDesktop =
  | 'salvo_local'
  | 'sincronizando'
  | 'sincronizado'
  | 'precisa_revisao';

export type EstadoItemFilaDesktop = 'pendente' | 'sincronizando' | 'conflito' | 'erro';

export type EstadoGeralSyncDesktop =
  | 'sincronizado'
  | 'salvo_localmente'
  | 'sincronizando'
  | 'precisa_revisao';

export interface ResumoFilaDesktop {
  pendentes: number;
  sincronizando: number;
  conflitos: number;
  erros: number;
  estadoGeral: EstadoGeralSyncDesktop;
}

export interface RascunhoDesktop {
  id: string;
  tipo: string;
  recursoId: string;
  revisaoOriginal: string | null;
  payloadJson: string;
  estado: EstadoRascunhoDesktop;
  atualizadoEm: number;
}

export interface EntradaItemFilaDesktop {
  id?: string | null;
  chaveIdempotencia: string;
  metodo: string;
  caminhoApi: string;
  revisaoOriginal?: string | null;
  payloadJson: string;
}

export interface EntradaSalvarRascunhoDesktop {
  id: string;
  tipo: string;
  recursoId: string;
  revisaoOriginal?: string | null;
  payloadJson: string;
  estado?: EstadoRascunhoDesktop;
  enfileirar?: EntradaItemFilaDesktop | null;
}

export interface ItemFilaDesktop {
  id: string;
  chaveIdempotencia: string;
  metodo: string;
  caminhoApi: string;
  revisaoOriginal: string | null;
  payloadJson: string;
  estado: EstadoItemFilaDesktop;
  tentativas: number;
  erroSanitizado: string | null;
  rascunhoId: string | null;
  criadoEm: number;
  atualizadoEm: number;
}

export interface ResultadoSalvarRascunhoDesktop {
  rascunho: RascunhoDesktop;
  itemFila: ItemFilaDesktop | null;
  filaDuplicadaIgnorada: boolean;
  resumoFila: ResumoFilaDesktop;
}

export type MotivoDesbloqueioOfflineDesktop =
  | 'valido'
  | 'sem_autorizacao_anterior'
  | 'expirado'
  | 'relogio_retrocedido';

export interface ResultadoDesbloqueioOfflineDesktop {
  permitido: boolean;
  motivo: MotivoDesbloqueioOfflineDesktop;
  ultimaAutorizacaoOnlineUtc: number | null;
  politicaOfflineHoras: number;
  segundosRestantes: number;
}

export interface ResultadoBackupBancoDesktop {
  nomeArquivo: string;
  versaoEsquema: number;
  criadoEmUtc: number;
}

export interface InfoBancoAbertoDesktop {
  ambiente: AmbienteExecucaoDesktop;
  computadorCompartilhado: boolean;
  versaoEsquema: number;
  resumoFila: ResumoFilaDesktop;
}

export interface ParametrosAbrirBancoContaDesktop {
  ambiente: AmbienteExecucaoDesktop;
  consultoriaId: string;
  usuarioId: string;
  computadorCompartilhado?: boolean;
}

export interface ParametrosAtualizarFilaDesktop {
  id: string;
  novoEstado: EstadoItemFilaDesktop;
  erroSanitizado?: string | null;
  incrementarTentativas?: boolean;
  rascunhoId?: string | null;
}

/**
 * Adaptador `ChaveValor` apoiado no SQLite cifrado (AES-256-GCM) do backend Rust/Tauri.
 * Nenhum conteúdo sensível trafega para `localStorage`.
 */
export const chaveValorDesktop: ChaveValor = {
  ler: (chave) => invocarComandoDesktop<string | null>('banco_kv_ler', { chave }),
  gravar: (chave, valor) => invocarComandoDesktop<void>('banco_kv_gravar', { chave, valor }),
  apagar: async (chaves) => {
    if (chaves.length === 0) return;
    await invocarComandoDesktop<void>('banco_kv_remover', { chaves });
  },
  chaves: () => invocarComandoDesktop<string[]>('banco_kv_listar_chaves', { prefixo: null }),
};

/**
 * Cria um `RepositorioLocal` usando o SQLite protegido do desktop.
 */
export function criarRepositorioDesktop(
  usuarioId: string,
  novoId: () => string,
  agora?: () => Date,
): RepositorioLocal {
  return new RepositorioChaveValor(chaveValorDesktop, usuarioId, novoId, agora);
}

/**
 * O banco aberto agora é o do computador compartilhado, que some ao fechar o app? É um só para todas as janelas, então
 * quem sabe é o Rust. Sem resposta vale "não": o rascunho fica.
 */
export function bancoSoNaMemoria(): Promise<boolean> {
  return invocarComandoDesktop<boolean>('banco_so_na_memoria').catch(() => false);
}

/** Abre (ou cria) o banco SQLite isolado da conta ativa no desktop. */
export function abrirBancoContaDesktop(
  params: ParametrosAbrirBancoContaDesktop,
): Promise<InfoBancoAbertoDesktop> {
  return invocarComandoDesktop<InfoBancoAbertoDesktop>('banco_abrir_conta', {
    ambiente: params.ambiente,
    consultoriaId: params.consultoriaId,
    usuarioId: params.usuarioId,
    computadorCompartilhado: params.computadorCompartilhado ?? false,
  });
}

/** Fecha o banco da conta ativa. Com `limparArquivos = true`, apaga arquivos SQLite e chave do cofre. */
export function fecharBancoContaDesktop(limparArquivos = false): Promise<void> {
  return invocarComandoDesktop<void>('banco_fechar_conta', { limparArquivos });
}

export interface ContaDoBancoDesktop {
  consultoriaId: string;
  usuarioId: string;
}

/**
 * Apaga arquivos, backups e chave da conta, esteja o banco aberto ou não. O foco e os alarmes moram em banco à parte: sem
 * `comRelogio` (o "Sair") eles só se calam e voltam quando a mesma conta entra.
 */
export function apagarBancoContaDesktop({ consultoriaId, usuarioId }: ContaDoBancoDesktop, comRelogio = false): Promise<void> {
  return invocarComandoDesktop<void>('banco_apagar_conta', { consultoriaId, usuarioId, comRelogio });
}

export interface SituacaoDoBancoEmDisco {
  /** Segundos desde 1970 (relógio deste computador). */
  ultimaAutorizacaoOnlineUtc: number | null;
  /** Itens da fila, rascunhos que o servidor não tem e o chave-valor fora da cópia do Início. */
  porEnviar: number;
}

/** Lê o banco de uma conta sem abri-la. Nulo = está aberta ou não há arquivo. */
export function situacaoDoBancoDesktop({ consultoriaId, usuarioId }: ContaDoBancoDesktop): Promise<SituacaoDoBancoEmDisco | null> {
  return invocarComandoDesktop<SituacaoDoBancoEmDisco | null>('banco_situacao_em_disco', { consultoriaId, usuarioId });
}

/** Apaga só se a conta não estiver aberta e não houver nada por enviar (o Rust confere de novo). `false` = ficou. */
export function apagarBancoSemPendenciaDesktop({ consultoriaId, usuarioId }: ContaDoBancoDesktop): Promise<boolean> {
  return invocarComandoDesktop<boolean>('banco_apagar_sem_pendencia', { consultoriaId, usuarioId });
}

/** Salva um rascunho cifrado e, opcionalmente, enfileira a sincronização na mesma transação SQLite. */
export function salvarRascunhoDesktop(
  entrada: EntradaSalvarRascunhoDesktop,
): Promise<ResultadoSalvarRascunhoDesktop> {
  return invocarComandoDesktop<ResultadoSalvarRascunhoDesktop>('banco_rascunho_salvar', {
    entrada,
  });
}

/** Lê um rascunho específico salvo localmente no desktop. */
export function lerRascunhoDesktop(id: string): Promise<RascunhoDesktop | null> {
  return invocarComandoDesktop<RascunhoDesktop | null>('banco_rascunho_ler', { id });
}

/** Lista rascunhos salvos localmente, opcionalmente filtrados por `tipo`. */
export function listarRascunhosDesktop(tipo?: string): Promise<RascunhoDesktop[]> {
  return invocarComandoDesktop<RascunhoDesktop[]>('banco_rascunho_listar', {
    tipo: tipo ?? null,
  });
}

/** Lista itens da fila de sincronização offline, opcionalmente filtrados por estado. */
export function listarFilaDesktop(
  estadoFiltro?: EstadoItemFilaDesktop,
): Promise<ItemFilaDesktop[]> {
  return invocarComandoDesktop<ItemFilaDesktop[]>('banco_fila_listar', {
    estadoFiltro: estadoFiltro ?? null,
  });
}

/** Atualiza o estado de um item da fila (incluindo marcação de conflito de revisão). */
export function atualizarEstadoFilaDesktop(
  params: ParametrosAtualizarFilaDesktop,
): Promise<ResumoFilaDesktop> {
  return invocarComandoDesktop<ResumoFilaDesktop>('banco_fila_atualizar_estado', {
    id: params.id,
    novoEstado: params.novoEstado,
    erroSanitizado: params.erroSanitizado ?? null,
    incrementarTentativas: params.incrementarTentativas ?? false,
    rascunhoId: params.rascunhoId ?? null,
  });
}

/** Obtém o resumo numérico e o estado geral da fila de sincronização offline. */
export function obterResumoFilaDesktop(): Promise<ResumoFilaDesktop> {
  return invocarComandoDesktop<ResumoFilaDesktop>('banco_fila_resumo');
}

/** Registra o timestamp UTC da última autorização online válida nos metadados do banco. */
export function registrarAutorizacaoOnlineDesktop(): Promise<number> {
  return invocarComandoDesktop<number>('banco_registrar_autorizacao_online');
}

/** Verifica se o desbloqueio offline está dentro da janela de 8h e sem relógio retrocedido. */
export function verificarDesbloqueioOfflineDesktop(): Promise<ResultadoDesbloqueioOfflineDesktop> {
  return invocarComandoDesktop<ResultadoDesbloqueioOfflineDesktop>(
    'banco_verificar_desbloqueio_offline',
  );
}

/** Cria um backup SQLite consistente antes de migrações locais. */
export function fazerBackupPreMigracaoDesktop(): Promise<ResultadoBackupBancoDesktop> {
  return invocarComandoDesktop<ResultadoBackupBancoDesktop>('banco_backup_pre_migracao');
}

/** Ouve atualizações do resumo da fila emitidas pelo backend Tauri para todas as janelas. */
export function ouvirResumoFilaDesktop(
  callback: (resumo: ResumoFilaDesktop) => void,
): Promise<() => void> {
  return ouvirEventoDesktop<ResumoFilaDesktop>(EVENTO_SYNC_ESTADO_DESKTOP, callback);
}
