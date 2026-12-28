import type { PlanoResumo, TipoPlano } from '../api/tipos';
import { PERMISSOES_DO_PLANO } from '../dominio/permissoes';
import { planosDaPasta, versoesDasListas, type PlanosDaPasta } from '../dominio/publicarPasta';
import { useSessao } from '../sessao/SessaoProvider';
import { useCarregarDaSessao } from '../ui/cacheDaSessao';
import type { useCarregar } from '../ui/useCarregar';
import { buscarListas, chaveDasListas, useGeracaoDosPlanos } from './plano/cacheDosPlanos';

/** O carregamento dos planos de um tipo (o mesmo formato do `useCarregar`), repassado ao `CartaoPlanos`. */
export type CargaDosPlanos = ReturnType<typeof useCarregar<PlanoResumo[]>>;

/**
 * Planos do aluno por tipo, carregados uma vez para a Folha da pasta: o `CartaoPlanos` de cada tipo mostra a lista, o
 * "Publicar tudo" sabe quais têm alteração e a cópia sabe quais tipos estão na pasta. Só busca o tipo que a pessoa lê
 * (o resto fica desconhecido e a API decide) e só enquanto `pastaId` existe. `geracao` muda depois de publicar, renovar
 * ou mudar o período: as listas buscam de novo.
 *
 * As listas passam pelo cache da sessão (`plano/cacheDosPlanos`): toda busca grava lá e derruba o detalhe guardado de um
 * plano que o servidor já tem mais novo. `daSessao` (o seletor dos editores) também LÊ de lá, para a troca não buscar de
 * novo; sem ele (a Folha da pasta, antes do "Publicar tudo"), sempre busca na rede ao abrir, como antes.
 */
export function usePlanosDaPasta(alunoId: string, pastaId: string | null, geracaoDaTela: number, { daSessao = false } = {}) {
  const geracao = geracaoDaTela + useGeracaoDosPlanos(alunoId);
  const { pode, temFuncionalidade } = useSessao();
  const chave = (tipo: TipoPlano) => (pastaId && pode(PERMISSOES_DO_PLANO[tipo].ler) ? chaveDasListas(tipo, alunoId, geracao) : null);
  const treino = useCarregarDaSessao(chave('treino'), () => buscarListas('treino', alunoId), { ler: daSessao });
  const dieta = useCarregarDaSessao(chave('dieta'), () => buscarListas('dieta', alunoId), { ler: daSessao });
  const mobilidade = useCarregarDaSessao(chave('mobilidade'), () => buscarListas('mobilidade', alunoId), { ler: daSessao });
  const cargas: Record<TipoPlano, CargaDosPlanos> = { treino, dieta, mobilidade };
  // Lista que falhou ou ainda não chegou conta como desconhecida (nunca como "sem planos"); ao recarregar, vale a anterior.
  const conhecida = (c: CargaDosPlanos) => (c.erro ? null : c.dados ?? null);
  const listas = { treino: conhecida(treino), dieta: conhecida(dieta), mobilidade: conhecida(mobilidade) };
  const planos: PlanosDaPasta | null = pastaId
    ? planosDaPasta(pastaId, listas, temFuncionalidade('MOBILIDADE'))
    : null;
  // As versões saem das listas carregadas, não da flag do /eu: ela pode estar velha e esconder a mobilidade.
  const versoes = pastaId ? versoesDasListas(pastaId, listas) : {};
  /** Primeira carga de algum tipo ainda a caminho: a tela espera antes de liberar o que depende dela. */
  const carregando = Object.values(cargas).some((c) => c.carregando && !c.dados);
  /** Alguma lista sendo buscada (de novo ou pela primeira vez): o "Publicar tudo" espera, ou mandaria versões velhas. */
  const atualizando = Object.values(cargas).some((c) => c.carregando);
  /** Tipos cuja lista falhou ao carregar (só os que a pessoa lê são buscados). */
  const falhou: Partial<Record<TipoPlano, boolean>> = { treino: !!treino.erro, dieta: !!dieta.erro, mobilidade: !!mobilidade.erro };
  /** Busca de novo só as listas dos tipos indicados que falharam. */
  const recarregarFalhas = (tipos: TipoPlano[]) => {
    for (const tipo of tipos) if (cargas[tipo].erro) cargas[tipo].recarregar();
  };
  return { cargas, planos, versoes, carregando, atualizando, falhou, recarregarFalhas };
}
