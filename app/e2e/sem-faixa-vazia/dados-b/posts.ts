import type { Post } from '../../../src/api/posts';
import { novoPost } from '../../../src/dominio/post';
import { SUGESTOES } from '../../../src/dominio/sugestoesDePost';
import { MARCA, type RespostasApi } from '../../api-falsa';

/** Editor de posts (24/12) do grupo B: uma lista cheia (os textos são os das sugestões do app) e um carrossel aberto. */
const POSTS: Post[] = Array.from({ length: 12 }, (_, i) => ({
  ...novoPost(MARCA, SUGESTOES[i % SUGESTOES.length]), id: `d0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, versao: 1, geracao: null, escritoPorIa: false, revisadoEm: null, alertas: [], atualizadoEm: `2026-10-${String(18 - i).padStart(2, '0')}T12:00:00Z`,
}));
/** O de mais páginas: a tira cheia. */
export const POST_ABERTO = POSTS.reduce((a, b) => (b.documento.paginas.length > a.documento.paginas.length ? b : a));

export const ROTAS_POSTS: RespostasApi = {
  'GET /posts': { corpo: POSTS.map((p) => ({ id: p.id, titulo: p.titulo, paginas: p.documento.paginas.length, capa: { ...p.documento, paginas: p.documento.paginas.slice(0, 1) }, atualizadoEm: p.atualizadoEm, versao: p.versao })) },
  'GET /posts/temas': { corpo: { data: '2026-10-19', atualizadoEm: '2026-10-19T08:10:00Z', temas: Array.from({ length: 8 }, (_, i) => ({
    titulo: `Tema fictício ${i + 1} para um post da consultoria`, resumo: 'Resumo fictício.', categoria: ['TREINO', 'ALIMENTACAO', 'ROTINA', 'MERCADO'][i % 4], link: `https://exemplo.org/tema-${i + 1}`, dataDaFonte: null,
  })) } },
  'GET /posts/{id}': { corpo: POST_ABERTO },
};
