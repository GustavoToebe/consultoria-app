/** Rota do estado do navegador (Expo Router): o nome é o do arquivo, com `[id]` no lugar do valor. */
export interface RotaDoNavegador {
  name: string;
  params?: object;
  state?: { index?: number; routes: readonly RotaDoNavegador[] };
}

/**
 * A rota de dentro (layout aninhado): o `state` ou, antes de o navegador de dentro montar, `params.screen`. Esse só vale
 * com `params.params` em objeto, como o roteador manda: `?screen=` no endereço também vira `params.screen`.
 */
function rotaDeDentro({ state, params }: RotaDoNavegador): RotaDoNavegador | undefined {
  if (state) return state.routes[state.index ?? state.routes.length - 1];
  const ida = params as { screen?: unknown; params?: unknown } | undefined;
  const doRoteador = typeof ida?.params === 'object' && ida.params !== null && !Array.isArray(ida.params);
  return doRoteador && typeof ida?.screen === 'string' ? { name: ida.screen, params: ida.params as object } : undefined;
}

/** O caminho (como o de `usePathname`) da rota focada de um navegador; `base` é o caminho do layout dele. */
export function caminhoDaRota(base: string, rota: RotaDoNavegador): string {
  const nomes: string[] = [];
  const valores: Record<string, unknown> = {};
  for (let atual: RotaDoNavegador | undefined = rota; atual; atual = rotaDeDentro(atual)) {
    nomes.push(atual.name);
    Object.assign(valores, atual.params);
  }
  const partes = nomes.join('/').split('/')
    .filter((p) => p && p !== 'index' && !p.startsWith('('))
    .map((p) => (p.startsWith('[') ? String(valores[p.slice(1, -1)] ?? p) : p));
  return [base, ...partes].join('/');
}
