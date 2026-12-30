declare module '*.css';

/** Gancho da abertura em HTML (`public/abertura-inicial.js`): o app avisa quando fontes e sessão estão prontas. */
interface Window {
  __abertura?: { pronto: () => void };
}

/** `require.context` do Metro (usado por `src/roteador/`): os argumentos precisam ser literais. */
interface NodeRequire {
  context: (
    pasta: string,
    subpastas: boolean,
    filtro: RegExp,
  ) => ((arquivo: string) => { default: import('react').ComponentType<object> }) & { keys: () => string[] };
}
