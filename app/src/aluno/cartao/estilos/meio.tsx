import { Circle, Image as SvgImagem, Path, Rect } from 'react-native-svg';

import type { Rank } from '../../../api/gamificacaoTipos';
import { corDaBolinha } from '../../../dominio/cartaoDoTreino';
import type { MeioDoCartao } from '../../../dominio/conteudoDoCartao';
import { listaDoCartao, MAXIMO_NA_LISTA } from '../../../dominio/layoutsDoCartao';
import { textoSobre } from '../../../tema/tokens';
import { DesenhoComEnfeites, quadroDaPatente, tonsDaPatente } from '../../../ui/EnfeitesDaPatente';
import { EmblemaNoSvg, TRACO_DO_EMBLEMA } from './EmblemaNoSvg';
import { Em, emDuasLinhas, larguraNaFonte, Letra, type Familia } from './letra';

/** Os blocos que os seis estilos dividem: cada um só passa a letra, as cores e o lugar. */
export interface Area { x: number; y: number; largura: number; altura: number }

export interface LetraDoMeio {
  familia: Familia;
  /** Tamanho do nome e do apoio. */
  nome: number;
  apoio: number;
  cor: string;
  suave: string;
  /** O recorde, a sequência e o dia treinado. */
  destaque: string;
  /** O que há por trás: decide o tom da bolinha de cada tipo de série. */
  fundo: string;
  centrado?: boolean;
  maiusculas?: boolean;
}

/** Entrelinha da lista e das melhores séries: até aqui o bloco se aperta para caber mais um exercício. */
const APERTO = 0.74;

const escrever = (l: LetraDoMeio) => (t: string) => (l.maiusculas ? t.toLocaleUpperCase('pt-BR') : t);

function Lista({ area, letra, exercicios }: { area: Area; letra: LetraDoMeio; exercicios: Extract<MeioDoCartao, { tipo: 'lista' }>['exercicios'] }) {
  const grafia = escrever(letra);
  const passo = (letra.nome + letra.apoio) * 1.42;
  const alturaDe = (n: number, sobra: boolean) => n * passo - letra.apoio * 0.5 + (sobra ? letra.apoio * 1.1 : 0);
  let n = Math.min(MAXIMO_NA_LISTA, exercicios.length);
  while (n > 1 && alturaDe(n, exercicios.length > n) * APERTO > area.altura) n--;
  const lista = listaDoCartao(exercicios, n);
  const total = alturaDe(n, !!lista.mais);
  const e = Math.min(1, area.altura / total);
  const topo = area.y + (area.altura - total * e) / 2;
  const [nome, apoio] = [letra.nome * e, letra.apoio * e];
  return (
    <>
      {lista.exercicios.map((ex, i) => {
        const y = topo + i * passo * e + nome * 0.82;
        const bolinha = apoio * 0.27;
        const recuo = bolinha * 2 + 5;
        const larguras = ex.tipos.map((t) => recuo + larguraNaFonte(grafia(t.texto), letra.familia, apoio));
        const vao = apoio * 0.85;
        const cheio = larguras.reduce((a, b) => a + b, 0) + vao * (larguras.length - 1);
        const k = Math.min(1, area.largura / cheio);
        let x = letra.centrado ? area.x + (area.largura - cheio * k) / 2 : area.x;
        const yDoTipo = y + apoio * 1.22;
        return [
          <Letra key={`n${i}`} x={letra.centrado ? area.x + area.largura / 2 : area.x} y={y} familia={letra.familia} tamanho={nome} cor={letra.cor}
            ancora={letra.centrado ? 'middle' : 'start'} largura={area.largura}>{grafia(ex.nome)}</Letra>,
          ...ex.tipos.map((t, j) => {
            const aqui = x;
            x += (larguras[j]! + vao) * k;
            return [
              <Circle key={`b${i}-${j}`} cx={aqui + bolinha * k} cy={yDoTipo - apoio * 0.3 * k} r={bolinha * k} fill={corDaBolinha(t.cor, { fundo: letra.fundo, texto: letra.cor, suave: letra.suave })} />,
              <Letra key={`t${i}-${j}`} x={aqui + recuo * k} y={yDoTipo} familia={letra.familia} tamanho={apoio * k} cor={letra.suave} ancora="start">{grafia(t.texto)}</Letra>,
            ];
          }),
        ];
      })}
      {lista.mais ? (
        <Letra x={letra.centrado ? area.x + area.largura / 2 : area.x} y={topo + total * e - apoio * 0.1} familia={letra.familia} tamanho={apoio} cor={letra.suave}
          ancora={letra.centrado ? 'middle' : 'start'}>{grafia(lista.mais)}</Letra>
      ) : null}
    </>
  );
}

function Melhores({ area, letra, linhas }: { area: Area; letra: LetraDoMeio; linhas: Extract<MeioDoCartao, { tipo: 'melhores' }>['linhas'] }) {
  const grafia = escrever(letra);
  const passo = (letra.nome + letra.apoio) * 1.75;
  const e = Math.min(1, area.altura / (linhas.length * passo));
  const topo = area.y + (area.altura - linhas.length * passo * e) / 2;
  const [nome, apoio] = [letra.nome * e, letra.apoio * e];
  const direita = area.x + area.largura;
  return linhas.map((m, i) => {
    const y = topo + i * passo * e;
    const recuo = m.recorde ? nome * 1.15 : 0;
    const aMais = m.aMais ? larguraNaFonte(m.aMais, letra.familia, apoio) + 6 : 0;
    const base = y + nome * 1.5;
    return [
      <Rect key={`f${i}`} x={area.x} y={y} width={area.largura} height={1} fill={letra.suave} fillOpacity={0.45} />,
      m.recorde ? (
        <Em key={`t${i}`} x={area.x} y={base - nome * 0.84} escala={nome / 25}>
          <Path d={TRACO_DO_EMBLEMA.RECORDE} fill="none" stroke={letra.destaque} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        </Em>
      ) : null,
      <Letra key={`n${i}`} x={area.x + recuo} y={base} familia={letra.familia} tamanho={nome} cor={m.recorde ? letra.destaque : letra.cor} ancora="start" largura={area.largura - recuo}>{grafia(m.nome)}</Letra>,
      <Letra key={`s${i}`} x={area.x} y={base + nome * 1.12} familia={letra.familia} tamanho={nome} cor={letra.cor} ancora="start" largura={area.largura - aMais}>{grafia(m.serie)}</Letra>,
      m.aMais ? <Letra key={`m${i}`} x={direita} y={base + nome * 1.12} familia={letra.familia} tamanho={apoio} cor={letra.destaque} ancora="end">{m.aMais}</Letra> : null,
    ];
  });
}

function Semana({ area, letra, dias, sequencia }: { area: Area; letra: LetraDoMeio; dias: Extract<MeioDoCartao, { tipo: 'semana' }>['dias']; sequencia: string | null }) {
  const grafia = escrever(letra);
  const passo = area.largura / 7;
  const r = passo * 0.41;
  const total = letra.nome * 1.3 + letra.apoio * 1.6 + r * 2 + (sequencia ? letra.nome * 1.7 : 0);
  const topo = area.y + (area.altura - total) / 2;
  const meio = area.x + area.largura / 2;
  const yDosDias = topo + letra.nome * 1.3 + letra.apoio * 1.6 + r;
  return (
    <>
      <Letra x={meio} y={topo + letra.nome * 0.8} familia={letra.familia} tamanho={letra.nome} cor={letra.cor} largura={area.largura}>{grafia('Últimos 7 dias')}</Letra>
      {dias.map((d, i) => {
        const x = area.x + passo * (i + 0.5);
        return [
          <Letra key={`l${d.data}`} x={x} y={yDosDias - r - 6} familia={letra.familia} tamanho={letra.apoio} cor={d.hoje ? letra.cor : letra.suave} largura={passo - 2}>{grafia(d.hoje ? 'Hoje' : d.letra)}</Letra>,
          <Circle key={`c${d.data}`} cx={x} cy={yDosDias} r={r - 0.75} fill={d.treinou ? letra.destaque : 'none'} stroke={d.treinou ? letra.destaque : letra.suave} strokeWidth={1.5} />,
          d.hoje ? <Circle key={`h${d.data}`} cx={x} cy={yDosDias} r={r + 2.4} fill="none" stroke={letra.cor} strokeWidth={1.6} /> : null,
          <Letra key={`n${d.data}`} x={x} y={yDosDias + letra.apoio * 0.35} familia={letra.familia} tamanho={letra.apoio} cor={d.treinou ? textoSobre(letra.destaque) : letra.suave} largura={r * 1.6}>{String(d.numero)}</Letra>,
        ];
      })}
      {sequencia ? <Letra x={meio} y={topo + total} familia={letra.familia} tamanho={letra.nome} cor={letra.destaque} largura={area.largura}>{grafia(sequencia)}</Letra> : null}
    </>
  );
}

export type MeioDeTreino = Extract<MeioDoCartao, { tipo: 'lista' | 'melhores' | 'semana' }>;
export const ehDeTreino = (m: MeioDoCartao | null): m is MeioDeTreino => m?.tipo === 'lista' || m?.tipo === 'melhores' || m?.tipo === 'semana';

export function BlocoDoTreino({ meio, area, letra }: { meio: MeioDeTreino; area: Area; letra: LetraDoMeio }) {
  if (meio.tipo === 'lista') return <Lista area={area} letra={letra} exercicios={meio.exercicios} />;
  if (meio.tipo === 'melhores') return <Melhores area={area} letra={letra} linhas={meio.linhas} />;
  return <Semana area={area} letra={letra} dias={meio.dias} sequencia={meio.sequencia} />;
}

/** O elo com os enfeites, inteiro dentro de um quadrado de `lado` (`x`, `y` = o canto). */
function EloNoSvg({ patente, x, y, lado, fundo }: { patente: Rank; x: number; y: number; lado: number; fundo: 'ESCURO' | 'CLARO' }) {
  const quadro = quadroDaPatente(patente.codigo);
  const escala = lado / quadro.lado;
  return <Em x={x + lado / 2} y={y + quadro.alto * escala} escala={escala}><DesenhoComEnfeites patente={patente} tons={tonsDaPatente(patente.codigo, fundo)} /></Em>;
}

export type MeioDeConquista = Extract<MeioDoCartao, { tipo: 'emblemas' | 'elo' }>;

/** Um emblema só ou o elo, no quadrado de `lado` em volta de (`cx`, `cy`). O elo tem enfeites em volta e pede mais espaço: `folga`. */
export function Destaque({ meio, cx, cy, lado, folga = 1.2, fundo = 'ESCURO' }: { meio: MeioDeConquista; cx: number; cy: number; lado: number; folga?: number; fundo?: 'ESCURO' | 'CLARO' }) {
  if (meio.tipo === 'emblemas') return <EmblemaNoSvg face={meio.emblemas[0]!} x={cx - lado / 2} y={cy - lado / 2} lado={lado} />;
  const l = lado * folga;
  if (meio.imagem === null) return null;
  if (meio.imagem) return <SvgImagem x={cx - l / 2} y={cy - l / 2} width={l} height={l} href={meio.imagem} preserveAspectRatio="xMidYMid meet" />;
  return <EloNoSvg patente={meio.patente} x={cx - l / 2} y={cy - l / 2} lado={l} fundo={fundo} />;
}

/** Dois ou três emblemas pequenos em coluna, no canto da foto: o rosto fica livre e os nomes vão na linha de baixo. */
export const Coluna = ({ meio, x, y, lado }: { meio: Extract<MeioDoCartao, { tipo: 'emblemas' }>; x: number; y: number; lado: number }) =>
  meio.emblemas.map((e, i) => <EmblemaNoSvg key={e.tipo} face={e} x={x} y={y + i * (lado + 6)} lado={lado} />);

export const nomesDosEmblemas = (m: Extract<MeioDoCartao, { tipo: 'emblemas' }>): string => [...m.emblemas.map((e) => e.titulo), m.mais].filter(Boolean).join(' · ');

/** Emblemas lado a lado com o nome embaixo e, na ponta, o "+ 2", no meio da `area`. */
export function Fileira({ meio, area, letra, contorno }: { meio: Extract<MeioDoCartao, { tipo: 'emblemas' }>; area: Area; letra: LetraDoMeio; contorno?: string }) {
  const passo = area.largura / (meio.emblemas.length + (meio.mais ? 0.45 : 0));
  const altoDosNomes = letra.apoio * 2.5;
  const lado = Math.min(passo * 0.86, area.altura - altoDosNomes);
  const topo = area.y + (area.altura - lado - altoDosNomes) / 2;
  const grafia = escrever(letra);
  return (
    <>
      {meio.emblemas.map((e, i) => {
        const x = area.x + passo * (i + 0.5);
        const [um, dois] = emDuasLinhas(grafia(e.titulo), letra.familia, letra.apoio, passo - 6);
        return [
          <EmblemaNoSvg key={`e${e.tipo}`} face={e} x={x - lado / 2} y={topo} lado={lado} />,
          ...[um, dois].map((t, j) => (t ? (
            <Letra key={`${e.tipo}${j}`} x={x} y={topo + lado + letra.apoio * (1.15 + j * 1.05)} familia={letra.familia} tamanho={letra.apoio} cor={letra.cor} largura={passo - 6} contorno={contorno}>{t}</Letra>
          ) : null)),
        ];
      })}
      {meio.mais ? <Letra x={area.x + area.largura - passo * 0.22} y={topo + lado / 2 + letra.nome * 0.35} familia={letra.familia} tamanho={letra.nome} cor={letra.cor} contorno={contorno}>{meio.mais}</Letra> : null}
    </>
  );
}
