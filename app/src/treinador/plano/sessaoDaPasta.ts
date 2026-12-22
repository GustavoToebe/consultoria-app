import { usePathname } from 'expo-router';
import { useEffect, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';

import type { PlanoDetalhe, PlanoResumo, TipoPlano } from '../../api/tipos';

/**
 * Sessão da pasta aberta nos editores (pedido de 18/12, `docs/planos/editor-da-pasta-18-12.md`): Treino, Dieta e Mobilidade
 * da MESMA pasta trocam sem perguntar, e cada editor volta como estava. Aqui fica, SÓ em memória (nunca localStorage), o
 * estado de cada plano aberto nesta pasta: o rascunho com o desfazer/refazer (o `Estado` do `usePlanoEditor`, opaco aqui), a
 * versão, a rolagem e o item aberto. Abrir um plano de OUTRA pasta apaga tudo; a moldura dos editores apaga ao desmontar
 * (saiu dos editores). O editor montado registra as operações dele (`registrarVivo`); os desmontados são salvos e
 * descartados pelo `usePlanoEditor` (`salvarItemDaPasta`, `descartarItemDaPasta`).
 */
export interface ItemDaSessao {
  tipo: TipoPlano;
  id: string;
  plano: PlanoResumo;
  /** O `Estado` do `usePlanoEditor`; ausente = descartado (o editor abre de novo do que o servidor tem). */
  estado?: unknown;
  versao: number;
  /** Há alteração que o servidor ainda não tem. */
  pendente: boolean;
  /** Quantas alterações o servidor ainda não tem (para o resumo da pergunta de sair). */
  alteracoes?: number;
  salvoAs: Date | null;
  /** Motivo da última falha ao salvar (nulo = não falhou) e se foi conflito de versão (409). */
  falha: string | null;
  conflito: boolean;
  rolagem?: number;
}

export interface OperacoesDoItem {
  salvar: () => Promise<boolean>;
  descartar: () => void;
  falhaAoSalvar: () => string | null;
  /** O assistente mudou este rascunho no servidor: mostra o novo, sem piscar. `false` = há alteração não salva aqui e nada mudou na tela. */
  receberDoServidor: (d: PlanoDetalhe<unknown>) => boolean;
}

const itens = new Map<string, ItemDaSessao>();
const vivos = new Map<string, OperacoesDoItem>();
/** O que diz "onde eu estava" em cada editor (refeição aberta, sessão escolhida…), por nome; gravado antes do plano chegar. */
const uis = new Map<string, Record<string, unknown>>();
let pasta: string | null = null;
let versao = 0;
const ouvintes = new Set<() => void>();
let avisoMarcado = false;

/** Avisa numa tarefa à parte (como o `cacheDaSessao`): nunca no meio de um desenho nem de uma troca de rota. */
function mudou() {
  versao++;
  if (avisoMarcado) return;
  avisoMarcado = true;
  setTimeout(() => {
    avisoMarcado = false;
    for (const ouvir of ouvintes) ouvir();
  }, 0);
}
const inscrever = (ouvir: () => void) => {
  ouvintes.add(ouvir);
  return () => { ouvintes.delete(ouvir); };
};
const lerVersao = () => versao;

export const chaveDoItem = (tipo: TipoPlano, id: string) => `${tipo}:${id}`;

export const lerItem = (chave: string): ItemDaSessao | undefined => itens.get(chave);
export const operacoesVivas = (chave: string): OperacoesDoItem | undefined => vivos.get(chave);

/** Grava o estado de um plano da pasta. Plano de outra pasta: a sessão anterior é apagada antes. */
export function gravarItem(chave: string, item: Omit<ItemDaSessao, 'rolagem'>) {
  const pastaDoItem = item.plano.pastaId;
  if (!pastaDoItem) return;
  if (pastaDoItem !== pasta) {
    itens.clear();
    for (const k of [...vivos.keys()]) if (k !== chave) vivos.delete(k);
    for (const k of [...uis.keys()]) if (k !== chave) uis.delete(k);
    pasta = pastaDoItem;
  }
  const antes = itens.get(chave);
  itens.set(chave, { ...item, rolagem: antes?.rolagem });
  mudou();
}

/** Muda só uma parte de um item já guardado (o resultado de salvar ou publicar um editor desmontado). */
export function mudarItem(chave: string, parcial: Partial<ItemDaSessao>) {
  const antes = itens.get(chave);
  if (!antes) return;
  itens.set(chave, { ...antes, ...parcial });
  mudou();
}

export function guardarRolagem(chave: string, y: number) {
  const item = itens.get(chave);
  if (item) item.rolagem = y;
}
export const rolagemDe = (chave: string): number | undefined => itens.get(chave)?.rolagem;

export function guardarNaUi(chave: string, nome: string, valor: unknown) {
  uis.set(chave, { ...uis.get(chave), [nome]: valor });
}
export const temNaUi = (chave: string, nome: string): boolean => !!uis.get(chave) && nome in uis.get(chave)!;
export const daUi = (chave: string, nome: string): unknown => uis.get(chave)?.[nome];

/** O editor montado: as operações dele valem no lugar das da sessão até ele sair. */
export function registrarVivo(chave: string, ops: OperacoesDoItem) {
  vivos.set(chave, ops);
  return () => {
    if (vivos.get(chave) === ops) vivos.delete(chave);
  };
}

/** Saiu dos editores: nada da pasta fica. */
export function limparSessaoDaPasta() {
  itens.clear();
  vivos.clear();
  uis.clear();
  pasta = null;
  mudou();
}

/** Os planos guardados na sessão (redesenha quando mudam). */
export function useItensDaSessao(): ItemDaSessao[] {
  const v = useSyncExternalStore(inscrever, lerVersao, lerVersao);
  return listar(v);
}
// `v` entra no argumento para o React Compiler não guardar a lista de antes.
const listar = (v: number): ItemDaSessao[] => (v >= 0 ? [...itens.values()] : []);

/** Algum plano da pasta tem alteração não salva? */
export function useAlgumPendenteNaSessao(): boolean {
  return useItensDaSessao().some((i) => i.pendente);
}

const TIPO_DA_ROTA: Record<string, TipoPlano> = { treinos: 'treino', dietas: 'dieta', mobilidades: 'mobilidade' };

/** `/treinador/dietas/<id>/editar` → dieta e o id (a rota manda no seletor desde o primeiro quadro da troca). */
export function planoDoCaminho(caminho: string): { tipo: TipoPlano; id: string } | null {
  const m = /^\/treinador\/(treinos|dietas|mobilidades)\/([^/]+)\/editar\/?$/.exec(caminho);
  return m ? { tipo: TIPO_DA_ROTA[m[1]], id: m[2] } : null;
}

/**
 * `useState` do que diz "onde eu estava" num editor do aluno (a refeição, a sessão, o exercício, a seção abertos): na rota
 * `editar` de um plano, fica na sessão da pasta e volta igual ao trocar de aba e voltar (18/12). Fora dela (modelo,
 * visualização), é o `useState` de sempre.
 */
export function useEstadoDaAba<T>(nome: string, inicial: T): [T, Dispatch<SetStateAction<T>>] {
  const rota = planoDoCaminho(usePathname());
  const [chave] = useState(() => (rota ? chaveDoItem(rota.tipo, rota.id) : null));
  // shortcut: a sessão guarda sem o tipo; cada nome é gravado só por este hook, com o mesmo `T`.
  const [valor, setValor] = useState<T>(() => (chave && temNaUi(chave, nome) ? daUi(chave, nome) as T : inicial));
  useEffect(() => {
    if (chave) guardarNaUi(chave, nome, valor);
  }, [chave, nome, valor]);
  return [valor, setValor];
}
