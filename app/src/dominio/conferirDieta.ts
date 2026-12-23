import type { PropostaDoPlano } from '../api/leituras';
import type { Alimento, ConteudoDieta, ItemDieta, Refeicao, UnidadeAlimento } from '../api/tipos';
import { normalizarDieta, recalcularItem, semConversao } from './dieta';
import type { Dicionario } from './dicionarioDoColar';
import { chaveDoAlimento, comSubstitutosDaObservacao, lerDietaDeTexto, ligarAlimento, type LeituraDaDieta } from './importarDietaDeTexto';
import { textoDaQuantidade } from './medidaCaseira';
import { numeroParaTela } from './formatos';
import type { GrupoDaConferencia } from './trazerPronto';
import { secoesDaDieta } from './variacoesDaDieta';

/** Dieta lida (texto ou arquivo) na conferência do "Trazer pronto": nada disto está no plano ainda. */
export interface DietaLida extends LeituraDaDieta {
  /** Itens que a pessoa mandou ignorar. */
  ignorados: string[];
  /** Alimentos (pelo uid do item) que a pessoa escreveu para usar só nesta dieta, fora da biblioteca de propósito. */
  soAqui: Record<string, Alimento>;
  /** A IA leu (a origem mostrada em cada item). */
  comIa?: boolean;
}

export const dietaDoTexto = (l: LeituraDaDieta): DietaLida => ({ ...l, ignorados: [], soAqui: {} });

const mudarItens = <T extends Pick<LeituraDaDieta, 'refeicoes' | 'variacoes'>>(l: T, fn: (i: ItemDieta) => ItemDieta | null): T => {
  const nas = (refeicoes: Refeicao[]) => refeicoes.map((r) => ({
    ...r, opcoes: r.opcoes.map((o) => ({ ...o, itens: o.itens.map(fn).filter((i) => i !== null) })),
  }));
  return { ...l, refeicoes: nas(l.refeicoes), variacoes: l.variacoes.map((v) => ({ ...v, refeicoes: nas(v.refeicoes) })) };
};
const itensDe = (l: Pick<LeituraDaDieta, 'refeicoes' | 'variacoes'>): ItemDieta[] =>
  [...l.refeicoes, ...l.variacoes.flatMap((v) => v.refeicoes)].flatMap((r) => r.opcoes.flatMap((o) => o.itens));

/**
 * A dieta que a API leu do arquivo: os itens ligados ganham os valores da biblioteca (`recalcularItem`; a API não os manda) e
 * o que ela não ligou tenta o nome e o dicionário (`achar`), como no texto. O que não casa fica com o nome do arquivo e sem kcal.
 */
export function dietaDoArquivoLido(lida: ConteudoDieta, avisos: string[], alimentos: readonly Alimento[], achar: (nome: string) => Alimento | null): DietaLida {
  const dieta = normalizarDieta(lida);
  const porId = new Map(alimentos.map((a) => [a.id, a]));
  const origens: LeituraDaDieta['origens'] = {};
  const base = mudarItens({ refeicoes: dieta.refeicoes, variacoes: dieta.variacoes }, (i) => {
    origens[i.uid] = { termo: i.nome, medida: null };
    const alimento = i.alimentoId ? undefined : achar(i.nome);
    const ligado = alimento ? ligarAlimento(i, alimento, null) : i.alimentoId ? recalcularItem(i, porId.get(i.alimentoId)) : i;
    return comSubstitutosDaObservacao(ligado, achar);
  });
  const itens = itensDe(base);
  return {
    ...base,
    objetivo: dieta.objetivo,
    orientacoes: dieta.orientacoes,
    aguaLitros: dieta.aguaLitros,
    origens,
    avisos: dieta.suplementacao.length ? [...avisos, 'A suplementação do arquivo não entra: use a aba Suplementação dos Complementos.'] : avisos,
    ignoradas: [],
    ignorados: [],
    soAqui: {},
    resumo: {
      refeicoes: secoesDaDieta({ ...dieta, ...base }).reduce((n, s) => n + s.refeicoes.length, 0), alimentos: itens.length,
      semVinculo: itens.filter((i) => !i.alimentoId).length, semQuantidade: itens.filter((i) => i.quantidade === null).length,
      variacoes: base.variacoes.length, orientacoes: dieta.orientacoes.length,
    },
  };
}

/** O que falta no item: vínculo, quantidade, ou uma unidade que a biblioteca não converte (o kcal ficaria "—"). */
export function duvidasDoItem(i: ItemDieta, alimento: Alimento | undefined, soAqui = false): string[] {
  return [
    ...(i.alimentoId || soAqui ? [] : ['Fora da biblioteca']),
    ...(i.quantidade === null ? ['Sem quantidade'] : semConversao(i, alimento) ? [`A biblioteca não tem o peso de 1 ${i.unidade}`] : []),
  ];
}

const textoDosSubstitutos = (i: ItemDieta) => (i.substitutos?.length
  ? `ou ${i.substitutos.map((s) => `${s.nome} ${numeroParaTela(s.quantidade ?? 0)} ${s.unidade}`).join(', ')}` : null);

export function conferirDieta(l: DietaLida, alimentos: readonly Alimento[]): GrupoDaConferencia[] {
  const porId = new Map(alimentos.map((a) => [a.id, a]));
  const grupo = (r: Refeicao, variacao: string | null): GrupoDaConferencia => ({
    uid: r.uid,
    titulo: [variacao, r.nome, r.horario ?? 'sem horário'].filter(Boolean).join(' · '),
    itens: r.opcoes.flatMap((o) => o.itens.map((i) => ({
      uid: i.uid,
      nome: i.nome,
      termo: l.origens[i.uid]?.termo ?? i.nome,
      detalhe: [r.opcoes.length > 1 ? `Opção ${o.rotulo}` : null, i.quantidade === null ? null : textoDaQuantidade(i), textoDosSubstitutos(i), i.observacao].filter(Boolean).join(' · ') || null,
      vinculado: !!i.alimentoId,
      duvidas: duvidasDoItem(i, i.alimentoId ? porId.get(i.alimentoId) : undefined, !!l.soAqui[i.uid]),
    }))),
  });
  return [...l.refeicoes.map((r) => grupo(r, null)), ...l.variacoes.flatMap((v) => v.refeicoes.map((r) => grupo(r, v.rotulo)))];
}

/** Item manual com os valores do alimento escrito na conferência (o `recalcularItem` não mexe em manual). */
const comValoresDe = (i: ItemDieta, alimento: Alimento): ItemDieta => ({ ...recalcularItem({ ...i, manual: false }, alimento), manual: true });

/** O alimento escrito na conferência para usar só nesta dieta: nome e valores para a quantidade do item, sem ligar à biblioteca. */
export const usarSoAqui = (l: DietaLida, uid: string, alimento: Alimento): DietaLida => ({
  ...mudarItens(l, (i) => (i.uid === uid ? { ...comValoresDe({ ...i, nome: alimento.nome }, alimento), alimentoId: null } : i)),
  soAqui: { ...l.soAqui, [uid]: alimento },
});

/** Liga todas as ocorrências do mesmo nome no texto (as já ligadas não mudam, salvo a `uid`). */
export function ligarItem(l: DietaLida, uid: string, alimento: Alimento): DietaLida {
  const chave = chaveDoAlimento(l.origens[uid]?.termo ?? '');
  return mudarItens(l, (i) => (i.uid === uid || (!i.alimentoId && chave && chaveDoAlimento(l.origens[i.uid]?.termo ?? '') === chave)
    ? ligarAlimento(i, alimento, l.origens[i.uid]?.medida ?? null) : i));
}

/** A quantidade digitada na conferência: sai a medida caseira, que descrevia a de antes. */
export function mudarQuantidade(l: DietaLida, uid: string, quantidade: number | null, unidade: UnidadeAlimento, alimento: Alimento | undefined): DietaLida {
  return mudarItens(l, (i) => {
    if (i.uid !== uid) return i;
    const novo = { ...i, quantidade: quantidade && quantidade > 0 ? quantidade : null, unidade, medidaCaseira: null, medidaCaseiraQtd: null };
    return l.soAqui[uid] ? comValoresDe(novo, l.soAqui[uid]) : recalcularItem(novo, alimento);
  });
}

export const itemLido = (l: DietaLida, uid: string): ItemDieta | undefined => itensDe(l).find((i) => i.uid === uid);

/** O que entra no editor: sem os ignorados e sem refeição ou variação que ficou vazia. */
export function dietaConferida(l: DietaLida): LeituraDaDieta {
  const fora = new Set(l.ignorados);
  const semFora = mudarItens(l, (i) => (fora.has(i.uid) ? null : i));
  const cheias = (refeicoes: Refeicao[]) => refeicoes.filter((r) => r.opcoes.some((o) => o.itens.length > 0));
  const refeicoes = cheias(semFora.refeicoes);
  const variacoes = semFora.variacoes.map((v) => ({ ...v, refeicoes: cheias(v.refeicoes) })).filter((v) => v.refeicoes.length > 0);
  return {
    ...semFora, refeicoes, variacoes,
    resumo: { ...l.resumo, refeicoes: refeicoes.length + variacoes.reduce((n, v) => n + v.refeicoes.length, 0), alimentos: itensDe({ refeicoes, variacoes }).length },
  };
}

/** A proposta da leitura única: o que o servidor leu (IA ou formato conhecido) ou, sem isso, o texto dela pelo leitor do app. */
export function dietaDaProposta(p: PropostaDoPlano, { alimentos, dicionario, achar }: {
  alimentos: readonly Alimento[];
  dicionario: Dicionario<Alimento>;
  achar: (nome: string) => Alimento | null;
}): DietaLida {
  if (p.dieta) return { ...dietaDoArquivoLido(p.dieta, p.avisos, alimentos, achar), comIa: p.lidoComIa };
  const lida = dietaDoTexto(lerDietaDeTexto(p.texto ?? '', alimentos, dicionario));
  return { ...lida, avisos: [...p.avisos, ...lida.avisos], comIa: p.lidoComIa };
}
