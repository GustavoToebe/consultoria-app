import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colunasDoGrupo, VAO_DOS_CARTOES_DA_REGRA } from '../../dominio/regrasDeAtencao';
import { espaco } from '../../tema/tokens';
import { Grade } from '../../ui/Grade';
import { Texto } from '../../ui/Texto';

/**
 * Título de uma seção de Configurações › Regras de atenção (07/12): o sobretítulo de grupo (`secao`, h2), o mesmo nos grupos
 * de regras e em "Exceções por aluno". Fica diferente do título do cartão (h3, 16 px) pela caixa e pela cor, não pelo tamanho.
 */
export function SecaoDasRegras({ titulo, testID, children }: { titulo: string; testID?: string; children: ReactNode }) {
  // `flexGrow`: na última linha (Exceções | Como funciona) a seção enche a altura da linha e o cartão dela desce até a base.
  return (
    <View testID={testID} style={estilos.secao}>
      <Texto variante="secao" nivel={2}>{titulo}</Texto>
      {children}
    </View>
  );
}

/**
 * Um grupo de regras: o título e os cartões numa `Grade` que mede a própria largura (`colunasDoGrupo`: cabem quantos cartões
 * de 280, nunca mais colunas que cartões). `ultimaLinha="esticar"`: cada linha divide a largura toda, sem célula vazia; os
 * cartões da mesma linha ficam com a mesma altura (a célula estica e o cartão cresce com ela).
 */
export function GrupoDeRegras({ id, titulo, cartoes }: { id: string; titulo: string; cartoes: ReactNode[] }) {
  return (
    <SecaoDasRegras titulo={titulo} testID={`grupo-${id}`}>
      <Grade colunas={(largura) => colunasDoGrupo(largura, cartoes.length)} gap={VAO_DOS_CARTOES_DA_REGRA} ultimaLinha="esticar">{cartoes}</Grade>
    </SecaoDasRegras>
  );
}

const estilos = StyleSheet.create({
  // 12 entre o título e os cartões; entre uma seção e a outra, 32 (o `gap` de quem as empilha).
  secao: { gap: espaco(1.5), flexGrow: 1 },
});
