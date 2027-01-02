import { aluno, listarAlimentos, listarErgogenicos, listarExercicios, listarPlanos, plano as buscarPlano } from '../../api/rotas';
import type { PlanoDetalhe, PlanoResumo, TipoPlano } from '../../api/tipos';
import { buscarPadraoDoEditor, CHAVE_DO_PADRAO_DO_EDITOR } from '../../ui/usePadraoDoEditor';
import { buscarDaSessao, useVersaoDaSessao, buscarNaRede, chavesDaSessao, esquecerDaSessao, gravarNaSessao, lerDaSessao, lerNaVersao, preCarregar } from '../../ui/cacheDaSessao';

/**
 * Chaves e regras do cache da sessão (`ui/cacheDaSessao`, só em memória) para os editores do plano do aluno: o detalhe do
 * plano aberto, as listas da pasta do seletor e os dados comuns de cada editor, com o pré-carregamento que a troca usa.
 * As chaves aqui são as mesmas dos `useCarregarDaSessao` dos editores: o pré-carregado é o que a tela lê.
 */

export const chaveDoPlano = (tipo: TipoPlano, id: string) => `plano:${tipo}:${id}`;
/** Listas de planos do aluno por tipo (as do seletor e da Folha da pasta); `geracao` sobe depois de criar um plano. */
export const chaveDasListas = (tipo: TipoPlano, alunoId: string, geracao: number) => `planos:${tipo}:${alunoId}:${geracao}`;
export const chaveDoAluno = (alunoId: string) => `aluno:${alunoId}`;

/** Dados comuns de cada editor, com a mesma regra de permissão do editor (a lista não pedida lá também não é pedida aqui). */
export const CHAVE_DOS_EXERCICIOS = 'biblioteca-exercicios';
export const CHAVE_DOS_ALIMENTOS = 'biblioteca-alimentos';
export const CHAVE_DOS_SUPLEMENTOS = 'biblioteca-suplementos-alimento';
export const CHAVE_DOS_ERGOGENICOS = 'biblioteca-ergogenicos';

/**
 * Quanto o detalhe pré-carregado vale sem revalidar ao abrir: o seletor acabou de buscá-lo. Mais velho que isso, o editor
 * abre com ele e revalida embaixo (outra pessoa pode ter salvo; o que chegar segue a regra do `usePlanoEditor`).
 */
export const VALIDADE_DO_PLANO = 15_000;

/** O detalhe do plano: o guardado se ainda vale, senão da rede (um pedido em voo por plano). `forcar`: sempre da rede. */
export function buscarPlanoNaSessao<C>(tipo: TipoPlano, id: string, forcar = false): Promise<PlanoDetalhe<C>> {
  const buscar = () => buscarPlano<C>(tipo, id);
  return forcar ? buscarNaRede(chaveDoPlano(tipo, id), buscar) : buscarDaSessao(chaveDoPlano(tipo, id), buscar, VALIDADE_DO_PLANO);
}

/** O detalhe guardado (para o editor abrir na hora). */
export function planoNaSessao<C>(tipo: TipoPlano, id: string | undefined): PlanoDetalhe<C> | undefined {
  return id ? lerDaSessao<PlanoDetalhe<C>>(chaveDoPlano(tipo, id)) : undefined;
}

/**
 * O resumo de um plano que ainda não abriu: do detalhe guardado ou de qualquer lista da pasta já lida. O topo do editor
 * usa para mostrar título, trilha e seletor do destino enquanto o detalhe chega.
 */
export function resumoNaSessao(tipo: TipoPlano, id: string | undefined): PlanoResumo | null {
  if (!id) return null;
  const detalhe = planoNaSessao(tipo, id);
  if (detalhe) return detalhe.plano;
  for (const chave of chavesDaSessao(`planos:${tipo}:`)) {
    const achado = lerDaSessao<PlanoResumo[]>(chave)?.find((p) => p.id === id);
    if (achado) return achado;
  }
  return null;
}

/** `resumoNaSessao` no desenho, redesenhando quando o cache muda (as listas chegam, o plano é salvo). Sem `id`, nulo. */
export function useResumoNaSessao(tipo: TipoPlano, id: string | undefined): PlanoResumo | null {
  return resumoNaVersao(tipo, id, useVersaoDaSessao());
}
function resumoNaVersao(tipo: TipoPlano, id: string | undefined, _versao: number): PlanoResumo | null {
  return resumoNaSessao(tipo, id);
}

/**
 * Depois de salvar ou publicar: o detalhe guardado passa a ser o que o servidor tem e o resumo do plano é trocado nas listas
 * guardadas (o selo do seletor e o da Folha da pasta saem dele).
 */
export function guardarPlanoSalvo<C>(tipo: TipoPlano, detalhe: PlanoDetalhe<C>): void {
  gravarNaSessao(chaveDoPlano(tipo, detalhe.plano.id), detalhe);
  for (const chave of chavesDaSessao(`planos:${tipo}:${detalhe.plano.alunoId}:`)) {
    const lista = lerDaSessao<PlanoResumo[]>(chave);
    if (lista?.some((p) => p.id === detalhe.plano.id)) gravarNaSessao(chave, lista.map((p) => (p.id === detalhe.plano.id ? detalhe.plano : p)));
  }
}

/**
 * Lista fresca de um tipo: o detalhe guardado de um plano que o servidor já tem mais novo (publicado pela Folha, salvo em
 * outra aba) sai do cache, para o editor não abrir uma versão velha e cair num conflito falso.
 */
export function conferirComALista(tipo: TipoPlano, lista: readonly PlanoResumo[]): void {
  for (const p of lista) {
    const guardado = planoNaSessao(tipo, p.id);
    if (guardado && guardado.plano.versao !== p.versao) esquecerDaSessao(chaveDoPlano(tipo, p.id));
  }
}

/**
 * A revalidação do plano que já está na tela (aberto do cache) só entra se o servidor tem outra versão e a tela não tem
 * nada por salvar nem salvamento em curso. Com edição local, fica a da tela: salvar cai no 409 `CONFLITO_EDICAO` de
 * sempre ("Este plano foi alterado em outra aba" → "Recarregar"), a regra de conflito que já existia.
 */
export function revalidacaoEntra(e: { versaoNaTela: number; versaoDoServidor: number; temAlteracao: boolean; salvando: boolean }): boolean {
  return e.versaoDoServidor !== e.versaoNaTela && !e.temAlteracao && !e.salvando;
}

/** As listas da pasta pela rede, conferindo os detalhes guardados. */
export function buscarListas(tipo: TipoPlano, alunoId: string): Promise<PlanoResumo[]> {
  return listarPlanos(tipo, alunoId).then((lista) => {
    conferirComALista(tipo, lista);
    return lista;
  });
}

const chaveDaGeracao = (alunoId: string) => `geracao-dos-planos:${alunoId}`;
/** Sobe quando um plano nasce ou some fora da tela que mostra as listas (o plano novo do Over): `usePlanosDaPasta` busca de novo. */
export const useGeracaoDosPlanos = (alunoId: string): number => lerNaVersao<number>(chaveDaGeracao(alunoId), useVersaoDaSessao()) ?? 0;
export function relerListas(alunoId: string): void {
  for (const tipo of ['treino', 'dieta', 'mobilidade'] satisfies TipoPlano[]) esquecerDaSessao(`planos:${tipo}:${alunoId}:`);
  gravarNaSessao(chaveDaGeracao(alunoId), (lerDaSessao<number>(chaveDaGeracao(alunoId)) ?? 0) + 1);
}

/** Ligar ou desfazer uma ligação de exercício muda treinos de vários alunos de uma vez: os guardados saem. O modelo não é guardado. */
export function esquecerTreinos(): void {
  esquecerDaSessao('plano:treino:');
  esquecerDaSessao('planos:treino:');
}

export interface PermissoesDoPreCarregamento {
  pode: (codigo: string) => boolean;
}

/**
 * Pré-carrega em segundo plano o que o editor de `tipo` lê ao abrir (o plano, o aluno e os dados comuns), em paralelo e
 * só o que falta ou venceu. Erro fica calado: o editor busca de novo ao abrir.
 */
export function preCarregarEditor(tipo: TipoPlano, planoId: string, alunoId: string, { pode }: PermissoesDoPreCarregamento): void {
  // O plano sempre de novo se não está guardado (sem validade: o guardado é revalidado pelo próprio editor ao abrir).
  preCarregar(chaveDoPlano(tipo, planoId), () => buscarPlano(tipo, planoId), Number.POSITIVE_INFINITY);
  preCarregar(chaveDoAluno(alunoId), () => aluno(alunoId));
  if (tipo === 'treino') {
    preCarregar(CHAVE_DOS_EXERCICIOS, () => listarExercicios());
    preCarregar(CHAVE_DO_PADRAO_DO_EDITOR, buscarPadraoDoEditor);
  }
  if (tipo === 'dieta') {
    preCarregar(CHAVE_DOS_ALIMENTOS, () => listarAlimentos());
    if (pode('BIBLIOTECA_LER')) preCarregar(CHAVE_DOS_SUPLEMENTOS, () => listarAlimentos(undefined, 'SUPLEMENTO'));
    if (pode('ERGOGENICO_LER') && pode('ERGOGENICO_ALTERAR')) preCarregar(CHAVE_DOS_ERGOGENICOS, () => listarErgogenicos());
  }
}
