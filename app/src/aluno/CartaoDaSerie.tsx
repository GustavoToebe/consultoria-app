import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import type { CorDoTipoDeSerie } from '../dominio/coresDeSerie';
import { espaco } from '../tema/tokens';
import { CamadaDaSerie, fundoDaSerie, useCorDaSerie, usePinturaDaSerie } from '../ui/CamadaDaSerie';
import { LARGURA_DA_FAIXA_DA_SERIE } from '../ui/pinturaDaSerie';

/** Raio da linha fechada da sanfona e do cartão aberto: os da `TabelaDeBlocos` do treinador (linha 12, bloco aberto 14). */
export const RAIO_DA_LINHA = 12;
export const RAIO_DO_CARTAO_ABERTO = 14;

/**
 * A caixa do cartão da série na tela do exercício (25/11): pintada na cor da série (a do tipo ou a de ação, pela
 * preferência "Cor das séries") com a faixa reta à esquerda (`ui/CamadaDaSerie`, a mesma peça das linhas do editor de
 * treino). Sanfona (irmã da `TabelaDeBlocos`): a aberta (`ativa`, a da vez ou a que o aluno tocou, ou a feita em `editando`)
 * leva a borda de ação por cima e o raio de 14; a fechada (`compacto`, pendente ou feita) é uma linha de raio 12; a feita
 * continua na cor (o "feita" é o ✓ verde) e a pendente fica apagada. `rodape` é uma faixa de ponta a ponta na base (a
 * progressão da série feita), com a base arredondada igual à do cartão.
 */
export function CartaoDaSerie({ testID, corDoTipo, feita, ativa, editando = false, compacto = false, rodape, children }: {
  testID: string;
  corDoTipo: CorDoTipoDeSerie | null;
  feita: boolean;
  ativa: boolean;
  editando?: boolean;
  compacto?: boolean;
  rodape?: ReactNode;
  children: ReactNode;
}) {
  const { cores } = useTema();
  const daVez = editando || (ativa && !feita);
  const p = usePinturaDaSerie(useCorDaSerie(corDoTipo).cor, daVez ? 'ATIVA' : feita ? 'CHEIA' : 'APAGADA');
  const raio = compacto ? RAIO_DA_LINHA : RAIO_DO_CARTAO_ABERTO;
  return (
    <View testID={testID} style={[{ borderRadius: raio }, fundoDaSerie(p, cores.superficie)]}>
      <View style={[estilos.corpo, compacto ? estilos.corpoCompacto : null, p.faixa ? { paddingLeft: espaco(1.5) + LARGURA_DA_FAIXA_DA_SERIE } : null]}>{children}</View>
      {rodape ? <View style={{ borderBottomLeftRadius: raio, borderBottomRightRadius: raio, overflow: 'hidden' }}>{rodape}</View> : null}
      <CamadaDaSerie pintura={p} ativa={daVez} raio={raio} testID={testID} />
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { padding: espaco(1.5), gap: espaco(1) },
  corpoCompacto: { paddingVertical: espaco(1) },
});
