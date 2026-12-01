import { contraste, textoSobre } from '../tema/tokens';
import { dataCurta } from './formatos';
import type { Recorde } from './recordesPessoais';
import { textoDaCarga, type UnidadeDeCarga } from './unidadeDeCarga';

/**
 * Comemoração ("Mandou bem!") e cartão para compartilhar (Engajamento 0.4; P8 revisada pela D10 de 30/11/2026). O cartão é
 * uma imagem 9:16 (Stories) ou 4:5 (feed) com a logo da consultoria, o número do treino e Duração, Volume e Séries; o
 * modelo "Com foto" usa de fundo a foto que o aluno escolheu para o treino. Nunca leva peso corporal, medidas, dieta nem o
 * nome do aluno. Tudo aqui é regra pura; o desenho é `aluno/CartaoDoTreino` (SVG) e a imagem sai no aparelho, sem servidor.
 */

/** `12` → `12º`. */
export const ordinal = (n: number) => `${n}º`;

/**
 * A frase da comemoração. Hoje: "Esse é o seu 5º treino" (o total já inclui este; o primeiro diz "primeiro"). Outra data
 * o total não diz a posição dele, então: "Você já concluiu 12 treinos". Sem total (nunca baixou): nenhuma frase.
 */
export function fraseDoNumero(total: number | null, data: string, hoje: string): string | null {
  if (total == null || total < 1) return null;
  if (data === hoje) return total === 1 ? 'Esse é o seu primeiro treino' : `Esse é o seu ${ordinal(total)} treino`;
  return total === 1 ? 'Você já concluiu 1 treino' : `Você já concluiu ${total} treinos`;
}

/** O título grande do cartão: "12º treino", "12 treinos concluídos" ou "Treino concluído" (sem total). */
export function tituloDoCartao(total: number | null, data: string, hoje: string): string {
  if (total == null || total < 1) return 'Treino concluído';
  if (data === hoje) return total === 1 ? '1º treino' : `${ordinal(total)} treino`;
  return total === 1 ? '1 treino concluído' : `${total} treinos concluídos`;
}

/** Texto que não cabe na largura vira "…" no fim (o cartão não quebra linha). */
export function cortar(texto: string, maximo: number): string {
  const limpo = texto.trim().replace(/\s+/g, ' ');
  return limpo.length <= maximo ? limpo : `${limpo.slice(0, maximo - 1).trimEnd()}…`;
}

/** Linha de baixo do título: "Treino A · 19/10". */
export function subtituloDoCartao(nomeDoTreino: string, data: string): string {
  return `${cortar(nomeDoTreino, 30)} · ${dataCurta(data)}`;
}

// ---- Proporção ----

export type Proporcao = '9:16' | '4:5';
export const LARGURA_DO_CARTAO = 1080;
const ALTURAS: Record<Proporcao, number> = { '9:16': 1920, '4:5': 1350 };
export const ROTULO_DA_PROPORCAO: Record<Proporcao, string> = { '9:16': 'Stories 9:16', '4:5': 'Feed 4:5' };

/** O arquivo sai sempre com 1080 de largura: 1080 × 1920 (Stories) ou 1080 × 1350 (feed). */
export const dimensoesDoCartao = (p: Proporcao) => ({ largura: LARGURA_DO_CARTAO, altura: ALTURAS[p] });

/** `treino-2026-10-19-stories.png` / `treino-2026-10-19-feed.png`. */
export const nomeDoArquivoDoCartao = (data: string, p: Proporcao) => `treino-${data}-${p === '9:16' ? 'stories' : 'feed'}.png`;

// ---- Modelos ----

export type ModeloDoCartao = 'foto' | 'marca' | 'escuro' | 'claro' | 'lista';
export const ROTULO_DO_MODELO: Record<ModeloDoCartao, string> = {
  foto: 'Com foto',
  marca: 'Cor da marca',
  escuro: 'Escuro',
  claro: 'Claro',
  lista: 'Lista de exercícios',
};

/**
 * "Com foto" só existe se há foto do treino e fica por último: a foto é privada no Salvar treino ("só você e seu
 * treinador veem"), então o cartão nunca abre nela; ela só entra se o aluno for até ela. A ordem é a do deslizar.
 */
export function modelosDisponiveis(comFoto: boolean): ModeloDoCartao[] {
  return ['marca', 'escuro', 'claro', 'lista', ...(comFoto ? (['foto'] as const) : [])];
}

/**
 * O modelo na tela: o que o aluno escolheu (pelo id, para a foto que chega depois não trocar a escolha) ou, sem escolha
 * ou com a escolhida indisponível (a foto falhou), o primeiro sem foto.
 */
export function modeloNaTela(escolhido: ModeloDoCartao | null, disponiveis: readonly ModeloDoCartao[]): ModeloDoCartao {
  return escolhido && disponiveis.includes(escolhido) ? escolhido : disponiveis.find((m) => m !== 'foto') ?? 'marca';
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const NEUTRA = '#333333';
const ESCURO = '#111318';
const CLARO = '#F7F7F5';

export interface CoresDoCartao {
  fundo: string;
  texto: string;
  suave: string;
  /** Barrinha de destaque (a marca, se ela aparece no fundo com 3:1; senão a cor do texto). */
  acento: string;
}

/** Cores fixas de cada modelo (é uma imagem: não segue o tema do aparelho). No "Com foto" o fundo é a foto escurecida. */
export function coresDoModelo(modelo: ModeloDoCartao, corPrimaria: string | null | undefined): CoresDoCartao {
  const marca = typeof corPrimaria === 'string' && HEX.test(corPrimaria) ? corPrimaria : NEUTRA;
  const comAcento = (fundo: string, texto: string, suave: string): CoresDoCartao => ({
    fundo, texto, suave, acento: contraste(marca, fundo) >= 3 ? marca : texto,
  });
  if (modelo === 'foto') return { fundo: ESCURO, texto: '#FFFFFF', suave: '#FFFFFF', acento: '#FFFFFF' };
  if (modelo === 'marca') {
    const texto = textoSobre(marca);
    return { fundo: marca, texto, suave: texto, acento: texto };
  }
  if (modelo === 'claro') return comAcento(CLARO, ESCURO, '#5F6368');
  return comAcento(ESCURO, '#FFFFFF', '#9AA0A6');
}

/**
 * Escurecimento da foto (paradas de um degradê vertical em preto): forte em cima, onde fica o nome da consultoria, e
 * embaixo, onde ficam o título e os números; a foto aparece no meio. Com 0,6 de preto, texto branco passa de 4,5:1 até
 * sobre uma foto toda branca (`cartaoDoTreino.test.ts`).
 */
export function paradasDoEscurecimento(altura: number): { posicao: number; opacidade: number }[] {
  const topo = FIM_DO_TOPO / altura;
  const base = inicioDoTexto(altura) / altura;
  const meio = (topo + base) / 2;
  return [
    { posicao: 0, opacidade: 0.7 },
    { posicao: topo, opacidade: 0.6 },
    { posicao: meio, opacidade: 0.15 },
    { posicao: base, opacidade: 0.6 },
    { posicao: 1, opacidade: 0.8 },
  ];
}

/** Opacidade do degradê numa altura (interpolação linear entre as paradas, como o SVG faz). */
export function opacidadeEm(paradas: readonly { posicao: number; opacidade: number }[], posicao: number): number {
  for (let i = 1; i < paradas.length; i++) {
    const a = paradas[i - 1]!;
    const b = paradas[i]!;
    if (posicao <= b.posicao) return a.opacidade + ((b.opacidade - a.opacidade) * (posicao - a.posicao)) / (b.posicao - a.posicao || 1);
  }
  return paradas[paradas.length - 1]!.opacidade;
}

// ---- Arranjo (em unidades do SVG, 1080 de largura) ----

/** Fim da faixa de cima (logo e nome); o texto de cima nunca passa daqui. */
export const FIM_DO_TOPO = 380;
/** Onde começa o bloco de baixo (rótulo, título, nome do treino, números). */
export const inicioDoTexto = (altura: number) => altura - 680;

/** As linhas do cartão, ancoradas embaixo, para as duas proporções. */
export function arranjoDoCartao(altura: number) {
  return {
    rotulo: altura - 590,
    titulo: altura - 470,
    subtitulo: altura - 390,
    valores: altura - 230,
    rotulosDosValores: altura - 172,
    via: altura - 60,
    /** Área da lista de exercícios (modelo "Lista"): entre a faixa de cima e o bloco de baixo. */
    lista: { topo: FIM_DO_TOPO + 40, fim: inicioDoTexto(altura) - 20, passo: 72 },
  };
}

export interface ExercicioDaLista {
  nome: string;
  series: number;
}

/** As linhas da lista que cabem; o que sobra vira "+ N exercícios". */
export function linhasDaLista(exercicios: readonly ExercicioDaLista[], altura: number): { linhas: string[]; resto: string | null } {
  const { lista } = arranjoDoCartao(altura);
  const cabem = Math.max(1, Math.floor((lista.fim - lista.topo) / lista.passo));
  const todas = exercicios.map((e) => `${e.series}× ${cortar(e.nome, 30)}`);
  if (todas.length <= cabem) return { linhas: todas, resto: null };
  const ficam = cabem - 1;
  const sobram = todas.length - ficam;
  return { linhas: todas.slice(0, ficam), resto: `+ ${sobram} ${sobram === 1 ? 'exercício' : 'exercícios'}` };
}

// ---- Recordes e texto copiável ----

export interface RecordeDoExercicio {
  nome: string;
  carga: number;
  repeticoes: number;
}

/**
 * Um recorde por exercício (a regra é a de `recordesPessoais`): da série recordista, a de maior carga (empate: mais
 * repetições). A contagem da frase é a de exercícios, a mesma da lista mostrada.
 */
export function recordesPorExercicio(exercicios: readonly { nome: string; recordes: readonly Recorde[] }[]): RecordeDoExercicio[] {
  return exercicios.flatMap(({ nome, recordes }) => {
    const melhor = [...recordes].sort((a, b) => b.carga - a.carga || b.repeticoes - a.repeticoes)[0];
    return melhor ? [{ nome, carga: melhor.carga, repeticoes: melhor.repeticoes }] : [];
  });
}

/** "2 recordes: Mesa flexora 70 kg × 9 · Cadeira flexora 55 kg × 8"; nenhum = `null` (o bloco some). */
export function fraseDosRecordes(recordes: readonly RecordeDoExercicio[], unidade: UnidadeDeCarga): string | null {
  if (!recordes.length) return null;
  const lista = recordes.map((r) => `${r.nome} ${textoDaCarga(r.carga, unidade)} × ${r.repeticoes}`).join(' · ');
  return `${recordes.length} ${recordes.length === 1 ? 'recorde' : 'recordes'}: ${lista}`;
}

export interface NumerosDoTreino {
  /** "52 min" ou "—". */
  duracao: string;
  /** "1.425 kg" ou "—". */
  volume: string;
  /** Séries marcadas (D9: todas). */
  series: number;
}

/** O resumo que "Copiar texto" põe na área de transferência: treino, números e recordes. Nada de peso corporal. */
export function textoParaCopiar(p: { subtitulo: string; numeros: NumerosDoTreino; recordes: string | null }): string {
  return [
    `Treino concluído: ${p.subtitulo}`,
    `Duração: ${p.numeros.duracao}`,
    `Volume: ${p.numeros.volume}`,
    `Séries: ${p.numeros.series}`,
    ...(p.recordes ? [p.recordes] : []),
  ].join('\n');
}
