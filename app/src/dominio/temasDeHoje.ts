import type { CategoriaDeTema, TemaDeHoje } from '../api/posts';
import type { ChaveDeIdentificacao } from '../tema/tokens';
import { nomeDaIdeia } from './geracaoDoPost';
import { colunasDaGradeDeIndicadores } from './gradeDeIndicadores';
import { LIMITES_DO_POST } from './post';

/** Os "Temas de hoje" da lista de posts: assuntos com fonte que o servidor busca uma vez por dia. Sem tela aqui. */

export const CATEGORIA_DO_TEMA: Record<CategoriaDeTema, { nome: string; cor: ChaveDeIdentificacao }> = {
  TREINO: { nome: 'Treino', cor: 'AZUL' },
  ALIMENTACAO: { nome: 'Alimentação', cor: 'CIANO' },
  ROTINA: { nome: 'Rotina', cor: 'VIOLETA' },
  MERCADO: { nome: 'Mercado', cor: 'MAGENTA' },
};

export const VAO_DOS_TEMAS = 12;
/** Numa coluna só (celular), quantos aparecem antes do "Mostrar mais temas": os posts da pessoa ficam perto. */
export const TEMAS_NO_CELULAR = 4;
/** As colunas que deixam as linhas cheias. */
export const colunasDosTemas = (largura: number, total: number, fatorTexto = 1): number =>
  colunasDaGradeDeIndicadores(largura, total, { minimo: 224, vao: VAO_DOS_TEMAS, fatorTexto });

/** "https://www.exemplo.com.br/noticia" → "exemplo.com.br": de onde veio, antes de abrir. */
export const siteDaFonte = (link: string): string => (link.split('/')[2] ?? link).replace(/^www\./, '');

/** Com o Over, o título e o resumo já preenchem a ideia; sem ele, o editor abre com o título na primeira página. */
export const enderecoDoTema = (tema: TemaDeHoje, comOver: boolean) =>
  `/treinador/posts/novo?${comOver ? 'over=1&' : ''}ideia=${encodeURIComponent(comOver ? `${tema.titulo}\n${tema.resumo}` : tema.titulo)}` as const;

export const postDoTema = (ideia: string) =>
  ({ titulo: nomeDaIdeia(ideia), paginas: [{ titulo: ideia.split('\n')[0].slice(0, LIMITES_DO_POST.tituloDaPagina) }] });
