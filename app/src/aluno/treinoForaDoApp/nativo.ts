import { requireOptionalNativeModule } from 'expo';
import { AppState, Platform } from 'react-native';

import type { NotificacaoAoVivo } from '../../dominio/treinoForaDoApp';

/** Nome do módulo nativo local `modules/notificacao-do-treino` (só Android). */
export const NOME_DO_MODULO = 'NotificacaoDoTreino';

interface ModuloDaNotificacao {
  mostrar(json: string): void;
  remover(): void;
  /** Ação do toque que abriu o app a frio (e a esquece); `null` sem toque. */
  acaoDeAbertura(): string | null;
  addListener(evento: 'aoTocar', ouvinte: (e: { acao: string }) => void): { remove: () => void };
}

/** O módulo, ou `null` fora do Android e no app sem ele (Expo Go, web, testes). */
function modulo(): ModuloDaNotificacao | null {
  if (Platform.OS !== 'android') return null;
  try {
    return requireOptionalNativeModule<ModuloDaNotificacao>(NOME_DO_MODULO);
  } catch {
    return null;
  }
}

/** Publica ou atualiza a fixa com layout próprio (cronômetros contam sozinhos). `false` sem módulo ou se o nativo recusou. */
export function mostrarFixaNativa(notificacao: NotificacaoAoVivo): boolean {
  const nativo = modulo();
  if (!nativo) return false;
  try {
    nativo.mostrar(JSON.stringify(notificacao));
    return true;
  } catch {
    return false;
  }
}

/** Tira a fixa e cancela o alarme do fim do descanso. Nunca lança. */
export function removerFixaNativa(): void {
  try {
    modulo()?.remover();
  } catch {
    // Falha do aparelho nunca derruba o treino.
  }
}

/**
 * Toques da fixa nativa: os que chegam com o app vivo (evento) e o que abriu o app a frio (lido uma vez ao ouvir).
 * Devolve a função que para de ouvir.
 */
export function ouvirToqueNativo(aoTocar: (acao: string) => void): () => void {
  const nativo = modulo();
  if (!nativo) return () => undefined;
  let inscricao: { remove: () => void } | null = null;
  // Também ao voltar ao primeiro plano: com a activity recriada e o processo vivo, o toque chega só pelo intent dela.
  const lerAbertura = () => {
    try {
      const aFrio = nativo.acaoDeAbertura();
      if (aFrio) aoTocar(aFrio);
    } catch {
      // Sem ouvinte nativo o toque só abre o app.
    }
  };
  try {
    inscricao = nativo.addListener('aoTocar', (e) => aoTocar(e.acao));
  } catch {
    // idem
  }
  lerAbertura();
  const estado = AppState.addEventListener('change', (e) => { if (e === 'active') lerAbertura(); });
  return () => { inscricao?.remove(); estado.remove(); };
}
