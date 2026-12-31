import type { ReactNode } from 'react';
import { Circle, Defs, LinearGradient, Path, Polygon, Rect, Stop, Text as SvgTexto, TextPath } from 'react-native-svg';

import { diaDaSemana } from '../../../dominio/agenda';
import { NOME_DA_RARIDADE } from '../../../dominio/gamificacao';
import { linhasDoTitulo } from '../../../dominio/letreiro';
import type { EstiloDesenhado, Palco } from './estilo';
import { Em, emDuasLinhas, folgaDaCedilha, larguraNaFonte, Letra, tamanhoDasLinhas, Via } from './letra';
import { BlocoDoTreino, Destaque, ehDeTreino, Fileira, type LetraDoMeio } from './meio';

const [LIMA, PRETO, LARANJA] = ['#C8FF00', '#0A0A0A', '#FF5A1F'];
const LETRA: LetraDoMeio = { familia: 'SpaceMono', nome: 14, apoio: 12, cor: '#FFFFFF', suave: '#E6E8EC', destaque: LIMA, fundo: PRETO };
/** Altura da maiúscula da Unbounded, em vezes o tamanho. */
const MAIUSCULA = 0.72;
const caixa = (t: string) => t.toLocaleUpperCase('pt-BR');

/** Título esticado: a altura é fixa e a largura vai até onde a letra ainda se lê. */
function Esticado({ x, y, altura, largura, maximo, cor, children }: { x: number; y: number; altura: number; largura: number; maximo: number; cor: string; children: string }) {
  const sy = altura / (100 * MAIUSCULA);
  const sx = Math.min(sy * maximo, largura / larguraNaFonte(children, 'Unbounded', 100));
  return <SvgTexto transform={`translate(${x} ${y}) scale(${sx} ${sy})`} fontFamily="Unbounded" fontSize={100} fill={cor}>{children}</SvgTexto>;
}

/** Código de barras: as larguras saem dos algarismos da data e do número do treino, então cada imagem tem o seu. */
function Barras({ x, y, l, a, cor, digitos }: { x: number; y: number; l: number; a: number; cor: string; digitos: string }) {
  const barras: ReactNode[] = [];
  let em = x;
  for (let i = 0; em < x + l; i++) {
    const n = Number(digitos[i % digitos.length]) + i;
    const w = [1.2, 2.4, 1.2, 3.6, 4.8][n % 5]!;
    barras.push(<Rect key={i} x={em} y={y} width={Math.min(w, x + l - em)} height={a} fill={cor} />);
    em += w + [1.4, 2.2, 3][n % 3]!;
  }
  return barras;
}
const Setas = ({ x, y, cor, escala = 1 }: { x: number; y: number; cor: string; escala?: number }) =>
  Array.from({ length: 6 }, (_, i) => <Path key={i} d="M0 0L14 17L0 34H12L26 17L12 0Z" fill={i % 2 ? cor : LARANJA} transform={`translate(${x + i * 21 * escala} ${y}) scale(${escala})`} />);

const FLOR = Array.from({ length: 28 }, (_, k) => {
  const r = k % 2 ? 23 : 46;
  const a = (k * Math.PI) / 14;
  return `${(r * Math.sin(a)).toFixed(2)},${(-r * Math.cos(a)).toFixed(2)}`;
}).join(' ');

/** O selo redondo cromado. As palavras são enfeite do estilo: nada sobre o treino. */
const Selo = ({ x, y, escala, cor, texto }: { x: number; y: number; escala: number; cor: string; texto: string }) => (
  <Em x={x} y={y} escala={escala} giro={-14}>
    <SvgTexto fontFamily="SpaceMono" fontSize={12.6} fill={cor} letterSpacing={1.2}><TextPath href="#acido-roda">{texto}</TextPath></SvgTexto>
    <Polygon points={FLOR} fill="url(#acido-cromo)" stroke={PRETO} strokeWidth={1.4} />
  </Em>
);

function Etiqueta({ x, y, fundo, cor, children }: { x: number; y: number; fundo: string; cor: string; children: string }) {
  return (
    <>
      <Rect x={x - 4} y={y - 17} width={larguraNaFonte(children, 'SpaceMono', 12.5) + 20} height={24} rx={12} fill={fundo} />
      <Letra x={x + 6} y={y} familia="SpaceMono" tamanho={12.5} cor={cor} ancora="start">{children}</Letra>
    </>
  );
}
const semEspaco = (v: string) => caixa(v.replace(' ', ''));

function Textos({ H, alto, comFoto, c }: Palco) {
  const { meio, data } = c;
  const naJanela = comFoto || ehDeTreino(meio);
  const [tinta, papel] = c.assunto === 'treino' ? [PRETO, LIMA] : [LIMA, PRETO];
  const linhas = linhasDoTitulo(caixa(c.titulo), naJanela ? 14 : 0);
  const varios = meio?.tipo === 'emblemas' && meio.emblemas.length > 1;
  const diaEMes = `${data.slice(8, 10)}${data.slice(5, 7)}`;
  const digitos = [c.numeroDoTreino?.replace(/\D/g, '').padStart(4, '0'), diaEMes, data.slice(0, 4)].filter(Boolean).join(' ');
  const codigo = (y: number, a: number, comNumero: boolean) => (
    <>
      <Barras x={24} y={y} l={150} a={a} cor={tinta} digitos={digitos.replace(/ /g, '')} />
      {comNumero ? <Letra x={24} y={y + a + 12} familia="SpaceMono" tamanho={10.5} cor={tinta} ancora="start">{digitos}</Letra> : null}
    </>
  );

  let corpo: ReactNode;
  if (naJanela) {
    const [y0, a0] = alto ? [60, 340] : [58, 196];
    const tamanho = linhas.length === 1 && linhas[0]!.length < 11 ? 44 : 30;
    const yy = y0 + a0 + tamanho + 22;
    const larguras = [94, 148, 70];
    let x = 24;
    corpo = (
      <>
        {ehDeTreino(meio) ? <BlocoDoTreino meio={meio} letra={LETRA} area={alto ? { x: 46, y: 98, largura: 268, altura: 250 } : { x: 46, y: 86, largura: 268, altura: 114 }} /> : null}
        {meio?.tipo === 'emblemas' && varios ? (
          <Fileira meio={meio} area={{ x: 24, y: yy + (alto ? 0 : 2), largura: 312, altura: alto ? 100 : 94 }} letra={{ ...LETRA, apoio: 11.5 }} />
        ) : meio && !ehDeTreino(meio) ? <Destaque meio={meio} cx={278} cy={y0 + 58} lado={80} folga={1.1} /> : null}
        {linhas.map((l, i) => {
          const y = y0 + a0 - (linhas.length - 1 - i) * (tamanho + 12) - 6;
          const natural = larguraNaFonte(l, 'Unbounded', tamanho);
          const escrito = Math.min(296, natural);
          return [
            <Rect key={`r${i}`} x={24} y={y} width={escrito + 16} height={tamanho + 12} fill={tinta} />,
            <SvgTexto key={`t${i}`} transform={`translate(32 ${y + tamanho * 0.88 + 3}) scale(${escrito / natural} 1)`} fontFamily="Unbounded" fontSize={tamanho} fill={papel}>{l}</SvgTexto>,
          ];
        })}
        {c.numeros.length ? c.numeros.map((n, i) => {
          const aqui = x;
          x += larguras[i]!;
          return [
            <Letra key={`r${i}`} x={aqui} y={yy + 14} familia="SpaceMono" tamanho={11.5} cor={tinta} ancora="start">{caixa(n.rotulo)}</Letra>,
            <Letra key={`v${i}`} x={aqui} y={yy + 40} familia="Unbounded" tamanho={19} cor={n.rotulo === 'Volume' ? '#B32F00' : tinta} ancora="start" largura={larguras[i]! - 8}>{semEspaco(n.valor)}</Letra>,
          ];
        }) : c.descricao ? emDuasLinhas(caixa(c.descricao), 'SpaceMono', 14, 312).map((t, i) => (t ? <Letra key={i} x={24} y={yy + 16 + i * 18} familia="SpaceMono" tamanho={14} cor="#FFFFFF" ancora="start" largura={312}>{t}</Letra> : null)) : null}
      </>
    );
  } else if (c.assunto === 'treino') {
    const [y1, a1, y2, a2] = alto ? [250, 141, 338, 47] : [142, 72, 194, 36];
    const yt = alto ? 372 : 224;
    const linha = c.numeros.length ? 50 : 0;
    const divisas = c.numeros.length === 3 ? [0, 94, 224, 312] : c.numeros.length === 2 ? [0, 156, 312] : [0, 312];
    corpo = (
      <>
        {linhas.map((l, i) => <Esticado key={i} x={i ? 22 : 18} y={i ? y2 : linhas.length === 1 ? y2 : y1} altura={i ? a2 : a1} largura={i || l.length > 5 ? 318 : 216} maximo={i ? 1.05 : 0.6} cor={tinta}>{l}</Esticado>)}
        {linhas[0]!.length <= 5 ? <Selo x={alto ? 291 : 300} y={alto ? 200 : 104} escala={alto ? 0.68 : 0.5} cor={tinta} texto="OVERTRAINING · OVERTRAINING · OVERTRAINING ·" /> : null}
        <Etiqueta x={28} y={yt} fundo={LARANJA} cor={PRETO}>TREINO</Etiqueta>
        <Etiqueta x={108} y={yt} fundo={tinta} cor={papel}>CONCLUÍDO</Etiqueta>
        {c.treino ? <Letra x={336} y={yt} familia="SpaceMono" tamanho={11.5} cor={tinta} ancora="end" largura={122}>{caixa(c.treino)}</Letra> : null}
        {alto ? (
          <>
            <Rect x={24} y={392} width={312} height={linha * c.numeros.length} fill={tinta} />
            {c.numeros.map((n, i) => (
              <Em key={n.rotulo} x={0} y={392 + i * linha}>
                {i ? <Rect x={24} width={312} height={1} fill={papel} /> : null}
                <Rect x={136} width={1} height={linha} fill={papel} />
                <Letra x={34} y={30} familia="SpaceMono" tamanho={12.5} cor={papel} ancora="start">{caixa(n.rotulo)}</Letra>
                <Letra x={327} y={36} familia="Unbounded" tamanho={29} cor={n.rotulo === 'Volume' ? LARANJA : papel} ancora="end" largura={180}>{semEspaco(n.valor)}</Letra>
              </Em>
            ))}
            {codigo(392 + linha * c.numeros.length + 13, 30, true)}
            <Setas x={210} y={392 + linha * c.numeros.length + 13} cor={tinta} escala={0.88} />
          </>
        ) : (
          <>
            {c.numeros.length ? <Rect x={24} y={246} width={312} height={74} fill={tinta} /> : null}
            {c.numeros.map((n, i) => (
              <Em key={n.rotulo} x={24 + divisas[i]!} y={246}>
                {i ? <Rect width={1} height={74} fill={papel} /> : null}
                <Letra x={10} y={24} familia="SpaceMono" tamanho={11.5} cor={papel} ancora="start">{caixa(n.rotulo)}</Letra>
                <Letra x={10} y={56} familia="Unbounded" tamanho={24} cor={n.rotulo === 'Volume' ? LARANJA : papel} ancora="start" largura={divisas[i + 1]! - divisas[i]! - 18}>{semEspaco(n.valor)}</Letra>
              </Em>
            ))}
            {codigo(340, 34, true)}
            <Setas x={206} y={340} cor={tinta} />
          </>
        )}
      </>
    );
  } else {
    const [y1, a1, y2, a2] = alto ? [182, 92, 250, 46] : [110, 40, 156, 34];
    const p = alto ? { y: 276, a: 226 } : { y: 172, a: 152 };
    const frase = c.descricao ? emDuasLinhas(caixa(c.descricao), 'SpaceMono', 15, 226) : [];
    const daFrase = alto ? 226 : 312;
    const tamanhoDaFrase = tamanhoDasLinhas(frase, 'SpaceMono', 15, daFrase);
    const cy = p.y + p.a / 2;
    const yFrase = p.y + p.a + (alto ? 28 : 24);
    const face = meio?.tipo === 'emblemas' && !varios ? meio.emblemas[0]! : null;
    corpo = (
      <>
        {linhas.map((l, i) => <Esticado key={i} x={i ? 22 : 18} y={i || linhas.length === 1 ? y2 : y1 - folgaDaCedilha(linhas, a1)} altura={i ? a2 : a1 - folgaDaCedilha(linhas, a1)} largura={318} maximo={i ? 1.05 : 0.66} cor={tinta}>{l}</Esticado>)}
        {meio && !ehDeTreino(meio) ? (
          <>
            <Rect x={24} y={p.y} width={312} height={p.a} fill={tinta} />
            {varios && meio.tipo === 'emblemas' ? (
              <Fileira meio={meio} area={{ x: 34, y: p.y + 12, largura: 292, altura: p.a - 24 }} letra={{ ...LETRA, cor: PRETO, apoio: 12.5 }} />
            ) : (
              <>
                <Circle cx={180} cy={cy} r={p.a * 0.425} fill="none" stroke={papel} strokeWidth={0.8} />
                <Path d={`M24 ${cy}H336M180 ${p.y}V${p.y + p.a}`} stroke={papel} strokeWidth={0.8} />
                <Destaque meio={meio} cx={180} cy={cy} lado={p.a * 0.84} folga={1.05} fundo="CLARO" />
              </>
            )}
            {face ? (
              <>
                <Letra x={32} y={p.y + 18} familia="SpaceMono" tamanho={11.5} cor={papel} ancora="start">{caixa(NOME_DA_RARIDADE[face.raridade])}</Letra>
                <Letra x={328} y={p.y + 18} familia="SpaceMono" tamanho={11.5} cor={papel} ancora="end">{`Nº ${String(face.grau).padStart(2, '0')}`}</Letra>
              </>
            ) : null}
            {meio.tipo === 'elo' ? <Letra x={32} y={p.y + 18} familia="SpaceMono" tamanho={11.5} cor={papel} ancora="start">ELO</Letra> : null}
          </>
        ) : <Selo x={180} y={cy} escala={alto ? 1.6 : 1} cor={tinta} texto="OVERTRAINING · OVERTRAINING · OVERTRAINING ·" />}
        {frase.map((t, i) => (t ? <Letra key={i} x={24} y={yFrase + i * 19} familia="SpaceMono" tamanho={tamanhoDaFrase} cor="#FFFFFF" ancora="start" largura={daFrase}>{t}</Letra> : null))}
        {alto ? <>{codigo(572, 24, false)}{meio ? <Selo x={298} y={552} escala={0.54} cor={tinta} texto="NÃO PARE · NÃO PARE · NÃO PARE · NÃO PARE ·" /> : <Setas x={222} y={572} cor={tinta} escala={0.72} />}</> : <>{codigo(H - 72, 24, false)}<Setas x={222} y={H - 72} cor={tinta} escala={0.72} /></>}
      </>
    );
  }
  return (
    <>
      <Defs>
        <LinearGradient id="acido-cromo" x1="0" y1="0" x2="1" y2="1">
          {([[0, '#FFFFFF'], [0.25, '#8B9097'], [0.45, '#F2F4F6'], [0.62, '#3B3F45'], [0.8, '#CFD4DA'], [1, '#6B7077']] as const).map(([em, cor]) => <Stop key={em} offset={em} stopColor={cor} />)}
        </LinearGradient>
        <Path id="acido-roda" d="M0 -62A62 62 0 1 1 -0.01 -62" />
      </Defs>
      <Letra x={24} y={38} familia="SpaceMono" tamanho={11.5} cor={tinta} ancora="start" largura={196}>{caixa(c.consultoria)}</Letra>
      <Letra x={336} y={38} familia="SpaceMono" tamanho={11.5} cor={tinta} ancora="end">{`${data.slice(8, 10)}.${data.slice(5, 7)}.${data.slice(2, 4)} / ${caixa(diaDaSemana(data).slice(0, 3))}`}</Letra>
      {corpo}
      <Letra x={24} y={H - 20} familia="SpaceMono" tamanho={11.5} cor={tinta} ancora="start" largura={c.via ? 206 : 312}>{caixa(c.rodape).replace(/ · /g, ' / ')}</Letra>
      {c.via ? <Via y={H - 20} cor={tinta} simbolo={LARANJA} /> : null}
    </>
  );
}

export const acido: EstiloDesenhado = {
  familias: ['Unbounded', 'SpaceMono', 'Geist_600SemiBold'],
  arte: ({ comFoto, c }) => ({
    nome: `${comFoto || ehDeTreino(c.meio) ? 'molduras' : 'fundos'}/acido-${c.assunto === 'treino' ? 'verde' : 'preto'}`,
    base: PRETO,
  }),
  Textos,
};
