import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { PatenteDoAluno } from '../api/gamificacaoTipos';
import type { FaceDaPatente } from '../dominio/comemoracaoDaPatente';
import { barrasDoNumero, caminho, estrela, facetas, MIOLO, pontosDaPatente } from '../dominio/desenhoDaPatente';
import { nomeDaPatente } from '../dominio/gamificacao';
import { BRANCO_DA_LUZ, CLARO_DA_PATENTE, LUZ_DA_PATENTE, PEDRA_DA_PATENTE, PRETO_DA_SOMBRA } from '../tema/tokens';

/** Um `id` por desenho, próprio para `url(#...)`: dois símbolos na mesma página não dividem o degradê. */
export const useIdDaTinta = (): string => `p${useId().replace(/\W/g, '')}`;

/** O número romano em barras (não depende de fonte); a Lenda tem a estrela. */
export function NumeroDaPatente({ patente: { codigo, divisao } }: { patente: FaceDaPatente }) {
  if (codigo === 'LENDA') return <Path d={estrela(0, 1, 17)} fill={BRANCO_DA_LUZ} />;
  return barrasDoNumero(divisao ?? 0).map((x) => <Rect key={x} x={x} y={-10.7} width={4.8} height={21.4} fill={BRANCO_DA_LUZ} />);
}

/**
 * O símbolo lapidado, com raio 48 em volta de (0, 0), para usar dentro de um `Svg` maior (enfeites, tela cheia, cartão dos
 * Stories). `semNumero`: só a pedra.
 */
export function DesenhoDaPatente({ patente, semNumero = false }: { patente: FaceDaPatente; semNumero?: boolean }) {
  const id = useIdDaTinta();
  const { codigo } = patente;
  const [cor, luz] = [PEDRA_DA_PATENTE[codigo], LUZ_DA_PATENTE[codigo]];
  const [fora, miolo] = [caminho(pontosDaPatente(codigo)), caminho(pontosDaPatente(codigo, MIOLO))];
  return (
    <>
      <Defs>
        <LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={-30} y1={-34} x2={26} y2={34}>
          <Stop offset={0} stopColor={luz} stopOpacity={0.55} />
          <Stop offset={0.55} stopColor={luz} stopOpacity={0.06} />
          <Stop offset={1} stopColor={PRETO_DA_SOMBRA} stopOpacity={0.25} />
        </LinearGradient>
      </Defs>
      <Path d={fora} fill={cor} />
      {facetas(codigo).map((f) => (
        <Path key={f.d} d={f.d} fill={f.luz > 0 ? luz : PRETO_DA_SOMBRA} fillOpacity={f.luz > 0 ? 0.5 * f.luz : -0.34 * f.luz} />
      ))}
      <Path d={miolo} fill={cor} />
      <Path d={miolo} fill={`url(#${id})`} stroke={CLARO_DA_PATENTE[codigo]} strokeOpacity={0.55} strokeWidth={0.9} />
      <Path d={fora} fill="none" stroke={luz} strokeWidth={2} strokeLinejoin="round" />
      {semNumero ? null : <NumeroDaPatente patente={patente} />}
    </>
  );
}

/**
 * O desenho da patente, com a divisão em romano no meio. Sem `rotulado` é decorativo (o nome está escrito ao lado); com
 * `rotulado`, leva o nome para o leitor de tela.
 */
export function Patente({ patente, tamanho = 64, rotulado = false }: { patente: PatenteDoAluno; tamanho?: number; rotulado?: boolean }) {
  return (
    <View
      aria-hidden={!rotulado}
      accessible={rotulado}
      accessibilityRole={rotulado ? 'image' : undefined}
      accessibilityLabel={rotulado ? `Patente ${nomeDaPatente(patente)}` : undefined}
      style={{ width: tamanho, height: tamanho }}
    >
      <Svg width={tamanho} height={tamanho} viewBox="-50 -50 100 100">
        <DesenhoDaPatente patente={patente} />
      </Svg>
    </View>
  );
}
