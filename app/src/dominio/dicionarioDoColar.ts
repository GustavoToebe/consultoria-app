/**
 * Dicionário da consultoria no "Trazer pronto" do treino e da dieta (21/12, `colar-e-importar-treino-dieta-21-12.md` A1).
 * É o mesmo dicionário da importação assistida (`ImportacaoApelidoConsultoria`: termo escrito → nome na biblioteca). Regra
 * pura: transforma os apelidos que a API devolveu em "termo → item da biblioteca" já resolvido, que as duas leituras
 * consultam ANTES de marcar "sem vínculo". Termo que não acha um único item pelo nome ensinado fica de fora (nada é inventado).
 */

/** Termo (pela chave de nome de quem lê) → item da biblioteca que o treinador ensinou. */
export type Dicionario<T> = ReadonlyMap<string, T>;

/** O que o dicionário guarda de cada apelido (o resto do `ApelidoDto` não interessa à leitura). */
export interface ApelidoEnsinado { tipo: string; termoOriginal: string; valorMapeado: string }

/** Os dois tipos que o Colar ensina e lê; na API o de alimento é `ALIMENTO_NAO_RECONHECIDO` e o de exercício, `EXERCICIO`. */
export type TipoDoApelido = 'EXERCICIO' | 'ALIMENTO';
export const TIPO_GRAVADO: Record<TipoDoApelido, string> = { EXERCICIO: 'EXERCICIO', ALIMENTO: 'ALIMENTO_NAO_RECONHECIDO' };
/** Limite do termo e do valor no dicionário (a coluna da API). */
export const TERMO_DO_APELIDO_MAXIMO = 160;

/**
 * Resolve os apelidos do tipo contra a biblioteca. `chave` é a normalização de nome de quem lê (sem acento, caixa e
 * pontuação); `achar` devolve o item da biblioteca para o nome ensinado, ou nada (nome que mudou ou que não é único).
 */
export function resolverDicionario<T>(
  apelidos: readonly ApelidoEnsinado[] | null | undefined,
  tipo: TipoDoApelido,
  chave: (texto: string) => string,
  achar: (nomeEnsinado: string) => T | undefined,
): Dicionario<T> {
  const mapa = new Map<string, T>();
  for (const a of apelidos ?? []) {
    if (!a.tipo.startsWith(tipo)) continue;
    const k = chave(a.termoOriginal);
    const item = k ? achar(a.valorMapeado) : undefined;
    if (item !== undefined) mapa.set(k, item);
  }
  return mapa;
}

/** O dicionário com o que o treinador acabou de corrigir na própria folha (a correção vale mais que o ensinado antes). */
export function comCorrecoes<T>(base: Dicionario<T>, correcoes: Dicionario<T>): Dicionario<T> {
  return correcoes.size ? new Map([...base, ...correcoes]) : base;
}

export const SEM_DICIONARIO: Dicionario<never> = new Map<string, never>();

/** O que "Lembrar para as próximas vezes" manda à API: só termo e nome, nunca o texto colado. */
export interface Ensino { tipo: string; termoOriginal: string; valorMapeado: string }

/** O ensino de uma correção, ou `null` quando o termo ou o nome não cabem no dicionário (o item é corrigido, só não é lembrado). */
export function ensinoDe(tipo: TipoDoApelido, termo: string, nomeNaBiblioteca: string): Ensino | null {
  const t = termo.trim();
  const v = nomeNaBiblioteca.trim();
  if (!t || !v || t.length > TERMO_DO_APELIDO_MAXIMO || v.length > TERMO_DO_APELIDO_MAXIMO) return null;
  return { tipo: TIPO_GRAVADO[tipo], termoOriginal: t, valorMapeado: v };
}
