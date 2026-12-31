import type { ReactNode } from 'react';
import { Defs, LinearGradient, Path, Rect, Stop, Text as SvgTexto } from 'react-native-svg';

import { diaDaSemana } from '../../../dominio/agenda';
import { dataParaTela } from '../../../dominio/formatos';
import { linhasDoTitulo } from '../../../dominio/letreiro';
import { centrosDosNumeros, type EstiloDesenhado, type Palco } from './estilo';
import { caber, Em, emDuasLinhas, folgaDaCedilha, Frase, Letra, Via } from './letra';
import { BlocoDoTreino, Destaque, ehDeTreino, Fileira, type LetraDoMeio } from './meio';

const [ROXO, TINTA] = ['#21004F', '#2A0B5E'];
const LETRA: LetraDoMeio = { familia: 'VT323', nome: 22, apoio: 18.5, cor: '#FFFFFF', suave: '#D9D4F5', destaque: '#4DF3FF', fundo: '#12002E' };

function Janela({ x, y, l, a, titulo, children }: { x: number; y: number; l: number; a: number; titulo: string; children: ReactNode }) {
  return (
    <>
      <Rect x={x + 4} y={y + 4} width={l} height={a} fill="#12002E" fillOpacity={0.55} />
      <Rect x={x} y={y} width={l} height={a} fill="#C9C6D6" />
      <Path d={`M${x} ${y + a}V${y}H${x + l}`} fill="none" stroke="#FFFFFF" strokeWidth={2} />
      <Path d={`M${x + l} ${y}V${y + a}H${x}`} fill="none" stroke="#3B3354" strokeWidth={2} />
      <Rect x={x + 4} y={y + 4} width={l - 8} height={17} fill="url(#neon-faixa)" />
      <Letra x={x + 9} y={y + 17.5} familia="VT323" tamanho={16} cor="#FFFFFF" ancora="start" largura={l - 36}>{titulo}</Letra>
      <Rect x={x + l - 20} y={y + 6} width={13} height={13} fill="#C9C6D6" stroke="#3B3354" />
      <Path d={`M${x + l - 17} ${y + 9}l7 7m0 -7l-7 7`} fill="none" stroke="#1B1230" strokeWidth={1.8} />
      {children}
    </>
  );
}

/** O título cromado: brilho rosa em contornos somados (filtro não existe no celular), sombra roxa e o degradê. */
function Cromado({ y, tamanho, contorno = false, children }: { y: number; tamanho: number; contorno?: boolean; children: string }) {
  const c = caber(children, 'PlayfairItalica', tamanho, 316, -2);
  const comum = { fontFamily: 'PlayfairItalica', fontSize: c.tamanho, textAnchor: 'middle' as const, letterSpacing: c.entre, strokeLinejoin: 'round' as const };
  return (
    <>
      {contorno ? null : [22, 15, 9].map((w) => <SvgTexto key={w} {...comum} x={180} y={y} fill="none" stroke="#FF2EC4" strokeOpacity={0.16} strokeWidth={w}>{c.texto}</SvgTexto>)}
      <SvgTexto {...comum} x={183} y={y + 3} fill={ROXO} stroke={ROXO} strokeWidth={contorno ? 5 : 1.5}>{c.texto}</SvgTexto>
      <SvgTexto {...comum} x={180} y={y} fill="url(#neon-cromo)" stroke="#FFFFFF" strokeWidth={0.8}>{c.texto}</SvgTexto>
    </>
  );
}

const paradas = (p: readonly (readonly [number, string])[]) => p.map(([em, cor]) => <Stop key={em} offset={em} stopColor={cor} />);
const JANELA_DO_NUMERO: Record<string, string> = { Duração: 'duracao.exe', Volume: 'volume.exe', Séries: 'series.exe' };
const semEspaco = (v: string) => v.replace(' kg', 'kg').replace(' lb', 'lb');

function Textos({ H, alto, comFoto, c }: Palco) {
  const { meio } = c;
  const naJanela = comFoto || ehDeTreino(meio);
  const y0 = alto ? 62 : 54;
  const a0 = alto ? 372 : 222;
  const linhas = linhasDoTitulo(c.titulo, naJanela ? 14 : 0);
  const unica = linhas.length === 1;
  const emLinha = (y: number, titulo = JANELA_DO_NUMERO) => {
    const centros = centrosDosNumeros(c.numeros.length, 112);
    return c.numeros.map((n, i) => (
      <Janela key={n.rotulo} x={centros[i]! - 52} y={y} l={104} a={66} titulo={titulo[n.rotulo]!}>
        <Letra x={centros[i]!} y={y + 52} familia="VT323" tamanho={31} cor={TINTA} largura={94}>{semEspaco(n.valor)}</Letra>
      </Janela>
    ));
  };
  const descricao = (y: number) => (c.descricao ? (
    <Janela x={24} y={y} l={312} a={64} titulo="ola.txt"><Frase y={y + 44} familia="VT323" tamanho={22} menor={16.5} cor={TINTA} largura={296}>{c.descricao}</Frase></Janela>
  ) : null);

  let corpo: ReactNode;
  if (naJanela) {
    const varios = meio?.tipo === 'emblemas' && meio.emblemas.length > 1;
    const yb = y0 + a0 + (alto ? 34 : varios ? 16 : 24);
    const tamanho = unica ? (linhas[0]!.length < 11 ? 58 : 42) : 38;
    corpo = (
      <>
        <Letra x={36} y={y0 + 19.5} familia="VT323" tamanho={19} cor="#FFFFFF" ancora="start" largura={230}>{comFoto ? `${c.assunto}.jpg` : `${meio?.tipo ?? c.assunto}.txt`}</Letra>
        {ehDeTreino(meio) ? <BlocoDoTreino meio={meio} letra={LETRA} area={alto ? { x: 48, y: 104, largura: 264, altura: 296 } : { x: 48, y: 92, largura: 264, altura: 150 }} /> : null}
        {meio?.tipo === 'emblemas' && varios ? (
          <Janela x={24} y={alto ? 490 : 306} l={312} a={alto ? 112 : 104} titulo="conquista.exe">
            <Rect x={32} y={alto ? 515 : 331} width={296} height={alto ? 81 : 73} fill="#1B0540" />
            <Fileira meio={meio} area={{ x: 36, y: alto ? 518 : 333, largura: 288, altura: alto ? 76 : 70 }} letra={{ ...LETRA, apoio: 14 }} />
          </Janela>
        ) : meio && !ehDeTreino(meio) ? <Destaque meio={meio} cx={282} cy={y0 + a0 - 52} lado={78} folga={1.1} /> : null}
        {linhas.map((l, i) => <Cromado key={l} contorno y={yb + i * 36 - (unica ? 0 : 8)} tamanho={tamanho}>{l}</Cromado>)}
        {c.numeros.length ? emLinha(H - (alto ? 126 : 118)) : descricao(H - (alto ? 118 : 104))}
      </>
    );
  } else {
    const [y1, passo] = alto ? [128, 58] : [96, 38];
    const [t1, t2] = c.assunto === 'treino' ? (alto ? [78, 70] : [48, 46]) : alto ? [82, 82] : [48, 48];
    const titulo = linhas.map((l, i) => <Cromado key={i} y={y1 + i * passo - (i ? 0 : folgaDaCedilha(linhas, t1 * 0.72))} tamanho={i ? t2 : t1}>{l}</Cromado>);
    const fimDoTitulo = y1 + (linhas.length - 1) * passo;
    if (c.assunto === 'treino') {
      const y = 383;
      const postos = c.numeros.length === 3 ? [[20, y], [190, y + 22], [66, y + 104]] : c.numeros.length === 2 ? [[20, y + 24], [190, y + 58]] : [[105, y + 44]];
      corpo = (
        <>
          {titulo}
          <Letra x={180} y={alto ? 222 : fimDoTitulo + 34} familia="VT323" tamanho={21} cor="#FFFFFF" contorno={ROXO}>
            {[c.treino?.toLocaleUpperCase('pt-BR'), diaDaSemana(c.data).replace('-feira', '').toLocaleUpperCase('pt-BR'), dataParaTela(c.data).replace(/\//g, '.')].filter(Boolean).join(' · ')}
          </Letra>
          {alto ? c.numeros.map((n, i) => {
            const [x, yj] = postos[i] as [number, number];
            return (
              <Janela key={n.rotulo} x={x} y={yj} l={150} a={82} titulo={JANELA_DO_NUMERO[n.rotulo]!}>
                <Letra x={x + 75} y={yj + 61} familia="VT323" tamanho={48} cor={TINTA} largura={134}>{semEspaco(n.valor)}</Letra>
              </Janela>
            );
          }) : emLinha(H - 126)}
          {alto && c.numeros.length === 3 ? (
            <Em x={204} y={y + 152}><Path d="M0 0L0 22L5.5 17L9.5 26L13.5 24L9.5 15.5L17 15.5Z" fill="#FFFFFF" stroke="#000000" strokeWidth={1.6} /></Em>
          ) : null}
        </>
      );
    } else {
      const varios = meio?.tipo === 'emblemas' && meio.emblemas.length > 1;
      const j = alto ? { x: varios ? 24 : 58, y: 240, l: varios ? 312 : 244, a: 232 } : { x: varios ? 24 : 92, y: 150, l: varios ? 312 : 176, a: 166 };
      const [frase, resto] = c.descricao ? emDuasLinhas(c.descricao, 'VT323', 26, 280) : [];
      corpo = (
        <>
          {titulo}
          {meio && !ehDeTreino(meio) ? (
            <Janela {...j} titulo={`${c.assunto}.exe`}>
              <Rect x={j.x + 8} y={j.y + 26} width={j.l - 16} height={j.a - 34} fill="#1B0540" />
              {varios && meio.tipo === 'emblemas'
                ? <Fileira meio={meio} area={{ x: j.x + 12, y: j.y + 30, largura: j.l - 24, altura: j.a - 44 }} letra={{ ...LETRA, apoio: alto ? 18 : 16 }} />
                : <Destaque meio={meio} cx={180} cy={j.y + (j.a + 18) / 2} lado={j.a - 48} folga={1.06} />}
            </Janela>
          ) : null}
          {!alto ? descricao(332) : frase ? (
            <Janela x={24} y={496} l={312} a={resto ? 80 : 58} titulo="ola.txt">
              {[frase, resto].map((t, i) => (t ? <Letra key={i} x={180} y={540 + i * 23} familia="VT323" tamanho={26} cor={TINTA} largura={290}>{t}</Letra> : null))}
            </Janela>
          ) : null}
        </>
      );
    }
  }
  return (
    <>
      <Defs>
        <LinearGradient id="neon-faixa" x1="0" y1="0" x2="1" y2="0">{paradas([[0, '#7A1FE0'], [1, '#17C6E8']])}</LinearGradient>
        <LinearGradient id="neon-cromo" x1="0" y1="0" x2="0" y2="1">{paradas([[0, '#E9FBFF'], [0.46, '#58D8FF'], [0.5, naJanela ? '#8A3BE0' : '#3A0C78'], [0.62, '#FF5FC0'], [1, '#FFE9A8']])}</LinearGradient>
      </Defs>
      <Letra x={180} y={40} familia="PlayfairItalica" tamanho={13} cor="#FFFFFF" entre={5} largura={312}>{c.consultoria.toLocaleUpperCase('pt-BR')}</Letra>
      {corpo}
      <Letra x={24} y={H - 20} familia="VT323" tamanho={18} cor="#FFFFFF" ancora="start" largura={c.via ? 212 : 312}>{c.rodape.toLocaleUpperCase('pt-BR')}</Letra>
      {c.via ? <Via y={H - 20} cor="#FFFFFF" simbolo="#4DF3FF" /> : null}
    </>
  );
}

export const neonRetro: EstiloDesenhado = {
  familias: ['PlayfairItalica', 'VT323', 'Geist_600SemiBold'],
  arte: ({ comFoto, c }) => ({ nome: comFoto || ehDeTreino(c.meio) ? 'molduras/neon-retro' : 'fundos/neon-retro', base: '#14062E' }),
  Textos,
};
