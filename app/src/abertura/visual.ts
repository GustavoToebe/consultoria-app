import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext } from 'react';
import { Appearance } from 'react-native';

import { anoDaVirada, CHAVE_MODO_DA_ABERTURA, coresDaAbertura, type CoresDaAbertura, type Festa, festaDoInstante, lerModoGuardado, type ModoDaAbertura } from './festas';

/** Claro ou escuro, e Natal, Ano Novo ou nada: decidido uma vez por abertura e lido pelas peças dela. */
export type VisualDaAbertura = { modo: ModoDaAbertura; festa: Festa | null; ano: number; cores: CoresDaAbertura };

export const visualDe = (modo: ModoDaAbertura, festa: Festa | null, ano: number): VisualDaAbertura => ({ modo, festa, ano, cores: coresDaAbertura(modo, festa) });

/** Sem provedor, a tela escura de sempre (a da abertura nativa). */
const Contexto = createContext<VisualDaAbertura>(visualDe('ESCURO', null, 0));
export const ProvedorDoVisual = Contexto.Provider;
export const useVisual = () => useContext(Contexto);

/** A abertura espera esta leitura parada nas barras: passou disto, vale o tema do aparelho. */
const LIMITE_DA_LEITURA_MS = 500;

/** O modo que o app usou por último e a festa de hoje. Nunca lança. */
export async function escolherVisual(): Promise<VisualDaAbertura> {
  let modo: ModoDaAbertura | null = null;
  try {
    modo = lerModoGuardado(await Promise.race([
      AsyncStorage.getItem(CHAVE_MODO_DA_ABERTURA),
      new Promise<null>((resolver) => setTimeout(() => resolver(null), LIMITE_DA_LEITURA_MS)),
    ]));
  } catch {
    // Sem leitura: o do aparelho.
  }
  const agora = Date.now();
  return visualDe(modo ?? (Appearance.getColorScheme() === 'light' ? 'CLARO' : 'ESCURO'), festaDoInstante(agora), anoDaVirada(agora));
}

/** Guarda o modo em uso para a próxima abertura; nulo = a pessoa segue o aparelho, e a abertura também. Nunca lança. */
export async function guardarModoDaAbertura(modo: ModoDaAbertura | null): Promise<void> {
  try {
    if (modo) await AsyncStorage.setItem(CHAVE_MODO_DA_ABERTURA, modo);
    else await AsyncStorage.removeItem(CHAVE_MODO_DA_ABERTURA);
  } catch {
    // Sem gravar, a próxima abertura segue o aparelho.
  }
}
