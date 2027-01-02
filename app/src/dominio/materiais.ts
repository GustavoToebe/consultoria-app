import type { ArquivoDeMaterial, FormatoDoMaterial, Material, TipoDeMaterial } from '../api/posts';

/** Aba Materiais dos Posts (sem tela): filtros, textos e nome do arquivo. */
export type FiltroDeMateriais = 'TUDO' | TipoDeMaterial | 'DATAS';

export const NOME_DO_TIPO: Record<TipoDeMaterial, string> = { VIDEO: 'Vídeo', ARTE: 'Arte', PAPEL_DE_PAREDE: 'Papel de parede', LOGO: 'Logo' };
export const NOME_DO_FORMATO: Record<FormatoDoMaterial, string> = {
  STORIES: 'Stories', FEED: 'Feed', COMPUTADOR: 'Computador', CELULAR: 'Celular', CLARO: 'Claro', ESCURO: 'Escuro',
};

const FILTROS: readonly { valor: FiltroDeMateriais; rotulo: string }[] = [
  { valor: 'TUDO', rotulo: 'Tudo' },
  { valor: 'VIDEO', rotulo: 'Vídeos' },
  { valor: 'ARTE', rotulo: 'Artes' },
  { valor: 'PAPEL_DE_PAREDE', rotulo: 'Papéis de parede' },
  { valor: 'LOGO', rotulo: 'Logos' },
  { valor: 'DATAS', rotulo: 'Datas' },
];

/** O material ou o vídeo com a marca (`VideoDaMarca`): os dois passam pelos mesmos filtros. */
type Filtravel = Pick<Material, 'tipo' | 'ate'>;
export const materiaisDoFiltro = <T extends Filtravel>(materiais: readonly T[], filtro: FiltroDeMateriais): T[] =>
  materiais.filter((m) => filtro === 'TUDO' || (filtro === 'DATAS' ? m.ate !== null : m.tipo === filtro));

/** Filtro sem item não aparece; `sempre`: os que têm item feito na própria tela (a logo montada com a marca). */
export const filtrosComItem = (materiais: readonly Filtravel[], sempre: readonly FiltroDeMateriais[] = []) =>
  FILTROS.filter((f) => sempre.includes(f.valor) || materiaisDoFiltro(materiais, f.valor).length > 0);

const emLista = (nomes: string[]) => (nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes.join(''));
/** "Vídeo · Stories e Feed". */
export const resumoDoMaterial = (m: Material) =>
  [NOME_DO_TIPO[m.tipo], emLista(m.arquivos.map((a) => NOME_DO_FORMATO[a.formato]))].filter(Boolean).join(' · ');

const DO_ARQUIVO = {
  'image/jpeg': { nome: 'JPG', extensao: 'jpg', uti: 'public.jpeg' },
  'image/png': { nome: 'PNG', extensao: 'png', uti: 'public.png' },
  'video/mp4': { nome: 'MP4', extensao: 'mp4', uti: 'public.mpeg-4' },
} as const;
export const utiDoArquivo = (a: ArquivoDeMaterial) => DO_ARQUIVO[a.tipoDeConteudo].uti;
/** "MP4, 3,2 MB". */
export const textoDoArquivo = (a: ArquivoDeMaterial) =>
  `${DO_ARQUIVO[a.tipoDeConteudo].nome}, ${Math.max(0.1, a.tamanho / 1_048_576).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

/** O mesmo nome que a API põe no download da web (`MateriaisService.nomeDoArquivo`). */
export function nomeDoMaterial(titulo: string, a: ArquivoDeMaterial): string {
  const base = titulo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'material';
  return `${base}-${a.formato.toLowerCase()}.${DO_ARQUIVO[a.tipoDeConteudo].extensao}`;
}
