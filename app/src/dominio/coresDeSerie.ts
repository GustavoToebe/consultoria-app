import type { Tema } from '../api/tipos';
import {
  contraste, misturar, tingido, type ChaveDeIdentificacao, type CorDeIdentificacao, type Cores, type VarianteDoTema,
} from '../tema/tokens';
import { avaliarMarca, PALETAS, type AvaliacaoDaMarca, type Paleta } from './paletas';

/**
 * Cor de tipo de série escolhida pelo treinador (`docs/planos/cores-e-acessibilidade-21-12.md`): um HEX só, que o app
 * deriva para cada tema, e o modo daltônico (paleta distinguível e marcador que não é cor). Só regra pura; a tela vem depois.
 */

/**
 * Chave desligada (22/12): esconde o seletor de cor do tipo na Metodologia. O app instalado antes da OTA que tolera `cor`
 * (`offline/formatoDoPacote`) descarta o plano offline. Ligar só com a OTA/APK nos aparelhos, junto de
 * `COR_DO_TIPO_NO_ALUNO` em `AlunoAppService` (API).
 */
export const COR_DO_TIPO_LIGADA: boolean = false;

export type CorHex = `#${string}`;

/** A cor de um tipo na hora de pintar: uma chave da paleta de identificação (padrão de hoje) ou o HEX do treinador. */
export type CorDoTipoDeSerie = ChaveDeIdentificacao | CorHex;

/** Paleta pronta do seletor: as mesmas da marca (todas passam 4,5:1 com texto branco), sem criar outra lista para manter. */
export const PALETA_DE_TIPOS: readonly Paleta[] = PALETAS;

const HEX = /^#[0-9a-f]{6}$/i;

export function ehHexDeCor(valor: unknown): valor is CorHex {
  return typeof valor === 'string' && HEX.test(valor);
}

/** `#rrggbb` com espaços nas pontas vira `#RRGGBB` (como a API guarda); qualquer outra coisa é `null`. */
export function normalizarHex(valor: unknown): CorHex | null {
  const t = typeof valor === 'string' ? valor.trim() : '';
  return HEX.test(t) ? (t.toUpperCase() as CorHex) : null;
}

/**
 * Trava do seletor: a mesma régua da marca (`avaliarMarca`: 4,5:1 com texto branco bloqueia; ícone apagado em algum tema só
 * avisa), mais o formato. A cor que passa sempre ganha um tom legível em cada tema (`derivarCorDoTipo`).
 */
export function avaliarCorDoTipo(hex: string, tema: Tema): AvaliacaoDaMarca {
  if (!ehHexDeCor(hex)) return { bloqueia: 'Use uma cor no formato #RRGGBB.', aviso: null };
  return avaliarMarca(hex, tema);
}

/**
 * Tom legível de um HEX no tema em uso: escurece (claro, areia) ou clareia (escuro) o próprio HEX, sem trocar o matiz, até a cor
 * passar 4,5:1 (7:1 no contraste alto) sobre as superfícies do tema e sobre o fundo do selo (`tingido`). `fundo` = `tingido`
 * sobre a `superficie`, como as cores de identificação de hoje.
 */
export function derivarCorDoTipo(hex: string, cores: Cores, variante: VarianteDoTema, contrasteAlto = false): CorDeIdentificacao {
  const base = normalizarHex(hex) ?? '#808080';
  const alvo = contrasteAlto ? 7 : 4.5;
  const extremo = variante === 'escuro' ? '#FFFFFF' : '#000000';
  const superficies = [cores.superficie, cores.superficie2, cores.superficie3, cores.sobre];
  const serve = (c: string) => [...superficies, tingido(c, cores.superficie)].every((s) => contraste(c, s) >= alvo);
  let cor: string = base;
  for (let passo = 1; !serve(cor) && passo <= 50; passo += 1) cor = misturar(base, extremo, passo / 50);
  return { cor, fundo: tingido(cor, cores.superficie) };
}

/**
 * O que a tela pinta: chave da paleta usa a `identificacao` do tema (`useTema().identificacao`); HEX é derivado. Sem cor, `null`
 * (selo neutro).
 */
export function corDeIdentificacaoDoTipo(
  cor: CorDoTipoDeSerie | null,
  identificacao: Record<ChaveDeIdentificacao, CorDeIdentificacao>,
  cores: Cores,
  variante: VarianteDoTema,
  contrasteAlto = false,
): CorDeIdentificacao | null {
  if (!cor) return null;
  return ehHexDeCor(cor) ? derivarCorDoTipo(cor, cores, variante, contrasteAlto) : identificacao[cor] ?? null;
}

/**
 * Modo daltônico: no lugar de cada chave de identificação (azul, índigo e violeta se confundem), um tom da paleta de Okabe e Ito,
 * que se separa na protanopia, deuteranopia e tritanopia (`coresDeSerie.test.ts` mede). Também passa por `derivarCorDoTipo`.
 */
export const PALETA_DALTONICA: Readonly<Record<ChaveDeIdentificacao, CorHex>> = {
  CIANO: '#56B4E9',
  AZUL: '#F0E442',
  INDIGO: '#0072B2',
  VIOLETA: '#D55E00',
  MAGENTA: '#CC79A7',
};

/** Forma do marcador que não é cor; a tela desenha (círculo, quadrado, losango, triângulo, hexágono ou pílula). */
export type FormaDoMarcador = 'CIRCULO' | 'QUADRADO' | 'LOSANGO' | 'TRIANGULO' | 'HEXAGONO' | 'PILULA';

export interface MarcadorDoTipo {
  /** Uma letra maiúscula (ou "•" quando o tipo não tem nome nem papel que dê uma). */
  letra: string;
  forma: FormaDoMarcador;
}

const MARCADOR_DO_TIPO: Readonly<Record<string, MarcadorDoTipo>> = {
  WARM_UP: { letra: 'A', forma: 'CIRCULO' },
  FEEDER: { letra: 'F', forma: 'QUADRADO' },
  WORKING: { letra: 'W', forma: 'LOSANGO' },
  TOP_SET: { letra: 'T', forma: 'TRIANGULO' },
  BACK_OFF: { letra: 'B', forma: 'HEXAGONO' },
};

const TIPO_DO_PAPEL: Readonly<Record<string, string>> = {
  AQUECIMENTO: 'WARM_UP',
  PREPARACAO: 'FEEDER',
  TRABALHO: 'WORKING',
  POS_TRABALHO: 'BACK_OFF',
};

/**
 * Marcador não-cor do tipo (modo daltônico; selos e faixas): os cinco códigos padrão têm letra e forma próprias; tipo do
 * treinador herda a forma do papel e leva a inicial do próprio nome (a letra da forma do papel sem nome); papel "Outro" ou
 * desconhecido vira pílula. Sem código nem papel, `null`.
 */
export function marcadorDoTipoDeSerie(codigo: string | null | undefined, papel: string | null | undefined, nome?: string | null): MarcadorDoTipo | null {
  if (codigo && Object.hasOwn(MARCADOR_DO_TIPO, codigo)) return MARCADOR_DO_TIPO[codigo];
  if (!codigo && !papel) return null;
  const inicial = nome?.trim().charAt(0).toLocaleUpperCase('pt-BR') || null;
  const doPapel = papel && Object.hasOwn(TIPO_DO_PAPEL, papel) ? MARCADOR_DO_TIPO[TIPO_DO_PAPEL[papel]] : null;
  return { letra: inicial ?? doPapel?.letra ?? '•', forma: doPapel?.forma ?? 'PILULA' };
}
