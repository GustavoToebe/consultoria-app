/**
 * Memória de aparelhos e anilhas por lado (passo 2 de `docs/planos/registro-e-acompanhamento-21-12.md`). Regra pura.
 *
 * A montagem vai COPIADA em cada série registrada (ajustes e anilhas daquele dia); a lista de aparelhos, com a última montagem
 * confirmada de cada exercício, fica no repositório local e sincroniza entre os celulares (`aparelhoSincronizado`). A `carga` do registro continua sendo o
 * total em kg (os dois lados; a barra e a máquina ficam fora): por lado é só o que se mostra, nunca o que se grava como carga.
 * Sem anilhas nos dois lados = peso no pino (a carga é a de sempre). Um lado só: não se infere o outro, não há total.
 * Posição da alavanca (`perfil`, `perfis`): saiu das telas em 30/12. O que já foi registrado continua lido, mostrado e no próprio grupo
 * de comparação; série nova não a recebe (`semPosicao`).
 * Espelho de `execucao/RegrasDeMontagem` (Java): os mesmos limites.
 */
import type { EtapaRegistrada } from '../api/tipos';
import { pesoDoInventarioValido } from './cargasPossiveis';
import { mesmoPonto, NOMES_INICIAIS_DA_DIVISAO } from './perfilDeResistencia';
import { normalizarPesos, type PesosDaMaquina } from './pilhaDaMaquina';
import { CARGA_MAXIMA_KG, textoDaCarga, unidadeColada, type UnidadeDeCarga } from './unidadeDeCarga';

export interface AjusteDoAparelho {
  nome: string;
  posicao: number;
  /** Quantas posições o ajuste tem ("4/8"); nulo = não informado. */
  limite: number | null;
}
export interface AnilhaNoSuporte {
  kg: number;
  quantidade: number;
}
export interface SuporteDeAnilhas {
  nome: string;
  anilhas: AnilhaNoSuporte[];
}
export interface PerfilDeResistencia {
  id: string;
  rotulo: string;
}
export interface MontagemDoAparelho {
  aparelhoId: string;
  apelido: string;
  ajustes: AjusteDoAparelho[];
  esquerdo: SuporteDeAnilhas[];
  direito: SuporteDeAnilhas[];
  /** Só em registro antigo: a posição da alavanca daquele dia. */
  perfil?: PerfilDeResistencia | null;
  /** O treinador pediu o peso por ponto e, naquele dia, a máquina não dividia (`dominio/maquinaSemDivisao`). */
  semDivisao?: boolean;
}

export const APELIDO_MAXIMO = 40;
export const NOME_DO_AJUSTE_MAXIMO = 30;
export const AJUSTES_MAXIMO = 6;
export const POSICAO_MAXIMA = 99;
export const SUPORTES_MAXIMO = 6;
export const ANILHAS_POR_SUPORTE_MAXIMO = 12;
export const QUANTIDADE_MAXIMA = 20;
export const PERFIS_MAXIMO = 20;
export const ROTULO_DO_PERFIL_MAXIMO = 20;

const emCentesimos = (kg: number) => Math.round(kg * 100);

/** Soma das anilhas de um lado, em kg; `null` sem anilha nenhuma (lado não informado). */
export function subtotalDoLado(lado: readonly SuporteDeAnilhas[]): number | null {
  const anilhas = lado.flatMap((s) => s.anilhas);
  return anilhas.length ? anilhas.reduce((t, a) => t + emCentesimos(a.kg) * a.quantidade, 0) / 100 : null;
}

export const temAnilhas = (m: MontagemDoAparelho) => m.esquerdo.length > 0 || m.direito.length > 0;

/** Os dois lados somados; `null` enquanto um deles não foi informado. */
export function totalDaMontagem(m: MontagemDoAparelho): number | null {
  const e = subtotalDoLado(m.esquerdo);
  const d = subtotalDoLado(m.direito);
  return e == null || d == null ? null : (emCentesimos(e) + emCentesimos(d)) / 100;
}

const texto = (v: unknown, maximo: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= maximo;
const inteiro = (v: unknown, maximo: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= maximo;
const objeto = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
/** Cada item convertido, ou `null` se a lista (ou um item) não vale. */
function lista<T>(v: unknown, maximo: number, ler: (o: Record<string, unknown>) => T | null): T[] | null {
  if (!Array.isArray(v) || v.length > maximo) return null;
  const itens = v.map((x) => {
    const o = objeto(x);
    return o ? ler(o) : null;
  });
  return itens.some((i) => i === null) ? null : (itens as T[]);
}

const lerAjuste = (o: Record<string, unknown>): AjusteDoAparelho | null => {
  const limite = o.limite ?? null;
  if (!texto(o.nome, NOME_DO_AJUSTE_MAXIMO) || !inteiro(o.posicao, POSICAO_MAXIMA)) return null;
  if (limite !== null && (!inteiro(limite, POSICAO_MAXIMA) || limite < o.posicao)) return null;
  return { nome: o.nome, posicao: o.posicao, limite };
};
const lerAnilha = (o: Record<string, unknown>): AnilhaNoSuporte | null =>
  pesoDoInventarioValido(o.kg) && inteiro(o.quantidade, QUANTIDADE_MAXIMA) && o.quantidade > 0 ? { kg: o.kg, quantidade: o.quantidade } : null;
const lerSuporte = (o: Record<string, unknown>): SuporteDeAnilhas | null => {
  const anilhas = lista(o.anilhas, ANILHAS_POR_SUPORTE_MAXIMO, lerAnilha);
  return texto(o.nome, NOME_DO_AJUSTE_MAXIMO) && anilhas?.length ? { nome: o.nome, anilhas } : null;
};

const lerPerfil = (v: unknown): PerfilDeResistencia | null => {
  const o = objeto(v);
  return o && texto(o.id, 64) && texto(o.rotulo, ROTULO_DO_PERFIL_MAXIMO) ? { id: o.id, rotulo: o.rotulo } : null;
};

/** A montagem lida do aparelho (texto JSON ou objeto) ou do servidor; fora da regra vira `null`, nunca derruba o app. */
export function lerMontagem(qualquer: unknown): MontagemDoAparelho | null {
  let bruto = qualquer;
  if (typeof bruto === 'string') {
    try {
      bruto = JSON.parse(bruto);
    } catch {
      return null;
    }
  }
  const o = objeto(bruto);
  if (!o || !texto(o.aparelhoId, 64) || !texto(o.apelido, APELIDO_MAXIMO)) return null;
  const ajustes = lista(o.ajustes, AJUSTES_MAXIMO, lerAjuste);
  const esquerdo = lista(o.esquerdo, SUPORTES_MAXIMO, lerSuporte);
  const direito = lista(o.direito, SUPORTES_MAXIMO, lerSuporte);
  if (!ajustes || !esquerdo || !direito) return null;
  if ((subtotalDoLado(esquerdo) ?? 0) + (subtotalDoLado(direito) ?? 0) > CARGA_MAXIMA_KG) return null;
  const perfil = lerPerfil(o.perfil);
  if (o.perfil != null && !perfil) return null;
  return { aparelhoId: o.aparelhoId, apelido: o.apelido, ajustes, esquerdo, direito, ...(perfil && { perfil }), ...(o.semDivisao === true && { semDivisao: true }) };
}

/**
 * A montagem que acompanha a série: aparelho e ajustes sempre; as anilhas só enquanto a carga é o total delas. Carga digitada
 * por cima, placas ou carga extra (`semAnilhas`) tiram a distribuição, que o servidor recusaria.
 */
export function montagemDaSerie(
  montagem: MontagemDoAparelho | null | undefined,
  serie: { carga: number | null; semAnilhas?: boolean },
): MontagemDoAparelho | null {
  if (!montagem) return null;
  const total = totalDaMontagem(montagem);
  const fica = !serie.semAnilhas && (total == null || total === serie.carga);
  return fica ? montagem : { ...montagem, esquerdo: [], direito: [] };
}

/** Uma anilha a mais (`delta` 1) ou a menos (-1) no suporte; a que zera sai. */
export function comAnilha(suporte: SuporteDeAnilhas, kg: number, delta: 1 | -1): SuporteDeAnilhas {
  const atual = suporte.anilhas.find((a) => a.kg === kg)?.quantidade ?? 0;
  const quantidade = Math.min(QUANTIDADE_MAXIMA, Math.max(0, atual + delta));
  const resto = suporte.anilhas.filter((a) => a.kg !== kg);
  return { ...suporte, anilhas: (quantidade ? [...resto, { kg, quantidade }] : resto).sort((a, b) => b.kg - a.kg) };
}

export const textoDoAjuste = (a: AjusteDoAparelho) => `${a.nome} ${a.posicao}${a.limite == null ? '' : `/${a.limite}`}`;

export const pesoDoSuporte = (s: SuporteDeAnilhas | undefined): number => (s && subtotalDoLado([s])) ?? 0;

/** O peso de cada suporte de um lado, na unidade da tela: "10 kg em cima · 90 kg no meio"; `null` sem peso nenhum. */
export function textoDosPontos(lado: readonly SuporteDeAnilhas[], unidade: UnidadeDeCarga = 'kg'): string | null {
  const partes = lado.filter((s) => s.anilhas.length).map((s) => `${textoDaCarga(pesoDoSuporte(s), unidade)} ${s.nome.trim().toLocaleLowerCase('pt-BR')}`);
  return unidadeColada(partes.join(' · ')) || null;
}

/** Um suporte só, com o nome que o app deu ("Suporte 1"), não diz nada. */
const semNomes = (lado: readonly SuporteDeAnilhas[]) => lado.every((s) => !s.anilhas.length) || (lado.length === 1 && /^Suporte \d+$/.test(lado[0]!.nome));
const nosPontosIniciais = (lado: readonly SuporteDeAnilhas[]) => lado.every((s) => NOMES_INICIAIS_DA_DIVISAO.some((n) => mesmoPonto(n, s.nome)));

/**
 * "57,5 kg por lado", os dois quando diferem, ou só o informado; `null` sem anilhas. Com mais de um suporte, o peso de cada um pelo
 * nome gravado na série, que é o que valia naquele treino: "Cada lado: 10 kg em cima · 90 kg no meio". Fora do `historico` (série em
 * andamento), só nos três pontos com os nomes iniciais.
 */
export function textoDosLados(m: MontagemDoAparelho, unidade: UnidadeDeCarga = 'kg', historico = false): string | null {
  const e = subtotalDoLado(m.esquerdo);
  const d = subtotalDoLado(m.direito);
  const lados = [m.esquerdo, m.direito];
  if (lados.some((l) => !semNomes(l)) && (historico || lados.every(nosPontosIniciais))) {
    const [de, dd] = lados.map((l) => textoDosPontos(l, unidade));
    if (de && dd) return de === dd ? `Cada lado: ${de}` : `lado esquerdo: ${de}, lado direito: ${dd}`;
    return de ? `só o lado esquerdo: ${de}` : `só o lado direito: ${dd}`;
  }
  if (e != null && d != null) return e === d ? `${textoDaCarga(e, unidade)} por lado` : `esquerdo ${textoDaCarga(e, unidade)}, direito ${textoDaCarga(d, unidade)}`;
  if (e != null) return `só o lado esquerdo: ${textoDaCarga(e, unidade)}`;
  return d != null ? `só o lado direito: ${textoDaCarga(d, unidade)}` : null;
}

/** O texto das montagens em pedaços, com "Cada lado:" (ou o nome do lado) marcado para a tela e o PDF darem destaque. */
export const partesDosLados = (texto: string): { texto: string; destaque: boolean }[] =>
  texto.split(/((?:Cada lado|lado esquerdo|lado direito):)/).filter(Boolean).map((t) => ({ texto: t, destaque: /^(?:Cada lado|lado esquerdo|lado direito):$/.test(t) }));

export const textoDoPerfil = (p: PerfilDeResistencia) => `Perfil ${p.rotulo}`;

export interface ResumoDasAnilhas {
  /** Soma de um lado, em kg; `null` = lado não informado. */
  esquerdo: number | null;
  direito: number | null;
  /** Os dois somados; `null` com um lado só (nada é inferido). O equipamento (barra, carrinho) nunca entra. */
  total: number | null;
  assimetrico: boolean;
  /** "57,5 kg por lado • 115 kg de anilhas", "esquerdo 20 kg, direito 17,5 kg • 37,5 kg de anilhas" ou "só o lado esquerdo: 20 kg". */
  texto: string;
}

/** O total a mostrar junto do botão de salvar e na série; `null` sem anilhas. */
export function resumoDasAnilhas(m: MontagemDoAparelho, unidade: UnidadeDeCarga = 'kg'): ResumoDasAnilhas | null {
  const lados = textoDosLados(m, unidade, true);
  if (lados == null) return null;
  const esquerdo = subtotalDoLado(m.esquerdo);
  const direito = subtotalDoLado(m.direito);
  const total = totalDaMontagem(m);
  return {
    esquerdo, direito, total,
    assimetrico: total != null && esquerdo !== direito,
    texto: unidadeColada(total == null ? lados : `${lados} • ${textoDaCarga(total, unidade)} de anilhas`),
  };
}

/**
 * Começo do id da primeira máquina do exercício (`maquinaNova`): é a "de sempre" do aluno, a mesma de antes de ele
 * anotar qualquer coisa. Está também no `@Formula` de `ExecucaoSerie`.
 */
export const PREFIXO_DA_PRIMEIRA_MAQUINA = 'padrao-';

/**
 * O que se compara com o quê em recordes e histórico: o aparelho e, em registro antigo com a alavanca, a posição (`aparelhoId` ou
 * `aparelhoId|posiçãoId`); sem montagem, ou na primeira máquina sem posição, `undefined` (grupo "sem identificação",
 * que nunca se perde). Espelho do `@Formula` de `ExecucaoSerie` (o `perfilId` que a API devolve é este valor).
 */
export function grupoDaMontagem(montagem: unknown): string | undefined {
  const m = lerMontagem(montagem);
  if (!m) return undefined;
  if (m.perfil) return `${m.aparelhoId}|${m.perfil.id}`;
  return m.aparelhoId.startsWith(PREFIXO_DA_PRIMEIRA_MAQUINA) ? undefined : m.aparelhoId;
}

/** A chave dos recordes: o exercício e o grupo da montagem. Espelho de `RecordesPessoais.chave`. */
export function chaveDoRecorde(exercicioId: string, montagem: unknown): string {
  const grupo = grupoDaMontagem(montagem);
  return grupo ? `${exercicioId}|${grupo}` : exercicioId;
}

export const MAQUINA_SEM_ESSE_AJUSTE = 'Máquina sem esse ajuste';

/** "Inclinado A · Banco 4/8 · Encosto 2/3 · 57,5 kg por lado • 115 kg de anilhas". */
export function textoDaMontagem(m: MontagemDoAparelho, unidade: UnidadeDeCarga = 'kg'): string {
  return [m.apelido, ...m.ajustes.map(textoDoAjuste), m.perfil ? textoDoPerfil(m.perfil) : null, m.semDivisao ? MAQUINA_SEM_ESSE_AJUSTE : null, resumoDasAnilhas(m, unidade)?.texto].filter(Boolean).join(' · ');
}

/**
 * A montagem como ela foi usada: na série com etapas (`etapas` não nula) as anilhas só contam quando alguma etapa feita, sem carga
 * extra, tem o total delas; sem isso ficam só a máquina e os ajustes. Com um lado só não há total para comparar.
 */
export function montagemUsada(montagem: MontagemDoAparelho | null, etapas: unknown): MontagemDoAparelho | null {
  const total = montagem ? totalDaMontagem(montagem) : null;
  if (!montagem || total === null || !Array.isArray(etapas)) return montagem;
  const usa = (etapas as EtapaRegistrada[]).some((e) => e.situacao === 'FEITA' && !e.cargaExtra && e.carga === total);
  return usa ? montagem : { ...montagem, esquerdo: [], direito: [] };
}

/** As montagens de uma lista de séries, sem repetir, para o histórico e o "Ver treino"; `null` sem nenhuma. */
export function montagensDoAparelho(series: readonly { montagem?: unknown; etapas?: unknown }[], unidade: UnidadeDeCarga = 'kg'): string | null {
  const textos = [...new Set(series.map((s) => montagemUsada(lerMontagem(s.montagem), s.etapas)).filter((m) => m != null).map((m) => textoDaMontagem(m, unidade)))];
  return textos.length ? textos.join('; ') : null;
}

// ---- A folha "Carga e ajustes" ----

export interface FormularioDaMontagem {
  apelido: string;
  ajustes: { nome: string; posicao: number | null; limite: number | null }[];
  /** Peso em anilhas dos lados; falso = no pino. */
  comAnilhas: boolean;
  esquerdo: SuporteDeAnilhas[];
  direito: SuporteDeAnilhas[];
  /** A posição da alavanca de um registro antigo: sem campo na folha, só não se perde ao mudar o resto. */
  perfil?: PerfilDeResistencia | null;
}

export const suporteNovo = (lado: readonly SuporteDeAnilhas[]): SuporteDeAnilhas => ({ nome: `Suporte ${lado.length + 1}`, anilhas: [] });
export const copiarLado = (lado: readonly SuporteDeAnilhas[]): SuporteDeAnilhas[] => lado.map((s) => ({ nome: s.nome, anilhas: s.anilhas.map((a) => ({ ...a })) }));

/** As posições do cadastro e, se faltar (outro celular), a da montagem. */
const comPerfil = (perfis: readonly PerfilDeResistencia[], perfil: PerfilDeResistencia | null | undefined) =>
  !perfil || perfis.some((p) => p.id === perfil.id) ? [...perfis] : [...perfis, perfil].slice(-PERFIS_MAXIMO);

/** A folha a partir de uma montagem (ou em branco): cada lado começa com um suporte vazio para receber as anilhas. */
export function formularioDaMontagem(m: MontagemDoAparelho | null, semAnilhas = false): FormularioDaMontagem {
  const lado = (l: readonly SuporteDeAnilhas[]) => (l.length ? copiarLado(l) : [suporteNovo([])]);
  return {
    apelido: m?.apelido ?? '',
    ajustes: m?.ajustes.map((a) => ({ ...a })) ?? [],
    comAnilhas: !semAnilhas && !!m && temAnilhas(m),
    esquerdo: lado(m?.esquerdo ?? []),
    direito: lado(m?.direito ?? []),
    perfil: m?.perfil ?? null,
  };
}

/** Nada do aparelho foi informado: a folha pode gravar só a carga. */
export const semAparelho = (f: FormularioDaMontagem): boolean =>
  !f.comAnilhas && !f.apelido.trim() && f.ajustes.every((a) => !a.nome.trim() && a.posicao == null && a.limite == null);

/**
 * O que a folha grava, ou os erros. Linha de ajuste vazia e suporte sem anilha saem; suporte sem nome ganha "Suporte N"; um
 * lado vazio continua vazio (não se copia do outro).
 */
export function montagemDoFormulario(
  f: FormularioDaMontagem,
  aparelhoId: string,
): { montagem: MontagemDoAparelho | null; erros: { apelido?: string; ajustes?: string; anilhas?: string } } {
  const erros: { apelido?: string; ajustes?: string; anilhas?: string } = {};
  const apelido = f.apelido.trim();
  if (!apelido) erros.apelido = 'Dê um apelido ao aparelho.';
  const ajustes = f.ajustes
    .filter((a) => a.nome.trim() || a.posicao != null || a.limite != null)
    .map((a) => ({ nome: a.nome.trim(), posicao: a.posicao as number, limite: a.limite }));
  if (ajustes.some((a) => !lerAjuste({ ...a }))) {
    erros.ajustes = `Cada ajuste precisa de nome e posição de 0 a ${POSICAO_MAXIMA}; o total, se informado, não pode ser menor que a posição.`;
  }
  const lado = (l: readonly SuporteDeAnilhas[]) =>
    f.comAnilhas ? l.map((s, i) => ({ nome: s.nome.trim() || `Suporte ${i + 1}`, anilhas: s.anilhas })).filter((s) => s.anilhas.length) : [];
  const esquerdo = lado(f.esquerdo);
  const direito = lado(f.direito);
  if (f.comAnilhas && !esquerdo.length && !direito.length) erros.anilhas = 'Adicione as anilhas de pelo menos um lado ou volte ao pino da máquina.';
  else if ((subtotalDoLado(esquerdo) ?? 0) + (subtotalDoLado(direito) ?? 0) > CARGA_MAXIMA_KG) erros.anilhas = `A soma passa de ${CARGA_MAXIMA_KG} kg.`;
  const montagem = Object.keys(erros).length ? null : lerMontagem({ aparelhoId, apelido, ajustes, esquerdo, direito, perfil: f.perfil });
  return { montagem, erros };
}

// ---- A lista de aparelhos do aluno (no aparelho dele) ----

export interface UltimaMontagem {
  montagem: MontagemDoAparelho;
  /** Data do treino (AAAA-MM-DD): é ela que decide a mais recente. */
  data: string;
  /** Instante da confirmação (ISO): desempate no mesmo dia. */
  em: string;
}
export interface Aparelho {
  id: string;
  apelido: string;
  arquivado: boolean;
  /** Só em cadastro antigo: as posições da alavanca, que o servidor guarda e o app não apaga. */
  perfis?: PerfilDeResistencia[];
  /** Os ajustes da montagem mais recente, em qualquer exercício. */
  ajustes?: AjusteDoAparelho[];
  /** As placas da pilha, na máquina de pino; ausente = o aluno não informou. */
  pesos?: PesosDaMaquina;
  /** O aluno disse que ela não divide o peso entre pontos; ausente = não disse. */
  semDivisao?: boolean;
  /** Última montagem confirmada por exercício da biblioteca. */
  ultimas: Record<string, UltimaMontagem>;
}

/** O mesmo teto de `AparelhoService`. */
export const APARELHOS_MAXIMO = 100;
export const EXERCICIOS_POR_APARELHO_MAXIMO = 30;

export const maisNova = (a: UltimaMontagem, b: UltimaMontagem) => (a.data !== b.data ? a.data > b.data : a.em >= b.em);

/**
 * Guarda a montagem confirmada. Registro de data anterior à que já está lá não a substitui (o aluno mexendo num treino antigo,
 * ou o que chega atrasado). O apelido é o da montagem (renomear), e usar um arquivado o traz de volta.
 */
export function lembrarMontagem(
  aparelhos: readonly Aparelho[], exercicioId: string, montagem: MontagemDoAparelho, data: string, em: string,
): Aparelho[] {
  const antes = aparelhos.find((a) => a.id === montagem.aparelhoId);
  const nova: UltimaMontagem = { montagem, data, em };
  const atual = antes?.ultimas[exercicioId];
  const ultimas = { ...antes?.ultimas, ...((!atual || maisNova(nova, atual)) && { [exercicioId]: nova }) };
  const posicoes = antes?.perfis ?? (montagem.perfil ? [] : undefined);
  const maisRecente = Object.values(antes?.ultimas ?? {}).every((u) => maisNova(nova, u));
  const ajustes = maisRecente ? montagem.ajustes : antes?.ajustes;
  const aparelho: Aparelho = {
    // O que o aparelho já tinha (versão e situação do envio) continua.
    ...antes,
    id: montagem.aparelhoId, apelido: montagem.apelido, arquivado: false,
    ...(ajustes && { ajustes }),
    ...(posicoes && { perfis: comPerfil(posicoes, montagem.perfil) }),
    ultimas: Object.fromEntries(Object.entries(ultimas).slice(-EXERCICIOS_POR_APARELHO_MAXIMO)),
  };
  if (antes) return aparelhos.map((a) => (a.id === aparelho.id ? aparelho : a));
  // Lista cheia: não entra (o servidor recusaria); a série registrada guarda a cópia dela do mesmo jeito.
  return aparelhos.length >= APARELHOS_MAXIMO ? [...aparelhos] : [...aparelhos, aparelho];
}

export const arquivarAparelho = (aparelhos: readonly Aparelho[], id: string): Aparelho[] =>
  aparelhos.map((a) => (a.id === id ? { ...a, arquivado: true } : a));

/** Os não arquivados: os já usados neste exercício primeiro (o mais recente na frente), depois os outros. */
export function aparelhosDoExercicio(aparelhos: readonly Aparelho[], exercicioId: string): Aparelho[] {
  return aparelhos.filter((a) => !a.arquivado).sort((x, y) => {
    const a = x.ultimas[exercicioId];
    const b = y.ultimas[exercicioId];
    if (a && b) return maisNova(a, b) ? -1 : 1;
    if (a || b) return a ? -1 : 1;
    return x.apelido.localeCompare(y.apelido, 'pt-BR');
  });
}

/** A máquina que vale para o exercício sem outra escolhida: a usada por último nele ou, sem nenhuma, a primeira dele. */
export function maquinaDoExercicio(aparelhos: readonly Aparelho[], exercicioId: string): Aparelho | null {
  return aparelhosDoExercicio(aparelhos, exercicioId).find((a) => a.ultimas[exercicioId])
    ?? aparelhos.find((a) => !a.arquivado && a.id === `${PREFIXO_DA_PRIMEIRA_MAQUINA}${exercicioId}`) ?? null;
}

export const SEM_VAGA_DE_MAQUINA = `Você chegou ao limite de ${APARELHOS_MAXIMO} máquinas. Os pesos não foram salvos.`;
export const SEM_VAGA_PARA_A_ESCOLHA = `Você chegou ao limite de ${APARELHOS_MAXIMO} máquinas. A escolha não foi salva.`;
export const semVagaDeMaquina = (aparelhos: readonly Aparelho[], id: string) => aparelhos.length >= APARELHOS_MAXIMO && !aparelhos.some((a) => a.id === id);

/** Guarda as placas da máquina; a que ainda não existia entra na lista (cheia, não entra: o servidor recusaria). */
export function comPesos(aparelhos: readonly Aparelho[], maquina: { id: string; apelido: string }, pesos: PesosDaMaquina): Aparelho[] {
  if (aparelhos.some((a) => a.id === maquina.id)) return aparelhos.map((a) => (a.id === maquina.id ? { ...a, pesos, arquivado: false } : a));
  return aparelhos.length >= APARELHOS_MAXIMO ? [...aparelhos]
    : [...aparelhos, { id: maquina.id, apelido: maquina.apelido.slice(0, APELIDO_MAXIMO), arquivado: false, pesos, ultimas: {} }];
}

/** Guarda (ou desfaz) "Minha máquina não divide o peso"; a máquina que ainda não existia entra na lista, com o mesmo teto. */
export function comSemDivisao(aparelhos: readonly Aparelho[], maquina: { id: string; apelido: string }, semDivisao: boolean): Aparelho[] {
  if (aparelhos.some((a) => a.id === maquina.id)) return aparelhos.map((a) => (a.id === maquina.id ? { ...a, semDivisao, arquivado: false } : a));
  return aparelhos.length >= APARELHOS_MAXIMO ? [...aparelhos]
    : [...aparelhos, { id: maquina.id, apelido: maquina.apelido.slice(0, APELIDO_MAXIMO), arquivado: false, semDivisao, ultimas: {} }];
}

/** O nome na lista: o que o aluno deu ou, no automático ("Máquina 1"), o do exercício em que ela é usada. */
export function nomeDaMaquinaNaLista(a: Pick<Aparelho, 'id' | 'apelido' | 'ultimas'>, nomesDosExercicios: ReadonlyMap<string, string>): string {
  if (!/^Máquina \d+$/.test(a.apelido)) return a.apelido;
  const ids = [...Object.keys(a.ultimas), ...(a.id.startsWith(PREFIXO_DA_PRIMEIRA_MAQUINA) ? [a.id.slice(PREFIXO_DA_PRIMEIRA_MAQUINA.length)] : [])];
  return ids.map((id) => nomesDosExercicios.get(id)).find(Boolean) ?? a.apelido;
}

/** A montagem para uma série nova: a posição da alavanca fica só no registro antigo. */
export function semPosicao<T extends MontagemDoAparelho | null>(m: T): T {
  if (!m?.perfil) return m;
  const { perfil: _, ...resto } = m;
  return resto as T;
}

/** A última montagem confirmada do exercício (a do aparelho usado por último), com o apelido de agora. */
export function ultimaMontagemDe(aparelhos: readonly Aparelho[], exercicioId: string): MontagemDoAparelho | null {
  const aparelho = aparelhosDoExercicio(aparelhos, exercicioId)[0];
  const ultima = aparelho?.ultimas[exercicioId];
  return ultima ? semPosicao({ ...ultima.montagem, apelido: aparelho!.apelido }) : null;
}

/** A montagem com os nomes de agora: repetir uma série antiga não desfaz o renomear. */
export function comCadastro(m: MontagemDoAparelho, aparelhos: readonly Aparelho[]): MontagemDoAparelho {
  const a = aparelhos.find((x) => x.id === m.aparelhoId);
  if (!a) return m;
  const perfil = m.perfil && (a.perfis?.find((p) => p.id === m.perfil!.id) ?? m.perfil);
  return { ...m, apelido: a.apelido, ...(perfil && { perfil }) };
}

/** A lista salva (ou qualquer lixo), conferida. */
export function normalizarAparelhos(valor: unknown): Aparelho[] {
  if (!Array.isArray(valor)) return [];
  const saida: Aparelho[] = [];
  for (const item of valor) {
    const o = objeto(item);
    if (!o || !texto(o.id, 64) || !texto(o.apelido, APELIDO_MAXIMO) || saida.length >= APARELHOS_MAXIMO) continue;
    const ultimas: Record<string, UltimaMontagem> = {};
    for (const [exercicioId, u] of Object.entries(objeto(o.ultimas) ?? {}).slice(0, EXERCICIOS_POR_APARELHO_MAXIMO)) {
      const x = objeto(u);
      const montagem = x ? lerMontagem(x.montagem) : null;
      if (montagem && typeof x!.data === 'string' && typeof x!.em === 'string') ultimas[exercicioId] = { montagem, data: x!.data, em: x!.em };
    }
    const perfis = Array.isArray(o.perfis) ? o.perfis.slice(0, PERFIS_MAXIMO).map(lerPerfil).filter((p) => p !== null) : null;
    const ajustes = lista(o.ajustes, AJUSTES_MAXIMO, lerAjuste);
    const pesos = normalizarPesos(o.pesos);
    saida.push({ id: o.id, apelido: o.apelido, arquivado: o.arquivado === true, ...(perfis && { perfis }), ...(ajustes && { ajustes }), ...(pesos && { pesos }),
      ...(typeof o.semDivisao === 'boolean' && { semDivisao: o.semDivisao }), ultimas });
  }
  return saida;
}
