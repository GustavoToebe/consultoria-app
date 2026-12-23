import { NOTA_SUGESTAO_SEGURA } from './importacaoAssistida';

/**
 * "Trazer pronto" (22/12, `docs/planos/trazer-pronto-22-12.md`): o que os editores da pasta entregam à janela única (Origem →
 * Conferir → Pronto). Cada editor traduz a própria leitura (`conferirTreino`, `conferirDieta`) para estes grupos e itens; a
 * janela não conhece treino nem dieta.
 */

/** Tamanho máximo do texto colado (um PDF cabe com folga; acima disso é o arquivo errado). */
export const LIMITE_DO_TEXTO_COLADO = 30000;

export type AbaDaOrigem = 'arquivo' | 'texto';

/** Um exercício ou alimento lido, como a conferência mostra. */
export interface ItemDaConferencia {
  uid: string;
  /** O nome com que entra no editor (o da biblioteca, quando ligado). */
  nome: string;
  /** Como veio no texto; igual ao `nome` quando nada mudou. */
  termo: string;
  detalhe: string | null;
  vinculado: boolean;
  /** O que falta ou não ficou claro, em frases curtas; vazia = reconhecido. */
  duvidas: string[];
  /** De onde veio o nome e o que ele traz ({@link comOrigem}). */
  origem?: string;
}

/** Uma sessão ou refeição lida. */
export interface GrupoDaConferencia { uid: string; titulo: string; itens: ItemDaConferencia[] }

/** Os itens com dúvida, para a conferência abrir por eles. */
export const comDuvida = (grupos: readonly GrupoDaConferencia[]): ReadonlySet<string> =>
  new Set(grupos.flatMap((g) => g.itens.filter((i) => i.duvidas.length > 0).map((i) => i.uid)));

/**
 * As dúvidas primeiro (com o nome do grupo), depois os grupos com o resto. `primeiro` é fixado ao abrir a conferência: o item
 * resolvido ou ignorado fica no lugar, sem pular debaixo do dedo.
 */
export function separarConferencia(grupos: readonly GrupoDaConferencia[], primeiro: ReadonlySet<string>) {
  return {
    duvidas: grupos.flatMap((g) => g.itens.filter((i) => primeiro.has(i.uid)).map((item) => ({ item, grupo: g.titulo }))),
    reconhecidos: grupos.map((g) => ({ ...g, itens: g.itens.filter((i) => !primeiro.has(i.uid)) })).filter((g) => g.itens.length > 0),
  };
}

/** Quantos itens entram e quantos deles seguem com dúvida (os ignorados não contam). */
export function contarConferencia(grupos: readonly GrupoDaConferencia[], ignorados: readonly string[]) {
  const valendo = grupos.flatMap((g) => g.itens).filter((i) => !ignorados.includes(i.uid));
  return { entram: valendo.length, pendentes: valendo.filter((i) => i.duvidas.length > 0).length };
}

/** Cada item diz de onde veio: do Dicionário da consultoria, da IA ou do leitor do sistema. */
export const comOrigem = (grupos: readonly GrupoDaConferencia[], { doDicionario, comIa }: { doDicionario: (termo: string) => boolean; comIa?: boolean }): GrupoDaConferencia[] =>
  grupos.map((g) => ({ ...g, itens: g.itens.map((i) => ({ ...i, origem: doDicionario(i.termo) ? 'Do Dicionário' : comIa ? 'Lido pela IA' : 'Lido pelo sistema' })) }));

export const ehSegura = (nota: number) => nota >= NOTA_SUGESTAO_SEGURA;
/** "confiança 92%". */
export const textoDaConfianca = (nota: number) => `confiança ${Math.round(nota * 100)}%`;

/** Por que o arquivo não serve (dito antes de subir), ou `null`. Os mesmos limites da API para um arquivo só. */
export function motivoDoArquivo(arquivo: { nome: string; tamanho?: number | null }, comImagem: boolean, bytes: number): string | null {
  const extensao = arquivo.nome.toLowerCase().split('.').pop() ?? '';
  if (!['pdf', 'docx', ...(comImagem ? ['jpg', 'jpeg', 'png'] : [])].includes(extensao)) return `Formato não aceito. Envie ${formatosDoArquivo(comImagem)}.`;
  if (arquivo.tamanho === 0) return 'O arquivo está vazio. Escolha outro.';
  if ((arquivo.tamanho ?? 0) > bytes) return `O arquivo passa de ${Math.round(bytes / 1024)} KB. Envie um menor ou cole o texto.`;
  return null;
}
export const formatosDoArquivo = (comImagem: boolean) => (comImagem ? 'PDF, DOCX, JPG ou PNG' : 'PDF ou DOCX');
