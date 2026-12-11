import { NOVIDADES_FICTICIAS } from './ficticias';
import { NOVIDADES } from './gerado/novidades';
import type { Novidade } from './leitura';

/**
 * De onde a tela lê as novidades: o módulo gerado dos `.md`. Só o export dos testes de tela (e2e) liga a lista fictícia
 * (`EXPO_PUBLIC_NOVIDADES_FICTICIAS`, lida pelo nome literal para o Babel embutir; `playwright.config.ts`).
 * shortcut: a lista fictícia (alguns KB) vai em todo bundle; trocar por um alias no Metro se ela crescer.
 */
export const TODAS_AS_NOVIDADES: readonly Novidade[] = process.env.EXPO_PUBLIC_NOVIDADES_FICTICIAS === '1' ? NOVIDADES_FICTICIAS : NOVIDADES;
