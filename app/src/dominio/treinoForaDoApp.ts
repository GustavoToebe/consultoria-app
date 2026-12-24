import type { Sessao } from '../api/tipos';
import { contraste } from '../tema/tokens';
import { AJUSTE_DO_DESCANSO_SEGUNDOS } from './descanso';
import { exercicioParaVoltar, type SerieOpcional } from './treinoEmAndamento';

/**
 * Treino em andamento fora do app (04/12; `docs/planos/treino-fora-do-app.md` e, desde 08/12,
 * `docs/planos/notificacao-treino-ao-vivo.md`): a notificação fixa ao vivo (cartão do módulo nativo do Android, que conta
 * Tempo e Descanso sozinho), o aviso de fim do descanso (`expo-notifications`) e as preferências do aluno sobre isso. Aqui
 * mora só a regra pura (o que mostrar, quando agendar, qual canal); a camada do Android está em `aluno/treinoForaDoApp`.
 * Tudo vale só neste aparelho; nada vai à API nem a log.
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
  /** Carga, repetições e Volume na notificação (e na tela de bloqueio); desligado mostra só exercício e "Série X de Y". */
  cargaNoBloqueio: boolean;
  /** Botões da notificação fixa: "Concluir série" e, no descanso, "+15 s" e "Pular descanso". */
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
export function serieEmFocoDeReserva(sessao: Pick<Sessao, 'uid' | 'exercicios'>, data: string, feita: (serieUid: string) => boolean, opcional: SerieOpcional = () => false): SerieEmFoco | null {
  const uid = exercicioParaVoltar(sessao, feita, opcional);
  const exercicio = sessao.exercicios.find((e) => e.uid === uid);
  const indice = exercicio ? exercicio.series.findIndex((s) => !feita(s.uid) && !opcional(s, exercicio)) : -1;
  if (!exercicio || indice === -1) return null;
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

/**
 * Ids das ações: as do aviso de fim do descanso (`proxima-serie`, `mais-30`) e as que o módulo nativo devolve no toque da
 * fixa (`abrir` no corpo, `concluir-serie`, `mais-15`, `pular`).
 */
export const ACOES_DA_NOTIFICACAO = {
  abrir: 'abrir', concluirSerie: 'concluir-serie', mais15: 'mais-15', pular: 'pular', proximaSerie: 'proxima-serie', mais30: 'mais-30',
} as const;
export const CATEGORIAS_DA_NOTIFICACAO = { fimDoDescanso: 'fim-do-descanso' } as const;
/** Segundos que o "+30 s" do aviso soma ao descanso. */
export const MAIS_DO_DESCANSO_SEGUNDOS = 30;

/** Id da fixa antiga do `expo-notifications`: só para dispensá-la de quem atualiza o app com ela na barra. */
export const idDaNotificacaoFixa = (usuarioId: string) => `treinos:treino-em-andamento:${usuarioId}`;
export const idDoAvisoDeDescanso = (usuarioId: string) => `treinos:fim-do-descanso:${usuarioId}`;

export interface ConteudoDaNotificacao {
  titulo: string;
  corpo: string;
  /** Categoria com botões (ver `CATEGORIAS_DA_NOTIFICACAO`); `null` = sem botão. */
  categoria: string | null;
}

/** Vermelho do símbolo do Overtraining (o mesmo `VERMELHO_MARCA` de `ui/MarcaDoProduto`, que não pode entrar no domínio). */
export const VERMELHO_OVERTRAINING = '#F2050B';
/** Fundo do cartão escuro que o módulo nativo desenha dentro da notificação. */
export const FUNDO_DO_CARTAO_AO_VIVO = '#121212';

/** A cor da marca da consultoria se for #RRGGBB com pelo menos 3:1 sobre o cartão; senão o vermelho do Overtraining (D7). */
export function corDeDestaqueAoVivo(corDaMarca: string | null): string {
  const cor = corDaMarca?.trim() ?? '';
  return /^#[0-9a-f]{6}$/i.test(cor) && contraste(cor, FUNDO_DO_CARTAO_AO_VIVO) >= 3 ? cor : VERMELHO_OVERTRAINING;
}

/**
 * Live Update do Android 16 (D9 do plano): o módulo só tenta promover a fixa quando isto é `true`. Desligado porque, num Android 16
 * que oferece a promoção, a fixa sairia simples (sem o cartão escuro e os três números) e nada foi conferido em aparelho. Ligar
 * depois de conferir num aparelho que promova; é só JS, sai por OTA.
 */
export const PROMOVER_NO_ANDROID_16 = false;

export type ModoDaNotificacaoAoVivo = 'SERIE' | 'DESCANSO' | 'HORA_DA_SERIE';

/** O JSON que vai ao módulo nativo para publicar a fixa. */
export interface NotificacaoAoVivo {
  modo: ModoDaNotificacaoAoVivo;
  /** Linha de cima: nome do treino; em HORA_DA_SERIE, "Hora da série 2". */
  titulo: string;
  /** "Série 2 de 7". */
  selo: string;
  /** "Supino reto com barra · 50 kg × 10"; sem carga se a preferência cargaNoBloqueio estiver desligada ou a tela não mostrar carga. */
  exercicio: string;
  /** Início do treino (ms, relógio de parede) para o Tempo contar sozinho; null = "—". */
  inicioDoTreinoMs: number | null;
  /** Só em DESCANSO: instante de término (ms, relógio de parede); null nos outros. */
  descansoTerminaEmMs: number | null;
  /** "3.450 kg"; null = bloco Volume oculto (sem carga registrada ou cargaNoBloqueio desligada). */
  volume: string | null;
  /** "#RRGGBB" (`corDeDestaqueAoVivo`). */
  corDeDestaque: string;
  botoes: { concluirSerie: boolean; ajustarDescanso: boolean };
  /** Texto estático para leitor de tela (contentText/contentDescription). */
  descricao: string;
  /** Pede ao módulo o ramo "Live Update" do Android 16 (`PROMOVER_NO_ANDROID_16`); o módulo ainda confere versão e permissão. */
  promover: boolean;
  /** Só em DESCANSO: a notificação para a qual o módulo troca quando o descanso acaba (modo HORA_DA_SERIE, sem descansoTerminaEmMs, sem aoTerminar). null nos outros. */
  aoTerminar: NotificacaoAoVivo | null;
}

/** "1 minuto e 30 segundos", "2 minutos", "30 segundos" (o `duracaoFalada` do treino não fala segundos). */
function tempoFalado(segundos: number): string {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  const minutos = m ? `${m} ${m === 1 ? 'minuto' : 'minutos'}` : '';
  const segs = s || !m ? `${s} ${s === 1 ? 'segundo' : 'segundos'}` : '';
  return [minutos, segs].filter(Boolean).join(' e ');
}

/**
 * A fixa ao vivo. Descanso por vir = DESCANSO (com a troca para HORA_DA_SERIE já pronta em `aoTerminar`, que o módulo
 * aplica no alarme); descanso que já acabou = HORA_DA_SERIE; sem descanso = SERIE. Carga e Volume só com `cargaNoBloqueio`
 * (D8: a tela de bloqueio não ganha dado novo sem ela); `botaoConcluirSerie` governa os três botões.
 */
export function notificacaoAoVivo(p: {
  treino: string;
  serie: SerieEmFoco;
  inicioDoTreinoMs: number | null;
  descansoTerminaEm: number | null;
  agora: number;
  volume: string | null;
  corDaMarca: string | null;
  preferencias: Pick<PreferenciasDoTreinoFora, 'cargaNoBloqueio' | 'botaoConcluirSerie'>;
}): NotificacaoAoVivo {
  const { serie, agora, preferencias } = p;
  const fim = p.descansoTerminaEm ?? agora;
  const modo: ModoDaNotificacaoAoVivo = p.descansoTerminaEm === null ? 'SERIE' : fim > agora ? 'DESCANSO' : 'HORA_DA_SERIE';
  const descansando = modo === 'DESCANSO';
  const carga = textoDaCarga(serie, preferencias.cargaNoBloqueio);
  const cargaFalada = carga ? `, ${serie.repeticoes ? `${serie.carga} por ${serie.repeticoes}` : serie.carga}` : '';
  const serieFalada = `série ${serie.serieNumero} de ${serie.totalDeSeries}`;
  const descricao = modo === 'SERIE'
    ? `Treino em andamento. ${serie.exercicioNome}, ${serieFalada}${cargaFalada}.`
    : descansando
      ? `Descanso de ${tempoFalado(Math.ceil((fim - agora) / 1000))}, termina às ${horaDoAparelho(fim)}. Próxima: ${serie.exercicioNome}, ${serieFalada}${cargaFalada}.`
      : `Descanso acabou. Hora da ${serieFalada}: ${serie.exercicioNome}${cargaFalada}.`;
  return {
    modo,
    titulo: modo === 'HORA_DA_SERIE' ? `Hora da série ${serie.serieNumero}` : p.treino,
    selo: textoDaSerie(serie),
    exercicio: [serie.exercicioNome, carga].filter(Boolean).join(' · '),
    inicioDoTreinoMs: p.inicioDoTreinoMs,
    descansoTerminaEmMs: descansando ? fim : null,
    volume: preferencias.cargaNoBloqueio && p.volume && p.volume !== '—' ? p.volume : null,
    corDeDestaque: corDeDestaqueAoVivo(p.corDaMarca),
    botoes: { concluirSerie: preferencias.botaoConcluirSerie, ajustarDescanso: preferencias.botaoConcluirSerie && descansando },
    descricao,
    promover: PROMOVER_NO_ANDROID_16,
    aoTerminar: descansando ? notificacaoAoVivo({ ...p, agora: fim }) : null,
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
  /** A fixa ao vivo, publicada pelo módulo nativo. */
  fixa: NotificacaoAoVivo | null;
  /** O aviso do fim do descanso, agendado pelo `expo-notifications`. */
  fim: { quandoMs: number; conteudo: ConteudoDaNotificacao; canal: CanalDoAvisoDeDescanso } | null;
}

/**
 * Quais notificações existem agora. Sem treino em andamento (inclui "Concluir treino" desligado pela consultoria, que
 * nunca deixa o treino ficar "em andamento"), sem permissão ou sem série em foco: nenhuma. O aviso do fim do descanso só
 * vale com descanso por vir; a notificação fixa vale com a preferência ligada, independente do aviso.
 */
export function planoDeNotificacoes({ emAndamento, permitido, serie, descansoTerminaEm, agora, preferencias, treino, inicioDoTreinoMs, volume, corDaMarca }: {
  emAndamento: boolean;
  permitido: boolean;
  serie: SerieEmFoco | null;
  descansoTerminaEm: number | null;
  agora: number;
  preferencias: PreferenciasDoTreinoFora;
  treino: string;
  inicioDoTreinoMs: number | null;
  volume: string | null;
  corDaMarca: string | null;
}): PlanoDeNotificacoes {
  if (!emAndamento || !permitido || !serie) return { fixa: null, fim: null };
  const descansando = descansoTerminaEm !== null && descansoTerminaEm > agora;
  const canal = canalDoAvisoDeDescanso(preferencias);
  return {
    fixa: preferencias.notificacaoDoTreino
      ? notificacaoAoVivo({ treino, serie, inicioDoTreinoMs, descansoTerminaEm, agora, volume, corDaMarca, preferencias })
      : null,
    fim: descansando && canal
      ? { quandoMs: descansoTerminaEm, conteudo: conteudoDoAvisoDeDescanso({ serie, terminaEm: descansoTerminaEm, preferencias }), canal }
      : null,
  };
}

/** Texto estável do plano: só reapresenta a notificação quando algo mudou (nova apresentação com o mesmo id pode alertar de novo). */
export const assinaturaDoPlano = (p: PlanoDeNotificacoes): string => JSON.stringify(p);

/** `data` das notificações locais desta frente no `expo-notifications` (só o aviso; a fixa é do módulo nativo). */
export type TipoDaNotificacaoDoTreino = 'treino-fim-do-descanso';

/**
 * Notificação recebida com o app **aberto**: o aviso de fim do descanso não aparece (a barra e a vibração do app já
 * avisam; senão a pessoa sentiria as duas) e as demais mantêm o que já faziam (banner, sem som). Único tratador do
 * aluno: `setNotificationHandler` guarda só o último.
 */
export function comportamentoNoPrimeiroPlano(tipo: unknown): { shouldShowBanner: boolean; shouldShowList: boolean; shouldPlaySound: boolean; shouldSetBadge: boolean } {
  const nada = { shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false };
  if (tipo === 'treino-fim-do-descanso') return nada;
  return { ...nada, shouldShowBanner: true, shouldShowList: true };
}

export type ReacaoAoToque =
  | { tipo: 'ABRIR_NO_TREINO' }
  | { tipo: 'MAIS_DESCANSO'; segundos: number }
  | { tipo: 'PULAR_DESCANSO' }
  | { tipo: 'IGNORAR' };

/**
 * Toque no aviso de fim do descanso: corpo e "Próxima série" abrem a execução no exercício em foco agora (nunca no que
 * estava gravado na notificação); "+30 s" estende o descanso sem abrir o app.
 */
export function reacaoAoToque(data: unknown, acao: string): ReacaoAoToque {
  const tipo = data && typeof data === 'object' ? (data as { tipo?: unknown }).tipo : undefined;
  if (tipo !== 'treino-fim-do-descanso') return { tipo: 'IGNORAR' };
  if (acao === ACOES_DA_NOTIFICACAO.mais30) return { tipo: 'MAIS_DESCANSO', segundos: MAIS_DO_DESCANSO_SEGUNDOS };
  return { tipo: 'ABRIR_NO_TREINO' };
}

/**
 * Toque na fixa ao vivo (a ação vem do módulo nativo): corpo e "Concluir série" abrem a execução no exercício em foco;
 * "+15 s" e "Pular descanso" mexem no descanso sem abrir o app. Decisão ★ (D4): o "Concluir série" não marca sozinho,
 * porque só a tela do exercício conhece o rascunho, a sugestão de carga e as regras do ✓.
 */
export function reacaoAoToqueNativo(acao: string): ReacaoAoToque {
  switch (acao) {
    case ACOES_DA_NOTIFICACAO.abrir:
    case ACOES_DA_NOTIFICACAO.concluirSerie: return { tipo: 'ABRIR_NO_TREINO' };
    case ACOES_DA_NOTIFICACAO.mais15: return { tipo: 'MAIS_DESCANSO', segundos: AJUSTE_DO_DESCANSO_SEGUNDOS };
    case ACOES_DA_NOTIFICACAO.pular: return { tipo: 'PULAR_DESCANSO' };
    default: return { tipo: 'IGNORAR' };
  }
}
