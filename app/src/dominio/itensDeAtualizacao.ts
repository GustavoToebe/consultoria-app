import type { ItemDeAtualizacao, ItemDeAtualizacaoPadrao, OcorrenciaDaPasta, TipoDeAtualizacao } from '../api/tipos';
import { dataDaTelaNaFaixa } from './datasValidas';
import { dataParaTela } from './formatos';

/**
 * A lista de atualizações da pasta e a lista padrão da consultoria (plano atualizacoes-recorrentes-11-12.md, 3.1). As datas
 * de cada item são geradas só na API (`OcorrenciasDaPasta`, D6): aqui ficam os textos, o que dá para adicionar e a
 * conferência do formulário, que repete a da API (422 `ATUALIZACAO_ITEM_INVALIDO`).
 */

/** Igual a `AtualizacoesDaPasta.MAXIMO_DE_ITENS` na API (pasta e lista padrão). */
export const MAXIMO_DE_ITENS = 10;
export const SEMANAS_MINIMAS = 1;
export const SEMANAS_MAXIMAS = 12;

type Frequencia = Pick<ItemDeAtualizacao, 'tipo'> & { semanas?: number | null; data?: string | null };

/** Título da linha, a frequência: "Toda semana", "A cada 2 semanas", "Todo mês", "No fim do período", "Em 15/01/2027". */
export function frequenciaDoItem(i: Frequencia): string {
  if (i.tipo === 'FIM') return 'No fim do período';
  if (i.tipo === 'MENSAL') return 'Todo mês';
  if (i.tipo === 'DATA') return i.data ? `Em ${dataParaTela(i.data)}` : 'Numa data';
  return !i.semanas || i.semanas === 1 ? 'Toda semana' : `A cada ${i.semanas} semanas`;
}

/** O nome que o aluno vê (2.2): "Atualização semanal", "… a cada 2 semanas", "… mensal", "… do fim do período", "… de 15/01/2027". */
export function nomeDoItem(i: Frequencia): string {
  if (i.tipo === 'FIM') return 'Atualização do fim do período';
  if (i.tipo === 'MENSAL') return 'Atualização mensal';
  if (i.tipo === 'DATA') return i.data ? `Atualização de ${dataParaTela(i.data)}` : 'Atualização numa data';
  return !i.semanas || i.semanas === 1 ? 'Atualização semanal' : `Atualização a cada ${i.semanas} semanas`;
}

/** Onde o item vive: a pasta (com o período, que limita a data avulsa) ou a lista padrão (sem data avulsa). */
export type ContextoDoItem = { tipo: 'pasta'; inicio: string | null; fim: string | null } | { tipo: 'padrao' };

export interface OpcaoDeFrequencia { valor: TipoDeAtualizacao; rotulo: string; desabilitada?: boolean; motivo?: string }

/**
 * As frequências do formulário. "No fim do período" só quando a lista ainda não tem; "Numa data" só na pasta, e travada
 * com o motivo quando a pasta não tem período (a data precisa cair dentro dele).
 */
export function frequenciasParaAdicionar(itens: readonly Pick<ItemDeAtualizacao, 'tipo'>[], contexto: ContextoDoItem): OpcaoDeFrequencia[] {
  const opcoes: OpcaoDeFrequencia[] = [{ valor: 'SEMANAS', rotulo: 'A cada N semanas' }, { valor: 'MENSAL', rotulo: 'Todo mês' }];
  if (contexto.tipo === 'pasta') {
    const semPeriodo = !contexto.inicio || !contexto.fim;
    opcoes.push({ valor: 'DATA', rotulo: 'Numa data', ...(semPeriodo ? { desabilitada: true, motivo: 'Defina o início e o fim da pasta.' } : null) });
  }
  if (!itens.some((i) => i.tipo === 'FIM')) opcoes.push({ valor: 'FIM', rotulo: 'No fim do período' });
  return opcoes;
}

/** Por que o "Adicionar atualização" está travado; nulo = pode adicionar. */
export const motivoParaNaoAdicionar = (itens: readonly unknown[]): string | null =>
  itens.length >= MAXIMO_DE_ITENS ? `Use até ${MAXIMO_DE_ITENS} atualizações.` : null;

/** O que o formulário guarda: a data como foi digitada (dd/mm/aaaa). */
export interface RascunhoDoItem { tipo: TipoDeAtualizacao; semanas: number | null; data: string; questionarioId: string | null }
export const RASCUNHO_INICIAL: RascunhoDoItem = { tipo: 'SEMANAS', semanas: 1, data: '', questionarioId: null };

export type ErrosDoItem = Partial<Record<'semanas' | 'data', string>>;
export const ERRO_DAS_SEMANAS = `Use de ${SEMANAS_MINIMAS} a ${SEMANAS_MAXIMAS} semanas.`;
export const ERRO_DA_DATA = 'Escolha uma data dentro do período da pasta, de hoje em diante.';

/** A mesma conferência da API: semanas de 1 a 12 (inteiro); a data dentro do período da pasta e de hoje em diante. */
export function errosDoItem(r: RascunhoDoItem, contexto: ContextoDoItem, hoje: string): ErrosDoItem {
  const erros: ErrosDoItem = {};
  if (r.tipo === 'SEMANAS' && (r.semanas === null || !Number.isInteger(r.semanas) || r.semanas < SEMANAS_MINIMAS || r.semanas > SEMANAS_MAXIMAS)) {
    erros.semanas = ERRO_DAS_SEMANAS;
  }
  if (r.tipo === 'DATA') {
    const iso = contexto.tipo === 'pasta' ? dataDaTelaNaFaixa(r.data, 'PLANEJAMENTO', hoje) : null;
    const dentro = contexto.tipo === 'pasta' && !!iso && !!contexto.inicio && !!contexto.fim
      && iso >= contexto.inicio && iso <= contexto.fim && iso >= hoje;
    if (!dentro) erros.data = ERRO_DA_DATA;
  }
  return erros;
}

/** Corpo do `POST /pastas/{id}/atualizacoes/itens` (campo de outro tipo vai nulo). Só com o rascunho sem erro. */
export function corpoDoItem(r: RascunhoDoItem, hoje: string): Omit<ItemDeAtualizacao, 'id'> {
  return {
    tipo: r.tipo,
    semanas: r.tipo === 'SEMANAS' ? r.semanas : null,
    data: r.tipo === 'DATA' ? dataDaTelaNaFaixa(r.data, 'PLANEJAMENTO', hoje) ?? null : null,
    questionarioId: r.questionarioId,
  };
}

/** Item da lista padrão, que não tem data avulsa: o formulário dela não oferece "Numa data" (`frequenciasParaAdicionar`). */
export const itemPadraoDoRascunho = (r: RascunhoDoItem & { tipo: Exclude<TipoDeAtualizacao, 'DATA'> }): ItemDeAtualizacaoPadrao => ({
  tipo: r.tipo,
  semanas: r.tipo === 'SEMANAS' ? r.semanas : null,
  questionarioId: r.questionarioId,
});

/** A lista padrão mudou? Compara na ordem tipo, semanas e questionário (ausente = nulo), como a API. */
export function mesmaListaPadrao(a: readonly ItemDeAtualizacaoPadrao[], b: readonly ItemDeAtualizacaoPadrao[]): boolean {
  return a.length === b.length && a.every((x, k) =>
    x.tipo === b[k].tipo && (x.semanas ?? null) === (b[k].semanas ?? null) && (x.questionarioId ?? null) === (b[k].questionarioId ?? null));
}

const NAO_ENVIADA = new Set(['ABERTA', 'ATRASADA', 'AVISO', 'NENHUMA']);

/**
 * A ocorrência que a linha do item representa (o selo e a data): a enviada mais antiga (espera revisão), senão a não
 * enviada mais antiga (a lista vem em ordem de data; a não enviada segue respondível até ser enviada, D11), senão a última.
 */
export function ocorrenciaEmFoco(ocorrencias: readonly OcorrenciaDaPasta[]): OcorrenciaDaPasta | null {
  return ocorrencias.find((o) => o.fase === 'ENVIADA')
    ?? ocorrencias.find((o) => NAO_ENVIADA.has(o.fase))
    ?? ocorrencias[ocorrencias.length - 1]
    ?? null;
}

/**
 * As ocorrências agrupadas pelo item vivo e as que sobraram de item removido (a enviada ou com aviso de atraso fica, D11):
 * essas não somem, porque a enviada ainda pede revisão.
 */
export function ocorrenciasPorItem(ocorrencias: readonly OcorrenciaDaPasta[], itens: readonly Pick<ItemDeAtualizacao, 'id'>[]) {
  const vivos = new Set(itens.map((i) => i.id));
  const porItem = new Map<string, OcorrenciaDaPasta[]>();
  const soltas: OcorrenciaDaPasta[] = [];
  for (const o of ocorrencias) {
    if (!vivos.has(o.itemId)) { soltas.push(o); continue; }
    const doItem = porItem.get(o.itemId);
    if (doItem) doItem.push(o);
    else porItem.set(o.itemId, [o]);
  }
  return { doItem: (id: string) => porItem.get(id) ?? [], soltas };
}

/** A ocorrência no formato que `seloDaAtualizacaoDaPasta` e `dataDaAtualizacaoDaPasta` leem. */
export const comoAtualizacao = (o: OcorrenciaDaPasta) =>
  ({ fase: o.fase, dataAtualizacao: o.data, atrasoAte: o.atrasoAte, diasParaData: o.diasParaData, diasDeAtraso: o.diasDeAtraso });

export const textoDasDatas = (n: number) => (n === 1 ? '1 data' : `${n} datas`);
