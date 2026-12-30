import { createContext, useState } from 'react';

import type { BlocosNovos } from '../../dominio/cardio';

/**
 * Blocos de cardio criados nesta edição que ainda só esperam a escolha: a tela os mostra em tom neutro, não em vermelho. Quem
 * edita o treino guarda o estado (`useBlocosNovos`) e o entrega por este contexto ao editor do cardio e aos selos do exercício.
 * A validação, a contagem e o bloqueio do publicar não leem nada daqui. Sem provedor, todo bloco é tratado como antigo.
 */
export interface BlocosNovosEmUso {
  novos: BlocosNovos;
  /** Bloco recém-criado; a cópia de um bloco leva os `deixados` dele. */
  criar: (uid: string, deixados?: readonly string[]) => void;
  /** A pessoa saiu do campo obrigatório `campo` sem preencher. */
  deixar: (uid: string, campo: string) => void;
}

const nada = () => undefined;
export const ContextoDosBlocosNovos = createContext<BlocosNovosEmUso>({ novos: {}, criar: nada, deixar: nada });

/** `conferir`: tentou publicar, validar ou ir à pendência; dali em diante todos mostram o erro. */
export function useBlocosNovos(): BlocosNovosEmUso & { conferir: () => void } {
  const [novos, setNovos] = useState<BlocosNovos>({});
  return {
    novos,
    criar: (uid, deixados = []) => setNovos((a) => ({ ...a, [uid]: deixados })),
    deixar: (uid, campo) => setNovos((a) => (a[uid] && !a[uid].includes(campo) ? { ...a, [uid]: [...a[uid], campo] } : a)),
    conferir: () => setNovos({}),
  };
}
