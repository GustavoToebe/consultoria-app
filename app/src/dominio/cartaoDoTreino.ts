import type { Configuracao, ExercicioPlano } from '../api/tipos';
import { contraste, misturar, PALETA_DE_IDENTIFICACAO, textoSobre } from '../tema/tokens';
import { ehHexDeCor, type CorDoTipoDeSerie } from './coresDeSerie';
import { corDoTipoDeSerie } from './corDaSerie';
import { dataCurta } from './formatos';
import { nomesCurtosDosTipos } from './inspetorDoTreino';
import { nomeDoTipo, tipoPorCodigo } from './metodologia';
import type { Recorde } from './recordesPessoais';
import { textoDaDuracao } from './conclusaoNaTela';
import type { Volume } from './etapas';
import { duracaoFalada, seriesMarcadas, textoDoVolumeAoVivo, type RegistroDoVolume } from './treinoAoVivo';
import { textoDaCarga, type UnidadeDeCarga } from './unidadeDeCarga';

/**
 * Comemoração ("Mandou bem!") e cartão para compartilhar (Engajamento 0.4; P8 revisada pela D10 de 30/11/2026). O cartão é
 * uma imagem 9:16 (Stories) ou 4:5 (feed) com a logo da consultoria, o número do treino e Duração, Volume e Séries; o
 * modelos com foto usam de fundo a foto do treino ou a que o aluno escolhe na própria tela. Nunca leva peso corporal, medidas, dieta nem o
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

export type ModeloDoCartao = 'fotoLista' | 'foto' | 'marca' | 'escuro' | 'claro' | 'lista';
export const ROTULO_DO_MODELO: Record<ModeloDoCartao, string> = {
  fotoLista: 'Foto com exercícios',
  foto: 'Com foto',
  marca: 'Cor da marca',
  escuro: 'Escuro',
  claro: 'Claro',
  lista: 'Lista de exercícios',
};

/**
 * Os modelos com foto só existem se há foto e ficam por último: a do treino é privada no Salvar treino ("só você e seu
 * treinador veem"), então o cartão nunca abre nela; ela só entra se o aluno for até ela ou escolher uma foto na tela. Sem
 * série feita não há lista, e "Foto com exercícios" some. A ordem é a do deslizar.
 */
export function modelosDisponiveis(comFoto: boolean, comExercicios = true): ModeloDoCartao[] {
  return ['marca', 'escuro', 'claro', 'lista', ...(comFoto && comExercicios ? (['fotoLista'] as const) : []), ...(comFoto ? (['foto'] as const) : [])];
}

/** Modelo que mostra a foto do aluno (ela é privada: o cartão só vai à comunidade se a pessoa anexar). */
export const usaFoto = (modelo: ModeloDoCartao) => modelo === 'foto' || modelo === 'fotoLista';

/**
 * O modelo na tela: o que o aluno escolheu (pelo id, para a foto que chega depois não trocar a escolha) ou, sem escolha
 * ou com a escolhida indisponível (a foto falhou), o primeiro sem foto.
 */
export function modeloNaTela(escolhido: ModeloDoCartao | null, disponiveis: readonly ModeloDoCartao[]): ModeloDoCartao {
  return escolhido && disponiveis.includes(escolhido) ? escolhido : disponiveis.find((m) => !usaFoto(m)) ?? 'marca';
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

/** Cores fixas de cada modelo (é uma imagem: não segue o tema do aparelho). Nos modelos com foto o fundo é a foto escurecida. */
export function coresDoModelo(modelo: ModeloDoCartao, corPrimaria: string | null | undefined): CoresDoCartao {
  const marca = typeof corPrimaria === 'string' && HEX.test(corPrimaria) ? corPrimaria : NEUTRA;
  const comAcento = (fundo: string, texto: string, suave: string): CoresDoCartao => ({
    fundo, texto, suave, acento: contraste(marca, fundo) >= 3 ? marca : texto,
  });
  if (usaFoto(modelo)) return { fundo: ESCURO, texto: '#FFFFFF', suave: '#FFFFFF', acento: '#FFFFFF' };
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
  const topo = fimDoTopo(altura) / altura;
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

/** Onde começa o bloco de baixo (rótulo, título, nome do treino, números). */
export const inicioDoTexto = (altura: number) => altura - 680;
/** Margem das bordas do cartão. */
export const MARGEM_DO_CARTAO = 80;
/** Lado do quadro da logo. */
export const LADO_DA_LOGO = 144;
/** Onde começa a logo: no Stories ela desce, porque o Instagram cobre os ~150 de cima com a foto e o nome do perfil. */
export const topoDoCartao = (altura: number) => (altura >= ALTURAS['9:16'] ? 190 : MARGEM_DO_CARTAO);
/** Fim da faixa de cima (logo, nome e barrinha); o texto de cima nunca passa daqui. */
export const fimDoTopo = (altura: number) => topoDoCartao(altura) + LADO_DA_LOGO + 66;

/** Do topo das letras do rótulo ("Treino concluído", 44) ao pé do subtítulo (46): o bloco do título. */
const ALTURA_DO_TITULO = 246;
/** Do topo das letras do rótulo à linha de base dele. */
const TOPO_DO_ROTULO = 34;
/** Dos números (base) ao topo das letras deles (72). */
const TOPO_DOS_VALORES = 60;

/**
 * As linhas do cartão, para as duas proporções: os números e o "via Overtraining" ancorados embaixo. Nos modelos com foto
 * o título fica logo acima dos números (o meio é da pessoa). `tituloNoCentro` (modelos sem foto nem lista, D3 de 21/12):
 * marca em cima, "Nº treino" no centro do espaço entre a faixa de cima e os números, os números embaixo; nada de bloco
 * espremido embaixo com o meio vazio.
 */
export function arranjoDoCartao(altura: number, tituloNoCentro = false) {
  const valores = altura - 230;
  const centro = (fimDoTopo(altura) + valores - TOPO_DOS_VALORES) / 2;
  const rotulo = tituloNoCentro ? Math.round(centro - ALTURA_DO_TITULO / 2 + TOPO_DO_ROTULO) : altura - 590;
  return {
    rotulo,
    titulo: rotulo + 120,
    subtitulo: rotulo + 200,
    valores,
    rotulosDosValores: altura - 172,
    via: altura - 60,
    /**
     * Área da lista de exercícios (modelo "Lista"): de 50 abaixo da barrinha de destaque (que fica em `topo + lado + 40`,
     * 10 de altura) até o começo do bloco de baixo, que ainda deixa ~58 até o topo das letras de "Treino concluído".
     */
    lista: { topo: topoDoCartao(altura) + LADO_DA_LOGO + 100, fim: inicioDoTexto(altura) },
  };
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

/** Tamanhos da lista (unidades do SVG): nome do exercício em negrito e, embaixo, os tipos com a bolinha. */
export const LISTA = {
  fonteDoNome: 44,
  fonteDoTipo: 34,
  fonteDoResto: 40,
  raio: 10,
  /** Da bolinha ao texto do tipo. */
  vaoDaBolinha: 14,
  /** Entre um tipo e o próximo na mesma linha. */
  vaoEntreTipos: 40,
  /** Do topo do bloco à linha de base do nome. */
  baseDoNome: 38,
  /** Da base do nome à base da 1ª linha de tipos, e entre linhas de tipos. */
  passoDoTipo: 44,
  /** Abaixo da última linha de base (descendentes). */
  descida: 10,
  /** Entre um exercício e o próximo. */
  vaoEntreExercicios: 26,
} as const;
export type MedidasDaLista = { readonly [K in keyof typeof LISTA]: number };

/** A lista por cima da foto: a mesma, menor, para a pessoa aparecer. */
export const LISTA_NA_FOTO: MedidasDaLista = {
  fonteDoNome: 38, fonteDoTipo: 30, fonteDoResto: 34, raio: 9, vaoDaBolinha: 12, vaoEntreTipos: 36, baseDoNome: 32, passoDoTipo: 40, descida: 8, vaoEntreExercicios: 12,
};

/**
 * Largura estimada de um texto em Arial (o SVG não quebra linha nem mede): por classe de letra, com folga para cima, para
 * que nada passe da margem. Negrito ~8% mais largo.
 */
export function larguraDoTexto(texto: string, fonte: number, negrito = false): number {
  let em = 0;
  for (const ch of texto) {
    if (/[ijlI.,:;'|!]/.test(ch)) em += 0.28;
    else if (/[ftr ]/.test(ch)) em += 0.34;
    else if (/[mwMW]/.test(ch)) em += 0.92;
    else if (/\p{Lu}/u.test(ch)) em += 0.74;
    else em += 0.57;
  }
  return em * fonte * (negrito ? 1.08 : 1);
}

/** O texto inteiro se cabe na largura; senão cortado com "…" no fim (o cartão não quebra linha). */
export function cortarNaLargura(texto: string, largura: number, fonte: number, negrito = false): string {
  const limpo = texto.trim().replace(/\s+/g, ' ');
  if (larguraDoTexto(limpo, fonte, negrito) <= largura) return limpo;
  let n = limpo.length;
  while (n > 1 && larguraDoTexto(`${limpo.slice(0, n).trimEnd()}…`, fonte, negrito) > largura) n--;
  return `${limpo.slice(0, n).trimEnd()}…`;
}

/** Um tipo desenhado: a bolinha começa em `x`, o texto ("Aquec. 1×") vem depois dela. */
export interface TipoNaLinha {
  x: number;
  texto: string;
  cor: CorDoTipoDeSerie | null;
}

/** Um exercício desenhado: `y` são as linhas de base; `fim`, a borda de baixo do bloco. */
export interface BlocoDaLista {
  nome: { y: number; texto: string };
  linhas: { y: number; tipos: TipoNaLinha[] }[];
  fim: number;
}

/** Os tipos de um exercício em linhas: quebra só ENTRE tipos (nunca no meio do rótulo ou entre a bolinha e ele). */
function tiposEmLinhas(tipos: readonly TipoFeito[], curto: (nome: string) => string, inicio: number, largura: number, m: MedidasDaLista): TipoNaLinha[][] {
  const linhas: TipoNaLinha[][] = [[]];
  let x = inicio;
  for (const t of tipos) {
    const texto = `${curto(t.nome)} ${t.quantidade}×`;
    const w = 2 * m.raio + m.vaoDaBolinha + larguraDoTexto(texto, m.fonteDoTipo);
    const atual = linhas[linhas.length - 1]!;
    if (atual.length && x + w > inicio + largura) {
      linhas.push([]);
      x = inicio;
    }
    linhas[linhas.length - 1]!.push({ x, texto, cor: t.cor });
    x += w + m.vaoEntreTipos;
  }
  return linhas;
}

/**
 * A lista do modelo "Lista": cada exercício em duas linhas (o nome e, embaixo, os tipos com a bolinha e a contagem; muitos
 * tipos quebram em mais linhas, entre um tipo e outro), a partir de `lista.topo`. Entra o que cabe até `lista.fim`; se nem
 * todos cabem, o último lugar é de "+ N exercícios" (N conta exercícios, não séries). Os rótulos curtos dos tipos
 * ("Aquecimento" → "Aquec.") saem de `nomesCurtosDosTipos`, sobre todos os tipos do cartão (o mesmo tipo, o mesmo rótulo).
 */
export function linhasDaLista(exercicios: readonly ExercicioDaLista[], altura: number): ListaDesenhada {
  const area = arranjoDoCartao(altura).lista;
  const l = montarLista(exercicios, area, LISTA);
  // Poucos exercícios: a lista desce para o meio da área (D3, 21/12), sem o vão entre ela e o título.
  const ultimo = l.resto ? l.resto.y + LISTA.descida : l.blocos[l.blocos.length - 1]?.fim ?? area.topo;
  return deslocarLista(l, Math.max(0, Math.floor((area.fim - ultimo) / 2)));
}

function deslocarLista(l: ListaDesenhada, desce: number): ListaDesenhada {
  if (!desce) return l;
  return {
    blocos: l.blocos.map((b) => ({ nome: { ...b.nome, y: b.nome.y + desce }, linhas: b.linhas.map((x) => ({ ...x, y: x.y + desce })), fim: b.fim + desce })),
    resto: l.resto && { ...l.resto, y: l.resto.y + desce },
  };
}

/** O que entra da lista e o "+ N exercícios", quando nem todos cabem. */
export interface ListaDesenhada {
  blocos: BlocoDaLista[];
  resto: { y: number; texto: string } | null;
}

function montarLista(exercicios: readonly ExercicioDaLista[], lista: { topo: number; fim: number }, m: MedidasDaLista): ListaDesenhada {
  const largura = LARGURA_DO_CARTAO - 2 * MARGEM_DO_CARTAO;
  const nomes = [...new Set(exercicios.flatMap((e) => e.tipos.map((t) => t.nome)))];
  const curtos = nomesCurtosDosTipos(nomes);
  const curto = (nome: string) => curtos[nomes.indexOf(nome)] ?? nome;
  const blocos: BlocoDaLista[] = [];
  let y = lista.topo;
  for (const e of exercicios) {
    const base = y + m.baseDoNome;
    const linhas = tiposEmLinhas(e.tipos, curto, MARGEM_DO_CARTAO, largura, m).map((tipos, i) => ({ y: base + (i + 1) * m.passoDoTipo, tipos }));
    const fim = linhas[linhas.length - 1]!.y + m.descida;
    blocos.push({ nome: { y: base, texto: cortarNaLargura(e.nome, largura, m.fonteDoNome, true) }, linhas, fim });
    y = fim + m.vaoEntreExercicios;
  }
  const cabem = blocos.filter((b) => b.fim <= lista.fim).length;
  if (cabem === blocos.length) return { blocos, resto: null };
  // "+ N exercícios" ocupa uma linha depois do último que fica: sai exercício até a linha caber.
  const yDoResto = (ficam: number) => (ficam ? blocos[ficam - 1]!.fim + m.vaoEntreExercicios : lista.topo) + m.baseDoNome;
  let ficam = cabem;
  while (ficam > 0 && yDoResto(ficam) + m.descida > lista.fim) ficam--;
  const sobram = blocos.length - ficam;
  return { blocos: blocos.slice(0, ficam), resto: { y: yDoResto(ficam), texto: `+ ${sobram} ${sobram === 1 ? 'exercício' : 'exercícios'}` } };
}

/** Altura máxima da lista por cima da foto: cinco exercícios de uma linha de tipos no Stories (e o "+ N"), três no feed. */
const ALTURA_DA_LISTA_NA_FOTO: Record<Proporcao, number> = { '9:16': 500, '4:5': 266 };

/**
 * Arranjo do modelo "Foto com exercícios": tudo ancorado embaixo, e o bloco cresce para cima com a lista até o teto dela
 * (poucos exercícios = mais foto à vista; nunca sobe sobre o topo do cartão).
 */
export function arranjoDaFotoComLista(exercicios: readonly ExercicioDaLista[], altura: number) {
  const m = LISTA_NA_FOTO;
  const fim = altura - 262;
  const inicio = fim - ALTURA_DA_LISTA_NA_FOTO[altura >= ALTURAS['9:16'] ? '9:16' : '4:5'];
  const l = montarLista(exercicios, { topo: inicio, fim }, m);
  const ultimo = l.resto ? l.resto.y + m.descida : l.blocos[l.blocos.length - 1]?.fim ?? inicio;
  const desce = fim - ultimo;
  const lista = deslocarLista(l, desce);
  const topo = inicio + desce;
  return {
    lista,
    rotulo: topo - 198,
    titulo: topo - 98,
    subtitulo: topo - 40,
    valores: altura - 178,
    rotulosDosValores: altura - 132,
    via: altura - 60,
    /** Topo das letras de "Treino concluído": daqui para baixo tudo é texto. */
    inicioDosTextos: topo - 240,
  };
}

/** Escurecimento do "Foto com exercícios": o do topo é o mesmo; embaixo começa onde o texto começa e é mais forte na lista. */
export function paradasDaFotoComLista(altura: number, inicioDosTextos: number): { posicao: number; opacidade: number }[] {
  const topo = fimDoTopo(altura);
  return [
    { posicao: 0, opacidade: 0.7 },
    { posicao: topo / altura, opacidade: 0.6 },
    { posicao: (topo + inicioDosTextos) / 2 / altura, opacidade: 0.1 },
    { posicao: inicioDosTextos / altura, opacidade: 0.6 },
    { posicao: Math.min(1, (inicioDosTextos + 200) / altura), opacidade: 0.76 },
    { posicao: 1, opacidade: 0.88 },
  ];
}

/**
 * Cor da bolinha do tipo no cartão: a do tipo (variante do tema escuro sobre fundo escuro, a do claro sobre fundo claro); sem
 * cor, a suave. O HEX do treinador mantém o matiz e clareia (fundo escuro) ou escurece até 3:1 sobre o fundo (WCAG 1.4.11).
 */
export function corDaBolinha(cor: CorDoTipoDeSerie | null, cores: CoresDoCartao): string {
  if (!cor) return cores.suave;
  const escuro = contraste(cores.fundo, '#FFFFFF') > contraste(cores.fundo, '#000000');
  if (!ehHexDeCor(cor)) return PALETA_DE_IDENTIFICACAO[escuro ? 'escuro' : 'claro'][cor];
  let tom: string = cor;
  for (let passo = 1; contraste(tom, cores.fundo) < 3 && passo <= 50; passo += 1) tom = misturar(cor, escuro ? '#FFFFFF' : '#000000', passo / 50);
  return tom;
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
 * Onde cada número entra (unidades do SVG): colunas iguais na largura útil, e o número sozinho maior (D3). "2.930 kg" em
 * 72 invadiria a coluna do lado, então o número diminui com o tamanho do texto quando divide a linha.
 */
export function arranjoDosNumeros(numeros: readonly NumeroDoCartao[], naFoto: boolean): { x: number; fonte: number }[] {
  const coluna = (LARGURA_DO_CARTAO - 2 * MARGEM_DO_CARTAO) / Math.max(1, numeros.length);
  const fonte = (v: string) => {
    if (numeros.length === 1) return naFoto ? 96 : 120;
    return v.length <= 6 ? (naFoto ? 60 : 72) : v.length <= 8 ? 60 : 50;
  };
  return numeros.map((n, i) => ({ x: MARGEM_DO_CARTAO + i * coluna, fonte: fonte(n.valor) }));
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
