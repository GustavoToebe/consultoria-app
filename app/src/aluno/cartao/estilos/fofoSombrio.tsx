import type { ReactNode } from 'react';
import { Circle, Defs, Ellipse, LinearGradient, Path, Rect, Stop, Text as SvgTexto } from 'react-native-svg';

import { linhasDoTitulo } from '../../../dominio/letreiro';
import { centrosDosNumeros, type EstiloDesenhado, type Palco } from './estilo';
import { caber, Em, emDuasLinhas, Frase, Letra, tamanhoDasLinhas, Via } from './letra';
import { BlocoDoTreino, Destaque, ehDeTreino, Fileira, type LetraDoMeio } from './meio';

const [NOITE, LILAS, ROSA] = ['#1B1226', '#D8C4FF', '#FF9ED2'];
const LETRA: LetraDoMeio = { familia: 'DynaPuff', nome: 16, apoio: 13.5, cor: '#FFFFFF', suave: '#E9DFFF', destaque: '#FFB3DA', fundo: '#120B1A' };
const CRANIO = 'M0 -46C-34 -46 -52 -26 -52 -2C-52 14 -42 24 -30 27V36C-30 44 -24 46 -18 46H18C24 46 30 44 30 36V27C42 24 52 14 52 -2C52 -26 34 -46 0 -46Z';
const CORACAO = 'M0 34C-34 12 -42 -4 -42 -16C-42 -36 -14 -42 0 -20C14 -42 42 -36 42 -16C42 -4 34 12 0 34Z';

/** Contorno branco e fio escuro em volta, como um adesivo. */
const Adesivo = ({ silhueta, children }: { silhueta: string; children: ReactNode }) => (
  <>
    <Path d={silhueta} fill="#FFFFFF" stroke="#FFFFFF" strokeWidth={15} strokeLinejoin="round" />
    <Path d={silhueta} fill={NOITE} stroke={NOITE} strokeWidth={6} strokeLinejoin="round" />
    {children}
  </>
);
const Traco = ({ d, cor, largura }: { d: string; cor: string; largura: number }) => <Path d={d} fill="none" stroke={cor} strokeWidth={largura} strokeLinecap="round" strokeLinejoin="round" />;

const Laco = ({ cor = ROSA }: { cor?: string }) => (
  <>
    <Path d="M0 0C-12 -20 -34 -22 -36 -8C-38 8 -34 20 -26 18C-16 16 -8 8 0 0C12 -20 34 -22 36 -8C38 8 34 20 26 18C16 16 8 8 0 0Z" fill={cor} stroke={NOITE} strokeWidth={4} strokeLinejoin="round" />
    <Path d="M-6 4L-16 28L-4 22ZM6 4L16 28L4 22Z" fill={cor} stroke={NOITE} strokeWidth={4} strokeLinejoin="round" />
    <Rect x={-8} y={-9} width={16} height={18} rx={7} fill="#FFFFFF" stroke={NOITE} strokeWidth={4} />
    <Traco d="M-28 -8C-24 -12 -20 -11 -17 -9M28 -8C24 -12 20 -11 17 -9" cor="#FFFFFF" largura={3} />
  </>
);

const Caveirinha = () => (
  <>
    <Adesivo silhueta={CRANIO}>
      <Path d={CRANIO} fill="#FFFDFF" />
      <Path d="M-52 -2C-52 14 -42 24 -30 27V36C-30 44 -24 46 -18 46H18C24 46 30 44 30 36V27C42 24 52 14 52 -2C50 10 38 18 24 20C10 22 -10 22 -24 20C-38 18 -50 10 -52 -2Z" fill="#E6D6FA" />
      {[-22, 22].map((x) => <Ellipse key={x} cx={x} cy={2} rx={12} ry={14} fill={NOITE} />)}
      {[[-18, -4, 4.6], [26, -4, 4.6], [-25, 7, 2.2], [19, 7, 2.2]].map(([x, y, r]) => <Circle key={x} cx={x} cy={y} r={r} fill="#FFFFFF" />)}
      <Path d="M0 13C-4 9 -7 13 -4.5 16L0 20L4.5 16C7 13 4 9 0 13Z" fill="#FF7DC0" />
      {[-38, 38].map((x) => <Ellipse key={x} cx={x} cy={15} rx={7} ry={4.5} fill="#FFB3DA" />)}
      <Traco d="M-12 33V46M0 32V46M12 33V46" cor={NOITE} largura={4} />
    </Adesivo>
    <Em x={26} y={-40} escala={0.72}><Laco /></Em>
  </>
);

const CoracaoPartido = ({ cor = '#FF6FB5' }: { cor?: string }) => (
  <Adesivo silhueta={CORACAO}>
    <Path d={CORACAO} fill={cor} />
    <Traco d="M-30 -16C-30 -24 -22 -28 -16 -26" cor="#FFFFFF" largura={5} />
    <Traco d="M0 -20L-8 -8L6 0L-6 12L2 33" cor={NOITE} largura={5} />
  </Adesivo>
);

/** Letra de bolha: sombra lilás, borda branca, fio escuro e o degradê rosa. */
function Bolha({ x = 180, y, tamanho, largura, borda, children }: { x?: number; y: number; tamanho: number; largura: number; borda: number; children: string }) {
  const c = caber(children, 'BagelFatOne', tamanho, largura);
  const comum = { x, fontFamily: 'BagelFatOne', fontSize: c.tamanho, textAnchor: 'middle' as const, strokeLinejoin: 'round' as const };
  return ([[borda * 0.31, '#7B4FD0', borda], [0, '#FFFFFF', borda], [0, NOITE, borda / 2]] as const).map(([dy, cor, w], i) => (
    <SvgTexto key={i} {...comum} y={y + dy} fill={cor} stroke={cor} strokeWidth={w}>{c.texto}</SvgTexto>
  )).concat(<SvgTexto key="cor" {...comum} y={y} fill="url(#fofo-bolha)">{c.texto}</SvgTexto>);
}

const CORES = ['#FFB3DA', LILAS, '#FFFFFF'] as const;

function Textos({ H, alto, comFoto, c }: Palco) {
  const { meio } = c;
  const naJanela = comFoto || ehDeTreino(meio);
  const linhas = linhasDoTitulo(c.titulo, naJanela ? 14 : c.assunto === 'treino' ? 0 : 9);
  const unica = linhas.length === 1;
  const varios = meio?.tipo === 'emblemas' && meio.emblemas.length > 1;
  const pilulas = (y: number) => {
    const centros = centrosDosNumeros(c.numeros.length, 102);
    return c.numeros.map((n, i) => (
      <Em key={n.rotulo} x={centros[i]! - 48} y={y}>
        <Rect width={96} height={56} rx={18} fill={CORES[i]!} />
        <Letra x={48} y={20} familia="DynaPuff" tamanho={12.5} cor={NOITE}>{n.rotulo}</Letra>
        <Letra x={48} y={44} familia="BagelFatOne" tamanho={20} cor={NOITE} largura={84}>{n.valor}</Letra>
      </Em>
    ));
  };
  const frase = (y: number) => (c.descricao ? (
    <>
      <Rect x={34} y={y} width={292} height={42} rx={21} fill="#FFFFFF" />
      <Frase y={y + 27} familia="DynaPuff" tamanho={16} menor={12.5} cor={NOITE} largura={268}>{c.descricao}</Frase>
    </>
  ) : null);

  let corpo: ReactNode;
  if (naJanela) {
    const [y0, a0] = alto ? [58, 376] : [52, 220];
    const yb = y0 + a0 + (alto ? 28 : 16);
    corpo = (
      <>
        {ehDeTreino(meio) ? <BlocoDoTreino meio={meio} letra={LETRA} area={alto ? { x: 52, y: 96, largura: 256, altura: 262 } : { x: 62, y: 82, largura: 232, altura: 112 }} /> : null}
        {meio?.tipo === 'emblemas' && varios ? (
          <Fileira meio={meio} area={alto ? { x: 32, y: 482, largura: 296, altura: 106 } : { x: 32, y: 306, largura: 296, altura: 90 }} letra={{ ...LETRA, apoio: 12.5 }} />
        ) : meio && !ehDeTreino(meio) ? <Destaque meio={meio} cx={284} cy={y0 + a0 - (unica ? 72 : 80)} lado={78} folga={1.1} /> : null}
        {linhas.map((l, i) => <Bolha key={i} x={unica ? 196 : 192} y={yb + i * 36 - (unica ? 0 : 6)} tamanho={unica ? (l.length < 11 ? 56 : 40) : 33} largura={unica ? 250 : 260} borda={13}>{l}</Bolha>)}
        {c.numeros.length ? pilulas(H - (alto ? 122 : 112)) : frase(H - (alto ? 108 : 98))}
      </>
    );
  } else if (c.assunto === 'treino') {
    const [y1, passo, t1, t2] = alto ? [146, 76, 92, 84] : [104, 46, 54, 50];
    corpo = (
      <>
        {linhas.map((l, i) => <Bolha key={i} y={y1 + i * passo + (unica ? passo / 2 : 0)} tamanho={i ? t2 : t1} largura={290} borda={alto ? 16 : 12}>{l}</Bolha>)}
        {alto ? (
          <>
            <Rect x={74} y={244} width={212} height={31} rx={15.5} fill={LILAS} />
            <Letra x={180} y={265} familia="DynaPuff" tamanho={16} cor={NOITE} largura={194}>{c.rodape}</Letra>
          </>
        ) : null}
        <Em x={180} y={alto ? 344 : 242} escala={alto ? 0.98 : 0.8}><Caveirinha /></Em>
        <Em x={66} y={alto ? 372 : 262} giro={-14} escala={0.62}><CoracaoPartido /></Em>
        <Em x={296} y={alto ? 368 : 258} giro={12} escala={0.56}><CoracaoPartido cor="#B98CFF" /></Em>
        {alto ? c.numeros.map((n, i) => {
          const y = 416 + i * 53 + (3 - c.numeros.length) * 26;
          return (
            <Em key={n.rotulo} x={0} y={y}>
              <Rect x={44} width={272} height={44} rx={22} fill={CORES[i]!} stroke="#FFFFFF" strokeWidth={2} />
              <Em x={72} y={20} escala={0.44}><Laco cor={['#FFFFFF', ROSA, '#C9B2FF'][i]!} /></Em>
              <Letra x={100} y={29} familia="DynaPuff" tamanho={17} cor={NOITE} ancora="start">{n.rotulo}</Letra>
              <Letra x={296} y={31} familia="BagelFatOne" tamanho={25} cor={NOITE} ancora="end" largura={118}>{n.valor}</Letra>
            </Em>
          );
        }) : pilulas(H - 116)}
      </>
    );
  } else {
    const [y1, passo, tamanho] = alto ? [138, 70, 76] : [100, 40, 44];
    const q = alto ? { y: 238, l: varios ? 292 : 228 } : { y: 154, l: varios ? 292 : 156 };
    const a = alto ? 228 : 156;
    const [l1, l2] = c.descricao ? emDuasLinhas(c.descricao, 'DynaPuff', 17, 244) : [];
    corpo = (
      <>
        {linhas.map((l, i) => <Bolha key={i} y={y1 + i * passo + (unica ? passo / 2 : 0)} tamanho={tamanho} largura={290} borda={alto ? 16 : 12}>{l}</Bolha>)}
        {meio && !ehDeTreino(meio) ? (
          <>
            <Rect x={180 - q.l / 2} y={q.y} width={q.l} height={a} rx={alto ? 40 : 30} fill={LILAS} />
            <Rect x={189 - q.l / 2} y={q.y + 9} width={q.l - 18} height={a - 18} rx={alto ? 33 : 23} fill="none" stroke="#FFFFFF" strokeWidth={3} strokeDasharray="1 9" strokeLinecap="round" />
            {varios && meio.tipo === 'emblemas'
              ? <Fileira meio={meio} area={{ x: 48, y: q.y + 16, largura: 264, altura: a - 32 }} letra={{ ...LETRA, cor: NOITE, apoio: 14 }} />
              : <Destaque meio={meio} cx={180} cy={q.y + a / 2 + 2} lado={a * 0.8} folga={1.08} fundo="CLARO" />}
            {alto ? <Em x={64} y={470} giro={-10} escala={0.7}><Caveirinha /></Em> : null}
            <Em x={varios ? 318 : alto ? 302 : 268} y={q.y + 14} giro={14} escala={alto ? 0.62 : 0.5}><CoracaoPartido /></Em>
          </>
        ) : <Em x={180} y={alto ? 350 : 232} escala={alto ? 1.25 : 0.85}><Caveirinha /></Em>}
        {!alto ? frase(H - 124) : l1 ? (
          <>
            <Rect x={meio ? 96 : 48} y={492} width={meio ? 232 : 264} height={l2 ? 66 : 46} rx={23} fill="#FFFFFF" />
            {[l1, l2].map((t, i) => (t ? <Letra key={i} x={meio ? 216 : 180} y={521 + i * 22} familia="DynaPuff" tamanho={tamanhoDasLinhas([l1, l2], 'DynaPuff', 17, meio ? 196 : 240)} cor={NOITE} largura={meio ? 196 : 240}>{t}</Letra> : null))}
          </>
        ) : null}
      </>
    );
  }
  const semRodape = alto && !naJanela && c.assunto === 'treino';
  const yDoPe = naJanela ? H - 32 : H - 36;
  // No fundo do Feed há um brilho no canto de baixo.
  const xDaVia = naJanela || alto ? 322 : 308;
  return (
    <>
      <Defs>
        <LinearGradient id="fofo-bolha" x1="0" y1="0" x2="0" y2="1"><Stop offset={0} stopColor="#FFD9EF" /><Stop offset={1} stopColor="#FF8CC8" /></LinearGradient>
      </Defs>
      <Letra x={180} y={naJanela ? 42 : alto ? 58 : 50} familia="DynaPuff" tamanho={naJanela ? 15 : 16} cor={LILAS} largura={naJanela ? 180 : 270}>{c.consultoria}</Letra>
      {corpo}
      {semRodape ? null : <Letra x={38} y={yDoPe} familia="DynaPuff" tamanho={13.5} cor="#FFFFFF" ancora="start" largura={c.via ? xDaVia - 146 : 284}>{c.rodape}</Letra>}
      {c.via ? <Via x={xDaVia} y={yDoPe} cor="#FFFFFF" simbolo="#FF8CC8" /> : null}
    </>
  );
}

export const fofoSombrio: EstiloDesenhado = {
  familias: ['BagelFatOne', 'DynaPuff', 'Geist_600SemiBold'],
  arte: ({ comFoto, c }) => ({ nome: comFoto || ehDeTreino(c.meio) ? 'molduras/fofo-sombrio' : 'fundos/fofo-sombrio', base: '#241833' }),
  Textos,
};
