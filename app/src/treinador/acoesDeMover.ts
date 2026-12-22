import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react-native';

import type { AcaoDoMenu } from './FolhaDeAcoes';

/** "Mover para…" (22/12): escolher a posição de uma vez. `nomes`: quem está em cada posição, na ordem da lista. */
interface MoverPara { posicao: number; total: number; aoMoverPara: (para: number) => void; nomes?: readonly string[] }

/**
 * "Mover para cima" e "Mover para baixo" do ⋯ de um item de lista: a alternativa sem arrastar ao arrastar pela alça (WCAG
 * 2.5.7) e o caminho do teclado (arrastar, 18/11). Na ponta da lista a ação que não cabe some. O nome acessível começa
 * pelo texto visível e traz o "Subir X"/"Descer X" de antes no detalhe (WCAG 2.5.3, o nome contém o rótulo visível). Com
 * `aoMoverPara` (o mesmo soltar do arraste, com aviso e Desfazer), também "Mover para…".
 */
export function acoesDeMover({ nome, posicao, total, aoMover, aoMoverPara, nomes }: { nome: string; aoMover: (delta: -1 | 1) => void } & Omit<MoverPara, 'aoMoverPara'> & Partial<MoverPara>): AcaoDoMenu[] {
  const acoes: (AcaoDoMenu | null)[] = [
    posicao > 0 ? { rotulo: 'Mover para cima', detalhe: `Subir ${nome} uma posição.`, Icone: ArrowUp, aoTocar: () => aoMover(-1) } : null,
    posicao < total - 1 ? { rotulo: 'Mover para baixo', detalhe: `Descer ${nome} uma posição.`, Icone: ArrowDown, aoTocar: () => aoMover(1) } : null,
    aoMoverPara ? acaoMoverPara({ posicao, total, aoMoverPara, nomes }) : null,
  ];
  return acoes.filter((a): a is AcaoDoMenu => a !== null);
}

/** O "Mover para…" sozinho, para quem tem outros nomes para andar uma casa (sessões, opções, variações). Nada com um item só. */
export function acaoMoverPara({ posicao, total, aoMoverPara, nomes }: MoverPara): AcaoDoMenu | null {
  if (total < 2) return null;
  return {
    rotulo: 'Mover para…', detalhe: 'Escolher a posição na lista.', Icone: ArrowUpDown, aoTocar: () => undefined,
    opcoes: Array.from({ length: total }, (_, i) => ({
      rotulo: `Posição ${i + 1}`, detalhe: i === posicao ? 'Posição atual' : nomes?.[i] ? `Agora: ${nomes[i]}` : undefined, desabilitado: i === posicao, aoTocar: () => aoMoverPara(i),
    })),
  };
}
