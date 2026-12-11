import { ehPadrao, fotoGirada, janelaNaFoto, limitarAjuste, type Enquadramento, type Geometria, type Recorte, type Tamanho } from './enquadramento';

/**
 * Foto de perfil do aluno (opcional, reunião de 17/10): regras puras. A foto é pequena (fica no banco): o app reduz a
 * 512 px e o servidor recusa acima de 1024 px ou 300 KB. Sem foto, o círculo mostra as iniciais.
 */
export const LIMITES_FOTO_PERFIL = {
  /** Lados tentados, do maior para o menor, até caber em `bytesMaximo`. */
  lados: [512, 384, 256],
  /** O mesmo teto do servidor (`FotoPerfilService.BYTES_MAXIMO`). */
  bytesMaximo: 300_000,
} as const;

/** Círculo ao lado do nome, no cabeçalho da ficha (18/11): 56 px em qualquer largura, acima do alvo de toque de 44. */
export const TAMANHO_FOTO_FICHA = 56;

/**
 * Como a equipe troca a foto no círculo do cabeçalho da ficha (modal de 11/12): `canto` (a câmera pequena no canto só no
 * hover e no foco, e o modal "Foto de perfil" traz as ações) ou `nenhuma` (o modal só mostra a foto).
 */
export type EdicaoDaFotoNaFicha = 'nenhuma' | 'canto';

export interface FotoNaFicha {
  tamanho: number;
  edicao: EdicaoDaFotoNaFicha;
  /** Remover só aparece quando se sabe que há foto (`temFoto` nulo = ainda baixando). */
  lixeira: boolean;
  /** O círculo é o botão "Ver foto de perfil": quem edita, sempre; quem só vê, quando há foto (as iniciais não abrem nada). */
  abre: boolean;
}

/** Regra do círculo do cabeçalho da ficha. Edita quem tem `ALUNO_ALTERAR` em aluno não anonimizado. */
export function fotoNaFicha(o: { podeAlterar: boolean; anonimizado: boolean; temFoto: boolean | null }): FotoNaFicha {
  const tamanho = TAMANHO_FOTO_FICHA;
  if (!o.podeAlterar || o.anonimizado) return { tamanho, edicao: 'nenhuma', lixeira: false, abre: o.temFoto === true };
  return { tamanho, edicao: 'canto', lixeira: o.temFoto === true, abre: true };
}

/**
 * Ajuste da foto nova no formato do avatar (modal de 11/12): o quadro é um quadrado (o círculo mostra o quadrado inteiro),
 * a mesma conta do "Ajustar foto" (`dominio/enquadramento`), mas sem faixa: a foto sempre cobre o quadrado (zoom ≥ 1).
 */
const QUADRO_DO_AVATAR: Tamanho = { largura: 1, altura: 1 };

export function geometriaDoAvatar(foto: Tamanho): Geometria {
  return { foto, quadro: QUADRO_DO_AVATAR };
}

/** Prende no quadrado: zoom de 1 (a foto cobre o quadrado, sem faixa) a 3, e o centro dentro da foto. */
export function limitarNoAvatar(e: Enquadramento, foto: Tamanho): Enquadramento {
  return limitarAjuste({ ...e, zoom: Math.max(1, Number.isFinite(e.zoom) ? e.zoom : 1) }, geometriaDoAvatar(foto));
}

/**
 * O quadrado a recortar, em px inteiros da foto girada, sempre dentro dela. Foto que não é quadrada é recortada mesmo sem
 * ajuste (o centro); `null` só para a foto já quadrada e sem ajuste, que vai como está.
 */
export function recorteDoAvatar(e: Enquadramento, foto: Tamanho): Recorte | null {
  if (!(foto.largura > 0) || !(foto.altura > 0)) return null;
  const preso = limitarNoAvatar(e, foto);
  const girada = fotoGirada(foto, preso.rotacao);
  if (ehPadrao(preso) && girada.largura === girada.altura) return null;
  const j = janelaNaFoto(preso, geometriaDoAvatar(foto));
  const lado = Math.max(1, Math.min(Math.round(j.largura), girada.largura, girada.altura));
  const dentro = (v: number, max: number) => Math.min(Math.max(Math.round(v), 0), max);
  return { rotacao: preso.rotacao, originX: dentro(j.x, girada.largura - lado), originY: dentro(j.y, girada.altura - lado), width: lado, height: lado };
}

/** Até duas iniciais: a do primeiro e a do último nome ("Maria Fictícia Souza" → "MS"). Sem nome, "?". */
export function iniciais(nome: string | null | undefined): string {
  // A inicial é a primeira letra ou dígito de cada parte: "Ana (Aninha)" → "AA", nunca "A(".
  const partes = (nome ?? '').trim().split(/\s+/).map((p) => p.match(/[\p{L}\p{N}]/u)?.[0] ?? '').filter(Boolean);
  if (!partes.length) return '?';
  const primeira = partes[0];
  const ultima = partes.length > 1 ? partes[partes.length - 1] : '';
  return (primeira + ultima).toLocaleUpperCase('pt-BR');
}
