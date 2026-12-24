import type {
  Carga,
  CombinacaoDaMetodologia,
  Configuracao,
  ConteudoTreino,
  Esforco,
  FaixaPercentual,
  FaixaRepeticoes,
  PapelDaSerie,
  Serie,
  Tecnica,
  TecnicaDaMetodologia,
  TecnicaDeGrupo,
  TipoDeSerie,
  TipoDeTecnica,
} from '../api/tipos';
import { numeroParaTela } from './formatos';
import { CONFIGURACAO_PADRAO } from './metodologiaPadrao';
import { textoAcimaDaAnterior, textoDaFaixa } from './percentuais';
import { textoDaCarga } from './unidadeDeCarga';
import { todasAsSessoes } from './semanasDoTreino';

/**
 * Leitura da metodologia para o editor, o aluno e o PDF. A metodologia só preenche padrões no editor (ao criar a série
 * ou trocar o tipo); depois, quem manda são os números gravados na série. Daqui saem os nomes ("% da WS", "Muscle
 * Round") e as explicações que o aluno lê. `Serie.tipo` é o CÓDIGO do tipo: toda busca do tipo da série é por código, e o
 * nome exibido sai de `nomeDoTipo` (que cai no código se o tipo não está na metodologia).
 */

export const PAPEIS: { valor: PapelDaSerie; rotulo: string }[] = [
  { valor: 'AQUECIMENTO', rotulo: 'Aquecimento' },
  { valor: 'PREPARACAO', rotulo: 'Preparação' },
  { valor: 'TRABALHO', rotulo: 'Trabalho' },
  { valor: 'POS_TRABALHO', rotulo: 'Pós-trabalho' },
  { valor: 'OUTRO', rotulo: 'Outro' },
];

export function rotuloDoPapel(papel: PapelDaSerie): string {
  return PAPEIS.find((p) => p.valor === papel)?.rotulo ?? papel;
}

/** "3 a 6" quando os dois números existem; vazio se falta um. */
export function faixaPreenchida(min: number | null | undefined, max: number | null | undefined): string {
  if (min == null || max == null || !Number.isFinite(min) || !Number.isFinite(max)) return '';
  return min === max ? numeroParaTela(min) : `${numeroParaTela(min)} a ${numeroParaTela(max)}`;
}

/** Carga padrão já preenchida. Sem carga e percentual sem mínimo ficam de fora. */
export function textoDaCargaPadrao(c: Carga | null | undefined, nomeDaWs?: string | null): string {
  if (!c || c.modo === 'NENHUMA') return '';
  if (c.modo === 'CARGA_TRABALHO') return 'carga de trabalho';
  // A metodologia fica em kg (`docs/planos/libras.md`).
  if (c.modo === 'CARGA_FIXA') return c.valorKg != null && Number.isFinite(c.valorKg) && c.valorKg > 0 ? textoDaCarga(c.valorKg, 'kg') : '';
  if (c.modo === 'ACIMA_DA_ANTERIOR') return textoAcimaDaAnterior(c);
  const daWs = nomeDaWs ? ` da ${nomeDaWs}` : '';
  const max = c.percentualMax ?? c.percentualMin;
  if (c.percentualMin == null || max == null || !Number.isFinite(c.percentualMin) || !Number.isFinite(max)) return '';
  const faixa = textoDaFaixa(c.percentualMin, max);
  if (c.modo === 'PERCENTUAL_WS') return `${faixa}${daWs}`;
  return '';
}

/** Esforço padrão já preenchido. Vazio sem RIR e sem RPE. */
export function textoDoEsforcoPadrao(e: Esforco | null | undefined): string {
  if (e?.rir != null) return e.rir === 0 ? 'até a falha' : `${e.rir} RIR`;
  return e?.rpe != null ? `RPE ${numeroParaTela(e.rpe)}` : '';
}

/**
 * Linha do cartão fechado: papel e só o que o tipo já tem (repetições, carga, esforço).
 * Campo vazio não vira zero nem "—".
 */
export function resumoDoTipo(
  tipo: {
    papel: PapelDaSerie;
    repeticoes: { min: number | null; max: number | null } | null;
    cargaPadrao: Carga | null;
    esforcoPadrao: Esforco | null;
  },
  nomeDaWs?: string | null,
): string {
  const reps = faixaPreenchida(tipo.repeticoes?.min, tipo.repeticoes?.max);
  return [
    rotuloDoPapel(tipo.papel),
    reps ? `${reps} reps` : '',
    textoDaCargaPadrao(tipo.cargaPadrao, nomeDaWs),
    textoDoEsforcoPadrao(tipo.esforcoPadrao),
  ].filter(Boolean).join(' · ');
}

/** As seis técnicas com campos próprios, na ordem da API (`ConteudoTreino.ESTRUTURADAS`). */
export const TECNICAS_ESTRUTURADAS: readonly TipoDeTecnica[] = ['REST_PAUSE', 'CLUSTER', 'DROP_SET', 'MYO_REPS', 'PARTIAL_REPS', 'FORCED_REPS'];

/** As onze técnicas descritivas: não têm campo próprio (`ConteudoTreino.DESCRITIVAS`). */
export const TECNICAS_DESCRITIVAS: readonly TipoDeTecnica[] = [
  'NEGATIVA',
  'SUPER_SLOW',
  'VINTE_E_UM',
  'EMOM',
  'PIRAMIDE_CRESCENTE',
  'PIRAMIDE_DECRESCENTE',
  'PIRAMIDE_TRUNCADA',
  'DUPLA_PROGRESSAO',
  'GVT',
  'FST7',
  'ESPECIALIZACAO',
];

/** As dezessete técnicas do catálogo, na ordem da API (`ConteudoTreino.TECNICAS`). */
export const TIPOS_DE_TECNICA: readonly TipoDeTecnica[] = [...TECNICAS_ESTRUTURADAS, ...TECNICAS_DESCRITIVAS];

/** Técnica descritiva: a explicação basta; padrão e campos de outra técnica são ignorados. */
export function tecnicaDescritiva(tipo: string | null | undefined): boolean {
  return !!tipo && (TECNICAS_DESCRITIVAS as readonly string[]).includes(tipo);
}

/** Nome fixo de cada técnica: vale onde não há metodologia à mão (`nomeDaTecnica`). */
export const NOME_FIXO_DA_TECNICA: Record<TipoDeTecnica, string> = {
  REST_PAUSE: 'Rest pause',
  CLUSTER: 'Cluster',
  DROP_SET: 'Drop-set',
  MYO_REPS: 'Myo-reps',
  PARTIAL_REPS: 'Partial reps',
  FORCED_REPS: 'Forced reps',
  NEGATIVA: 'Negativa',
  SUPER_SLOW: 'Super-slow',
  VINTE_E_UM: '21s',
  EMOM: 'EMOM',
  PIRAMIDE_CRESCENTE: 'Pirâmide crescente',
  PIRAMIDE_DECRESCENTE: 'Pirâmide decrescente',
  PIRAMIDE_TRUNCADA: 'Pirâmide truncada',
  DUPLA_PROGRESSAO: 'Dupla progressão',
  GVT: 'GVT (10×10)',
  FST7: 'FST-7',
  ESPECIALIZACAO: 'Especialização',
};

/** As sete técnicas de grupo de exercícios, na ordem da API (`ConteudoTreino.TECNICAS_DE_GRUPO`). */
export const TIPOS_DE_GRUPO: readonly TecnicaDeGrupo[] = ['SUPERSET', 'AGONISTA_ANTAGONISTA', 'TRI_SET', 'GIANT_SET', 'CIRCUITO', 'PRE_EXAUSTAO', 'POS_EXAUSTAO'];

/** Nome fixo de cada combinação de exercícios: vale onde não há metodologia à mão (`nomeDaCombinacao`). */
export const NOME_FIXO_DA_COMBINACAO: Record<TecnicaDeGrupo, string> = {
  SUPERSET: 'Superset',
  AGONISTA_ANTAGONISTA: 'Agonista-antagonista',
  TRI_SET: 'Tri-set',
  GIANT_SET: 'Giant set',
  CIRCUITO: 'Circuito',
  PRE_EXAUSTAO: 'Pré-exaustão',
  POS_EXAUSTAO: 'Pós-exaustão',
};

/** Região das repetições parciais, para o seletor. */
export const REGIOES_DAS_PARCIAIS: { valor: 'ALONGADA' | 'ENCURTADA' | 'LIVRE'; rotulo: string }[] = [
  { valor: 'ALONGADA', rotulo: 'Alongada' },
  { valor: 'ENCURTADA', rotulo: 'Encurtada' },
  { valor: 'LIVRE', rotulo: 'Livre' },
];

/** Cópia da carga, para a série não compartilhar o objeto com a metodologia. */
export function copiarCarga(c: Carga | null | undefined): Carga | null {
  return c ? { ...c } : null;
}

/** Cópia do esforço (vazio vira `null`: o servidor trata esforço sem RIR nem RPE como ausente). */
export function copiarEsforco(e: Esforco | null | undefined): Esforco | null {
  return e && (e.rir != null || e.rpe != null) ? { ...e } : null;
}

/**
 * Nome do primeiro tipo de trabalho: dá nome ao "% da WS" (é só um RÓTULO de exibição, nunca se compara com
 * `Serie.tipo`, que é código). `null` sem metodologia ou sem tipo de trabalho.
 */
export function tipoTrabalho(config: Pick<Partial<Configuracao>, 'tipos'> | null | undefined): string | null {
  const t = config?.tipos?.find((x) => x.papel === 'TRABALHO');
  return t?.nome.trim() || null;
}

/**
 * O que a execução do aluno lê da configuração do treino: a metodologia copiada na versão (senão a padrão) e o nome da série
 * de trabalho dela; `base` (o `configuracao` do pacote) é só a reserva do arredondamento e do nome.
 */
export function configDoTreino(conteudo: Pick<ConteudoTreino, 'metodologia'>, base: { arredondamentoKg: number; tipoTrabalho: string }) {
  const metodologia = conteudo.metodologia?.configuracao ?? CONFIGURACAO_PADRAO;
  return { ...base, tipoTrabalho: tipoTrabalho(metodologia) ?? base.tipoTrabalho, metodologia };
}

/** Código do primeiro tipo de trabalho (o que a série de trabalho grava em `tipo`), como `codigoTrabalho()` da API. */
export function codigoTrabalho(config: Configuracao | null | undefined): string | null {
  const t = config?.tipos?.find((x) => x.papel === 'TRABALHO' && x.codigo);
  return t?.codigo.trim() || null;
}

/** Nome da série de trabalho para os textos ("% da WS"); sem ele, "série de trabalho". */
export function nomeDaSerieDeTrabalho(config: Configuracao | null | undefined): string {
  return tipoTrabalho(config) ?? 'série de trabalho';
}

/** O tipo da metodologia com esse código (sem espaços nas pontas, como `ConfiguracaoConsultoria.tipoPorCodigo`). */
export function tipoPorCodigo(config: Configuracao | null | undefined, codigo: string | null | undefined): TipoDeSerie | null {
  if (!config || codigo == null) return null;
  const alvo = codigo.trim();
  return config.tipos?.find((t) => t.codigo?.trim() === alvo) ?? null;
}

/**
 * Nome exibido do tipo da série. Nunca mostra o código cru quando o tipo existe na metodologia; tipo fora dela cai no
 * código (como a API no histórico); sem tipo (cardio), vazio.
 */
export function nomeDoTipo(config: Configuracao | null | undefined, codigo: string | null | undefined): string {
  if (codigo == null || !codigo.trim()) return '';
  return tipoPorCodigo(config, codigo)?.nome.trim() || codigo.trim();
}

export function papelDe(config: Configuracao | null | undefined, codigo: string | null | undefined): PapelDaSerie | null {
  return tipoPorCodigo(config, codigo)?.papel ?? null;
}

/**
 * O campo de RPE aparece na série? Não nas de papel AQUECIMENTO e PREPARACAO (o esforço dessas séries é RIR ou nada), a
 * menos que o RPE já esteja gravado nela: então continua visível e editável. Só de apresentação: a API aceita RPE em
 * qualquer série. Tipo fora da metodologia (sem papel) mostra, como antes.
 */
export function mostraRpe(config: Configuracao | null | undefined, codigo: string | null | undefined, esforco?: Esforco | null): boolean {
  return mostraRpeNoPapel(papelDe(config, codigo), esforco);
}

/**
 * A mesma regra pelo papel, para o esforço padrão do tipo na metodologia (o tipo em edição ainda não está na `config`):
 * sem ela, o padrão faria a série nova de aquecimento nascer com RPE e o editor de séries passaria a mostrá-lo.
 */
export function mostraRpeNoPapel(papel: PapelDaSerie | null | undefined, esforco?: Esforco | null): boolean {
  if (esforco?.rpe != null) return true;
  return papel !== 'AQUECIMENTO' && papel !== 'PREPARACAO';
}

/** A técnica está na metodologia desta consultoria (pelo tipo, mesmo que o nome tenha sido trocado). */
export function tecnicaNaMetodologia(config: Configuracao | null | undefined, tipo: TipoDeTecnica): boolean {
  return (config?.tecnicas ?? []).some((t) => t.tipo === tipo);
}

/** Carga com que uma série desse tipo nasce: a padrão do tipo. Cópia. */
export function cargaInicial(tipo: TipoDeSerie | null | undefined): Carga | null {
  return copiarCarga(tipo?.cargaPadrao);
}

/** Esforço com que uma série desse tipo nasce: o padrão do tipo; aquecimento nunca leva. Cópia. */
export function esforcoInicial(tipo: TipoDeSerie | null | undefined): Esforco | null {
  return tipo?.papel === 'AQUECIMENTO' ? null : copiarEsforco(tipo?.esforcoPadrao);
}

/** Faixas da regra de percentuais para `n` séries, se o tipo (de preparação) tiver regra para esse número. */
export function percentuaisDaRegra(tipo: TipoDeSerie | null | undefined, n: number): FaixaPercentual[] | null {
  const regra = tipo?.regraPercentuais?.[String(n)];
  return regra && regra.length === n ? regra : null;
}

/** Faixa de repetições que a metodologia define para o tipo, se houver. */
export function repeticoesDoTipo(tipo: TipoDeSerie | null | undefined): FaixaRepeticoes | null {
  const r = tipo?.repeticoes;
  return r && r.min != null && r.max != null ? { min: r.min, max: r.max } : null;
}

/** Explicação do tipo para o aluno (vazia = nenhuma). */
export function explicacaoDoTipo(config: Configuracao | null | undefined, codigo: string | null | undefined): string | null {
  return tipoPorCodigo(config, codigo)?.explicacao?.trim() || null;
}

export function tecnicaDaMetodologia(config: Configuracao | null | undefined, tipo: TipoDeTecnica): TecnicaDaMetodologia | null {
  return config?.tecnicas?.find((t) => t.tipo === tipo) ?? null;
}

/** Nome exibido da técnica ("Muscle Round" para o cluster, se a metodologia disser); sem metodologia, o nome fixo. */
export function nomeDaTecnica(config: Configuracao | null | undefined, tipo: TipoDeTecnica): string {
  return tecnicaDaMetodologia(config, tipo)?.nome.trim() || NOME_FIXO_DA_TECNICA[tipo];
}

export function explicacaoDaTecnica(config: Configuracao | null | undefined, tipo: TipoDeTecnica): string | null {
  return tecnicaDaMetodologia(config, tipo)?.explicacao?.trim() || null;
}

/** Padrão da técnica na metodologia (cópia; os campos sem padrão ficam nulos). */
export function padraoDaTecnica(config: Configuracao | null | undefined, tipo: TipoDeTecnica): Tecnica | null {
  const p = tecnicaDaMetodologia(config, tipo)?.padrao;
  return p ? { ...p, tipo, blocos: p.blocos ? [...p.blocos] : null } : null;
}

export function combinacaoDaMetodologia(config: Configuracao | null | undefined, tipo: TecnicaDeGrupo): CombinacaoDaMetodologia | null {
  return config?.combinacoes?.find((c) => c.tipo === tipo) ?? null;
}

/** Nome exibido da combinação de exercícios ("Super-série" se a metodologia disser); sem metodologia, o nome fixo. */
export function nomeDaCombinacao(config: Configuracao | null | undefined, tipo: TecnicaDeGrupo): string {
  return combinacaoDaMetodologia(config, tipo)?.nome.trim() || NOME_FIXO_DA_COMBINACAO[tipo];
}

export function explicacaoDaCombinacao(config: Configuracao | null | undefined, tipo: TecnicaDeGrupo): string | null {
  return combinacaoDaMetodologia(config, tipo)?.explicacao?.trim() || null;
}

/**
 * O que o treino usa, na ordem em que aparece: os CÓDIGOS dos tipos, as técnicas das séries e as combinações dos grupos
 * (o glossário "Como ler este treino" do PDF). O nome de cada tipo sai de `nomeDoTipo`.
 */
export function tiposETecnicasUsados(conteudo: Pick<ConteudoTreino, 'sessoes'> & Partial<Pick<ConteudoTreino, 'semanas'>>): { tipos: string[]; tecnicas: TipoDeTecnica[]; combinacoes: TecnicaDeGrupo[] } {
  const tipos = new Set<string>();
  const tecnicas = new Set<TipoDeTecnica>();
  const combinacoes = new Set<TecnicaDeGrupo>();
  for (const sessao of todasAsSessoes(conteudo)) {
    for (const exercicio of sessao.exercicios ?? []) {
      for (const serie of exercicio.series ?? []) {
        if (serie.tipo?.trim()) tipos.add(serie.tipo.trim());
        if (serie.tecnica) tecnicas.add(serie.tecnica.tipo);
      }
    }
    const usados = new Set((sessao.exercicios ?? []).map((e) => e.grupoUid).filter((u): u is string => !!u));
    for (const g of sessao.grupos ?? []) if (usados.has(g.uid)) combinacoes.add(g.tecnica);
  }
  return { tipos: [...tipos], tecnicas: [...tecnicas], combinacoes: [...combinacoes] };
}

/**
 * A serie e so um guia (aquecimento/preparacao/feeder que o aluno le e nao registra)? Verdadeiro quando o papel do tipo e
 * AQUECIMENTO ou PREPARACAO, nao e cardio nem leva tecnica (etapas) e o exercicio tem ao menos uma serie que nao seja guia
 * (exercicio so de aquecimento continua com os campos). Anotar a guia e sempre opcional (`preferencias.anotaAquecimento` so
 * decide se os campos aparecem); o `somenteGuia` antigo do tipo e lido e ignorado (23/12).
 */
export function ehSerieSomenteGuia(
  serie: Pick<Serie, 'tipo' | 'cardio' | 'tecnica'>,
  exercicio: { series: readonly Pick<Serie, 'tipo' | 'cardio' | 'tecnica'>[] },
  metodologia: Configuracao | null | undefined,
): boolean {
  const guiaIsolada = (s: Pick<Serie, 'tipo' | 'cardio' | 'tecnica'>): boolean => {
    if (s.cardio || s.tecnica) return false;
    const papel = papelDe(metodologia, s.tipo);
    return papel === 'AQUECIMENTO' || papel === 'PREPARACAO';
  };
  if (!guiaIsolada(serie)) return false;
  return exercicio.series.some((s) => !guiaIsolada(s));
}
