import type { FotoDaLinha, RegistroPeso } from '../api/tipos';
import { haQuantoTempo } from './anamnese';
import { rotuloNormalizado } from './comparacaoDeFotos';
import { plural, somarDias } from './formatos';
import { noPeriodo, type Periodo } from './periodoDaEvolucao';
import { textoDaDiferenca } from './variacaoDoPeso';

/**
 * As fotos da Evolução por data (22/12): um bloco por dia, com o peso do dia, a diferença para a data anterior com peso e de
 * onde vieram; e os filtros (data, peso e posição), que valem na Lista e no Comparar. Puro: o cartão só desenha.
 */
export type PosicaoDoFiltro = 'FRENTE' | 'COSTAS' | 'LADO_DIREITO' | 'LADO_ESQUERDO' | 'LADO' | 'LIVRE';

/** Na ordem em que as fotos aparecem em todo bloco. */
const POSICOES: readonly { valor: PosicaoDoFiltro; rotulo: string }[] = [
  { valor: 'FRENTE', rotulo: 'Frente' },
  { valor: 'COSTAS', rotulo: 'Costas' },
  { valor: 'LADO_DIREITO', rotulo: 'Lado direito' },
  { valor: 'LADO_ESQUERDO', rotulo: 'Lado esquerdo' },
  { valor: 'LADO', rotulo: 'Lado' },
  { valor: 'LIVRE', rotulo: 'Livre' },
];

/** A posição pelo rótulo da foto: o do questionário é texto livre ("Foto de frente"). O que não se reconhece é "Livre". */
export function posicaoDaFoto(foto: Pick<FotoDaLinha, 'posicao'>): PosicaoDoFiltro {
  const t = rotuloNormalizado(foto.posicao);
  if (t.includes('frente') || t.includes('frontal')) return 'FRENTE';
  if (t.includes('costas')) return 'COSTAS';
  if (t.includes('direit')) return 'LADO_DIREITO';
  if (t.includes('esquerd')) return 'LADO_ESQUERDO';
  return /\b(lado|lateral|perfil)\b/.test(t) ? 'LADO' : 'LIVRE';
}

/** "Lado" (sem dizer qual) só aparece no filtro de quem tem foto assim. */
export const posicoesDoFiltro = (fotos: readonly FotoDaLinha[]) =>
  POSICOES.filter((p) => p.valor !== 'LADO' || fotos.some((f) => posicaoDaFoto(f) === 'LADO'));

const ORIGENS: Record<FotoDaLinha['origem'], string> = { ATUALIZACAO: 'Atualização', ANAMNESE: 'Anamnese', HISTORICO: 'Adicionada pela equipe' };

export interface BlocoDeFotos {
  data: string;
  pesoKg: number | null;
  /** "+2,0 kg" para a data anterior com peso (mesmo filtrada fora); `null` sem peso ou sem anterior. */
  diferenca: string | null;
  origens: string[];
  fotos: FotoDaLinha[];
}

/** Um bloco por data, da mais recente à mais antiga. */
export function blocosDeFotos(fotos: readonly FotoDaLinha[]): BlocoDeFotos[] {
  const porData = new Map<string, FotoDaLinha[]>();
  for (const f of fotos) porData.set(f.data, [...(porData.get(f.data) ?? []), f]);
  const ordem = (f: FotoDaLinha) => POSICOES.findIndex((p) => p.valor === posicaoDaFoto(f));
  let anterior: number | null = null;
  return [...porData].sort(([a], [b]) => a.localeCompare(b)).map(([data, doDia]): BlocoDeFotos => {
    const pesoKg = doDia.find((f) => f.pesoKg != null)?.pesoKg ?? null;
    const diferenca = pesoKg !== null && anterior !== null ? textoDaDiferenca(pesoKg - anterior) : null;
    anterior = pesoKg ?? anterior;
    return {
      data, pesoKg, diferenca,
      origens: [...new Set(doDia.map((f) => ORIGENS[f.origem]))],
      fotos: [...doDia].sort((a, b) => ordem(a) - ordem(b) || a.ordem - b.ordem || a.fotoId.localeCompare(b.fotoId)),
    };
  }).reverse();
}

/** "hoje", "há 12 dias", "há 7 meses", "há 2 anos" (meses e anos completos). */
export function haQuantoTempoDaFoto(data: string, hoje: string): string {
  const [a, m, d] = data.split('-').map(Number);
  const [ha, hm, hd] = hoje.split('-').map(Number);
  const meses = (ha - a) * 12 + hm - m - (hd < d ? 1 : 0);
  if (meses < 1) return haQuantoTempo(data, hoje);
  return meses < 12 ? `há ${plural(meses, 'mês', 'meses')}` : `há ${plural(Math.floor(meses / 12), 'ano', 'anos')}`;
}

export type DataDoFiltro = 'TUDO' | '3M' | '6M' | '1A' | 'PERSONALIZADO';

export const DATAS_DO_FILTRO: { valor: DataDoFiltro; rotulo: string; dias?: number }[] = [
  { valor: 'TUDO', rotulo: 'Tudo' },
  { valor: '3M', rotulo: '3 meses', dias: 90 },
  { valor: '6M', rotulo: '6 meses', dias: 182 },
  { valor: '1A', rotulo: '1 ano', dias: 365 },
  { valor: 'PERSONALIZADO', rotulo: 'Personalizado' },
];

export function periodoDoFiltro(data: Exclude<DataDoFiltro, 'PERSONALIZADO'>, hoje: string): Periodo {
  const dias = DATAS_DO_FILTRO.find((d) => d.valor === data)?.dias;
  return { de: dias ? somarDias(hoje, 1 - dias) : null, ate: hoje };
}

export interface FiltroDeFotos {
  periodo: Periodo;
  pesoDe: number | null;
  pesoAte: number | null;
  posicao: PosicaoDoFiltro | null;
}

export interface FotosFiltradas {
  fotos: FotoDaLinha[];
  datas: number;
  /** Datas que só saíram por não terem peso (com o filtro de peso ligado). */
  datasSemPeso: number;
}

export function filtrarFotos(fotos: readonly FotoDaLinha[], f: FiltroDeFotos): FotosFiltradas {
  const comPeso = f.pesoDe !== null || f.pesoAte !== null;
  const semFiltroDePeso = fotos.filter((x) => noPeriodo(x.data, f.periodo) && (!f.posicao || posicaoDaFoto(x) === f.posicao));
  const dentro = comPeso
    ? semFiltroDePeso.filter((x) => x.pesoKg != null && x.pesoKg >= (f.pesoDe ?? 0) && x.pesoKg <= (f.pesoAte ?? Infinity))
    : semFiltroDePeso;
  const contar = (lista: readonly FotoDaLinha[]) => new Set(lista.map((x) => x.data)).size;
  return { fotos: dentro, datas: contar(dentro), datasSemPeso: comPeso ? contar(semFiltroDePeso.filter((x) => x.pesoKg == null)) : 0 };
}

/** "3 datas · 14 fotos". */
export const textoDaContagem = (f: FotosFiltradas): string => `${plural(f.datas, 'data', 'datas')} · ${plural(f.fotos.length, 'foto', 'fotos')}`;

/** "2 datas sem peso não aparecem"; `null` quando nenhuma ficou de fora por isso. */
export const avisoDasSemPeso = (datas: number): string | null =>
  datas === 0 ? null : datas === 1 ? '1 data sem peso não aparece' : `${datas} datas sem peso não aparecem`;

/** O menor e o maior peso do aluno, para o filtro de/até; `null` sem nenhum peso. */
export function faixaDePeso(pesos: readonly (number | null)[]): { menor: number; maior: number } | null {
  const valores = pesos.filter((p): p is number => p !== null);
  return valores.length ? { menor: Math.min(...valores), maior: Math.max(...valores) } : null;
}

/** Fora disto é erro de digitação ("824"); a API aceita de 0 a 500. */
const PESO_MINIMO = 20;
const PESO_MAXIMO = 400;

/** Erro do peso digitado; vazio (`null`) vale, porque o campo é opcional. */
export const erroDoPeso = (kg: number | null): string | undefined =>
  (kg !== null && (kg < PESO_MINIMO || kg > PESO_MAXIMO) ? `Confira o peso: de ${PESO_MINIMO} a ${PESO_MAXIMO} kg.` : undefined);

/** O registro de peso de um dia e se a equipe pode mudá-lo: o que o aluno informou é só leitura. */
export function pesoDoDia(pesos: readonly RegistroPeso[], data: string | null): { registro: RegistroPeso | null; soLeitura: boolean } {
  const registro = (data && pesos.find((p) => p.data === data)) || null;
  return { registro, soLeitura: registro?.registradoPeloAluno === true };
}
