import { dataEmBrasilia, horaEmBrasilia, horaValida, instanteDeBrasilia } from './agendaPresencial';
import { DURACAO_MAXIMA_SEGUNDOS, DURACAO_MINIMA_SEGUNDOS, duracaoDoTreino, FOLGA_DO_INICIO_MS } from './conclusaoDoTreino';
import { dataParaTela, somarDias } from './formatos';
import {
  FOTOS_MAXIMAS_POR_TREINO, MOTIVO_FALHOU, validarMidia, VIDEO_BYTES_MAXIMOS, VIDEO_SEGUNDOS_MAXIMOS, type MidiaPendente, type TipoDeMidia,
} from './midiaDoTreino';

/**
 * Regras puras da tela "Salvar treino" (`docs/planos/execucao-e-fim-do-treino-30-11.md`, F3): nome do registro, início
 * editável (D2: só o dia do treino ou a véspera, em Brasília, nunca no futuro), fim estimado e os limites da mídia (D6) com
 * os textos que a tela mostra. A validação do registro em si é a `validarConclusao`; aqui só o que a tela monta antes dela.
 */

/** O que a tela manda: em branco ou igual ao nome da sessão = nulo (o registro usa o da sessão). */
export function nomeDoRegistro(texto: string, nomeDaSessao: string): string | null {
  const limpo = texto.trim();
  return limpo === '' || limpo === nomeDaSessao.trim() ? null : limpo;
}

/** Os dois dias que o início aceita: o do treino e a véspera (o treino que atravessa a meia-noite). */
export function opcoesDoDiaDoInicio(data: string): { valor: string; rotulo: string }[] {
  const curto = (d: string) => dataParaTela(d).slice(0, 5);
  const vespera = somarDias(data, -1);
  return [
    { valor: data, rotulo: `Dia do treino (${curto(data)})` },
    { valor: vespera, rotulo: `Véspera (${curto(vespera)})` },
  ];
}

/**
 * Campos de início ao abrir: o instante conhecido em dia e hora de Brasília. Sem início, ou com um início fora dos dois dias
 * aceitos, o dia é o do treino e a hora fica vazia (nada inventado).
 */
export function camposDoInicio(inicioIso: string | null, data: string): { dia: string; hora: string } {
  if (!inicioIso || Number.isNaN(Date.parse(inicioIso))) return { dia: data, hora: '' };
  const dia = dataEmBrasilia(inicioIso);
  return dia === data || dia === somarDias(data, -1) ? { dia, hora: horaEmBrasilia(inicioIso) } : { dia: data, hora: '' };
}

export const ERRO_DA_HORA = 'Informe uma hora de 00:00 a 23:59, como 18:30.';

/** Dia e hora (Brasília) → instante ISO; hora vazia = sem início; hora malformada = `erro`. */
export function inicioDosCampos(dia: string, hora: string): { inicioEm: string | null } | { erro: string } {
  const h = hora.trim();
  if (h === '') return { inicioEm: null };
  return horaValida(h) ? { inicioEm: instanteDeBrasilia(dia, h) } : { erro: ERRO_DA_HORA };
}

/** "Fim estimado: 19:42" (com "de 01/12" se virou o dia); sem início ou sem duração, nada. */
export function textoDoFimEstimado(inicioIso: string | null, segundos: number | null): string | null {
  if (!inicioIso || segundos == null || !(segundos > 0) || Number.isNaN(Date.parse(inicioIso))) return null;
  const fim = new Date(Date.parse(inicioIso) + segundos * 1000);
  const dia = dataEmBrasilia(fim);
  const outroDia = dia !== dataEmBrasilia(inicioIso) ? ` de ${dataParaTela(dia).slice(0, 5)}` : '';
  return `Fim estimado: ${horaEmBrasilia(fim)}${outroDia}`;
}

export const ERRO_DO_FIM = 'Com esse início, o treino terminaria depois de agora. Ajuste o início ou a duração.';

/** Início + duração não pode passar de agora (com a mesma folga de 5 min do início). */
export function problemaDoFim(inicioIso: string | null, segundos: number | null, agora: Date): string | null {
  if (!inicioIso || segundos == null) return null;
  const inicio = Date.parse(inicioIso);
  return !Number.isNaN(inicio) && inicio + segundos * 1000 > agora.getTime() + FOLGA_DO_INICIO_MS ? ERRO_DO_FIM : null;
}

/** Foto ou vídeo escolhido na tela, antes de entrar na fila (`arquivo` só na web). */
export interface MidiaEscolhida {
  id: string;
  tipo: TipoDeMidia;
  uri: string;
  tamanho: number;
  duracaoSegundos: number | null;
  arquivo: Blob | null;
}

export const VIDEO_MUITO_GRANDE = `Vídeo muito grande. Escolha um de até ${VIDEO_SEGUNDOS_MAXIMOS} segundos.`;
export const VIDEO_SEM_DURACAO = 'Não deu para saber a duração do vídeo. Escolha outro.';

/**
 * Duração do seletor em segundos: o `expo-image-picker` devolve milissegundos no celular e segundos na web
 * (`video.duration`). Sem valor ou zero = desconhecida.
 */
export function segundosDoVideo(duracao: number | null | undefined, web: boolean): number | null {
  if (duracao == null || !(duracao > 0)) return null;
  return web ? duracao : duracao / 1000;
}

/** O que já está na tela: quantas fotos e se há vídeo. */
export function contagemDaMidia(midias: readonly Pick<MidiaEscolhida, 'tipo'>[]): { fotos: number; video: boolean } {
  return { fotos: midias.filter((m) => m.tipo === 'FOTO').length, video: midias.some((m) => m.tipo === 'VIDEO') };
}

/** Fotos que ainda cabem (até 4) e se cabe o vídeo (um). */
export function vagasDaMidia(midias: readonly Pick<MidiaEscolhida, 'tipo'>[]): { fotos: number; video: boolean } {
  const c = contagemDaMidia(midias);
  return { fotos: Math.max(0, FOTOS_MAXIMAS_POR_TREINO - c.fotos), video: !c.video };
}

/** "2 de 4 fotos · 1 de 1 vídeo". */
export function textoDaMidia(midias: readonly Pick<MidiaEscolhida, 'tipo'>[]): string {
  const c = contagemDaMidia(midias);
  return `${c.fotos} de ${FOTOS_MAXIMAS_POR_TREINO} fotos · ${c.video ? 1 : 0} de 1 vídeo`;
}

/**
 * Pode entrar? Os limites são os da fila (`validarMidia`); vídeo longo ou pesado demais vira uma frase só, a que o aluno
 * entende ("escolha um de até 30 segundos"), e duração desconhecida pede outro vídeo.
 */
export function problemaDaMidia(m: Pick<MidiaEscolhida, 'tipo' | 'tamanho' | 'duracaoSegundos'>, jaNaTela: readonly Pick<MidiaEscolhida, 'tipo'>[]): string | null {
  if (m.tipo === 'VIDEO') {
    if (m.tamanho > VIDEO_BYTES_MAXIMOS || (m.duracaoSegundos != null && m.duracaoSegundos > VIDEO_SEGUNDOS_MAXIMOS)) return VIDEO_MUITO_GRANDE;
    if (m.duracaoSegundos == null) return VIDEO_SEM_DURACAO;
  }
  return validarMidia(m, contagemDaMidia(jaNaTela));
}

/**
 * Texto da confirmação do "Descartar treino" do Salvar treino: o descarte apaga TODAS as séries marcadas e as notas dos
 * exercícios daquele treino (`descartarTreino` do aparelho). A frase diz quantas séries (decisão do Gustavo, 15/12), as
 * notas só quando há e a mídia escolhida na tela (sai com o rascunho), quando há, e que não dá para desfazer.
 */
export function mensagemDoDescarte(series: number, notas: number, comMidia = false): string {
  const marcadas = series === 1 ? 'A série marcada neste treino será apagada.' : series > 1 ? `Todas as ${series} séries marcadas neste treino serão apagadas.` : 'Nenhuma série foi marcada neste treino.';
  const dasNotas = notas === 1 ? ' A nota do exercício também sai.' : notas > 1 ? ` As ${notas} notas dos exercícios também saem.` : '';
  return `${marcadas}${dasNotas}${comMidia ? ' As fotos e o vídeo escolhidos também saem.' : ''} Não dá para desfazer.`;
}

/** "1 foto", "2 fotos", "1 vídeo", "2 fotos e 1 vídeo". */
function quantasMidias(itens: readonly Pick<MidiaPendente, 'tipo'>[]): string {
  const fotos = itens.filter((m) => m.tipo === 'FOTO').length;
  const videos = itens.length - fotos;
  const partes = [
    fotos ? `${fotos} ${fotos === 1 ? 'foto' : 'fotos'}` : '',
    videos ? `${videos} ${videos === 1 ? 'vídeo' : 'vídeos'}` : '',
  ].filter(Boolean);
  return partes.join(' e ');
}

export interface FalhaDaMidia {
  id: string;
  /** "Foto 1", "Foto 2", "Vídeo" (na ordem em que entraram na fila). */
  nome: string;
  motivo: string;
  /** Só a falha de envio repetível volta à fila; arquivo recusado ou que sumiu do aparelho não melhora tentando de novo. */
  podeTentar: boolean;
}

export interface EstadoDaFilaDeMidia {
  /** "2 fotos e 1 vídeo aguardando envio." ou nada. */
  pendentes: string | null;
  falhas: FalhaDaMidia[];
  /** "1 foto não foi enviada." / "2 fotos e 1 vídeo não foram enviados." ou nada. */
  tituloDasFalhas: string | null;
}

/** Estado da mídia de um treino na fila do aparelho, para a tela mostrar o que espera e o que não enviou. */
export function estadoDaFilaDeMidia(midias: readonly Pick<MidiaPendente, 'id' | 'tipo' | 'estado' | 'motivo'>[]): EstadoDaFilaDeMidia {
  let fotos = 0;
  const nomes = new Map(midias.map((m) => [m.id, m.tipo === 'FOTO' ? `Foto ${++fotos}` : 'Vídeo']));
  const esperando = midias.filter((m) => m.estado === 'aguardando' || m.estado === 'enviando');
  const falharam = midias.filter((m) => m.estado === 'falhou');
  const soFotos = falharam.every((m) => m.tipo === 'FOTO');
  const umaSo = falharam.length === 1;
  return {
    pendentes: esperando.length ? `${quantasMidias(esperando)} aguardando envio.` : null,
    falhas: falharam.map((m) => ({
      id: m.id,
      nome: nomes.get(m.id) ?? 'Mídia',
      motivo: m.motivo ?? MOTIVO_FALHOU,
      podeTentar: m.motivo == null || m.motivo === MOTIVO_FALHOU,
    })),
    tituloDasFalhas: falharam.length
      ? `${quantasMidias(falharam)} não ${umaSo ? 'foi' : 'foram'} ${umaSo ? (soFotos ? 'enviada' : 'enviado') : soFotos ? 'enviadas' : 'enviados'}.`
      : null,
  };
}

/**
 * Duração sem cronômetro (18/12, treino registrado depois): os segundos entre a primeira e a última série marcada, pela hora
 * em que cada uma foi gravada. Com menos de duas horas legíveis, ou uma diferença que o servidor não aceitaria (menos de 60 s
 * ou mais de 6 h), não há estimativa: `null`, e a tela mostra "—" com o campo livre. Nada é inventado.
 */
export function duracaoPelasSeries(horasIso: readonly string[]): number | null {
  const instantes = horasIso.map((h) => Date.parse(h)).filter((t) => !Number.isNaN(t));
  if (instantes.length < 2) return null;
  const segundos = Math.round((Math.max(...instantes) - Math.min(...instantes)) / 1000);
  return segundos >= DURACAO_MINIMA_SEGUNDOS && segundos <= DURACAO_MAXIMA_SEGUNDOS ? segundos : null;
}

/**
 * Início e duração com que a tela "Salvar treino" abre. Com o treino reaberto ou com o cronômetro (o início guardado é
 * anterior à primeira série: o aluno tocou em "Começar treino"), vale o de sempre, `agora` menos o início. Sem cronômetro
 * (o início guardado é a própria primeira série, ou não há), o início é o da primeira série e a duração, a estimada por
 * `duracaoPelasSeries` (`estimada: true`); `agora` menos a primeira série seria o tempo até concluir, não o do treino.
 * `horasIso`: a hora de cada série marcada.
 */
export function inicioEDuracaoIniciais(p: { reaberto: boolean; inicioGuardado: string | null; horasIso: readonly string[]; agora: Date }): {
  inicio: string | null; segundos: number | null; estimada: boolean;
} {
  const primeira = [...p.horasIso].filter((h) => !Number.isNaN(Date.parse(h))).sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
  const comCronometro = !!p.inicioGuardado && (primeira === null || Date.parse(p.inicioGuardado) < Date.parse(primeira) - 1000);
  if (p.reaberto || comCronometro || primeira === null) {
    return { inicio: p.inicioGuardado, segundos: duracaoDoTreino(p.inicioGuardado, p.agora), estimada: false };
  }
  const segundos = duracaoPelasSeries(p.horasIso);
  return { inicio: primeira, segundos, estimada: segundos !== null };
}

/** A hora em que foi gravada cada série marcada da sessão (a matéria-prima de `duracaoPelasSeries`). */
export function horasDasSeries(
  sessao: { exercicios: readonly { series: readonly { uid: string }[] }[] },
  registroDe: (serieUid: string) => { concluida: boolean; alteradoEm: string } | undefined,
): string[] {
  const horas: string[] = [];
  for (const e of sessao.exercicios) for (const s of e.series) {
    const r = registroDe(s.uid);
    if (r?.concluida && r.alteradoEm) horas.push(r.alteradoEm);
  }
  return horas;
}
