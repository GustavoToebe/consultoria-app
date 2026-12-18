import type {
  AlimentoMarcado, ItemDieta, MarcacaoDoDia, OpcaoRefeicao, Refeicao, RefeicaoDoDiaMarcado, SubstitutoDieta,
} from '../api/tipos';
import { somar } from './dieta';
import { hojeEmBrasilia } from './financeiro';
import { textoDaQuantidade } from './medidaCaseira';

/**
 * Marcação de alimentos da dieta (18/12): o aluno marca o que comeu, item por item. Regras puras: quem marca, o que cada
 * refeição mostra, a barra do dia, o que faltou e a adesão da semana. Os valores de cada marcação são os do momento (do item
 * ou, com substituto, os do substituto), então republicar a dieta não muda o que já foi marcado. Nada aqui vai a log.
 */

/** O dia da marcação é o de Brasília (meia-noite de America/Sao_Paulo), nunca o do aparelho. */
export const diaDaMarcacao = (agora: Date = new Date()): string => hojeEmBrasilia(agora);

/** "HH:MM" em Brasília (UTC−3 fixo, como `hojeEmBrasilia`). */
export const horaEmBrasilia = (agora: Date = new Date()): string =>
  new Date(agora.getTime() - 3 * 3600 * 1000).toISOString().slice(11, 16);

export const chaveDoMarcado = (m: Pick<AlimentoMarcado, 'refeicaoUid' | 'opcaoUid' | 'itemUid'>): string =>
  `${m.refeicaoUid}|${m.opcaoUid}|${m.itemUid}`;

type SubstitutoComMacros = SubstitutoDieta & { proteina?: number | null; carboidrato?: number | null; gordura?: number | null };

/** O marcado de `item`, com os valores do item ou, havendo `substituto`, os do substituto (só o que ele tem; o resto fica nulo). */
export function marcadoDoItem(refeicaoUid: string, opcaoUid: string, item: ItemDieta, substituto: SubstitutoDieta | null = null): AlimentoMarcado {
  const base = { refeicaoUid, opcaoUid, itemUid: item.uid };
  if (!substituto) return { ...base, kcal: item.kcal, proteina: item.proteina, carboidrato: item.carboidrato, gordura: item.gordura, substituto: null };
  const s = substituto as SubstitutoComMacros;
  return {
    ...base, kcal: s.kcal ?? null, proteina: s.proteina ?? null, carboidrato: s.carboidrato ?? null, gordura: s.gordura ?? null,
    substituto: { alimentoId: s.alimentoId, nome: s.nome, quantidade: s.quantidade, unidade: s.unidade, kcal: s.kcal ?? null },
  };
}

/** Toque no check do item: marca (com os valores do item ou do substituto escolhido) ou, se já estava marcado, desmarca. */
export function alternarItem(marcados: AlimentoMarcado[], refeicaoUid: string, opcaoUid: string, item: ItemDieta, substituto: SubstitutoDieta | null = null): AlimentoMarcado[] {
  const novo = marcadoDoItem(refeicaoUid, opcaoUid, item, substituto);
  const chave = chaveDoMarcado(novo);
  return marcados.some((m) => chaveDoMarcado(m) === chave) ? marcados.filter((m) => chaveDoMarcado(m) !== chave) : [...marcados, novo];
}

/** O item já foi marcado (de qualquer jeito, com ou sem substituto)? */
export const itemMarcado = (marcados: AlimentoMarcado[], refeicaoUid: string, opcaoUid: string, itemUid: string): AlimentoMarcado | undefined =>
  marcados.find((m) => m.refeicaoUid === refeicaoUid && m.opcaoUid === opcaoUid && m.itemUid === itemUid);

/** "Marcar refeição inteira" na opção: marca os que faltam; com todos marcados, o mesmo botão desmarca a opção. */
export function alternarRefeicaoInteira(marcados: AlimentoMarcado[], refeicaoUid: string, opcao: OpcaoRefeicao): AlimentoMarcado[] {
  const faltam = opcao.itens.filter((i) => !itemMarcado(marcados, refeicaoUid, opcao.uid, i.uid));
  if (faltam.length === 0) return marcados.filter((m) => !(m.refeicaoUid === refeicaoUid && m.opcaoUid === opcao.uid));
  return [...marcados, ...faltam.map((i) => marcadoDoItem(refeicaoUid, opcao.uid, i))];
}

export type SituacaoDaRefeicao = 'nenhuma' | 'parte' | 'feita';

export interface EstadoDaRefeicao {
  situacao: SituacaoDaRefeicao;
  marcados: number;
  total: number;
  /** A opção a que os marcados pertencem (a de mais marcados; empate fica com a primeira); nula sem marcação. */
  opcaoUid: string | null;
}

/** "◐ em parte · 2 de 4" / "✓ feita": conta na opção que o aluno está comendo (a com mais marcados). Refeição sem itens não conta. */
export function estadoDaRefeicao(refeicao: Refeicao, marcados: AlimentoMarcado[]): EstadoDaRefeicao {
  let melhor: { opcao: OpcaoRefeicao; n: number } | null = null;
  for (const o of refeicao.opcoes) {
    const n = o.itens.filter((i) => itemMarcado(marcados, refeicao.uid, o.uid, i.uid)).length;
    if (n > 0 && (!melhor || n > melhor.n)) melhor = { opcao: o, n };
  }
  if (!melhor) return { situacao: 'nenhuma', marcados: 0, total: refeicao.opcoes[0]?.itens.length ?? 0, opcaoUid: null };
  const total = melhor.opcao.itens.length;
  return { situacao: melhor.n >= total ? 'feita' : 'parte', marcados: melhor.n, total, opcaoUid: melhor.opcao.uid };
}

/** "3 de 5 refeições" (as feitas, entre as que têm item). */
export function refeicoesFeitas(refeicoes: Refeicao[], marcados: AlimentoMarcado[]): { feitas: number; total: number } {
  const com = refeicoes.filter((r) => r.opcoes.some((o) => o.itens.length > 0));
  return { feitas: com.filter((r) => estadoDaRefeicao(r, marcados).situacao === 'feita').length, total: com.length };
}

export interface ValoresMarcados {
  kcal: number;
  proteina: number;
  carboidrato: number;
  gordura: number;
}

const soma = (xs: (number | null)[]): number => xs.reduce<number>((a, x) => a + (x ?? 0), 0);

/** A soma do que foi marcado (valor ausente não soma; o aluno nunca vê "—" na barra). */
export const valoresMarcados = (marcados: AlimentoMarcado[]): ValoresMarcados => ({
  kcal: soma(marcados.map((m) => m.kcal)), proteina: soma(marcados.map((m) => m.proteina)),
  carboidrato: soma(marcados.map((m) => m.carboidrato)), gordura: soma(marcados.map((m) => m.gordura)),
});

/** O planejado do dia: a primeira opção de cada refeição, a mesma soma do "Total do dia" da dieta (sem campo novo de meta). */
export function planejadoDoDia(refeicoes: Refeicao[]): ValoresMarcados {
  const t = somar(refeicoes.flatMap((r) => r.opcoes[0]?.itens ?? []));
  return { kcal: t.kcal ?? 0, proteina: t.proteina ?? 0, carboidrato: t.carboidrato ?? 0, gordura: t.gordura ?? 0 };
}

export interface BlocoDaBarra {
  refeicaoUid: string;
  nome: string;
  /** Kcal só dos itens marcados da refeição (a em parte entra com o que foi marcado). */
  kcal: number;
}

export interface BarraDoDia {
  kcal: number;
  meta: number;
  /** Kcal que faltam para a meta (0 passando dela). */
  faltam: number;
  /** Kcal acima da meta (0 antes dela): bloco âmbar, nunca vermelho. */
  excedente: number;
  /** Um bloco por refeição com marcação, na ordem do dia. */
  blocos: BlocoDaBarra[];
}

/** A barra de calorias do dia: um bloco por refeição marcada, o que falta e o excedente (sem meta, nada falta nem sobra). */
export function barraDoDia(refeicoes: Refeicao[], marcados: AlimentoMarcado[]): BarraDoDia {
  const blocos = refeicoes
    .map((r) => ({ refeicaoUid: r.uid, nome: r.nome, kcal: soma(marcados.filter((m) => m.refeicaoUid === r.uid).map((m) => m.kcal)), temMarca: marcados.some((m) => m.refeicaoUid === r.uid) }))
    .filter((b) => b.temMarca)
    .map(({ temMarca: _, ...b }) => b);
  const kcal = blocos.reduce((a, b) => a + b.kcal, 0);
  const meta = planejadoDoDia(refeicoes).kcal;
  return { kcal, meta, faltam: Math.max(0, meta - kcal), excedente: meta > 0 ? Math.max(0, kcal - meta) : 0, blocos };
}

/** "Proteína 156,8 / 200 g · faltam 43 g": o marcado, a meta (o planejado) e o que falta. */
export function proteinaDoDia(refeicoes: Refeicao[], marcados: AlimentoMarcado[]): { marcada: number; meta: number; faltam: number } {
  const marcada = valoresMarcados(marcados).proteina;
  const meta = planejadoDoDia(refeicoes).proteina;
  return { marcada, meta, faltam: Math.max(0, meta - marcada) };
}

/** As refeições do dia como a dieta as pedia, para a adesão da semana sair sem reabrir a dieta daquele dia. */
export const refeicoesDoDiaMarcado = (refeicoes: Refeicao[]): RefeicaoDoDiaMarcado[] =>
  refeicoes.filter((r) => (r.opcoes[0]?.itens.length ?? 0) > 0).map((r) => ({ uid: r.uid, nome: r.nome, itens: r.opcoes[0].itens.length }));

export interface QueFaltou {
  refeicaoUid: string;
  /** Posição da refeição no dia, de 1 ("refeição 2"). */
  numero: number;
  itens: ItemDieta[];
}

/**
 * O que ficou sem marcar nas refeições anteriores (as de horário já passado; sem horário, as antes da última com marcação),
 * da opção que o aluno vinha comendo ou, sem marcação, da primeira. Refeição feita não entra.
 */
export function queFaltou(refeicoes: Refeicao[], marcados: AlimentoMarcado[], agora: Date = new Date()): QueFaltou[] {
  const hhmm = horaEmBrasilia(agora);
  const ultimaComMarca = refeicoes.reduce((u, r, i) => (marcados.some((m) => m.refeicaoUid === r.uid) ? i : u), -1);
  const saida: QueFaltou[] = [];
  refeicoes.forEach((r, i) => {
    const anterior = r.horario ? r.horario < hhmm : i < ultimaComMarca;
    if (!anterior) return;
    const estado = estadoDaRefeicao(r, marcados);
    if (estado.situacao === 'feita') return;
    const opcao = r.opcoes.find((o) => o.uid === estado.opcaoUid) ?? r.opcoes[0];
    const itens = (opcao?.itens ?? []).filter((it) => !itemMarcado(marcados, r.uid, opcao.uid, it.uid));
    if (itens.length > 0) saida.push({ refeicaoUid: r.uid, numero: i + 1, itens });
  });
  return saida;
}

/** "Faltou da refeição 2: Banana · 120 g" (sem tom de bronca). */
export const textoDoQueFaltou = (f: QueFaltou): string =>
  `Faltou da refeição ${f.numero}: ${f.itens.map((i) => `${i.nome || 'Alimento'} · ${textoDaQuantidade(i)}`).join('; ')}`;

export type AdesaoDaDieta =
  | { usa: false }
  | { usa: true; semDados: true }
  | { usa: true; semDados: false; percentual: number; diasComMarcacao: number; emParte: { nome: string; dias: number }[] };

/**
 * A adesão da semana na ficha do treinador: alimentos marcados ÷ alimentos planejados, só nos dias com registro (dia sem
 * linha é "não marcou", nunca zero). Aluno com a marcação desligada é "não usa" (nunca 0%). `emParte`: as refeições que mais
 * ficaram pela metade (a lista, em ordem, até 3).
 */
export function adesaoDaDieta(ativa: boolean, dias: MarcacaoDoDia[]): AdesaoDaDieta {
  if (!ativa) return { usa: false };
  const comRegistro = dias.filter((d) => d.marcados.length > 0 && d.refeicoes.length > 0);
  if (comRegistro.length === 0) return { usa: true, semDados: true };
  let planejados = 0;
  let marcadosNoPlano = 0;
  const parte = new Map<string, number>();
  for (const d of comRegistro) {
    for (const r of d.refeicoes) {
      const n = Math.min(d.marcados.filter((m) => m.refeicaoUid === r.uid).length, r.itens);
      planejados += r.itens;
      marcadosNoPlano += n;
      if (n > 0 && n < r.itens) parte.set(r.nome, (parte.get(r.nome) ?? 0) + 1);
    }
  }
  const emParte = [...parte].map(([nome, dias]) => ({ nome, dias })).sort((a, b) => b.dias - a.dias || a.nome.localeCompare(b.nome, 'pt-BR')).slice(0, 3);
  return { usa: true, semDados: false, percentual: planejados ? Math.round((marcadosNoPlano / planejados) * 100) : 0, diasComMarcacao: comRegistro.length, emParte };
}

/**
 * O que o `AlunoProvider` oferece às telas (`useAluno().marcacaoDaDieta`). O dia sai fundido (servidor + aparelho, o do aparelho
 * ganha); `gravarDia` grava no aparelho na hora e entra na fila de envio; desligar a preferência também grava no aparelho e envia
 * quando houver internet. Em prévia ("Ver como o aluno") a tela não grava.
 */
export interface MarcacaoDaDietaDoAluno {
  /** Preferência "Marcar alimentos da dieta" (ligada por padrão). */
  ativa: boolean;
  definirAtiva: (ativa: boolean) => void;
  /** Os marcados do dia (`data` = `diaDaMarcacao()`); dia sem registro devolve `marcados` e `refeicoes` vazios. */
  diaDaMarcacao: (data: string) => MarcacaoDoDia;
  gravarDia: (data: string, marcados: AlimentoMarcado[], refeicoes: RefeicaoDoDiaMarcado[]) => void;
}
