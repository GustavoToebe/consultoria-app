import { POST_FOTOS_MAXIMO, type RascunhoDoPost } from './comunidade';
import { postAlterado } from './muralEmAbas';

/**
 * Fotos da "Nova publicação" aberta pelo "Publicar na comunidade" do treino concluído (rodada 2 do APK, item 7, 01/12).
 * Tudo o que entra na publicação é foto pendente do mural (`fotoIds`, até 4): o cartão do treino (já enviado quando a
 * folha abre, conta 1), as fotos que a pessoa adicionou e as fotos do treino que ela MARCOU (uma cópia enviada no toque;
 * a foto do treino em si não muda). Foto do treino nunca vai sem marcar, e vídeo nunca vai para a comunidade.
 */

export const AVISO_DAS_FOTOS_DO_TREINO = 'Todos da comunidade vão ver';
export const MOTIVO_SEM_VAGA = `Até ${POST_FOTOS_MAXIMO} fotos por publicação.`;

export const textoDoContador = (n: number): string => `${n}/${POST_FOTOS_MAXIMO} fotos`;

/** Uma mídia do treino, do aparelho (`criadaEm`) ou do servidor (`ordem`); o id é o mesmo nos dois (nasce no aparelho). */
export interface MidiaDoTreino {
  id: string;
  tipo: 'FOTO' | 'VIDEO';
  criadaEm?: string;
  ordem?: number;
}

/**
 * As fotos do treino que a publicação oferece: as que ainda estão no aparelho (na ordem em que foram escolhidas) e depois
 * as do servidor que não estão no aparelho (na ordem dele), sem repetir. Vídeo nunca entra.
 */
export function fotosDoTreinoParaEscolher(locais: readonly MidiaDoTreino[], servidor: readonly MidiaDoTreino[]): string[] {
  const fotos = (l: readonly MidiaDoTreino[]) => l.filter((m) => m.tipo === 'FOTO');
  const doAparelho = fotos(locais).sort((a, b) => (a.criadaEm ?? '').localeCompare(b.criadaEm ?? '')).map((m) => m.id);
  const doServidor = fotos(servidor).sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0)).map((m) => m.id);
  return [...new Set([...doAparelho, ...doServidor])];
}

export interface EstadoDasFotos {
  total: number;
  contador: string;
  cabeMais: boolean;
  /** Por que não dá para anexar mais uma; nulo quando cabe. */
  motivo: string | null;
  cartaoAnexado: boolean;
  /** Fotos do treino marcadas (a cópia delas está em `fotoIds`). */
  marcadas: ReadonlySet<string>;
}

/**
 * O estado das fotos da publicação. `copias` liga a foto do treino ao id da cópia pendente; só conta como marcada a que
 * ainda está em `fotoIds` (tirar a cópia desmarca). O cartão conta 1 enquanto está em `fotoIds`; tirá-lo libera a vaga.
 */
export function estadoDasFotos(p: { fotoIds: readonly string[]; cartaoId: string | null; copias: Readonly<Record<string, string>> }): EstadoDasFotos {
  const total = p.fotoIds.length;
  const cabeMais = total < POST_FOTOS_MAXIMO;
  const marcadas = new Set(Object.entries(p.copias).filter(([, copia]) => p.fotoIds.includes(copia)).map(([foto]) => foto));
  return {
    total,
    contador: textoDoContador(total),
    cabeMais,
    motivo: cabeMais ? null : MOTIVO_SEM_VAGA,
    cartaoAnexado: !!p.cartaoId && p.fotoIds.includes(p.cartaoId),
    marcadas,
  };
}

/** Marcar uma foto do treino: desmarcar sempre pode; marcar só com vaga. */
export const podeAlternar = (e: EstadoDasFotos, fotoDoTreino: string): boolean => e.marcadas.has(fotoDoTreino) || e.cabeMais;

/**
 * A publicação tem algo a perder? A regra de sempre (`postAlterado`) sem contar o cartão que já veio anexado; tirar o
 * cartão conta como mudança.
 */
export function publicacaoDoTreinoAlterada(r: RascunhoDoPost, inicial: RascunhoDoPost, cartaoId: string | null): boolean {
  if (!cartaoId) return postAlterado(r, inicial);
  const tem = (x: RascunhoDoPost) => !!x.fotoIds?.includes(cartaoId);
  return postAlterado({ ...r, fotoIds: r.fotoIds?.filter((id) => id !== cartaoId) }, inicial) || (tem(inicial) && !tem(r));
}
