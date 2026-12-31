import { LARGURA_EDITOR_DE_CAMPOS, type FaixaDeLargura } from '../tema/tokens';
import type { BlocoDaFicha } from './fichaDoAluno';

/**
 * Arranjo da aba Ficha do aluno › Dados em colunas independentes (24/11, `docs/planos/ficha-dados-colunas-independentes.md`).
 * A partir da faixa `normal` da `Tela` (4.10, `useFaixaDaTela`): duas pilhas verticais, cada uma com o mesmo vão entre os
 * cartões, sem alinhar os cartões de uma coluna com os da outra; a sobra de altura fica só no fim da mais curta. Uma
 * proporção para a página toda (3 à esquerda, 2 à direita), e o Histórico de lesões embaixo, na largura das duas (com a
 * esquerda vazia, uma coluna só, `colunaUnica`). Abaixo da `normal`, uma coluna na ordem do celular (23/11).
 * Com largura medida para três colunas (2560 e 3440 com o menu aberto), três pilhas (`colunasDaAbaDados`, 24/11).
 */

/**
 * As seções dos Dados do aluno (as quatro de `SECOES_DO_ALUNO` e o cartão "Redes sociais", 26/11, logo abaixo do Contato e
 * sempre na coluna dele; postas pelo `DadosDoAluno`; desde 01/12 o das redes fica também sem rede, com "Nenhuma rede informada") e os blocos da aba.
 */
export type PecaDaAbaDados = 'identificacao' | 'contato' | 'redes' | 'acompanhamento' | 'objetivo' | 'planoContratado' | 'acessoAoApp' | 'prazoDeAcesso' | 'anamnese' | 'lesoes';
export type SecaoDosDados = Extract<PecaDaAbaDados, 'identificacao' | 'contato' | 'redes' | 'acompanhamento' | 'objetivo'>;
type BlocoDaAbaDados = Exclude<PecaDaAbaDados, SecaoDosDados>;

export const SECOES_DOS_DADOS: readonly SecaoDosDados[] = ['identificacao', 'contato', 'redes', 'acompanhamento', 'objetivo'];
const ehSecao = (p: PecaDaAbaDados): p is SecaoDosDados => (SECOES_DOS_DADOS as readonly string[]).includes(p);

/**
 * Duas colunas (faixas normal e larga): 3 para 2; a esquerda leva o plano, a direita os pares curtos. O Histórico de lesões
 * fica abaixo das duas, na largura delas somada (`ABAIXO_DAS_DUAS_COLUNAS`, Gustavo, 24/11): na coluna de 3/5 a tabela não
 * cabia em 1280 e virava cartões.
 */
export const COLUNAS_DA_FICHA: Readonly<Record<'esquerda' | 'direita', readonly PecaDaAbaDados[]>> = {
  esquerda: ['identificacao', 'contato', 'redes', 'planoContratado'],
  direita: ['acompanhamento', 'objetivo', 'acessoAoApp', 'prazoDeAcesso'],
};
/**
 * Embaixo das colunas, na largura delas somada: a Anamnese (15/12: as ações dela pedem ~760 px e a coluna tinha de 390 a 650
 * entre 1280 e 2560) e, logo depois, o Histórico de lesões. Em três colunas as lesões ficam no meio e só a Anamnese desce.
 */
export const ABAIXO_DAS_DUAS_COLUNAS: readonly BlocoDaAbaDados[] = ['anamnese', 'lesoes'];
export const ABAIXO_DAS_TRES_COLUNAS: readonly BlocoDaAbaDados[] = ['anamnese'];
export const PROPORCAO_DAS_COLUNAS = { esquerda: 3, direita: 2 } as const;

/**
 * Três colunas (tela larga, 24/11, decisão 1 de `docs/planos/tela-larga-revisao-2.md`): os dados pessoais, o financeiro e
 * a saúde, o acompanhamento e o app. A do meio é um pouco mais larga (1,2) para a tabela das lesões caber (760 px) já em
 * 2560 com o menu aberto; com terços iguais ela teria ~740 px e viraria cartões. Os contratos fecham a terceira (09/12, regra
 * "sem faixa vazia embaixo das colunas"): no meio, com o plano e as lesões, a coluna ficava ~330 px mais alta que as outras na
 * leitura e ~740 px mais alta que a do acesso na edição (onde a das seções some). Em duas e numa coluna continuam logo
 * depois do plano (27/11).
 */
export const TRES_COLUNAS_DA_FICHA: readonly (readonly PecaDaAbaDados[])[] = [
  ['identificacao', 'contato', 'redes', 'objetivo'],
  ['planoContratado', 'lesoes'],
  ['acompanhamento', 'acessoAoApp', 'prazoDeAcesso'],
];
export const PROPORCAO_DAS_TRES_COLUNAS: readonly number[] = [1, 1.2, 1];

/**
 * Três colunas sem o financeiro nem as lesões (a do meio das `TRES_COLUNAS_DA_FICHA` vazia; 08/12, regra "sem faixa vazia"):
 * Identificação e Contato, depois o resto das seções (as Redes aqui desde 29/12: com os avisos pelo WhatsApp no Contato a primeira ficava alta demais) e a coluna da direita delas (`COLUNAS_DA_FICHA.direita`) dividida em duas, terços iguais. Antes a aba voltava às duas e,
 * na `ultralarga`, elas paravam no teto do editor de campos com mais da metade da tela vazia à direita.
 */
export const TRES_COLUNAS_SEM_O_MEIO: readonly (readonly PecaDaAbaDados[])[] = [
  ['identificacao', 'contato'],
  ['acompanhamento', 'objetivo', 'redes'],
  ['acessoAoApp', 'prazoDeAcesso'],
];

/** Largura mínima de cada uma das três colunas do Resumo (Planejamento, Última medição e Atividade recente). */
export const MINIMO_DA_COLUNA_DO_RESUMO = 640;

export const emDuasColunas = (faixa: FaixaDeLargura): boolean => faixa !== 'compacta';

/** Uma coluna do arranjo: as seções dos Dados que abrem a pilha e os blocos da aba que vêm depois, na ordem. */
export interface ColunaDaAbaDados { secoes: SecaoDosDados[]; blocos: BlocoDaAbaDados[]; proporcao: number }

const coluna = (pecas: readonly PecaDaAbaDados[], blocos: readonly BlocoDaFicha[], proporcao: number): ColunaDaAbaDados => ({
  secoes: pecas.filter(ehSecao),
  blocos: pecas.filter((p): p is BlocoDaAbaDados => !ehSecao(p) && blocos.includes(p)),
  proporcao,
});

/**
 * As pilhas da aba Dados: `null` numa coluna (faixa `compacta`); três quando cabem três colunas de
 * `MINIMO_DA_COLUNA_DO_RESUMO` com o vão na largura MEDIDA da aba (a mesma régua do Resumo: abre em 2560 com o menu aberto,
 * ~2270 px, e não em 1920, ~1630; a faixa não serve porque 2560 com o menu aberto ainda é `larga`); senão as duas de 3:2.
 * Só os blocos que a aba mostra (`blocosDaAba`) e as seções quando a aba tem os Dados. Sem o financeiro nem as lesões (a do
 * meio vazia), as três de `TRES_COLUNAS_SEM_O_MEIO`; uma ainda vazia (sem os Dados na aba) volta às duas, como as pilhas do
 * Acompanhamento: nunca uma coluna oca ao lado das outras.
 */
export function colunasDaAbaDados(faixa: FaixaDeLargura, largura: number, vao: number, blocos: readonly BlocoDaFicha[]): ColunaDaAbaDados[] | null {
  if (!emDuasColunas(faixa)) return null;
  const comDados = blocos.includes('dadosDoAluno');
  const tirarSecoes = (c: ColunaDaAbaDados): ColunaDaAbaDados => (comDados ? c : { ...c, secoes: [] });
  if (largura >= 3 * MINIMO_DA_COLUNA_DO_RESUMO + 2 * vao) {
    const cheias = (c: readonly ColunaDaAbaDados[]) => c.every((k) => k.secoes.length + k.blocos.length > 0);
    const tres = TRES_COLUNAS_DA_FICHA.map((p, i) => tirarSecoes(coluna(p, blocos, PROPORCAO_DAS_TRES_COLUNAS[i])));
    if (cheias(tres)) return tres;
    const semOMeio = TRES_COLUNAS_SEM_O_MEIO.map((p) => tirarSecoes(coluna(p, blocos, 1)));
    if (cheias(semOMeio)) return semOMeio;
  }
  return [
    tirarSecoes(coluna(COLUNAS_DA_FICHA.esquerda, blocos, PROPORCAO_DAS_COLUNAS.esquerda)),
    tirarSecoes(coluna(COLUNAS_DA_FICHA.direita, blocos, PROPORCAO_DAS_COLUNAS.direita)),
  ];
}

/**
 * Peças que podem trocar de coluna para as colunas terminarem perto uma da outra (30/12, Gustavo: sem plano ativo a esquerda
 * acabava até ~570 px antes em 16:9, e a do meio, até ~820 px em 21:9). As outras têm lugar fixo.
 */
export const PECAS_MOVEIS = ['objetivo', 'prazoDeAcesso'] as const;
export type PecaMovel = (typeof PECAS_MOVEIS)[number];
/** A coluna de cada peça móvel; a que falta fica no lugar do arranjo. */
export type LugarDasMoveis = Readonly<Partial<Record<PecaMovel, number>>>;
/** Só troca de coluna se a diferença entre as alturas cair mais que isto (px): por menos, vale o lugar de sempre. */
export const GANHO_MINIMO_DA_TROCA = 48;

const pecasDaColuna = (c: ColunaDaAbaDados): PecaDaAbaDados[] => [...c.secoes, ...c.blocos];
const temPeca = (c: ColunaDaAbaDados, p: PecaDaAbaDados) => pecasDaColuna(c).includes(p);

/** O arranjo com as peças móveis no lugar escolhido (no fim da pilha de blocos ou de seções da coluna de destino). */
export function comMoveisNoLugar(colunas: readonly ColunaDaAbaDados[], lugar: LugarDasMoveis): ColunaDaAbaDados[] {
  return colunas.map((c, i) => {
    const fica = (p: PecaDaAbaDados) => {
      const destino = lugar[p as PecaMovel];
      return destino === undefined || destino >= colunas.length || destino === i;
    };
    const chegam = PECAS_MOVEIS.filter((p) => lugar[p] === i && !temPeca(c, p) && colunas.some((k) => temPeca(k, p)));
    return {
      ...c,
      secoes: [...c.secoes.filter(fica), ...chegam.filter((p): p is Extract<PecaMovel, SecaoDosDados> => ehSecao(p))],
      blocos: [...c.blocos.filter(fica), ...chegam.filter((p): p is Exclude<PecaMovel, SecaoDosDados> => !ehSecao(p))],
    };
  });
}

/**
 * Onde pôr as peças móveis para as colunas terminarem mais perto. `alturas`: o fim de cada coluna como está na tela (com as
 * móveis em `atual`); `moveis`: a altura das que existem. Sem ganho de `GANHO_MINIMO_DA_TROCA` sobre o arranjo, `{}`. Nunca
 * esvazia uma coluna. O cartão sozinho numa coluna já estica até a base (a altura dela é a da mais alta).
 */
export function lugarQueEquilibra(arranjo: readonly ColunaDaAbaDados[], atual: LugarDasMoveis, alturas: readonly number[],
  moveis: Readonly<Partial<Record<PecaMovel, number>>>, vao: number): LugarDasMoveis {
  const existem = PECAS_MOVEIS.filter((p) => (moveis[p] ?? 0) > 0 && arranjo.some((c) => temPeca(c, p)));
  const deSempre = existem.map((p) => arranjo.findIndex((c) => temPeca(c, p)));
  const fixas = alturas.map((a) => a);
  const quantas = arranjo.map((c) => pecasDaColuna(c).length);
  existem.forEach((p, k) => { fixas[atual[p] ?? deSempre[k]] -= moveis[p]! + vao; quantas[deSempre[k]] -= 1; });
  const diferenca = (onde: readonly number[]) => {
    const fim = [...fixas];
    onde.forEach((c, k) => { fim[c] += moveis[existem[k]]! + vao; });
    return Math.max(...fim) - Math.min(...fim);
  };
  let melhor = deSempre;
  const tentar = (onde: number[]) => {
    if (onde.length === existem.length) {
      if (quantas.every((n, c) => n + onde.filter((x) => x === c).length > 0) && diferenca(onde) < diferenca(melhor)) melhor = onde;
      return;
    }
    arranjo.forEach((_, c) => tentar([...onde, c]));
  };
  tentar([]);
  if (diferenca(deSempre) - diferenca(melhor) <= GANHO_MINIMO_DA_TROCA) return {};
  return Object.fromEntries(existem.map((p, k) => [p, melhor[k]]));
}

/**
 * Duas colunas com a esquerda sem nada para mostrar (24/11): na edição as seções saem (o formulário fica em cima) e, sem o
 * financeiro, a esquerda fica sem o Plano contratado; na leitura só sem os Dados na aba (as seções 1 e 2 estão sempre lá).
 * A aba fica numa coluna só, que não passa de `tetoDaColunaUnica`. O arranjo continua o de duas (as chaves das colunas não
 * mudam: nada remonta ao entrar e sair da edição). Em três colunas, uma vazia já volta às duas; na compacta não há colunas.
 */
export const colunaUnica = (colunas: readonly ColunaDaAbaDados[] | null, editando: boolean): boolean =>
  colunas?.length === 2 && colunas[0].blocos.length + (editando ? 0 : colunas[0].secoes.length) === 0;

/**
 * Teto da coluna única: a largura que a coluna da esquerda (a maior, 3 de 5) teria no arranjo de duas com a mesma aba
 * (`largura`: a das duas colunas, a medida ou o teto delas, `larguraMaximaDasColunas`, menos o vão). ~542 px em 1280 e
 * ~965 em 1920 com o menu aberto.
 */
export const tetoDaColunaUnica = (largura: number, vao: number): number =>
  (PROPORCAO_DAS_COLUNAS.esquerda / (PROPORCAO_DAS_COLUNAS.esquerda + PROPORCAO_DAS_COLUNAS.direita)) * (largura - vao);

/**
 * As proporções das duas colunas do formulário de edição dos Dados (`FormAluno`: Identificação e Contato | Acompanhamento e
 * Objetivo; as Redes vão embaixo das duas, 21/12). Em duas colunas, as da leitura (3:2), com a divisória do meio no mesmo x
 * (Gustavo, 26/11); em três (2560 e 3440), metade e metade na largura da aba. Na compacta (`null`), o formulário quebra sozinho.
 */
export function colunasDoFormulario(colunas: readonly ColunaDaAbaDados[] | null): readonly [number, number] | null {
  if (!colunas) return null;
  return colunas.length === 2 ? [colunas[0].proporcao, colunas[1].proporcao] : [1, 1];
}

/** Cartão mais estreito do formulário em linha: cabe a grade do endereço (`GRADE_A_PARTIR_DE`, 680) com o recuo do cartão. */
export const CARTAO_MINIMO_DO_FORMULARIO = 720;

/**
 * Os quatro cartões do formulário lado a lado (3440): só quando cada um cabe em `CARTAO_MINIMO_DO_FORMULARIO`, para o campo
 * não esticar por ~1500 px. Senão, as duas colunas. `largura`: a da aba (a medida, já no teto dela).
 */
export const formularioEmLinha = (colunas: readonly ColunaDaAbaDados[] | null, largura: number, vao: number): boolean =>
  colunas?.length === 3 && largura >= 4 * CARTAO_MINIMO_DO_FORMULARIO + 3 * vao;

/** Os blocos que vão abaixo das colunas, na largura toda delas: só os que a aba mostra; numa coluna, nenhum (a ordem é a de `ordemNumaColuna`). */
export const abaixoDasColunas = (colunas: readonly ColunaDaAbaDados[] | null, blocos: readonly BlocoDaFicha[]): BlocoDaAbaDados[] =>
  (!colunas ? [] : (colunas.length === 2 ? ABAIXO_DAS_DUAS_COLUNAS : ABAIXO_DAS_TRES_COLUNAS).filter((b) => blocos.includes(b)));

/** Numa coluna, depois dos Dados: as lesões ativas no topo e as recuperadas no fim (a ordem do celular, 23/11). */
export type PecaNumaColuna = 'lesoesAtivas' | 'planoContratado' | 'acessoAoApp' | 'prazoDeAcesso' | 'anamnese' | 'lesoesRecuperadas';

export function ordemNumaColuna(blocos: readonly BlocoDaFicha[]): PecaNumaColuna[] {
  const lesoes = blocos.includes('lesoes');
  return [
    ...(lesoes ? ['lesoesAtivas' as const] : []),
    ...(['planoContratado', 'acessoAoApp', 'prazoDeAcesso', 'anamnese'] as const).filter((b) => blocos.includes(b)),
    ...(lesoes ? ['lesoesRecuperadas' as const] : []),
  ];
}

/**
 * Teto da aba (revisão de tela larga, 24/11; D1 de `docs/planos/ajustes-da-tarde-25-11.md`, 25/11): em duas colunas, nas
 * faixas `normal` e `larga`, nenhum (`undefined`): as colunas ocupam a largura do conteúdo, que só a `Tela` limita
 * ("Largura do conteúdo" limitada, 1800); antes paravam em `LARGURA_EDITOR_DE_CAMPOS` e sobrava uma faixa vazia à direita
 * em 1920 (Gustavo). Na `ultralarga` o arranjo normal é o de três, cada coluna até `LARGURA_EDITOR_DE_CAMPOS` (o `maxWidth`
 * dela) e a aba na soma (o "Editar dados" fica na borda da 3ª); quando ele volta às duas (sem os Dados na aba e uma das três
 * vazia; sem o financeiro nem as lesões já são as `TRES_COLUNAS_SEM_O_MEIO`), as duas continuam no teto do editor de campos,
 * para não esticarem por ~3150 px. Numa coluna (`compacta`), a largura toda. O formulário da
 * edição tem a largura da leitura (`DadosDoAluno`, D1 de 25/11): o teto do editor de campos só vale com a aba em três.
 */
export const larguraMaximaDasColunas = (colunas: readonly ColunaDaAbaDados[] | null, vao: number, faixa: FaixaDeLargura): number | undefined =>
  (!colunas ? undefined : colunas.length === 3 ? 3 * LARGURA_EDITOR_DE_CAMPOS + 2 * vao : faixa === 'ultralarga' ? LARGURA_EDITOR_DE_CAMPOS : undefined);

/**
 * Resumo em três colunas (Atividade recente ao lado do Planejamento e da Última medição) quando cabem três colunas de
 * `MINIMO_DA_COLUNA_DO_RESUMO` com o vão: a largura é a medida do próprio Resumo, não a faixa. Abre em 2560 com o menu
 * aberto (~2270 px de Resumo) e não em 1920 (~1630); antes só na `ultralarga`, e em 2560 a Atividade recente esticava.
 */
export const resumoEmTresColunas = (largura: number, vao: number): boolean => largura >= 3 * MINIMO_DA_COLUNA_DO_RESUMO + 2 * vao;

/** Largura mínima de cada pilha: abaixo disso as tabelas e gráficos dos cartões apertam (a mesma régua dos grupos de Alunos). */
export const MINIMO_DA_PILHA = 1000;

/** Cabem duas pilhas de `MINIMO_DA_PILHA` com o vão (2560 e 3440 com o menu aberto; 1920 continua numa coluna). */
const cabemDuasPilhas = (largura: number, vao: number): boolean => largura >= 2 * MINIMO_DA_PILHA + vao;

/**
 * Evolução em duas pilhas (28/11, pedido do Gustavo): com a mesma régua e pelo menos dois blocos. A distribuição é a de
 * `dominio/pilhasEquilibradas` (Peso abre a esquerda, Avaliação física a direita, Progresso e Fotos, em ordem, na mais
 * baixa), montada pela `ui/PilhasEquilibradas`. Com um bloco só (sem dado sensível, só o progresso), uma coluna.
 */
export const evolucaoEmDuasPilhas = (blocos: readonly BlocoDaFicha[], largura: number, vao: number): boolean =>
  blocos.length >= 2 && cabemDuasPilhas(largura, vao);

/**
 * Acompanhamento em duas pilhas equilibradas pela altura medida (11/12, pedido do Gustavo: a esquerda acabava bem antes da
 * direita). A mesma regra da Evolução (`ui/PilhasEquilibradas`): o 1º abre a esquerda, o 2º a direita e cada um dos outros,
 * nesta ordem, vai para a pilha mais baixa; o último de cada uma estica. Frequência fica no topo da esquerda; a Evolução das
 * respostas (o cartão que mais varia: ~70 px sem resposta, ~900 com gráfico e tabela) abre a direita e os outros a equilibram.
 * Nenhuma ordem fixa servia: com o aluno cheio os Treinos concluídos passam de 800 px, sem treino na semana têm 70, e as
 * respostas variam ao contrário. As Trocas vêm por último: sem troca o cartão não desenha nada (`pecasDaPilha` o ignora).
 */
const ORDEM_DO_ACOMPANHAMENTO: readonly BlocoDaFicha[] = ['frequencia', 'evolucaoDasRespostas', 'agua', 'treinosConcluidos', 'recordesDaSemana', 'trocasDeExercicio'];
/** Blocos do Acompanhamento que podem não desenhar nada (as Trocas sem troca ou sem permissão): não contam para abrir as duas pilhas. */
const PODE_NAO_APARECER: readonly BlocoDaFicha[] = ['trocasDeExercicio'];

/**
 * Os blocos do Acompanhamento na ordem das pilhas equilibradas, ou `null` = uma coluna: largura pequena (a régua da Evolução)
 * ou menos de dois blocos que sempre aparecem (nunca um cartão sozinho de um lado e o vão do outro). Um bloco fora da ordem
 * vai para o fim (nunca some).
 */
export function acompanhamentoEmDuasPilhas(blocos: readonly BlocoDaFicha[], largura: number, vao: number): BlocoDaFicha[] | null {
  if (!cabemDuasPilhas(largura, vao) || blocos.filter((b) => !PODE_NAO_APARECER.includes(b)).length < 2) return null;
  return [...ORDEM_DO_ACOMPANHAMENTO.filter((b) => blocos.includes(b)), ...blocos.filter((b) => !ORDEM_DO_ACOMPANHAMENTO.includes(b))];
}

/**
 * A peça de uma coluna da aba que cresce até a base da linha (09/12, regra "sem faixa vazia embaixo das colunas"): as colunas
 * ficam da altura da mais alta e o último cartão desenhado de cada uma estica, em vez de deixar a sobra vazia embaixo dela.
 * É o último bloco da coluna; sem bloco, a última seção que aparece (`temSecao`: o Objetivo some sem os dados sensíveis). Na
 * edição as seções saem da coluna (o formulário fica em cima), então só um bloco estica.
 */
export function pecaQueEstica(coluna: ColunaDaAbaDados, editando: boolean, temSecao: (s: SecaoDosDados) => boolean): PecaDaAbaDados | null {
  if (coluna.blocos.length) return coluna.blocos[coluna.blocos.length - 1];
  if (editando) return null;
  return [...coluna.secoes].reverse().find(temSecao) ?? null;
}
