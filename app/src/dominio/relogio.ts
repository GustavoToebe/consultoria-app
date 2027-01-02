import type { DiaDaSemana } from '../api/agendaTipos';
import { DIAS_DA_SEMANA, DIAS_NO_TEXTO, juntarComE, textoDaDuracao } from './agendaPresencial';
import { dataCurta, somarDias } from './formatos';

// Foco, temporizadores, alarmes e cronômetro do app de computador. Quem conta, guarda e toca é o Rust (`relogio_motor.rs`);
// aqui ficam o retrato que ele manda e o texto que a tela mostra.

export interface Contagem { totalMs: number; restanteMs: number; rodando: boolean }
export type FaseDoFoco = 'FOCO' | 'FIM_DO_FOCO' | 'PAUSA' | 'FIM_DA_PAUSA';
export interface FocoDoRelogio {
  fase: FaseDoFoco;
  contagem: Contagem;
  minutos: number;
  pausaMinutos: number | null;
  tarefa: { id: string; titulo: string } | null;
}
export interface TemporizadorDoRelogio { id: string; nome: string; segundos: number; contagem: Contagem | null }
/** `dias` vazio = só uma vez, em `data`. Hora e data são as do computador. */
export interface AlarmeDoRelogio { id: string; nome: string; hora: string; dias: DiaDaSemana[]; data: string | null; ligado: boolean; adiadoAte: string | null }
export type TipoDeToque = 'ALARME' | 'TEMPORIZADOR';
export interface ToqueDoRelogio { id: string; tipo: TipoDeToque; nome: string; hora: string }
export interface PerdidoDoRelogio extends ToqueDoRelogio { data: string }

export interface VisaoDoRelogio {
  /** O dia de Brasília, o mesmo do histórico. */
  hoje: string;
  metaMinutos: number;
  /** Segundos de foco por dia. */
  dias: Record<string, number>;
  foco: FocoDoRelogio | null;
  temporizadores: TemporizadorDoRelogio[];
  alarmes: AlarmeDoRelogio[];
  /** `voltas`: o tempo corrido em cada uma, da primeira à última. */
  cronometro: { decorridoMs: number; rodando: boolean; voltas: number[] };
  tocando: ToqueDoRelogio[];
  perdidos: PerdidoDoRelogio[];
  /** Os avisos do Overtraining que chegaram durante o foco. */
  avisos: { titulo: string; corpo: string; hora: string }[];
  /** A última mudança não entrou no disco: fechar o programa agora a perderia. */
  naoGuardado: boolean;
  /** Cresce a cada retrato: o atrasado é descartado. */
  ordem: number;
}

export type AcaoDoRelogio =
  | { tipo: 'FOCO_INICIAR'; minutos: number; pausaMinutos: number | null; tarefa: { id: string; titulo: string } | null }
  | { tipo: 'META_DEFINIR'; minutos: number }
  | { tipo: 'TEMPORIZADOR_SALVAR'; id: string | null; nome: string; segundos: number }
  | { tipo: 'ALARME_SALVAR'; id: string | null; nome: string; hora: string; dias: DiaDaSemana[] }
  | { tipo: 'ALARME_LIGAR'; id: string; ligado: boolean }
  | { tipo: 'TEMPORIZADOR_EXCLUIR' | 'TEMPORIZADOR_INICIAR' | 'TEMPORIZADOR_PAUSAR' | 'TEMPORIZADOR_ZERAR' | 'ALARME_EXCLUIR' | 'ADIAR' | 'PARAR'; id: string }
  | { tipo: 'FOCO_PAUSAR' | 'FOCO_RETOMAR' | 'FOCO_ENCERRAR' | 'PAUSA_INICIAR' | 'PERDIDOS_FECHAR' | 'AVISOS_FECHAR' }
  | { tipo: 'CRONOMETRO_INICIAR' | 'CRONOMETRO_PAUSAR' | 'CRONOMETRO_VOLTA' | 'CRONOMETRO_ZERAR' };

// ---- Os limites do Rust ----
export const FOCO_MAXIMO_MIN = 600;
export const PAUSA_MAXIMA_MIN = 120;
export const META_MAXIMA_MIN = 1440;
export const NOME_MAXIMO = 60;
export const ITENS_MAXIMO = 50;
const DIA_S = 86_400;

// ---- Tempo na tela ----

const dois = (n: number) => String(n).padStart(2, '0');
function partes(segundos: number): string {
  const [h, m, s] = [Math.floor(segundos / 3600), Math.floor(segundos / 60) % 60, segundos % 60];
  return h ? `${h}:${dois(m)}:${dois(s)}` : `${dois(m)}:${dois(s)}`;
}

/** Para cima: começa cheia ("25:00") e só mostra zero quando acabou. */
export const contagemEmTexto = (ms: number): string => partes(Math.ceil(ms / 1000));
/** Para baixo e com décimos: "01:02,3". */
export const cronometroEmTexto = (ms: number): string => `${partes(Math.floor(ms / 1000))},${Math.floor(ms / 100) % 10}`;

/** `passou`: quanto tempo faz que o retrato chegou. */
export const restanteEm = (c: Contagem, passou: number): number => Math.max(0, c.restanteMs - (c.rodando ? passou : 0));

export function temporizadorEmTexto(segundos: number): string {
  const [minutos, resto] = [Math.floor(segundos / 60), segundos % 60];
  return [minutos ? textoDaDuracao(minutos) : null, resto ? `${resto} s` : null].filter(Boolean).join(' ') || '0 s';
}

export function voltasComDuracao(voltas: readonly number[]): { numero: number; duracaoMs: number; totalMs: number }[] {
  return voltas.map((totalMs, i) => ({ numero: i + 1, duracaoMs: totalMs - (voltas[i - 1] ?? 0), totalMs })).reverse();
}

// ---- Números do foco ----

/** Minutos inteiros de hoje e de ontem, os dias seguidos (hoje ainda sem foco não quebra a conta) e a fração da meta, até 1. */
export function numerosDoFoco({ hoje, dias, metaMinutos }: Pick<VisaoDoRelogio, 'hoje' | 'dias' | 'metaMinutos'>) {
  const minutos = (dia: string) => Math.floor((dias[dia] ?? 0) / 60);
  const ontem = somarDias(hoje, -1);
  let dia = minutos(hoje) ? hoje : ontem;
  let seguidos = 0;
  while (minutos(dia)) {
    seguidos += 1;
    dia = somarDias(dia, -1);
  }
  return { hoje: minutos(hoje), ontem: minutos(ontem), seguidos, fracao: Math.min(1, minutos(hoje) / metaMinutos) };
}

// ---- O que se digita ----

/** Vazio vale zero; o que não é inteiro, `null`. */
const inteiro = (texto: string): number | null => (/^\d*$/.test(texto.trim()) ? Number(texto.trim()) : null);

export function minutosDigitados(texto: string, maximo: number): { valor: number; erro?: undefined } | { erro: string; valor?: undefined } {
  const valor = inteiro(texto);
  return valor && valor <= maximo ? { valor } : { erro: `Informe de 1 a ${maximo} minutos.` };
}

export const segundosDigitados = (minutos: string, segundos: string): number => (inteiro(minutos) ?? 0) * 60 + (inteiro(segundos) ?? 0);

export function erroDoTemporizador(minutos: string, segundos: string): string | null {
  const s = inteiro(segundos);
  if (inteiro(minutos) === null || s === null) return 'Use só números inteiros.';
  if (s > 59) return 'Os segundos vão de 0 a 59.';
  const total = segundosDigitados(minutos, segundos);
  if (!total) return 'Informe quanto tempo contar.';
  return total > DIA_S ? 'O máximo é 24 horas (1440 minutos).' : null;
}

// ---- Alarmes e avisos ----

const maiuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** `hoje`: o do computador (`hojeIso`), como a hora do alarme. */
export function descricaoDoAlarme({ dias, data, ligado, adiadoAte }: AlarmeDoRelogio, hoje: string): string {
  if (adiadoAte) return `Adiado: toca de novo às ${adiadoAte}`;
  const marcados = DIAS_DA_SEMANA.filter((d) => dias.includes(d));
  if (marcados.length === 7) return 'Todo dia';
  if (marcados.length === 5 && !dias.includes('SATURDAY') && !dias.includes('SUNDAY')) return 'Segunda a sexta';
  if (marcados.length) return maiuscula(juntarComE(marcados.map((d) => DIAS_NO_TEXTO[d])));
  if (!ligado || !data) return 'Uma vez';
  return `Uma vez, ${data === hoje ? 'hoje' : data === somarDias(hoje, 1) ? 'amanhã' : `em ${dataCurta(data)}`}`;
}

export const emOrdemDeHora = (alarmes: readonly AlarmeDoRelogio[]): AlarmeDoRelogio[] => [...alarmes].sort((a, b) => a.hora.localeCompare(b.hora));

export const tituloDoToque = ({ tipo, hora }: Pick<ToqueDoRelogio, 'tipo' | 'hora'>): string => (tipo === 'ALARME' ? `Alarme das ${hora}` : 'O tempo acabou');

/** `hoje`: o do computador. */
export function tituloDoPerdido({ tipo, hora, data }: Pick<PerdidoDoRelogio, 'tipo' | 'hora' | 'data'>, hoje: string): string {
  const dia = data === hoje ? '' : ` de ${data === somarDias(hoje, -1) ? 'ontem' : dataCurta(data)}`;
  return `${tipo === 'ALARME' ? 'Alarme' : 'Temporizador'} das ${hora}${dia} não tocou`;
}
