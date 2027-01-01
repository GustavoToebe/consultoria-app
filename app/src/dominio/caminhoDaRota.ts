/** Rota do estado do navegador (Expo Router): o nome é o do arquivo, com `[id]` no lugar do valor. */
export interface RotaDoNavegador {
  name: string;
  params?: object;
  state?: { index?: number; routes: readonly RotaDoNavegador[] };
}

/** A rota de dentro (layout aninhado): o `state` ou, antes de o navegador de dentro montar, `params.screen`. */
function rotaDeDentro({ state, params }: RotaDoNavegador): RotaDoNavegador | undefined {
  if (state) return state.routes[state.index ?? state.routes.length - 1];
  const ida = params as { screen?: unknown; params?: object } | undefined;
  return typeof ida?.screen === 'string' ? { name: ida.screen, params: ida.params } : undefined;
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
