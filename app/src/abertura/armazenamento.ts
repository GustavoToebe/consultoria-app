import AsyncStorage from '@react-native-async-storage/async-storage';

import { lerIndiceGuardado, sortearSemRepetir } from './medidas';

/** A abertura espera a leitura parada nas barras: se o AsyncStorage travar, segue sem anterior depois disto. */
const LIMITE_DA_LEITURA_MS = 500;

/** Índice guardado em `chave` (`null` sem valor, valor inválido, erro ou leitura lenta). Nunca lança. */
export async function lerIndice(chave: string, total: number): Promise<number | null> {
  try {
    const texto = await Promise.race([
      AsyncStorage.getItem(chave),
      new Promise<null>((resolver) => setTimeout(() => resolver(null), LIMITE_DA_LEITURA_MS)),
    ]);
    return lerIndiceGuardado(texto, total);
  } catch {
    return null;
  }
}

/** Grava o índice; falha só faz a próxima abertura sortear sem anterior. Nunca lança. */
export async function gravarIndice(chave: string, indice: number): Promise<void> {
  try {
    await AsyncStorage.setItem(chave, String(indice));
  } catch {
    // Sem gravar, a próxima abertura sorteia sem anterior.
  }
}

/** Sorteia um índice de `0..total-1` diferente do guardado em `chave` e guarda o novo. Nunca lança. */
export async function sortearSemRepetirGuardado(chave: string, total: number, aleatorio?: () => number): Promise<number> {
  const indice = sortearSemRepetir(total, await lerIndice(chave, total), aleatorio);
  void gravarIndice(chave, indice);
  return indice;
}
