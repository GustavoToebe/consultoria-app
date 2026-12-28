import type { Retangulo } from './lugarDoBalao';

/** Onde fica o balão do assistente e a janela que abre dele (regras puras; tudo em coordenadas da janela do app). */
export type LadoDaTela = 'esquerda' | 'direita';

/** O que a pessoa escolheu, guardado no aparelho. A conversa não entra aqui: ela mora só em memória. */
export interface PreferenciasDoBalao {
  visivel: boolean;
  /** A conversa presa na lateral em vez de flutuar junto do balão. */
  expandida: boolean;
  lado: LadoDaTela;
  /** Distância do pé da área ao pé do balão. */
  base: number;
  /** Já abriu ou dispensou o "Como usar": a faixa da primeira vez não volta. */
  guiaVisto: boolean;
}

export const TAMANHO_DO_BALAO = 56;
export const MARGEM_DO_BALAO_DA_TELA = 24;
/** Entre o balão e a peça de que ele desviou. */
const VAO = 8;
/** O que a rolagem reserva no fim, para o último botão da página sair de baixo do balão. */
export const FOLGA_DO_BALAO = MARGEM_DO_BALAO_DA_TELA + TAMANHO_DO_BALAO + VAO;
const LARGURA_DA_CONVERSA = 400;
const ALTURA_DA_CONVERSA = 640;

export const PREFERENCIAS_DO_BALAO: PreferenciasDoBalao = { visivel: true, expandida: false, lado: 'direita', base: MARGEM_DO_BALAO_DA_TELA, guiaVisto: false };
export const chaveDoBalao = (usuarioId: string) => `treinos:${usuarioId}:balaoDoAssistente`;

/** Valor de outra versão, estragado ou ausente vale o padrão, campo a campo. */
export function lerPreferenciasDoBalao(guardado: string | null): PreferenciasDoBalao {
  let v: unknown = null;
  try { v = JSON.parse(guardado ?? 'null'); } catch { /* estragado: o padrão */ }
  const o = (typeof v === 'object' && v !== null ? v : {}) as Partial<Record<keyof PreferenciasDoBalao, unknown>>;
  return {
    visivel: o.visivel !== false,
    expandida: o.expandida === true,
    lado: o.lado === 'esquerda' ? 'esquerda' : 'direita',
    base: typeof o.base === 'number' && Number.isFinite(o.base) ? Math.max(MARGEM_DO_BALAO_DA_TELA, o.base) : MARGEM_DO_BALAO_DA_TELA,
    guiaVisto: o.guiaVisto === true,
  };
}

const prender = (v: number, minimo: number, maximo: number) => Math.max(minimo, Math.min(v, maximo));

/** O canto de cima à esquerda do balão: na lateral escolhida, na altura escolhida, subindo acima do que estiver no caminho. */
export function lugarDoBalaoDaTela(area: Retangulo, p: Pick<PreferenciasDoBalao, 'lado' | 'base'>, obstaculos: readonly Retangulo[]): { x: number; y: number } {
  const x = p.lado === 'direita' ? area.x + area.w - MARGEM_DO_BALAO_DA_TELA - TAMANHO_DO_BALAO : area.x + MARGEM_DO_BALAO_DA_TELA;
  const topo = area.y + MARGEM_DO_BALAO_DA_TELA;
  let y = prender(area.y + area.h - p.base - TAMANHO_DO_BALAO, topo, Math.max(topo, area.y + area.h - MARGEM_DO_BALAO_DA_TELA - TAMANHO_DO_BALAO));
  // De baixo para cima: subir de um pode encostar no de cima dele.
  for (const o of [...obstaculos].sort((a, b) => b.y - a.y)) {
    const encosta = o.x < x + TAMANHO_DO_BALAO + VAO && o.x + o.w > x - VAO && o.y < y + TAMANHO_DO_BALAO + VAO && o.y + o.h > y - VAO;
    if (encosta) y = o.y - VAO - TAMANHO_DO_BALAO;
  }
  return { x, y: Math.max(topo, y) };
}

/** Depois de arrastar: a lateral mais perto e a altura onde soltou. */
export function encostar(area: Retangulo, solto: { x: number; y: number }): Pick<PreferenciasDoBalao, 'lado' | 'base'> {
  const pe = area.y + area.h;
  return {
    lado: solto.x + TAMANHO_DO_BALAO / 2 < area.x + area.w / 2 ? 'esquerda' : 'direita',
    base: Math.round(prender(pe - solto.y - TAMANHO_DO_BALAO, MARGEM_DO_BALAO_DA_TELA, Math.max(MARGEM_DO_BALAO_DA_TELA, area.h - MARGEM_DO_BALAO_DA_TELA - TAMANHO_DO_BALAO))),
  };
}

/** A janela da conversa: com o pé na altura do balão, inteira na área e sem cobrir a barra de ações (`rodapes`). */
export function lugarDaConversa(area: Retangulo, p: Pick<PreferenciasDoBalao, 'lado' | 'base'>, rodapes: readonly Retangulo[]): Retangulo {
  const topo = area.y + MARGEM_DO_BALAO_DA_TELA;
  const chao = lugarDoBalaoDaTela(area, { lado: p.lado, base: 0 }, rodapes).y + TAMANHO_DO_BALAO;
  const pe = lugarDoBalaoDaTela(area, p, rodapes).y + TAMANHO_DO_BALAO;
  const w = Math.min(LARGURA_DA_CONVERSA, area.w - 2 * MARGEM_DO_BALAO_DA_TELA);
  const h = Math.min(ALTURA_DA_CONVERSA, chao - topo);
  return { x: p.lado === 'direita' ? area.x + area.w - MARGEM_DO_BALAO_DA_TELA - w : area.x + MARGEM_DO_BALAO_DA_TELA, y: Math.max(topo, pe - h), w, h };
}
