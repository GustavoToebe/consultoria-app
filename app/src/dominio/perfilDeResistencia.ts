import type { ExercicioPlano, PerfilPrescrito, PontoDaDivisao, Serie } from '../api/tipos';

/**
 * Perfil de resistência que o treinador prescreve (`docs/planos/perfil-de-resistencia.md`): a divisão do peso e um recado, por
 * exercício ou por série (o da série vale no lugar do do exercício, o objeto inteiro). O app só faz a conta da % escrita pelo
 * treinador: não preenche nem recomenda valor. Espelho de `ConteudoTreino.PerfilPrescrito`.
 */

/**
 * Os três pontos de anilha da máquina, de cima para baixo, com os nomes iniciais. O treinador renomeia; a parte do movimento é da
 * posição, não do nome (`regiaoDaPosicao`).
 */
export const NOMES_INICIAIS_DA_DIVISAO = ['Em cima', 'No meio', 'Embaixo'] as const;
export type RegiaoDoMovimento = 'COMECO' | 'MEIO' | 'FINAL';
const REGIOES: readonly RegiaoDoMovimento[] = ['COMECO', 'MEIO', 'FINAL'];
export const LEGENDA_DA_REGIAO: Record<RegiaoDoMovimento, string> = {
  COMECO: 'Pesa mais no começo', MEIO: 'Pesa mais no meio', FINAL: 'Pesa mais no final',
};
/** Atalhos de "Começar por um perfil": 100% num ponto. "Linear" não é um: não corresponde a ponto nenhum. */
export const PERFIS_PRONTOS: readonly { nome: string; regiao: RegiaoDoMovimento }[] = [
  { nome: 'Descendente', regiao: 'COMECO' }, { nome: 'U invertido', regiao: 'MEIO' }, { nome: 'Ascendente', regiao: 'FINAL' },
];
/** Passo do botão de mais e menos; digitado vale qualquer inteiro de 0 a 100. */
export const PASSO_DA_DIVISAO = 5;
export const MAXIMO_DE_PONTOS = 6;
/** Só o editor cobra o mínimo; o servidor aceita um ponto só. */
export const MINIMO_DE_PONTOS = 2;
export const NOME_DO_PONTO_MAXIMO = 20;
export const RECADO_MAXIMO = 120;
export const SEM_PERFIL_NO_CARDIO = 'Cardio não tem perfil de resistência.';

type ComPerfil = { perfilDeResistencia?: PerfilPrescrito | null };

/** "Dividir o peso" recém-escolhido: os nomes iniciais, sem número nenhum. */
export function divisaoVazia(): PontoDaDivisao[] {
  return NOMES_INICIAIS_DA_DIVISAO.map((nome) => ({ nome, percentual: null }));
}

/** Mais um ponto, no fim, à espera do nome; no máximo, a mesma divisão. */
export const comPontoNovo = (divisao: readonly PontoDaDivisao[]): PontoDaDivisao[] =>
  (divisao.length < MAXIMO_DE_PONTOS ? [...divisao, { nome: '', percentual: null }] : [...divisao]);

/** Sem o ponto `i`. O número dele não vai para os outros: a soma mostra quanto falta (`faltaNaDivisao`). */
export const semPonto = (divisao: readonly PontoDaDivisao[], i: number): PontoDaDivisao[] =>
  (divisao.length > MINIMO_DE_PONTOS ? divisao.filter((_, j) => j !== i) : [...divisao]);

/** O ponto `i` uma posição acima (-1) ou abaixo (1), com o nome e o número dele. */
export function comPontoMovido(divisao: readonly PontoDaDivisao[], i: number, delta: 1 | -1): PontoDaDivisao[] {
  const nova = [...divisao];
  if (nova[i + delta]) nova.splice(i + delta, 0, ...nova.splice(i, 1));
  return nova;
}

/** Em que parte do movimento o ponto `i` (de cima para baixo) pesa mais; só se sabe com três pontos (senão nulo). */
export const regiaoDaPosicao = (i: number, quantos: number): RegiaoDoMovimento | null => (quantos === REGIOES.length ? REGIOES[i] ?? null : null);

/** O desenho e a explicação de onde pesa mais são da máquina de três pontos, quaisquer que sejam os nomes. */
export const temDesenho = (divisao: readonly PontoDaDivisao[]): boolean => divisao.length === REGIOES.length;

/** O mesmo ponto, sem diferença de maiúscula nem de espaço nas pontas (a validação já recusa nome repetido assim). */
export const mesmoPonto = (a: string, b: string): boolean => a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR');

/** A divisão do atalho: tudo no ponto da posição, zero nos outros. Mantém os nomes de `atual`, se ela tem os três pontos. */
export const divisaoPronta = (regiao: RegiaoDoMovimento, atual?: readonly PontoDaDivisao[] | null): PontoDaDivisao[] => {
  const nomes = atual?.length === REGIOES.length ? atual.map((p) => p.nome) : NOMES_INICIAIS_DA_DIVISAO;
  return nomes.map((nome, i) => ({ nome, percentual: REGIOES[i] === regiao ? 100 : 0 }));
};

/** Soma dos percentuais; ponto sem número conta zero. */
export function somaDaDivisao(divisao: readonly PontoDaDivisao[]): number {
  return divisao.reduce((soma, p) => soma + (p.percentual ?? 0), 0);
}

/** Os pontos que aparecem (no resumo, no PDF e para o aluno): sem número ou com 0% ficam guardados, mas não aparecem. */
export function pontosPedidos(divisao: readonly PontoDaDivisao[] | null | undefined): { nome: string; percentual: number }[] {
  return (divisao ?? []).flatMap((p) => (p.percentual ? [{ nome: p.nome, percentual: p.percentual }] : []));
}

/** "70% em cima · 30% embaixo"; nada preenchido: nulo. O recado vai à parte. O número não se separa do nome (espaço que não quebra). */
export function textoDoPerfil(perfil: PerfilPrescrito | null | undefined): string | null {
  return pontosPedidos(perfil?.divisao).map((p) => `${p.percentual}%\u00a0${p.nome.trim().toLocaleLowerCase('pt-BR')}`).join(' · ') || null;
}

/** O pedido por extenso: a divisão e o recado, cada um numa linha; o que falta não entra. */
export function linhasDoPerfil(perfil: PerfilPrescrito | null | undefined): string[] {
  const recado = perfil?.recado?.trim();
  return [textoDoPerfil(perfil), recado ? `Recado: ${recado}` : null].filter((t): t is string => t !== null);
}

/**
 * O pedido como o aluno lê na série. `porPonto`: a divisão já está nos pesos de cada ponto (`pesoPorPonto`) e sobra o recado.
 */
export function pedidoParaOAluno(perfil: PerfilPrescrito | null | undefined, porPonto = false): string[] {
  const pedido = porPonto ? null : textoDoPerfil(perfil);
  const recado = perfil?.recado?.trim();
  return [pedido ? `Perfil de resistência: ${pedido}` : null, recado ? `Recado do ajuste: ${recado}` : null].filter((t): t is string => t !== null);
}

/** O pedido numa linha: sem divisão, o recado; nada preenchido, nulo. */
export const linhaDoPerfil = (perfil: PerfilPrescrito | null | undefined): string | null => linhasDoPerfil(perfil)[0] ?? null;

/** Diz se dois pedidos são o mesmo (separa os grupos de séries em `agrupar`). */
export const chaveDoPerfil = (p: PerfilPrescrito | null | undefined): string =>
  p ? JSON.stringify([p.divisao?.map((x) => [x.nome, x.percentual ?? null]) ?? null, p.recado ?? null]) : '';

/** Quanto falta (ou passou) para a soma fechar 100%; fechada, nulo. */
export function faltaNaDivisao(soma: number): string | null {
  const n = Math.abs(100 - soma);
  if (!n) return null;
  return soma > 100 ? `Passou ${n}%` : `${n === 1 ? 'Falta' : 'Faltam'} ${n}%`;
}

/** O percentual depois de um toque no − ou no +, sempre de 0 a 100; vazio parte do zero. */
export function comUmPasso(percentual: number | null | undefined, sentido: 1 | -1): number {
  return Math.min(100, Math.max(0, (percentual ?? 0) + sentido * PASSO_DA_DIVISAO));
}

/** O que vale para a série: o dela, se tiver; senão o do exercício. */
export function perfilDaSerie(e: ComPerfil, s: ComPerfil): PerfilPrescrito | null {
  return s.perfilDeResistencia ?? e.perfilDeResistencia ?? null;
}

/** O treinador dividiu o peso desta série entre os pontos. */
export const pedeDivisao = (e: ComPerfil, s: ComPerfil): boolean => !!perfilDaSerie(e, s)?.divisao?.length;

/** O resumo da linha do exercício no editor; nulo quando nenhuma série tem valor. */
export function resumoDoPerfilDoExercicio(e: ComPerfil & { series: readonly Serie[] }): string | null {
  if (!e.series.length) return textoDoPerfil(e.perfilDeResistencia);
  const textos = e.series.map((s) => textoDoPerfil(perfilDaSerie(e, s))).filter((t): t is string => t !== null);
  if (!textos.length) return null;
  if (new Set(textos).size > 1) return 'Perfil de resistência diferente por série';
  return textos.length < e.series.length ? `${textos[0]} (${textos.length} de ${e.series.length} séries)` : textos[0];
}

/** A linha do exercício no editor: o resumo; se os pedidos só têm recado, o recado. Nada pedido, nulo (não aparece vazio). */
export function linhaDoPerfilDoExercicio(e: ComPerfil & { series: readonly Serie[] }): string | null {
  return resumoDoPerfilDoExercicio(e) ?? [e, ...e.series].map((x) => linhaDoPerfil(x.perfilDeResistencia)).find((t) => t !== null) ?? null;
}

/** A linha de uma série na tabela, só quando alguma série tem pedido próprio; senão quem diz é a do exercício. */
export function linhaDoPerfilNaSerie(doExercicio: PerfilPrescrito | null | undefined, series: readonly Serie[], s: Serie): string | null {
  return series.some((x) => x.perfilDeResistencia) ? linhaDoPerfil(perfilDaSerie({ perfilDeResistencia: doExercicio }, s)) : null;
}

/**
 * Problemas por campo, os mesmos de `ConteudoTreino.PerfilPrescrito.problemas` (chaves relativas ao perfil). A soma só
 * pesa quando a divisão foi escolhida.
 */
export function errosDoPerfil(perfil: PerfilPrescrito | null | undefined): Record<string, string> {
  const p: Record<string, string> = {};
  if (perfil?.divisao && perfil.divisao.length > MAXIMO_DE_PONTOS) {
    p.divisao = `A divisão do peso tem no máximo ${MAXIMO_DE_PONTOS} pontos.`;
  } else if (perfil?.divisao) {
    const nomes = new Set<string>();
    let soma = 0;
    perfil.divisao.forEach((ponto, i) => {
      const nome = ponto.nome?.trim().toLowerCase();
      if (!nome) p[`divisao[${i}].nome`] = 'Dê um nome ao ponto.';
      else if (ponto.nome.length > NOME_DO_PONTO_MAXIMO) p[`divisao[${i}].nome`] = `Nome do ponto com no máximo ${NOME_DO_PONTO_MAXIMO} caracteres.`;
      // O nome vira o do suporte na montagem do aluno, que o servidor recusa com caractere de controle.
      else if (/\p{Cc}/u.test(ponto.nome)) p[`divisao[${i}].nome`] = 'Nome do ponto com caractere inválido.';
      else if (nomes.has(nome)) p[`divisao[${i}].nome`] = 'Nome de ponto repetido.';
      else nomes.add(nome);
      const pc = ponto.percentual;
      if (pc == null) return;
      if (!Number.isInteger(pc) || pc < 0 || pc > 100) p[`divisao[${i}].percentual`] = 'Percentual de 0 a 100.';
      else soma += pc;
    });
    if (soma !== 100) p.divisao = `A divisão do peso precisa somar 100% (está em ${soma}%).`;
  }
  if ((perfil?.recado?.length ?? 0) > RECADO_MAXIMO) p.recado = `Recado com no máximo ${RECADO_MAXIMO} caracteres.`;
  return p;
}

/**
 * Tira o que não diz nada (divisão sem pontos, recado em branco) e devolve nulo quando não sobra nada. Divisão escolhida
 * sem número fica: é o "escolhi e ainda não preenchi", que a publicação cobra.
 */
export function limparPerfil(perfil: PerfilPrescrito | null | undefined): PerfilPrescrito | null {
  if (!perfil) return null;
  const limpo: PerfilPrescrito = {
    ...(perfil.divisao?.length ? { divisao: perfil.divisao.map((p) => ({ ...p })) } : {}),
    ...(perfil.recado ? { recado: perfil.recado } : {}),
  };
  return Object.keys(limpo).length ? limpo : null;
}

/** Exercício ou série com este perfil; nulo tira a chave (plano sem o recurso fica como sempre foi). */
export function comPerfil<T extends ComPerfil>(item: T, perfil: PerfilPrescrito | null | undefined): T {
  const limpo = limparPerfil(perfil);
  if (!limpo && item.perfilDeResistencia === undefined) return item;
  const { perfilDeResistencia: _antigo, ...resto } = item;
  return (limpo ? { ...resto, perfilDeResistencia: limpo } : resto) as T;
}

/** O exercício sem perfil nenhum, nem nas séries (alternativa do dia, troca de exercício, cardio). O mesmo objeto se não há. */
export function semPerfilDoExercicio(e: ExercicioPlano): ExercicioPlano {
  if (e.perfilDeResistencia === undefined && !e.series?.some((s) => s.perfilDeResistencia !== undefined)) return e;
  return { ...comPerfil(e, null), series: (e.series ?? []).map((s) => comPerfil(s, null)) };
}
