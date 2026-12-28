const pendencias = new Set<symbol>();

/**
 * Algo digitado e ainda não salvo que a `GuardaDeSaida` não conhece (folha com rascunho, aba do desktop). Devolve a função
 * que desmarca. A atualização do desktop não fecha o app enquanto houver pendência.
 */
export function marcarPendencia(): () => void {
  const marca = Symbol('pendencia');
  pendencias.add(marca);
  return () => {
    pendencias.delete(marca);
  };
}

export function pendenciasMarcadas(): number {
  return pendencias.size;
}
