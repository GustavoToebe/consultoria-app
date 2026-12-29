import type { Destaques, PerguntaDeDestaque, RespostaDestaque } from '../api/inscricoesTipos';

/** Perguntas em destaque dos interessados (`docs/planos/interessados-crm-v3.md`, passo 6). Funções puras. */
export const MAXIMO_DE_DESTAQUES = 3;

/** As escolhidas primeiro (inclusive a que saiu do formulário, para dar para tirar) e depois as outras. */
export const perguntasParaEscolher = (d: Destaques): PerguntaDeDestaque[] =>
  [...d.escolhidas, ...d.disponiveis.filter((p) => !d.escolhidas.some((e) => e.perguntaId === p.perguntaId))];

/** Marca ou desmarca; no limite, marcar outra não faz nada. */
export function alternarDestaque(ids: readonly string[], id: string): readonly string[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  return ids.length >= MAXIMO_DE_DESTAQUES ? ids : [...ids, id];
}

/** "Sim · Já treinou antes?": a resposta na frente, para a reticência cortar a pergunta e nunca a resposta. */
export const textoDoDestaque = (r: RespostaDestaque) => `${r.texto} · ${r.pergunta}`;
