import type { MedidaDaFoto, PaginaDoMural, PodResumo, PostDoMural } from '../src/api/comunidadeTipos';
import type { PedidoFalso } from './api-falsa';

/** Publicação fictícia da equipe, com o que o teste não quer dizer já preenchido. */
export const postFalso = (id: string, extra: Partial<PostDoMural> = {}): PostDoMural => ({
  id, autorId: 'u1', autorNome: 'Treinadora Teste', autorApelido: null, autorEhAluno: false, autorFotoUrl: null, texto: `Publicação ${id}`,
  tipo: 'CONVERSA', videoUrl: null, capaId: null, enquete: null, fotos: [], medidasDasFotos: [], respondida: false, fixado: false,
  criadoEm: '2026-11-18T12:00:00Z', reacoes: {}, minhasReacoes: [], totalComentarios: 0, podId: null, podNome: null, ...extra,
});

export const fotoFalsa = (id: string, largura: number | null, altura: number | null): { fotos: string[]; medidasDasFotos: MedidaDaFoto[] } =>
  ({ fotos: [id], medidasDasFotos: [{ id, largura, altura }] });

export const grupoFalso = (n: number, nome: string): PodResumo =>
  ({ id: `d0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, nome, membros: 5, temMenor: false, publicacoes: 0, criadoEm: '2026-11-10T12:00:00Z' });

const reacoes = (p: PostDoMural) => Object.values(p.reacoes).reduce((a, b) => a + (b ?? 0), 0);

/**
 * `GET /comunidade/mural` como a API (serve ao do aluno, que é um recorte dele): `tipo` repetível, grupo, denunciadas, busca, `ate`/`desde`, as duas ordens e a página.
 * `lidoEm` é o instante da resposta.
 */
export function muralDaEquipeFalso(posts: readonly PostDoMural[], p: PedidoFalso, lidoEm = new Date().toISOString()): PaginaDoMural {
  const q = p.busca;
  const tipos = q.getAll('tipo');
  const denunciados = q.get('denunciados') === 'true';
  const busca = q.get('busca')?.toLowerCase();
  const [ate, desde] = [q.get('ate'), q.get('desde')];
  const quando = (x: PostDoMural) => Date.parse(x.criadoEm);
  const achados = posts.filter((x) => (!tipos.length || tipos.includes(x.tipo)) && (denunciados ? (x.denuncias ?? 0) > 0 : x.podId === q.get('podId'))
    && (!busca || x.texto.toLowerCase().includes(busca)) && (!ate || quando(x) <= Date.parse(ate)) && (!desde || quando(x) > Date.parse(desde)));
  achados.sort((a, b) => (q.get('ordem') === 'REACOES' ? reacoes(b) - reacoes(a) : Number(b.fixado) - Number(a.fixado))
    || quando(b) - quando(a) || (a.id < b.id ? 1 : -1));
  const [pagina, tamanho] = [Number(q.get('pagina') ?? 0), Number(q.get('tamanho') ?? 20)];
  return { content: achados.slice(pagina * tamanho, (pagina + 1) * tamanho), totalElements: achados.length, lidoEm };
}
