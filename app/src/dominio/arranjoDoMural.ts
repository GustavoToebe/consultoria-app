import type { ResumoDaGamificacao } from '../api/gamificacaoTipos';
import { ALVO_TOQUE } from '../tema/tokens';
import { nomeDaPatente, textoDoXp } from './gamificacao';

/**
 * Arranjo do mural em tela larga (decisão 3 de `docs/planos/tela-larga-revisao-2.md`, 24/11), o mesmo no treinador e no
 * aluno: o feed numa coluna de leitura de ~720 px e, ao lado, uma coluna de apoio (treinador: "Fixados" e "Enquetes
 * abertas"; aluno: o cartão "Sua patente"), fixa ao rolar na web. A medida é a da própria área do mural (o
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

export const TEXTO_NUMEROS_INDISPONIVEIS = 'Patente indisponível';

/** `com`: `texto` é a linha da faixa ("Bronze II · 420 XP"); `sem`: o aviso de indisponível. */
export type EstadoDosNumeros = { tipo: 'carregando' } | { tipo: 'com' | 'sem'; texto: string };

/**
 * A patente do aluno na faixa do mural. Com dado, a patente e o XP; sem dado, carregando enquanto a leitura não respondeu e
 * "Patente indisponível" na falha ou sem rede.
 */
export function estadoDosNumeros(resumo: Fonte<Pick<ResumoDaGamificacao, 'patente' | 'xp'>>, conectado = true): EstadoDosNumeros {
  if (resumo.dados) return { tipo: 'com', texto: `${nomeDaPatente(resumo.dados.patente)} · ${textoDoXp(resumo.dados.xp)}` };
  if (conectado && resumo.erro === undefined) return { tipo: 'carregando' };
  return { tipo: 'sem', texto: TEXTO_NUMEROS_INDISPONIVEIS };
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
