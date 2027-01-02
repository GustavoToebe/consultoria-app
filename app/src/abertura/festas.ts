/**
 * Temas de fim de ano e modo claro da abertura e do carregamento (plano `docs/planos/carregamento-natal-ano-novo-23-12.md`).
 * Puro, sem `react-native`: o `public/abertura-tema.js` repete as datas, a chave e os fundos (o `festas.test.ts` confere).
 */
import { COR } from './medidas';

export type Festa = 'natal' | 'ano-novo';
export type ModoDaAbertura = 'ESCURO' | 'CLARO';

/** O relógio de Brasília (sem horário de verão desde 2019), lido pelos campos UTC. */
const emBrasilia = (agora: number) => new Date(agora - 3 * 3_600_000);

/**
 * A festa do instante (ms), pelo dia de Brasília e não pelo fuso do aparelho; `null` = telas de sempre. Vale todo ano
 * (01/01/2027): Natal de 01/12 a 27/12, Ano Novo de 28/12 a 04/01. O `public/abertura-tema.js` repete a regra.
 */
export function festaDoInstante(agora: number): Festa | null {
  const d = emBrasilia(agora);
  if (d.getUTCMonth() === 11) return d.getUTCDate() <= 27 ? 'natal' : 'ano-novo';
  return d.getUTCMonth() === 0 && d.getUTCDate() <= 4 ? 'ano-novo' : null;
}

/** O ano que a virada comemora: em dezembro, o seguinte. */
export const anoDaVirada = (agora: number): number => {
  const d = emBrasilia(agora);
  return d.getUTCFullYear() + (d.getUTCMonth() === 11 ? 1 : 0);
};

/**
 * Ícone da aba (web) com o gorro ou o chapéu. `festa` nula (sem login, ou fora da festa) devolve os ícones de sempre. Os
 * normais ficam guardados com outro `rel`, senão o navegador prefere o .ico.
 */
export function trocarIconeDaAba(doc: Document, festa: Festa | null): void {
  doc.querySelector('link[data-da-festa]')?.remove();
  doc.querySelectorAll('link[rel="icon"], link[rel="icon-guardado"]').forEach((l) => l.setAttribute('rel', festa ? 'icon-guardado' : 'icon'));
  if (!festa) return;
  const link = doc.createElement('link');
  link.setAttribute('rel', 'icon');
  link.setAttribute('type', 'image/svg+xml');
  link.setAttribute('href', `/favicon-${festa}.svg`);
  link.setAttribute('data-da-festa', '');
  doc.head.appendChild(link);
}

/**
 * O modo que o app usou por último neste aparelho (`TemaProvider`), para a abertura não destoar da tela que vem depois.
 * Sem valor = seguir o aparelho. É aparência, não dado da pessoa.
 */
export const CHAVE_MODO_DA_ABERTURA = 'treinos:abertura:modo';
export const lerModoGuardado = (texto: string | null | undefined): ModoDaAbertura | null =>
  texto === 'CLARO' || texto === 'ESCURO' ? texto : null;

export type CoresDaAbertura = Record<keyof typeof COR, string> & {
  linhaDaGrade: string;
  cruz: string;
  brilho: string;
  botao: string;
  textoDoBotao: string;
  botaoPressionado: string;
};

const ESCURO: CoresDaAbertura = {
  ...COR,
  linhaDaGrade: 'rgba(255,255,255,.035)',
  cruz: 'rgba(255,255,255,.22)',
  brilho: 'rgba(225,29,42,.18)',
  botao: '#F2F0EC',
  textoDoBotao: '#0A0A0A',
  botaoPressionado: '#FFFFFF',
};
const CLARO: CoresDaAbertura = {
  ...COR,
  fundo: '#F5F5F4',
  texto: '#171716',
  secundario: '#5F5C56',
  trilho: '#DAD8D4',
  ponto: '#BDBAB4',
  apagado: '#A19E98',
  canto: '#A19E98',
  colar: '#8F8C86',
  blocoCinza: 'rgba(0,0,0,0.035)',
  blocoCinzaBorda: 'rgba(0,0,0,0.11)',
  blocoVermelho: 'rgba(225,29,42,0.09)',
  linhaDaGrade: 'rgba(0,0,0,.05)',
  cruz: 'rgba(0,0,0,.26)',
  brilho: 'rgba(225,29,42,.10)',
  botao: '#171716',
  textoDoBotao: '#FFFFFF',
  botaoPressionado: '#000000',
};

/** Fundo das telas claras; no escuro é sempre `COR.fundo`, o da abertura nativa. */
export const FUNDO_CLARO: Record<Festa | 'normal', string> = { normal: '#F5F5F4', natal: '#F3F6F8', 'ano-novo': '#F7F6F4' };

export const coresDaAbertura = (modo: ModoDaAbertura, festa: Festa | null): CoresDaAbertura =>
  modo === 'ESCURO' ? ESCURO : { ...CLARO, fundo: FUNDO_CLARO[festa ?? 'normal'] };

/** Cores dos enfeites do Natal, por modo. */
export const NATAL = {
  ESCURO: {
    neve: '#FFFFFF', neveOpacidade: [0.38, 0.6, 0.85], verde: '#2E9E62', ouro: '#E9B949', fio: '#4F6B58', chaoDeTras: '#1B1E21', chao: '#24282C',
    aba: '#F4F6F8', abaBorda: '#F4F6F8', gorro: '#C5141F', dobra: '#8E0E16', lampadas: ['#E11D2A', '#E9B949', '#35B06F', '#F2F0EC'],
    arvore: '#1F6B43', arvoreDeTras: '#19553A', presente: 0.17, presenteBorda: 0.45, bola: '#1F8A52',
  },
  CLARO: {
    neve: '#9FB4C8', neveOpacidade: [0.45, 0.6, 0.8], verde: '#1F8A52', ouro: '#D79A1E', fio: '#7C9484', chaoDeTras: '#E3E9EE', chao: '#FFFFFF',
    aba: '#FFFFFF', abaBorda: '#B9C6D1', gorro: '#C5141F', dobra: '#8E0E16', lampadas: ['#E11D2A', '#E3A72B', '#24965B', '#4C8FC7'],
    arvore: '#24965B', arvoreDeTras: '#5FB487', presente: 0.13, presenteBorda: 0.5, bola: '#1F8A52',
  },
} as const;

/** Cores dos enfeites do Ano Novo, por modo. */
export const ANO_NOVO = {
  ESCURO: { ouro: '#EDBE4C', ouroClaro: '#F7DC95', branco: '#F2F0EC', contornoDoAno: 0.42 },
  CLARO: { ouro: '#C98A12', ouroClaro: '#E3B04B', branco: '#8C8983', contornoDoAno: 0.6 },
} as const;

/** O que muda de texto em cada festa ("Carregando…" e "Sem conexão." continuam). */
export const textosDaFesta = (ano: number): Record<Festa, { saudacao: string; demora: string; frases: readonly [string, string, string, string] }> => ({
  natal: {
    saudacao: 'Feliz Natal!',
    demora: 'O trenó atrasou um pouco.',
    frases: ['Aquecendo o peru…', 'Carregando o trenó…', 'Contando os presentes…', 'Quase lá, ho ho ho…'],
  },
  'ano-novo': {
    saudacao: `Feliz ${ano}!`,
    demora: 'A virada está demorando.',
    frases: [`Fechando ${ano - 1}…`, 'Ajustando as metas…', `Aquecendo para ${ano}…`, 'Quase lá…'],
  },
});

/** Gorro e chapéu, em unidades do símbolo de 56×48 (as barras da abertura são 2,25×); ficam acima da barra de cima. */
export const CHAPEU = {
  natal: {
    lugar: 'translate(3.5 -6.5) scale(.86) rotate(-7 28 0)',
    corpo: 'M7 -6 C10 -27 24 -39 39 -36 C50 -34 57 -26 60 -14 C54 -20 48 -21 45 -18 C47 -14 48 -10 48 -6Z',
    dobra: 'M45 -18 C41 -24 36 -27 30 -28',
  },
  'ano-novo': {
    lugar: 'translate(4 -8.5) scale(.86) rotate(-8 28 0)',
    corpo: 'M28 -40 L45 1 Q28 7 11 1Z',
    listras: ['M22.6 -27 L36.6 -19.4 L39.5 -12.4 L19.4 -19.3Z', 'M16.2 -11.5 L43 -4 L45 1 Q43 2 41 2.5 L13.4 -4.8Z'],
  },
} as const;

/** Batimento de cada festa: a árvore e o rojão, no lugar do traço de sempre. */
export const ECG_DA_FESTA: Record<Festa, string> = {
  natal: 'M0 52 H72 L88 38 H80 L97 22 H90 L110 2 L130 22 H123 L140 38 H132 L148 52 H220',
  'ano-novo': 'M0 48 H78 L88 40 L96 48 L110 8 L124 48 H220',
};
/** Fita e laço do presente, sobre um bloco de 96×26 (o laço passa 13 px do topo). */
export const LACO = 'M48 0 C40 -13 28 -9 34 -2 C37 1 43 0 48 0 C53 0 59 1 62 -2 C68 -9 56 -13 48 0Z';
export const CHAO = {
  altura: 80,
  tras: 'M0 32 C70 0 130 12 200 22 C270 32 330 6 390 14 V80 H0Z',
  frente: 'M0 52 C90 32 170 58 250 42 C310 32 350 38 390 46 V80 H0Z',
} as const;
/** Pinheiro de quatro barras (as da marca), `escala` 1: larguras 14, 28, 42 e 56, altura 9, espaço 4, tronco de 8. */
export const PINHEIRO = { larguras: [14, 28, 42, 56], altura: 9, espaco: 4, tronco: [8, 14] } as const;

export function estrela(cx: number, cy: number, raio: number): string {
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? raio : raio * 0.44;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
}

/** Raios de um rojão de raio `r` centrado em (r+4, r+4): os pares vão até a ponta, os ímpares param antes. */
export function raiosDoFogo(r: number, total = 14): { par: boolean; x1: number; y1: number; x2: number; y2: number; px: number; py: number }[] {
  const c = r + 4;
  return Array.from({ length: total }, (_, i) => {
    const a = (2 * Math.PI * i) / total;
    const par = i % 2 === 0;
    const [de, ate] = par ? [0.34, 1] : [0.42, 0.72];
    const x = (q: number) => c + q * r * Math.cos(a);
    const y = (q: number) => c + q * r * Math.sin(a);
    return { par, x1: x(de), y1: y(de), x2: x(ate - 0.1), y2: y(ate - 0.1), px: x(ate), py: y(ate) };
  });
}

/** Sorteio com semente (mulberry32): a neve e o confete caem sempre do mesmo desenho, sem piscar entre dois renders. */
export function sorteioFixo(semente: number): () => number {
  let s = semente;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
