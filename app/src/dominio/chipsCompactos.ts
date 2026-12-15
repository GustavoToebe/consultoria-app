import { diaNoComecoDoNome } from './prescritoDaAtualizacao';

/**
 * Chips compactos dos dias na "Prescrição no envio" (passo 4 de `docs/planos/chips-prescricao-no-envio.md`): quando os
 * chips completos não cabem todos na faixa, todos viram "dia + contagem" juntos ("Qui" e a caixinha do 6).
 */

/** Folga de arredondamento das medidas (frações de pixel do layout), não uma largura de troca. */
const ARREDONDAMENTO = 1;

/**
 * Compacta quando a largura medida dos chips completos passa da faixa. Sem as duas medidas, completo (o completo é
 * desenhado uma vez para ser medido). Só a largura do completo entra na conta, e ela não depende da faixa: não oscila.
 */
export function compactarChips(larguraCompleta: number | null, larguraDaFaixa: number | null): boolean {
  if (larguraCompleta == null || larguraDaFaixa == null) return false;
  return larguraCompleta > larguraDaFaixa + ARREDONDAMENTO;
}

const CONECTIVOS = new Set(['e', 'de', 'da', 'do', 'das', 'dos', 'com', 'a', 'o']);

/**
 * Rótulo curto de uma sessão sem dia (nem fixo, nem no começo do nome): a letra da divisão no fim do nome ("Treino A" →
 * "A", "Upper A1" → "A1"); senão as iniciais de até 3 palavras ("Full Body 1" → "FB1", "Peito e tríceps" → "PT"); uma
 * palavra só, as 3 primeiras letras ("Inferiores" → "Inf").
 */
export function rotuloCurtoDoNome(nome: string): string {
  const palavras = nome.match(/[\p{L}\p{N}]+/gu) ?? [];
  const ultima = palavras.at(-1);
  if (ultima && /^[A-Z]\d{0,2}$/.test(ultima)) return ultima;
  const fortes = palavras.filter((p) => !CONECTIVOS.has(p.toLocaleLowerCase('pt-BR')));
  if (fortes.length === 0) return nome.trim().slice(0, 3);
  if (fortes.length === 1) return [...fortes[0]].slice(0, 3).join('');
  return fortes.slice(0, 3).map((p) => [...p][0].toLocaleUpperCase('pt-BR')).join('');
}

/**
 * Rótulos compactos dos dias, na ordem do plano: o dia curto (fixo ou no começo do nome), senão `rotuloCurtoDoNome`. Se
 * dois se repetem, todos viram a posição ("S1"…"Sn"): chips iguais não diriam qual é qual.
 */
export function rotulosCompactosDosDias(dias: { dia: string | null; nome: string }[]): string[] {
  const rotulos = dias.map((d) => d.dia ?? diaNoComecoDoNome(d.nome) ?? rotuloCurtoDoNome(d.nome));
  return new Set(rotulos).size === rotulos.length ? rotulos : rotulos.map((_, i) => `S${i + 1}`);
}
