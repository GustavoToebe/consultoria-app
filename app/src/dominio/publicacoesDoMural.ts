import type { CodigoDeReacao, PaginaDoMural, PostDoMural, TipoDePost } from '../api/comunidadeTipos';
import { dataEmBrasilia, horaEmBrasilia } from './agendaPresencial';
import { tempoRelativo } from './cabecalhoDaFicha';
import { type FiltroDoMural, REACOES, textoDeComentarios, textoDoMuralVazio, TIPOS_DE_POST, totalDaReacao } from './comunidade';
import { dataParaTela } from './formatos';

/**
 * Mural da equipe (22/12): os avisos têm a coluna deles e as publicações são todos os outros tipos, então nada aparece duas
 * vezes. Aqui ficam as contas da tela: o que cada lista pede, as páginas, o peso na coluna, a foto e os textos.
 */
export const TIPOS_DOS_AVISOS: readonly TipoDePost[] = ['AVISO'];
const TIPOS_DAS_PUBLICACOES: readonly TipoDePost[] = TIPOS_DE_POST.map((t) => t.tipo).filter((t) => t !== 'AVISO');

/** O tipo do filtro vale só para as publicações; os avisos continuam à vista. */
export const tiposDasPublicacoes = (filtro: Pick<FiltroDoMural, 'tipo'>): readonly TipoDePost[] => (filtro.tipo ? [filtro.tipo] : TIPOS_DAS_PUBLICACOES);

export type OrdemDoMural = 'RECENTES' | 'REACOES';
export const ORDENS_DO_MURAL: readonly { valor: OrdemDoMural; rotulo: string }[] = [
  { valor: 'RECENTES', rotulo: 'Mais recentes' },
  { valor: 'REACOES', rotulo: 'Mais reações' },
];

// ---- Páginas ----

export const PUBLICACOES_POR_PAGINA = 20;

/**
 * Página a pedir no "Carregar mais". Arredonda para baixo: depois de uma remoção a lista anda para trás, e pedir a página
 * que contém a próxima e juntar por `id` não pula nem repete (a mesma conta dos comentários).
 */
export const proximaPagina = (lidas: number): number => Math.floor(lidas / PUBLICACOES_POR_PAGINA);

export const temMais = (p: PaginaDoMural | undefined): boolean => !!p && p.content.length < p.totalElements;

/** Junta páginas na ordem, sem repetir. A última sem nada novo encerra a lista (não oferece de novo o mesmo). */
export function juntarPublicacoes(lida: PaginaDoMural, nova: PaginaDoMural): PaginaDoMural {
  const vistos = new Set(lida.content.map((p) => p.id));
  const novas = nova.content.filter((p) => !vistos.has(p.id));
  const content = [...lida.content, ...novas];
  return { ...lida, content, totalElements: novas.length ? Math.max(nova.totalElements, content.length) : content.length };
}

// ---- Foto ----

/** A foto mais em pé que aparece na lista: 4:5; mais alta que isso é cortada pelo centro (tocar abre inteira). */
const PROPORCAO_MINIMA = 4 / 5;
/** O bloco de fotos de uma publicação nunca passa disto. */
export const ALTURA_MAXIMA_DAS_FOTOS = 480;
export const VAO_DAS_FOTOS = 8;

/** Largura ÷ altura da caixa de uma foto sozinha, conhecida antes de a foto chegar. Foto antiga, sem medida guardada: 4:5. */
export function proporcaoDaFoto(post: Pick<PostDoMural, 'medidasDasFotos'>, id: string): number {
  const m = post.medidasDasFotos?.find((x) => x.id === id);
  return m?.largura && m.altura ? Math.max(PROPORCAO_MINIMA, m.largura / m.altura) : PROPORCAO_MINIMA;
}

/** Uma foto na largura do cartão; duas e três numa linha; quatro em 2×2. Com mais de uma, as células são todas 4:5. */
export const colunasDasFotos = (quantas: number): number => (quantas <= 3 ? Math.max(1, quantas) : 2);

export const alturaMaximaDaFoto = (quantas: number): number => {
  const linhas = Math.ceil(quantas / colunasDasFotos(quantas));
  return (ALTURA_MAXIMA_DAS_FOTOS - VAO_DAS_FOTOS * (linhas - 1)) / linhas;
};

/** As larguras que a API entrega (`?largura=`). */
export const LARGURAS_DA_FOTO = [480, 800, 1200] as const;
export type LarguraDaFoto = (typeof LARGURAS_DA_FOTO)[number];

/** A menor largura da API que cobre a foto na tela com a densidade do aparelho. */
export const larguraDaFoto = (pontos: number, densidade: number): LarguraDaFoto =>
  LARGURAS_DA_FOTO.find((l) => l >= pontos * densidade) ?? 1200;

// ---- Colunas ----

/**
 * Altura estimada (px) de uma publicação, só pelos dados: decide a coluna dela sem medir nada na tela, e não depende da
 * largura, então a publicação não troca de coluna quando a janela muda dentro do mesmo arranjo.
 */
export function pesoDaPublicacao(p: PostDoMural): number {
  const LARGURA = 480;
  const linhas = p.texto.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 60)), 0);
  const fotos = p.fotos.length === 0 ? 0
    : p.fotos.length === 1 ? Math.min(ALTURA_MAXIMA_DAS_FOTOS, LARGURA / proporcaoDaFoto(p, p.fotos[0]))
      : p.fotos.length === 4 ? ALTURA_MAXIMA_DAS_FOTOS : LARGURA / p.fotos.length / PROPORCAO_MINIMA;
  return 150 + linhas * 22 + fotos + (p.tipo === 'VIDEO' ? LARGURA * 9 / 16 + 60 : 0) + (p.enquete ? 90 + p.enquete.opcoes.length * 60 : 0);
}

// ---- Textos ----

export const EMOJI_DO_TIPO: Record<TipoDePost, string> = {
  AVISO: '📣', VIDEO: '🎬', ENQUETE: '📊', DUVIDA: '❓', RESULTADO: '🏆', CONVERSA: '💬',
};

/** "há 4 dias" e a data completa da dica, no dia de Brasília. Instante que não é data: os dois vazios. */
export function tempoDaPublicacao(criadoEm: string, agora: Date): { relativo: string; completo: string } {
  if (Number.isNaN(Date.parse(criadoEm))) return { relativo: '', completo: '' };
  const dia = dataEmBrasilia(criadoEm);
  return { relativo: tempoRelativo(dia, dataEmBrasilia(agora)) ?? '', completo: `${dataParaTela(dia)} às ${horaEmBrasilia(criadoEm)}` };
}

/** Só as reações que alguém marcou, na ordem de sempre. */
export const reacoesComContagem = (post: Pick<PostDoMural, 'reacoes'>): { codigo: CodigoDeReacao; emoji: string; rotulo: string }[] =>
  REACOES.filter((r) => totalDaReacao(post, r.codigo) > 0);

/** Sem comentário, o convite de quem pode comentar. */
export const textoDosComentarios = (total: number, podeComentar: boolean): string =>
  total <= 0 && podeComentar ? 'Comentar' : textoDeComentarios(total);

/** Avisos recolhidos no celular: "2 avisos fixados", "2 avisos fixados e mais 3", "3 avisos", "Nenhum aviso". */
export function rotuloDosAvisos(total: number, fixados: number): string {
  if (total <= 0) return 'Nenhum aviso';
  if (fixados <= 0) return total === 1 ? '1 aviso' : `${total} avisos`;
  return `${fixados === 1 ? '1 aviso fixado' : `${fixados} avisos fixados`}${total > fixados ? ` e mais ${total - fixados}` : ''}`;
}

export const rotuloDasNovas = (n: number): string => (n === 1 ? '1 nova publicação' : `${n} novas publicações`);

/** Vazio das publicações: com filtro ou busca, o texto do filtro; sem nada, diz que é a primeira (e em que grupo). */
export function textoSemPublicacoes(filtro: FiltroDoMural, busca: string, grupo: string | null): string {
  if (filtro.tipo || filtro.denunciados || busca.trim()) return textoDoMuralVazio(filtro, busca);
  return `Nenhuma publicação${grupo ? ` no grupo ${grupo}` : ''} ainda.`;
}

/** Linhas do aviso à vista antes do "Ver mais". */
export const LINHAS_DO_AVISO = 4;
/** Palpite até a tela dizer se o texto passou das 4 linhas (~45 caracteres por linha na coluna de avisos). */
export const avisoLongo = (texto: string): boolean =>
  texto.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 45)), 0) > LINHAS_DO_AVISO;
