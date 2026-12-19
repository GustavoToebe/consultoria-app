import type { Alimento, ItemDieta, Refeicao, UnidadeAlimento } from '../api/tipos';
import { trocarAlimento, trocarAlimentoNasRefeicoes } from './dieta';
import { numeroParaTela, SEM_DADO } from './formatos';
import { comMedidaCaseira, medidasDoAlimento, nomeDaMedidaNoItem, temMedida, textoDaQuantidade } from './medidaCaseira';
import { semAcento } from './telas';

/**
 * "Trocar alimento" mantendo um nutriente (Fase 3 da TACO, `docs/planos/taco-biblioteca-base.md`): a quantidade nova dá o
 * mesmo valor do nutriente escolhido que o item tem hoje, `item[n] ÷ candidato[n] × base do candidato` (a mesma conta que
 * "quantidade atual × nutriente por grama do atual ÷ nutriente por grama do novo"). Arredonda no passo da unidade e mostra
 * os valores e a diferença DA QUANTIDADE ARREDONDADA, os mesmos que a troca grava. Nunca inventa valor: sem dado de um lado,
 * a troca naquele modo fica bloqueada com o motivo, e a diferença sem dado é "—". Não converte por fator de cocção.
 */

export type Manter = 'kcal' | 'carboidrato' | 'proteina' | 'gordura' | 'quantidade';
type Nutriente = Exclude<Manter, 'quantidade'>;
export type ValoresDaTroca = Record<Nutriente, number | null>;

export const MANTER_PADRAO: Manter = 'kcal';
export const OPCOES_DE_MANTER: { valor: Manter; rotulo: string }[] = [
  { valor: 'kcal', rotulo: 'Calorias' }, { valor: 'carboidrato', rotulo: 'Carboidrato' }, { valor: 'proteina', rotulo: 'Proteína' },
  { valor: 'gordura', rotulo: 'Gordura' }, { valor: 'quantidade', rotulo: 'Quantidade' },
];
const NUTRIENTES: Nutriente[] = ['kcal', 'proteina', 'carboidrato', 'gordura'];
const NOME: Record<Nutriente, { nome: string; artigo: string; informado: string }> = {
  kcal: { nome: 'calorias', artigo: 'as', informado: 'informadas' },
  proteina: { nome: 'proteína', artigo: 'a', informado: 'informada' },
  carboidrato: { nome: 'carboidrato', artigo: 'o', informado: 'informado' },
  gordura: { nome: 'gordura', artigo: 'a', informado: 'informada' },
};

export const AVISO_COZIDO_POR_CRU = 'Trocar cozido por cru muda o peso: confira a quantidade.';
export const AVISO_CRU_POR_COZIDO = 'Trocar cru por cozido muda o peso: confira a quantidade.';
export const AVISO_TRES_VEZES = 'Mais de 3 vezes a quantidade atual: confira.';
/** O candidato é outro alimento (outro id) com o nome do item: o treinador confere se não é o mesmo (19/12). */
export const AVISO_PARECIDO_COM_O_ATUAL = 'Parecido com o alimento atual';

/** Palavras que não distinguem um alimento ("Pão de forma" e "Pão, forma" dizem o mesmo). */
const PALAVRAS_VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'sem', 'e', 'em', 'ao', 'na', 'no']);
const palavrasDoNome = (nome: string | null | undefined): Set<string> =>
  new Set(semAcento(nome ?? '').split(/[^a-z0-9]+/).filter((p) => p.length > 1 && !PALAVRAS_VAZIAS.has(p)));

/**
 * Dois nomes do mesmo alimento, sem acento, caixa, pontuação, ordem nem "de/com…": as mesmas palavras, ou as 2 ou mais
 * palavras de um todas no outro ("Pão de forma branco" e "Pão, trigo, forma, branco"). Uma palavra só ("Arroz") não basta
 * contra um nome maior, senão todo arroz seria parecido.
 */
export function nomesParecidos(a: string | null | undefined, b: string | null | undefined): boolean {
  const [menor, maior] = [palavrasDoNome(a), palavrasDoNome(b)].sort((x, y) => x.size - y.size);
  return menor.size > 0 && (menor.size >= 2 || menor.size === maior.size) && [...menor].every((p) => maior.has(p));
}
const avisoDoTeto = (u: UnidadeAlimento) => (u === 'ml' ? 'Passa de 1 litro: confira a quantidade.' : 'Passa de 1 kg: confira a quantidade.');

export interface Troca {
  /** Na unidade de `unidade`; `null` só quando bloqueada (ou, no modo quantidade, o item não tem quantidade). */
  quantidade: number | null;
  unidade: UnidadeAlimento;
  /** A medida caseira do item ("colher de sopa") com o peso do candidato, quando os dois a têm: arredondou em ½ medida. */
  medida: { nome: string; qtd: number } | null;
  valores: ValoresDaTroca;
  diferenca: ValoresDaTroca;
  /** O que sobrou do nutriente mantido depois de arredondar (0 = exato); nulo no modo quantidade ou bloqueada. */
  resto: { nutriente: Nutriente; valor: number } | null;
  bloqueio: string | null;
  avisos: string[];
}

const SEM_VALORES: ValoresDaTroca = { kcal: null, proteina: null, carboidrato: null, gordura: null };

/** Cru ou cozido: o `estadoPreparo` do alimento, senão o nome (padrão da TACO: ", cru", "cozido", "grelhado"...), senão nulo. */
export function estadoDoPreparo(a: { nome: string; estadoPreparo?: 'CRU' | 'COZIDO' | null }): 'CRU' | 'COZIDO' | null {
  if (a.estadoPreparo) return a.estadoPreparo;
  // Sem acento antes: o `\b` do JavaScript não entende letra acentuada.
  const nome = semAcento(a.nome);
  const cru = /\bcru(a|s|as)?\b/.test(nome);
  const cozido = /\b(cozid|assad|grelhad|frit|refogad|ensopad|escaldad|guisad|brasead)[oa]s?\b|\bao vapor\b/.test(nome);
  return cru === cozido ? null : cru ? 'CRU' : 'COZIDO';
}

/**
 * Arredonda no passo: "un" em ½ (mínimo ½); g e ml de 5 em 5, abaixo de 50 de 1 em 1 (mínimo 1). Nunca zero. `grosso` (o
 * substituto, que mantém o passo de antes): g e ml sempre de 5 em 5 (mínimo 5).
 */
export function arredondarNoPasso(ideal: number, unidade: UnidadeAlimento, grosso = false): number {
  if (unidade === 'un') return Math.max(0.5, Math.round(ideal * 2) / 2);
  if (grosso) return Math.max(5, Math.round(ideal / 5) * 5);
  return ideal < 50 ? Math.max(1, Math.round(ideal)) : Math.round(ideal / 5) * 5;
}

const mesmaMedida = (a: string, b: string) => semAcento(a) === semAcento(b);

/** Quantidade exata (na base do candidato) que dá o mesmo `base` do item; sem valor positivo nos dois lados, não há equivalência. */
export function quantidadePelaBase(item: ItemDieta, alimento: Alimento, base: Nutriente): number | null {
  const antes = item[base];
  const depois = alimento[base];
  const porcao = alimento.baseQuantidade;
  return antes != null && antes > 0 && depois != null && depois > 0 && porcao != null && porcao > 0
    ? (antes / depois) * porcao : null;
}

/** O motivo de o item não poder manter `manter` (sem o valor, ou com zero); nulo quando pode. */
export function bloqueioDoItem(item: ItemDieta, manter: Manter): string | null {
  if (manter === 'quantidade') return null;
  const { nome, informado } = NOME[manter];
  const v = item[manter];
  return v == null ? `Este item não tem ${nome} ${informado}.` : v <= 0 ? `Este item não tem ${nome} para igualar.` : null;
}

export function bloqueioDoCandidato(candidato: ValoresDaTroca, manter: Manter): string | null {
  if (manter === 'quantidade' || (candidato[manter] ?? 0) > 0) return null;
  const { artigo, nome } = NOME[manter];
  return `Não dá para igualar ${artigo} ${nome} com este alimento.`;
}

/**
 * A troca do `item` pelo `candidato` mantendo `manter`. `atual` (opcional) é o alimento de hoje, para o cru/cozido sair do
 * `estadoPreparo` dele; sem ele, vale o nome do item. `paraSubstituto` (que só guarda g/ml/un) pula a medida
 * caseira e mantém o passo de 5 g (ou ½ unidade): a quantidade sai direto da conta.
 */
export function calcularTroca(item: ItemDieta, candidato: Alimento, manter: Manter, atual?: Alimento, paraSubstituto = false): Troca {
  const bloqueada = (bloqueio: string): Troca => ({
    quantidade: null, unidade: candidato.baseUnidade ?? 'g', medida: null, valores: SEM_VALORES, diferenca: SEM_VALORES, resto: null, bloqueio, avisos: [],
  });
  let quantidade = item.quantidade;
  let unidade: UnidadeAlimento = item.unidade;
  let medida: Troca['medida'] = null;
  if (manter !== 'quantidade') {
    const doItemBloqueia = bloqueioDoItem(item, manter);
    if (doItemBloqueia) return bloqueada(doItemBloqueia);
    const doCandidatoBloqueia = bloqueioDoCandidato(candidato, manter);
    if (doCandidatoBloqueia) return bloqueada(doCandidatoBloqueia);
    const ideal = quantidadePelaBase(item, candidato, manter);
    if (ideal === null || !Number.isFinite(ideal)) return bloqueada('Não foi possível calcular a quantidade para este alimento.');
    unidade = candidato.baseUnidade ?? 'g';
    const daMedida = !paraSubstituto && temMedida(item)
      ? medidasDoAlimento(candidato).find((m) => mesmaMedida(nomeDaMedidaNoItem(m), item.medidaCaseira!))
      : undefined;
    if (daMedida) {
      const qtd = Math.max(0.5, Math.round((ideal / daMedida.quantidade) * 2) / 2);
      const pesado = comMedidaCaseira(item, daMedida, qtd, candidato);
      medida = { nome: nomeDaMedidaNoItem(daMedida), qtd };
      quantidade = pesado.quantidade;
    } else {
      quantidade = arredondarNoPasso(ideal, unidade, paraSubstituto);
    }
  }
  const novo = trocarAlimento({ ...item, quantidade, unidade }, candidato);
  const valores: ValoresDaTroca = { kcal: novo.kcal, proteina: novo.proteina, carboidrato: novo.carboidrato, gordura: novo.gordura };
  const diferenca = Object.fromEntries(NUTRIENTES.map((n) => {
    const antes = item[n];
    const depois = valores[n];
    return [n, antes == null || depois == null ? null : Math.round((depois - antes) * 1000) / 1000];
  })) as ValoresDaTroca;
  const avisos: string[] = [];
  if (candidato.id !== item.alimentoId && (nomesParecidos(candidato.nome, item.nome) || nomesParecidos(candidato.nome, item.nomeBiblioteca))) {
    avisos.push(AVISO_PARECIDO_COM_O_ATUAL);
  }
  if (manter !== 'quantidade' && quantidade) {
    if (item.quantidade && item.unidade === unidade && quantidade > 3 * item.quantidade) avisos.push(AVISO_TRES_VEZES);
    if (unidade !== 'un' && quantidade > 1000) avisos.push(avisoDoTeto(unidade));
  }
  const antes = estadoDoPreparo(atual ?? item);
  const depois = estadoDoPreparo(candidato);
  if (antes === 'COZIDO' && depois === 'CRU') avisos.push(AVISO_COZIDO_POR_CRU);
  if (antes === 'CRU' && depois === 'COZIDO') avisos.push(AVISO_CRU_POR_COZIDO);
  const resto = manter === 'quantidade' || diferenca[manter] == null ? null : { nutriente: manter, valor: diferenca[manter]! };
  return { quantidade, unidade, medida, valores, diferenca, resto, bloqueio: null, avisos };
}

/**
 * O item trocado mantendo `manter`: o alimento novo no mesmo lugar, com a quantidade de `calcularTroca` e os valores
 * recalculados (a medida caseira do alimento anterior sai, como na `trocarAlimento`; volta só a do candidato com o mesmo
 * nome, com o peso dele). Bloqueada (a folha não deixa escolher), o item permanece intacto.
 * Mora aqui, e não em `dieta.ts`, para não criar um ciclo de import (esta regra usa a `trocarAlimento` de lá).
 */
export function trocarAlimentoMantendo(item: ItemDieta, alimento: Alimento, manter: Manter, atual?: Alimento): ItemDieta {
  const t = calcularTroca(item, alimento, manter, atual);
  if (t.bloqueio) return item;
  const novo = trocarAlimento({ ...item, quantidade: t.quantidade, unidade: t.unidade }, alimento);
  return t.medida ? { ...novo, medidaCaseira: t.medida.nome, medidaCaseiraQtd: t.medida.qtd } : novo;
}

/** Troca, mantendo `manter`, o item `uid` onde ele estiver (refeição e opção), sem mexer na ordem nem nos outros itens. */
export function trocarAlimentoNasRefeicoesMantendo(refeicoes: Refeicao[], uid: string, alimento: Alimento, manter: Manter, atual?: Alimento): Refeicao[] {
  if (manter === 'quantidade') return trocarAlimentoNasRefeicoes(refeicoes, uid, alimento);
  return refeicoes.map((r) => ({
    ...r,
    opcoes: r.opcoes.map((o) => (o.itens.some((i) => i.uid === uid)
      ? { ...o, itens: o.itens.map((i) => (i.uid === uid ? trocarAlimentoMantendo(i, alimento, manter, atual) : i)) } : o)),
  }));
}

// ---- Texto da linha ----

/** Arredonda ao inteiro mais próximo com o mesmo critério para + e − (o −10,5 e o +10,5 saem 11): a tela e a cor leem o mesmo número. */
const inteiroDaDiferenca = (v: number): number => Math.sign(v) * Math.round(Math.abs(v)) || 0;

/** "+1 g", "−3 g" (o sinal tipográfico), "0 g" (sem sinal, também o −0), "—" sem dado. Gramas inteiros. */
export function diferencaNaTela(v: number | null): string {
  if (v == null) return SEM_DADO;
  const n = inteiroDaDiferenca(v);
  return n === 0 ? '0 g' : `${n > 0 ? '+' : '−'}${Math.abs(n)} g`;
}

/** Até quantos gramas a diferença de P, C ou G é "neutra" (Gustavo, 17/12): passou disso, vermelho se sobe e verde se desce. */
export const LIMITE_DA_DIFERENCA_DE_MACRO_G = 10;
/** Abaixo disso (em kcal, em módulo) a diferença de calorias é "≈ mesmas calorias". */
export const LIMITE_DAS_MESMAS_CALORIAS = 5;

export type TomDaDiferenca = 'perigo' | 'sucesso' | 'neutro';

/** O tom da diferença de um macro, pelo número que a tela mostra: acima de +10 g `perigo`, abaixo de −10 g `sucesso`, o resto `neutro`. */
export function tomDaDiferenca(v: number | null | undefined): TomDaDiferenca {
  const n = inteiroDaDiferenca(v ?? 0);
  return n > LIMITE_DA_DIFERENCA_DE_MACRO_G ? 'perigo' : n < -LIMITE_DA_DIFERENCA_DE_MACRO_G ? 'sucesso' : 'neutro';
}

/** "+12 kcal", "−7 kcal" (inteiro, nunca decimal) ou "≈ mesmas calorias" quando |diferença| < 5; sem dado, nulo. */
export function textoDaDiferencaDeKcal(v: number | null | undefined): string | null {
  if (v == null) return null;
  if (Math.abs(v) < LIMITE_DAS_MESMAS_CALORIAS) return '≈ mesmas calorias';
  const n = inteiroDaDiferenca(v);
  return `${n > 0 ? '+' : '−'}${Math.abs(n)} kcal`;
}

export const AVISO_CRU_E_COZIDO = 'Cru e cozido têm pesos diferentes. Confira a quantidade.';

/** As três regras do ⓘ do "Manter" (a ordem é a dos ícones na tela). */
export const DICAS_DO_MANTER = [
  'A quantidade é recalculada para manter o que você escolheu.',
  `Mais de ${LIMITE_DA_DIFERENCA_DE_MACRO_G} g de diferença: vermelho se sobe, verde se desce.`,
  'Cru e cozido têm pesos diferentes.',
] as const;

/** "175 g", "3,5 colheres de sopa (87,5 g)"; sem quantidade, "—". */
export const quantidadeDaTroca = (t: Pick<Troca, 'quantidade' | 'unidade' | 'medida'>): string =>
  textoDaQuantidade({ quantidade: t.quantidade, unidade: t.unidade, medidaCaseira: t.medida?.nome ?? null, medidaCaseiraQtd: t.medida?.qtd ?? null });

const kcalDaTroca = (v: number | null) => `${v == null ? SEM_DADO : numeroParaTela(v, 0)} kcal`;

/** "175 g · 154 kcal · P +1 g · C −3 g · G 0 g" (bloqueada, nulo). */
export function textoDaTroca(t: Troca): string | null {
  if (t.bloqueio) return null;
  return [quantidadeDaTroca(t), kcalDaTroca(t.valores.kcal), `P ${diferencaNaTela(t.diferenca.proteina)}`,
    `C ${diferencaNaTela(t.diferenca.carboidrato)}`, `G ${diferencaNaTela(t.diferenca.gordura)}`].join(' · ');
}

/** O resto do nutriente mantido: "diferença de +12 kcal", "≈ mesmas calorias" (< 5 kcal), "diferença de −0,4 g", "exato"; nulo sem resto. */
export function textoDoResto(t: Pick<Troca, 'resto'>): string | null {
  if (!t.resto) return null;
  const n = t.resto.valor;
  if (t.resto.nutriente === 'kcal') {
    const kcal = textoDaDiferencaDeKcal(n)!;
    return kcal.startsWith('≈') ? kcal : `diferença de ${kcal}`;
  }
  if (n === 0) return 'exato';
  return `diferença de ${n > 0 ? '+' : '−'}${numeroParaTela(Math.abs(n), 3)} g`;
}

/** O "Manter" que a folha abre: o lembrado, salvo se o item não tem esse nutriente (aí, a quantidade). */
export function manterAoAbrir(item: ItemDieta, lembrado: Manter | undefined): Manter {
  const m = lembrado ?? MANTER_PADRAO;
  return bloqueioDoItem(item, m) ? 'quantidade' : m;
}
