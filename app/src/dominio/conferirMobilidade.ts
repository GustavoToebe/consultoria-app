import type { PropostaDoPlano } from '../api/leituras';
import { chaveDoTermo } from './chaveDoTermo';
import type { Dicionario } from './dicionarioDoColar';
import { lerMobilidadeDeTexto, type LeituraDaMobilidade } from './importarMobilidadeDeTexto';
import { normalizarMobilidade, type ItemMobilidade, type SecaoMobilidade } from './mobilidade';
import { videoValido } from './video';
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
  /** A IA leu (a origem mostrada em cada item). */
  comIa?: boolean;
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

export const mudarItemLido = (l: MobilidadeLida, uid: string, parcial: Partial<Pick<ItemMobilidade, 'nome' | 'prescricao' | 'videoUrl'>>): MobilidadeLida => ({
  ...l,
  secoes: l.secoes.map((s) => ({ ...s, itens: s.itens.map((i) => (i.uid === uid ? { ...i, ...parcial } : i)) })),
});

/** Os nomes já usados nos modelos de mobilidade da consultoria, cada um com o primeiro vídeo que tiver (sugestões da conferência). */
export function nomesDosModelos(modelos: readonly { conteudo: unknown }[]): Map<string, string> {
  const nomes = new Map<string, string>();
  for (const i of modelos.flatMap((m) => normalizarMobilidade(m.conteudo).secoes.flatMap((s) => s.itens))) {
    const nome = i.nome.trim();
    if (nome && !nomes.get(nome)) nomes.set(nome, videoValido(i.videoUrl) ? i.videoUrl : '');
  }
  return nomes;
}

/** O que vai ao editor: sem os ignorados e sem seção que ficou vazia. */
export const secoesConferidas = (l: MobilidadeLida): SecaoMobilidade[] =>
  l.secoes.map((s) => ({ ...s, itens: s.itens.filter((i) => !l.ignorados.includes(i.uid)) })).filter((s) => s.itens.length > 0);

/** O nome padrão que a consultoria ensinou entra no lugar do escrito; `termos` guarda como veio. */
export const comNomesDoDicionario = (l: MobilidadeLida, nomes: Dicionario<string>): MobilidadeLida => ({
  ...l,
  secoes: l.secoes.map((s) => ({ ...s, itens: s.itens.map((i) => ({ ...i, nome: nomes.get(chaveDoTermo('MOBILIDADE', i.nome)) ?? i.nome })) })),
});

/** A proposta da leitura única: o que a IA leu ou, sem isso, o texto dela pelo leitor do app. Link que não é do YouTube sai. */
export function mobilidadeDaProposta(p: PropostaDoPlano, nomes: Dicionario<string>): MobilidadeLida {
  if (!p.mobilidade) return comNomesDoDicionario({ ...mobilidadeLida(lerMobilidadeDeTexto(p.texto ?? ''), p.avisos), comIa: p.lidoComIa }, nomes);
  const secoes = normalizarMobilidade(p.mobilidade).secoes
    .map((s) => ({ ...s, itens: s.itens.filter((i) => i.nome.trim()).map((i) => ({ ...i, videoUrl: videoValido(i.videoUrl) ? i.videoUrl : '' })) }))
    .filter((s) => s.itens.length > 0);
  const resumo = { secoes: 0, itens: 0, comVideo: 0, semPrescricao: 0 };
  return comNomesDoDicionario({ ...mobilidadeLida({ secoes, resumo, avisos: [], ignoradas: [] }, p.avisos), comIa: p.lidoComIa }, nomes);
}
