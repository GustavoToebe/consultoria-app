import type { Cardio, MedidaDeCardio, Receita, Serie } from '../api/tipos';
import { avisoDoIntervaladoDesligado, definicaoDoProtocolo, faltaEscolher, minutosAproximados, modoDoBloco, partesDaPrevia, protocoloDoBloco, resumoDoBloco, tempoTotalDoCardio } from './cardio';

/**
 * Receitas de cardio na folha "Usar receita" e no Planejamento: uma receita de séries (`SERIES`) em que toda série é um bloco de
 * cardio. Só apresentação e escolha; o servidor guarda as duas no mesmo tipo.
 */

const seriesGravadas = (conteudo: unknown): readonly Partial<Serie>[] => (conteudo as { series?: Partial<Serie>[] } | null)?.series ?? [];

/** Toda série é um bloco de cardio (receita sem série nenhuma não é). */
export function ehReceitaDeCardio(conteudo: unknown): boolean {
  const series = seriesGravadas(conteudo);
  return series.length > 0 && series.every((s) => s.cardio);
}

export const blocosDaReceita = (conteudo: unknown): Cardio[] => seriesGravadas(conteudo).flatMap((s) => (s.cardio ? [s.cardio] : []));

/**
 * As receitas que valem para o exercício, antes de busca, aba e contagem: de cardio só no cardio e de séries só na musculação; a
 * que mistura os dois não vale em nenhum. Com o intervalado desligado (D16), só as de blocos contínuos.
 */
export function receitasDoExercicio(receitas: readonly Receita[], { cardio, intervaladoLiberado }: { cardio: boolean; intervaladoLiberado: boolean }): Receita[] {
  return receitas.filter((r) => r.tipo === 'SERIES' && (cardio
    ? ehReceitaDeCardio(r.conteudo) && blocosDaReceita(r.conteudo).every((c) => avisoDoIntervaladoDesligado(c, intervaladoLiberado) === null)
    : seriesGravadas(r.conteudo).every((s) => !s.cardio)));
}

/** Tempo da linha: "30 min" (só contínuo, exato), "~20 min"; sem tempo, a prescrição do bloco único ("5 km") ou "2 blocos". */
export function tempoDaReceita(blocos: readonly Cardio[]): string {
  const total = tempoTotalDoCardio(blocos);
  if (total == null) return (blocos.length === 1 ? resumoDoBloco(blocos[0]) : null) ?? (blocos.length === 1 ? '1 bloco' : `${blocos.length} blocos`);
  return blocos.every((c) => modoDoBloco(c) === 'CONTINUO') ? `${total / 60} min` : minutosAproximados(total);
}

/** Os selos da linha, um por modo ou protocolo, na ordem dos blocos: "HIIT curto", "Contínuo"; repetido, "Contínuo ×2". */
export function selosDaReceita(blocos: readonly Cardio[]): string[] {
  const quantos = new Map<string, number>();
  for (const [modo] of blocos.map(partesDaPrevia)) quantos.set(modo, (quantos.get(modo) ?? 0) + 1);
  return [...quantos].map(([modo, n]) => (n > 1 ? `${modo} ×${n}` : modo));
}

/** O que a busca procura além do nome e da descrição: o protocolo (curto e por extenso) e a prescrição ("zona 2", "all-out"). */
export const textoDaBuscaDoCardio = (blocos: readonly Cardio[]): string =>
  blocos.flatMap((c) => [...partesDaPrevia(c), modoDoBloco(c) === 'INTERVALADO' ? definicaoDoProtocolo(protocoloDoBloco(c)).rotulo : '']).join(' ');

/** Os chips do cardio, na ordem da folha; o Personalizado não tem chip (só em "Todas"). */
export const CHIPS_DO_CARDIO: readonly { valor: string; rotulo: string }[] = [
  { valor: 'CARDIO:CONTINUO', rotulo: 'Contínuo' },
  ...(['CURTO', 'LONGO', 'SIT', 'RST'] as const).map((p) => ({ valor: `CARDIO:${p}`, rotulo: definicaoDoProtocolo(p).curto })),
  { valor: 'CARDIO:VARIOS', rotulo: 'Mais de um bloco' },
];

/** Os chips em que a receita entra: o modo ou o protocolo de cada bloco e, com dois ou mais, "Mais de um bloco". */
export const marcasDoCardio = (blocos: readonly Cardio[]): string[] => [
  ...blocos.map((c) => `CARDIO:${modoDoBloco(c) === 'CONTINUO' ? 'CONTINUO' : protocoloDoBloco(c)}`),
  ...(blocos.length > 1 ? ['CARDIO:VARIOS'] : []),
];

/* ---------------- Medidas que o exercício não usa ---------------- */

/** O que a receita traz e o exercício não usa (a distância na escada). `medidas` ausente = o exercício usa as duas. */
function medidasDeFora(blocos: readonly Cardio[], medidas: readonly MedidaDeCardio[] | null | undefined): MedidaDeCardio[] {
  if (!medidas) return [];
  return ([['DISTANCIA', 'distanciaKm'], ['RITMO', 'ritmo']] as const)
    .filter(([medida, campo]) => !medidas.includes(medida) && blocos.some((c) => c[campo] != null)).map(([medida]) => medida);
}

/** O bloco sem as medidas que o exercício não usa. */
function semMedidasDeFora(c: Cardio, medidas: readonly MedidaDeCardio[] | null | undefined): Cardio {
  if (!medidas) return c;
  return { ...c, distanciaKm: medidas.includes('DISTANCIA') ? c.distanciaKm : null, ritmo: medidas.includes('RITMO') ? c.ritmo : null };
}

/** As séries da receita como entram no exercício. */
export const seriesParaOExercicio = (series: readonly Serie[], medidas: readonly MedidaDeCardio[] | null | undefined): Serie[] =>
  series.map((s) => (s.cardio ? { ...s, cardio: semMedidasDeFora(s.cardio, medidas) } : s));

/** Na prévia, antes de aplicar; nulo quando tudo entra. */
export function avisoDasMedidasDeFora(blocos: readonly Cardio[], medidas: readonly MedidaDeCardio[] | null | undefined): string | null {
  const fora = medidasDeFora(blocos, medidas);
  if (!fora.length) return null;
  const semTempo = blocos.some((c) => faltaEscolher(semMedidasDeFora(c, medidas)));
  const texto = fora.length > 1 ? 'Este exercício não usa distância nem ritmo: os dois ficam de fora.'
    : fora[0] === 'DISTANCIA' ? 'Este exercício não usa distância: ela fica de fora.' : 'Este exercício não usa ritmo: ele fica de fora.';
  return semTempo ? `${texto} Escolha a duração depois de aplicar.` : texto;
}

/** O fim do aviso depois de aplicar: " sem a distância, que este exercício não usa"; vazio quando tudo entrou. */
export function semAsMedidasDeFora(blocos: readonly Cardio[], medidas: readonly MedidaDeCardio[] | null | undefined): string {
  const fora = medidasDeFora(blocos, medidas);
  return fora.length ? ` sem ${fora.map((m) => (m === 'DISTANCIA' ? 'a distância' : 'o ritmo')).join(' e ')}, que este exercício não usa` : '';
}
