/**
 * A academia do aluno na conta dele (carga e bateria, PR 2). Regra pura. O celular continua com a cópia dele nas preferências
 * (vale sem internet) e guarda como o servidor a tinha na última vez: o que difere disso está por enviar. Espelho de
 * `academia/AcademiaDtos` (Java).
 */
import { normalizarAcademia, normalizarTiposDosExercicios, type Academia, type TipoDeEquipamento } from './cargasPossiveis';

export interface ConteudoDaAcademia {
  academia: Academia | null;
  equipamentos: Record<string, TipoDeEquipamento>;
}
/** `GET /aluno/academia`; `versao` 0 = nada na conta ainda. */
export interface AcademiaNaConta extends ConteudoDaAcademia {
  versao: number;
}
export interface EnvioDaAcademia extends ConteudoDaAcademia {
  versaoBase: number;
}
export interface RespostaDaAcademia {
  situacao: 'ACEITO' | 'CONFLITO';
  academia: AcademiaNaConta;
}

export function lerAcademiaNaConta(valor: unknown): AcademiaNaConta | null {
  const o = valor && typeof valor === 'object' ? (valor as Record<string, unknown>) : null;
  if (!o || typeof o.versao !== 'number') return null;
  return { versao: o.versao, academia: normalizarAcademia(o.academia), equipamentos: normalizarTiposDosExercicios(o.equipamentos) };
}

const assinatura = (c: ConteudoDaAcademia) => JSON.stringify([normalizarAcademia(c.academia), Object.entries(c.equipamentos).sort(([a], [b]) => a.localeCompare(b))]);
export const mesmaAcademia = (a: ConteudoDaAcademia, b: ConteudoDaAcademia): boolean => assinatura(a) === assinatura(b);

/**
 * Junta o celular com a conta, parte por parte (anilhas, pesos soltos, halteres e cada exercício): vale o que o celular mudou
 * desde a última vez; o resto é o da conta. Na primeira vez (sem `base`) a conta vence e o celular só preenche o que falta nela:
 * o que já estava no aparelho sobe uma vez.
 */
export function mesclarAcademia(base: ConteudoDaAcademia | null, local: ConteudoDaAcademia, servidor: ConteudoDaAcademia): ConteudoDaAcademia {
  const parte = (ler: (a: Academia | null) => number[] | undefined): number[] => {
    const aqui = ler(local.academia) ?? [];
    const la = ler(servidor.academia) ?? [];
    if (!base) return la.length ? la : aqui;
    return JSON.stringify(aqui) !== JSON.stringify(ler(base.academia) ?? []) ? aqui : la;
  };
  const equipamentos: Record<string, TipoDeEquipamento> = {};
  for (const id of new Set([...Object.keys(servidor.equipamentos), ...Object.keys(local.equipamentos)])) {
    const aqui = local.equipamentos[id];
    const tipo = !base ? servidor.equipamentos[id] ?? aqui : aqui !== base.equipamentos[id] ? aqui : servidor.equipamentos[id];
    if (tipo) equipamentos[id] = tipo;
  }
  return {
    academia: normalizarAcademia({
      anilhasKg: parte((a) => a?.anilhasKg), pilha: { auxiliaresKg: parte((a) => a?.pilha.auxiliaresKg) }, halteresKg: parte((a) => a?.halteresKg),
    }),
    equipamentos: normalizarTiposDosExercicios(equipamentos),
  };
}
