import type { Fonte, FotoDaLinha } from '../api/tipos';
import { textoSobre } from '../tema/tokens';
import { ALTURAS, escreveNaFonte, larguraDoTexto, LARGURA_DA_ARTE, limparTexto, type Arte, type ElementoDaArte, type FormatoDaArte, type Retangulo } from './arte';
import type { AjusteDaFoto, Tamanho } from './enquadramento';
import { dataCurta, dataParaTela } from './formatos';
import { pesoComCasas } from './variacaoDoPeso';

export const MINIMO_DATAS = 2;
export const MAXIMO_DATAS = 4;
/** Teto de imagens do carrossel, o mesmo das perguntas de foto do questionário. */
export const MAXIMO_IMAGENS = 6;
/** O mesmo teto do servidor (`TituloDaComparacao`). */
export const MAXIMO_TITULO = 40;

export type FormatoComparacao = FormatoDaArte | 'TODOS';
/** Cor do fundo da moldura: a da consultoria, quase preta ou branca. */
export type MolduraDaImagem = 'MARCA' | 'ESCURA' | 'CLARA';

export interface PedidoDeComparacao {
  formato: FormatoComparacao;
  /** A logo; com moldura e sem logo, o nome da consultoria. */
  comLogo: boolean;
  /** `fotoInteira` ("Ver a foto inteira"): uma das `fotoIds`; o quadro toma a proporção dela. */
  imagens: { fotoIds: string[]; fotoInteira?: string }[];
  /** Enquadramento por foto (`dominio/enquadramento`); foto sem item, ou sem a lista, sai coberta e centralizada. */
  ajustes?: AjusteDaFoto[];
  /** Ausente = só as fotos, sem título. */
  moldura?: MolduraDaImagem;
  titulo?: string;
  /** "Antes" e "Depois" pela data de cada foto, nas imagens de duas. */
  etiquetas?: boolean;
}

export interface PosicaoDasFotos {
  chave: string;
  rotulo: string;
  fotos: FotoDaLinha[];
}

/** Igual à busca: sem acento, sem diferença de maiúsculas. */
export function rotuloNormalizado(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Agrupa pelo id da pergunta. Ids diferentes com o mesmo rótulo (questionário que mudou) ficam juntos.
 */
export function posicoesDe(fotos: readonly FotoDaLinha[]): PosicaoDasFotos[] {
  const porId = new Map<string, FotoDaLinha[]>();
  for (const foto of fotos) {
    const lista = porId.get(foto.perguntaId) ?? [];
    lista.push(foto);
    porId.set(foto.perguntaId, lista);
  }
  const grupos: PosicaoDasFotos[] = [];
  for (const [id, lista] of porId) {
    const rotulo = lista[0]?.posicao || id;
    const chave = rotuloNormalizado(rotulo) || id;
    const existente = grupos.find((g) => g.chave === chave);
    if (existente) existente.fotos.push(...lista);
    else grupos.push({ chave, rotulo, fotos: [...lista] });
  }
  for (const grupo of grupos) {
    grupo.fotos.sort((a, b) => a.data.localeCompare(b.data) || a.ordem - b.ordem || a.fotoId.localeCompare(b.fotoId));
  }
  return grupos;
}

/** Datas da posição, da mais antiga à mais nova. */
export function datasDaPosicao(fotos: readonly FotoDaLinha[]): string[] {
  return [...new Set(fotos.map((f) => f.data))].sort();
}

/** Marca a primeira e a última data da posição. Uma data só devolve essa data. */
export function primeiraEUltima(datas: readonly string[]): string[] {
  if (datas.length === 0) return [];
  if (datas.length === 1) return [datas[0]];
  return [datas[0], datas[datas.length - 1]];
}

export interface ImagemDaComparacao {
  chave: string;
  rotulo: string;
  fotos: FotoDaLinha[];
}

/**
 * Uma imagem por posição da sequência, da mais antiga à esquerda e a outra à direita.
 * Para na data que tiver menos fotos. No máximo {@link MAXIMO_IMAGENS}.
 */
export function paresNaOrdem(fotos: readonly FotoDaLinha[], dataAntes: string, dataDepois: string): ImagemDaComparacao[] {
  const antes = fotosDaData(fotos, dataAntes);
  const depois = fotosDaData(fotos, dataDepois);
  const quantidade = Math.min(antes.length, depois.length, MAXIMO_IMAGENS);
  const pares: ImagemDaComparacao[] = [];
  for (let i = 0; i < quantidade; i++) {
    pares.push({ chave: String(i + 1), rotulo: `Foto ${i + 1}`, fotos: [antes[i], depois[i]] });
  }
  return pares;
}

export function fotosDaData(fotos: readonly FotoDaLinha[], data: string): FotoDaLinha[] {
  return fotos.filter((f) => f.data === data).sort((a, b) => a.ordem - b.ordem || a.fotoId.localeCompare(b.fotoId));
}

/** A primeira foto da data, ou a que o toque escolheu. */
export function fotoEmUso(fotos: readonly FotoDaLinha[], data: string, escolhidaId?: string): FotoDaLinha | undefined {
  const daData = fotosDaData(fotos, data);
  if (daData.length === 0) return undefined;
  return daData.find((f) => f.fotoId === escolhidaId) ?? daData[0];
}

export function proximaFoto(fotos: readonly FotoDaLinha[], data: string, atualId: string): string {
  const daData = fotosDaData(fotos, data);
  const indice = daData.findIndex((f) => f.fotoId === atualId);
  const seguinte = daData[(indice + 1) % daData.length];
  return seguinte?.fotoId ?? atualId;
}

/** "05/05"; com o ano quando as datas são de anos diferentes (as fotos antigas), senão "05/05" e "10/10" pareceriam do mesmo. */
function dataNaComparacao(datas: readonly string[], data: string): string {
  return new Set(datas.map((d) => d.slice(0, 4))).size > 1 ? dataParaTela(data) : dataCurta(data);
}

/** Anamnese aparece como início. */
export function rotuloDaData(fotos: readonly FotoDaLinha[], data: string): string {
  const curta = dataNaComparacao(fotos.map((f) => f.data), data);
  return fotos.some((f) => f.data === data && f.origem === 'ANAMNESE') ? `Início · ${curta}` : curta;
}

/**
 * Diferença entre a primeira e a última foto marcada. Só sai quando as duas têm peso.
 * Exemplo: `01/01 → 22/01: −0,7 kg em 21 dias`.
 */
export function textoDaDiferenca(de: FotoDaLinha, ate: FotoDaLinha): string | null {
  if (de.pesoKg == null || ate.pesoKg == null) return null;
  const delta = ate.pesoKg - de.pesoKg;
  const sinal = delta > 0 ? '+' : delta < 0 ? '−' : '';
  const dias = diasEntre(de.data, ate.data);
  const unidade = Math.abs(dias) === 1 ? 'dia' : 'dias';
  const datas = [de.data, ate.data];
  return `${dataNaComparacao(datas, de.data)} → ${dataNaComparacao(datas, ate.data)}: ${sinal}${pesoComCasas(Math.abs(delta))} kg em ${Math.abs(dias)} ${unidade}`;
}

export function diasEntre(de: string, ate: string): number {
  const [a1, m1, d1] = de.slice(0, 10).split('-').map(Number);
  const [a2, m2, d2] = ate.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000);
}

/** ZIP quando há mais de uma imagem ou todos os formatos. */
export function comparacaoEmZip(formato: FormatoComparacao, imagens: number): boolean {
  return imagens > 1 || formato === 'TODOS';
}

export function nomeDaComparacao(formato: FormatoComparacao, imagens: number): string {
  return comparacaoEmZip(formato, imagens) ? 'comparacao.zip' : `${formato.toLowerCase()}.jpg`;
}

/**
 * Uma imagem por pose com foto nas duas datas (e uma por foto, na pose que tem várias), na ordem pedida: `esquerda` sai à esquerda.
 */
export function imagensPorPose(grupos: readonly PosicaoDasFotos[], esquerda: string, direita: string): ImagemDaComparacao[] {
  if (esquerda === direita) return [];
  return grupos.flatMap((g) => {
    const pares = paresNaOrdem(g.fotos, esquerda, direita);
    return pares.map((par, i) => ({ ...par, chave: `${g.chave}:${i}`, rotulo: pares.length > 1 ? `${g.rotulo}, ${i + 1}` : g.rotulo }));
  }).slice(0, MAXIMO_IMAGENS);
}

/** Qual das duas fotos é a mais antiga (0 ou 1); `null` quando não são duas ou têm a mesma data: sem "Antes" e "Depois". */
export function indiceDoAntes(fotos: readonly FotoDaLinha[]): 0 | 1 | null {
  if (fotos.length !== 2 || fotos[0].data === fotos[1].data) return null;
  return fotos[0].data < fotos[1].data ? 0 : 1;
}

export interface IntervaloDasFotos {
  de: string;
  ate: string;
  dias: number;
}

/** Da foto mais antiga à mais nova, seja qual for a ordem na imagem; `null` com uma data só. */
export function intervaloDas(fotos: readonly FotoDaLinha[]): IntervaloDasFotos | null {
  const datas = datasDaPosicao(fotos);
  if (datas.length < 2) return null;
  const [de, ate] = primeiraEUltima(datas);
  return { de, ate, dias: diasEntre(de, ate) };
}

/** Meses cheios entre as datas (mesmo dia do mês); `null` quando não fecha. */
function mesesExatos({ de, ate }: IntervaloDasFotos): number | null {
  const [a1, m1, d1] = de.split('-').map(Number);
  const [a2, m2, d2] = ate.split('-').map(Number);
  return d1 === d2 ? (a2 - a1) * 12 + m2 - m1 : null;
}

const contagem = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Títulos prontos com o intervalo real das fotos: semanas e meses só quando fecham exatos. O primeiro é o que entra sozinho. */
export function sugestoesDeTitulo(intervalo: IntervaloDasFotos | null): string[] {
  if (!intervalo) return [];
  const { dias } = intervalo;
  const sugestoes = [`${contagem(dias, 'dia', 'dias')} de evolução`];
  if (dias >= 14 && dias % 7 === 0) sugestoes.push(`${dias / 7} semanas de evolução`);
  const meses = mesesExatos(intervalo);
  if (meses) sugestoes.push(`${contagem(meses, 'mês', 'meses')} de evolução`);
  return [...sugestoes, 'Antes e depois'];
}

/** O título fala de um tempo que não é o das fotos ("90 dias" em fotos com 62): só avisa, quem decide é o treinador. */
export function tituloForaDoIntervalo(titulo: string, intervalo: IntervaloDasFotos | null): string | null {
  const achado = /(\d+)\s*(dias?|semanas?|mes(?:es)?|anos?)(?![a-z])/.exec(rotuloNormalizado(titulo));
  if (!achado || !intervalo) return null;
  const n = Number(achado[1]);
  const meses = mesesExatos(intervalo);
  const certo = achado[2].startsWith('dia') ? n === intervalo.dias
    : achado[2].startsWith('semana') ? n === Math.round(intervalo.dias / 7)
      : achado[2].startsWith('mes') ? n === (meses ?? Math.round(intervalo.dias / 30.44))
        : n === Math.round(intervalo.dias / 365.25);
  return certo ? null : `Entre as fotos há ${contagem(intervalo.dias, 'dia', 'dias')}.`;
}

const MEDIDA = /%|(?<![a-z])(kgs?|kilos?|quilos?|quilogramas?|mg|grs?|gramas?|cms?|centimetros?|mm|milimetros?|metros?|polegadas?|lbs?|libras?|arrobas?|kcals?|cal|calorias?|litros?|imc|bf|por ?cento|percentual|porcentagem)(?![a-z])|\d ?[gml](?![a-z])/;
/** O único número aceito: com a unidade de tempo ("90 dias", "12ª semana", "dia 90") ou como ano (19xx e 20xx). */
const NUMERO_DE_TEMPO = /\d+[ºª]?[ -]?(dias?|semanas?|mes(es)?|anos?)(?![a-z])|(?<![a-z])(dia|semana|mes|ano) \d{1,3}(?!\d)|(?<!\d)(19|20)\d\d(?!\d)/g;

/** Mesma regra de `TituloDaComparacao` no servidor, que ainda recusa o nome do aluno. `null` = pode. */
export function problemaDoTitulo(titulo: string, fonte: Fonte): string | null {
  const limpo = limparTexto(titulo);
  if (limpo.length > MAXIMO_TITULO) return 'Use até 40 caracteres.';
  if (!escreveNaFonte(limpo, fonte)) return 'Use só letras, números e pontuação: a fonte da imagem não tem emoji nem outros símbolos.';
  const simples = rotuloNormalizado(limpo);
  if (MEDIDA.test(simples)) return 'Tire o peso e as medidas: a imagem de divulgação não leva dado do aluno.';
  if (/\p{N}/u.test(simples.replace(NUMERO_DE_TEMPO, ' '))) {
    return 'Use número só para o tempo (90 dias, 3 meses) ou o ano (2026): a imagem de divulgação não leva dado do aluno.';
  }
  return null;
}

/** O que vai em volta das fotos: as mesmas opções de `LayoutDaComparacao.Opcoes`. */
export interface OpcoesDaArte {
  /** `null` = só as fotos, coladas e enchendo o quadro, sem título, com a logo por cima. */
  moldura: MolduraDaImagem | null;
  titulo: string | null;
  /** `indiceDoAntes`; `null` = sem etiquetas. */
  antes: 0 | 1 | null;
  comMarca: boolean;
  /** Medidas naturais da logo; 0 = sem logo (com moldura sai o nome da consultoria). */
  logoLargura: number;
  logoAltura: number;
  nomeDaMarca: string;
  corDaMarca: string;
  fonteDaMarca: Fonte;
  /** Largura ÷ altura de cada foto na imagem (`proporcaoDoQuadro`); só com moldura. */
  proporcao: number;
}

/** Sem moldura, a foto enche a altura até este tanto da largura: no Stories (e com 3 ou 4 fotos) mais que isso viraria uma tira. */
const ALTURA_SEM_MOLDURA = 2.5;
/** Sem moldura, a logo cabe aqui, por cima das fotos. */
const LOGO_SEM_MOLDURA = { largura: 260, altura: 180 };
const MARGEM = 40;
const VAO = 12;
/** No Stories, o Instagram cobre as pontas da tela: nada de texto nem logo antes daqui. */
const RESERVA_DO_STORIES = 250;
const PRETO = '#000000';
const BRANCO = '#FFFFFF';
const QUASE_PRETO = '#111111';

interface MedidasComMoldura { topo: [number, number]; base: [number, number]; titulo: Retangulo; maximo: number; marca: Retangulo }
/** `topo` e `base`: com o título ou a marca, e sem. */
const COM_MOLDURA: Record<FormatoDaArte, MedidasComMoldura> = {
  QUADRADO: {
    topo: [148, MARGEM], base: [116, MARGEM], maximo: 84,
    titulo: { x: 64, y: 24, largura: 952, altura: 108 }, marca: { x: 240, y: 984, largura: 600, altura: 76 },
  },
  FEED: {
    topo: [188, MARGEM], base: [136, MARGEM], maximo: 100,
    titulo: { x: 64, y: 32, largura: 952, altura: 132 }, marca: { x: 240, y: 1236, largura: 600, altura: 92 },
  },
  STORIES: {
    topo: [440, RESERVA_DO_STORIES], base: [360, RESERVA_DO_STORIES], maximo: 124,
    titulo: { x: 64, y: RESERVA_DO_STORIES, largura: 952, altura: 166 }, marca: { x: 240, y: 1584, largura: 600, altura: 86 },
  },
};

/** Fundo e letra da moldura (cores do arquivo). */
export function coresDaMoldura(moldura: MolduraDaImagem, corDaMarca: string): { fundo: string; texto: string } {
  if (moldura === 'MARCA') return { fundo: corDaMarca, texto: textoSobre(corDaMarca) };
  return moldura === 'ESCURA' ? { fundo: QUASE_PRETO, texto: BRANCO } : { fundo: BRANCO, texto: QUASE_PRETO };
}

/** A logo da imagem: a de fundo escuro quando o fundo é escuro e ela existe; senão a de sempre (como no servidor). */
export function logoDaComparacao(moldura: MolduraDaImagem | null, corDaMarca: string,
  marca: { logoUrl?: string | null; logoEscuraUrl?: string | null } | null | undefined): string | null {
  const escuro = textoSobre(moldura ? coresDaMoldura(moldura, corDaMarca).fundo : QUASE_PRETO) === BRANCO;
  return ((escuro && marca?.logoEscuraUrl) || marca?.logoUrl) ?? null;
}

const prender = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * Largura ÷ altura do quadro das fotos com moldura, a mesma em todos os formatos: a média das fotos da imagem, presa. Com "Ver a foto
 * inteira" (`inteira` = índice dela), a daquela foto. Mesma conta de `LayoutDaComparacao.proporcao` no servidor.
 * `fotos`: tamanho de cada uma já girada (`fotoGirada`); enquanto falta algum, 3:4.
 */
export function proporcaoDoQuadro(fotos: readonly (Tamanho | undefined)[], inteira = -1): number {
  const medidas = fotos.filter((f): f is Tamanho => !!f && f.largura > 0 && f.altura > 0);
  if (medidas.length === 0 || medidas.length < fotos.length) return 3 / 4;
  const escolhida = medidas[inteira];
  if (escolhida) return prender(escolhida.largura / escolhida.altura, 0.45, 1.8);
  const media = medidas.reduce((soma, f) => soma + f.largura / f.altura, 0) / medidas.length;
  return medidas.length <= 2 ? prender(media, 2 / 3, 4 / 5) : prender(media, 1 / 2, 3 / 4);
}

/** As fotos no maior tamanho da proporção que cabe na área, lado a lado e centradas nela. */
function encaixar(quantidade: number, area: Retangulo, vao: number, proporcao: number): Retangulo[] {
  const largura = Math.min(Math.floor((area.largura - (quantidade - 1) * vao) / quantidade), Math.floor(area.altura * proporcao));
  const altura = Math.min(area.altura, Math.floor(largura / proporcao));
  const inicio = area.x + Math.floor((area.largura - quantidade * largura - (quantidade - 1) * vao) / 2);
  const y = area.y + Math.floor((area.altura - altura) / 2);
  return Array.from({ length: quantidade }, (_, i) => ({ x: inicio + i * (largura + vao), y, largura, altura }));
}

/** Sem moldura: as fotos coladas, de ponta a ponta na largura e centradas na altura. */
function coladas(quantidade: number, altura: number): Retangulo[] {
  const largura = Math.floor(LARGURA_DA_ARTE / quantidade);
  const daFoto = Math.min(altura, Math.floor(largura * ALTURA_SEM_MOLDURA));
  return Array.from({ length: quantidade }, (_, i) => ({ x: i * largura, y: Math.floor((altura - daFoto) / 2), largura, altura: daFoto }));
}

/** No meio, sobre a emenda; com número ímpar de fotos o meio é o corpo da foto central, e ela vai para o pé. */
function logoSobreAsFotos([foto, ...outras]: readonly Retangulo[]): Retangulo {
  const { largura, altura } = LOGO_SEM_MOLDURA;
  const noMeio = outras.length % 2 === 1;
  return {
    x: (LARGURA_DA_ARTE - largura) / 2,
    y: noMeio ? foto.y + Math.floor((foto.altura - altura) / 2) : foto.y + foto.altura - MARGEM - altura,
    largura, altura,
  };
}

const elementosDasFotos = (lugares: readonly Retangulo[], raio: number): ElementoDaArte[] =>
  lugares.map((lugar, indice) => ({ tipo: 'foto', lugar, raio, indice }));

/** Dentro da foto, no alto: embaixo cobririam os pés. */
function etiquetas(lugares: readonly Retangulo[], antes: 0 | 1 | null, cores: { fundo: string; texto: string }): ElementoDaArte[] {
  if (antes === null || lugares.length !== 2) return [];
  return lugares.flatMap((foto, i): ElementoDaArte[] => {
    const texto = antes === i ? 'Antes' : 'Depois';
    const lugar = { x: foto.x + 20, y: foto.y + 20, largura: Math.floor((larguraDoTexto(texto, 'TEXTO') * 30) / 1000) + 44, altura: 52 };
    return [
      { tipo: 'forma', lugar, cor: cores.fundo, raio: 26 },
      { tipo: 'texto', lugar, texto, fonte: 'TEXTO', cor: cores.texto, maximo: 30, minimo: 30, linhas: 1 },
    ];
  });
}

/** A imagem de comparação: mesma conta de `LayoutDaComparacao.arte` no servidor (a prévia mostra o que o arquivo terá). */
export function arteDaComparacao(formato: FormatoDaArte, quantidade: number, o: OpcoesDaArte): Arte {
  if (quantidade < 1 || quantidade > MAXIMO_DATAS) throw new Error('A imagem usa de 1 a 4 fotos.');
  const altura = ALTURAS[formato];
  const temLogo = o.comMarca && o.logoLargura > 0 && o.logoAltura > 0;
  const m = COM_MOLDURA[formato];
  if (!o.moldura) {
    const lugares = coladas(quantidade, altura);
    const elementos = [...elementosDasFotos(lugares, 0), ...etiquetas(lugares, o.antes, { fundo: PRETO, texto: BRANCO })];
    // No Stories sobra em cima e embaixo: em vez do fundo liso, a primeira foto desfocada.
    if (formato === 'STORIES') elementos.unshift({ tipo: 'desfoque', lugar: { x: 0, y: 0, largura: LARGURA_DA_ARTE, altura }, indice: 0 });
    if (temLogo) elementos.push({ tipo: 'logo', lugar: logoSobreAsFotos(lugares) });
    return { largura: LARGURA_DA_ARTE, altura, fundo: QUASE_PRETO, elementos };
  }
  const cores = coresDaMoldura(o.moldura, o.corDaMarca);
  const topo = m.topo[o.titulo === null ? 1 : 0];
  const base = m.base[o.comMarca ? 0 : 1];
  const lugares = encaixar(quantidade, { x: MARGEM, y: topo, largura: LARGURA_DA_ARTE - 2 * MARGEM, altura: altura - topo - base }, VAO, o.proporcao);
  const elementos: ElementoDaArte[] = [];
  // Filete no alto: a cor da consultoria aparece também na moldura neutra.
  if (o.moldura !== 'MARCA') elementos.push({ tipo: 'forma', lugar: { x: 0, y: 0, largura: LARGURA_DA_ARTE, altura: 14 }, cor: o.corDaMarca, raio: 0 });
  if (o.titulo !== null) {
    elementos.push({ tipo: 'texto', lugar: m.titulo, texto: o.titulo, fonte: o.fonteDaMarca, cor: cores.texto, maximo: m.maximo, minimo: 36, linhas: 2 });
  }
  elementos.push(...elementosDasFotos(lugares, 20), ...etiquetas(lugares, o.antes, cores));
  if (o.comMarca) {
    elementos.push(temLogo
      ? { tipo: 'logo', lugar: m.marca }
      : { tipo: 'texto', lugar: m.marca, texto: o.nomeDaMarca, fonte: o.fonteDaMarca, cor: cores.texto, maximo: 48, minimo: 24, linhas: 1 });
  }
  return { largura: LARGURA_DA_ARTE, altura, fundo: cores.fundo, elementos };
}

/** Na tela, as fotos marcadas ficam sempre na mesma fileira. */
export function colunasNaTela(quantidade: number): number {
  return Math.max(quantidade, 1);
}
