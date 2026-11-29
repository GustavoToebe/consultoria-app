import type { ConquistaDoAluno } from '../api/comunidadeTipos';
import { ALVO_TOQUE } from '../tema/tokens';

/**
 * Arranjo do mural em tela larga (decisão 3 de `docs/planos/tela-larga-revisao-2.md`, 24/11), o mesmo no treinador e no
 * aluno: o feed numa coluna de leitura de ~720 px e, ao lado, uma coluna de apoio (treinador: "Fixados" e "Enquetes
 * abertas"; aluno: "Sua posição" e "Suas conquistas"), fixa ao rolar na web. A medida é a da própria área do mural (o
 * `onLayout` dele), nunca a da janela: o menu lateral e o teto da tela do aluno comem largura.
 */
export const LARGURA_DO_FEED = 720;
export const LARGURA_DA_LATERAL = 340;
/** 32 px entre o feed e a coluna (o dobro do vão de dentro dos cartões). */
export const VAO_DA_LATERAL = 32;
/** Área do mural a partir da qual a coluna vai para a direita; abaixo, ela fica no topo do feed. */
export const AREA_PARA_A_LATERAL = 1280;
/**
 * O bloco feed + vão + coluna (1092). A Comunidade do aluno na web (`docs/planos/aluno-web-layout.md`, 26/11) põe a tela
 * inteira (título, abas e as quatro abas) num bloco desta largura, centralizado, e abre a coluna assim que ele cabe: o
 * limite do aluno é este, não os 1280 do treinador (que mede o mural na área toda).
 */
export const LARGURA_DO_BLOCO_DO_MURAL = LARGURA_DO_FEED + VAO_DA_LATERAL + LARGURA_DA_LATERAL;

/**
 * `medindo`: a área ainda não chegou (a coluna não nasce no topo para pular para o lado); `sem`: a coluna não tem o que
 * mostrar e não ocupa lugar nenhum (nem vão); `topo`: em cima do feed; `lado`: à direita do feed.
 */
export type ArranjoDoMural = 'medindo' | 'sem' | 'topo' | 'lado';

/** `limite`: a área a partir da qual a coluna vai ao lado (padrão, os 1280 do treinador; o aluno passa o bloco). */
export function arranjoDoMural(area: number | null, temLateral: boolean, limite: number = AREA_PARA_A_LATERAL): ArranjoDoMural {
  if (!temLateral) return 'sem';
  if (area === null || !(area > 0)) return 'medindo';
  // Meio pixel abaixo do bloco é arredondamento do `onLayout`, não falta de espaço.
  return area >= limite - 0.5 ? 'lado' : 'topo';
}

interface Fonte<T> { dados?: T; erro?: unknown }
interface Posicao { posicao: number; participantes: number; treinosConcluidos: number }

export const TEXTO_SEM_NUMEROS = 'Treine para entrar no ranking';
export const TEXTO_NUMEROS_INDISPONIVEIS = 'Números indisponíveis';

/**
 * `com`: há posição (com treino) ou conquista, e `texto` é a linha da faixa; `sem`: nenhum número, e `texto` é o convite
 * neutro ou o aviso de indisponível.
 */
export type EstadoDosNumeros<P> = { tipo: 'carregando' } | { tipo: 'com'; posicao: P | undefined; texto: string } | { tipo: 'sem'; texto: string };

/**
 * Os números do aluno no mural, a mesma regra na faixa do topo e na coluna ao lado. Com dado, só o que existe ("2º de 12 ·
 * 4 conquistas", "4 conquistas", "2º de 12"; a posição só conta com treino concluído, nunca "1º de 1" de quem não treinou).
 * Sem dado: carregando enquanto alguma leitura não respondeu; leitura com falha ou sem rede, "Números indisponíveis" (nunca
 * "treine" por falha); respondeu sem treino e sem conquista, "Treine para entrar no ranking".
 */
export function estadoDosNumeros<P extends Posicao>(ranking: Fonte<P>, conquistas: Fonte<readonly unknown[]>, conectado = true): EstadoDosNumeros<P> {
  const posicao = ranking.dados && ranking.dados.treinosConcluidos > 0 ? ranking.dados : undefined;
  const texto = textoDaFaixaDosNumeros(posicao, conquistas.dados?.length ?? 0);
  if (texto) return { tipo: 'com', posicao, texto };
  const esperando = (f: Fonte<unknown>) => f.dados === undefined && f.erro === undefined;
  if (conectado && (esperando(ranking) || esperando(conquistas))) return { tipo: 'carregando' };
  const falhou = !conectado || (!ranking.dados && ranking.erro !== undefined) || conquistas.erro !== undefined;
  return { tipo: 'sem', texto: falhou ? TEXTO_NUMEROS_INDISPONIVEIS : TEXTO_SEM_NUMEROS };
}

/** Altura da faixa no tamanho padrão do texto: o alvo de toque de 44 mais o respiro da borda. */
export const ALTURA_BASE_DA_FAIXA = 56;

/**
 * Altura reservada da faixa para a escala do texto (a do sistema vezes o "Tamanho do texto" do app), igual em todos os
 * estados: 56 × escala cabe as duas linhas do texto (2 × 21 × escala, mais 2 px de borda) com folga em qualquer escala.
 * Nunca abaixo do alvo de toque (44): o texto Pequeno (0,9) com a fonte do sistema reduzida daria menos.
 */
export const alturaDaFaixa = (escala: number): number => Math.max(ALVO_TOQUE, Math.round(ALTURA_BASE_DA_FAIXA * escala));

/**
 * "Ver conquistas ›" (sempre visível) desce para a linha de baixo, dentro da mesma altura, quando a faixa é estreita para a
 * escala: ao lado, o texto teria pouco lugar e passaria de duas linhas.
 */
export const rotuloEmbaixo = (largura: number, escala: number): boolean => largura < 340 * escala;

/** A faixa de uma linha do topo: "2º de 12 · 4 conquistas" (só o que existe). */
export function textoDaFaixaDosNumeros(ranking: { posicao: number; participantes: number } | undefined, conquistas: number): string {
  const partes = [
    ranking ? `${ranking.posicao}º de ${ranking.participantes}` : null,
    conquistas > 0 ? (conquistas === 1 ? '1 conquista' : `${conquistas} conquistas`) : null,
  ];
  return partes.filter(Boolean).join(' · ');
}

/** Conquistas que cabem na coluna do aluno; as demais ficam na aba Conquistas ("Ver todas as conquistas"). */
export const CONQUISTAS_NA_LATERAL = 3;

/** As mais recentes primeiro, até `limite`, e quantas ficaram de fora. */
export function conquistasRecentes(lista: readonly ConquistaDoAluno[], limite = CONQUISTAS_NA_LATERAL): { itens: ConquistaDoAluno[]; aMais: number } {
  const ordenadas = [...lista].sort((a, b) => Date.parse(b.conquistadaEm) - Date.parse(a.conquistadaEm));
  return { itens: ordenadas.slice(0, limite), aMais: Math.max(0, lista.length - limite) };
}
