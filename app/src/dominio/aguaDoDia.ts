import type { AguaRegistrada, MarcacaoDeAgua } from '../api/tipos';
import { horaEmBrasilia, instanteDeBrasilia } from './agendaPresencial';
import { dataCurta, somarDias } from './formatos';

/**
 * Água do dia (docs/planos/agua-do-aluno.md): o aluno marca copos de 250 ml e vê quanto tomou contra a "Água por dia"
 * que o treinador escreveu na dieta. O servidor guarda mililitros. Nada é calculado nem comemorado: o app só mostra os
 * dois números e uma barra. Dia sem registro é "—", nunca zero; zero é zero (o aluno tirou os copos).
 */

export const COPO_ML = 250;
/** Teto do servidor (20 L), o mesmo da meta da dieta. */
export const AGUA_MAXIMA_ML = 20_000;
/** Quantos dias a tela oferece: hoje e os 6 anteriores. */
export const DIAS_DA_AGUA = 7;

/** Água de um dia como a tela usa, venha do aparelho ou do servidor. */
export interface AguaDeUmDia {
  data: string;
  aguaMl: number;
}

/**
 * Registro do aparelho: o que falhou (recusado pelo servidor) não vale e deixa valer o do servidor, se houver. `registros`
 * nulo = dia gravado antes das marcações (só o total).
 */
export interface AguaLocal extends AguaDeUmDia {
  registros?: readonly MarcacaoDeAgua[] | null;
  situacao: 'LOCAL' | 'ENVIADO' | 'FALHOU';
}

/** O dia como a tela do aluno usa: o total e as marcações (a lista pode somar menos que o total, o que um aparelho antigo marcou sem detalhar). */
export interface DiaDeAguaDoAluno {
  aguaMl: number;
  registros: readonly MarcacaoDeAgua[];
}

/** Até quantas marcações num dia e o tamanho de cada uma (limites do servidor, 18/12). */
export const MARCACOES_MAXIMAS = 100;
export const MARCACAO_MAXIMA_ML = 5000;

/** Volume da água do aluno (18/12): abaixo de 1.000 ml em ml ("750 ml"); a partir disso em litros com 2 casas ("1,75 L"). */
export function volumeDeAgua(ml: number): string {
  return ml < 1000 ? `${Math.round(ml)} ml` : `${(ml / 1000).toFixed(2).replace('.', ',')} L`;
}

/** "750 ml de 2,00 L"; sem meta, só o que tomou. */
export function textoDoVolume(ml: number, metaMl: number | null): string {
  return metaMl === null ? volumeDeAgua(ml) : `${volumeDeAgua(ml)} de ${volumeDeAgua(metaMl)}`;
}

export const somaDeAgua = (registros: readonly MarcacaoDeAgua[]) => registros.reduce((t, r) => t + r.ml, 0);

/** O que vai ao servidor ao mexer num dia: a lista inteira e o total, que é a soma dela. */
export interface MudancaDaAgua {
  aguaMl: number;
  registros: MarcacaoDeAgua[];
}

/**
 * As marcações do dia; o que ele tinha sem detalhar (aparelho antigo, ainda em uso enquanto o APK novo não chega) entra
 * como marcação(ões) à 00:00 de Brasília, até 5 L cada, para não sumir quando a lista inteira for regravada. `id` é o da
 * marcação mexida: os ids das que nascem daqui derivam dele, únicos no dia.
 */
function comOQueFaltava(dia: DiaDeAguaDoAluno | undefined, data: string, id: string): MarcacaoDeAgua[] {
  if (!dia) return [];
  const faltava: MarcacaoDeAgua[] = [];
  for (let resto = dia.aguaMl - somaDeAgua(dia.registros), k = 0; resto > 0; resto -= MARCACAO_MAXIMA_ML, k++) {
    faltava.push({ id: `${id}-anterior-${k}`, hora: instanteDeBrasilia(data, '00:00'), ml: Math.min(resto, MARCACAO_MAXIMA_ML) });
  }
  return [...faltava, ...dia.registros];
}

/** Soma uma marcação ao dia. Quem chama confere antes `motivoParaNaoSomar`. */
export function somarAgua(dia: DiaDeAguaDoAluno | undefined, data: string, marcacao: MarcacaoDeAgua): MudancaDaAgua {
  const registros = [...comOQueFaltava(dia, data, marcacao.id), marcacao];
  return { aguaMl: somaDeAgua(registros), registros };
}

/** Tira uma marcação do dia (o dia vazio fica com zero, não some). */
export function removerAgua(dia: DiaDeAguaDoAluno | undefined, data: string, id: string): MudancaDaAgua {
  const registros = comOQueFaltava(dia, data, id).filter((r) => r.id !== id);
  return { aguaMl: somaDeAgua(registros), registros };
}

/**
 * Linha do "Registros de hoje" recolhido (19/12): "5 registros · último às 15:54"; `semDetalhe` = o que um aparelho antigo
 * marcou sem horário (conta como um registro, sem entrar no "último"). Vazio: "Nenhum registro".
 */
export function resumoDosRegistros(registros: readonly MarcacaoDeAgua[], semDetalhe = false): string {
  const total = registros.length + (semDetalhe ? 1 : 0);
  if (total === 0) return 'Nenhum registro';
  const contagem = `${total} ${total === 1 ? 'registro' : 'registros'}`;
  if (registros.length === 0) return `${contagem} · sem horário`;
  const ultimo = registros.reduce((a, r) => (r.hora > a.hora ? r : a));
  return `${contagem} · último às ${horaEmBrasilia(ultimo.hora)}`;
}

/** Por que não dá para somar `ml` ao dia (teto de 20 L e de 100 marcações do servidor); `null` = pode. */
export function motivoParaNaoSomar(dia: DiaDeAguaDoAluno | undefined, ml: number): string | null {
  const total = dia?.aguaMl ?? 0;
  if (total + ml > AGUA_MAXIMA_ML) return 'Com isso o dia passaria de 20 L, o máximo.';
  if ((dia?.registros.length ?? 0) + (total > somaDeAgua(dia?.registros ?? []) ? 1 : 0) >= MARCACOES_MAXIMAS) return 'O dia chegou a 100 registros, o máximo.';
  return null;
}

/**
 * Um volume digitado, em mililitros inteiros: "300", "300 ml", "0,5", "1.5 L", "1.500 ml". Sem unidade, vale `unidade`.
 * `null` = não é um número.
 */
export function lerVolume(texto: string, unidade: 'ml' | 'L'): number | null {
  const m = texto.trim().toLowerCase().replace(/\s+/g, '').match(/^(\d+(?:[.,]\d+)?)(ml|l)?$/);
  if (!m) return null;
  const emL = m[2] === 'l' || (m[2] === undefined && unidade === 'L');
  // Em ml, "1.500" é milhar; em litros, ponto e vírgula são a casa decimal.
  const numero = Number((emL ? m[1] : m[1].replace(/\.(\d{3})$/, '$1')).replace(',', '.'));
  return Math.round(emL ? numero * 1000 : numero);
}

/** "Outro valor" (18/12): o volume de uma marcação, 1 ml a 5 L, ou o erro para o campo. */
export function validarOutroValor(texto: string, unidade: 'ml' | 'L'): { ml: number } | { erro: string } {
  if (!texto.trim()) return { erro: 'Digite quanto você tomou.' };
  const ml = lerVolume(texto, unidade);
  if (ml === null) return { erro: unidade === 'L' ? 'Use só números, como 0,5 ou 1,5.' : 'Use só números, como 300 ou 750.' };
  if (ml < 1) return { erro: 'Digite um valor maior que zero.' };
  if (ml > MARCACAO_MAXIMA_ML) return { erro: 'Cada registro vai até 5 L. Para mais, registre em partes.' };
  return { ml };
}

/** Copos inteiros (a ficha do treinador conta os copos cheios). */
export function coposDe(ml: number): number {
  return Math.floor(ml / COPO_ML);
}

/** Litros com vírgula: uma casa quando basta ("1,5 L", "3,0 L"), duas quando o copo pede ("0,25 L", "1,75 L"). */
export function litrosParaTela(ml: number): string {
  const litros = ml / 1000;
  const casas = Math.round(litros * 100) % 10 === 0 ? 1 : 2;
  return `${litros.toFixed(casas).replace('.', ',')} L`;
}

/** "1,5 L de 3,0 L"; sem meta, só o que tomou; sem registro, "—". */
export function textoDaAguaDoDia(ml: number | null, metaLitros: number | null | undefined): string {
  if (ml === null) return '—';
  const tomou = litrosParaTela(ml);
  return metaLitros == null ? tomou : `${tomou} de ${litrosParaTela(Math.round(metaLitros * 1000))}`;
}

/** Mililitros da meta da dieta (a barra compara com ela); sem meta, `null` e a água nem aparece. */
export function metaEmMl(metaLitros: number | null | undefined): number | null {
  return metaLitros == null || Number.isNaN(metaLitros) || metaLitros <= 0 ? null : Math.round(metaLitros * 1000);
}

/**
 * A água que a tela usa: a do servidor e a do aparelho; no mesmo dia, a do aparelho ganha (é a mais recente e ainda
 * pode estar na fila), menos a que falhou.
 */
export function fundirAgua(locais: readonly AguaLocal[], doServidor: readonly AguaRegistrada[]): Map<string, DiaDeAguaDoAluno> {
  const porDia = new Map<string, DiaDeAguaDoAluno>();
  for (const a of doServidor) porDia.set(a.data, { aguaMl: a.aguaMl, registros: a.registros ?? [] });
  for (const a of locais) if (a.situacao !== 'FALHOU') porDia.set(a.data, { aguaMl: a.aguaMl, registros: a.registros ?? [] });
  return porDia;
}

/** Dias que a tela oferece, do mais antigo ao de hoje (como os chips da mobilidade). `hoje` é o de Brasília. */
export function diasDaAgua(hoje: string, quantos = DIAS_DA_AGUA): string[] {
  const dias: string[] = [];
  for (let i = quantos - 1; i >= 0; i--) dias.push(somarDias(hoje, -i));
  return dias;
}

/** Um dia na ficha do treinador. */
export interface DiaDeAgua {
  data: string;
  /** Nulo = não registrou (coluna vazia, nunca zero). */
  aguaMl: number | null;
}

/** Os últimos `quantos` dias até `hoje`, do mais antigo ao de hoje (a ordem do gráfico), com o que o aluno registrou (ou nulo). */
export function ultimosDiasDeAgua(registros: readonly AguaDeUmDia[], hoje: string, quantos = DIAS_DA_AGUA): DiaDeAgua[] {
  const porDia = new Map(registros.map((r) => [r.data, r.aguaMl]));
  return diasDaAgua(hoje, quantos).map((data) => ({ data, aguaMl: porDia.get(data) ?? null }));
}

/** Litros com uma casa ("0,0 L", "1,3 L"): a média, que não fecha em copos. */
const litrosComUmaCasa = (ml: number) => `${(ml / 1000).toFixed(1).replace('.', ',')} L`;

/**
 * Linha do topo do cartão Água: "Registrou 1 de 7 dias · média 0,0 L por dia · meta 5,0 L". A média é só dos dias com
 * registro (dia sem registro não é zero); sem nenhum, "Nenhum registro nos últimos 7 dias". A meta só com a "Água por
 * dia" da dieta. Só mostra: não compara nem diz se bateu.
 */
export function resumoDaAgua(dias: readonly DiaDeAgua[], metaLitros: number | null): string {
  const ml = dias.flatMap((d) => (d.aguaMl === null ? [] : [d.aguaMl]));
  const partes = ml.length === 0 ? [`Nenhum registro nos últimos ${dias.length} dias`]
    : [`Registrou ${ml.length} de ${dias.length} dias`, `média ${litrosComUmaCasa(ml.reduce((t, v) => t + v, 0) / ml.length)} por dia`];
  const meta = metaEmMl(metaLitros);
  if (meta !== null) partes.push(`meta ${litrosParaTela(meta)}`);
  return partes.join(' · ');
}

/** Uma coluna do gráfico: `fracao` da altura (0 a 1; nula sem registro), o rótulo curto e o texto do dia. */
export interface ColunaDaAgua {
  data: string;
  /** "19/11" ou "Hoje". */
  rotulo: string;
  fracao: number | null;
  /** "18/11: 0,0 L de 5,0 L", "18/11: sem registro" (dica e leitor de tela). */
  texto: string;
}

/**
 * Mini gráfico dos 7 dias, na ordem dos dias: a altura é proporcional aos litros, na escala do maior entre a meta e o
 * maior registro; a meta é uma linha na `metaFracao` (nula sem meta). Zero tem fração 0 (a tela dá a altura mínima).
 */
export function graficoDaAgua(dias: readonly DiaDeAgua[], hoje: string, metaLitros: number | null): { colunas: ColunaDaAgua[]; metaFracao: number | null } {
  const meta = metaEmMl(metaLitros);
  const escala = Math.max(meta ?? 0, ...dias.map((d) => d.aguaMl ?? 0));
  const fracao = (ml: number) => (escala > 0 ? ml / escala : 0);
  return {
    metaFracao: meta === null ? null : fracao(meta),
    colunas: dias.map((d) => ({
      data: d.data,
      rotulo: d.data === hoje ? 'Hoje' : dataCurta(d.data),
      fracao: d.aguaMl === null ? null : fracao(d.aguaMl),
      texto: `${dataCurta(d.data)}: ${d.aguaMl === null ? 'sem registro' : textoDaAguaDoDia(d.aguaMl, meta === null ? null : metaLitros)}`,
    })),
  };
}
