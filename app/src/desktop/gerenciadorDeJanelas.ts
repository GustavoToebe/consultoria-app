import { ehDesktop } from '../plataforma/ambiente';
import { invocarComandoDesktop, ouvirEventoDesktop } from '../plataforma/ponteDesktop';

export type TipoJanelaAuxiliar = 'auxiliar' | 'leitura';

export interface OpcoesNovaJanela {
  /** Rota interna do app (ex.: '/treinador/treinos/editor'). */
  rota: string;
  /** Título sugerido da seção (nunca pode conter nome de aluno ou dados clínicos). */
  titulo?: string;
  tipo: TipoJanelaAuxiliar;
  /** Identificador lógico do recurso (usado apenas para derivar hash opaco). */
  recursoId?: string;
}

export interface ResultadoNovaJanela {
  aberta: boolean;
  label: string;
  tituloSeguro: string;
  modo: 'desktop' | 'indisponivel';
}

export type ResultadoLockEdicao =
  | { adquirido: true; recursoId: string; janelaDona: string }
  | { adquirido: false; recursoId: string; janelaDona: string };

export type EscopoAtualizacaoDados =
  | 'treino'
  | 'dieta'
  | 'ficha'
  | 'agenda'
  | 'biblioteca'
  | 'financeiro'
  | 'preferencias'
  | 'geral';

export interface EventoAtualizacaoDados {
  escopo: EscopoAtualizacaoDados;
  id?: string;
  atualizadoEm: string;
  origemJanela?: string;
}

export const EVENTO_ATUALIZACAO_DADOS = 'overtraining:dados-atualizados';

const TITULOS_PERMITIDOS: Record<string, string> = {
  inicio: 'Overtraining — Início',
  alunos: 'Overtraining — Alunos',
  ficha: 'Overtraining — Ficha',
  treino: 'Overtraining — Treino',
  dieta: 'Overtraining — Dieta',
  mobilidade: 'Overtraining — Mobilidade',
  agenda: 'Overtraining — Agenda',
  biblioteca: 'Overtraining — Biblioteca',
  planejamento: 'Overtraining — Planejamento',
  financeiro: 'Overtraining — Financeiro',
  configuracoes: 'Overtraining — Configurações',
};

let sequenciaLocal = 0;

/**
 * Hash FNV-1a de 32 bits em base 36 para gerar identificadores curtos e opacos sem expor dados originais.
 */
function hashOpaco(entrada: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < entrada.length; i += 1) {
    hash ^= entrada.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).padStart(7, '0');
}

/**
 * Gera um identificador opaco de janela (`ovt-aux-...` ou `ovt-lei-...`).
 * Nunca inclui nomes, e-mails ou texto livre do recurso.
 */
export function gerarIdentificadorOpaco(
  tipo: TipoJanelaAuxiliar,
  recursoId?: string,
): string {
  const prefixo = tipo === 'leitura' ? 'ovt-lei' : 'ovt-aux';
  if (recursoId && recursoId.trim().length > 0) {
    return `${prefixo}-${hashOpaco(`${tipo}:${recursoId.trim()}`)}`;
  }
  sequenciaLocal += 1;
  const semente = `${Date.now()}-${sequenciaLocal}-${Math.random()}`;
  return `${prefixo}-${hashOpaco(semente)}`;
}

/**
 * Garante que o título da janela do SO seja genérico e nunca exponha nomes de alunos ou dados clínicos.
 */
export function sanitizarTituloJanela(
  titulo?: string,
  tipo: TipoJanelaAuxiliar = 'auxiliar',
): string {
  const padrao =
    tipo === 'leitura'
      ? 'Overtraining — Somente leitura'
      : 'Overtraining — Janela auxiliar';

  if (!titulo || titulo.trim().length === 0) {
    return padrao;
  }

  const normalizado = titulo
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^overtraining\s*[-—:]\s*/i, '');

  const conhecido = TITULOS_PERMITIDOS[normalizado];
  if (conhecido) {
    return tipo === 'leitura' ? `${conhecido} (Somente leitura)` : conhecido;
  }

  return padrao;
}

/**
 * Valida que a rota é relativa interna ao app (começa com `/`, sem protocolo externo).
 */
function normalizarRotaInterna(rota: string): string {
  const limpa = rota.trim();
  if (!limpa.startsWith('/') || limpa.startsWith('//')) {
    return '/';
  }
  return limpa;
}

/**
 * Abre a rota informada em uma nova janela auxiliar do aplicativo desktop.
 * Fora do ambiente desktop, devolve `{ aberta: false, modo: 'indisponivel' }` sem lançar erro.
 */
export async function abrirEmNovaJanela(
  opcoes: OpcoesNovaJanela,
): Promise<ResultadoNovaJanela> {
  const label = gerarIdentificadorOpaco(opcoes.tipo, opcoes.recursoId);
  const tituloSeguro = sanitizarTituloJanela(opcoes.titulo, opcoes.tipo);
  const rota = normalizarRotaInterna(opcoes.rota);

  if (!ehDesktop()) {
    return {
      aberta: false,
      label,
      tituloSeguro,
      modo: 'indisponivel',
    };
  }

  await invocarComandoDesktop<void>('abrir_janela_auxiliar', {
    label,
    rota,
    titulo: tituloSeguro,
    tipo: opcoes.tipo,
    recursoIdOpaco: opcoes.recursoId ? hashOpaco(opcoes.recursoId) : null,
  });

  return {
    aberta: true,
    label,
    tituloSeguro,
    modo: 'desktop',
  };
}

/**
 * Traz para frente e foca uma janela aberta pelo seu label opaco.
 */
export async function focarJanela(label: string): Promise<boolean> {
  if (!ehDesktop() || !label.trim()) {
    return false;
  }
  await invocarComandoDesktop<void>('focar_janela', { label: label.trim() });
  return true;
}

/**
 * Fecha a janela auxiliar atual no desktop.
 */
export async function fecharJanelaAtual(): Promise<boolean> {
  if (!ehDesktop()) {
    return false;
  }
  await invocarComandoDesktop<void>('fechar_janela_atual');
  return true;
}

// Estado local de fallback para ambientes sem Tauri (web/testes).
const locksLocais = new Map<string, string>();
const ouvintesLocais = new Set<(evento: EventoAtualizacaoDados) => void>();

/**
 * Limpa o estado de fallback em memória (uso exclusivo em testes automatizados).
 */
export function _resetarEstadoLocalDeJanelasParaTeste(): void {
  locksLocais.clear();
  ouvintesLocais.clear();
}

/**
 * Adquire lock exclusivo de edição para um recurso (garante no máximo 1 janela escritora por rascunho).
 * Se outra janela já detiver o lock, retorna `{ adquirido: false, janelaDona }` para a UI oferecer
 * "Focar janela em edição" ou "Abrir somente leitura".
 */
export async function adquirirLockDeEdicao(
  recursoId: string,
  janelaAtual = 'main',
): Promise<ResultadoLockEdicao> {
  const chave = hashOpaco(recursoId.trim());

  if (!ehDesktop()) {
    const dona = locksLocais.get(chave);
    if (dona && dona !== janelaAtual) {
      return { adquirido: false, recursoId, janelaDona: dona };
    }
    locksLocais.set(chave, janelaAtual);
    return { adquirido: true, recursoId, janelaDona: janelaAtual };
  }

  const resposta = await invocarComandoDesktop<{
    adquirido: boolean;
    janelaDona: string;
  }>('adquirir_lock_edicao', {
    recursoId: chave,
  });

  if (resposta.adquirido) {
    return {
      adquirido: true,
      recursoId,
      janelaDona: resposta.janelaDona,
    };
  }
  return {
    adquirido: false,
    recursoId,
    janelaDona: resposta.janelaDona,
  };
}

/**
 * Libera o lock de edição previamente adquirido para o recurso.
 */
export async function liberarLockDeEdicao(
  recursoId: string,
  janelaAtual = 'main',
): Promise<void> {
  const chave = hashOpaco(recursoId.trim());

  if (!ehDesktop()) {
    const dona = locksLocais.get(chave);
    if (!dona || dona === janelaAtual) {
      locksLocais.delete(chave);
    }
    return;
  }

  await invocarComandoDesktop<void>('liberar_lock_edicao', {
    recursoId: chave,
  });
}

/**
 * Propaga uma notificação de atualização de dados para todas as janelas abertas.
 */
export async function propagarAtualizacaoDeDados(
  escopo: EscopoAtualizacaoDados,
  id?: string,
): Promise<void> {
  const payload: EventoAtualizacaoDados = {
    escopo,
    id,
    atualizadoEm: new Date().toISOString(),
  };

  if (!ehDesktop()) {
    for (const ouvinte of ouvintesLocais) {
      ouvinte(payload);
    }
    return;
  }

  await invocarComandoDesktop<void>('propagar_atualizacao_dados', {
    escopo: payload.escopo,
    id: payload.id ?? null,
    atualizadoEm: payload.atualizadoEm,
  });
}

/**
 * Escuta atualizações de dados disparadas por outras janelas do aplicativo desktop.
 */
export async function ouvirAtualizacaoDeDados(
  cb: (evento: EventoAtualizacaoDados) => void,
): Promise<() => void> {
  if (!ehDesktop()) {
    ouvintesLocais.add(cb);
    return () => {
      ouvintesLocais.delete(cb);
    };
  }

  return ouvirEventoDesktop<EventoAtualizacaoDados>(EVENTO_ATUALIZACAO_DADOS, cb);
}
