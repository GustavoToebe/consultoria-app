import type { Sessao } from '../api/tipos';
import { exercicioParaVoltar } from './treinoEmAndamento';

/**
 * Treino em andamento fora do app (04/12; `docs/planos/treino-fora-do-app.md`): notificação fixa do treino, aviso de fim
 * do descanso e as preferências do aluno sobre isso. Aqui mora só a regra pura (o que mostrar, quando agendar, qual
 * canal); a camada do Android está em `aluno/treinoForaDoApp`. Tudo vale só neste aparelho; nada vai à API nem a log.
 */

export type IntensidadeDaVibracao = 'FORTE' | 'MEDIA' | 'FRACA' | 'SEM';
export const INTENSIDADES_DA_VIBRACAO: readonly IntensidadeDaVibracao[] = ['FORTE', 'MEDIA', 'FRACA', 'SEM'];
export const VIBRACAO_PADRAO: IntensidadeDaVibracao = 'MEDIA';

/** Onde o aviso do fim do descanso aparece: por cima da tela (heads-up), só na barra de notificações ou não aparece. */
export type AvisoDoDescanso = 'POR_CIMA' | 'SO_BARRA' | 'DESLIGADO';
export const AVISOS_DO_DESCANSO: readonly AvisoDoDescanso[] = ['POR_CIMA', 'SO_BARRA', 'DESLIGADO'];

/** O trecho das `Preferencias` que esta frente lê (a `vibracao` fica no topo delas, porque também vale dentro do app). */
export interface PreferenciasDoTreinoFora {
  /** Notificação fixa enquanto o treino está em andamento. */
  notificacaoDoTreino: boolean;
  /** Carga e repetições na notificação (e na tela de bloqueio); desligado mostra só exercício e "Série X de Y". */
  cargaNoBloqueio: boolean;
  /** Botão "Concluir série" na notificação fixa. */
  botaoConcluirSerie: boolean;
  avisoDoDescanso: AvisoDoDescanso;
  /** Som do aviso do fim do descanso (o do canal: no Android 8+ só muda trocando de canal). */
  somDoAviso: boolean;
  /** Barra "Treino em andamento" dentro do app. */
  barraNoApp: boolean;
  vibracao: IntensidadeDaVibracao;
}

export const PREFERENCIAS_DO_TREINO_FORA_PADRAO: PreferenciasDoTreinoFora = {
  notificacaoDoTreino: true,
  cargaNoBloqueio: true,
  botaoConcluirSerie: true,
  avisoDoDescanso: 'POR_CIMA',
  somDoAviso: true,
  barraNoApp: true,
  vibracao: VIBRACAO_PADRAO,
};

/** Padrão de vibração do canal do Android (espera, vibra, espera, vibra...); `null` = sem vibração. */
export function padraoDeVibracao(i: IntensidadeDaVibracao): number[] | null {
  switch (i) {
    case 'FORTE': return [0, 500, 150, 500, 150, 500];
    case 'MEDIA': return [0, 250, 120, 250];
    case 'FRACA': return [0, 120];
    default: return null;
  }
}

export type PassoDoHaptico = { estilo: 'Light' | 'Medium' | 'Heavy' | 'Success'; esperaMs: number };

/**
 * Vibração dentro do app, um padrão por intensidade: `leve` (marcar a série) e `sucesso` (última série, fim do descanso).
 * `SEM` não vibra. Falta de suporte nunca impede o registro (quem toca é o `ui/vibrar`).
 */
export function passosDoHaptico(i: IntensidadeDaVibracao, tipo: 'leve' | 'sucesso'): PassoDoHaptico[] {
  if (i === 'SEM') return [];
  if (tipo === 'leve') return [{ estilo: i === 'FORTE' ? 'Heavy' : i === 'MEDIA' ? 'Medium' : 'Light', esperaMs: 0 }];
  if (i === 'FRACA') return [{ estilo: 'Success', esperaMs: 0 }];
  const forte = i === 'FORTE';
  return [
    { estilo: 'Success', esperaMs: 0 },
    { estilo: forte ? 'Heavy' : 'Medium', esperaMs: 150 },
    ...(forte ? [{ estilo: 'Heavy' as const, esperaMs: 150 }] : []),
  ];
}

/** Canal do aviso de fim do descanso. Importância, som e vibração não mudam depois de criado: cada combinação é um canal. */
export interface CanalDoAvisoDeDescanso {
  id: string;
  nome: string;
  importancia: 'ALTA' | 'PADRAO';
  som: boolean;
  vibracao: number[] | null;
}

export const CANAL_DO_TREINO_EM_ANDAMENTO = { id: 'treino-em-andamento', nome: 'Treino em andamento' } as const;

const ROTULO_DA_VIBRACAO: Record<IntensidadeDaVibracao, string> = { FORTE: 'vibração forte', MEDIA: 'vibração média', FRACA: 'vibração fraca', SEM: 'sem vibração' };

/**
 * Canal do aviso conforme a preferência (`null` com o aviso desligado). O id é determinístico e **nunca reaproveitado com
 * outra configuração** (o Android restaura as definições antigas de um canal apagado e recriado com o mesmo id). O app só
 * cria o canal em uso; o aluno também ajusta tudo nas configurações do Android.
 */
export function canalDoAvisoDeDescanso(p: Pick<PreferenciasDoTreinoFora, 'avisoDoDescanso' | 'somDoAviso' | 'vibracao'>): CanalDoAvisoDeDescanso | null {
  if (p.avisoDoDescanso === 'DESLIGADO') return null;
  const alta = p.avisoDoDescanso === 'POR_CIMA';
  const vib = p.vibracao.toLowerCase();
  return {
    id: `fim-do-descanso-${alta ? 'alta' : 'barra'}-${p.somDoAviso ? 'som' : 'mudo'}-${vib}`,
    nome: `Fim do descanso (${alta ? 'por cima da tela' : 'só na barra'}, ${p.somDoAviso ? 'com som' : 'sem som'}, ${ROTULO_DA_VIBRACAO[p.vibracao]})`,
    importancia: alta ? 'ALTA' : 'PADRAO',
    som: p.somDoAviso,
    vibracao: padraoDeVibracao(p.vibracao),
  };
}

/** O que a tela do exercício publica sobre a série ativa (a próxima por fazer); `carga` e `repeticoes` já saem como a tela os mostra. */
export interface SerieEmFoco {
  sessaoUid: string;
  data: string;
  exercicioUid: string;
  exercicioNome: string;
  /** 1 a `totalDeSeries`. */
  serieNumero: number;
  totalDeSeries: number;
  /** "70 kg" ou "6 placas"; `null` quando a tela não mostra carga (nunca inventada). */
  carga: string | null;
  repeticoes: string | null;
}

/**
 * Sem a tela do exercício aberta (app reaberto): a primeira série por fazer do exercício em que o aluno parou
 * (`exercicioParaVoltar`, o mesmo da barra), sem carga. `null` com tudo feito.
 */
export function serieEmFocoDeReserva(sessao: Pick<Sessao, 'uid' | 'exercicios'>, data: string, feita: (serieUid: string) => boolean): SerieEmFoco | null {
  const uid = exercicioParaVoltar(sessao, feita);
  const exercicio = sessao.exercicios.find((e) => e.uid === uid && e.series.some((s) => !feita(s.uid)));
  if (!exercicio) return null;
  const indice = exercicio.series.findIndex((s) => !feita(s.uid));
  return {
    sessaoUid: sessao.uid, data, exercicioUid: exercicio.uid, exercicioNome: exercicio.nome,
    serieNumero: indice + 1, totalDeSeries: exercicio.series.length, carga: null, repeticoes: null,
  };
}

const textoDaSerie = (s: SerieEmFoco) => `Série ${s.serieNumero} de ${s.totalDeSeries}`;
const textoDaCarga = (s: SerieEmFoco, comCarga: boolean) => {
  if (!comCarga || !s.carga) return null;
  return s.repeticoes ? `${s.carga} × ${s.repeticoes}` : s.carga;
};

/** "15:34" no horário do aparelho. */
export function horaDoAparelho(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const ACOES_DA_NOTIFICACAO = { concluirSerie: 'concluir-serie', proximaSerie: 'proxima-serie', mais30: 'mais-30' } as const;
export const CATEGORIAS_DA_NOTIFICACAO = { treino: 'treino-com-botao', fimDoDescanso: 'fim-do-descanso' } as const;
/** Segundos que o "+30 s" soma ao descanso. */
export const MAIS_DO_DESCANSO_SEGUNDOS = 30;

export const idDaNotificacaoFixa = (usuarioId: string) => `treinos:treino-em-andamento:${usuarioId}`;
export const idDoAvisoDeDescanso = (usuarioId: string) => `treinos:fim-do-descanso:${usuarioId}`;

export interface ConteudoDaNotificacao {
  titulo: string;
  corpo: string;
  /** Categoria com botões (ver `CATEGORIAS_DA_NOTIFICACAO`); `null` = sem botão. */
  categoria: string | null;
}

/** A notificação fixa: exercício, "Série 2 de 4" e "70 kg × 9"; no descanso, "Descanso até 15:34" e a série seguinte. */
export function conteudoDaNotificacaoFixa({ serie, descansoAte, preferencias }: {
  serie: SerieEmFoco;
  descansoAte: number | null;
  preferencias: Pick<PreferenciasDoTreinoFora, 'cargaNoBloqueio' | 'botaoConcluirSerie'>;
}): ConteudoDaNotificacao {
  const carga = textoDaCarga(serie, preferencias.cargaNoBloqueio);
  const linhas = descansoAte !== null
    ? [`Descanso até ${horaDoAparelho(descansoAte)}`, `Próxima: ${[textoDaSerie(serie), carga].filter(Boolean).join(' · ')}`]
    : [textoDaSerie(serie), ...(carga ? [carga] : [])];
  return {
    titulo: serie.exercicioNome,
    corpo: linhas.join('\n'),
    categoria: preferencias.botaoConcluirSerie ? CATEGORIAS_DA_NOTIFICACAO.treino : null,
  };
}

/** O aviso do fim do descanso: "Descanso acabou às 15:34 · Próximo: Série 3 de 4" (com os botões Próxima série e +30 s). */
export function conteudoDoAvisoDeDescanso({ serie, terminaEm, preferencias }: {
  serie: SerieEmFoco;
  terminaEm: number;
  preferencias: Pick<PreferenciasDoTreinoFora, 'cargaNoBloqueio'>;
}): ConteudoDaNotificacao {
  const carga = textoDaCarga(serie, preferencias.cargaNoBloqueio);
  return {
    titulo: `Descanso acabou às ${horaDoAparelho(terminaEm)}`,
    corpo: `Próximo: ${[textoDaSerie(serie), serie.exercicioNome, carga].filter(Boolean).join(' · ')}`,
    categoria: CATEGORIAS_DA_NOTIFICACAO.fimDoDescanso,
  };
}

export interface PlanoDeNotificacoes {
  fixa: ConteudoDaNotificacao | null;
  fim: { quandoMs: number; conteudo: ConteudoDaNotificacao; canal: CanalDoAvisoDeDescanso } | null;
}

/**
 * Quais notificações existem agora. Sem treino em andamento (inclui "Concluir treino" desligado pela consultoria, que
 * nunca deixa o treino ficar "em andamento"), sem permissão ou sem série em foco: nenhuma. O aviso do fim do descanso só
 * vale com descanso por vir; a notificação fixa vale com a preferência ligada, independente do aviso.
 */
export function planoDeNotificacoes({ emAndamento, permitido, serie, descansoTerminaEm, agora, preferencias }: {
  emAndamento: boolean;
  permitido: boolean;
  serie: SerieEmFoco | null;
  descansoTerminaEm: number | null;
  agora: number;
  preferencias: PreferenciasDoTreinoFora;
}): PlanoDeNotificacoes {
  if (!emAndamento || !permitido || !serie) return { fixa: null, fim: null };
  const descansando = descansoTerminaEm !== null && descansoTerminaEm > agora;
  const canal = canalDoAvisoDeDescanso(preferencias);
  return {
    fixa: preferencias.notificacaoDoTreino
      ? conteudoDaNotificacaoFixa({ serie, descansoAte: descansando ? descansoTerminaEm : null, preferencias })
      : null,
    fim: descansando && canal
      ? { quandoMs: descansoTerminaEm, conteudo: conteudoDoAvisoDeDescanso({ serie, terminaEm: descansoTerminaEm, preferencias }), canal }
      : null,
  };
}

/** Texto estável do plano: só reapresenta a notificação quando algo mudou (nova apresentação com o mesmo id pode alertar de novo). */
export const assinaturaDoPlano = (p: PlanoDeNotificacoes): string => JSON.stringify(p);

/** `data` das notificações locais desta frente (o tratador do primeiro plano e o toque leem `tipo`). */
export type TipoDaNotificacaoDoTreino = 'treino-fixa' | 'treino-fim-do-descanso';

/**
 * Notificação recebida com o app **aberto**: o aviso de fim do descanso não aparece (a barra e a vibração do app já
 * avisam; senão a pessoa sentiria as duas), a fixa só entra na lista, sem alerta, e as demais mantêm o que já faziam
 * (banner, sem som). Único tratador do aluno: `setNotificationHandler` guarda só o último.
 */
export function comportamentoNoPrimeiroPlano(tipo: unknown): { shouldShowBanner: boolean; shouldShowList: boolean; shouldPlaySound: boolean; shouldSetBadge: boolean } {
  const nada = { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false };
  if (tipo === 'treino-fim-do-descanso') return nada;
  if (tipo === 'treino-fixa') return { ...nada, shouldShowList: true };
  return { ...nada, shouldShowBanner: true, shouldShowList: true };
}

export type ReacaoAoToque =
  | { tipo: 'ABRIR_NO_TREINO' }
  | { tipo: 'MAIS_DESCANSO'; segundos: number }
  | { tipo: 'IGNORAR' };

/**
 * O que um toque faz. Corpo da notificação, "Concluir série" e "Próxima série" abrem a execução no exercício em foco
 * agora (nunca no que estava gravado na notificação); "+30 s" estende o descanso sem abrir o app. Decisão ★: o
 * "Concluir série" não marca sozinho, porque só a tela do exercício conhece o rascunho, a sugestão de carga e as regras do ✓.
 */
export function reacaoAoToque(data: unknown, acao: string): ReacaoAoToque {
  const tipo = data && typeof data === 'object' ? (data as { tipo?: unknown }).tipo : undefined;
  if (tipo !== 'treino-fixa' && tipo !== 'treino-fim-do-descanso') return { tipo: 'IGNORAR' };
  if (acao === ACOES_DA_NOTIFICACAO.mais30) return { tipo: 'MAIS_DESCANSO', segundos: MAIS_DO_DESCANSO_SEGUNDOS };
  return { tipo: 'ABRIR_NO_TREINO' };
}
