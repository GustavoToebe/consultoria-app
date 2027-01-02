import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { useCarregar } from './useCarregar';

/**
 * Cache SÓ em memória dos dados que as telas repetem a cada troca (troca entre os editores do aluno, pedido de 11/12): o
 * aluno, as listas de planos da pasta, as bibliotecas, o plano aberto. Nada vai para localStorage, sessionStorage nem
 * IndexedDB; sair da conta (`limparCacheDaSessao`, pelo `aoSair` do layout do treinador) e trocar de conta apagam tudo.
 *
 * - `buscarDaSessao`: devolve o guardado se ainda vale (`validade`), senão busca; pedidos iguais em voo viram um só.
 * - `preCarregar`: busca em segundo plano só o que falta ou venceu (o erro fica calado: a tela busca de novo ao abrir).
 * - `gravarNaSessao` / `esquecerDaSessao`: quem altera o dado no servidor (salvar, publicar) atualiza ou derruba.
 */
interface Guardado {
  valor: unknown;
  em: number;
}

const guardados = new Map<string, Guardado>();
const emVoo = new Map<string, Promise<unknown>>();
/** Sobe a cada limpeza: a resposta que estava em voo antes de sair da conta não volta para o cache. */
let geracao = 0;
let dono: string | null = null;

/**
 * Sobe a cada mudança. Quem lê o cache durante o desenho lê pela versão (`useVersaoDaSessao`): o React Compiler guarda o
 * resultado de uma função pelos argumentos, e ler o Map direto devolveria o valor de antes (o selo velho no seletor).
 */
let versao = 0;
const ouvintes = new Set<() => void>();
let avisoMarcado = false;
/**
 * Avisa numa tarefa à parte: nunca durante um desenho (a limpeza por outra conta roda no desenho) e só depois das
 * continuações da promessa que gravou. Avisar antes (microtarefa) forçava um desenho síncrono no meio do "Salvar e trocar"
 * do seletor: a guarda de saída tirava a entrada dela do histórico antes da troca, e o `popstate` dela desfazia a troca.
 */
function mudou(): void {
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

/** A versão do cache, para ler dele no desenho e redesenhar quando ele muda. */
export function useVersaoDaSessao(): number {
  return useSyncExternalStore(inscrever, lerVersao, lerVersao);
}

/** Dados comuns (aluno, listas, bibliotecas) valem 60 s sem nova busca; depois, mostra o guardado e revalida. */
export const VALIDADE_COMUM = 60_000;

/** Apaga tudo (sair da conta, outra conta). */
export function limparCacheDaSessao(): void {
  guardados.clear();
  mudou();
  emVoo.clear();
  geracao++;
}

/** A conta dona do cache: outra conta (entrar como, suporte) começa do zero. */
export function donoDaSessao(usuarioId: string | null | undefined): void {
  const novo = usuarioId ?? null;
  if (novo === dono) return;
  dono = novo;
  limparCacheDaSessao();
}

export function lerDaSessao<T>(chave: string): T | undefined {
  return guardados.get(chave)?.valor as T | undefined;
}

/** `lerDaSessao` no desenho: a versão (`useVersaoDaSessao`) entra só para o compilador ler de novo quando o cache muda. */
export function lerNaVersao<T>(chave: string, _versao: number): T | undefined {
  return lerDaSessao<T>(chave);
}

/** Quanto tempo faz que a chave foi guardada (infinito se não está). */
export function idadeNaSessao(chave: string, agora = Date.now()): number {
  const g = guardados.get(chave);
  return g ? agora - g.em : Number.POSITIVE_INFINITY;
}

export function gravarNaSessao(chave: string, valor: unknown, agora = Date.now()): void {
  guardados.set(chave, { valor, em: agora });
  mudou();
}

/** Guarda o resultado de uma escrita apenas se a sessão ainda for a que iniciou o pedido. */
export function aoConfirmarNaSessao<T>(aplicar: (valor: T) => void): (valor: T) => void {
  const daGeracao = geracao;
  return (valor) => { if (daGeracao === geracao) aplicar(valor); };
}

/** Diz se a sessão ainda é a de agora: quem deixa um pedido para depois confere antes de mandá-lo. */
export function marcaDaSessao(): () => boolean {
  const daGeracao = geracao;
  return () => daGeracao === geracao;
}

/** Derruba a chave, ou todas que começam com `prefixo` quando ele termina em `:`. */
export function esquecerDaSessao(chaveOuPrefixo: string): void {
  if (!chaveOuPrefixo.endsWith(':')) {
    if (guardados.delete(chaveOuPrefixo)) mudou();
    return;
  }
  for (const c of [...guardados.keys()]) if (c.startsWith(chaveOuPrefixo)) guardados.delete(c);
  mudou();
}

/**
 * Marca como vencidas (sem apagar) as chaves de `filtro` guardadas há mais de `maisVelhasQue` ms: quem lê ainda mostra o
 * guardado na hora, mas a próxima leitura revalida na rede (chegar de novo a uma tela que outra mudou, 15/12).
 */
export function envelhecerDaSessao(filtro: (chave: string) => boolean, maisVelhasQue: number, agora = Date.now()): void {
  for (const [c, g] of guardados) if (filtro(c) && agora - g.em > maisVelhasQue) g.em = 0;
}

/** Todas as chaves guardadas que começam com `prefixo` (as listas da pasta de qualquer geração). */
export function chavesDaSessao(prefixo: string): string[] {
  return [...guardados.keys()].filter((c) => c.startsWith(prefixo));
}

/** Busca na rede (um pedido por chave em voo) e guarda a resposta, se ninguém limpou o cache no meio. */
export function buscarNaRede<T>(chave: string, buscar: () => Promise<T>): Promise<T> {
  const voando = emVoo.get(chave);
  if (voando) return voando as Promise<T>;
  const daGeracao = geracao;
  const pedido = buscar().then(
    (valor) => {
      if (daGeracao === geracao) gravarNaSessao(chave, valor);
      return valor;
    },
  ).finally(() => {
    if (emVoo.get(chave) === pedido) emVoo.delete(chave);
  });
  emVoo.set(chave, pedido);
  return pedido;
}

/** O guardado se ainda vale; senão, da rede. */
export function buscarDaSessao<T>(chave: string, buscar: () => Promise<T>, validade = VALIDADE_COMUM): Promise<T> {
  if (guardados.has(chave) && idadeNaSessao(chave) < validade) return Promise.resolve(lerDaSessao<T>(chave) as T);
  return buscarNaRede(chave, buscar);
}

/** Em segundo plano: só busca o que falta ou venceu. */
export function preCarregar(chave: string, buscar: () => Promise<unknown>, validade = VALIDADE_COMUM): void {
  if (guardados.has(chave) && idadeNaSessao(chave) < validade) return;
  buscarNaRede(chave, buscar).catch(() => undefined);
}

/**
 * O `useCarregar` com o cache da sessão: com o dado guardado, ele aparece na hora (sem "carregando") e, vencido, é
 * revalidado em segundo plano. `ler: false` só grava (quem precisa sempre do dado fresco, como a Folha da pasta antes do
 * "Publicar tudo", continua buscando a cada abertura, mas alimenta o cache das outras telas). `usar: false`: o `useCarregar`
 * puro, sem ler nem gravar (o cartão que o app do aluno também usa: o cache só limpa ao sair do treinador). `recarregar`
 * vai sempre à rede.
 */
export function useCarregarDaSessao<T>(chave: string | null, buscar: (chave: string) => Promise<T>, { ler = true, validade = VALIDADE_COMUM, usar = true, aoVoltar = false } = {}) {
  const carga = useCarregar(chave, (c) => (!usar ? buscar(c) : ler ? buscarDaSessao(c, () => buscar(c), validade) : buscarNaRede(c, () => buscar(c))), { aoVoltar });
  const v = useVersaoDaSessao();
  const guardado = usar && ler && chave !== null ? lerNaVersao<T>(chave, v) : undefined;
  // Estável como o do `useCarregar` (há quem o ponha nas dependências de um efeito).
  const recarregarDaCarga = carga.recarregar;
  const recarregar = useCallback(() => {
    if (usar && chave !== null) esquecerDaSessao(chave);
    recarregarDaCarga();
  }, [usar, chave, recarregarDaCarga]);
  // O guardado vence: toda resposta desta chave passa por ele, e quem salva (`guardarPlanoSalvo`) o troca depois dela; o
  // seletor da moldura, que não desmonta, mostra o selo novo sem buscar de novo. Sem guardado (limpo), a resposta.
  const dados = guardado ?? carga.dados;
  return {
    ...carga,
    dados,
    carregando: carga.carregando && guardado === undefined,
    dadosDeOutraChave: carga.dadosDeOutraChave && guardado === undefined,
    definir: (valor: T, paraChave?: string) => {
      if (usar && chave !== null && (paraChave === undefined || paraChave === chave)) gravarNaSessao(chave, valor);
      carga.definir(valor, paraChave);
    },
    // Recarregar é sempre da rede (depois de salvar, o guardado ainda "valeria" e a tela mostraria o de antes, 15/12): o
    // guardado sai e a busca refeita grava o novo; até a resposta, a tela segue com o que tinha.
    recarregar,
  };
}

/**
 * No layout do treinador (sempre montado, desenha antes das telas): apaga o cache ao sair da conta, por qualquer caminho
 * (`aoSair` da sessão), e quando a conta muda sem sair (entrar como). Recebe a sessão para este módulo não depender dela.
 */
export function useLimparCacheAoSair(usuarioId: string | undefined, aoSair: (limpeza: () => Promise<void>) => () => void): void {
  donoDaSessao(usuarioId);
  useEffect(() => aoSair(async () => limparCacheDaSessao()), [aoSair]);
}
