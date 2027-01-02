import type { ColunaDaPagina, CoresDoPost, DadosDoPost, DocumentoDoPost, EstiloDoPost, PaginaDoPost, PosicaoDoTexto, TamanhoDaMarca, TipoDePagina } from '../api/posts';
import type { Marca } from '../api/tipos';
import { contraste, textoSobre } from '../tema/tokens';
import desenhos from './desenhoDoPost.json';
import { inteiroComMilhar } from './formatos';
import { ajustarTexto, ALTURAS, entrelinhaDoTexto, escreveNaFonte, FORMATOS_DA_ARTE, LARGURA_DA_ARTE, larguraDoTexto, limparTexto, type Alinhamento, type Arte, type BrilhoDaArte, type ElementoDaArte, type FonteDaArte, type FormatoDaArte, type TextoDaArte } from './arte';

/** Regras do editor de posts (sem tela). Os tetos são os de `ValidacaoDoPost` na API. */
export const PAGINAS_MAXIMAS = 10;
export const LIMITES_DO_POST = {
  titulo: 100, curto: 200, legenda: 2200, tituloDaPagina: 120, textoDaPagina: 500, textoAlternativo: 500, ideia: 500,
  itensDaLista: 6, itemDaLista: 80, feedbacks: 3, feedback: 280, itensDaColuna: 4, itemDaColuna: 60, tituloDaColuna: 30, hashtags: 5, hashtag: 50, nomeDoAutor: 40, arroba: 30,
} as const;
export const LIMITES_DA_IMAGEM_DO_POST = { lados: [1920, 1600, 1280, 1080], bytesMaximo: 700_000 } as const;
/** O que a área de envio diz: o teto é do que sobe, depois de o aparelho reduzir; o original pode ser maior. */
export const FORMATOS_DA_IMAGEM_DO_POST = 'JPG, PNG ou HEIC';
export const LIMITE_DAS_IMAGENS_DO_POST = `até ${PAGINAS_MAXIMAS} imagens; o app reduz cada uma a ${LIMITES_DA_IMAGEM_DO_POST.bytesMaximo / 1000} KB`;
/** WCAG 2.2 AA para texto. */
export const CONTRASTE_MINIMO = 4.5;

export const NOMES_DO_FORMATO: Record<FormatoDaArte, string> = { QUADRADO: 'Quadrado', FEED: 'Feed', STORIES: 'Stories' };
export const PROPORCAO_DO_FORMATO: Record<FormatoDaArte, string> = { QUADRADO: '1:1', FEED: '4:5', STORIES: '9:16' };

/** As letras da marca, da mais sóbria à mais marcada, como na tela Marca; `TEXTO` é a letra do app. */
export const LETRAS: readonly { valor: FonteDaArte; rotulo: string }[] = [
  { valor: 'TEXTO', rotulo: 'Texto do app' },
  { valor: 'PADRAO', rotulo: 'Padrão' },
  { valor: 'CONDENSADA', rotulo: 'Condensada' },
  { valor: 'ESPORTIVA', rotulo: 'Alta' },
  { valor: 'BLOCO', rotulo: 'Bloco' },
  { valor: 'IMPACTO', rotulo: 'Impacto' },
  { valor: 'VELOCIDADE', rotulo: 'Velocidade' },
  { valor: 'TECNICA', rotulo: 'Técnica' },
  { valor: 'UNIVERSITARIA', rotulo: 'Universitária' },
  { valor: 'ELEGANTE', rotulo: 'Elegante' },
  { valor: 'SERIFADA', rotulo: 'Serifada' },
  { valor: 'ARREDONDADA', rotulo: 'Arredondada' },
  { valor: 'FUTURISTA', rotulo: 'Futurista' },
  { valor: 'QUADRINHOS', rotulo: 'Quadrinhos' },
  { valor: 'MILITAR', rotulo: 'Militar' },
  { valor: 'METAL', rotulo: 'Metal' },
  { valor: 'GOTICA', rotulo: 'Gótica' },
  { valor: 'PINCEL', rotulo: 'Pincel' },
];

/** Na ordem da tela. `letra`: a dos títulos que o estilo pede; sem ela, a da marca. */
export const ESTILOS_DO_POST: readonly { valor: EstiloDoPost; rotulo: string; letra?: FonteDaArte }[] = [
  { valor: 'MINIMALISTA', rotulo: 'Minimalista' },
  { valor: 'IMPACTO', rotulo: 'Impacto', letra: 'BLOCO' },
  { valor: 'ELEGANTE', rotulo: 'Elegante', letra: 'SERIFADA' },
  { valor: 'MODERNO', rotulo: 'Moderno', letra: 'PADRAO' },
  { valor: 'NEON', rotulo: 'Neon' },
  { valor: 'MANCHETE', rotulo: 'Manchete', letra: 'PADRAO' },
  { valor: 'TEXTO', rotulo: 'Post de texto', letra: 'PADRAO' },
];
export const TIPOS_DE_PAGINA: readonly { valor: TipoDePagina; rotulo: string }[] = [
  { valor: 'CAPA', rotulo: 'Capa' },
  { valor: 'TEXTO', rotulo: 'Texto' },
  { valor: 'LISTA', rotulo: 'Lista' },
  { valor: 'MITO_REALIDADE', rotulo: 'Mito x Realidade' },
  { valor: 'COMPARACAO', rotulo: 'Comparação' },
  { valor: 'FRASE', rotulo: 'Frase' },
  { valor: 'CHAMADA_FINAL', rotulo: 'Chamada final' },
  { valor: 'FEEDBACKS', rotulo: 'Feedbacks' },
];
/** Quantos itens a página aceita e o tamanho de cada um: os balões de Feedbacks são poucos e compridos. */
export const limiteDosItens = (tipo: TipoDePagina): { quantos: number; tamanho: number } => (tipo === 'FEEDBACKS'
  ? { quantos: LIMITES_DO_POST.feedbacks, tamanho: LIMITES_DO_POST.feedback }
  : { quantos: LIMITES_DO_POST.itensDaLista, tamanho: LIMITES_DO_POST.itemDaLista });
export const TAMANHOS_DA_MARCA: readonly { valor: TamanhoDaMarca; rotulo: string }[] = [
  { valor: 'PEQUENA', rotulo: 'Pequena' }, { valor: 'MEDIA', rotulo: 'Média' }, { valor: 'GRANDE', rotulo: 'Grande' }, { valor: 'SO_NOME', rotulo: 'Só o nome' },
];

export type MarcaDoPost = Pick<Marca, 'nome' | 'corPrimaria' | 'fonteTitulo' | 'logoUrl' | 'logoEscuraUrl' | 'estiloDosPosts'>;

export interface PaletaDoPost { id: string; nome: string; cores: CoresDoPost }

/** Cores do arquivo (não do tema). As duas primeiras levam a cor da consultoria; todas passam de 4,5:1. */
export function paletasDoPost(corPrimaria: string): PaletaDoPost[] {
  const corDaMarca = /^#[0-9a-f]{6}$/i.test(corPrimaria) ? corPrimaria : '#4F5BD5';
  return [
    { id: 'marca-escura', nome: 'Marca escura', cores: { fundo: '#111318', texto: '#FFFFFF', destaque: corDaMarca } },
    { id: 'marca-clara', nome: 'Marca clara', cores: { fundo: '#FFFFFF', texto: '#16181D', destaque: corDaMarca } },
    { id: 'marca-cheia', nome: 'Marca cheia', cores: { fundo: corDaMarca, texto: textoSobre(corDaMarca), destaque: textoSobre(corDaMarca) } },
    { id: 'grafite', nome: 'Grafite', cores: { fundo: '#23262D', texto: '#F4F5F7', destaque: '#9AA3B2' } },
    { id: 'areia', nome: 'Areia', cores: { fundo: '#F3EBDD', texto: '#3A2E22', destaque: '#9C5B2E' } },
    { id: 'mar', nome: 'Mar', cores: { fundo: '#0F2A3F', texto: '#EAF4FB', destaque: '#4FB3D9' } },
  ];
}

export const mesmasCores = (a: CoresDoPost, b: CoresDoPost) =>
  (['fundo', 'texto', 'destaque'] as const).every((c) => a[c].toUpperCase() === b[c].toUpperCase());

export const novaPagina = (mudanca: Partial<PaginaDoPost> = {}): PaginaDoPost =>
  ({ tipo: 'TEXTO', titulo: '', texto: '', itens: [], colunas: [], textoAlternativo: '', fundo: 'LISO', imagemId: null, foco: 'CENTRO', posicao: 'MEIO', ...mudanca });

/** `mexida`: a pessoa mudou esta página nesta tela; só aí o "Confira a página" aparece. `dadosDoPost` não a envia. */
export interface PaginaEmEdicao extends PaginaDoPost { mexida?: boolean }
export interface PostEmEdicao extends DadosDoPost { documento: Omit<DocumentoDoPost, 'paginas'> & { paginas: PaginaEmEdicao[] } }

export const NOME_DO_POST_NOVO = 'Novo post';

/** A letra dos títulos que o estilo pede; sem ela, a da marca. */
const letraDoEstilo = (estilo: EstiloDoPost, marca: Pick<MarcaDoPost, 'fonteTitulo'>): FonteDaArte =>
  ESTILOS_DO_POST.find((x) => x.valor === estilo)?.letra ?? marca.fonteTitulo;

/** Rascunho novo, com a marca e o estilo padrão da consultoria. O carrossel começa por uma capa. */
export function novoPost(marca: MarcaDoPost, base: { titulo: string; objetivo?: string; publico?: string; legenda?: string; paginas?: Partial<PaginaDoPost>[] }): DadosDoPost {
  return {
    titulo: base.titulo,
    objetivo: base.objetivo ?? null,
    publico: base.publico ?? null,
    legenda: base.legenda ?? null,
    documento: {
      estilo: marca.estiloDosPosts ?? 'MINIMALISTA',
      formato: 'FEED',
      fonte: letraDoEstilo(marca.estiloDosPosts ?? 'MINIMALISTA', marca),
      cores: paletasDoPost(marca.corPrimaria)[0].cores,
      comMarca: true,
      tamanhoDaMarca: 'MEDIA',
      autor: { nome: '', arroba: '', imagemId: null },
      hashtags: [],
      paginas: (base.paginas ?? [{}]).map((p, i, todas) => novaPagina({ tipo: i === 0 && todas.length > 1 ? 'CAPA' : 'TEXTO', ...p })),
    },
  };
}

/** Troca o estilo e, com ele, a letra dos títulos; a letra que a pessoa escolheu fica. */
export function comEstilo(d: DocumentoDoPost, estilo: EstiloDoPost, marca: Pick<MarcaDoPost, 'fonteTitulo'>): DocumentoDoPost {
  return { ...d, estilo, fonte: d.fonte === letraDoEstilo(d.estilo, marca) ? letraDoEstilo(estilo, marca) : d.fonte };
}

// ---- Páginas ----

export const moverPagina = (paginas: readonly PaginaDoPost[], de: number, para: number): PaginaDoPost[] => {
  const nova = [...paginas];
  const [pagina] = nova.splice(de, 1);
  nova.splice(para, 0, pagina);
  return nova;
};
export const duplicarPagina = (paginas: readonly PaginaDoPost[], i: number): PaginaDoPost[] =>
  [...paginas.slice(0, i + 1), { ...paginas[i] }, ...paginas.slice(i + 1)];

/** O que cada tipo de página desenha. */
export const CAMPOS_DO_TIPO: Record<TipoDePagina, readonly ('titulo' | 'texto' | 'itens' | 'colunas')[]> = {
  CAPA: ['titulo', 'texto'],
  TEXTO: ['titulo', 'texto'],
  LISTA: ['titulo', 'itens'],
  MITO_REALIDADE: ['titulo', 'colunas'],
  COMPARACAO: ['titulo', 'colunas'],
  FRASE: ['titulo', 'texto'],
  CHAMADA_FINAL: ['titulo', 'texto'],
  FEEDBACKS: ['titulo', 'itens'],
};

const preenchidos = (itens: readonly string[]) => itens.map(limparTexto).filter(Boolean);
const textosDaColuna = (c: ColunaDaPagina) => [limparTexto(c.titulo), ...preenchidos(c.itens)].filter(Boolean);

/** Tudo o que a pessoa escreveu e o tipo da página desenha, na ordem. */
export function escritoNaPagina(p: PaginaDoPost): string {
  return CAMPOS_DO_TIPO[p.tipo].flatMap((campo) => (campo === 'itens' ? preenchidos(p.itens)
    : campo === 'colunas' ? p.colunas.flatMap(textosDaColuna) : [limparTexto(p[campo])])).filter(Boolean).join('. ');
}

const COLUNA_VAZIA: ColunaDaPagina = { titulo: '', itens: [] };
/** Sempre duas: a página que nunca teve colunas começa com elas em branco. */
export const colunasDaPagina = (p: PaginaDoPost): ColunaDaPagina[] => (p.colunas.length === 2 ? p.colunas : [COLUNA_VAZIA, COLUNA_VAZIA]);

/** Para mostrar um estilo antes de a pessoa escrever: a página em branco ganha um texto de exemplo. */
export const paginaParaMostrar = (p: PaginaDoPost): PaginaDoPost => (escritoNaPagina(p) ? p : {
  ...p, titulo: 'O seu título', texto: 'O seu texto entra aqui.', itens: ['Primeiro item', 'Segundo item', 'Terceiro item'],
  colunas: [{ titulo: 'Um lado', itens: ['Um item'] }, { titulo: 'O outro', itens: ['Outro item'] }],
});

// ---- Autor e hashtags ----

/** O "@" como a API guarda: aceita com o "@" ou o endereço do perfil colado inteiro. */
export const arrobaDe = (escrito: string): string =>
  (escrito.trim().split('?')[0].replace(/\/+$/, '').split('/').pop() ?? '').replace(/[^A-Za-z0-9._]/g, '').slice(0, LIMITES_DO_POST.arroba);

/** As hashtags de um texto livre ("#treino, rotina"), sem o "#", sem repetir e só com o que uma hashtag aceita. */
export const hashtagsDe = (escrito: string): string[] => {
  const vistas = new Set<string>();
  return escrito.split(/[\s,;#]+/).map((h) => h.replace(/[^\p{L}\p{M}\p{N}_]/gu, '').slice(0, LIMITES_DO_POST.hashtag))
    .filter((h) => h && !vistas.has(h.toLowerCase()) && vistas.add(h.toLowerCase()));
};
export const hashtagsEscritas = (hashtags: readonly string[]): string => hashtags.map((h) => `#${h}`).join(' ');
export const hashtagsDemais = (hashtags: readonly string[]): boolean => hashtags.length > LIMITES_DO_POST.hashtags;
/** O que se cola na rede social: a legenda e, embaixo, as hashtags. */
export const legendaParaColar = (legenda: string, hashtags: readonly string[]): string =>
  [legenda.trim(), hashtagsEscritas(hashtags)].filter(Boolean).join('\n\n');

// ---- Arte: o mesmo interpretador de `ArteDoPost` na API (`paridade-post/casos.json` trava os dois) ----

/** Índices das fotos na arte: a imagem de fundo da página e a de quem assina o "Post de texto". */
export const FOTO_DA_PAGINA = 0;
export const FOTO_DO_AUTOR = 1;

type Campo = 'titulo' | 'texto';
/** O campo que um texto da arte escreve, para o aviso de "não coube". */
type CampoEscrito = Campo | 'itens' | 'colunas' | 'autor';
type DaPagina = 'fundo' | 'texto' | 'enfeite';
type Papel = DaPagina | 'suave' | 'sobreSuave' | 'apagado' | 'sobreEnfeite' | 'vivo';
type Cores = Record<DaPagina, keyof CoresDoPost | 'sobreDestaque' | 'noite' | 'claro' | 'brilho' | 'noiteViva'>;
type Fonte = FonteDaArte | 'POST';
interface Caixa { forma: 'BLOCO' | 'JUSTA' | 'LINHAS'; cor: Papel; recuoX: number; recuoY: number; raio: number; borda?: number }
interface Letra { fonte: Fonte; cor: Papel; maximo: number; minimo: number; linhas: number; alinhar?: Alinhamento; entrelinha?: number; maiusculas?: boolean; caixa?: Caixa; brilho?: BrilhoDaArte }
interface Itens extends Omit<Letra, 'caixa' | 'maiusculas'> {
  x: number; largura: number; vao: number; marcador?: number;
  numeros?: { fonte: Fonte; cor: Papel; escala: number; largura: number; vao: number; circulo?: Papel };
  cartao?: { cor: Papel; recuoX: number; recuoY: number; raio: number };
  divisa?: { altura: number; cor: Papel };
}
interface CartaoDaColuna { fundo: Papel; titulo: Papel; texto: Papel; enfeite: Papel }
type BlocoDeAutor = { tipo: 'autor'; x: number; largura: number; altura: number; vao: number; depois?: number; nome: Letra; arroba: Letra; circulo?: Papel; inicial?: Letra };
type Bloco = ({ depois?: number } & (
  | { tipo: 'forma'; se?: Campo; x: number; largura: number; altura: number; raio: number; cor: Papel }
  | (Letra & { tipo: 'texto'; campo: Campo; x: number; largura: number; fixo?: string })
  | (Itens & { tipo: 'lista' })
  | (Itens & { tipo: 'colunas'; entre: number; titulo: Letra; rotulos?: string[]; cartoes?: CartaoDaColuna[]; recuo?: number; raio?: number; cheia?: boolean; divisoria?: { largura: number; cor: Papel } })
)) | BlocoDeAutor;
interface Medidas { x: number; largura: number; altura: number; recuoX: number; recuoY: number; nome: Omit<Letra, 'linhas'> }
interface Enfeite { x: number; largura: number; topo?: number; base?: number; altura?: number; raio: number; cor: Papel; acimaDaMarca?: boolean; menosNaUltima?: boolean; halo?: number }
/** Cada chave está explicada em `scripts/arte/gerar-desenho-do-post.mjs`. */
interface Desenho {
  margem: number;
  pe?: number;
  cores: Cores;
  noDestaque: Cores;
  enfeites?: Enfeite[];
  marca: (Medidas & { espaco: number; raio: number; alinhar?: Alinhamento; noAlto?: boolean; tamanhos?: Partial<Record<TamanhoDaMarca, Medidas>> }) | null;
  painel: { x: number; largura: number; recuo: number; raio: number; alturaMaxima: number; semFundo?: boolean };
  foto?: { x: number; largura: number; topo: number; base?: number; vao: number; raio: number; meio: 'TOPO' | 'BASE' } | null;
  espaco: number;
  autor?: BlocoDeAutor | null;
  pilha: Bloco[];
}
type Camada = Partial<Desenho> & { formatos?: Partial<Record<FormatoDaArte, Partial<Desenho>>> };
const RAIZ = desenhos as unknown as Partial<Record<EstiloDoPost, Partial<Record<'*' | TipoDePagina, Camada>>>>;

function desenhoDe(estilo: EstiloDoPost, tipo: TipoDePagina, formato: FormatoDaArte): Desenho {
  const estilos: EstiloDoPost[] = estilo === 'MINIMALISTA' ? [estilo] : ['MINIMALISTA', estilo];
  // Os formatos também se somam por camada: o do tipo não apaga o do estilo.
  const soma = estilos.flatMap((e) => [RAIZ[e]?.['*'], RAIZ[e]?.[tipo]]).reduce<{ base: Camada; doFormato: Camada }>(({ base, doFormato }, camada) => {
    const { formatos, ...resto } = camada ?? {};
    return { base: { ...base, ...resto }, doFormato: { ...doFormato, ...formatos?.[formato] } };
  }, { base: {}, doFormato: {} });
  return { ...soma.base, ...soma.doFormato } as Desenho;
}

/** Onde o texto pode ficar. No estilo que divide a página com a foto não há meio: a foto fica do outro lado. */
export function posicoesDoTexto(d: DocumentoDoPost, p: PaginaDoPost): { opcoes: PosicaoDoTexto[]; atual: PosicaoDoTexto } {
  const foto = p.fundo === 'IMAGEM' ? desenhoDe(d.estilo, p.tipo, d.formato).foto : null;
  return foto ? { opcoes: ['TOPO', 'BASE'], atual: p.posicao === 'MEIO' ? foto.meio : p.posicao } : { opcoes: ['TOPO', 'MEIO', 'BASE'], atual: p.posicao };
}

/** O editor confere todas as páginas nos três formatos a cada tecla; só a página que mudou refaz a conta. */
const ajustes = new Map<string, ReturnType<typeof ajustarTexto>>();
function ajustar(t: TextoDaArte): ReturnType<typeof ajustarTexto> {
  const chave = [t.fonte, t.maximo, t.minimo, t.linhas, t.entrelinha, t.lugar.y, t.lugar.largura, t.lugar.altura, t.texto].join('|');
  let pronto = ajustes.get(chave);
  if (!pronto) {
    if (ajustes.size > 2000) ajustes.clear();
    pronto = ajustarTexto(t);
    ajustes.set(chave, pronto);
  }
  return pronto;
}

/** Altura das linhas depois do ajuste, para cima: com ela, o mesmo ajuste dá o mesmo tamanho. */
function alturaDoTexto(t: TextoDaArte): number {
  const r = ajustar(t);
  return Math.floor((r.linhas.length * r.tamanho * entrelinhaDoTexto(t) + 99) / 100);
}

/** O canto nunca passa da metade do lado: a tela e o arquivo reduzem canto grande demais cada um de um jeito. */
const forma = (x: number, y: number, largura: number, altura: number, cor: string, raio: number): ElementoDaArte =>
  ({ tipo: 'forma', lugar: { x, y, largura, altura }, cor, raio: Math.max(0, Math.min(raio, Math.floor(Math.min(largura, altura) / 2))) });

const descer = (e: ElementoDaArte, y: number): ElementoDaArte => ({ ...e, lugar: { ...e.lugar, y: e.lugar.y + y } });

/** Um bloco montado no alto (y = 0), com o que cada texto dele escreve. */
interface Parte { elementos: ElementoDaArte[]; textos: { campo: CampoEscrito; elemento: TextoDaArte }[] }
const vazia = (): Parte => ({ elementos: [], textos: [] });
/** Junta `de` em `em`, `y` px abaixo. */
function juntar(em: Parte, de: Parte, y: number) {
  for (const e of de.elementos) {
    const descido = descer(e, y);
    em.elementos.push(descido);
    const texto = de.textos.find((t) => t.elemento === e);
    if (texto) em.textos.push({ campo: texto.campo, elemento: descido as TextoDaArte });
  }
}

/** A arte e qual elemento escreve cada campo. Texto sobre imagem vai sempre em cima de uma cor do post: o contraste não depende da foto. */
function montar(d: DocumentoDoPost, p: PaginaDoPost, formato: FormatoDaArte, marca: { nome: string; temLogo: boolean }): { arte: Arte; textos: Parte['textos'] } {
  const desenho = desenhoDe(d.estilo, p.tipo, formato);
  const altura = ALTURAS[formato];
  const comImagem = p.fundo === 'IMAGEM' && p.imagemId !== null;
  const comLogo = marca.temLogo && d.tamanhoDaMarca !== 'SO_NOME';
  const cor = corDaPagina(d, p, desenho);
  const fonte = (f: Fonte): FonteDaArte => (f === 'POST' ? d.fonte : f);
  const fundo = cor('fundo');
  const campos: Record<Campo, string> = { titulo: limparTexto(p.titulo), texto: limparTexto(p.texto) };
  const { margem } = desenho;
  let comeco = margem;
  let fim = altura - margem;
  const daMarca: ElementoDaArte[] = [];
  const elementos: ElementoDaArte[] = [];
  const textos: Parte['textos'] = [];

  const elemento = (l: Letra, escrito: string, x: number, y: number, largura: number, h: number): TextoDaArte => ({
    tipo: 'texto', lugar: { x, y, largura, altura: h }, texto: l.maiusculas ? escrito.toUpperCase() : escrito, fonte: fonte(l.fonte), cor: cor(l.cor),
    maximo: l.maximo, minimo: l.minimo, linhas: l.linhas, ...(l.alinhar ? { alinhar: l.alinhar } : {}), ...(l.entrelinha ? { entrelinha: l.entrelinha } : {}),
    ...(l.brilho ? { brilho: { ...l.brilho, cor: cor(l.brilho.cor as Papel) } } : {}),
  });
  /** `campo` nulo: o que o desenho escreve sozinho (número, aspas), que não entra no aviso. */
  const por = (em: Parte, campo: CampoEscrito | null, t: TextoDaArte) => {
    em.elementos.push(t);
    if (campo) em.textos.push({ campo, elemento: t });
  };

  /** A cor atrás de um texto: do bloco inteiro, da linha mais larga ou de cada linha. */
  const caixa = (em: Parte, c: Caixa, t: TextoDaArte, x: number, largura: number) => {
    const { linhas, tamanho } = ajustar(t);
    const uma = (larguraDaCaixa: number, y: number, h: number) => {
      const doX = x + (t.alinhar === 'ESQUERDA' ? 0 : t.alinhar === 'DIREITA' ? largura - larguraDaCaixa : Math.floor((largura - larguraDaCaixa) / 2));
      em.elementos.push(forma(doX, y, larguraDaCaixa, h, cor(c.cor), c.raio));
      if (c.borda) em.elementos.push(forma(doX + c.borda, y + c.borda, larguraDaCaixa - 2 * c.borda, h - 2 * c.borda, fundo, c.raio - c.borda));
    };
    const larguras = linhas.map((l) => Math.floor((larguraDoTexto(l.texto, t.fonte) * tamanho + 999) / 1000) + 2 * c.recuoX);
    if (c.forma === 'LINHAS') {
      const ate = (i: number) => (i === 0 ? 0 : i === linhas.length ? t.lugar.altura + 2 * c.recuoY : c.recuoY + Math.floor((i * tamanho * entrelinhaDoTexto(t)) / 100));
      larguras.forEach((l, i) => uma(l, ate(i), ate(i + 1) - ate(i)));
    } else uma(c.forma === 'JUSTA' ? Math.max(...larguras) : largura, 0, t.lugar.altura + 2 * c.recuoY);
  };

  /** Um texto no alto do bloco, com a caixa dele; devolve a altura que ele tomou. */
  const texto = (em: Parte, campo: CampoEscrito | null, l: Letra, escrito: string, x: number, largura: number, disponivel: number): number => {
    const { recuoX = 0, recuoY = 0 } = l.caixa ?? {};
    const dentro = largura - 2 * recuoX;
    const h = alturaDoTexto(elemento(l, escrito, x + recuoX, 0, dentro, disponivel - 2 * recuoY));
    const t = elemento(l, escrito, x + recuoX, recuoY, dentro, h);
    if (l.caixa) caixa(em, l.caixa, t, x, largura);
    por(em, campo, t);
    return h + 2 * recuoY;
  };

  /** As medidas de uma lista neste tamanho: o que fica antes do texto e em volta dele. `parte`: a altura de cada item. */
  const medidas = (b: Itens, tamanho: number, parte: number) => {
    const { recuoX = 0, recuoY = 0 } = b.cartao ?? {};
    const n = b.numeros;
    const numero = n ? Math.max(1, Math.min(Math.floor((tamanho * n.escala) / 100), parte - 2 * recuoY)) : 0;
    const larguraDoNumero = n ? Math.max(numero, Math.floor((tamanho * n.largura) / 100)) : 0;
    return { recuoX, recuoY, numero, larguraDoNumero, ateOTexto: n ? larguraDoNumero + n.vao : 2 * (b.marcador ?? 0) };
  };
  const cabem = (b: Itens, listas: string[][], largura: number, disponivel: number, tamanho: number): boolean => {
    const m = medidas(b, tamanho, disponivel);
    return listas.every((itens) => {
      let soma = (itens.length - 1) * b.vao;
      for (const item of itens) {
        const t = elemento({ ...b, maximo: tamanho, minimo: tamanho }, item, 0, 0, largura - 2 * m.recuoX - m.ateOTexto, disponivel);
        if (ajustar(t).cortado) return false;
        soma += Math.max(alturaDoTexto(t), m.numero) + 2 * m.recuoY;
      }
      return soma <= disponivel;
    });
  };

  /**
   * Uma ou duas listas lado a lado, todos os itens no mesmo tamanho: o maior em que a mais alta cabe. Nem no menor: cada item
   * fica com a sua parte da altura e o que passar vira reticências (o app avisa). Devolve a altura da mais alta.
   */
  const empilhar = (em: Parte, campo: CampoEscrito, b: Itens, listas: string[][], x: number, largura: number, entre: number, disponivel: number, cartoes?: CartaoDaColuna[]): number => {
    let tamanho = b.maximo;
    while (tamanho > b.minimo && !cabem(b, listas, largura, disponivel, tamanho)) tamanho -= 2;
    tamanho = Math.max(tamanho, b.minimo);
    const cabe = cabem(b, listas, largura, disponivel, tamanho);
    let maior = 0;
    listas.forEach((itens, c) => {
      const doX = x + c * (largura + entre);
      const letra: Letra = { ...b, cor: cartoes?.[c].texto ?? b.cor, maximo: tamanho, minimo: tamanho };
      const enfeite = cor(cartoes?.[c].enfeite ?? 'enfeite');
      let y = 0;
      itens.forEach((item, i) => {
        const parte = cabe ? disponivel : Math.trunc((disponivel - (itens.length - 1) * b.vao) / itens.length);
        const m = medidas(b, tamanho, parte);
        const larguraDoTextoDoItem = largura - 2 * m.recuoX - m.ateOTexto;
        const um = vazia();
        const h = texto(um, campo, letra, item, doX + m.recuoX + m.ateOTexto, larguraDoTextoDoItem, parte - 2 * m.recuoY);
        const dentro = Math.max(h, m.numero);
        const doTexto = y + m.recuoY + Math.floor((dentro - h) / 2);
        if (b.cartao) em.elementos.push(forma(doX, y, largura, dentro + 2 * m.recuoY, cor(b.cartao.cor), b.cartao.raio));
        if (b.numeros) {
          const n = b.numeros;
          const doNumero = y + m.recuoY + Math.floor((dentro - m.numero) / 2);
          if (n.circulo) em.elementos.push(forma(doX + m.recuoX, doNumero, m.numero, m.numero, cor(n.circulo), m.numero));
          const tamanhoDoNumero = n.circulo ? Math.floor((m.numero * 55) / 100) : m.numero;
          por(em, null, elemento({ fonte: n.fonte, cor: n.cor, maximo: tamanhoDoNumero, minimo: tamanhoDoNumero, linhas: 1, entrelinha: 100, ...(n.circulo ? {} : { alinhar: 'ESQUERDA' }) },
            String(i + 1), doX + m.recuoX, doNumero, n.circulo ? m.numero : m.larguraDoNumero, m.numero));
        } else if (b.marcador) {
          // No meio da primeira linha.
          const { marcador } = b;
          em.elementos.push({ tipo: 'forma', lugar: { x: doX + m.recuoX, y: doTexto + Math.floor((tamanho * (b.entrelinha ?? 115) - marcador * 100) / 200), largura: marcador, altura: marcador }, cor: enfeite, raio: Math.floor(marcador / 2) });
        }
        juntar(em, um, doTexto);
        y += dentro + 2 * m.recuoY;
        if (b.divisa && i < itens.length - 1) em.elementos.push(forma(doX, y + Math.floor((b.vao - b.divisa.altura) / 2), largura, b.divisa.altura, cor(b.divisa.cor), 0));
        y += b.vao;
      });
      maior = Math.max(maior, y - b.vao);
    });
    return maior;
  };

  /** Os cabeçalhos na mesma linha e, embaixo, os itens das duas colunas começando juntos; com `cartoes`, cada coluna na sua cor. */
  const colunas = (em: Parte, b: Extract<Bloco, { tipo: 'colunas' }>, disponivel: number): number => {
    const largura = Math.floor((b.largura - b.entre) / 2);
    const recuo = b.cartoes ? b.recuo ?? 0 : 0;
    const dentro = largura - 2 * recuo;
    const cabe = disponivel - 2 * recuo;
    const doX = (i: number) => b.x + i * (largura + b.entre);
    const conteudo = vazia();
    let cabecalho = 0;
    const listas = p.colunas.map((c, i) => {
      const titulo = limparTexto(c.titulo) || b.rotulos?.[i] || '';
      const letra = { ...b.titulo, cor: b.cartoes?.[i].titulo ?? b.titulo.cor };
      if (titulo) cabecalho = Math.max(cabecalho, texto(conteudo, 'colunas', letra, titulo, doX(i) + recuo, dentro, Math.trunc(cabe / 3)));
      return preenchidos(c.itens);
    });
    let h = cabecalho;
    if (listas.some((itens) => itens.length)) {
      const inicio = cabecalho === 0 ? 0 : cabecalho + b.vao;
      const dosItens = vazia();
      h = inicio + empilhar(dosItens, 'colunas', b, listas, b.x + recuo, dentro, b.entre + 2 * recuo, cabe - inicio, b.cartoes);
      juntar(conteudo, dosItens, inicio);
    }
    const total = b.cheia ? disponivel : h + 2 * recuo;
    b.cartoes?.forEach((c, i) => em.elementos.push(forma(doX(i), 0, largura, total, cor(c.fundo), b.raio ?? 0)));
    if (b.divisoria) em.elementos.push(forma(b.x + largura + Math.floor((b.entre - b.divisoria.largura) / 2), 0, b.divisoria.largura, total, cor(b.divisoria.cor), 0));
    juntar(em, conteudo, recuo);
    return total;
  };

  /** Foto ou logo num círculo, com o nome e o @ ao lado; sem nenhuma das duas, a inicial. */
  const autor = (em: Parte, b: BlocoDeAutor): number => {
    const avatar = { x: b.x, y: 0, largura: b.altura, altura: b.altura };
    const nome = limparTexto(d.autor.nome) || marca.nome;
    const arroba = limparTexto(d.autor.arroba);
    const inicial = b.inicial && [...nome][0];
    const comFoto = d.autor.imagemId !== null;
    if (comFoto) em.elementos.push({ tipo: 'foto', lugar: avatar, raio: Math.floor(b.altura / 2), indice: FOTO_DO_AUTOR });
    else if (comLogo) {
      if (b.circulo) em.elementos.push(forma(b.x, 0, b.altura, b.altura, cor(b.circulo), b.altura));
      const folga = b.circulo ? Math.floor((b.altura * 16) / 100) : 0;
      em.elementos.push({ tipo: 'logo', lugar: { x: b.x + folga, y: folga, largura: b.altura - 2 * folga, altura: b.altura - 2 * folga } });
    } else if (b.inicial && inicial) {
      em.elementos.push(forma(b.x, 0, b.altura, b.altura, cor('enfeite'), b.altura));
      por(em, null, elemento({ ...b.inicial, linhas: 1 }, inicial, b.x, 0, b.altura, b.altura));
    }
    const recuo = comFoto || comLogo || inicial ? b.altura + b.vao : 0;
    const doNome = arroba ? Math.floor((b.altura * 3) / 5) : b.altura;
    por(em, 'autor', elemento({ ...b.nome, linhas: 1 }, nome, b.x + recuo, 0, b.largura - recuo, doNome));
    if (arroba) por(em, 'autor', elemento({ ...b.arroba, linhas: 1 }, `@${arroba}`, b.x + recuo, doNome, b.largura - recuo, b.altura - doNome));
    return b.altura;
  };

  const temConteudo = (b: Bloco): boolean => {
    switch (b.tipo) {
      case 'forma': return !b.se || campos[b.se] !== '';
      case 'texto': return campos[b.campo] !== '';
      case 'lista': return preenchidos(p.itens).length > 0;
      case 'colunas': return p.colunas.some((c) => textosDaColuna(c).length > 0);
      default: return true;
    }
  };
  const blocos: Bloco[] = [...(desenho.autor ? [desenho.autor] : []), ...desenho.pilha.filter(temConteudo)];
  /** A foto numa parte da página e o texto na outra, em vez da página inteira. */
  const dividida = comImagem && blocos.length ? desenho.foto ?? null : null;
  const sobreAFoto = comImagem && !dividida;
  const { painel } = desenho;

  if (d.comMarca && desenho.marca) {
    const { espaco, raio, alinhar, noAlto, tamanhos, ...basica } = desenho.marca;
    const m = tamanhos?.[d.tamanhoDaMarca] ?? basica;
    const y = noAlto ? desenho.pe ?? margem : altura - (desenho.pe ?? margem) - m.altura;
    if (sobreAFoto) daMarca.push({ tipo: 'forma', lugar: { x: m.x, y, largura: m.largura, altura: m.altura }, cor: fundo, raio });
    const lugar = { x: m.x + m.recuoX, y: y + m.recuoY, largura: m.largura - 2 * m.recuoX, altura: m.altura - 2 * m.recuoY };
    const aoLado = alinhar && !sobreAFoto ? { alinhar } : {};
    daMarca.push(comLogo ? { tipo: 'logo', lugar, ...aoLado }
      : elemento({ ...m.nome, linhas: 1, ...aoLado }, marca.nome, lugar.x, lugar.y, lugar.largura, lugar.altura));
    if (noAlto) comeco = y + m.altura + espaco;
    else fim = y - espaco;
  }
  // Pela identidade: duas páginas iguais não são a mesma.
  const ultima = p === d.paginas.at(-1);
  for (const e of desenho.enfeites ?? []) {
    if (ultima && e.menosNaUltima) continue;
    const chao = (e.acimaDaMarca ? fim : altura) - (e.base ?? 0);
    const y = e.topo ?? chao - (e.altura ?? 0);
    const alturaDoEnfeite = e.altura ?? chao - y;
    elementos.push(e.halo ? { tipo: 'halo', lugar: { x: e.x, y, largura: e.largura, altura: alturaDoEnfeite }, cor: cor(e.cor), opacidade: e.halo }
      : forma(e.x, y, e.largura, alturaDoEnfeite, cor(e.cor), e.raio));
  }
  if (sobreAFoto) elementos.push({ tipo: 'foto', lugar: { x: 0, y: 0, largura: LARGURA_DA_ARTE, altura }, raio: 0, indice: FOTO_DA_PAGINA });
  elementos.push(...daMarca);
  const pronta = () => ({ arte: { largura: LARGURA_DA_ARTE, altura, fundo, elementos }, textos });
  if (!blocos.length) return pronta();

  const alturaFixa = (b: Bloco): number => (b.tipo === 'forma' || b.tipo === 'autor' ? b.altura : 0);
  const recuo = sobreAFoto ? painel.recuo : 0;
  const area = fim - comeco;
  // Com imagem o texto não toma a página inteira: a foto precisa aparecer.
  const cabe = (comImagem ? Math.trunc((area * painel.alturaMaxima) / 100) : area) - 2 * recuo;
  const vaos = blocos.map((b, i) => (i === blocos.length - 1 ? 0 : b.depois ?? desenho.espaco));
  let usado = blocos.reduce((soma, b) => soma + alturaFixa(b), 0);
  const comTexto = blocos.flatMap((b, i) => (b.tipo === 'forma' || b.tipo === 'autor' ? [] : [i]));
  // Os vãos depois do último texto já têm dono; os de antes entram conforme a pilha desce.
  usado += vaos.slice(comTexto.at(-1) ?? 0).reduce((soma, v) => soma + v, 0);
  let faltam = comTexto.length;
  const partes = blocos.map((b, i) => {
    const parte = vazia();
    if (b.tipo === 'forma') {
      parte.elementos.push({ tipo: 'forma', lugar: { x: b.x, y: 0, largura: b.largura, altura: b.altura }, cor: cor(b.cor), raio: b.raio });
      return { ...parte, altura: b.altura };
    }
    if (b.tipo === 'autor') return { ...parte, altura: autor(parte, b) };
    // Cada texto toma no máximo a sua parte do que ainda sobra.
    const antes = vaos.slice(0, i).reduce((soma, v) => soma + v, 0);
    const disponivel = Math.trunc((cabe - usado - antes) / faltam--);
    const h = b.tipo === 'texto' ? texto(parte, b.fixo ? null : b.campo, b, b.fixo ?? campos[b.campo], b.x, b.largura, disponivel)
      : b.tipo === 'lista' ? empilhar(parte, 'itens', b, [preenchidos(p.itens)], b.x, b.largura, 0, disponivel)
        : colunas(parte, b, disponivel);
    usado += h;
    return { ...parte, altura: h };
  });
  const bloco = partes.reduce((soma, parte) => soma + parte.altura, 0) + vaos.reduce((soma, v) => soma + v, 0) + 2 * recuo;
  const posicao = dividida && p.posicao === 'MEIO' ? dividida.meio : p.posicao;
  const topo = comeco + (posicao === 'TOPO' ? 0 : posicao === 'BASE' ? area - bloco : Math.trunc((area - bloco) / 2));
  if (dividida) {
    const y = posicao === 'TOPO' ? topo + bloco + dividida.vao : dividida.topo;
    const ate = posicao === 'TOPO' ? fim + (dividida.base ?? 0) : topo - dividida.vao;
    elementos.push({ tipo: 'foto', lugar: { x: dividida.x, y, largura: dividida.largura, altura: ate - y }, raio: dividida.raio, indice: FOTO_DA_PAGINA });
  }
  if (sobreAFoto && !painel.semFundo) elementos.push({ tipo: 'forma', lugar: { x: painel.x, y: topo, largura: painel.largura, altura: bloco }, cor: fundo, raio: painel.raio });
  let y = topo + recuo;
  const tudo: Parte = { elementos, textos };
  partes.forEach((parte, i) => {
    juntar(tudo, parte, y);
    y += parte.altura + vaos[i];
  });
  return pronta();
}

const canais = (cor: string) => [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
/** `quanto`% de `a` sobre `b`. */
const mistura = (a: string, b: string, quanto: number): string => {
  const de = canais(b);
  return `#${canais(a).map((c, i) => Math.floor((c * quanto + de[i] * (100 - quanto) + 50) / 100).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
};

/** O fundo quase preto e o texto claro do Neon: não saem das cores do post. */
export const NOITE = '#07090A';
export const CLARO = '#F4F8F7';

/** A cor do brilho e do enfeite do Neon: a de destaque no tom mais vivo, clareada se sumir no fundo escuro e escurecida se apagar o texto claro. */
export function brilhoDe(destaque: string): string {
  const de = canais(destaque);
  const maior = Math.max(...de);
  const viva = maior === 0 ? CLARO : `#${de.map((c) => Math.floor((c * 255 + Math.floor(maior / 2)) / maior).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
  let brilho = viva;
  for (let q = 90; q > 0 && contraste(brilho, NOITE) < 3; q -= 10) brilho = mistura(viva, '#FFFFFF', q);
  for (let q = 90; q > 0 && contraste(brilho, CLARO) < 2; q -= 10) brilho = mistura(viva, NOITE, q);
  return brilho;
}

/** As três cores da página vêm do post; as outras saem delas, sempre legíveis (como `ArteDoPost.cor`). */
function corDaPagina(d: DocumentoDoPost, p: PaginaDoPost, desenho: Desenho): (papel: Papel) => string {
  const papeis = p.fundo === 'DESTAQUE' ? desenho.noDestaque : desenho.cores;
  const brilho = brilhoDe(d.cores.destaque);
  const doPost = { ...d.cores, sobreDestaque: textoSobre(d.cores.destaque), noite: NOITE, claro: CLARO, brilho, noiteViva: mistura(brilho, NOITE, 16) };
  const da = (papel: DaPagina) => doPost[papeis[papel]];
  const seLer = (cor: string, sobre: string, minimo: number, senao: string) => (contraste(cor, sobre) >= minimo ? cor : senao);
  return (papel) => {
    switch (papel) {
      case 'suave': return mistura(da('texto'), da('fundo'), 9);
      case 'sobreSuave': { const suave = mistura(da('texto'), da('fundo'), 9); return seLer(da('texto'), suave, 4.5, textoSobre(suave)); }
      case 'apagado': return seLer(mistura(da('texto'), da('fundo'), 68), da('fundo'), 4.5, da('texto'));
      case 'sobreEnfeite': return textoSobre(da('enfeite'));
      // Só em letra grande: 3:1.
      case 'vivo': return seLer(da('enfeite'), da('fundo'), 3, da('texto'));
      default: return da(papel);
    }
  };
}

/** Fundo escuro pede a segunda logo, quando a consultoria tem (`ArteDoPost.logoEscura`). */
export const logoEscura = (d: DocumentoDoPost, p: PaginaDoPost): boolean =>
  textoSobre(corDaPagina(d, p, desenhoDe(d.estilo, p.tipo, 'FEED'))('fundo')) === '#FFFFFF';

/** A logo desta página: a de fundo escuro quando o fundo é escuro e ela existe; senão a de sempre. */
export const logoDaPagina = (d: DocumentoDoPost, p: PaginaDoPost, marca: MarcaDoPost): string | null =>
  (marca.logoEscuraUrl && logoEscura(d, p) ? marca.logoEscuraUrl : marca.logoUrl);

export const arteDoPost = (d: DocumentoDoPost, p: PaginaDoPost, formato: FormatoDaArte, marca: { nome: string; temLogo: boolean }): Arte =>
  montar(d, p, formato, marca).arte;

// ---- O que conferir antes de baixar ----

export type ProblemaDaPagina =
  /** Falta o que a página tem para dizer: tudo, os itens da lista ou os de uma das colunas. */
  | { tipo: 'vazia'; falta: 'texto' | 'itens' | 'colunas' }
  | { tipo: 'semImagem' }
  /** O texto não coube nem no menor tamanho: sai com reticências nestes formatos. */
  | { tipo: 'cortado'; campo: CampoEscrito; formatos: FormatoDaArte[] }
  /** Letras que a fonte escolhida não escreve (emoji): sairiam em branco. */
  | { tipo: 'letra'; campo: CampoEscrito; letras: string };

const CAMPOS_ESCRITOS: readonly CampoEscrito[] = ['titulo', 'texto', 'itens', 'colunas', 'autor'];

export function problemasDaPagina(d: DocumentoDoPost, p: PaginaDoPost, marca: { nome: string; temLogo: boolean }): ProblemaDaPagina[] {
  const problemas: ProblemaDaPagina[] = [];
  if (p.fundo === 'IMAGEM' && !p.imagemId) problemas.push({ tipo: 'semImagem' });
  const campos = CAMPOS_DO_TIPO[p.tipo];
  if (campos.includes('itens')) {
    if (!preenchidos(p.itens).length) problemas.push({ tipo: 'vazia', falta: 'itens' });
  } else if (campos.includes('colunas')) {
    if (colunasDaPagina(p).some((c) => !preenchidos(c.itens).length)) problemas.push({ tipo: 'vazia', falta: 'colunas' });
  } else if (!escritoNaPagina(p) && p.fundo !== 'IMAGEM') problemas.push({ tipo: 'vazia', falta: 'texto' });
  const cortados = new Map<CampoEscrito, Set<FormatoDaArte>>();
  const semLetra = new Map<CampoEscrito, Set<string>>();
  for (const formato of FORMATOS_DA_ARTE) {
    for (const { campo, elemento } of montar(d, p, formato, marca).textos) {
      if (ajustar(elemento).cortado) cortados.set(campo, (cortados.get(campo) ?? new Set()).add(formato));
      for (const letra of limparTexto(elemento.texto)) {
        if (!escreveNaFonte(letra, elemento.fonte)) semLetra.set(campo, (semLetra.get(campo) ?? new Set()).add(letra));
      }
    }
  }
  for (const campo of CAMPOS_ESCRITOS) {
    const formatos = cortados.get(campo);
    if (formatos) problemas.push({ tipo: 'cortado', campo, formatos: [...formatos] });
    const letras = [...(semLetra.get(campo) ?? [])].join(' ').trim();
    if (letras) problemas.push({ tipo: 'letra', campo, letras });
  }
  return problemas;
}

const lista = (itens: readonly string[]) => (itens.length < 2 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`);
const NOME_DO_CAMPO: Record<CampoEscrito, string> = {
  titulo: 'O título', texto: 'O texto', itens: 'Um item da lista', colunas: 'Um texto das colunas', autor: 'O nome ou o @',
};

const FALTA = {
  texto: 'Página sem título e sem texto.', itens: 'A lista está vazia. Escreva pelo menos um item.', colunas: 'Escreva pelo menos um item em cada coluna.',
} as const;

export function textoDoProblema(p: ProblemaDaPagina): string {
  switch (p.tipo) {
    case 'vazia': return FALTA[p.falta];
    case 'semImagem': return 'Escolha a imagem ou troque o fundo. Sem ela, sai a cor de fundo.';
    case 'cortado': return `${NOME_DO_CAMPO[p.campo]} não coube e sai cortado em ${lista(p.formatos.map((f) => NOMES_DO_FORMATO[f]))}. Encurte ou divida em duas páginas.`;
    case 'letra': return `${NOME_DO_CAMPO[p.campo]} tem caractere que a letra não escreve: ${p.letras}. Apague ou troque a letra.`;
  }
}

/** Só o fundo liso e o painel da imagem dependem das cores escolhidas: no destaque o texto é sempre branco ou preto, o que contrastar. */
export const contrasteDoPost = (c: CoresDoPost): number => contraste(c.fundo, c.texto);
export const contrasteBaixo = (c: CoresDoPost): boolean => contrasteDoPost(c) < CONTRASTE_MINIMO;
export const comContrasteCorrigido = (c: CoresDoPost): CoresDoPost => ({ ...c, texto: textoSobre(c.fundo) });

// ---- Salvar ----

/** Como a API: item em branco sai. */
const aparados = (itens: readonly string[]) => itens.map((i) => i.trim()).filter(Boolean);

/** O que vai para a API; campo vazio vira nulo. Também é a base da comparação "alterado". */
export const dadosDoPost = (p: DadosDoPost): DadosDoPost => ({
  titulo: p.titulo.trim(),
  objetivo: p.objetivo?.trim() || null,
  publico: p.publico?.trim() || null,
  legenda: p.legenda?.trim() || null,
  documento: {
    ...p.documento,
    autor: { nome: p.documento.autor.nome.trim(), arroba: p.documento.autor.arroba.trim().replace(/^@/, ''), imagemId: p.documento.autor.imagemId },
    hashtags: p.documento.hashtags.map((h) => h.trim().replace(/^#/, '')).filter(Boolean),
    // Campo a campo, na ordem de `novaPagina`: o que é só da tela não vai junto.
    paginas: p.documento.paginas.map((x) => ({
      tipo: x.tipo, titulo: x.titulo.trim(), texto: x.texto.trim(), itens: aparados(x.itens),
      colunas: x.colunas.map((c) => ({ titulo: c.titulo.trim(), itens: aparados(c.itens) })), textoAlternativo: x.textoAlternativo.trim(),
      fundo: x.fundo, imagemId: x.fundo === 'IMAGEM' ? x.imagemId : null, foco: x.foco, posicao: x.posicao,
      // De onde saiu texto de aluno: perder isto desliga a conferência da autorização na API.
      ...(x.origens?.length ? { origens: x.origens } : {}),
    })),
  },
});
export const postAlterado = (rascunho: DadosDoPost, salvo: DadosDoPost): boolean =>
  JSON.stringify(dadosDoPost(rascunho)) !== JSON.stringify(dadosDoPost(rascunhoDe(salvo)));

/** Cada página em ordem fixa de chaves: a comparação acima é por texto. */
export const rascunhoDe = (p: DadosDoPost): DadosDoPost => ({
  titulo: p.titulo, objetivo: p.objetivo, publico: p.publico, legenda: p.legenda,
  documento: {
    estilo: p.documento.estilo, formato: p.documento.formato, fonte: p.documento.fonte,
    cores: { fundo: p.documento.cores.fundo, texto: p.documento.cores.texto, destaque: p.documento.cores.destaque },
    comMarca: p.documento.comMarca, tamanhoDaMarca: p.documento.tamanhoDaMarca,
    autor: { nome: p.documento.autor.nome, arroba: p.documento.autor.arroba, imagemId: p.documento.autor.imagemId },
    hashtags: p.documento.hashtags,
    paginas: p.documento.paginas.map((x) => novaPagina({ ...x, colunas: x.colunas.map((c) => ({ titulo: c.titulo, itens: c.itens })) })),
  },
});

export const contagemDePaginas = (n: number): string => (n === 1 ? '1 página' : `${n} páginas`);
/** `nome-do-post-feed.zip`; uma imagem só sai em `.jpg`. */
export function nomeDoArquivo(titulo: string, formato: FormatoDaArte | null, paginas: number): string {
  const base = titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'post';
  return `${base}${formato ? `-${formato.toLowerCase()}` : ''}.${formato && paginas === 1 ? 'jpg' : 'zip'}`;
}

/** "Gasta 1 crédito" ou "Gasta de 2 a 5 créditos" (o "Ensinar com os seus posts"). */
export function textoDoConsumo(c: { minimo: number; maximo: number }): string {
  if (c.maximo <= c.minimo) return c.minimo === 1 ? 'Gasta 1 crédito' : `Gasta ${c.minimo} créditos`;
  return `Gasta de ${c.minimo} a ${c.maximo} créditos`;
}

/** "Previsto: de 22 a 79 créditos" (ou "Previsto: 1 crédito") e, embaixo, quanto a consultoria tem. */
export function textosDoConsumo(c: { minimo: number; maximo: number; disponivel: number }): { previsto: string; saldo: string } {
  const quanto = c.maximo > c.minimo ? `de ${inteiroComMilhar(c.minimo)} a ${inteiroComMilhar(c.maximo)} créditos` : c.minimo === 1 ? '1 crédito' : `${inteiroComMilhar(c.minimo)} créditos`;
  return { previsto: `Previsto: ${quanto}`, saldo: `Você tem ${inteiroComMilhar(c.disponivel)}. Só cobra o que usar` };
}
