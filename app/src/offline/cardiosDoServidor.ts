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

type VinculoComData = Pick<DadosCardio, 'planoVersaoId' | 'sessaoUid' | 'exercicioUid' | 'serieUid' | 'exercicioId' | 'data' | 'removido'>;

/**
 * O ✓ que acompanha o cardio do plano, na data do registro: salvar marca (D14) e excluir desmarca (28/12). Nulo = avulso ou
 * nada a gravar aqui. `series` são as do aparelho fundidas com as do servidor. Ao excluir, só a série carregada é
 * desmarcada, com todos os campos dela; a que não está aqui quem desmarca é o servidor, ao remover o cardio (um registro
 * inventado apagaria a observação e o resto).
 */
export function serieDoCardio(dados: VinculoComData, series: readonly RegistroLocal[]): DadosRegistro | null {
  const { planoVersaoId, sessaoUid, exercicioUid, serieUid, data } = dados;
  if (!planoVersaoId || !sessaoUid || !exercicioUid || !serieUid) return null;
  const atual = series.find((r) => r.planoVersaoId === planoVersaoId && r.serieUid === serieUid && r.data === data);
  if (dados.removido) {
    if (!atual?.concluida) return null;
    const { id: _id, alteradoEm: _alteradoEm, situacao: _situacao, motivo: _motivo, ...serie } = atual;
    return { ...serie, concluida: false };
  }
  if (atual?.concluida) return null;
  return {
    planoVersaoId, sessaoUid, exercicioUid, serieUid, data, exercicioId: dados.exercicioId ?? atual?.exercicioId ?? null,
    trabalho: false, carga: null, repeticoes: null, concluida: true, observacao: atual?.observacao ?? null, etapas: null,
    referenciaCarga: null, referenciaOrigem: null,
  };
}
