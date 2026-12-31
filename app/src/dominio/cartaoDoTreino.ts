import type { Configuracao, ExercicioPlano } from '../api/tipos';
import { contraste, misturar, PALETA_DE_IDENTIFICACAO, textoSobre } from '../tema/tokens';
import { ehHexDeCor, type CorDoTipoDeSerie } from './coresDeSerie';
import { corDoTipoDeSerie } from './corDaSerie';
import { dataCurta } from './formatos';
import { nomeDoTipo, tipoPorCodigo } from './metodologia';
import type { Recorde } from './recordesPessoais';
import { textoDaDuracao } from './conclusaoNaTela';
import type { Volume } from './etapas';
import { duracaoFalada, seriesMarcadas, textoDoVolumeAoVivo, type RegistroDoVolume } from './treinoAoVivo';
import { textoDaCarga, type UnidadeDeCarga } from './unidadeDeCarga';

/**
 * Comemoração ("Mandou bem!") e cartão para compartilhar (Engajamento 0.4; P8 revisada pela D10 de 30/11/2026). O cartão é
 * uma imagem 9:16 (Stories) ou 4:5 (feed): o layout (`layoutsDoCartao`) diz o que ela mostra e o fundo, a cor ou a foto
 * por trás (a do treino ou a que o aluno escolhe na própria tela). Nunca leva peso corporal, medidas, dieta nem o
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

/** `treino-2026-10-19-stories.png` / `cardio-2026-10-19-feed.png`. */
export const nomeDoArquivoDoCartao = (data: string, p: Proporcao, assunto: 'treino' | 'cardio' | 'conquista' = 'treino') => `${assunto}-${data}-${p === '9:16' ? 'stories' : 'feed'}.png`;

// ---- Fundo ----

/** A cor ou a foto por trás do cartão; o que ele mostra é o layout (`layoutsDoCartao`). */
export type FundoDoCartao = 'marca' | 'escuro' | 'claro' | 'transparente' | 'foto';
export const ROTULO_DO_FUNDO: Record<FundoDoCartao, string> = {
  marca: 'Cor da marca',
  escuro: 'Escuro',
  claro: 'Claro',
  transparente: 'Transparente',
  foto: 'Com foto',
};

/**
 * "Com foto" só existe se há foto e fica por último: a do treino é privada no Salvar treino ("só você e seu treinador
 * veem"), então o cartão nunca abre nela; ela só entra se o aluno for até ela ou escolher uma foto na tela.
 */
export const fundosDisponiveis = (comFoto: boolean): FundoDoCartao[] => ['marca', 'escuro', 'claro', 'transparente', ...(comFoto ? (['foto'] as const) : [])];

/**
 * O fundo na tela: o que o aluno escolheu (pelo id, para a foto que chega depois não trocar a escolha) ou, sem escolha
 * ou com a foto indisponível (falhou ou foi removida), a cor da marca.
 */
export const fundoNaTela = (escolhido: FundoDoCartao | null, disponiveis: readonly FundoDoCartao[]): FundoDoCartao =>
  (escolhido && disponiveis.includes(escolhido) ? escolhido : 'marca');

const HEX = /^#[0-9a-fA-F]{6}$/;
const NEUTRA = '#333333';
const ESCURO = '#111318';
const CLARO = '#F7F7F5';

export interface CoresDoCartao {
  fundo: string;
  texto: string;
  suave: string;
  /** Só no transparente: o contorno do texto, para ler sobre foto clara e escura. */
  contorno?: string;
}

/**
 * Cores fixas de cada fundo (é uma imagem: não segue o tema do aparelho). Com foto ou transparente, o `fundo` é o que se
 * supõe por trás do texto; no transparente o desenho não o pinta.
 */
export function coresDoFundo(fundo: FundoDoCartao, corPrimaria: string | null | undefined): CoresDoCartao {
  if (fundo === 'foto') return { fundo: ESCURO, texto: '#FFFFFF', suave: '#FFFFFF' };
  if (fundo === 'transparente') return { fundo: ESCURO, texto: '#FFFFFF', suave: '#FFFFFF', contorno: ESCURO };
  if (fundo === 'claro') return { fundo: CLARO, texto: ESCURO, suave: '#5F6368' };
  if (fundo === 'escuro') return { fundo: ESCURO, texto: '#FFFFFF', suave: '#9AA0A6' };
  const marca = typeof corPrimaria === 'string' && HEX.test(corPrimaria) ? corPrimaria : NEUTRA;
  const texto = textoSobre(marca);
  return { fundo: marca, texto, suave: texto };
}

// ---- Lista de exercícios ----

/** As séries feitas de um tipo num exercício. `nome` é o da metodologia do plano (tipo fora dela, o código; sem tipo, "Série"). */
export interface TipoFeito {
  codigo: string;
  nome: string;
  /** Cor do tipo (a chave padrão ou o HEX do treinador, `TipoDeSerie.cor`), sempre no cartão; `null` = neutra. */
  cor: CorDoTipoDeSerie | null;
  quantidade: number;
}

/** Um exercício da lista: o nome e as séries FEITAS por tipo, na ordem em que o tipo aparece no exercício. */
export interface ExercicioDaLista {
  nome: string;
  tipos: TipoFeito[];
}

const SEM_TIPO = 'Série';

/**
 * Os exercícios do cartão a partir do treino do dia (o exercício como valeu no dia, a alternativa se trocado): só série
 * MARCADA conta, de qualquer tipo (`seriesMarcadas` com `TODAS`: a lista mostra o aquecimento e o feeder por tipo; o total "Séries" do cartão só conta as de trabalho; no "Fiz em parte" também), somada por tipo, cada tipo
 * uma vez, na ordem em que aparece no exercício. Exercício sem série feita sai; tipo sem série feita não aparece.
 */
export function exerciciosDoCartao(
  exercicios: readonly ExercicioPlano[],
  registroDe: (serieUid: string) => RegistroDoVolume | undefined,
  metodologia: Configuracao | null | undefined,
): ExercicioDaLista[] {
  return exercicios.flatMap((e) => {
    const tipos = new Map<string, TipoFeito>();
    for (const s of e.series) {
      if (!seriesMarcadas({ exercicios: [{ ...e, series: [s] }] }, registroDe, null, 'TODAS')) continue;
      const codigo = s.tipo?.trim() ?? '';
      const atual = tipos.get(codigo);
      if (atual) atual.quantidade++;
      else {
        const tipo = codigo ? tipoPorCodigo(metodologia, codigo) : null;
        const cor = codigo ? corDoTipoDeSerie(codigo, tipo?.papel ?? null, tipo?.cor) : null;
        tipos.set(codigo, { codigo, nome: nomeDoTipo(metodologia, codigo) || SEM_TIPO, cor, quantidade: 1 });
      }
    }
    return tipos.size ? [{ nome: e.nome, tipos: [...tipos.values()] }] : [];
  });
}

/** "Cadeira flexora: 1 Aquecimento, 2 FS, 3 WS": nome inteiro do tipo, para o leitor de tela e o texto copiado. */
export function textoDoExercicio(e: ExercicioDaLista): string {
  const tipos = e.tipos.map((t) => (t.codigo ? `${t.quantidade} ${t.nome}` : `${t.quantidade} ${t.quantidade === 1 ? 'série' : 'séries'}`));
  return `${e.nome}: ${tipos.join(', ')}`;
}

/**
 * Largura estimada de um texto na fonte do sistema (o SVG não quebra linha nem mede): por classe de letra, com folga para
 * cima, para que nada passe da margem. Negrito ~8% mais largo; extranegrito, ~15%.
 */
export function larguraDoTexto(texto: string, fonte: number, peso = 400): number {
  let em = 0;
  for (const ch of texto) {
    if (/[ijlI.,:;'|!]/.test(ch)) em += 0.28;
    else if (/[ftr ]/.test(ch)) em += 0.34;
    else if (/[mwMW]/.test(ch)) em += 0.92;
    else if (/\p{Lu}/u.test(ch)) em += 0.74;
    else em += 0.57;
  }
  return em * fonte * (peso >= 800 ? 1.15 : peso >= 600 ? 1.08 : 1);
}

const emLinhas = (texto: string, largura: number, fonte: number, peso: number): string[] =>
  texto.trim().split(/\s+/).reduce<string[]>((linhas, palavra) => {
    const junto = linhas.length ? `${linhas[linhas.length - 1]} ${palavra}` : palavra;
    return linhas.length && larguraDoTexto(junto, fonte, peso) <= largura ? [...linhas.slice(0, -1), junto] : [...linhas, palavra];
  }, []);

/** O texto inteiro em até `maximo` linhas, quebrado entre palavras e sem "…": o que não cabe diminui a fonte. */
export function textoQueCabe(texto: string, largura: number, fonte: number, peso: number, maximo = 2): { linhas: string[]; fonte: number } {
  let f = fonte;
  let linhas = emLinhas(texto, largura, f, peso);
  while (f > 4 && (linhas.length > maximo || linhas.some((l) => larguraDoTexto(l, f, peso) > largura))) {
    f *= 0.96;
    linhas = emLinhas(texto, largura, f, peso);
  }
  return { linhas, fonte: f };
}

/** A cor pedida, clareada ou escurecida só até ter o contraste sobre o fundo do cartão. */
export function corLegivel(cor: string, fundo: string, minimo: number): string {
  const para = contraste(fundo, '#FFFFFF') > contraste(fundo, '#000000') ? '#FFFFFF' : '#000000';
  let tom = cor;
  for (let passo = 1; contraste(tom, fundo) < minimo && passo <= 50; passo += 1) tom = misturar(cor, para, passo / 50);
  return tom;
}

/**
 * Cor da bolinha do tipo no cartão: a do tipo (variante do tema escuro sobre fundo escuro, a do claro sobre fundo claro); sem
 * cor, a suave. Mantém o matiz e clareia ou escurece até 3:1 sobre o fundo (WCAG 1.4.11), também sobre a cor da marca.
 */
export function corDaBolinha(cor: CorDoTipoDeSerie | null, { fundo, suave }: CoresDoCartao): string {
  if (!cor) return suave;
  const escuro = contraste(fundo, '#FFFFFF') > contraste(fundo, '#000000');
  return corLegivel(ehHexDeCor(cor) ? cor : PALETA_DE_IDENTIFICACAO[escuro ? 'escuro' : 'claro'][cor], fundo, 3);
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

export interface NumeroDoCartao {
  rotulo: 'Duração' | 'Volume' | 'Séries';
  /** "52 min", "2.930 kg", "6". */
  valor: string;
  /** O que o leitor de tela fala ("Duração 52 minutos"). */
  falado: string;
}

/**
 * Os números do cartão e do texto copiado (D3, 21/12): só os que existem. Duração com 1 min ou mais, volume acima de 0 e
 * séries acima de 0; nada de "—" nem "0". Na ordem Duração, Volume, Séries; pode sobrar um só, ou nenhum.
 */
/** O que a tela diz sobre o cartão, uma ideia por item (21/12, `ListaComIcones`). */
export const PRIVACIDADE_DO_CARTAO = [
  'O cartão não mostra peso, medidas nem dieta.',
  'Sua foto fica só neste aparelho até você compartilhar.',
] as const;

export const NOTA_DO_TRANSPARENTE = 'Fundo transparente: baixe a imagem e ponha por cima da sua foto.';

export function numerosDoCartao(p: { duracaoSegundos: number | null; volume: Volume | null; series: number; unidade: UnidadeDeCarga }): NumeroDoCartao[] {
  const numeros: NumeroDoCartao[] = [];
  if (p.duracaoSegundos != null && p.duracaoSegundos >= 60) {
    numeros.push({ rotulo: 'Duração', valor: textoDaDuracao(p.duracaoSegundos), falado: `Duração ${duracaoFalada(p.duracaoSegundos)}` });
  }
  if (p.volume && p.volume.valor > 0) {
    const v = textoDoVolumeAoVivo(p.volume, p.unidade);
    numeros.push({ rotulo: 'Volume', valor: v, falado: `volume ${v}` });
  }
  if (p.series > 0) numeros.push({ rotulo: 'Séries', valor: String(p.series), falado: `${p.series} ${p.series === 1 ? 'série' : 'séries'}` });
  return numeros;
}

/**
 * O resumo que "Copiar texto" põe na área de transferência: treino, os números que existem, uma linha por exercício com as
 * séries feitas por tipo (todos, sem o corte da imagem) e recordes. Nada de peso corporal.
 */
export function textoParaCopiar(p: { subtitulo: string; numeros: readonly NumeroDoCartao[]; exercicios: readonly ExercicioDaLista[]; recordes: string | null }): string {
  return [
    `Treino concluído: ${p.subtitulo}`,
    ...p.numeros.map((n) => `${n.rotulo}: ${n.valor}`),
    ...p.exercicios.map(textoDoExercicio),
    ...(p.recordes ? [p.recordes] : []),
  ].join('\n');
}
