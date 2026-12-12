/**
 * Duas pilhas equilibradas pela altura medida (Evolução da ficha do aluno, 28/11, pedido do Gustavo): o 1º bloco abre a
 * esquerda, o 2º a direita e cada um dos seguintes vai, em ordem, para a pilha mais baixa (empate: a esquerda). Cada pilha
 * é uma coluna própria no DOM, então o Tab e o leitor de tela seguem a ordem visual (a esquerda de cima a baixo, depois a
 * direita); por isso um bloco nunca muda de pilha depois de montado, a não ser quando a largura muda.
 *
 * Congelamento: o bloco N só é posto (e só então monta e busca os dados) quando todos os anteriores já disseram a altura
 * na mesma largura; o lado dele sai das alturas assentadas dos anteriores naquele momento e não muda mais. Expandir um
 * cartão, trocar Lista/Gráfico, abrir uma folha ou carregar mais itens muda a altura mas não tira ninguém do lugar (a
 * altura nova só conta para quem ainda vai ser posto). Só uma largura nova (todos os postos medidos nela) refaz a
 * distribuição inteira, com as alturas daquele momento.
 */
export type LadoDaPilha = 'esquerda' | 'direita';

export interface MedidaDoBloco { largura: number; altura: number }

export interface EstadoDasPilhas<K extends string> {
  /** Todos os blocos, na ordem da tela numa coluna. */
  blocos: readonly K[];
  /** Os já postos: sempre um começo de `blocos`, na mesma ordem. */
  lados: Partial<Record<K, LadoDaPilha>>;
  /** A última altura assentada de cada bloco posto (`MedidorDeBloco`). */
  medidas: Partial<Record<K, MedidaDoBloco>>;
  /** Largura em que a distribuição atual foi feita; `null` antes da primeira. */
  larguraDaDecisao: number | null;
  vao: number;
}

/** Diferença de largura que conta como "outra largura" (a web arredonda o `onLayout`). */
const TOLERANCIA = 1;

/**
 * O lado de cada bloco pela regra (1º à esquerda, 2º à direita, os demais na pilha mais baixa, empate à esquerda). O lado
 * do bloco `i` só depende das alturas de 0 a `i - 1`: a altura do último nunca é lida.
 */
export function distribuirNasPilhas(alturas: readonly number[], vao: number): LadoDaPilha[] {
  const fundo = { esquerda: 0, direita: 0 };
  const quantos = { esquerda: 0, direita: 0 };
  return alturas.map((altura, i) => {
    const lado: LadoDaPilha = i === 0 ? 'esquerda' : i === 1 ? 'direita' : fundo.direita < fundo.esquerda ? 'direita' : 'esquerda';
    // Bloco de altura 0 (o cartão não desenha nada: Trocas sem troca) não ocupa a pilha nem soma o vão.
    if (altura <= 0) return lado;
    fundo[lado] += altura + (quantos[lado] > 0 ? vao : 0);
    quantos[lado] += 1;
    return lado;
  });
}

/** Ao abrir: os dois primeiros já têm lado (não dependem de medida); os outros esperam. */
export function iniciarPilhas<K extends string>(blocos: readonly K[], vao: number): EstadoDasPilhas<K> {
  const lados: Partial<Record<K, LadoDaPilha>> = {};
  blocos.slice(0, 2).forEach((b, i) => { lados[b] = i === 0 ? 'esquerda' : 'direita'; });
  return { blocos, lados, medidas: {}, larguraDaDecisao: null, vao };
}

const postos = <K extends string>(e: EstadoDasPilhas<K>): K[] => e.blocos.filter((b) => e.lados[b] !== undefined);

/**
 * Um bloco posto disse a altura (já com os dados, `MedidorDeBloco`). Largura 0 (o bloco escondido, na impressão) é
 * ignorada. Com todos os postos medidos na mesma largura: põe o próximo, ou, já com todos postos, redistribui se a largura
 * mudou desde a última decisão. Senão só guarda a medida (que não muda lado nenhum).
 */
export function assentarBloco<K extends string>(e: EstadoDasPilhas<K>, bloco: K, medida: MedidaDoBloco): EstadoDasPilhas<K> {
  if (e.lados[bloco] === undefined || medida.largura <= 0) return e;
  const atual = e.medidas[bloco];
  if (atual && atual.largura === medida.largura && atual.altura === medida.altura) return e;
  const estado = { ...e, medidas: { ...e.medidas, [bloco]: medida } };
  const lista = postos(estado);
  const medidas: MedidaDoBloco[] = [];
  for (const b of lista) {
    const m = estado.medidas[b];
    if (!m) return estado;
    medidas.push(m);
  }
  const largura = medidas[0]?.largura ?? 0;
  if (medidas.some((m) => Math.abs(m.largura - largura) >= TOLERANCIA)) return estado;
  const alturas = medidas.map((m) => m.altura);
  if (lista.length < e.blocos.length) {
    const proximo = e.blocos[lista.length];
    const lado = distribuirNasPilhas([...alturas, 0], e.vao)[lista.length];
    return { ...estado, lados: { ...estado.lados, [proximo]: lado }, larguraDaDecisao: largura };
  }
  if (estado.larguraDaDecisao !== null && Math.abs(largura - estado.larguraDaDecisao) < TOLERANCIA) return estado;
  if (estado.larguraDaDecisao === null) return { ...estado, larguraDaDecisao: largura };
  const lados = distribuirNasPilhas(alturas, e.vao);
  const novos: Partial<Record<K, LadoDaPilha>> = {};
  lista.forEach((b, i) => { novos[b] = lados[i]; });
  return { ...estado, lados: novos, larguraDaDecisao: largura };
}

/** As duas pilhas na ordem do DOM: cada uma com os seus blocos na ordem de `blocos` (os ainda sem lado não aparecem). */
export const blocosDasPilhas = <K extends string>(e: EstadoDasPilhas<K>): Record<LadoDaPilha, K[]> => ({
  esquerda: e.blocos.filter((b) => e.lados[b] === 'esquerda'),
  direita: e.blocos.filter((b) => e.lados[b] === 'direita'),
});

/**
 * Todos os blocos já têm pilha: o último de cada uma pode crescer até a base da mais alta (09/12, sem faixa vazia embaixo
 * das colunas). Esticado, o bloco segue avisando a última altura natural (`MedidorDeBloco`), então a conta dos lados nunca lê
 * a altura esticada; o único sem altura natural é o último da ordem, cuja altura a regra nunca lê.
 */
export const todosNasPilhas = <K extends string>(e: EstadoDasPilhas<K>): boolean => e.blocos.every((b) => e.lados[b] !== undefined);

/** Uma peça da pilha na tela: se leva o vão antes dela e se é a que cresce até a base. */
export interface PecaDaPilha<K extends string> { bloco: K; vaoAntes: boolean; esticar: boolean }

/**
 * As peças de uma pilha com o vão e o crescimento (11/12, regra "sem faixa vazia embaixo das colunas"): um bloco que já disse
 * altura 0 (o cartão devolve nada, como as Trocas sem troca) fica no DOM, mas sem vão antes dele e sem esticar; o vão vai só
 * entre blocos que aparecem e quem estica é o último que aparece (ainda sem medida conta como aparecendo). Só estica com todos
 * os blocos já numa pilha (`todosNasPilhas`).
 */
export function pecasDaPilha<K extends string>(e: EstadoDasPilhas<K>, lado: LadoDaPilha): PecaDaPilha<K>[] {
  const blocos = blocosDasPilhas(e)[lado];
  const aparece = (b: K) => (e.medidas[b]?.altura ?? 1) > 0;
  const visiveis = blocos.filter(aparece);
  const estica = todosNasPilhas(e) ? visiveis[visiveis.length - 1] : undefined;
  return blocos.map((b) => ({ bloco: b, vaoAntes: aparece(b) && b !== visiveis[0], esticar: b === estica }));
}
