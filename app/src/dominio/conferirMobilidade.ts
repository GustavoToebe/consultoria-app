import type { LeituraDaMobilidade } from './importarMobilidadeDeTexto';
import type { ItemMobilidade, SecaoMobilidade } from './mobilidade';
import type { GrupoDaConferencia } from './trazerPronto';

/**
 * A mobilidade no passo Conferir do "Trazer pronto" (22/12): o que foi lido, o que se corrige (nome e prescrição) e o que se
 * ignora. Mobilidade não tem biblioteca, então nenhum item é ligado nem sugerido. Nada é inventado: o que não veio fica
 * vazio e vira dúvida.
 */
export interface MobilidadeLida {
  secoes: SecaoMobilidade[];
  avisos: string[];
  /** Linhas não reconhecidas. */
  ignoradas: string[];
  /** Itens que a pessoa ignorou. */
  ignorados: string[];
  /** O nome como veio no texto, por item. */
  termos: Record<string, string>;
}

export const mobilidadeLida = (l: LeituraDaMobilidade, avisos: readonly string[] = []): MobilidadeLida => ({
  secoes: l.secoes,
  avisos: [...avisos, ...l.avisos],
  ignoradas: l.ignoradas,
  ignorados: [],
  termos: Object.fromEntries(l.secoes.flatMap((s) => s.itens.map((i) => [i.uid, i.nome]))),
});

export function conferirMobilidade(l: MobilidadeLida): GrupoDaConferencia[] {
  return l.secoes.map((s, si) => ({
    uid: s.uid,
    titulo: s.titulo || `Seção sem título (${si + 1})`,
    itens: s.itens.map((i) => ({
      uid: i.uid,
      nome: i.nome,
      termo: l.termos[i.uid] ?? i.nome,
      detalhe: [i.prescricao, i.videoUrl ? 'vídeo' : null, i.observacao ? `Obs.: ${i.observacao}` : null].filter(Boolean).join(' · ') || null,
      vinculado: true,
      duvidas: [i.nome.trim() ? null : 'Sem nome', i.prescricao.trim() ? null : 'Sem prescrição'].filter((d): d is string => d !== null),
    })),
  }));
}

export const mudarItemLido = (l: MobilidadeLida, uid: string, parcial: Partial<Pick<ItemMobilidade, 'nome' | 'prescricao'>>): MobilidadeLida => ({
  ...l,
  secoes: l.secoes.map((s) => ({ ...s, itens: s.itens.map((i) => (i.uid === uid ? { ...i, ...parcial } : i)) })),
});

/** O que vai ao editor: sem os ignorados e sem seção que ficou vazia. */
export const secoesConferidas = (l: MobilidadeLida): SecaoMobilidade[] =>
  l.secoes.map((s) => ({ ...s, itens: s.itens.filter((i) => !l.ignorados.includes(i.uid)) })).filter((s) => s.itens.length > 0);
