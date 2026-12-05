/**
 * Estado em memória para a API simulada: o POST muda o que o GET seguinte devolve.
 *
 * ```ts
 * const regras = estado<Regra[]>([...]);
 * 'GET /regras': (_p, route) => json(route, regras.valor),
 * 'POST /regras': (p, route) => { const nova = {...(p.corpo as object), id: 'r1'}; regras.valor = [...regras.valor, nova]; return json(route, nova, 201); },
 * ```
 */
export interface Estado<T> {
  valor: T;
}

export function estado<T>(inicial: T): Estado<T> {
  return { valor: inicial };
}
