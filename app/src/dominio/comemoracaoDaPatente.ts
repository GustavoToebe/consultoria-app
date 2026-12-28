import type { FimDeTemporada, PatenteDoAluno, Rank } from '../api/gamificacaoTipos';
import { nomeDaPatente, progressoDaPatente, textoDoFimDaTemporada, textoDoXp } from './gamificacao';

/** A subida de patente (23/12): os tempos, os enfeites, os limites e os textos. Quem diz que subiu é a API. Tempos em segundos. */

export type CodigoDaPatente = PatenteDoAluno['codigo'];
/** O que basta para desenhar o símbolo. */
export type FaceDaPatente = Pick<PatenteDoAluno, 'codigo' | 'divisao'>;
export type Trecho = readonly [inicio: number, fim: number];

export const TEMPO_DA_BARRA = 0.8;
/** XP que faltam para a barra pulsar e o texto virar "Falta pouco". */
export const XP_DO_FALTA_POUCO = 20;

/** Subiu de divisão, dentro do "Mandou bem!". `troca` é o anel, o pulo do número e a vibração. */
export const TEMPOS_DA_DIVISAO = { enche: [0, 0.6], treme: [0.5, 0.9], troca: 0.9, recomeca: [1, 1.6], fim: 1.6 } as const;

export interface TemposDaPatente {
  enche: Trecho; carrega: Trecho; estoura: number; tremeATela: Trecho; pedacos: Trecho;
  chega: Trecho; abre: Trecho; nome: Trecho; brilho: number; recomeca: Trecho; fim: number;
}

const TEMPOS: TemposDaPatente = {
  enche: [0, 0.5], carrega: [0.4, 1.1], estoura: 1.1, tremeATela: [1.1, 1.4], pedacos: [1.1, 2.1],
  chega: [1.15, 1.7], abre: [1.5, 2.1], nome: [1.7, 2.2], brilho: 2, recomeca: [2, 2.6], fim: 3.2,
};
const FIM_DA_LENDA = 4.5;
/** O clarão é um só e curto, em qualquer patente. */
export const DURACAO_DO_CLARAO = 0.32;
/** Os botões aparecem aqui, mesmo com a animação correndo: ninguém é obrigado a assistir. */
export const BOTOES_EM = 1.2;

/** A Lenda é a mesma sequência, mais longa; o tremor da tela (0,3 s) e os pedaços (1 s) não esticam. */
export function temposDaPatente(codigo: CodigoDaPatente): TemposDaPatente {
  if (codigo !== 'LENDA') return TEMPOS;
  const fator = FIM_DA_LENDA / TEMPOS.fim;
  const t = (s: number) => Math.round(s * fator * 100) / 100;
  const trecho = ([a, b]: Trecho): Trecho => [t(a), t(b)];
  const estoura = t(TEMPOS.estoura);
  return {
    enche: trecho(TEMPOS.enche), carrega: trecho(TEMPOS.carrega), estoura, tremeATela: [estoura, estoura + 0.3], pedacos: [estoura, estoura + 1],
    chega: trecho(TEMPOS.chega), abre: trecho(TEMPOS.abre), nome: trecho(TEMPOS.nome), brilho: t(TEMPOS.brilho), recomeca: trecho(TEMPOS.recomeca),
    fim: FIM_DA_LENDA,
  };
}

export type Enfeite = 'anel' | 'louros' | 'estrelas' | 'asas' | 'cristais' | 'coroa' | 'orbita' | 'fogo';

/** Cada patente é mais épica que a anterior. `penas`: quantas em cada asa. Ferro é o começo, sem enfeite. */
export const ENFEITES_DA_PATENTE: Record<CodigoDaPatente, { tem: readonly Enfeite[]; penas: number }> = {
  FERRO: { tem: [], penas: 0 },
  BRONZE: { tem: ['anel'], penas: 0 },
  PRATA: { tem: ['louros'], penas: 0 },
  OURO: { tem: ['louros', 'estrelas'], penas: 0 },
  PLATINA: { tem: ['asas', 'cristais'], penas: 4 },
  DIAMANTE: { tem: ['asas', 'cristais', 'orbita'], penas: 5 },
  MESTRE: { tem: ['asas', 'coroa', 'orbita'], penas: 6 },
  LENDA: { tem: ['louros', 'asas', 'coroa', 'orbita', 'fogo'], penas: 7 },
};

/** Até 40 partículas na tela, 20 em aparelho fraco ou janela pequena. Os riscos vêm antes do estouro; o resto, depois. */
export const LIMITE_DE_PARTICULAS = { todas: 40, poucas: 20 } as const;
export interface Particulas { riscos: number; pontos: number; cintilacoes: number; orbita: number; chamas: number }
export function particulasDe(codigo: CodigoDaPatente, poucas: boolean): Particulas {
  const limite = LIMITE_DE_PARTICULAS[poucas ? 'poucas' : 'todas'];
  const { tem } = ENFEITES_DA_PATENTE[codigo];
  const parte = (enfeite: Enfeite, fatia: number) => (tem.includes(enfeite) ? Math.round(limite * fatia) : 0);
  const [orbita, chamas] = [parte('orbita', 0.25), parte('fogo', 0.3)];
  const cintilacoes = Math.floor((limite - orbita - chamas) * 0.4);
  return { riscos: limite, orbita, chamas, cintilacoes, pontos: limite - orbita - chamas - cintilacoes };
}

export const subiuDeDivisao = (de: FaceDaPatente, para: FaceDaPatente): boolean => de.codigo === para.codigo;

const ORDEM: readonly (readonly [CodigoDaPatente, string])[] = [
  ['FERRO', 'Ferro'], ['BRONZE', 'Bronze'], ['PRATA', 'Prata'], ['OURO', 'Ouro'], ['PLATINA', 'Platina'], ['DIAMANTE', 'Diamante'], ['MESTRE', 'Mestre'], ['LENDA', 'Lenda'],
];

/** O símbolo que racha ao rever a animação; no primeiro degrau, ele mesmo. */
export function degrauAnterior({ codigo, nome, divisao }: Rank): FaceDaPatente & { nome: string } {
  if (divisao && divisao < 3) return { codigo, nome, divisao: divisao + 1 };
  const antes = ORDEM[ORDEM.findIndex(([c]) => c === codigo) - 1];
  return antes ? { codigo: antes[0], nome: antes[1], divisao: 1 } : { codigo, nome, divisao };
}

/** Quanto da barra está cheio, de 0 a 1; na Lenda, cheia. */
export const fracaoDaBarra = (xp: number, p: Pick<PatenteDoAluno, 'inicio' | 'proximo'>): number =>
  p.proximo ? Math.min(1, Math.max(0, (xp - p.inicio) / (p.proximo - p.inicio))) : 1;

/** "Falta pouco: 20 XP para Bronze I"; nulo quando falta mais que isso ou na Lenda. */
export function faltaPouco(xp: number, patente: PatenteDoAluno, seguinte?: PatenteDoAluno | null): string | null {
  if (!patente.proximo || !seguinte) return null;
  const faltam = patente.proximo - xp;
  return faltam > 0 && faltam <= XP_DO_FALTA_POUCO ? `Falta pouco: ${textoDoXp(faltam)} para ${nomeDaPatente(seguinte)}` : null;
}

export const textoDaDivisao = (para: PatenteDoAluno): string => `Você subiu para ${nomeDaPatente(para)}`;

/** "à Prata", "ao Ouro", "a Mestre": o mesmo artigo do aviso do sino (`Patente.chegada` na API). */
const ARTIGO: Record<CodigoDaPatente, string> = {
  FERRO: 'ao', BRONZE: 'ao', PRATA: 'à', OURO: 'ao', PLATINA: 'à', DIAMANTE: 'ao', MESTRE: 'a', LENDA: 'à',
};

/** A tela cheia: a linha de cima, o nome grande, o que falta e a frase inteira do leitor de tela. */
export function textosDaPatente(para: PatenteDoAluno, xp: number, seguinte?: PatenteDoAluno | null) {
  const nome = nomeDaPatente(para);
  if (para.codigo === 'LENDA') return { antes: 'Você é', nome, falta: 'É a patente mais alta.', falado: 'Você é Lenda. É a patente mais alta.' };
  const falta = progressoDaPatente(xp, para, seguinte).texto;
  return { antes: 'Você chegou à patente', nome, falta, falado: `Você chegou ${ARTIGO[para.codigo]} ${nome}. ${falta}.` };
}

/** O fim da temporada em dois passos: o rank final e a temporada nova. */
export function textosDoFimDeTemporada({ encerrada, nova }: FimDeTemporada) {
  const nome = nomeDaPatente(encerrada.rank);
  const recomeco = 'Todo mundo recomeçou em Ferro III, com 0 XP.';
  const fim = `${textoDoFimDaTemporada(nova)}.`;
  return {
    encerrada: { antes: `${encerrada.nome} encerrada`, nome, falta: 'Seu rank final', falado: `${encerrada.nome} encerrada. Seu rank final: ${nome}.` },
    nova: {
      antes: 'Nova temporada', nome: nova.nome, recomeco, fim,
      moldura: `Durante ela, a moldura de ${nome} fica liberada para a sua foto, em Meu perfil.`,
      falado: `Nova temporada: ${nova.nome}. ${recomeco} ${fim}`,
    },
  };
}

/** O cartão dos Stories: só o primeiro nome e a patente. */
export function textosDoCartaoDaPatente(para: PatenteDoAluno, primeiroNome: string): { antes: string; nome: string } {
  const quem = primeiroNome || 'Eu';
  if (para.codigo === 'LENDA') return { antes: primeiroNome ? `${quem} é` : 'Eu sou', nome: 'Lenda' };
  return { antes: `${quem} ${primeiroNome ? 'chegou' : 'cheguei'} ${ARTIGO[para.codigo]}`, nome: nomeDaPatente(para) };
}
