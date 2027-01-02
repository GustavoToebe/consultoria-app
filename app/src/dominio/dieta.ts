import type { Alimento, ConteudoDieta, ItemDieta, OpcaoRefeicao, Refeicao, SubstitutoDieta, UnidadeAlimento, VariacaoDaDieta } from '../api/tipos';
import { numeroParaTela } from './formatos';
import { kcalDosMacros } from './kcalDosMacros';
import { semMedidaCaseira } from './medidaCaseira';
import { moverPara } from './reordenar';
import { novoUid } from './uid';

/**
 * Contas da dieta: o valor do item vem do alimento da biblioteca proporcional à quantidade, calculado ao
 * editar e gravado no item (a versão publicada não recalcula). Sem dado para calcular, o valor fica vazio ("—"):
 * nunca inventar valor nutricional.
 */

export type Macro = 'kcal' | 'proteina' | 'carboidrato' | 'gordura';
export const MACROS: Macro[] = ['kcal', 'proteina', 'carboidrato', 'gordura'];

export type Totais = Record<Macro, number | null>;

/**
 * Totais com a fibra (V089). A fibra não é um `Macro` (não entra na kcal nem nos três macros coloridos); soma só os itens
 * COM fibra. `fibra` é `null` ("—") quando nenhum item tem; `fibraCompleta` só é `true` com total não nulo e nenhum item sem
 * fibra: com `false` e total não nulo a soma é parcial e a tela deve dizer ("a partir de", asterisco ou similar).
 */
export interface TotaisComFibra extends Totais {
  fibra: number | null;
  fibraCompleta: boolean;
  /** Kcal e macros: `true` quando só uma parte dos itens tem o valor (a soma é "a partir de"); `null` continua "—". */
  parcial: Record<Macro, boolean>;
  /** Quantos itens da soma não têm fibra ("Sem dado de fibra em N itens"); só conta, não muda nenhum total. */
  semFibra?: number;
}

/** Faixa da fibra aceita pelo servidor (`BibliotecaService.exigirFibraNaFaixa`): 0 a 99999, até 2 casas. */
export const FIBRA_MAXIMA = 99999;
export const MENSAGEM_FIBRA_FORA_DA_FAIXA = 'Use de 0 a 99.999, com até 2 casas.';

/** Vazio (nulo) é permitido; preenchida, fica na faixa e com no máximo 2 casas decimais. */
export function fibraValida(fibra: number | null | undefined): boolean {
  if (fibra == null) return true;
  return Number.isFinite(fibra) && fibra >= 0 && fibra <= FIBRA_MAXIMA && Math.abs(Math.round(fibra * 100) - fibra * 100) < 1e-6;
}

/** Mensagem do campo "Fibras (g)" do formulário do alimento; `null` quando está válida (ou vazia). */
export function erroDaFibra(fibra: number | null | undefined): string | null {
  return fibraValida(fibra) ? null : MENSAGEM_FIBRA_FORA_DA_FAIXA;
}

/** Quantidade do item na unidade-base do alimento; `null` se não há como converter (ex.: "un" sem gramas). */
export function quantidadeNaBase(alimento: Alimento, quantidade: number, unidade: UnidadeAlimento): number | null {
  if (unidade === alimento.baseUnidade) return quantidade;
  const porUnidade = alimento.gramasPorUnidade;
  if (!porUnidade) return null;
  if (unidade === 'un' && alimento.baseUnidade === 'g') return quantidade * porUnidade;
  if (unidade === 'g' && alimento.baseUnidade === 'un') return quantidade / porUnidade;
  return null;
}

/** Item da biblioteca cuja unidade não converte para a base do alimento (o valor fica "—"): o editor avisa o que falta. */
export function semConversao(item: ItemDieta, alimento: Alimento | undefined): boolean {
  return !item.manual && !!alimento && quantidadeNaBase(alimento, 1, item.unidade) === null;
}

const arredondar = (n: number) => Math.round(n * 1000) / 1000;

/** Item recalculado a partir do alimento (não mexe em item manual). */
export function recalcularItem(item: ItemDieta, alimento: Alimento | undefined): ItemDieta {
  if (item.manual || !alimento) return item;
  const base = item.quantidade && item.quantidade > 0 ? quantidadeNaBase(alimento, item.quantidade, item.unidade) : null;
  const fator = base === null || !alimento.baseQuantidade ? null : base / alimento.baseQuantidade;
  const valor = (v: number | null | undefined) =>
    (fator === null || v === null || v === undefined ? null : arredondar(v * fator));
  return {
    ...item,
    kcal: valor(alimento.kcal),
    proteina: valor(alimento.proteina),
    carboidrato: valor(alimento.carboidrato),
    gordura: valor(alimento.gordura),
    fibra: valor(alimento.fibra),
  };
}

const kcalDosMacrosDoItem = (i: ItemDieta) => kcalDosMacros(i.proteina ?? null, i.carboidrato ?? null, i.gordura ?? null);

/**
 * Kcal do item manual pela conta dos macros (P×4 + C×4 + G×9, `kcalDosMacros`, a mesma da Biblioteca; a fibra não entra).
 * A digitada vale; vazia, ou ainda igual à conta dos macros de `antes` (foi o app que preencheu), acompanha a conta de
 * `depois` (macros incompletos deixam vazia), mas só quando a edição não foi na própria kcal: apagar o campo para digitar
 * outra não o reenche no meio (o Backspace viraria "850" + "9"). Sem `antes` (rascunho lido), preenche a vazia. Fica gravada no item: a API recusa publicar item manual sem kcal
 * (`ValidadorDieta`) e o aluno, o PDF e os totais leem `item.kcal`. Item da biblioteca não muda (`recalcularItem`).
 */
export function comKcalDosMacros(antes: ItemDieta | null, depois: ItemDieta): ItemDieta {
  if (!depois.manual) return depois;
  const kcal = depois.kcal ?? null;
  const acompanha = antes === null ? kcal === null
    : kcal === (antes.kcal ?? null) && (kcal === null || kcal === kcalDosMacrosDoItem(antes));
  const calculada = kcalDosMacrosDoItem(depois);
  return acompanha && calculada !== kcal ? { ...depois, kcal: calculada } : depois;
}

/**
 * "Trocar alimento" (C56): o item passa a ser do `alimento`, no mesmo lugar, com a mesma quantidade e unidade, e os
 * valores são recalculados por ele. A unidade que não converte para a base do novo alimento deixa o valor "—" (decisão 5
 * do plano `dieta-pronta-para-comecar`). Os fatores eram do alimento anterior: o servidor regrava os do novo ao publicar.
 */
export function trocarAlimento(item: ItemDieta, alimento: Alimento): ItemDieta {
  // A medida caseira era do alimento anterior (o peso dela não vale para o novo); o substituto igual ao novo sai.
  const substitutos = item.substitutos?.filter((s) => s.alimentoId !== alimento.id);
  const convertido = recalcularItem({ ...semMedidaCaseira(item), substitutos, alimentoId: alimento.id || null, nome: alimento.nome,
    manual: false, fatorCorrecao: null, fatorCoccao: null, grupo: alimento.id ? null : alimento.grupo, kcal: null, proteina: null, carboidrato: null, gordura: null, fibra: null }, alimento);
  return { ...convertido, manual: !alimento.id };
}

/**
 * A quantidade digitada direto em g/ml (ou a unidade trocada): a medida caseira deixa de valer (o número já não é "N
 * medidas"). Os substitutos acompanham pela base da edição (`escalarNaEdicao`). Quem chama recalcula os valores.
 */
export function comQuantidadeDigitada(item: ItemDieta, parcial: Pick<Partial<ItemDieta>, 'quantidade' | 'unidade'>): ItemDieta {
  return { ...semMedidaCaseira(item), ...parcial };
}

/** Troca o alimento do item `uid` onde ele estiver (refeição e opção), sem mexer na ordem nem nos outros itens. */
export function trocarAlimentoNasRefeicoes(refeicoes: Refeicao[], uid: string, alimento: Alimento): Refeicao[] {
  return refeicoes.map((r) => ({
    ...r,
    opcoes: r.opcoes.map((o) => (o.itens.some((i) => i.uid === uid) ? { ...o, itens: o.itens.map((i) => (i.uid === uid ? trocarAlimento(i, alimento) : i)) } : o)),
  }));
}

/**
 * Soma os valores sem arredondar (arredonda só na tela). Kcal e macros seguem a regra da fibra (hotfix de 01/12): somam só os
 * itens que têm o valor; `parcial[m]` diz que algum item ficou de fora daquela soma (a tela marca "(parcial)"). Nunca vira
 * zero por ausência: sem nenhum item com o valor o total fica `null` ("—"); opção sem item soma zero, como sempre.
 */
export function somar(itens: ItemDieta[]): TotaisComFibra {
  const totais: Totais = itens.length ? { kcal: null, proteina: null, carboidrato: null, gordura: null } : { kcal: 0, proteina: 0, carboidrato: 0, gordura: 0 };
  const faltou: Record<Macro, boolean> = { kcal: false, proteina: false, carboidrato: false, gordura: false };
  let fibra: number | null = null;
  let semFibra = 0;
  for (const item of itens) {
    for (const m of MACROS) {
      const valor = item[m];
      if (valor === null || valor === undefined) faltou[m] = true;
      else totais[m] = (totais[m] ?? 0) + valor;
    }
    if (item.fibra === null || item.fibra === undefined) semFibra += 1;
    else fibra = (fibra ?? 0) + item.fibra;
  }
  const parcial = { kcal: faltou.kcal && totais.kcal !== null, proteina: faltou.proteina && totais.proteina !== null, carboidrato: faltou.carboidrato && totais.carboidrato !== null, gordura: faltou.gordura && totais.gordura !== null };
  return { ...totais, fibra, fibraCompleta: fibra !== null && semFibra === 0, parcial, semFibra };
}

/** Algum dos quatro valores (kcal, P, C, G) é soma de só uma parte dos itens. */
export const algumValorParcial = (t: { parcial?: Partial<Record<Macro, boolean>> }): boolean => MACROS.some((m) => t.parcial?.[m]);

/**
 * Total do dia = primeira opção de cada refeição (nunca somar alternativas como se todas fossem consumidas), por variação:
 * recebe as refeições do dia (`refeicoesDoDia`). shortcut: ainda aceita o conteúdo (soma só a raiz, que com variações é
 * vazia) para não quebrar os chamadores de tela/PDF/modelos que outros passos migram; trocar para só `Refeicao[]` no passo 5.
 */
export function totalDoDia(fonte: Refeicao[] | ConteudoDieta): TotaisComFibra {
  const refeicoes = Array.isArray(fonte) ? fonte : fonte.refeicoes;
  return somar(refeicoes.flatMap((r) => r.opcoes[0]?.itens ?? []));
}

/**
 * Algum item da dieta inteira (raiz e todas as variações, todas as opções) tem fibra (0 conta; nula ou ausente, não). Sem
 * nenhum, a dieta do aluno não fala de fibra (nem "Fibra —", nem na legenda; Gustavo, 28/11); com algum, "Fibra —" nos que
 * não têm. Olha a dieta inteira para trocar de variação não fazer a fibra aparecer e sumir.
 */
export function algumItemComFibra(c: Pick<ConteudoDieta, 'refeicoes' | 'variacoes'>): boolean {
  return [c.refeicoes, ...c.variacoes.map((v) => v.refeicoes)]
    .some((rs) => rs.some((r) => r.opcoes.some((o) => o.itens.some((i) => i.fibra !== null && i.fibra !== undefined))));
}

/** Kcal por grama de proteína, carboidrato e gordura (4, 4 e 9: a mesma conta da kcal do alimento, `kcalDosMacros`). */
const KCAL_POR_GRAMA = { proteina: 4, carboidrato: 4, gordura: 9 } as const;
export type MacroDaKcal = keyof typeof KCAL_POR_GRAMA;
const MACROS_DA_KCAL: MacroDaKcal[] = ['proteina', 'carboidrato', 'gordura'];

/**
 * Parte de cada macro nas kcal que os três somam (0 a 1; P e C × 4, G × 9). `parcial` quando algum item não tem P, C ou G
 * (a soma de um deles é parcial ou "—"): a divisão é só dos valores informados.
 */
export type DivisaoDasCalorias = Record<MacroDaKcal, number> & { parcial: boolean };

/**
 * Divisão das calorias de um total (a opção, a refeição): o "P 22% · C 43% · G 35%" do Total da opção e as partes da barra
 * do "Por refeição". Sem nenhum macro com valor (ou todos 0), `null`: não se mostra divisão nenhuma.
 */
export function divisaoDasCalorias(t: Pick<TotaisComFibra, MacroDaKcal | 'parcial'>): DivisaoDasCalorias | null {
  const kcal = MACROS_DA_KCAL.map((m) => (t[m] ?? 0) * KCAL_POR_GRAMA[m]);
  const soma = kcal[0] + kcal[1] + kcal[2];
  if (!(soma > 0)) return null;
  return {
    proteina: kcal[0] / soma, carboidrato: kcal[1] / soma, gordura: kcal[2] / soma,
    parcial: MACROS_DA_KCAL.some((m) => t[m] === null || t.parcial[m]),
  };
}

/** As partes em % inteiros que somam sempre 100 (maior resto): "P 22% · C 43% · G 35%", nunca 99% nem 101%. */
export function percentuaisInteiros(d: Record<MacroDaKcal, number>): Record<MacroDaKcal, number> {
  const brutos = MACROS_DA_KCAL.map((m) => d[m] * 100);
  const inteiros = brutos.map((b) => Math.floor(b + 1e-9));
  let falta = 100 - inteiros.reduce((a, b) => a + b, 0);
  for (const i of [0, 1, 2].sort((a, b) => (brutos[b] - inteiros[b]) - (brutos[a] - inteiros[a]))) {
    if (falta <= 0) break;
    inteiros[i] += 1;
    falta -= 1;
  }
  return { proteina: inteiros[0], carboidrato: inteiros[1], gordura: inteiros[2] };
}

/**
 * Uma linha do "Por refeição" do Total do dia: a kcal e os macros da opção A, a fração do dia (0 a 1) e o % inteiro dela, e
 * a divisão das calorias (as cores da barra). `null` = sem valor ou sem base.
 */
export interface KcalDaRefeicao extends Record<MacroDaKcal, number | null> {
  uid: string; kcal: number | null; fracao: number | null; percentual: number | null; parcial: boolean; divisao: DivisaoDasCalorias | null;
}

/**
 * Kcal de cada refeição na ordem do dia, só a opção A (como o total). A fração e o % são sobre o total do dia; sem total
 * conhecido (algum item sem kcal, que o deixa parcial, ou total 0), nenhuma refeição tem fração nem %: sem barra, nunca
 * inventada. A divisão é da própria refeição (as cores dentro da barra), com o que os itens têm.
 */
export function kcalPorRefeicao(refeicoes: Refeicao[]): KcalDaRefeicao[] {
  const linhas = refeicoes.map((r) => {
    const s = somar(r.opcoes[0]?.itens ?? []);
    return { uid: r.uid, kcal: s.kcal, parcial: s.parcial.kcal, proteina: s.proteina, carboidrato: s.carboidrato, gordura: s.gordura, divisao: divisaoDasCalorias(s) };
  });
  const dia = totalDoDia(refeicoes);
  // Total parcial = base desconhecida: sem barra (a fração sobre uma parte do dia mostraria uma refeição como o dia todo).
  const total = dia.parcial.kcal ? null : dia.kcal;
  return linhas.map((l) => {
    const fracao = total && l.kcal !== null ? l.kcal / total : null;
    return { ...l, fracao, percentual: fracao === null ? null : Math.round(fracao * 100) };
  });
}

/** Os valores que um item pode não ter: kcal, P, C, G e a fibra. */
export type CampoDoValor = Macro | 'fibra';
const CAMPOS_DO_VALOR: CampoDoValor[] = [...MACROS, 'fibra'];
const NOME_DO_CAMPO: Record<CampoDoValor, string> = { kcal: 'kcal', proteina: 'proteína', carboidrato: 'carboidrato', gordura: 'gordura', fibra: 'fibra' };

/** Itens que não têm os mesmos valores (os nomes na ordem da opção; sem nome, "Item N"). */
export interface ItensSemValores { nomes: string[]; campos: CampoDoValor[] }

/**
 * Quais itens da opção estão sem valor, por campo: os que não têm o mesmo conjunto de valores ficam juntos, na ordem do
 * primeiro deles ("Queijo e Banana" sem fibra; "Frutas" sem kcal, P, C, G e fibra). Todos com valor = lista vazia.
 */
export function itensSemValorPorCampo(itens: ItemDieta[], considerar: CampoDoValor[] = CAMPOS_DO_VALOR): ItensSemValores[] {
  const grupos = new Map<string, ItensSemValores>();
  itens.forEach((item, i) => {
    const campos = considerar.filter((c) => item[c] === null || item[c] === undefined);
    if (!campos.length) return;
    const nome = item.nome.trim() || `Item ${i + 1}`;
    const grupo = grupos.get(campos.join());
    if (grupo) grupo.nomes.push(nome);
    else grupos.set(campos.join(), { nomes: [nome], campos });
  });
  return [...grupos.values()];
}

/** "A", "A e B", "A, B e C". */
const emLista = (partes: string[]) => (partes.length < 2 ? partes.join('') : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`);

/** A explicação do "parcial": "Queijo e Banana sem fibra. Frutas sem kcal, proteína, carboidrato, gordura e fibra." */
export const textoDosItensSemValor = (grupos: ItensSemValores[]) =>
  grupos.map((g) => `${emLista(g.nomes)} sem ${emLista(g.campos.map((c) => NOME_DO_CAMPO[c]))}.`).join(' ');

/** Os itens sem kcal, para o selo "parcial" das listas que mostram só a kcal ("Arroz e Feijão sem kcal."). */
export const textoDosItensSemKcal = (itens: ItemDieta[]) => textoDosItensSemValor(itensSemValorPorCampo(itens, ['kcal']));

const LETRAS = 'ABCDEF';

export function novaOpcao(existentes: OpcaoRefeicao[]): OpcaoRefeicao {
  const usadas = new Set(existentes.map((o) => o.rotulo));
  const rotulo = [...LETRAS].find((l) => !usadas.has(l)) ?? String(existentes.length + 1);
  return { uid: novoUid(), rotulo, itens: [] };
}

/** A letra de cada posição: a primeira é sempre a "Opção A" (a que conta no total do dia); depois de F, o número. */
export const letraDaPosicao = (i: number) => LETRAS[i] ?? String(i + 1);

/**
 * Rótulo padrão = o que `novaOpcao` e `letraDaPosicao` geram (uma letra A-F ou um número; vazio também, que volta a ser
 * padrão). Qualquer outro texto ("Opção Principal", que a importação assistida grava) é personalizado e nunca é reescrito.
 */
export const ehRotuloPadrao = (rotulo: string) => /^(?:[A-F]|\d+)?$/.test(rotulo.trim());

/** "Opção B" para o rótulo padrão; o personalizado fica como foi escrito ("Opção Principal"). */
export const nomeDaOpcao = (rotulo: string) => (ehRotuloPadrao(rotulo) ? `Opção ${rotulo.trim()}` : rotulo.trim());

/** O personalizado sem o "Opção " do começo ("Principal"), para frases como "Principal agora conta no total do dia.". */
const nomeCurtoDaOpcao = (rotulo: string) => rotulo.trim().replace(/^Opção\s+(?=\S)/i, '');

/** "opção A" ou "opção Principal", para o meio de uma frase ("Total da opção A", "Mais ações da opção A"). */
export const opcaoNaFrase = (rotulo: string) => `opção ${ehRotuloPadrao(rotulo) ? rotulo.trim() : nomeCurtoDaOpcao(rotulo)}`;

/** "Total da opção A" para o rótulo padrão; "Total · Opção Principal" para o personalizado (aluno, PDF e lista de compras). */
export const totalDaOpcao = (rotulo: string) => (ehRotuloPadrao(rotulo) ? `Total da opção ${rotulo.trim()}`.trim() : `Total · ${rotulo.trim()}`);

/**
 * Como as frases do total do dia chamam a primeira opção de cada refeição (a que entra na soma), que pode ter rótulo
 * diferente por refeição. Todas padrão (ou vazias, ou nenhuma refeição) = `padrao` com "opção A" ("Soma da opção A de cada
 * refeição"); todas com o mesmo rótulo personalizado = o rótulo como escrito ("Soma · Principal de cada refeição"); mistura
 * (personalizados diferentes, ou personalizado com padrão) = "primeira opção". Refeição sem opção não conta.
 */
export function opcaoDoTotalDoDia(refeicoes: Refeicao[]): { padrao: boolean; nome: string } {
  const rotulos = refeicoes.filter((r) => r.opcoes.length > 0).map((r) => r.opcoes[0].rotulo.trim());
  if (rotulos.every(ehRotuloPadrao)) return { padrao: true, nome: 'opção A' };
  const todasIguais = rotulos.every((r) => r === rotulos[0]);
  return { padrao: false, nome: todasIguais ? rotulos[0] : 'primeira opção' };
}

/** A descrição do "Total do dia" no editor, com as mesmas regras do aluno e do PDF ("Soma só a opção A…", "Soma só · Principal…"). */
export function descricaoDoTotalDoDia(refeicoes: Refeicao[]): string {
  const { padrao, nome } = opcaoDoTotalDoDia(refeicoes);
  return `${padrao ? `Soma só a ${nome}` : `Soma só · ${nome}`} de cada refeição: as outras opções substituem a refeição e não entram no total.`;
}

/**
 * A letra segue a posição (26/11) só nas opções de rótulo padrão: o `rotulo` é gravado no plano e o aluno, o PDF e o
 * "Escolha uma das opções" o leem, então reordenar grava as letras novas. O personalizado se mantém (e a posição 1 segue
 * sendo a do total do dia). Quem já está com a letra certa continua a mesma instância.
 */
export function reletrarOpcoes(opcoes: OpcaoRefeicao[]): OpcaoRefeicao[] {
  return opcoes.map((o, i) => (!ehRotuloPadrao(o.rotulo) || o.rotulo === letraDaPosicao(i) ? o : { ...o, rotulo: letraDaPosicao(i) }));
}

export interface OpcaoMovida {
  /** As opções na ordem nova, já com as letras pela posição (as de rótulo personalizado ficam como estavam). */
  opcoes: OpcaoRefeicao[];
  uid: string;
  /** O rótulo que a opção movida tinha e o que ficou (iguais quando é personalizado). */
  letraAntes: string;
  letraDepois: string;
  /** Posição nova, de 0. */
  para: number;
  /** A primeira mudou (outra opção passou a contar no total do dia): o rótulo que a nova primeira tinha antes. */
  novaPrimeira: string | null;
}

/**
 * Leva a opção `de` para `para` (arrastar a aba ou a linha da comparação, "Mover para a esquerda/direita" e "Tornar Opção
 * A" no ⋯) e reletra pela posição. Nulo quando nada muda. `novaPrimeira` vale também quando a A sai do primeiro lugar.
 */
export function moverOpcao(opcoes: OpcaoRefeicao[], de: number, para: number): OpcaoMovida | null {
  const novas = moverPara(opcoes, de, para);
  if (novas === opcoes) return null;
  const opcoesNovas = reletrarOpcoes(novas);
  const primeira = opcoes.find((o) => o.uid === novas[0].uid);
  return {
    opcoes: opcoesNovas,
    uid: opcoes[de].uid,
    letraAntes: opcoes[de].rotulo,
    letraDepois: opcoesNovas[para].rotulo,
    para,
    novaPrimeira: novas[0].uid === opcoes[0].uid ? null : primeira?.rotulo ?? null,
  };
}

/** O aviso (com Desfazer) quando outra opção passa a ser a primeira. */
export const avisoDaNovaOpcaoA = (rotuloAntes: string) => (ehRotuloPadrao(rotuloAntes)
  ? `Opção ${rotuloAntes.trim()} agora é a Opção A e conta no total do dia.`
  : `${nomeCurtoDaOpcao(rotuloAntes)} agora conta no total do dia.`);

/** O que o leitor de tela ouve depois de mover pelo ⋯ (a região viva): a posição nova e, no padrão, a letra que ela dá. */
export function anuncioDaOpcaoMovida(m: Pick<OpcaoMovida, 'letraAntes' | 'letraDepois' | 'para'>): string {
  const posicao = `movida para a posição ${m.para + 1}`;
  if (!ehRotuloPadrao(m.letraAntes)) return `${nomeCurtoDaOpcao(m.letraAntes)} ${posicao}.`;
  return `Opção ${m.letraAntes.trim()} ${posicao}${m.letraAntes === m.letraDepois ? '' : `: agora é a Opção ${m.letraDepois}`}.`;
}

/**
 * O Desfazer da ordem: volta as opções de agora à ordem e às letras de antes, pelo uid, sem tocar nos itens (o que foi
 * digitado depois de mover fica). A opção criada depois vai para o fim; a excluída depois não volta.
 */
export function restaurarOrdemDasOpcoes(atuais: OpcaoRefeicao[], antes: readonly Pick<OpcaoRefeicao, 'uid' | 'rotulo'>[]): OpcaoRefeicao[] {
  const porUid = new Map(atuais.map((o) => [o.uid, o]));
  const voltam = antes.flatMap(({ uid, rotulo }) => {
    const o = porUid.get(uid);
    return o ? [o.rotulo === rotulo ? o : { ...o, rotulo }] : [];
  });
  const novas = atuais.filter((o) => !antes.some((a) => a.uid === o.uid));
  return [...voltam, ...novas];
}

export function novaRefeicao(nome = ''): Refeicao {
  return { uid: novoUid(), nome, horario: null, observacao: null, opcoes: [novaOpcao([])], modoDePreparo: null };
}

/**
 * Nome de refeição vazio (ou só espaços) vira "Refeição N", com N = posição + 1 (o mesmo texto de `tituloDaRefeicao`), para
 * a publicação não recusar "Refeição sem nome". Devolve o próprio conteúdo quando todos os nomes já existem.
 */
export function comNomesPadrao(conteudo: ConteudoDieta): ConteudoDieta {
  const comNomes = (refeicoes: Refeicao[]) => (refeicoes.every((r) => r.nome.trim() !== '')
    ? refeicoes
    : refeicoes.map((r, i) => (r.nome.trim() !== '' ? r : { ...r, nome: `Refeição ${i + 1}` })));
  const refeicoes = comNomes(conteudo.refeicoes);
  const variacoes = conteudo.variacoes.map((v) => {
    const r = comNomes(v.refeicoes);
    return r === v.refeicoes ? v : { ...v, refeicoes: r };
  });
  if (refeicoes === conteudo.refeicoes && variacoes.every((v, i) => v === conteudo.variacoes[i])) return conteudo;
  return { ...conteudo, refeicoes, variacoes };
}

/**
 * Alimento arrastado (ou movido pelo ⋯) para outra refeição: sai da opção em que está e entra no fim da primeira opção (a
 * que conta no total do dia) da outra, como está: mesmo uid, valores e substitutos, sem recalcular. Mesma refeição, alimento
 * ou destino que não existe: a mesma lista.
 */
export function moverAlimentoParaRefeicao(refeicoes: Refeicao[], itemUid: string, paraUid: string): Refeicao[] {
  const de = refeicoes.find((r) => r.opcoes.some((o) => o.itens.some((i) => i.uid === itemUid)));
  const item = de?.opcoes.flatMap((o) => o.itens).find((i) => i.uid === itemUid);
  if (!de || !item || de.uid === paraUid || !refeicoes.some((r) => r.uid === paraUid && r.opcoes.length > 0)) return refeicoes;
  return refeicoes.map((r) => {
    if (r === de) return { ...r, opcoes: r.opcoes.map((o) => (o.itens.includes(item) ? { ...o, itens: o.itens.filter((i) => i !== item) } : o)) };
    if (r.uid === paraUid) return { ...r, opcoes: r.opcoes.map((o, i) => (i === 0 ? { ...o, itens: [...o.itens, item] } : o)) };
    return r;
  });
}

export function novoItem(alimento?: Alimento): ItemDieta {
  if (!alimento) {
    return {
      uid: novoUid(),
      alimentoId: null,
      nome: '',
      quantidade: null,
      unidade: 'g',
      kcal: null,
      proteina: null,
      carboidrato: null,
      gordura: null,
      fibra: null,
      manual: true,
    };
  }
  const convertido = recalcularItem(
    {
      uid: novoUid(),
      alimentoId: alimento.id || null,
      nome: alimento.nome,
      quantidade: alimento.baseQuantidade,
      unidade: alimento.baseUnidade ?? 'g',
      ...(!alimento.id && alimento.grupo ? { grupo: alimento.grupo } : {}),
      kcal: null,
      proteina: null,
      carboidrato: null,
      gordura: null,
      fibra: null,
      manual: false,
    },
    alimento,
  );
  if (!alimento.id && alimento.baseUnidade === 'un' && alimento.gramasPorUnidade) {
    return { ...convertido, manual: true, quantidade: alimento.gramasPorUnidade, unidade: 'g', medidaCaseira: 'unidade', medidaCaseiraQtd: 1 };
  }
  return { ...convertido, manual: !alimento.id };
}

/** Lista de objetos do JSON de fora: ausente, nulo ou não-lista vira `[]`; elemento que não é objeto some (offline não quebra). */
function objetosDe<T>(v: unknown): T[] {
  return Array.isArray(v) ? v.filter((x): x is T => !!x && typeof x === 'object') : [];
}

function normalizarRefeicoes(refeicoes: unknown): Refeicao[] {
  return objetosDe<Partial<Refeicao>>(refeicoes).map((r) => ({
    uid: r.uid ?? novoUid(),
    nome: r.nome ?? '',
    horario: r.horario ?? null,
    observacao: r.observacao ?? null,
    modoDePreparo: r.modoDePreparo ?? null,
    opcoes: (r.opcoes ?? []).map((o) => ({
      uid: o.uid ?? novoUid(),
      rotulo: o.rotulo ?? '',
      // Rascunho salvo antes da conta (item manual com P, C e G e kcal vazia) abre já com a kcal dos macros.
      itens: (o.itens ?? []).map((i) => comKcalDosMacros(null, {
        uid: i.uid ?? novoUid(),
        alimentoId: i.alimentoId ?? null,
        nome: i.nome ?? '',
        quantidade: i.quantidade ?? null,
        unidade: i.unidade ?? 'g',
        kcal: i.kcal ?? null,
        proteina: i.proteina ?? null,
        carboidrato: i.carboidrato ?? null,
        gordura: i.gordura ?? null,
        fibra: i.fibra ?? null,
        manual: i.manual ?? i.alimentoId == null,
        fatorCorrecao: i.fatorCorrecao ?? null,
        fatorCoccao: i.fatorCoccao ?? null,
        grupo: i.grupo ?? null,
        // Ausente (versão publicada antes do campo) é nula, como na API.
        observacao: i.observacao ?? null,
        // Lote 3A: sem estes, o editor perderia medida e substitutos no próximo salvar.
        medidaCaseira: i.medidaCaseira ?? null,
        medidaCaseiraQtd: i.medidaCaseiraQtd ?? null,
        substitutos: objetosDe<Partial<SubstitutoDieta>>(i.substitutos).map((s) => ({
          alimentoId: s.alimentoId ?? null, nome: s.nome ?? '', quantidade: s.quantidade ?? null, unidade: s.unidade ?? 'g', kcal: s.kcal ?? null,
          proteina: s.proteina ?? null, carboidrato: s.carboidrato ?? null, gordura: s.gordura ?? null,
        })),
        nomeBiblioteca: i.nomeBiblioteca ?? null,
      })),
    })),
  }));
}

/** Dias da variação: só inteiros de 1 a 7, sem repetir, em ordem (dia fora da faixa some; o publicar do servidor cobra a cobertura). */
function normalizarDias(dias: unknown): number[] {
  if (!Array.isArray(dias)) return [];
  return [...new Set(dias.filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b);
}

function normalizarVariacoes(variacoes: unknown): VariacaoDaDieta[] {
  return objetosDe<Partial<VariacaoDaDieta>>(variacoes).map((v) => ({
    uid: v.uid ?? novoUid(),
    rotulo: v.rotulo ?? '',
    dias: normalizarDias(v.dias),
    refeicoes: normalizarRefeicoes(v.refeicoes),
  }));
}

export function normalizarDieta(conteudo: unknown): ConteudoDieta {
  const c = (conteudo ?? {}) as Partial<ConteudoDieta>;
  return {
    objetivo: c.objetivo ?? null,
    dataInicio: c.dataInicio ?? null,
    profissional: c.profissional ?? null,
    refeicoes: normalizarRefeicoes(c.refeicoes),
    variacoes: normalizarVariacoes(c.variacoes),
    ...(c.exibicaoValores ? { exibicaoValores: c.exibicaoValores } : {}),
    orientacoes: (c.orientacoes ?? []).map((o) => ({ titulo: o.titulo ?? '', texto: o.texto ?? '' })),
    observacoes: c.observacoes ?? null,
    aguaLitros: c.aguaLitros ?? null,
    suplementacao: (c.suplementacao ?? []).map((s) => ({
      uid: s.uid ?? novoUid(),
      nome: s.nome ?? '',
      dose: s.dose ?? '',
      horario: s.horario ?? '',
      observacao: s.observacao ?? '',
      link: s.link ?? null,
      cupom: s.cupom ?? null,
      ...(s.alimentoId ? { alimentoId: s.alimentoId } : {}),
    })),
    // Nulo é "sem acesso" (a API não manda): continua nulo, para o editor não criar uma lista que apagaria a real.
    ergogenicos: c.ergogenicos
      ? c.ergogenicos.map((e) => ({
          uid: e.uid ?? novoUid(),
          nome: e.nome ?? '',
          principioAtivo: e.principioAtivo ?? '',
          concentracao: e.concentracao ?? '',
          dose: e.dose ?? '',
          horario: e.horario ?? '',
          observacao: e.observacao ?? '',
          prescricao: e.prescricao ?? '',
        }))
      : null,
  };
}

/** Cópia das refeições com uid novo em cada refeição, opção e item (copiar nunca repete identificador). */
export function comUidsNovos(refeicoes: Refeicao[]): Refeicao[] {
  return refeicoes.map((r) => ({
    ...r,
    uid: novoUid(),
    opcoes: r.opcoes.map((o) => ({ ...o, uid: novoUid(), itens: o.itens.map((i) => ({ ...i, uid: novoUid() })) })),
  }));
}

/**
 * Receita de dieta: troca as refeições **e** as variações pelas da receita (uids novos); o resto do plano fica. Trocar só
 * a raiz deixaria raiz e variações juntas, estado que o servidor recusa.
 */
export function aplicarReceitaDeDieta(atual: ConteudoDieta, receita: unknown): ConteudoDieta {
  const daReceita = normalizarDieta(receita);
  return {
    ...atual,
    refeicoes: comUidsNovos(daReceita.refeicoes),
    variacoes: daReceita.variacoes.map((v) => ({ ...v, uid: novoUid(), refeicoes: comUidsNovos(v.refeicoes) })),
  };
}

/** Limite do modo de preparo da refeição (o mesmo de `ConteudoDieta.MODO_DE_PREPARO_MAXIMO` no servidor). */
export const MODO_DE_PREPARO_MAXIMO = 2000;

/** Vazio é válido (não aparece); preenchido, até {@link MODO_DE_PREPARO_MAXIMO} caracteres, como o `ValidadorDieta`. */
export function modoDePreparoValido(texto: string | null | undefined): boolean {
  return (texto ?? '').length <= MODO_DE_PREPARO_MAXIMO;
}

/** Texto do modo de preparo para mostrar, ou `null` quando só há espaços (nada aparece). Quebras de linha ficam. */
export function modoDePreparoParaMostrar(texto: string | null | undefined): string | null {
  return texto && texto.trim() ? texto : null;
}

/**
 * Limite da observação do alimento (`ConteudoDieta.Item.observacao` na API, contado depois de aparar). É a observação do
 * ITEM, não a da refeição (`observacaoEPreparo`): só se mostra ao aluno, nada é calculado com ela.
 */
export const OBSERVACAO_DO_ITEM_MAXIMO = 300;

export const observacaoDoItemValida = (texto: string | null | undefined): boolean => (texto ?? '').trim().length <= OBSERVACAO_DO_ITEM_MAXIMO;

/** Mensagem do campo "Observação (opcional)" do alimento; `null` quando cabe no limite (ou está vazia). */
export function erroDaObservacaoDoItem(texto: string | null | undefined): string | null {
  return observacaoDoItemValida(texto) ? null : `Passou do limite: use até ${OBSERVACAO_DO_ITEM_MAXIMO} caracteres.`;
}

/** Como a API grava: aparada, e vazia (ou só espaços) vira nula. Serve também para decidir se a observação aparece. */
export function normalizarObservacaoDoItem(texto: string | null | undefined): string | null {
  const t = (texto ?? '').trim();
  return t ? t : null;
}

/** Faixa da água por dia aceita pelo servidor (`ValidadorDieta`): de 0,1 a 20 L, até duas casas (o passo é de 0,25 L, 22/12). */
export const AGUA_MINIMA = 0.1;
export const AGUA_MAXIMA = 20;
export const PASSO_DA_AGUA = 0.25;
export const ERRO_DA_AGUA = 'De 0,1 a 20 L, com até duas casas decimais.';

/** Água vazia é válida (não aparece); preenchida, fica na faixa e com até duas casas decimais. */
export function aguaValida(litros: number | null): boolean {
  if (litros == null) return true;
  return litros >= AGUA_MINIMA && litros <= AGUA_MAXIMA && Math.abs(Math.round(litros * 100) - litros * 100) < 1e-9;
}

/** O − e o + do campo da água: um passo de 0,25 L, sempre dentro da faixa; do vazio, o + começa em 0,25 e o − não faz nada. */
export function passoDaAgua(litros: number | null, passo: 1 | -1): number | null {
  if (litros === null) return passo > 0 ? PASSO_DA_AGUA : null;
  return Math.round(Math.min(AGUA_MAXIMA, Math.max(AGUA_MINIMA, litros + passo * PASSO_DA_AGUA)) * 100) / 100;
}

/** "3,5 L por dia" (o número que o treinador escreveu); sem água, `null` e nada aparece. */
export function textoDaAgua(litros: number | null | undefined): string | null {
  if (litros == null) return null;
  return `${numeroParaTela(litros)} L por dia`;
}

/**
 * O item fica fora de alguma soma do total (falta kcal, proteína, carboidrato ou gordura): a regra única da marca "sem
 * valor" na linha do editor, do chip da refeição e do aviso do Total do dia (14/12). Só a fibra faltando não conta.
 */
export const itemSemValor = (item: Pick<ItemDieta, Macro> & Partial<Pick<ItemDieta, 'fibra'>>): boolean => MACROS.some((m) => item[m] === null || item[m] === undefined);

/** Tem kcal e os três macros, mas não a fibra: a linha não marca, só a célula da fibra explica (quase todo alimento vem assim). */
export const soFaltaFibra = (item: Pick<ItemDieta, Macro | 'fibra'>): boolean => !itemSemValor(item) && (item.fibra === null || item.fibra === undefined);

/** Item da opção A que deixa o total do dia incompleto (algum valor vazio): onde ele está, para o editor levar até lá. */
export interface ItemSemValor {
  refeicaoUid: string;
  itemUid: string;
  nome: string;
  /** "Lanche da manhã"; sem nome, "Refeição N" (o mesmo texto do cartão). */
  refeicao: string;
  /** "opção A" quando a refeição tem mais de uma opção (o aviso distingue "Almoço · opção A"); senão `null`. */
  opcao: string | null;
}

/**
 * Itens que fazem o "Total do dia" ficar parcial: só a opção A de cada refeição entra no total (`totalDoDia`), então só
 * ela é conferida. O editor lista cada um ("Frutas · Lanche da manhã") e leva até ele.
 */
export function itensSemValorNoTotal(fonte: Refeicao[] | ConteudoDieta): ItemSemValor[] {
  const refeicoes = Array.isArray(fonte) ? fonte : fonte.refeicoes;
  return refeicoes.flatMap((r, ri) => (r.opcoes[0]?.itens ?? [])
    .filter(itemSemValor)
    .map((i) => ({ refeicaoUid: r.uid, itemUid: i.uid, nome: i.nome, refeicao: r.nome.trim() || `Refeição ${ri + 1}`,
      opcao: r.opcoes.length > 1 ? opcaoNaFrase(r.opcoes[0].rotulo) : null })));
}

/** Quantos links o aviso do Total do dia mostra; o resto vira "e mais N". */
export const LINKS_DO_AVISO = 5;

/**
 * Os links do aviso, refeição primeiro (15/12: é ela que distingue dois "Legumes…"): `onde` = "Almoço" ou "Almoço · opção A",
 * `alimento` (sem nome, "Item sem nome") e `texto` = "Almoço · Legumes" para a dica e o leitor; e quantos ficaram de fora.
 */
export function linksDoAviso(itens: ItemSemValor[], maximo = LINKS_DO_AVISO): { links: (ItemSemValor & { onde: string; alimento: string; texto: string })[]; mais: number } {
  const links = itens.slice(0, maximo).map((i) => {
    const onde = i.opcao ? `${i.refeicao} · ${i.opcao}` : i.refeicao;
    const alimento = i.nome.trim() || 'Item sem nome';
    return { ...i, onde, alimento, texto: `${onde} · ${alimento}` };
  });
  return { links, mais: Math.max(0, itens.length - maximo) };
}

/** O chip da refeição: "parcial · 1 item sem valor"; sem nenhum valor somado (só itens sem valor), "2 itens sem valor". */
export function textoDoChipSemValor(n: number, parcial: boolean): string {
  const itens = `${n} ${n === 1 ? 'item' : 'itens'} sem valor`;
  return parcial ? `parcial · ${itens}` : itens;
}

/** "Proteína 180,2 g"; sem valor, só "Proteína —" (valor ausente não leva unidade). */
export function textoDoMacro(rotulo: string, valor: number | null, unidade: string, casas = 1): string {
  return valor === null ? `${rotulo} —` : `${rotulo} ${numeroParaTela(valor, casas)} ${unidade}`;
}

/** "1 item sem valor nutricional completo" / "3 itens …". */
export function textoItensSemValor(n: number): string {
  return `${n} ${n === 1 ? 'item' : 'itens'} da opção A sem kcal, proteína, carboidrato ou gordura`;
}

/**
 * "Escolha uma das opções: A ou B." / "…: A, B ou C." para o aluno ver que são alternativas, não itens somados.
 * Uma opção só não pede escolha (`null`). Nunca fala em "equivalente": o sistema não compara as opções.
 */
export function textoEscolhaDasOpcoes(rotulos: string[]): string | null {
  const nomes = rotulos.map((r, i) => (ehRotuloPadrao(r) ? r.trim() || String(i + 1) : nomeCurtoDaOpcao(r)));
  if (nomes.length < 2) return null;
  const lista = `${nomes.slice(0, -1).join(', ')} ou ${nomes[nomes.length - 1]}`;
  return `Escolha uma das opções: ${lista}.`;
}

/**
 * A faixa "dieta do plano anterior": só com a pasta dela concluída e já não sendo a atual. Dieta em outra pasta ainda aberta é a
 * dieta em uso (30/12); cópia salva no aparelho antes dos campos não avisa.
 */
export const dietaDoPlanoAnterior = (d: { pastaAtual?: boolean; pastaConcluidaEm?: string | null } | null | undefined): boolean =>
  d?.pastaAtual === false && !!d.pastaConcluidaEm;
