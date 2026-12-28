import type { RegistroCardio } from '../api/tipos';
import type { TreinoDoDia } from '../dominio/descartarTreino';
import { chaveDoCardio, ehDoPlano } from '../dominio/registroDeCardio';
import type { DadosCardio, DadosRegistro, RegistroCardioLocal, RegistroLocal } from './repositorioLocal';

/**
 * Regras do cardio que juntam aparelho e servidor. O que vem do servidor é só leitura (`ENVIADO`), nunca entra no
 * repositório nem na fila. Batimento e calorias são descartados aqui (D15).
 * shortcut: o do servidor fica só em memória (sem internet aparece só o que este aparelho gravou); guardar uma cópia se pedirem.
 */
export function cardiosLidosDoServidor(lista: readonly RegistroCardio[]): RegistroCardioLocal[] {
  return lista.map((r) => ({
    id: r.id,
    data: r.data,
    tipo: r.tipo,
    planoVersaoId: r.planoVersaoId ?? null,
    sessaoUid: r.sessaoUid ?? null,
    exercicioUid: r.exercicioUid ?? null,
    serieUid: r.serieUid ?? null,
    exercicioId: r.exercicioId ?? null,
    duracaoSeg: r.duracaoSeg,
    distanciaM: r.distanciaM ?? null,
    inclinacao: r.inclinacao ?? null,
    nivel: r.nivel ?? null,
    andares: r.andares ?? null,
    esforco: r.esforco ?? null,
    removido: r.removido,
    alteradoEm: r.alteradoNoAparelhoEm,
    situacao: 'ENVIADO',
    motivo: null,
  }));
}

/**
 * O do aparelho ganha do do servidor (do plano casa por versão, série e dia; avulso, pelo `id`). Devolve também os
 * removidos: quem mostra filtra **depois** de fundir, senão a cópia do servidor reapareceria.
 */
export function fundirCardios(locais: readonly RegistroCardioLocal[], doServidor: readonly RegistroCardioLocal[]): RegistroCardioLocal[] {
  const noAparelho = new Set(locais.map(chaveDoCardio));
  return [...doServidor.filter((r) => !noAparelho.has(chaveDoCardio(r))), ...locais];
}

const daSessao = (r: RegistroCardioLocal, t: TreinoDoDia) =>
  !r.removido && ehDoPlano(r) && r.planoVersaoId === t.planoVersaoId && r.sessaoUid === t.sessaoUid && r.data === t.data;

/** "Descartar treino": o cardio da sessão vira `removido`. */
export function cardiosParaDescartar(fundidos: readonly RegistroCardioLocal[], treino: TreinoDoDia): DadosCardio[] {
  return fundidos.filter((r) => daSessao(r, treino)).map((r) => ({ ...r, removido: true }));
}

/**
 * "Mover para hoje": grava um novo hoje (`id` novo) e remove o antigo. A série que já tem cardio hoje não é
 * sobrescrita, mas o antigo sai do mesmo jeito. Gravar `novos` antes de `removidos`.
 */
export function cardiosParaMoverParaHoje(
  fundidos: readonly RegistroCardioLocal[],
  treino: TreinoDoDia,
  hoje: string,
): { novos: DadosCardio[]; removidos: DadosCardio[] } {
  const jaHoje = new Set(fundidos.filter((r) => !r.removido && ehDoPlano(r) && r.data === hoje).map(chaveDoCardio));
  const novos = fundidos
    .filter((r) => daSessao(r, treino))
    .map((r): DadosCardio => ({ ...r, id: undefined, data: hoje, alteradoEm: undefined }))
    .filter((r) => !jaHoje.has(chaveDoCardio({ ...r, id: '' })));
  return { novos, removidos: cardiosParaDescartar(fundidos, treino) };
}

/**
 * D14: o ✓ que salvar um cardio do plano precisa marcar, na data do registro. Nulo = avulso, removido ou já marcado.
 * `series` são as do aparelho fundidas com as do servidor.
 */
export function serieDoCardio(dados: DadosCardio, series: readonly RegistroLocal[]): DadosRegistro | null {
  const { planoVersaoId, sessaoUid, exercicioUid, serieUid, data } = dados;
  if (dados.removido || !planoVersaoId || !sessaoUid || !exercicioUid || !serieUid) return null;
  if (series.some((r) => r.planoVersaoId === planoVersaoId && r.serieUid === serieUid && r.data === data && r.concluida)) return null;
  return {
    planoVersaoId, sessaoUid, exercicioUid, serieUid, data, exercicioId: dados.exercicioId ?? null,
    trabalho: false, carga: null, repeticoes: null, concluida: true, observacao: null, etapas: null,
    referenciaCarga: null, referenciaOrigem: null,
  };
}
