import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { comNomeGuardado, juntarNomes, lerNomesGuardados } from '../dominio/trocaLivre';
import type { AlternativaDeExercicio } from '../api/tipos';
import { useSessao } from '../sessao/SessaoProvider';

/**
 * Nomes dos exercícios escolhidos em "Trocar por outro exercício", guardados no aparelho por usuário (a série só leva o
 * `exercicioId`; a busca é só online, D12). Uma memória só para todas as telas do treino (`useSyncExternalStore`): a rota
 * do exercício, a lista do dia e a barra do treino veem o nome escolhido no mesmo instante. Ler ou gravar falhou: só o nome
 * se perde (o dia mostra `NOME_DA_TROCA_DESCONHECIDA`), nunca a série.
 */

const chaveDe = (usuarioId: string) => `treinos:nomes-da-troca-livre:${usuarioId}`;
const VAZIO: Readonly<Record<string, string>> = {};

let memoria: { usuarioId: string | null; nomes: Readonly<Record<string, string>> } = { usuarioId: null, nomes: VAZIO };
const ouvintes = new Set<() => void>();
const assinar = (ouvinte: () => void) => {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
};
const ler = () => memoria;
const mudar = (usuarioId: string, nomes: Readonly<Record<string, string>>) => {
  memoria = { usuarioId, nomes };
  ouvintes.forEach((o) => o());
};
const daMemoria = (usuarioId: string) => (memoria.usuarioId === usuarioId ? memoria.nomes : VAZIO);
const carregados = new Set<string>();

export function useNomesDaTrocaLivre() {
  const { usuario } = useSessao();
  const usuarioId = usuario?.id ?? null;
  const atual = useSyncExternalStore(assinar, ler, ler);
  useEffect(() => {
    if (!usuarioId || carregados.has(usuarioId)) return;
    carregados.add(usuarioId);
    AsyncStorage.getItem(chaveDe(usuarioId)).then(
      (texto) => mudar(usuarioId, juntarNomes(daMemoria(usuarioId), lerNomesGuardados(texto))),
      () => carregados.delete(usuarioId),
    );
  }, [usuarioId]);

  return {
    nomes: usuarioId && atual.usuarioId === usuarioId ? atual.nomes : VAZIO,
    /** Guarda o nome na memória na hora e no aparelho em seguida (lendo o gravado antes, para não apagar os outros). */
    guardar: (alternativa: Pick<AlternativaDeExercicio, 'exercicioId' | 'nome'>) => {
      if (!usuarioId) return;
      mudar(usuarioId, comNomeGuardado(daMemoria(usuarioId), alternativa));
      const chave = chaveDe(usuarioId);
      AsyncStorage.getItem(chave)
        .then((texto) => AsyncStorage.setItem(chave, JSON.stringify(comNomeGuardado(lerNomesGuardados(texto), alternativa))))
        .catch(() => undefined);
    },
  };
}
