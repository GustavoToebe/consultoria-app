import type { Href } from 'expo-router';
import { useRef, useState } from 'react';

import type { ResultadoDoTreino } from '../../dominio/conclusaoDoTreino';
import type { MidiaEscolhida } from '../../dominio/salvarTreino';
import { registrarOcupacao } from '../../plataforma/ocupado';

/** O que o aluno preencheu na tela "Salvar treino". */
export interface RascunhoDoSalvar {
  nome: string;
  comentario: string;
  esforco: number | null;
  /** Nulo = o aluno não escolheu: vale a sugestão pelas séries marcadas agora. */
  resultado: ResultadoDoTreino | null;
  diaDoInicio: string;
  horaDoInicio: string;
  minutos: string;
  midias: MidiaEscolhida[];
  /** O aluno respondeu "Manter" para a duração curta que está no campo. */
  manteveDuracao: boolean;
}

/**
 * Rascunho da tela só em memória (nunca no aparelho: o comentário é dado do aluno): quem volta ao treino para marcar uma
 * série e reabre o Salvar encontra o que já tinha escrito. Sai ao salvar ou descartar; recarregar a página o perde.
 * A chave leva o usuário, então outra conta no mesmo navegador nunca o vê.
 */
const rascunhos = new Map<string, RascunhoDoSalvar>();
// Só em memória: o recarregar da versão nova o perderia.
registrarOcupacao(() => (rascunhos.size ? 'alteracao' : null));

export const chaveDoRascunho = (usuarioId: string, versaoId: string, sessaoUid: string, data: string) =>
  [usuarioId, versaoId, sessaoUid, data].join('|');

export const lerRascunho = (chave: string): RascunhoDoSalvar | undefined => rascunhos.get(chave);
export const guardarRascunho = (chave: string, r: RascunhoDoSalvar): void => void rascunhos.set(chave, r);
export const esquecerRascunho = (chave: string): void => void rascunhos.delete(chave);

/** Tela "Salvar treino" do treino daquele dia (aberta pelo "Concluir treino"). */
export function caminhoDoSalvar(sessaoUid: string, data: string): Href {
  return `/aluno/sessao/${sessaoUid}/salvar?data=${data}`;
}

/** Mudança do formulário: os campos novos ou uma função sobre o estado MAIS RECENTE (para quem grava depois de um `await`). */
export type MudancaDoSalvar = Partial<RascunhoDoSalvar> | ((atual: RascunhoDoSalvar) => Partial<RascunhoDoSalvar>);

/**
 * Estado da tela com o rascunho em memória. `mudar` parte sempre do último estado (guardado numa ref), nunca do que a função
 * que chamou capturou: a foto que termina de ser reduzida depois de um `await` não desfaz o que o aluno digitou enquanto isso.
 */
export function useRascunhoDoSalvar(chave: string, inicial: () => RascunhoDoSalvar) {
  const [form, setForm] = useState<RascunhoDoSalvar>(() => lerRascunho(chave) ?? inicial());
  const atual = useRef(form);
  const mudar = (mudanca: MudancaDoSalvar) => {
    const novo = { ...atual.current, ...(typeof mudanca === 'function' ? mudanca(atual.current) : mudanca) };
    atual.current = novo;
    guardarRascunho(chave, novo);
    setForm(novo);
  };
  return { form, mudar };
}
