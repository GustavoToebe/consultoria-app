import type { ReactNode } from 'react';

import type { NumeroDoCartao } from '../../../dominio/cartaoDoTreino';
import type { ConteudoDoCartao } from '../../../dominio/conteudoDoCartao';
import type { Alfabeto } from '../../../dominio/letreiro';
import type { Familia } from './letra';

/** O que um estilo recebe para desenhar, num cartão de 360 de largura. */
export interface Palco {
  H: number;
  /** Stories; falso = Feed. */
  alto: boolean;
  comFoto: boolean;
  c: ConteudoDoCartao;
  letras: Alfabeto | null;
}

/** A imagem de trás e o que fica por baixo dela. */
export interface ArteDoEstilo {
  /** Sem `-stories`/`-feed`. */
  nome: string;
  /** Cor atrás da imagem: aparece onde ela é transparente e enquanto a foto não vem. */
  base: string;
  /** Cor por cima da imagem, da altura `de` até `ate`: apaga o desenho para a lista ser lida. */
  veu?: { cor: string; opacidade: number; de: number; ate: number };
}

export interface EstiloDesenhado {
  familias: readonly Familia[];
  /** Usa `letras.json`. */
  letras?: true;
  arte: (p: Palco) => ArteDoEstilo;
  Textos: (p: Palco) => ReactNode;
}

const UNIDADE: Record<string, [um: string, varios: string]> = { min: ['minuto', 'minutos'], kg: ['quilo', 'quilos'], lb: ['libra', 'libras'] };

/** "52 min" → 52 e "minutos"; "18" séries → 18 e "séries". */
export function emDuasPartes(n: NumeroDoCartao): { valor: string; unidade: string } {
  const [valor = '', medida] = n.valor.split(' ');
  if (n.rotulo === 'Séries') return { valor: n.valor, unidade: n.valor === '1' ? 'série' : 'séries' };
  const nomes = medida ? UNIDADE[medida] : undefined;
  return nomes ? { valor, unidade: nomes[valor === '1' ? 0 : 1] } : { valor: n.valor, unidade: n.rotulo.toLowerCase() };
}

/** Os centros de um a três números, em volta do meio do cartão. */
export const centrosDosNumeros = (quantos: number, passo: number): number[] => Array.from({ length: quantos }, (_, i) => 180 + (i - (quantos - 1) / 2) * passo);
