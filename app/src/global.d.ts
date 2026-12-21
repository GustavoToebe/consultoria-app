declare module '*.css';

/** Gancho da abertura em HTML (`public/abertura-inicial.js`): o app avisa quando fontes e sessão estão prontas. */
interface Window {
  __abertura?: { pronto: () => void };
}
