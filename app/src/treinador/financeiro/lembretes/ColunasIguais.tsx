import { Children, isValidElement, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { linhasDaGrade } from '../../../dominio/gradeDeIndicadores';

/**
 * Linhas de colunas iguais com o número de colunas decidido por quem chama, já no primeiro desenho (a largura vem da área da
 * `Tela`, medida antes de os dados chegarem). A `ui/Grade` mede a própria largura depois da primeira pintura e a aba nascia
 * empilhada e saltava para colunas (a "piscada" já corrigida em 30/11). Cada linha divide a largura toda (`linhasDaGrade`:
 * 5 em 4 colunas = 3 + 2) e os itens da linha esticam até a mesma altura. Uma coluna: um embaixo do outro.
 * Local de propósito: se outra tela precisar, a `Grade` ganha uma largura de fora (sugestão para o design system).
 */
export function ColunasIguais({ colunas, gap, children }: { colunas: number; gap: number; children: ReactNode }) {
  const itens = Children.toArray(children);
  if (colunas <= 1) return <View style={{ gap }}>{itens}</View>;
  const tamanhos = linhasDaGrade(itens.length, colunas);
  const inicios = tamanhos.map((_, i) => tamanhos.slice(0, i).reduce((soma, n) => soma + n, 0));
  return (
    <View style={{ gap }}>
      {tamanhos.map((n, i) => (
        <View key={i} style={[estilos.linha, { gap }]}>
          {itens.slice(inicios[i], inicios[i] + n).map((item, j) => (
            <View key={isValidElement(item) && item.key !== null ? item.key : j} style={estilos.celula}>{item}</View>
          ))}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'stretch' },
  celula: { flex: 1, minWidth: 0 },
});
