import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { linhasDaGrade } from '../dominio/gradeDeIndicadores';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Texto } from './Texto';

export interface ItemComIcone {
  icone: LucideIcon;
  /** Uma frase curta; pode levar um link no meio (o "Cobranças" do "Quem recebe e por onde"). */
  texto: ReactNode;
}

/** O vão entre as colunas e entre as linhas (o `VAO_DAS_COLUNAS` dos Lembretes, onde a peça nasceu). */
const VAO = espaco(3);

/**
 * Lista de regras curtas, cada uma com um ícone `textoSuave` à esquerda (nasceu no "Quem recebe e por onde" dos Lembretes,
 * 28/11; peça compartilhada desde 11/12, também no "Como funciona" da InfinitePay). `colunas` vem de quem usa, já no primeiro
 * desenho (pela largura da área, nunca medida aqui: a lista não salta de uma coluna para várias). Em 2 ou 4 colunas cada linha
 * divide a largura toda (`linhasDaGrade`: 5 em 4 colunas = 3 + 2) e os itens da linha ficam com a mesma altura; em 1, um
 * embaixo do outro. `role="list"`: o leitor de tela anuncia quantos itens são.
 */
export function ListaComIcones({ itens, colunas = 1 }: { itens: readonly ItemComIcone[]; colunas?: 1 | 2 | 4 }) {
  const celulas = itens.map((item, i) => <Item key={i} icone={item.icone}>{item.texto}</Item>);
  if (colunas === 1) return <View role="list" style={estilos.pilha}>{celulas}</View>;
  const tamanhos = linhasDaGrade(celulas.length, colunas);
  const inicios = tamanhos.map((_, i) => tamanhos.slice(0, i).reduce((soma, n) => soma + n, 0));
  return (
    <View role="list" style={estilos.pilha}>
      {tamanhos.map((n, i) => (
        <View key={i} style={estilos.linha}>
          {celulas.slice(inicios[i], inicios[i] + n).map((celula, j) => <View key={j} style={estilos.celula}>{celula}</View>)}
        </View>
      ))}
    </View>
  );
}

function Item({ icone: Icone, children }: { icone: LucideIcon; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View role="listitem" style={estilos.item}>
      <Icone size={18} color={cores.textoSuave} aria-hidden />
      <Texto variante="pequeno" style={estilos.texto}>{children}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: VAO },
  linha: { flexDirection: 'row', alignItems: 'stretch', gap: VAO },
  celula: { flex: 1, minWidth: 0 },
  item: { flexDirection: 'row', gap: espaco(1.5), alignItems: 'flex-start' },
  texto: { flex: 1, minWidth: 0 },
});
