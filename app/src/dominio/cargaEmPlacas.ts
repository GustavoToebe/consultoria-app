import { numeroParaTela } from './formatos';
import { lerCargaExtra, textoDaCarga, textoDoComponente, type UnidadeDeCarga } from './unidadeDeCarga';

/**
 * Registro em placas (máquinas sem o peso escrito, 01/12, `docs/planos/placas-no-aluno.md`). A carga continua guardada em
 * kg (fila offline, API, banco, volume e progresso só veem kg) e vale `placas × peso da placa`; junto da série ficam as
 * placas e o peso que a placa tinha NAQUELE registro, para mostrar "6 placas" sem conta reversa. Mudar o peso da placa
 * depois não reescreve registro nenhum. Espelho no servidor: `execucao/RegrasDePlacas.java` (mesmos limites e a mesma conta).
 */

/** Peso que cada placa conta quando ninguém informou o da máquina. */
export const PESO_PADRAO_DA_PLACA_KG = 5;
export const PLACAS_MIN = 1;
export const PLACAS_MAX = 50;
export const PESO_DA_PLACA_MIN_KG = 0.5;
export const PESO_DA_PLACA_MAX_KG = 50;
/** Teto da carga de qualquer série (`SincronizacaoService.CARGA_MAXIMA`, CHECK do banco); 50 × 50 passaria dele. */
export const CARGA_MAXIMA_KG = 2000;

/** Aviso da primeira vez em placas (texto da tela, nunca `alert`). */
export const AVISO_PRIMEIRA_VEZ_EM_PLACAS = 'Sem peso informado, cada placa conta como 5 kg. O progresso compara a mesma máquina.';

const arredondar2 = (n: number) => Math.round(n * 100) / 100;
const finito = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

/** O que a série guarda além da carga em kg quando foi feita em placas (as duas juntas, ou nenhuma). */
export interface EmPlacas {
  placas: number;
  pesoDaPlacaKg: number;
}

/** Peso da placa em uso: o informado, senão o padrão (5 kg). */
export function pesoEfetivoDaPlaca(peso: number | null | undefined): number {
  return finito(peso) ? peso : PESO_PADRAO_DA_PLACA_KG;
}

/** O aluno nunca informou o peso da placa deste exercício (o aviso da primeira vez vale). */
export function pesoDaPlacaNaoInformado(peso: number | null | undefined): boolean {
  return !finito(peso);
}

/** Maior número de placas que ainda cabe no teto da carga com esse peso (no máximo 50). */
export function maximoDePlacas(pesoKg: number): number {
  return Math.min(PLACAS_MAX, Math.floor(CARGA_MAXIMA_KG / pesoKg));
}

/** Mensagem do campo de placas; `null` = vale. Inteiro de 1 a 50, e `placas × peso` até 2000 kg. */
export function erroDasPlacas(placas: number | null | undefined, pesoKg: number | null | undefined): string | null {
  if (!finito(placas)) return 'Informe quantas placas.';
  if (!Number.isInteger(placas)) return 'Use um número inteiro de placas.';
  if (placas < PLACAS_MIN || placas > PLACAS_MAX) return `Use de ${PLACAS_MIN} a ${PLACAS_MAX} placas.`;
  if (placas > maximoDePlacas(pesoEfetivoDaPlaca(pesoKg))) return 'A carga passa do limite de 2000 kg.';
  return null;
}

/** Mensagem do campo de peso da placa (kg, de 0,5 a 50, até 2 casas); `null` = vale. */
export function erroDoPesoDaPlaca(pesoKg: number | null | undefined): string | null {
  if (!finito(pesoKg)) return 'Informe o peso da placa.';
  if (pesoKg < PESO_DA_PLACA_MIN_KG || pesoKg > PESO_DA_PLACA_MAX_KG) return 'Use de 0,5 a 50 kg por placa.';
  if (arredondar2(pesoKg) !== pesoKg) return 'Use no máximo 2 casas decimais.';
  return null;
}

/** placas × peso em kg (2 casas); `null` se algum dos dois não vale. É o que vai para `carga`. */
export function cargaDasPlacas(placas: number | null | undefined, pesoKg: number | null | undefined): number | null {
  const peso = pesoEfetivoDaPlaca(pesoKg);
  if (erroDasPlacas(placas, peso) !== null || erroDoPesoDaPlaca(peso) !== null) return null;
  return arredondar2((placas as number) * peso);
}

/**
 * Quantas placas a sugestão em kg pede (arredondada, de 1 ao máximo); `null` sem sugestão. Só para o campo vazio.
 * `'cima'` (o "% acima da série anterior") arredonda para cima, para a sugestão não voltar às placas da série anterior.
 */
export function placasDaSugestao(sugestaoKg: number | null | undefined, pesoKg: number | null | undefined, sentido: 'proximo' | 'cima' = 'proximo'): number | null {
  if (!finito(sugestaoKg) || sugestaoKg <= 0) return null;
  const peso = pesoEfetivoDaPlaca(pesoKg);
  const q = Math.round((sugestaoKg / peso) * 1e6) / 1e6;
  return Math.min(maximoDePlacas(peso), Math.max(PLACAS_MIN, sentido === 'cima' ? Math.ceil(q) : Math.round(q)));
}

/** As placas que valem exatamente esta carga; `null` se não fecha (arredondar inventaria uma carga). */
export function placasExatas(kg: number, pesoKg: number): number | null {
  const placas = Math.round(kg / pesoKg);
  return cargaDasPlacas(placas, pesoKg) === kg ? placas : null;
}

/** "1 placa" / "6 placas". */
export function textoDasPlacas(placas: number): string {
  return `${placas} ${placas === 1 ? 'placa' : 'placas'}`;
}

/** "placa de 5 kg" / "placa de 7,5 kg": o peso usado no registro (o histórico mostra o de cada um). */
export function textoDoPesoDaPlaca(pesoKg: number, unidade: UnidadeDeCarga): string {
  return `placa de ${textoDaCarga(pesoKg, unidade)}`;
}

/** Só o que a linha da série, o histórico e o painel precisam saber do registro. */
export interface CargaDoRegistro {
  carga: number | null | undefined;
  placas?: number | null;
  pesoDaPlacaKg?: number | null;
  /** Anilhas por cima das placas: a base é `placas × peso` e o adicional aparece junto ("6 placas + 2,5 kg"). */
  cargaExtra?: unknown;
}

export function foiEmPlacas(r: CargaDoRegistro): boolean {
  return finito(r.placas) && finito(r.pesoDaPlacaKg);
}

/**
 * Texto da carga de um registro. Aluno: "6 placas" (ou "62,5 kg"). Treinador: "6 placas (≈ 30 kg, estimado)" (o kg é a
 * conta com o peso da placa, não uma medida). Sem placas, o texto de sempre (`textoDaCarga`).
 */
export function textoDoRegistro(r: CargaDoRegistro, unidade: UnidadeDeCarga, quem: 'aluno' | 'treinador'): string {
  if (!foiEmPlacas(r)) return textoDaCarga(r.carga, unidade);
  const extra = lerCargaExtra(r.cargaExtra);
  const placas = `${textoDasPlacas(r.placas as number)}${extra ? ` + ${textoDoComponente(extra.adicional)}` : ''}`;
  return quem === 'aluno' ? placas : `${placas} (≈ ${textoDaCarga(r.carga, unidade)}, estimado)`;
}

/** Só o número "6" ou "62,5" (para o resumo "6 × 8 reps" onde a unidade vem escrita à parte). */
export function numeroDoRegistro(r: CargaDoRegistro): string {
  return foiEmPlacas(r) ? String(r.placas) : numeroParaTela(r.carga);
}

/**
 * Placas só valem em exercício de máquina (D20): é o `modalidade` que o exercício da biblioteca já tem e o plano leva ao
 * aluno. Barra, halter, peso do corpo, elástico etc. ficam só em kg. No dia trocado a modalidade é a do principal.
 */
export const exercicioEhDeMaquina = (modalidade: string | null | undefined): boolean => modalidade === 'MAQUINA';

/**
 * Na ficha do treinador, a escolha lembrada (kg ⇄ placas e o peso da placa) só vale em máquina (D20). Os registros já feitos
 * em placas continuam lidos como placas: isso não passa por aqui.
 * shortcut: `undefined` = modalidade desconhecida (sem `BIBLIOTECA_LER`, exercício arquivado, biblioteca chegando ou com
 * erro) mantém o de antes; trocar se a API do progresso passar a trazer a modalidade.
 */
export const escolhaDePlacasValeNaFicha = (modalidade: string | null | undefined): boolean =>
  modalidade === undefined || exercicioEhDeMaquina(modalidade);

/**
 * A série pode ser registrada em placas: exercício de máquina do catálogo (para lembrar a escolha) e série sem etapas (a
 * carga das etapas é calculada). Fora da máquina a escolha lembrada é ignorada: vale kg.
 */
export function podeRegistrarEmPlacas(e: { exercicioId: string | null | undefined; modalidade: string | null | undefined; comEtapas: boolean; semCarga: boolean }): boolean {
  return !!e.exercicioId && exercicioEhDeMaquina(e.modalidade) && !e.comEtapas && !e.semCarga;
}

/**
 * A série (ou a etapa do Cluster e do Rest-pause) mostra "Adicionar carga extra": só em exercício de máquina da biblioteca
 * (máquina, polia, Smith: o "pino + extra", 21/12) e com campo de peso. Desde 23/12 vale também em placas (a base são elas)
 * e em cada etapa (`videos-plano-unico-23-12.md` E1). Montagem já gravada continua à mostra para corrigir ou remover.
 */
export function podeTerCargaExtra(e: { modalidade: string | null | undefined; semCampoDePeso: boolean; montagemGravada: boolean }): boolean {
  return !e.semCampoDePeso && (e.montagemGravada || exercicioEhDeMaquina(e.modalidade));
}

/**
 * "Trocar por outro exercício" aparece? Precisa da opção da consultoria ligada e do exercício do plano ter id. A troca já
 * feita fica presa a séries marcadas (mesma regra do "Trocar só hoje": a folha diz como destravar).
 */
export function podeTrocarPorQualquerExercicio(e: { opcaoDaConsultoria: boolean; exercicioId: string | null | undefined }): boolean {
  return e.opcaoDaConsultoria && !!e.exercicioId;
}

/** "Trocou Leg press por Hack (só hoje)": a frase da ficha e do resumo do treino. */
export function textoDaTrocaSoHoje(de: string, para: string): string {
  return `Trocou ${de} por ${para} (só hoje)`;
}
