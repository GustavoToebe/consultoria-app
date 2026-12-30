/**
 * Memória de aparelhos e anilhas por lado (passo 2 de `docs/planos/registro-e-acompanhamento-21-12.md`). Regra pura.
 *
 * A montagem vai COPIADA em cada série registrada (ajustes e anilhas daquele dia); a lista de aparelhos, com a última montagem
 * confirmada de cada exercício, fica no repositório local e sincroniza entre os celulares (`aparelhoSincronizado`). A `carga` do registro continua sendo o
 * total em kg (os dois lados; a barra e a máquina ficam fora): por lado é só o que se mostra, nunca o que se grava como carga.
 * Sem anilhas nos dois lados = peso no pino (a carga é a de sempre). Um lado só: não se infere o outro, não há total.
 * Perfil de resistência (passo 5): a posição da alavanca de resistência (came) com o nome que a máquina traz. Só registra o que o aluno
 * informa; nunca vira carga. O `id` fica igual ao renomear; a série guarda a cópia do rótulo daquele dia.
 * Espelho de `execucao/RegrasDeMontagem` (Java): os mesmos limites.
 */
import { pesoDoInventarioValido } from './cargasPossiveis';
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
  /** Posição da alavanca de resistência nesta série; ausente/nulo = sem informação. */
  perfil?: PerfilDeResistencia | null;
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
  return { aparelhoId: o.aparelhoId, apelido: o.apelido, ajustes, esquerdo, direito, ...(perfil && { perfil }) };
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

/** "57,5 kg por lado", os dois quando diferem, ou só o informado; `null` sem anilhas. */
export function textoDosLados(m: MontagemDoAparelho, unidade: UnidadeDeCarga = 'kg'): string | null {
  const e = subtotalDoLado(m.esquerdo);
  const d = subtotalDoLado(m.direito);
  if (e != null && d != null) {
    return e === d ? `${textoDaCarga(e, unidade)} por lado` : `esquerdo ${textoDaCarga(e, unidade)}, direito ${textoDaCarga(d, unidade)}`;
  }
  if (e != null) return `só o lado esquerdo: ${textoDaCarga(e, unidade)}`;
  return d != null ? `só o lado direito: ${textoDaCarga(d, unidade)}` : null;
}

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
  const lados = textoDosLados(m, unidade);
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
 * O que se compara com o quê em recordes e histórico: o aparelho e, com a alavanca informada, a posição (`aparelhoId` ou
 * `aparelhoId|posiçãoId`); sem montagem, ou na primeira máquina sem alavanca, `undefined` (grupo "sem identificação",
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

/** A posição de hoje difere da usada da última vez no mesmo aparelho; `null` quando não há o que comparar. */
export function mudancaDePosicao(atual: MontagemDoAparelho | null, daUltimaVez: MontagemDoAparelho | null): string | null {
  const [a, b] = [atual?.perfil, daUltimaVez?.perfil];
  if (!a || !b || a.id === b.id || atual!.aparelhoId !== daUltimaVez!.aparelhoId) return null;
  return `Posição diferente da última vez (era ${textoDoPerfil(b)}).`;
}

/** "Inclinado A · Banco 4/8 · Encosto 2/3 · Perfil 5 · 57,5 kg por lado • 115 kg de anilhas". */
export function textoDaMontagem(m: MontagemDoAparelho, unidade: UnidadeDeCarga = 'kg'): string {
  return [m.apelido, ...m.ajustes.map(textoDoAjuste), m.perfil ? textoDoPerfil(m.perfil) : null, resumoDasAnilhas(m, unidade)?.texto].filter(Boolean).join(' · ');
}

/** As montagens de uma lista de séries, sem repetir, para o histórico e o "Ver treino"; `null` sem nenhuma. */
export function montagensDoAparelho(series: readonly { montagem?: unknown }[], unidade: UnidadeDeCarga = 'kg'): string | null {
  const textos = [...new Set(series.map((s) => lerMontagem(s.montagem)).filter((m) => m != null).map((m) => textoDaMontagem(m, unidade)))];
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
  /** As posições da alavanca deste aparelho (vazio = máquina sem alavanca) e a escolhida nesta série. */
  perfis: PerfilDeResistencia[];
  perfilId: string | null;
}

export const suporteNovo = (lado: readonly SuporteDeAnilhas[]): SuporteDeAnilhas => ({ nome: `Suporte ${lado.length + 1}`, anilhas: [] });
export const copiarLado = (lado: readonly SuporteDeAnilhas[]): SuporteDeAnilhas[] => lado.map((s) => ({ nome: s.nome, anilhas: s.anilhas.map((a) => ({ ...a })) }));

/** O número `n` ou, se outra posição já se chama assim, o próximo livre. */
function numeroLivre(perfis: readonly PerfilDeResistencia[], n: number): string {
  while (perfis.some((p) => p.rotulo.trim() === String(n))) n++;
  return String(n);
}

/** Posição nova, numerada em sequência (o aluno troca pelo nome da máquina se quiser). */
export const perfilNovo = (perfis: readonly PerfilDeResistencia[], id: string): PerfilDeResistencia => ({ id, rotulo: numeroLivre(perfis, perfis.length + 1) });

/**
 * As posições da alavanca desta máquina que algum registro conhecido usou: as últimas de cada exercício, os registros e rascunhos
 * (`montagens`) e as chaves dos recordes (`chaveDoRecorde`), que cobrem o histórico inteiro. `null` = pacote sem recordes: não dá
 * para saber, e toda posição salva conta como usada.
 */
export function posicoesUsadas(aparelhoId: string, { aparelhos, montagens, recordes }: {
  aparelhos: readonly Aparelho[]; montagens: readonly unknown[]; recordes: Readonly<Record<string, unknown>> | null | undefined;
}): ReadonlySet<string> | null {
  if (!recordes) return null;
  const usadas = new Set<string>();
  for (const m of [...montagens.map(lerMontagem), ...aparelhos.flatMap((a) => Object.values(a.ultimas).map((u) => u.montagem))]) {
    if (m?.perfil && m.aparelhoId === aparelhoId) usadas.add(m.perfil.id);
  }
  for (const chave of Object.keys(recordes)) {
    const [, maquina, perfil] = chave.split('|');
    if (perfil && maquina === aparelhoId) usadas.add(perfil);
  }
  return usadas;
}

/** Diminuir tira a última posição, menos a que um registro antigo usa: devolve a que não pode sair (nulo = pode diminuir). */
export function posicaoQueFica(perfis: readonly PerfilDeResistencia[], salvas: readonly PerfilDeResistencia[], usadas: ReadonlySet<string> | null): PerfilDeResistencia | null {
  const ultima = perfis.at(-1);
  return ultima && salvas.some((p) => p.id === ultima.id) && (!usadas || usadas.has(ultima.id)) ? ultima : null;
}

/** Uma posição a mais: a salva que tinha saído volta com o mesmo id (é ela que o histórico conhece); sem nenhuma, uma nova. */
export const comMaisUmaPosicao = (perfis: readonly PerfilDeResistencia[], salvas: readonly PerfilDeResistencia[], novoId: string): PerfilDeResistencia[] =>
  [...perfis, salvas.find((s) => !perfis.some((p) => p.id === s.id)) ?? perfilNovo(perfis, novoId)];

/** As posições do cadastro e, se faltar (outro celular), a da montagem. */
const comPerfil = (perfis: readonly PerfilDeResistencia[], perfil: PerfilDeResistencia | null | undefined) =>
  !perfil || perfis.some((p) => p.id === perfil.id) ? [...perfis] : [...perfis, perfil].slice(-PERFIS_MAXIMO);

/** A folha a partir de uma montagem (ou em branco): cada lado começa com um suporte vazio para receber as anilhas. */
export function formularioDaMontagem(m: MontagemDoAparelho | null, semAnilhas = false, perfis: readonly PerfilDeResistencia[] = []): FormularioDaMontagem {
  const lado = (l: readonly SuporteDeAnilhas[]) => (l.length ? copiarLado(l) : [suporteNovo([])]);
  return {
    apelido: m?.apelido ?? '',
    ajustes: m?.ajustes.map((a) => ({ ...a })) ?? [],
    comAnilhas: !semAnilhas && !!m && temAnilhas(m),
    esquerdo: lado(m?.esquerdo ?? []),
    direito: lado(m?.direito ?? []),
    perfis: comPerfil(perfis, m?.perfil),
    perfilId: m?.perfil?.id ?? null,
  };
}

/** As posições que a folha guarda no cadastro. O nome é opcional: a que ficou sem ele volta ao número, nunca sai. */
export const perfisDoFormulario = (f: FormularioDaMontagem): PerfilDeResistencia[] =>
  f.perfis.reduce<PerfilDeResistencia[]>((prontas, p, i) => [...prontas, { id: p.id, rotulo: p.rotulo.trim() || numeroLivre([...f.perfis, ...prontas], i + 1) }], []);

/** Nada do aparelho foi informado: a folha pode gravar só a carga. */
export const semAparelho = (f: FormularioDaMontagem): boolean =>
  !f.comAnilhas && !f.apelido.trim() && !perfisDoFormulario(f).length && f.ajustes.every((a) => !a.nome.trim() && a.posicao == null && a.limite == null);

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
  const perfil = perfisDoFormulario(f).find((p) => p.id === f.perfilId);
  const montagem = Object.keys(erros).length ? null : lerMontagem({ aparelhoId, apelido, ajustes, esquerdo, direito, perfil });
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
  /** Posições da alavanca de resistência; ausente = não configurado neste celular. */
  perfis?: PerfilDeResistencia[];
  /** Os ajustes da montagem mais recente, em qualquer exercício. */
  ajustes?: AjusteDoAparelho[];
  /** As placas da pilha, na máquina de pino; ausente = o aluno não informou. */
  pesos?: PesosDaMaquina;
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
  aparelhos: readonly Aparelho[], exercicioId: string, montagem: MontagemDoAparelho, data: string, em: string, perfis?: PerfilDeResistencia[],
): Aparelho[] {
  const antes = aparelhos.find((a) => a.id === montagem.aparelhoId);
  const nova: UltimaMontagem = { montagem, data, em };
  const atual = antes?.ultimas[exercicioId];
  const ultimas = { ...antes?.ultimas, ...((!atual || maisNova(nova, atual)) && { [exercicioId]: nova }) };
  const posicoes = perfis ?? antes?.perfis ?? (montagem.perfil ? [] : undefined);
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
export const semVagaDeMaquina = (aparelhos: readonly Aparelho[], id: string) => aparelhos.length >= APARELHOS_MAXIMO && !aparelhos.some((a) => a.id === id);

/** Guarda as placas da máquina; a que ainda não existia entra na lista (cheia, não entra: o servidor recusaria). */
export function comPesos(aparelhos: readonly Aparelho[], maquina: { id: string; apelido: string }, pesos: PesosDaMaquina): Aparelho[] {
  if (aparelhos.some((a) => a.id === maquina.id)) return aparelhos.map((a) => (a.id === maquina.id ? { ...a, pesos, arquivado: false } : a));
  return aparelhos.length >= APARELHOS_MAXIMO ? [...aparelhos]
    : [...aparelhos, { id: maquina.id, apelido: maquina.apelido.slice(0, APELIDO_MAXIMO), arquivado: false, pesos, ultimas: {} }];
}

/** O nome na lista: o que o aluno deu ou, no automático ("Máquina 1"), o do exercício em que ela é usada. */
export function nomeDaMaquinaNaLista(a: Pick<Aparelho, 'id' | 'apelido' | 'ultimas'>, nomesDosExercicios: ReadonlyMap<string, string>): string {
  if (!/^Máquina \d+$/.test(a.apelido)) return a.apelido;
  const ids = [...Object.keys(a.ultimas), ...(a.id.startsWith(PREFIXO_DA_PRIMEIRA_MAQUINA) ? [a.id.slice(PREFIXO_DA_PRIMEIRA_MAQUINA.length)] : [])];
  return ids.map((id) => nomesDosExercicios.get(id)).find(Boolean) ?? a.apelido;
}

/** A última montagem confirmada do exercício (a do aparelho usado por último), com o apelido de agora. */
export function ultimaMontagemDe(aparelhos: readonly Aparelho[], exercicioId: string): MontagemDoAparelho | null {
  const aparelho = aparelhosDoExercicio(aparelhos, exercicioId)[0];
  const ultima = aparelho?.ultimas[exercicioId];
  return ultima ? { ...ultima.montagem, apelido: aparelho!.apelido } : null;
}

/**
 * A montagem com os nomes de agora (repetir uma série antiga não desfaz o renomear). Posição que o aluno tirou do cadastro
 * não volta na sugestão.
 */
export function comCadastro(m: MontagemDoAparelho, aparelhos: readonly Aparelho[]): MontagemDoAparelho {
  const a = aparelhos.find((x) => x.id === m.aparelhoId);
  if (!a) return m;
  const { perfil, ...resto } = m;
  const deAgora = a.perfis && perfil ? a.perfis.find((p) => p.id === perfil.id) : perfil;
  return { ...resto, apelido: a.apelido, ...(deAgora && { perfil: deAgora }) };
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
    saida.push({ id: o.id, apelido: o.apelido, arquivado: o.arquivado === true, ...(perfis && { perfis }), ...(ajustes && { ajustes }), ...(pesos && { pesos }), ultimas });
  }
  return saida;
}
