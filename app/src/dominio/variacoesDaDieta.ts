import type { ConteudoDieta, Refeicao, VariacaoDaDieta } from '../api/tipos';
import { hojeEmBrasilia } from './agendaPresencial';
import { comUidsNovos, somar, type TotaisComFibra } from './dieta';
import { DIAS_CURTOS } from './editorTreino';
import { diaDaSemanaIso } from './formatos';
import { moverPara } from './reordenar';
import { novoUid } from './uid';

/**
 * Dieta por dia da semana (ciclo de carbo). Sem variações, `refeicoes` da raiz vale nos 7 dias; com variações, cada uma
 * guarda as suas e a raiz fica vazia. Dia: 1 = segunda ... 7 = domingo (o mesmo do treino). Quem consome (tela do aluno,
 * PDF, lista de compras) usa estas funções e não lê `refeicoes` direto.
 */

export const DIAS_DA_SEMANA = [1, 2, 3, 4, 5, 6, 7] as const;
/** Os mesmos limites do servidor (`ConteudoDieta.Variacao`). */
export const LIMITE_DE_VARIACOES = 7;
export const ROTULO_MAXIMO = 40;

const SUFIXO_DA_COPIA = ' (cópia)';

/** Variação que vale no dia; `null` sem variações **e** em dia descoberto (quem chama distingue por `c.variacoes.length`). */
export function variacaoDoDia(c: ConteudoDieta, dia: number): VariacaoDaDieta | null {
  return c.variacoes.find((v) => v.dias.includes(dia)) ?? null;
}

/** Refeições do dia: a raiz sem variações; com variações, as da variação do dia (`[]` em dia descoberto). */
export function refeicoesDoDia(c: ConteudoDieta, dia: number): Refeicao[] {
  if (c.variacoes.length === 0) return c.refeicoes;
  return variacaoDoDia(c, dia)?.refeicoes ?? [];
}

/** O total da semana da dieta e em quantos dias da semana há dieta marcada (a média por dia divide por eles). */
export interface TotalDaSemana {
  total: TotaisComFibra;
  dias: number;
}

/**
 * "Resumo da semana" da dieta (12/12): a regra do Total do dia (`somar` dos itens da opção A de cada refeição, item sem
 * valor fica de fora e marca "parcial"), dia a dia: sem variações, a raiz nos 7 dias (o total do dia × 7); com variações,
 * as refeições da variação de cada dia (`refeicoesDoDia`); dia sem dieta marcada não soma nada nem entra na média.
 */
export function totalDaSemana(c: ConteudoDieta): TotalDaSemana {
  const dias = DIAS_DA_SEMANA.filter((d) => c.variacoes.length === 0 || variacaoDoDia(c, d) !== null);
  return { total: somar(dias.flatMap((d) => refeicoesDoDia(c, d).flatMap((r) => r.opcoes[0]?.itens ?? []))), dias: dias.length };
}

/**
 * Variação que a tela do aluno mostra: a que ele escolheu à mão (se existe), senão a de hoje. `null` = sem variações **ou**
 * dia sem dieta marcada ("dia de descanso", publicável): quem chama distingue por `c.variacoes.length` e, no segundo caso,
 * não mostra refeições de outro dia como se fossem as de hoje.
 */
export function variacaoMostrada(c: ConteudoDieta, escolhidaUid: string | null, dia: number): VariacaoDaDieta | null {
  return c.variacoes.find((v) => v.uid === escolhidaUid) ?? variacaoDoDia(c, dia);
}

/** Uma parte da dieta com seus dias: serve PDF, lista de compras e editor. `uid` e `rotulo` nulos = a dieta sem variação. */
export interface SecaoDaDieta {
  uid: string | null;
  rotulo: string | null;
  dias: number[];
  refeicoes: Refeicao[];
}

/** Sem variações, uma seção com os 7 dias; com variações, uma por variação, na ordem da dieta. */
export function secoesDaDieta(c: ConteudoDieta): SecaoDaDieta[] {
  if (c.variacoes.length === 0) return [{ uid: null, rotulo: null, dias: [...DIAS_DA_SEMANA], refeicoes: c.refeicoes }];
  return c.variacoes.map((v) => ({ uid: v.uid, rotulo: v.rotulo, dias: v.dias, refeicoes: v.refeicoes }));
}

/**
 * A dieta só com a variação do uid (PDF e lista de uma variação só). Sem uid, uid que sumiu ou dieta sem variações: a
 * própria dieta (todas as variações, ou a raiz).
 */
export function soAVariacao(c: ConteudoDieta, uid: string | null): ConteudoDieta {
  const v = uid === null ? undefined : c.variacoes.find((x) => x.uid === uid);
  return v ? { ...c, variacoes: [v] } : c;
}

/** Dias sem variação marcada (publicar só avisa: o aluno vê "Sem dieta marcada para hoje"). Sem variações todos os dias valem, então `[]`. */
export function diasSemVariacao(c: ConteudoDieta): number[] {
  if (c.variacoes.length === 0) return [];
  return DIAS_DA_SEMANA.filter((d) => !c.variacoes.some((v) => v.dias.includes(d)));
}

/**
 * Passa o dia para a variação (22/12): sai da que o tinha e entra nela. Todo dia fica sempre com uma variação, então não há
 * "desmarcar": o dia que já é dela, uid desconhecido ou dia fora de 1 a 7 não mudam nada (a mesma referência).
 */
export function passarDia(c: ConteudoDieta, uid: string, dia: number): ConteudoDieta {
  const alvo = c.variacoes.find((v) => v.uid === uid);
  if (!alvo || alvo.dias.includes(dia) || !DIAS_DA_SEMANA.includes(dia as (typeof DIAS_DA_SEMANA)[number])) return c;
  return {
    ...c,
    variacoes: c.variacoes.map((v) => (v.uid === uid ? { ...v, dias: [...v.dias, dia].sort((a, b) => a - b) }
      : v.dias.includes(dia) ? { ...v, dias: v.dias.filter((d) => d !== dia) } : v)),
  };
}

/**
 * Duplica a variação logo depois dela: uids novos, **dias vazios** (o treinador marca; assim nunca nascem dois dias na
 * mesma variação) e rótulo "… (cópia)" cortado em {@link ROTULO_MAXIMO}. No limite de variações, não muda nada.
 */
export function duplicarVariacao(c: ConteudoDieta, uid: string): ConteudoDieta {
  const indice = c.variacoes.findIndex((v) => v.uid === uid);
  if (indice < 0 || c.variacoes.length >= LIMITE_DE_VARIACOES) return c;
  const origem = c.variacoes[indice];
  const copia: VariacaoDaDieta = {
    uid: novoUid(),
    rotulo: origem.rotulo.slice(0, ROTULO_MAXIMO - SUFIXO_DA_COPIA.length) + SUFIXO_DA_COPIA,
    dias: [],
    refeicoes: comUidsNovos(origem.refeicoes),
  };
  return { ...c, variacoes: [...c.variacoes.slice(0, indice + 1), copia, ...c.variacoes.slice(indice + 1)] };
}

/** Dieta sem variação vira a variação 1: a raiz vai para ela, com os 7 dias, e a raiz fica vazia. Já tem variações: igual. */
export function criarVariacoes(c: ConteudoDieta, rotulo = 'Variação 1'): ConteudoDieta {
  if (c.variacoes.length > 0) return c;
  return {
    ...c,
    refeicoes: [],
    variacoes: [{ uid: novoUid(), rotulo: rotulo.slice(0, ROTULO_MAXIMO), dias: [...DIAS_DA_SEMANA], refeicoes: c.refeicoes }],
  };
}

/** Dia de hoje (1 a 7) pela data de **Brasília**, não pelo fuso do aparelho; `agora` injetável para teste. */
export function diaDeHojeEmBrasilia(agora: Date = new Date()): number {
  return diaDaSemanaIso(hojeEmBrasilia(agora));
}

/** Variação aberta no editor: a do uid; uid nulo ou que sumiu (excluída, desfeita, modelo aplicado), a primeira. */
export function variacaoAberta(c: ConteudoDieta, uid: string | null): VariacaoDaDieta | null {
  return c.variacoes.find((v) => v.uid === uid) ?? c.variacoes[0] ?? null;
}

/** Refeições da seção que o editor mostra: `null` = a raiz (dieta sem variação); senão, as da variação do uid. */
export function refeicoesDaSecao(c: ConteudoDieta, uid: string | null): Refeicao[] {
  if (uid === null) return c.variacoes.length === 0 ? c.refeicoes : [];
  return c.variacoes.find((v) => v.uid === uid)?.refeicoes ?? [];
}

/**
 * Reescreve as refeições de uma seção. `null` só escreve na raiz da dieta **sem** variação; um uid, só na variação dele.
 * Com variações nunca escreve na raiz (a API recusa as duas juntas); alvo que não existe mais não muda nada.
 */
export function mudarRefeicoesDaSecao(c: ConteudoDieta, uid: string | null, fn: (r: Refeicao[]) => Refeicao[]): ConteudoDieta {
  if (uid === null) return c.variacoes.length === 0 ? { ...c, refeicoes: fn(c.refeicoes) } : c;
  if (!c.variacoes.some((v) => v.uid === uid)) return c;
  return { ...c, variacoes: c.variacoes.map((v) => (v.uid === uid ? { ...v, refeicoes: fn(v.refeicoes) } : v)) };
}

/** O nome como a tela o mostra; em branco, "Variação sem nome" (só dieta antiga: renomear não aceita vazio). */
export const nomeDaVariacao = (v: Pick<VariacaoDaDieta, 'rotulo'>): string => v.rotulo.trim() || 'Variação sem nome';

/** Troca o nome da variação (cortado em {@link ROTULO_MAXIMO}); uid desconhecido não muda nada. */
export function renomearVariacao(c: ConteudoDieta, uid: string, rotulo: string): ConteudoDieta {
  if (!c.variacoes.some((v) => v.uid === uid)) return c;
  return { ...c, variacoes: c.variacoes.map((v) => (v.uid === uid ? { ...v, rotulo: rotulo.slice(0, ROTULO_MAXIMO) } : v)) };
}

/** Quem fica com os dias da variação excluída: a primeira das outras; nulo quando ela é a única. */
export function herdeiraDosDias(c: ConteudoDieta, uid: string): VariacaoDaDieta | null {
  return c.variacoes.find((v) => v.uid !== uid) ?? null;
}

/**
 * Tira a variação; os dias dela passam para a {@link herdeiraDosDias} (nenhum dia fica sem dieta, 22/12). Nunca tira a última
 * (para isso, {@link usarEmTodosOsDias}).
 */
export function excluirVariacao(c: ConteudoDieta, uid: string): ConteudoDieta {
  const sai = c.variacoes.find((v) => v.uid === uid);
  const herdeira = herdeiraDosDias(c, uid);
  if (!sai || !herdeira) return c;
  const comDias = sai.dias.reduce((a, dia) => passarDia(a, herdeira.uid, dia), c);
  return { ...comDias, variacoes: comDias.variacoes.filter((v) => v.uid !== uid) };
}

/** O inverso de {@link criarVariacoes}: as refeições da variação voltam à raiz, valendo nos 7 dias, e as variações saem. */
export function usarEmTodosOsDias(c: ConteudoDieta, uid: string): ConteudoDieta {
  const v = c.variacoes.find((x) => x.uid === uid);
  return v ? { ...c, refeicoes: v.refeicoes, variacoes: [] } : c;
}

/**
 * "Criar variação" na dieta sem variação: a dieta vira a "Variação 1" (com os 7 dias) e nasce a "Variação 2", cópia dela
 * sem dia marcado. Já com variações: igual.
 */
export function dividirPorDia(c: ConteudoDieta): ConteudoDieta {
  if (c.variacoes.length > 0) return c;
  const com = criarVariacoes(c);
  const dividida = duplicarVariacao(com, com.variacoes[0].uid);
  return renomearVariacao(dividida, dividida.variacoes[1].uid, 'Variação 2');
}

/**
 * "+ Nova variação": uma variação vazia no fim (sem dia e sem refeição; a publicação pede os dois), com o primeiro nome
 * "Variação N" livre a partir de N = quantidade + 1. No limite ou sem variações (quem cria a primeira é
 * {@link dividirPorDia}), não muda nada.
 */
export function novaVariacao(c: ConteudoDieta): ConteudoDieta {
  if (c.variacoes.length === 0 || c.variacoes.length >= LIMITE_DE_VARIACOES) return c;
  const usados = new Set(c.variacoes.map((v) => v.rotulo.trim().toLowerCase()));
  let n = c.variacoes.length + 1;
  while (usados.has(`variação ${n}`)) n++;
  return { ...c, variacoes: [...c.variacoes, { uid: novoUid(), rotulo: `Variação ${n}`, dias: [], refeicoes: [] }] };
}

/**
 * Leva a variação de `de` para `para` (arrastar ou ⋯, 21/12). Como nas opções da refeição, o nome padrão ("Variação N")
 * acompanha a posição, que é o número do círculo; o nome escrito pelo treinador fica.
 */
export function moverVariacao(c: ConteudoDieta, de: number, para: number): ConteudoDieta {
  const movidas = moverPara(c.variacoes, de, para);
  if (movidas === c.variacoes) return c;
  return { ...c, variacoes: movidas.map((v, i) => (/^Variação \d+$/.test(v.rotulo.trim()) ? { ...v, rotulo: `Variação ${i + 1}` } : v)) };
}

/**
 * "Seg, Qua e Sex" (dias curtos, em ordem); três ou mais seguidos viram faixa: "Qua a Sex", "Seg e Qua a Sáb" (22/12). Sem
 * dia, "Nenhum dia".
 */
export function textoDosDiasCurtos(dias: number[]): string {
  const ordem = [...new Set(dias)].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b);
  if (ordem.length === 0) return 'Nenhum dia';
  const curto = (d: number) => DIAS_CURTOS[d - 1];
  const partes: string[] = [];
  for (let i = 0; i < ordem.length;) {
    let fim = i;
    while (ordem[fim + 1] === ordem[fim] + 1) fim++;
    if (fim - i >= 2) partes.push(`${curto(ordem[i])} a ${curto(ordem[fim])}`);
    else partes.push(...ordem.slice(i, fim + 1).map(curto));
    i = fim + 1;
  }
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}
