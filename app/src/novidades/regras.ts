import { dataParaTela } from '../dominio/formatos';
import { semAcento } from '../dominio/telas';
import type { Novidade, TipoDaNovidade } from './leitura';

/**
 * Regras puras da área de Novidades do treinador (lista, contagem, janela ao entrar e busca). A tela só desenha; o
 * estado "já vi" vem do servidor (`GET /novidades/estado`) e as permissões da sessão.
 */

/** Rascunho só no desenvolvimento ou num build com a chave de prévia; produção nunca mostra (o texto ainda vai no bundle). */
export function mostraRascunhos(ambiente: { nodeEnv?: string; previa?: string }): boolean {
  return ambiente.nodeEnv !== 'production' || ambiente.previa === '1';
}

/** O ambiente deste build: as variáveis são lidas pelo nome literal para o Babel embuti-las no export. */
export const RASCUNHOS_NESTE_BUILD = mostraRascunhos({ nodeEnv: process.env.NODE_ENV, previa: process.env.EXPO_PUBLIC_NOVIDADES_RASCUNHOS });

/** O que esta pessoa pode ver: publicadas (e rascunhos, se o build mostra) cujo `para` está vazio ou bate com alguma permissão. */
export function visiveisPara(novidades: readonly Novidade[], pode: (codigo: string) => boolean, rascunhos: boolean): Novidade[] {
  return novidades.filter((n) => (n.status === 'publicado' || rascunhos) && (n.para.length === 0 || n.para.some(pode)));
}

/** Estado do servidor somado ao que a tela já marcou e ainda não voltou (otimista). `null` = desconhecido. */
export interface EstadoConhecido { vistas: ReadonlySet<string>; adiadoHoje: boolean }

export const naoVistas = (lista: readonly Novidade[], estado: EstadoConhecido | null): Novidade[] =>
  estado ? lista.filter((n) => !estado.vistas.has(n.id)) : [];

/** O que a janela de entrada mostra: os destaques não vistos (mais novo primeiro) e quantas outras não vistas sobram. */
export function conteudoDaJanela(lista: readonly Novidade[], estado: EstadoConhecido | null): { destaques: Novidade[]; outras: number } {
  const pendentes = naoVistas(lista, estado);
  return { destaques: pendentes.filter((n) => n.destaque), outras: pendentes.filter((n) => !n.destaque).length };
}

/** Abre só com estado conhecido, sem adiamento de hoje e com algum destaque não visto. */
export const janelaDeveAbrir = (lista: readonly Novidade[], estado: EstadoConhecido | null): boolean =>
  !!estado && !estado.adiadoHoje && conteudoDaJanela(lista, estado).destaques.length > 0;

/** "e mais 3 melhorias e correções" (a linha do fim da janela, que leva à página). */
export const textoDasOutras = (n: number): string => (n === 1 ? 'E mais 1 melhoria ou correção' : `E mais ${n} melhorias e correções`);

export type OrdemDaJanela = 'recente' | 'antiga';
export const naOrdem = (lista: readonly Novidade[], ordem: OrdemDaJanela): Novidade[] => (ordem === 'recente' ? [...lista] : [...lista].reverse());

export const ROTULO_DO_TIPO: Record<TipoDaNovidade, string> = { novidade: 'Novidade', melhoria: 'Melhoria', correcao: 'Correção' };

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/** "2026-12-08" → "Dezembro de 2026" (pela string, sem `Date`: meia-noite UTC cairia no dia anterior em Brasília). */
export const rotuloDoMes = (data: string): string => `${MESES[Number(data.slice(5, 7)) - 1] ?? ''} de ${data.slice(0, 4)}`;

/** Agrupa por mês na ordem recebida (a lista já vem do mais novo para o mais antigo). */
export function porMes(lista: readonly Novidade[]): { chave: string; rotulo: string; itens: Novidade[] }[] {
  const grupos: { chave: string; rotulo: string; itens: Novidade[] }[] = [];
  for (const n of lista) {
    const chave = n.data.slice(0, 7);
    const grupo = grupos.find((g) => g.chave === chave);
    if (grupo) grupo.itens.push(n);
    else grupos.push({ chave, rotulo: rotuloDoMes(n.data), itens: [n] });
  }
  return grupos;
}

export interface FiltroDasNovidades { tipo: TipoDaNovidade | null; area: string | null }
export const SEM_FILTRO: FiltroDasNovidades = { tipo: null, area: null };

/** Busca sem acento nem caixa no título, resumo, área e corpo; tipo e área exatos. */
export function filtrar(lista: readonly Novidade[], filtro: FiltroDasNovidades, busca: string): Novidade[] {
  const termos = semAcento(busca).split(/\s+/).filter(Boolean);
  return lista.filter((n) => {
    if (filtro.tipo && n.tipo !== filtro.tipo) return false;
    if (filtro.area && n.area !== filtro.area) return false;
    if (!termos.length) return true;
    const texto = semAcento(`${n.titulo} ${n.resumo} ${n.area} ${n.corpo}`);
    return termos.every((t) => texto.includes(t));
  });
}

/** Áreas que existem na lista (em ordem alfabética, sem acento pesando), para o filtro. */
export const areasDa = (lista: readonly Novidade[]): string[] =>
  [...new Set(lista.map((n) => n.area))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

export function chipsDoFiltro(filtro: FiltroDasNovidades): { chave: 'tipo' | 'area'; texto: string }[] {
  return [
    ...(filtro.tipo ? [{ chave: 'tipo' as const, texto: `Tipo: ${ROTULO_DO_TIPO[filtro.tipo]}` }] : []),
    ...(filtro.area ? [{ chave: 'area' as const, texto: `Área: ${filtro.area}` }] : []),
  ];
}

/** "08/12/2026 · Treino" (a linha de metadados do item). */
export const metadadosDoItem = (n: Novidade): string => `${dataParaTela(n.data)} · ${n.area}`;

/** Lote do `POST /novidades/vistas` (o servidor aceita até 200 por chamada). */
export const LOTE_DE_VISTAS = 200;
export function emLotes<T>(itens: readonly T[], tamanho = LOTE_DE_VISTAS): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < itens.length; i += tamanho) lotes.push(itens.slice(i, i + tamanho));
  return lotes;
}

/** Vídeo que não é do YouTube abre fora do app (regra do projeto); o capítulo vai como fragmento de tempo (`#t=65`). */
export function linkNoTempo(url: string, segundos: number): string {
  const base = url.replace(/#.*$/, '');
  return segundos > 0 ? `${base}#t=${segundos}` : base;
}
