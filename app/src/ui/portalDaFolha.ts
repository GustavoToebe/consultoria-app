import { createContext, useContext } from 'react';

/**
 * Destino do diálogo aberto de dentro da folha. O `Modal` fica por cima do `PortalHost` da raiz, então a confirmação
 * precisa ir para dentro do próprio Modal: no nativo pelo `nome` do portal, na web pelo `elemento` (o `hostName` do
 * primitivo é ignorado na web, e sem container o diálogo iria para o fim do body, atrás do Modal). Fora de folha é `undefined`.
 * Em arquivo próprio (15/12) para o balão das dicas (`ui/camadaDoBalao`) ler sem importar a `Folha` (que importa o `IconeBotao`).
 */
export interface PortalDaFolhaValor { nome: string; elemento: HTMLElement | null; /** Painel lateral (filtros): só a folha aberta dentro dele dispensa o véu. */ lateral?: boolean }
export const PortalDaFolha = createContext<PortalDaFolhaValor | undefined>(undefined);
export const usePortalDaFolha = () => useContext(PortalDaFolha);
