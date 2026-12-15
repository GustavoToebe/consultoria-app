import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colunasDaAlvenaria } from '../dominio/alvenaria';
import { pecasQueEsticam } from '../dominio/pesosMedidos';
import type { Novidade } from './leitura';
import { VAO_DA_GRADE } from './regras';

/** Peso de um cartão na distribuição: fechado vale 1; o aberto pelo link (`?aberta=`) pesa pelo corpo e pelo vídeo. */
export const pesoDoCartao = (n: Novidade, abertaPeloLink: boolean): number =>
  abertaPeloLink ? 1 + Math.ceil(n.corpo.length / 300) + (n.video ? 2 : 0) : 1;

/**
 * Os cartões de um mês em colunas independentes (alvenaria em colunas flex, o desenho de "Aparência e preferências" de
 * 09/12): cada cartão vai, na ordem, para a coluna mais baixa pelo `peso` estimado (`colunasDaAlvenaria`) e fica logo
 * abaixo do de cima, com o vão da grade. O peso não depende de o cartão estar aberto (só do link): abrir ou fechar um cartão
 * só empurra os de baixo na MESMA coluna, sem trocar ninguém de coluna nem abrir buraco. As colunas dividem a largura por
 * igual e todas existem mesmo vazias (mês curto), para as colunas de todos os meses ficarem alinhadas; o último cartão de
 * cada coluna estica até a base da linha (`pecasQueEsticam`), então as colunas terminam juntas. A ordem do Tab e do leitor
 * de tela é a das colunas (de cima para baixo, da esquerda para a direita). Cada coluna leva o testID
 * `coluna-da-grade-<AAAA-MM>-<k>` (o e2e conta as colunas por ele).
 */
export function GradeDoMes({ chave, itens, colunas, peso, children }: {
  /** `AAAA-MM`. */
  chave: string;
  itens: readonly Novidade[];
  colunas: number;
  peso: (n: Novidade) => number;
  children: (n: Novidade, esticar: boolean) => ReactNode;
}) {
  const pesos = itens.map(peso);
  const coluna = colunasDaAlvenaria(pesos, colunas);
  const esticam = colunas > 1 ? pecasQueEsticam(coluna, pesos) : new Set<number>();
  return (
    <View style={estilos.linha}>
      {Array.from({ length: Math.max(1, colunas) }, (_, k) => (
        <View key={k} testID={`coluna-da-grade-${chave}-${k}`} style={estilos.coluna}>
          {itens.map((n, i) => (coluna[i] === k ? children(n, esticam.has(i)) : null))}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Sem `alignItems`: as colunas esticam até a mais alta, e o último cartão de cada uma vai junto.
  linha: { flexDirection: 'row', gap: VAO_DA_GRADE },
  coluna: { flex: 1, minWidth: 0, gap: VAO_DA_GRADE },
});
