import type { Carga, Esforco, RegraDeProgressao, TecnicaDeGrupo } from '../api/tipos';
import { grupoEmSequencia, MINIMO_POR_GRUPO } from './combinacoes';
import { numeroParaTela } from './formatos';
import { faixaPreenchida, textoDaCargaPadrao, textoDoEsforcoPadrao } from './metodologia';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { FAIXA_ACIMA_DA_ANTERIOR, textoDaFaixa } from './percentuais';

/**
 * Textos e arranjo das listas da metodologia (leitura e editor do modelo, 21/12; plano `docs/planos/metodologia-leitura-21-12.md`).
 * Só leitura do que o modelo já tem: nada é gravado nem validado aqui. As faixas saem com "a" ("10 a 15 reps", "5% a 10%"),
 * como no pedido do Gustavo.
 */

export type ParteDoChip = 'repeticoes' | 'carga' | 'esforco';
export interface ChipDoTipo { parte: ParteDoChip; texto: string }

type PrescricaoPadrao = {
  repeticoes: { min: number | null; max: number | null } | null;
  cargaPadrao: Carga | null;
  esforcoPadrao: Esforco | null;
};

/** "Acima da anterior" curto, para caber num chip: "5% a 10% acima", "+2,5 kg acima"; sem faixa, a regra automática em dois. */
function chipsDoAcima(c: Carga): string[] {
  if (c.kgMin != null) {
    const max = c.kgMax == null || c.kgMax === c.kgMin ? '' : ` a ${numeroParaTela(c.kgMax)}`;
    return [`+${numeroParaTela(c.kgMin)}${max} kg acima`];
  }
  if (c.percentualMin != null) return [`${textoDaFaixa(c.percentualMin, c.percentualMax)} acima`];
  const { maquina: m, livre: l } = FAIXA_ACIMA_DA_ANTERIOR;
  return [`máquina ${textoDaFaixa(m.min, m.max)} acima`, `livre ${textoDaFaixa(l.min, l.max)} acima`];
}

/**
 * Os chips da prescrição padrão do tipo, na ordem repetições, carga e esforço ("3 a 6 reps", "carga de trabalho", "1 RIR").
 * Só o que o tipo tem preenchido: campo vazio ou incompleto não vira chip (nunca zero nem "—").
 */
export function chipsDoTipo(t: PrescricaoPadrao, nomeDaWs: string | null | undefined): ChipDoTipo[] {
  const reps = faixaPreenchida(t.repeticoes?.min, t.repeticoes?.max);
  const c = t.cargaPadrao;
  const cargas = !c || c.modo === 'NENHUMA' ? [] : c.modo === 'ACIMA_DA_ANTERIOR' ? chipsDoAcima(c) : [textoDaCargaPadrao(c, nomeDaWs)];
  return [
    ...(reps ? [{ parte: 'repeticoes' as const, texto: `${reps} reps` }] : []),
    ...cargas.filter(Boolean).map((texto) => ({ parte: 'carga' as const, texto })),
    ...[textoDoEsforcoPadrao(t.esforcoPadrao)].filter(Boolean).map((texto) => ({ parte: 'esforco' as const, texto })),
  ];
}

const comparavel = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR');

/** O rótulo curto que o texto padrão do sistema põe antes do ":" em cada item ("FEEDER" → "Feeder set", "CLUSTER" → "Muscle Round"). */
const rotuloDoPadrao = (explicacao: string | null | undefined) => /^([^:.]{1,30}):/.exec(explicacao ?? '')?.[1].trim();
const ROTULO_DO_PADRAO = new Map([...CONFIGURACAO_PADRAO.tipos.map((t) => [t.codigo, t.explicacao] as const),
  ...CONFIGURACAO_PADRAO.tecnicas.map((t) => [t.tipo, t.explicacao] as const), ...(CONFIGURACAO_PADRAO.combinacoes ?? []).map((k) => [k.tipo, k.explicacao] as const)]
  .flatMap(([codigo, explicacao]) => { const r = rotuloDoPadrao(explicacao); return r ? [[codigo, comparavel(r)] as const] : []; }));

/**
 * A explicação sem o nome do item repetido no começo ("Feeder set: série de…" vira "Série de…"). Tira o rótulo antes do ":"
 * quando ele é o próprio nome do item ou o rótulo que o texto padrão do sistema usa para o mesmo código ("Muscle Round:" no
 * Cluster, "Feeder set:" no FS), sem diferença de caixa, acento e espaço; outro rótulo ("Atenção:") fica. Só na exibição: o
 * texto gravado não muda.
 */
export function explicacaoSemONome(explicacao: string | null | undefined, nome: string | null | undefined, codigo?: string | null): string {
  const texto = explicacao?.trim() ?? '';
  const rotulo = /^([^:\n]{1,60}):\s*/.exec(texto);
  const igual = (r: string) => (!!nome?.trim() && r === comparavel(nome)) || (!!codigo && r === ROTULO_DO_PADRAO.get(codigo));
  if (!rotulo || !igual(comparavel(rotulo[1]))) return texto;
  const resto = texto.slice(rotulo[0].length);
  return resto.charAt(0).toLocaleUpperCase('pt-BR') + resto.slice(1);
}

/**
 * O tamanho de cada combinação, pelo mínimo do editor de treino (`MINIMO_POR_GRUPO`): "2 exercícios" (superset, pré e
 * pós-exaustão), "3 exercícios" (tri-set), "4+ exercícios" (giant set) e "3+ exercícios · voltas" (circuito).
 */
export function tamanhoDaCombinacao(tipo: TecnicaDeGrupo): string {
  const minimo = MINIMO_POR_GRUPO[tipo];
  const aberto = tipo === 'GIANT_SET' || tipo === 'CIRCUITO';
  const exato = grupoEmSequencia(tipo) || !aberto;
  return `${minimo}${exato ? '' : '+'} exercícios${tipo === 'CIRCUITO' ? ' · voltas' : ''}`;
}

export type ListaDaMetodologia = 'tipos' | 'tecnicas' | 'combinacoes';

/**
 * As três listas em colunas com ordem FIXA por número de colunas (regra de 15/12, 4.10 do `docs/design-e-front.md`): cada
 * cartão com a altura do próprio conteúdo, vão fixo e a diferença só no fim da coluna mais curta; nunca pela altura medida.
 * Com duas, os tipos (itens mais altos, com chips) de um lado e técnicas e combinações do outro.
 */
export function listasPorColuna(colunas: number): ListaDaMetodologia[][] {
  if (colunas >= 3) return [['tipos'], ['tecnicas'], ['combinacoes']];
  if (colunas === 2) return [['tipos'], ['tecnicas', 'combinacoes']];
  return [['tipos', 'tecnicas', 'combinacoes']];
}

export type ParteDoGeral = 'carga' | 'instrucoes' | 'rodape';

/**
 * As partes do cartão "Geral" por coluna, ordem fixa como as listas: 3 colunas iguais (arredondamento e progressão |
 * instruções | rodapé); com 2, as duas curtas juntas e as instruções (o texto longo, que cresce até a base no editor) ao lado,
 * para nenhuma coluna acabar antes da outra; com 1, empilhadas na ordem do pedido.
 */
export function geralPorColuna(colunas: number): ParteDoGeral[][] {
  if (colunas >= 3) return [['carga'], ['instrucoes'], ['rodape']];
  if (colunas === 2) return [['carga', 'rodape'], ['instrucoes']];
  return [['carga', 'instrucoes', 'rodape']];
}

/** O rodapé do PDF na leitura: vazio diz "Sem rodapé" (nunca "—"). */
export function textoDoRodape(rodape: string | null | undefined): string {
  return rodape?.trim() || 'Sem rodapé';
}

/** As regras de progressão automática da série de trabalho, com o nome que o editor e a leitura mostram. */
export const REGRAS_DE_PROGRESSAO: { valor: RegraDeProgressao; rotulo: string }[] = [
  { valor: 'ATINGIR_TOPO', rotulo: 'Atingir o topo da faixa' },
  { valor: 'ULTRAPASSAR_FAIXA', rotulo: 'Ultrapassar a faixa' },
  { valor: 'SUPERAR_VOLUME', rotulo: 'Superar o volume anterior' },
];
