import { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { comporLetreiro, linhasDoTitulo, type LetraPosta } from '../../../dominio/letreiro';
import { centrosDosNumeros, emDuasPartes, type EstiloDesenhado, type Palco } from './estilo';
import { folgaDaCedilha, Frase, Letra, Via } from './letra';
import { BlocoDoTreino, Coluna, Destaque, ehDeTreino, Fileira, nomesDosEmblemas, type LetraDoMeio } from './meio';

/** Os três de foto inteira: Cibersigilismo, Neo-tribal e Death metal. */
const SOMBRA = '#000000';
const varios = (p: Palco) => p.c.meio?.tipo === 'emblemas' && p.c.meio.emblemas.length > 1;
/** O desenho abre um buraco no meio só para um emblema ou o elo; lista e fileira usam o cheio, apagado. */
const comBuraco = (p: Palco) => !!p.c.meio && !ehDeTreino(p.c.meio) && !varios(p);
const apagado = (p: Palco) => ehDeTreino(p.c.meio) || varios(p);

/** `borda`: traço em volta, na medida da letra (100 de altura). */
const Letreiro = ({ letras, cor, borda = 0 }: { letras: readonly LetraPosta[]; cor: string; borda?: number }) =>
  letras.map((l, i) => <Path key={i} d={l.d} transform={`translate(${l.x} ${l.y}) scale(${l.escalaX} ${l.escalaY})`} fill={cor} {...(borda ? { stroke: cor, strokeWidth: borda, strokeLinejoin: 'round' as const } : null)} />);

// ---- Cibersigilismo ----

function Cibersigilismo(p: Palco) {
  const { H, alto, comFoto, c } = p;
  const { meio } = c;
  const cor = comFoto ? '#FFFFFF' : '#0D0D0E';
  const contorno = comFoto ? SOMBRA : undefined;
  const linhas = linhasDoTitulo(c.titulo);
  const unica = linhas.length === 1;
  const yt = comFoto ? H - 84 : alto ? 556 : 374;
  const yn = comFoto ? H - 47 : alto ? 593 : 405;
  const emb = alto ? { cy: 268, lado: 120 } : { cy: 180, lado: 82 };
  const centros = centrosDosNumeros(c.numeros.length, 108);
  const letra: LetraDoMeio = { familia: 'CinzelSemi', nome: 15.5, apoio: 13, cor, suave: comFoto ? '#E6E8EC' : '#3A3A3D', destaque: comFoto ? '#FFFFFF' : '#0D0D0E', fundo: comFoto ? '#101012' : '#F5F3EF', centrado: true };
  const topoDoTitulo = yt - (unica ? 26 : 46);
  const frase = c.descricao ?? (comFoto && !alto && meio?.tipo === 'emblemas' && varios(p) ? nomesDosEmblemas(meio) : null);
  return (
    <>
      <Letra x={comFoto ? 180 : 24} y={34} familia="CinzelSemi" tamanho={comFoto ? 14 : 13} cor={cor} entre={1.5} ancora={comFoto ? 'middle' : 'start'} largura={comFoto ? 312 : 236}>{c.consultoria}</Letra>
      {comFoto ? null : <Letra x={336} y={34} familia="CinzelSemi" tamanho={13} cor={cor} entre={1.4} ancora="end">{`${c.data.slice(8, 10)} · ${c.data.slice(5, 7)}`}</Letra>}
      {ehDeTreino(meio) ? <BlocoDoTreino meio={meio} letra={letra} area={{ x: 40, y: 60, largura: 280, altura: topoDoTitulo - 84 }} /> : null}
      {meio?.tipo === 'emblemas' && varios(p) ? (
        comFoto
          ? alto ? <Fileira meio={meio} area={{ x: 36, y: topoDoTitulo - 108, largura: 288, altura: 100 }} letra={{ ...letra, apoio: 11.5 }} contorno={SOMBRA} /> : <Coluna meio={meio} x={286} y={52} lado={50} />
          : <Fileira meio={meio} area={{ x: 24, y: 64, largura: 312, altura: topoDoTitulo - 110 }} letra={{ ...letra, apoio: 14 }} />
      ) : comBuraco(p) && meio && !ehDeTreino(meio) ? (
        comFoto ? <Destaque meio={meio} cx={alto ? 180 : 294} cy={alto ? topoDoTitulo - 50 : 90} lado={alto ? 80 : 72} /> : <Destaque meio={meio} cx={180} cy={emb.cy} lado={emb.lado} folga={1.3} fundo="CLARO" />
      ) : null}
      {linhas.map((l, i) => (
        <Letra key={i} x={180} y={yt - (linhas.length - 1 - i) * 24} familia="CinzelRegular" tamanho={unica ? (alto || comFoto ? 31 : 26) : 21} cor={cor} entre={unica ? 6 : 2.5} largura={316} contorno={contorno}>{l.toLocaleUpperCase('pt-BR')}</Letra>
      ))}
      {c.numeros.map((n, i) => (
        <Letra key={n.rotulo} x={centros[i]!} y={yn} familia="CinzelSemi" tamanho={15} cor={cor} entre={0.6} largura={100} contorno={contorno}>{n.rotulo === 'Séries' ? n.falado : n.valor}</Letra>
      ))}
      <Frase y={yn} familia="CinzelSemi" tamanho={13.5} menor={11.5} cor={cor} contorno={contorno}>{frase}</Frase>
      <Letra x={24} y={H - 18} familia="CinzelSemi" tamanho={12.5} cor={cor} entre={0.8} ancora="start" largura={c.via ? 206 : 312}>{c.rodape}</Letra>
      {c.via ? <Via y={H - 18} cor={cor} simbolo={cor} /> : null}
    </>
  );
}

export const cibersigilismo: EstiloDesenhado = {
  familias: ['CinzelRegular', 'CinzelSemi', 'Geist_600SemiBold'],
  arte: (p) => (p.comFoto
    ? { nome: `molduras/cibersigilismo${ehDeTreino(p.c.meio) ? '-lista' : ''}`, base: '#101012' }
    : { nome: `fundos/cibersigilismo-${comBuraco(p) ? 'emblema' : 'cheio'}`, base: '#F5F3EF', ...(apagado(p) ? { veu: { cor: '#F5F3EF', opacidade: 0.86, de: 44, ate: p.alto ? 526 : 346 } } : null) }),
  Textos: Cibersigilismo,
};

// ---- Neo-tribal e Death metal ----

/** Números com a unidade embaixo, ou a frase da conquista (`nomes`: os dos emblemas em coluna), e o pé: iguais nos dois. */
function PeDaNewRocker({ p, cor, apoio, yn, yd, nomes = false }: { p: Palco; cor: string; apoio: string; yn: number; yd: number; nomes?: boolean }) {
  const { c, H, comFoto } = p;
  const contorno = comFoto ? SOMBRA : undefined;
  const centros = centrosDosNumeros(c.numeros.length, 114);
  const frase = c.descricao ?? (nomes && c.meio?.tipo === 'emblemas' ? nomesDosEmblemas(c.meio) : null);
  return (
    <>
      {c.numeros.map((n, i) => {
        const { valor, unidade } = emDuasPartes(n);
        return [
          <Letra key={`v${i}`} x={centros[i]!} y={yn} familia="NewRocker" tamanho={33} cor={cor} largura={106} contorno={contorno}>{valor}</Letra>,
          <Letra key={`u${i}`} x={centros[i]!} y={yn + 18} familia="NewRocker" tamanho={14.5} cor={apoio} entre={1} largura={106} contorno={contorno}>{unidade}</Letra>,
        ];
      })}
      <Frase y={yd} familia="NewRocker" tamanho={17.5} menor={15} cor={cor} contorno={contorno}>{frase}</Frase>
      <Letra x={24} y={H - 18} familia="NewRocker" tamanho={14.5} cor={cor} ancora="start" largura={c.via ? 206 : 312}>{c.rodape}</Letra>
      {c.via ? <Via y={H - 18} cor={cor} simbolo={cor} /> : null}
    </>
  );
}

const METAL = 'url(#neo-metal)';
function NeoTribal(p: Palco) {
  const { H, alto, comFoto, c, letras } = p;
  const { meio } = c;
  const cor = comFoto ? '#FFFFFF' : '#E9EBEE';
  const [y, h, l] = comFoto ? [H - 170, 48, 288] : alto ? [470, 48, 292] : [308, 38, 270];
  const linhas = linhasDoTitulo(c.titulo);
  const partes = !letras ? [] : linhas.length === 1
    ? comporLetreiro(letras, linhas[0]!, 'limpa', { cx: 180, y, largura: l, altura: h, estica: 0.92 })
    : linhas.flatMap((t, i) => comporLetreiro(letras, t, 'limpa', { cx: 180, y: i ? y + h * 0.62 : y - h * 0.1 - folgaDaCedilha(linhas, h), largura: comFoto ? l : l - 26, altura: h * 0.54 }));
  const letra: LetraDoMeio = { familia: 'NewRocker', nome: 19, apoio: 15.5, cor, suave: '#D5D8DD', destaque: '#FFFFFF', fundo: '#0B0B0C', centrado: true };
  const emb = alto ? { cy: 268, lado: 142 } : { cy: 176, lado: 100 };
  return (
    <>
      <Defs>
        <LinearGradient id="neo-metal" x1="0" y1="0" x2="0" y2="1">
          {([[0, '#FDFDFE'], [0.42, '#C3C7CC'], [0.55, '#EEF0F2'], [1, '#9DA2A9']] as const).map(([em, tom]) => <Stop key={em} offset={em} stopColor={tom} />)}
        </LinearGradient>
      </Defs>
      <Letra x={180} y={38} familia="NewRocker" tamanho={17} cor={cor} entre={5} largura={312}>{c.consultoria.toLocaleUpperCase('pt-BR')}</Letra>
      {ehDeTreino(meio) ? <BlocoDoTreino meio={meio} letra={letra} area={{ x: 40, y: 60, largura: 280, altura: y - 112 }} /> : null}
      {meio?.tipo === 'emblemas' && varios(p) ? (
        !comFoto ? <Fileira meio={meio} area={{ x: 24, y: 60, largura: 312, altura: y - 116 }} letra={letra} />
          : alto ? <Fileira meio={meio} area={{ x: 36, y: y - 122, largura: 288, altura: 100 }} letra={{ ...letra, apoio: 13 }} contorno={SOMBRA} />
            : <Coluna meio={meio} x={286} y={58} lado={50} />
      ) : comBuraco(p) && meio && !ehDeTreino(meio) ? (
        !comFoto ? <Destaque meio={meio} cx={180} cy={emb.cy} lado={emb.lado} folga={1.3} />
          : alto ? <Destaque meio={meio} cx={180} cy={y - 66} lado={84} /> : <Destaque meio={meio} cx={296} cy={96} lado={72} folga={1.05} />
      ) : null}
      {comFoto ? <G transform="translate(0 1.5)" opacity={0.55}><Letreiro letras={partes} cor={SOMBRA} borda={7} /></G> : null}
      <Letreiro letras={partes} cor={METAL} />
      <PeDaNewRocker p={p} nomes={comFoto && !alto && varios(p)} cor={cor} apoio={comFoto ? '#D5D8DD' : '#A3A5A8'} yn={comFoto ? H - 74 : alto ? 566 : 384} yd={comFoto ? H - 60 : (alto ? 566 : 384) + 16} />
    </>
  );
}

export const neoTribal: EstiloDesenhado = {
  familias: ['NewRocker', 'Geist_600SemiBold'],
  letras: true,
  arte: (p) => (p.comFoto
    ? { nome: `molduras/neo-tribal${ehDeTreino(p.c.meio) ? '-lista' : ''}`, base: '#0B0B0C' }
    : { nome: `fundos/neo-tribal-${comBuraco(p) ? 'emblema' : 'cheio'}`, base: '#060607', ...(apagado(p) ? { veu: { cor: '#060607', opacidade: 0.82, de: 44, ate: p.alto ? 460 : 300 } } : null) }),
  Textos: NeoTribal,
};

function DeathMetal(p: Palco) {
  const { H, alto, comFoto, c, letras } = p;
  const { meio } = c;
  const naMoldura = comFoto || ehDeTreino(meio);
  const cor = naMoldura ? '#ECECEA' : '#D9D9D7';
  // Na moldura o título fica embaixo, no lugar das garras dela, para o rosto ficar livre; no Feed é uma linha só ("38º TREINO") e o comprido, duas menores no mesmo lugar.
  const feedNaMoldura = naMoldura && !alto;
  const linhas = linhasDoTitulo(c.titulo, feedNaMoldura ? 16 : c.titulo.trim().split(/\s+/).length === 2 ? 0 : 12);
  const uma = linhas.length === 1;
  const [y1, h1, y2, h2] = naMoldura ? (alto ? [420, 30, 469, 48] : uma ? [314, 26, 314, 26] : [304, 19, 329, 19])
    : meio ? (alto ? [92, 48, 176, 66] : [64, 32, 122, 48]) : alto ? [146, 70, 262, 82] : [88, 42, 160, 60];
  const ultima = linhas[linhas.length - 1]!;
  const comprida = ultima.length > 9;
  const partes = !letras ? [] : feedNaMoldura
    ? linhas.flatMap((l, i) => comporLetreiro(letras, l, uma && l.length <= 11 ? 'banda' : 'limpa', { cx: 180, y: i ? y2 : y1, largura: 214, altura: h2, arco: 0.12, estica: uma ? 1.6 : 0.9 }))
    : [
      ...(uma ? [] : comporLetreiro(letras, linhas[0]!, 'banda', { cx: 180, y: y1, largura: naMoldura ? 165 : 220, altura: h1, arco: 0.1, estica: 0.8 })),
      ...comporLetreiro(letras, ultima, comprida ? 'limpa' : 'banda', { cx: 180, y: y2, largura: (comprida ? 216 : 232) * (naMoldura ? 0.75 : 1), altura: h2, arco: comprida ? 0.12 : 0.26, estica: 2 }),
    ];
  const letra: LetraDoMeio = { familia: 'NewRocker', nome: 19, apoio: 15.5, cor: '#FFFFFF', suave: '#D5D6D8', destaque: '#FFFFFF', fundo: '#0B0B0C', centrado: true };
  const emb = alto ? { cy: 404, lado: 150 } : { cy: 292, lado: 108 };
  return (
    <>
      <Letra x={180} y={naMoldura ? 36 : 34} familia="NewRocker" tamanho={15} cor={cor} entre={6} largura={300} contorno={comFoto ? SOMBRA : undefined}>{c.consultoria.toLocaleUpperCase('pt-BR')}</Letra>
      {ehDeTreino(meio) ? <BlocoDoTreino meio={meio} letra={letra} area={{ x: 44, y: 66, largura: 272, altura: (alto ? 408 : 300) - 80 }} /> : null}
      {meio?.tipo === 'emblemas' && varios(p) ? (
        comFoto ? <Coluna meio={meio} x={304} y={60} lado={46} />
          : <Fileira meio={meio} area={alto ? { x: 24, y: 320, largura: 312, altura: 190 } : { x: 24, y: 226, largura: 312, altura: 128 }} letra={letra} />
      ) : meio && !ehDeTreino(meio) ? (
        comFoto ? <Destaque meio={meio} cx={306} cy={90} lado={66} folga={1.05} /> : <Destaque meio={meio} cx={180} cy={emb.cy} lado={emb.lado} folga={1.2} />
      ) : null}
      {comFoto ? <G transform="translate(0 1.5)" opacity={0.6}><Letreiro letras={partes} cor={SOMBRA} borda={9} /></G> : null}
      <Letreiro letras={partes} cor={naMoldura ? cor : '#BDBDBB'} />
      <PeDaNewRocker p={p} nomes={comFoto && varios(p)} cor={cor} apoio={naMoldura ? '#C9CBCF' : '#A3A5A8'} yn={naMoldura ? (alto ? 578 : 384) : alto ? 552 : 386} yd={naMoldura ? H - 60 : (alto ? 552 : 386) + 12} />
    </>
  );
}

export const deathMetal: EstiloDesenhado = {
  familias: ['NewRocker', 'Geist_600SemiBold'],
  letras: true,
  arte: (p) => (p.comFoto || ehDeTreino(p.c.meio)
    ? { nome: 'molduras/death-metal', base: '#0E0E0F' }
    : { nome: `fundos/death-metal-${p.c.meio ? 'emblema' : 'cheio'}`, base: '#050505' }),
  Textos: DeathMetal,
};
