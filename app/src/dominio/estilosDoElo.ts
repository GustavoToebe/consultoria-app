import type { EstiloDoElo } from '../api/gamificacaoTipos';

/** Os desenhos do elo. Espelho de `gamificacao/regras/EstiloDoElo.java`; o servidor decide o que o aluno usa e o que está liberado. */
export const ESTILOS_DO_ELO: readonly { id: EstiloDoElo; rotulo: string }[] = [
  { id: 'LAPIDADO', rotulo: 'Lapidado' },
  { id: 'ANILHAS', rotulo: 'Anilhas' },
  { id: 'HALTER', rotulo: 'Halter' },
  { id: 'KETTLEBELL', rotulo: 'Kettlebell' },
  { id: 'CINTURAO', rotulo: 'Cinturão' },
];

/** O `estiloDoElo` da API; sem valor ou desconhecido (app mais velho que o servidor), o Lapidado. */
export const estiloDoElo = (valor?: string | null): EstiloDoElo => ESTILOS_DO_ELO.find((e) => e.id === valor)?.id ?? 'LAPIDADO';

/** Nome da imagem do elo (`anilhas-mestre-2`, `halter-lenda`); nulo no Lapidado, que é desenhado em `ui/Patente`. */
export function desenhoDoElo(estilo: EstiloDoElo, { codigo, divisao }: { codigo: string; divisao?: number | null }): string | null {
  return estilo === 'LAPIDADO' ? null : [estilo, codigo, divisao].filter(Boolean).join('-').toLowerCase();
}

/** A lista que o treinador manda ao ligar ou desligar um estilo: na ordem do catálogo, sempre com o Lapidado. */
export function liberarEstiloDoElo(liberados: readonly EstiloDoElo[], estilo: EstiloDoElo, ligado: boolean): EstiloDoElo[] {
  return ESTILOS_DO_ELO.map((e) => e.id).filter((id) => id === 'LAPIDADO' || (id === estilo ? ligado : liberados.includes(id)));
}
