import {
  atualizarEstadoFilaDesktop,
  listarFilaDesktop,
  obterResumoFilaDesktop,
  type ItemFilaDesktop,
  type ResumoFilaDesktop,
} from '../offline/repositorioDesktop';
import { ehDesktop } from '../plataforma/ambiente';
import { invocarComandoDesktop } from '../plataforma/ponteDesktop';
import { edicaoBloqueada } from './estadoDaAtualizacao';
import type { EstadoSincronizacaoDesktop } from './BarraDeEstadoDesktop';

interface RespostaApiSyncDesktop {
  status: number;
  ok: boolean;
  corpoJson?: unknown;
  corpoTexto?: string;
  sessaoEncerrada?: boolean;
  trocaDeUsuario?: boolean;
  erroRedeCodigo?: string;
  erroRedeMensagem?: string;
}

const TIMEOUT_SYNC_MS = 15_000;

let sincronizacaoEmAndamento: Promise<ResumoFilaDesktop | null> | null = null;

/** Indica se o navegador/WebView reporta conexão disponível no momento. */
export function estaOnlineNavegador(): boolean {
  if (typeof navigator === 'undefined') {
    return true;
  }
  return navigator.onLine !== false;
}

/**
 * Traduz o resumo real da fila SQLite + estado de conexão para o estado visual da barra.
 *
 * Regra de segurança: NUNCA retorna `'sincronizado'` se houver qualquer item pendente,
 * sincronizando, em conflito ou com erro — mesmo quando `online === true`.
 */
export function traduzirResumoParaEstadoBarra(
  resumo: ResumoFilaDesktop,
  online: boolean,
): EstadoSincronizacaoDesktop {
  if (resumo.conflitos > 0 || resumo.estadoGeral === 'precisa_revisao') {
    return 'precisa_revisao';
  }
  if (resumo.sincronizando > 0) {
    return 'sincronizando';
  }
  if (resumo.pendentes > 0 || resumo.erros > 0) {
    return 'salvo_localmente';
  }
  if (!online) {
    return 'salvo_localmente';
  }
  return 'sincronizado';
}

/** Total de itens ainda não confirmados pelo servidor no resumo da fila SQLite. */
export function contarPendenciasResumo(resumo: ResumoFilaDesktop): number {
  const total =
    resumo.pendentes + resumo.erros + resumo.sincronizando + resumo.conflitos;
  return Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0;
}

/** Remove da fila um item já confirmado pelo servidor (`2xx`) e marca o rascunho como sincronizado. */
export function concluirItemFilaDesktop(
  item: Pick<ItemFilaDesktop, 'id' | 'rascunhoId'>,
): Promise<ResumoFilaDesktop> {
  return invocarComandoDesktop<ResumoFilaDesktop>('banco_fila_atualizar_estado', {
    id: item.id,
    novoEstado: 'concluido',
    erroSanitizado: null,
    incrementarTentativas: false,
    rascunhoId: item.rascunhoId ?? null,
    removerConcluido: true,
  });
}

/** Descarta explicitamente um item pendente ou em conflito e o rascunho local vinculado. */
export function descartarItemFilaDesktop(
  item: Pick<ItemFilaDesktop, 'id' | 'rascunhoId'>,
): Promise<ResumoFilaDesktop> {
  return invocarComandoDesktop<ResumoFilaDesktop>('banco_fila_atualizar_estado', {
    id: item.id,
    novoEstado: 'descartado',
    erroSanitizado: null,
    incrementarTentativas: false,
    rascunhoId: item.rascunhoId ?? null,
  });
}

function extrairCodigoErro(corpoJson: unknown): string | undefined {
  if (typeof corpoJson !== 'object' || corpoJson === null) {
    return undefined;
  }
  const codigo = (corpoJson as Record<string, unknown>).codigo;
  return typeof codigo === 'string' && codigo.trim().length > 0 ? codigo : undefined;
}

function mensagemErroSanitizada(status: number, codigo?: string): string {
  if (status === 409 || codigo === 'CONFLITO_EDICAO') {
    return 'Este registro foi alterado no servidor. Revise antes de enviar novamente.';
  }
  if (status === 0) {
    return 'Sem conexão com o servidor. A alteração continua salva neste computador.';
  }
  if (status === 401 || status === 403) {
    return 'Sessão expirada ou sem permissão. Entre novamente para sincronizar.';
  }
  if (status === 429) {
    return 'Muitas tentativas em sequência. Tentaremos sincronizar novamente em breve.';
  }
  if (status >= 500) {
    return 'Servidor temporariamente indisponível. A alteração continua salva neste computador.';
  }
  return `O servidor recusou a alteração (HTTP ${status}). Revise ou descarte este item.`;
}

function montarCorpoRequisicao(payloadJson: string): {
  corpoJson?: unknown;
  corpoTexto?: string;
  tipoConteudo?: string;
} {
  if (!payloadJson || payloadJson.trim().length === 0) {
    return {};
  }
  try {
    return { corpoJson: JSON.parse(payloadJson) as unknown };
  } catch {
    return { corpoTexto: payloadJson, tipoConteudo: 'application/json' };
  }
}

async function executarCicloSincronizacao(): Promise<ResumoFilaDesktop | null> {
  if (!ehDesktop()) {
    return null;
  }

  let itens: ItemFilaDesktop[];
  try {
    if (!estaOnlineNavegador()) {
      return await obterResumoFilaDesktop();
    }
    itens = await listarFilaDesktop();
  } catch {
    return null;
  }

  const elegiveis = itens.filter(
    (item) => item.estado === 'pendente' || item.estado === 'erro',
  );

  if (elegiveis.length === 0) {
    try {
      return await obterResumoFilaDesktop();
    } catch {
      return null;
    }
  }

  let falhasConclusao = 0;

  for (const item of elegiveis) {
    // Atualização em preparo: o que falta enviar fica na fila e vai na próxima abertura.
    if (!estaOnlineNavegador() || edicaoBloqueada()) {
      break;
    }

    try {
      await atualizarEstadoFilaDesktop({
        id: item.id,
        novoEstado: 'sincronizando',
        rascunhoId: item.rascunhoId,
      });
    } catch {
      break;
    }

    let resposta: RespostaApiSyncDesktop;
    try {
      const corpo = montarCorpoRequisicao(item.payloadJson);
      resposta = await invocarComandoDesktop<RespostaApiSyncDesktop>('sessao_requisicao_api', {
        entrada: {
          caminho: item.caminhoApi,
          metodo: item.metodo,
          ...corpo,
          aceita: 'application/json',
          semRenovar: false,
          binario: false,
          semCache: true,
          limiteMs: TIMEOUT_SYNC_MS,
          chaveIdempotencia: item.chaveIdempotencia,
          cabecalhos: {
            'Idempotency-Key': item.chaveIdempotencia,
          },
        },
      });
    } catch {
      await atualizarEstadoFilaDesktop({
        id: item.id,
        novoEstado: 'erro',
        erroSanitizado: mensagemErroSanitizada(0),
        incrementarTentativas: true,
        rascunhoId: item.rascunhoId,
      }).catch(() => undefined);
      break;
    }

    const codigoErro = extrairCodigoErro(resposta.corpoJson);

    // 2xx: servidor confirmou o recebimento — remove da fila e marca rascunho como sincronizado.
    if (resposta.ok || (resposta.status >= 200 && resposta.status < 300)) {
      try {
        await concluirItemFilaDesktop(item);
      } catch (erroConclusao) {
        falhasConclusao += 1;
        console.warn('[desktop-sync] Falha ao concluir item da fila local após 2xx', {
          evento: 'desktop_sync_falha_concluir_item',
          itemId: item.id,
          erro: erroConclusao instanceof Error ? erroConclusao.name : 'erro_desconhecido',
        });
        await atualizarEstadoFilaDesktop({
          id: item.id,
          novoEstado: 'erro',
          erroSanitizado:
            'Alteração confirmada no servidor, mas houve falha ao atualizar a fila local.',
          incrementarTentativas: true,
          rascunhoId: item.rascunhoId,
        }).catch(() => undefined);
        break;
      }
      continue;
    }

    // 409: conflito de revisão — NUNCA sobrescrever dados do servidor; marca `conflito` / `precisa_revisao`.
    if (resposta.status === 409 || codigoErro === 'CONFLITO_EDICAO') {
      await atualizarEstadoFilaDesktop({
        id: item.id,
        novoEstado: 'conflito',
        erroSanitizado: mensagemErroSanitizada(409, codigoErro),
        incrementarTentativas: true,
        rascunhoId: item.rascunhoId,
      }).catch(() => undefined);
      continue;
    }

    // 401/403 ou sessão encerrada: mantém como `pendente` (sem descartar) e interrompe o ciclo.
    if (resposta.status === 401 || resposta.status === 403 || resposta.sessaoEncerrada) {
      await atualizarEstadoFilaDesktop({
        id: item.id,
        novoEstado: 'pendente',
        erroSanitizado: mensagemErroSanitizada(resposta.status || 401, codigoErro),
        incrementarTentativas: false,
        rascunhoId: item.rascunhoId,
      }).catch(() => undefined);
      break;
    }

    // Falha de rede (status 0), 429 ou 5xx: mantém na fila como `erro` recuperável e encerra ciclo.
    if (resposta.status === 0 || resposta.status === 429 || resposta.status >= 500) {
      await atualizarEstadoFilaDesktop({
        id: item.id,
        novoEstado: 'erro',
        erroSanitizado: mensagemErroSanitizada(resposta.status, codigoErro),
        incrementarTentativas: true,
        rascunhoId: item.rascunhoId,
      }).catch(() => undefined);
      break;
    }

    // Outros erros 4xx definitivos: sinaliza conflito/revisão manual sem descartar silenciosamente.
    await atualizarEstadoFilaDesktop({
      id: item.id,
      novoEstado: 'conflito',
      erroSanitizado: mensagemErroSanitizada(resposta.status, codigoErro),
      incrementarTentativas: true,
      rascunhoId: item.rascunhoId,
    }).catch(() => undefined);
  }

  try {
    const resumo = await obterResumoFilaDesktop();
    if (falhasConclusao > 0 && (resumo.sincronizando > 0 || resumo.estadoGeral === 'sincronizando')) {
      const errosAjustados = Math.max(resumo.erros + resumo.sincronizando, falhasConclusao);
      return {
        ...resumo,
        sincronizando: 0,
        erros: errosAjustados,
        estadoGeral: resumo.conflitos > 0 ? 'precisa_revisao' : 'salvo_localmente',
      };
    }
    return resumo;
  } catch {
    if (falhasConclusao > 0) {
      return {
        pendentes: 0,
        sincronizando: 0,
        conflitos: 0,
        erros: falhasConclusao,
        estadoGeral: 'salvo_localmente',
      };
    }
    return null;
  }
}

/**
 * Executa a sincronização real da fila SQLite desktop contra a API, com proteção single-flight.
 * Retorna sempre o `ResumoFilaDesktop` real vindo do Rust (ou `null` fora do desktop / banco fechado).
 */
export function sincronizarFilaDesktop(): Promise<ResumoFilaDesktop | null> {
  if (!ehDesktop()) {
    return Promise.resolve(null);
  }
  if (sincronizacaoEmAndamento) {
    return sincronizacaoEmAndamento;
  }
  const execucao = executarCicloSincronizacao().finally(() => {
    if (sincronizacaoEmAndamento === execucao) {
      sincronizacaoEmAndamento = null;
    }
  });
  sincronizacaoEmAndamento = execucao;
  return execucao;
}
