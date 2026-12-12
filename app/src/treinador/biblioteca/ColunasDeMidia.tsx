import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';

/** As peças de uma coluna do bloco "Vídeo e imagem", na ordem: rótulo, mídia 16:9, linha de ação e dicas. */
export interface PecasDaMidia {
  rotulo: string;
  midia: ReactNode;
  /** O campo do link ou os botões da imagem; nulo quando não há ação (exercício novo, sem permissão). */
  acao: ReactNode;
  dicas: ReactNode;
}

/**
 * "Vídeo e imagem" da folha do exercício (pedido de 11/12): as duas colunas com a mesma estrutura e as linhas alinhadas
 * entre si. Lado a lado, o bloco é montado linha a linha (rótulos · mídias 16:9 · ações · dicas), então cada linha tem a
 * mesma altura nas duas colunas: as ações ficam pela base (a caixa do link e o botão da imagem na mesma linha, os dois com
 * 44, com o rótulo do campo em cima) e as dicas, num poço suave, terminam juntas na da dica mais longa, sem vão embaixo
 * da outra. Na folha estreita, empilhadas: a primeira coluna inteira e depois a segunda.
 */
export function ColunasDeMidia({ emColunas, colunas }: { emColunas: boolean; colunas: readonly PecasDaMidia[] }) {
  const { cores } = useTema();
  const rotulo = (c: PecasDaMidia) => <Texto variante="rotulo" cor={cores.texto}>{c.rotulo}</Texto>;
  const dicas = (c: PecasDaMidia) => <View style={[estilos.dicas, { backgroundColor: cores.superficie2 }]}>{c.dicas}</View>;
  if (!emColunas) {
    return (
      <View style={estilos.empilhadas}>
        {colunas.map((c) => (
          <View key={c.rotulo} style={estilos.coluna}>
            {rotulo(c)}{c.midia}{c.acao}{dicas(c)}
          </View>
        ))}
      </View>
    );
  }
  const linha = (peca: (c: PecasDaMidia) => ReactNode, alinhar?: object) => (
    <View style={[estilos.linha, alinhar]}>
      {colunas.map((c) => <View key={c.rotulo} style={estilos.celula}>{peca(c)}</View>)}
    </View>
  );
  return (
    <View style={estilos.coluna}>
      {linha(rotulo)}
      {linha((c) => c.midia)}
      {colunas.some((c) => c.acao) ? linha((c) => c.acao, estilos.pelaBase) : null}
      {linha(dicas, estilos.esticar)}
    </View>
  );
}

export const estilosDaMidia = StyleSheet.create({
  /** A área da mídia sem mídia (o placeholder): tracejada, 16:9, o ícone no meio. */
  vazia: {
    width: '100%', aspectRatio: 16 / 9, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderRadius: RAIO,
  },
  /** O círculo do ícone no meio da área vazia (o play do vídeo, a imagem da imagem). */
  icone: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

const estilos = StyleSheet.create({
  empilhadas: { gap: espaco(3) },
  coluna: { gap: espaco(1) },
  linha: { flexDirection: 'row', gap: espaco(2) },
  celula: { flex: 1, minWidth: 0 },
  pelaBase: { alignItems: 'flex-end' },
  esticar: { alignItems: 'stretch' },
  dicas: { flexGrow: 1, gap: espaco(0.5), paddingVertical: espaco(1), paddingHorizontal: espaco(1.5), borderRadius: RAIO_CONTROLE },
});
