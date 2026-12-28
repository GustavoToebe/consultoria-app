import type { AnilhaNoSuporte } from './aparelho';
import { pesoDoInventarioValido } from './cargasPossiveis';
import { numeroParaTela } from './formatos';

/**
 * Unidade em que a pessoa vê e digita a carga. A carga é guardada SEMPRE em kg (aparelho, fila offline, API e banco):
 * a libra só existe na borda da tela. Nada aqui reescreve plano nem registro, e nada aqui decide progressão.
 */
export type UnidadeDeCarga = 'kg' | 'lb';

export const UNIDADES_DE_CARGA: readonly UnidadeDeCarga[] = ['kg', 'lb'];

/** 1 lb em kg (definição legal; nada de 0,4536). */
export const KG_POR_LIBRA = 0.45359237;

/** Casas do que é guardado (`numeric(7,2)` no banco). */
const CASAS_GUARDADAS_KG = 2;
/** Casas do que se mostra e se digita em libra: com 1 casa, ida e volta devolve o mesmo número (erro máximo 0,011 lb < 0,05). */
export const CASAS_EM_LIBRA = 1;

const arredondar = (n: number, casas: number) => Math.round(n * 10 ** casas) / 10 ** casas;
const finito = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

/**
 * Unidade em uso: a de quem vê (aluno ou treinador, cada um a sua), só com a chave da plataforma ligada. Chave desligada
 * com `lb` salvo de antes é kg.
 */
export function unidadeEfetiva(e: { chaveLigada: boolean; preferida: UnidadeDeCarga }): UnidadeDeCarga {
  return e.chaveLigada && e.preferida === 'lb' ? 'lb' : 'kg';
}

/** kg guardado → número para a tela. Em kg, o próprio valor; em lb, arredondado a 1 casa só para mostrar (o guardado não muda). */
export function kgParaTela(kg: number | null | undefined, unidade: UnidadeDeCarga): number | null {
  if (!finito(kg)) return null;
  return unidade === 'kg' ? kg : arredondar(kg / KG_POR_LIBRA, CASAS_EM_LIBRA);
}

/** Passo da grade de kg preferida ao converter (todo `arredondamentoKg` da metodologia é múltiplo dele). */
const GRADE_EM_KG = 0.05;

/**
 * Número digitado na unidade da pessoa → kg a guardar (2 casas). Em kg, o próprio valor, como sempre foi.
 *
 * Em libra, vários kg de 2 casas mostram o mesmo número (a janela de 0,1 lb tem ~0,045 kg). Entre eles, prefere o
 * múltiplo de 0,05 kg: assim a carga que veio do plano ou de um registro em kg (60 kg = "132,3 lb") volta igual quando o
 * aluno digita o que está vendo (132,3 → 60, não 60,01), sem recorde falso nem "mesma carga" que deixa de casar. Como a
 * janela é menor que 0,05, há no máximo um múltiplo nela: todo kg múltiplo de 0,05 faz ida e volta exata. Sem múltiplo
 * na janela, vale o arredondamento normal de 2 casas, que também lê de volta o mesmo número em lb.
 */
export function telaParaKg(valor: number | null | undefined, unidade: UnidadeDeCarga): number | null {
  if (!finito(valor)) return null;
  if (unidade === 'kg') return valor;
  const exato = valor * KG_POR_LIBRA;
  const naGrade = arredondar(Math.round(exato / GRADE_EM_KG) * GRADE_EM_KG, CASAS_GUARDADAS_KG);
  return kgParaTela(naGrade, 'lb') === arredondar(valor, CASAS_EM_LIBRA) ? naGrade : arredondar(exato, CASAS_GUARDADAS_KG);
}

/** O número de "62,5 kg" ou "137,8 lb" sem a unidade (vírgula decimal); sem valor, "—". */
export function numeroDaCarga(kg: number | null | undefined, unidade: UnidadeDeCarga): string {
  return numeroParaTela(kgParaTela(kg, unidade), unidade === 'kg' ? CASAS_GUARDADAS_KG : CASAS_EM_LIBRA);
}

/** "62,5 kg" ou "137,8 lb". Sem valor, "— kg" (como o resto do app). */
export function textoDaCarga(kg: number | null | undefined, unidade: UnidadeDeCarga): string {
  return `${numeroDaCarga(kg, unidade)} ${unidade}`;
}

/** Menor passo dos botões −/+ em libra, e o múltiplo a que o passo se arredonda (anilhas de 2,5 lb). */
const PASSO_MINIMO_EM_LIBRA = 2.5;

/**
 * Passo dos botões −/+ no que a pessoa vê (decisão do Gustavo, 04/11). Em kg, o `arredondamentoKg` da metodologia como é.
 * Em libra, ele convertido e arredondado ao múltiplo de 2,5 lb mais próximo, no mínimo 2,5 lb (2,5 kg = 5 lb; 1 kg = 2,5 lb;
 * 5 kg = 10 lb): o aluno em libra anda de anilha em anilha, e não por 105,5 lb.
 */
export function passoNaTela(passoKg: number, unidade: UnidadeDeCarga): number {
  if (unidade === 'kg') return passoKg;
  return Math.max(PASSO_MINIMO_EM_LIBRA, Math.round(passoKg / KG_POR_LIBRA / PASSO_MINIMO_EM_LIBRA) * PASSO_MINIMO_EM_LIBRA);
}

/** Passo dos botões −/+ no rótulo: "0,5 kg" ou "5 lb" (`passoNaTela`). */
export function textoDoPasso(passoKg: number, unidade: UnidadeDeCarga): string {
  return `${numeroParaTela(passoNaTela(passoKg, unidade))} ${unidade}`;
}

/** Nome por extenso, para o leitor de tela ("Peso da série 2, em libras"). */
export function nomeDaUnidade(unidade: UnidadeDeCarga): string {
  return unidade === 'kg' ? 'quilos' : 'libras';
}

/** Número com separador decimal: o que a máscara em libra corta para 1 casa. */
const NUMERO_COM_CASAS = /^\s*(-?\d+)[.,](\d*)\s*$/;

/**
 * Máscara do campo de carga: em libra, corta o número para 1 casa (o que o ida e volta garante). Só mexe num número
 * bem formado: texto que não é número ("abc", "6x2") fica como foi digitado, para o campo marcar "Número inválido." e
 * travar o ✓ como em kg (apagar o que não é número deixaria o campo vazio e o ✓ livre). Em kg, nenhuma (como sempre foi).
 */
export function mascaraDaCarga(unidade: UnidadeDeCarga): ((texto: string) => string) | undefined {
  if (unidade !== 'lb') return undefined;
  return (texto) => {
    const m = NUMERO_COM_CASAS.exec(texto);
    return m ? `${m[1]},${m[2].slice(0, CASAS_EM_LIBRA)}` : texto;
  };
}

/**
 * Carga extra (21/12, `docs/planos/registro-e-acompanhamento-21-12.md`, passo 1): a carga do registro é a soma de uma BASE e
 * de um ADICIONAL, cada um na unidade em que o aluno o digitou (ex.: 230 lb + 2,5 kg). O registro continua guardando só a
 * soma em kg (gráfico, recorde e progressão); os dois componentes ficam à parte, como foram digitados, e a unidade de exibição
 * nunca os reescreve. Espelho de `execucao/RegrasDeCargaExtra` (Java): os mesmos casos nos dois testes.
 */
export interface ComponenteDeCarga {
  valor: number;
  unidade: UnidadeDeCarga;
}
export interface CargaExtra {
  base: ComponenteDeCarga;
  adicional: ComponenteDeCarga;
  /** As anilhas que formam o adicional (aí ele é em kg e igual à soma delas). O peso do equipamento não entra. */
  anilhas?: AnilhaNoSuporte[];
}

/** Teto da carga de qualquer série (`SincronizacaoService.CARGA_MAXIMA` e o CHECK do banco). */
export const CARGA_MAXIMA_KG = 2000;

/** Casas aceitas por unidade: o que é guardado em kg (2) e o que se digita em libra (1). */
const CASAS_DO_COMPONENTE: Record<UnidadeDeCarga, number> = { kg: CASAS_GUARDADAS_KG, lb: CASAS_EM_LIBRA };

/** Unidades de 1e-9 kg: libra em décimos × 0,45359237 kg e kg em centésimos, tudo em inteiros (sem erro de ponto flutuante). */
const NANO_KG_POR_DECIMO_DE_LIBRA = 45_359_237;
const NANO_KG_POR_CENTESIMO_DE_KG = 10_000_000;

function emNanoKg(c: ComponenteDeCarga): number {
  return c.unidade === 'lb'
    ? Math.round(c.valor * 10) * NANO_KG_POR_DECIMO_DE_LIBRA
    : Math.round(c.valor * 100) * NANO_KG_POR_CENTESIMO_DE_KG;
}

function componenteValido(c: ComponenteDeCarga | null | undefined): c is ComponenteDeCarga {
  if (!c || !UNIDADES_DE_CARGA.includes(c.unidade) || !finito(c.valor) || c.valor <= 0) return false;
  const f = 10 ** CASAS_DO_COMPONENTE[c.unidade];
  return Math.abs(c.valor * f - Math.round(c.valor * f)) < 1e-6;
}

/** Os mesmos limites de `RegrasDeMontagem.anilhaValida`. */
const ANILHAS_NO_ADICIONAL_MAXIMO = 12;
const QUANTIDADE_DA_ANILHA_MAXIMA = 20;

/** Soma das anilhas em kg, ou `null` se a lista não vale. */
export function somaDasAnilhas(anilhas: readonly AnilhaNoSuporte[]): number | null {
  if (!anilhas.length || anilhas.length > ANILHAS_NO_ADICIONAL_MAXIMO) return null;
  if (anilhas.some((a) => !a || !pesoDoInventarioValido(a.kg) || !Number.isInteger(a.quantidade) || a.quantidade < 1 || a.quantidade > QUANTIDADE_DA_ANILHA_MAXIMA)) return null;
  return anilhas.reduce((t, a) => t + Math.round(a.kg * 100) * a.quantidade, 0) / 100;
}

const anilhasConferem = (c: CargaExtra) => c.anilhas == null || (c.adicional.unidade === 'kg' && somaDasAnilhas(c.anilhas) === c.adicional.valor);

/**
 * Soma em kg (2 casas), arredondada UMA vez ao fim (meio para cima, como o `HALF_UP` do servidor), ou `null` quando a
 * composição não vale: unidade desconhecida, valor ausente, zero, negativo ou fora da precisão (kg 2 casas, lb 1 casa), ou
 * soma acima de 2000 kg. 230 lb + 2,5 kg = 106,83 kg; 100 kg + 1,25 kg = 101,25 kg.
 */
export function somaDaCargaExtra(c: CargaExtra | null | undefined): number | null {
  if (!c || !componenteValido(c.base) || !componenteValido(c.adicional) || !anilhasConferem(c)) return null;
  const cents = Math.floor((emNanoKg(c.base) + emNanoKg(c.adicional) + NANO_KG_POR_CENTESIMO_DE_KG / 2) / NANO_KG_POR_CENTESIMO_DE_KG);
  return cents / 100 <= CARGA_MAXIMA_KG ? cents / 100 : null;
}

/** Motivo (para o campo) de a composição não valer; `null` quando vale. Nunca repete o valor digitado. */
export function erroDaCargaExtra(c: CargaExtra | null | undefined): string | null {
  if (!c) return null;
  const nome = (k: 'base' | 'adicional') => (k === 'base' ? 'a base' : 'o adicional');
  for (const k of ['base', 'adicional'] as const) {
    if (!componenteValido(c[k])) return `Confira ${nome(k)}: número maior que zero, com ${CASAS_EM_LIBRA} casa em lb e ${CASAS_GUARDADAS_KG} em kg.`;
  }
  if (!anilhasConferem(c)) return 'As anilhas não conferem com o adicional.';
  return somaDaCargaExtra(c) == null ? `A soma passa de ${CARGA_MAXIMA_KG} kg.` : null;
}

/** O número não se separa da unidade na quebra de linha ("57,5 kg" com espaço não separável). */
export const unidadeColada = (texto: string) => texto.replace(/(\d) (?=(?:kg|lb)\b)/g, '$1\u00a0');

/** "2,5 kg": um componente como foi digitado. */
export const textoDoComponente = (p: ComponenteDeCarga) => `${numeroParaTela(p.valor, CASAS_DO_COMPONENTE[p.unidade])} ${p.unidade}`;

/** "230 lb + 2,5 kg": a montagem como foi digitada, sem converter. */
export function textoDaCargaExtra(c: CargaExtra): string {
  return `${textoDoComponente(c.base)} + ${textoDoComponente(c.adicional)}`;
}

/**
 * A composição lida do aparelho (texto JSON ou objeto) ou do servidor: só vale se passa em `somaDaCargaExtra`; lixo, formato
 * incompleto ou valor fora da regra vira `null` (a carga simples continua valendo, nunca derruba o app).
 */
export function lerCargaExtra(qualquer: unknown): CargaExtra | null {
  let o: unknown = qualquer;
  if (typeof o === 'string') {
    try {
      o = JSON.parse(o);
    } catch {
      return null;
    }
  }
  if (!o || typeof o !== 'object') return null;
  const { base, adicional } = o as Partial<Record<'base' | 'adicional', Partial<ComponenteDeCarga> | null>>;
  const { anilhas } = o as { anilhas?: unknown };
  const componente = (c: Partial<ComponenteDeCarga> | null | undefined): ComponenteDeCarga | null =>
    c && typeof c.valor === 'number' && (c.unidade === 'kg' || c.unidade === 'lb') ? { valor: c.valor, unidade: c.unidade } : null;
  const b = componente(base);
  const a = componente(adicional);
  if (anilhas != null && !Array.isArray(anilhas)) return null;
  const lida: CargaExtra | null = b && a ? { base: b, adicional: a, ...(anilhas != null && { anilhas: anilhas as AnilhaNoSuporte[] }) } : null;
  return lida && somaDaCargaExtra(lida) != null ? lida : null;
}

/** As montagens com carga extra das séries e das etapas delas ("100 kg + 1,25 kg", sem repetir), para o histórico; `null` sem nenhuma. */
export function montagensDaCargaExtra(series: readonly { cargaExtra?: unknown; etapas?: readonly { cargaExtra?: unknown }[] | null }[]): string | null {
  const textos = [...new Set(series.flatMap((s) => [s, ...(s.etapas ?? [])]).map((s) => lerCargaExtra(s.cargaExtra)).filter((c): c is CargaExtra => c != null).map(textoDaCargaExtra))];
  return textos.length ? textos.join(', ') : null;
}

/** Uma parte da montagem enquanto é digitada (o valor pode faltar). */
export interface ComponenteDigitado {
  valor: number | null;
  unidade: UnidadeDeCarga;
}

/**
 * O que gravar a cada tecla do bloco "Carga extra": com base e adicional válidos, a soma (kg) e a montagem; só a base, a carga
 * simples (o adicional ainda vazio); fora disso nada (o bloco mostra o erro). Cada parte fica na unidade em que foi digitada.
 * Com `anilhas` (não vazia), o adicional é a soma delas em kg e o digitado não conta.
 */
export function mudancaDaMontagem(
  base: ComponenteDigitado, adicional: ComponenteDigitado, anilhas?: readonly AnilhaNoSuporte[],
): { carga: number | null; cargaExtra: CargaExtra | null } | null {
  const soma = anilhas?.length ? somaDasAnilhas(anilhas) : null;
  if (anilhas?.length) {
    if (soma == null || base.valor == null) return null;
    adicional = { valor: soma, unidade: 'kg' };
  }
  if (base.valor != null && adicional.valor != null) {
    const montagem: CargaExtra = {
      base: { valor: base.valor, unidade: base.unidade }, adicional: { valor: adicional.valor, unidade: adicional.unidade },
      ...(anilhas?.length && { anilhas: [...anilhas] }),
    };
    const carga = somaDaCargaExtra(montagem);
    return carga == null ? null : { carga, cargaExtra: montagem };
  }
  if (base.valor != null) return { carga: telaParaKg(base.valor, base.unidade), cargaExtra: null };
  return null;
}
