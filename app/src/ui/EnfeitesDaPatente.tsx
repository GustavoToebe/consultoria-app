import { Image, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { chamas, CHAMA, COROA, CRISTAIS, estrela, ESTRELAS_DO_OURO, FOLHA, LOURO, metadeDoCristal, ORIGEM_DA_ASA, penas, PONTOS_DO_ANEL, RAIO_DO_ANEL } from '../dominio/desenhoDaPatente';
import { ENFEITES_DA_PATENTE, type CodigoDaPatente, type FaceDaPatente } from '../dominio/comemoracaoDaPatente';
import type { EstiloDoElo } from '../api/gamificacaoTipos';
import { useTema } from '../tema/TemaProvider';
import { CLARO_DA_PATENTE, FOGO_DA_LENDA, LUZ_DA_PATENTE, PEDRA_DA_PATENTE, PRETO_DA_SOMBRA } from '../tema/tokens';
import { DesenhoDaPatente, useArteDoElo, useIdDaTinta } from './Patente';

/**
 * Os enfeites de cada patente (23/12; a tabela está em `dominio/comemoracaoDaPatente` e a geometria em
 * `dominio/desenhoDaPatente`), em volta de (0, 0) como o símbolo. Cada peça serve à tela cheia, que move uma de cada vez, e
 * ao desenho parado (`DesenhoComEnfeites`: "Como funciona", cartão dos Stories e "Reduzir animações"). Tudo decorativo.
 */
export interface Tons { cor: string; luz: string; claro: string }

/** Na tela escura, a luz; sobre cartão claro ela some no branco, então a pedra faz a luz e a luz faz o claro. */
export const tonsDaPatente = (codigo: CodigoDaPatente, fundo: 'ESCURO' | 'CLARO'): Tons => {
  const [cor, luz, claro] = [PEDRA_DA_PATENTE[codigo], LUZ_DA_PATENTE[codigo], CLARO_DA_PATENTE[codigo]];
  return fundo === 'ESCURO' ? { cor, luz, claro } : { cor, luz: cor, claro: luz };
};

/** Degradê no comprimento da peça (caixa dela): `deitado` da esquerda para a direita, senão de baixo para cima. */
export function Tinta({ id, paradas, deitado = false }: { id: string; paradas: readonly (readonly [em: number, cor: string])[]; deitado?: boolean }) {
  return (
    <Defs>
      <LinearGradient id={id} x1="0" y1={deitado ? '0' : '1'} x2={deitado ? '1' : '0'} y2="0">
        {paradas.map(([em, cor]) => <Stop key={em} offset={em} stopColor={cor} />)}
      </LinearGradient>
    </Defs>
  );
}
export const paradasDaFolha = (t: Tons) => [[0, t.luz], [1, t.claro]] as const;
export const paradasDaPena = (t: Tons) => [[0, t.cor], [0.55, t.luz], [1, t.claro]] as const;

/** Um pedaço do ramo com o par de folhas. */
export function ParDeFolhas({ peca, tinta, cor }: { peca: (typeof LOURO)[number]; tinta: string; cor: string }) {
  return (
    <>
      <Path d={peca.ramo} fill="none" stroke={cor} strokeWidth={2} strokeLinecap="round" />
      {peca.folhas.map((g) => <Path key={g} d={FOLHA} transform={`rotate(${g.toFixed(1)})`} fill={`url(#${tinta})`} />)}
    </>
  );
}

export const DesenhoDaPena = ({ d, tinta }: { d: string; tinta: string }) =>
  <Path d={d} fill={`url(#${tinta})`} stroke={PRETO_DA_SOMBRA} strokeOpacity={0.28} strokeWidth={1} />;

export function DesenhoDaCoroa({ codigo, tons }: { codigo: CodigoDaPatente; tons: Tons }) {
  const id = useIdDaTinta();
  const [alto, baixo] = codigo === 'LENDA' ? [FOGO_DA_LENDA.claro, FOGO_DA_LENDA.ouro] : [tons.claro, tons.luz];
  const tinta = `url(#${id})`;
  return (
    <>
      <Tinta id={id} paradas={[[0, baixo], [1, alto]]} />
      <Path d={COROA.corpo} fill={tinta} />
      {COROA.bolas.map(([x, y]) => <Circle key={x} cx={x} cy={y} r={COROA.raioDaBola} fill={alto} />)}
    </>
  );
}

export const DesenhoDoCristal = ({ raio, tons }: { raio: number; tons: Tons }) => (
  <>
    <Path d={metadeDoCristal(raio, 1)} fill={tons.luz} />
    <Path d={metadeDoCristal(raio, -1)} fill={tons.claro} />
  </>
);

/** A patente com os enfeites dela, já abertos. */
export function DesenhoComEnfeites({ patente, tons }: { patente: FaceDaPatente; tons: Tons }) {
  const id = useIdDaTinta();
  const { codigo } = patente;
  const enfeites = ENFEITES_DA_PATENTE[codigo];
  const tem = (e: (typeof enfeites.tem)[number]) => enfeites.tem.includes(e);
  return (
    <>
      <Tinta id={`${id}f`} paradas={paradasDaFolha(tons)} />
      <Tinta id={`${id}a`} paradas={paradasDaPena(tons)} deitado />
      {tem('fogo') ? chamas(12).map((c) => (
        <Path key={c.x} d={CHAMA} transform={`translate(${c.x.toFixed(1)} ${(30 - c.fase * 80).toFixed(1)}) scale(${(c.tamanho * (1 - c.fase * 0.6)).toFixed(1)})`}
          fill={c.brasa ? FOGO_DA_LENDA.brasa : FOGO_DA_LENDA.ouro} fillOpacity={0.6} />
      )) : null}
      {tem('anel') ? (
        <>
          <Circle r={RAIO_DO_ANEL} fill="none" stroke={tons.luz} strokeWidth={2.5} />
          {PONTOS_DO_ANEL.map(([x, y], k) => <Circle key={k} cx={x} cy={y} r={2.6} fill={tons.claro} />)}
        </>
      ) : null}
      {[1, -1].map((lado) => (
        <G key={lado} transform={`scale(${lado} 1)`}>
          {tem('asas') ? penas(enfeites.penas).reverse().map((p) => (
            <G key={p.angulo} transform={`translate(${ORIGEM_DA_ASA[0]} ${ORIGEM_DA_ASA[1]}) rotate(${((p.angulo * 180) / Math.PI).toFixed(1)})`}>
              <DesenhoDaPena d={p.d} tinta={`${id}a`} />
            </G>
          )) : null}
          {tem('louros') ? LOURO.map((peca) => (
            <G key={peca.y} transform={`translate(${peca.x.toFixed(2)} ${peca.y.toFixed(2)})`}><ParDeFolhas peca={peca} tinta={`${id}f`} cor={tons.luz} /></G>
          )) : null}
        </G>
      ))}
      {tem('cristais') ? CRISTAIS.map(([x, y, raio]) => (
        <G key={x} transform={`translate(${x} ${y}) rotate(${x > 0 ? 17 : -17})`}><DesenhoDoCristal raio={raio} tons={tons} /></G>
      )) : null}
      {tem('estrelas') ? ESTRELAS_DO_OURO.map(([x, y, raio]) => <Path key={x} d={estrela(x, y, raio)} fill={tons.luz} />) : null}
      <DesenhoDaPatente patente={patente} />
      {tem('coroa') ? <G transform={`translate(0 ${COROA.y})`}><DesenhoDaCoroa codigo={codigo} tons={tons} /></G> : null}
    </>
  );
}

/** O quadro que cabe tudo: as asas sobem mais do que o resto. `alto`: do topo ao centro do símbolo. */
export const quadroDaPatente = (codigo: CodigoDaPatente) => (ENFEITES_DA_PATENTE[codigo].penas ? { lado: 266, alto: 153 } : { lado: 210, alto: 112 });

/** A patente enfeitada, na lista de "Como funciona", no `estilo` do dono. Decorativa: o nome está escrito ao lado. */
export function PatenteComEnfeites({ patente, estilo, tamanho }: { patente: FaceDaPatente; estilo?: EstiloDoElo; tamanho: number }) {
  const { modo } = useTema();
  const { arte, aoFalhar } = useArteDoElo(estilo, patente);
  const { lado, alto } = quadroDaPatente(patente.codigo);
  if (arte) return <View aria-hidden><Image source={arte} onError={aoFalhar} accessible={false} style={{ width: tamanho, height: tamanho }} /></View>;
  return (
    <Svg width={tamanho} height={tamanho} viewBox={`${-lado / 2} ${-alto} ${lado} ${lado}`} aria-hidden>
      <DesenhoComEnfeites patente={patente} tons={tonsDaPatente(patente.codigo, modo)} />
    </Svg>
  );
}
