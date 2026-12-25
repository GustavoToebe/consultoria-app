import type { ColunaDaPagina, CoresDoPost, DadosDoPost, DocumentoDoPost, EstiloDoPost, PaginaDoPost, TamanhoDaMarca, TextoGerado, TipoDePagina } from '../api/posts';
import type { Marca } from '../api/tipos';
import { contraste, textoSobre } from '../tema/tokens';
import desenhos from './desenhoDoPost.json';
import { ajustarTexto, ALTURAS, escreveNaFonte, FORMATOS_DA_ARTE, LARGURA_DA_ARTE, limparTexto, type Arte, type ElementoDaArte, type FonteDaArte, type FormatoDaArte, type TextoDaArte } from './arte';

/** Regras do editor de posts (sem tela). Os tetos são os de `ValidacaoDoPost` na API. */
export const PAGINAS_MAXIMAS = 10;
export const LIMITES_DO_POST = {
  titulo: 100, curto: 200, legenda: 2200, tituloDaPagina: 120, textoDaPagina: 500, textoAlternativo: 500, ideia: 500,
  itensDaLista: 6, itemDaLista: 80, itensDaColuna: 4, itemDaColuna: 60, tituloDaColuna: 30, hashtags: 5, hashtag: 50, nomeDoAutor: 40, arroba: 30,
} as const;
export const LIMITES_DA_IMAGEM_DO_POST = { lados: [1920, 1600, 1280, 1080], bytesMaximo: 700_000 } as const;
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
  { valor: 'ARREDONDADA', rotulo: 'Arredondada' },
  { valor: 'FUTURISTA', rotulo: 'Futurista' },
  { valor: 'QUADRINHOS', rotulo: 'Quadrinhos' },
  { valor: 'MILITAR', rotulo: 'Militar' },
  { valor: 'METAL', rotulo: 'Metal' },
  { valor: 'GOTICA', rotulo: 'Gótica' },
  { valor: 'PINCEL', rotulo: 'Pincel' },
];

export type MarcaDoPost = Pick<Marca, 'nome' | 'corPrimaria' | 'fonteTitulo' | 'logoUrl' | 'logoEscuraUrl'>;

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

/** Rascunho novo, com a marca da consultoria. */
export function novoPost(marca: MarcaDoPost, base: { titulo: string; objetivo?: string; publico?: string; legenda?: string; paginas?: Partial<PaginaDoPost>[] }): DadosDoPost {
  return {
    titulo: base.titulo,
    objetivo: base.objetivo ?? null,
    publico: base.publico ?? null,
    legenda: base.legenda ?? null,
    documento: {
      estilo: 'MINIMALISTA',
      formato: 'FEED',
      fonte: marca.fonteTitulo,
      cores: paletasDoPost(marca.corPrimaria)[0].cores,
      comMarca: true,
      tamanhoDaMarca: 'MEDIA',
      autor: { nome: '', arroba: '', imagemId: null },
      hashtags: [],
      paginas: (base.paginas ?? [{}]).map(novaPagina),
    },
  };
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

/**
 * Troca os textos e guarda a aparência das páginas que já existem; a página a mais copia o fundo liso padrão. Lista e colunas não
 * desenham o texto corrido: a página que recebe o texto da IA vira página de texto.
 */
export const comTextoGerado = (d: DocumentoDoPost, texto: TextoGerado): DocumentoDoPost => ({
  ...d,
  paginas: texto.paginas.map((p, i) => {
    const antes = d.paginas[i] ?? novaPagina();
    return { ...antes, ...p, tipo: CAMPOS_DO_TIPO[antes.tipo].includes('texto') ? antes.tipo : 'TEXTO' };
  }),
});

/** O que cada tipo de página desenha. */
export const CAMPOS_DO_TIPO: Record<TipoDePagina, readonly ('titulo' | 'texto' | 'itens' | 'colunas')[]> = {
  CAPA: ['titulo', 'texto'],
  TEXTO: ['titulo', 'texto'],
  LISTA: ['titulo', 'itens'],
  MITO_REALIDADE: ['titulo', 'colunas'],
  COMPARACAO: ['titulo', 'colunas'],
  FRASE: ['titulo', 'texto'],
  CHAMADA_FINAL: ['titulo', 'texto'],
};

const preenchidos = (itens: readonly string[]) => itens.map(limparTexto).filter(Boolean);
const textosDaColuna = (c: ColunaDaPagina) => [limparTexto(c.titulo), ...preenchidos(c.itens)].filter(Boolean);

/** Tudo o que a pessoa escreveu e o tipo da página desenha, na ordem. */
export function escritoNaPagina(p: PaginaDoPost): string {
  return CAMPOS_DO_TIPO[p.tipo].flatMap((campo) => (campo === 'itens' ? preenchidos(p.itens)
    : campo === 'colunas' ? p.colunas.flatMap(textosDaColuna) : [limparTexto(p[campo])])).filter(Boolean).join('. ');
}

// ---- Arte: o mesmo interpretador de `ArteDoPost` na API (`paridade-post/casos.json` trava os dois) ----

/** Índices das fotos na arte: a imagem de fundo da página e a de quem assina o "Post de texto". */
export const FOTO_DA_PAGINA = 0;
export const FOTO_DO_AUTOR = 1;

type Campo = 'titulo' | 'texto';
/** O campo que um texto da arte escreve, para o aviso de "não coube". */
type CampoEscrito = Campo | 'itens' | 'colunas' | 'autor';
type Papel = 'fundo' | 'texto' | 'enfeite';
type Cores = Record<Papel, keyof CoresDoPost | 'sobreDestaque'>;
type Fonte = FonteDaArte | 'POST';
type Alinhar = TextoDaArte['alinhar'];
interface Letra { fonte: Fonte; cor: Papel; maximo: number; minimo: number; linhas: number; alinhar?: Alinhar }
type Itens = Letra & { x: number; largura: number; vao: number; marcador?: number };
type BlocoDeAutor = { tipo: 'autor'; x: number; largura: number; altura: number; vao: number; nome: Letra; arroba: Letra };
type Bloco =
  | { tipo: 'forma'; se?: Campo; x: number; largura: number; altura: number; raio: number; cor: Papel }
  | (Letra & { tipo: 'texto'; campo: Campo; x: number; largura: number })
  | (Itens & { tipo: 'lista' })
  | (Itens & { tipo: 'colunas'; entre: number; titulo: Letra; rotulos?: string[] })
  | BlocoDeAutor;
interface Medidas { x: number; largura: number; altura: number; recuoX: number; recuoY: number; nome: Omit<Letra, 'linhas'> }
/** Cada chave está explicada em `scripts/arte/gerar-desenho-do-post.mjs`. */
interface Desenho {
  margem: number;
  cores: Cores;
  noDestaque: Cores;
  marca: (Medidas & { espaco: number; raio: number; tamanhos?: Partial<Record<TamanhoDaMarca, Medidas>> }) | null;
  painel: { x: number; largura: number; recuo: number; raio: number; alturaMaxima: number };
  espaco: number;
  autor?: BlocoDeAutor | null;
  pilha: Bloco[];
}
type Camada = Partial<Desenho> & { formatos?: Partial<Record<FormatoDaArte, Partial<Desenho>>> };
const RAIZ = desenhos as unknown as Partial<Record<EstiloDoPost, Partial<Record<'*' | TipoDePagina, Camada>>>>;

function desenhoDe(estilo: EstiloDoPost, tipo: TipoDePagina, formato: FormatoDaArte): Desenho {
  const estilos: EstiloDoPost[] = estilo === 'MINIMALISTA' ? [estilo] : ['MINIMALISTA', estilo];
  const { formatos, ...base } = Object.assign({}, ...estilos.flatMap((e) => [RAIZ[e]?.['*'], RAIZ[e]?.[tipo]])) as Camada;
  return { ...base, ...formatos?.[formato] } as Desenho;
}

/** O editor confere todas as páginas nos três formatos a cada tecla; só a página que mudou refaz a conta. */
const ajustes = new Map<string, ReturnType<typeof ajustarTexto>>();
function ajustar(t: TextoDaArte): ReturnType<typeof ajustarTexto> {
  const chave = [t.fonte, t.maximo, t.minimo, t.linhas, t.lugar.y, t.lugar.largura, t.lugar.altura, t.texto].join('|');
  let pronto = ajustes.get(chave);
  if (!pronto) {
    if (ajustes.size > 1000) ajustes.clear();
    pronto = ajustarTexto(t);
    ajustes.set(chave, pronto);
  }
  return pronto;
}

/** Altura das linhas depois do ajuste, para cima: com ela, o mesmo ajuste dá o mesmo tamanho. */
function alturaDoTexto(r: ReturnType<typeof ajustarTexto>): number {
  return Math.floor((r.linhas.length * r.tamanho * 115 + 99) / 100);
}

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

/** A arte e qual elemento escreve cada campo. Sobre a imagem o texto vai num painel da cor de fundo: o contraste é o das cores escolhidas. */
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
  let fim = altura - margem;
  const elementos: ElementoDaArte[] = [];
  const textos: Parte['textos'] = [];
  const pronta = () => ({ arte: { largura: LARGURA_DA_ARTE, altura, fundo, elementos }, textos });

  const elemento = (l: Letra, escrito: string, x: number, y: number, largura: number, h: number): TextoDaArte => ({
    tipo: 'texto', lugar: { x, y, largura, altura: h }, texto: escrito, fonte: fonte(l.fonte), cor: cor(l.cor),
    maximo: l.maximo, minimo: l.minimo, linhas: l.linhas, ...(l.alinhar ? { alinhar: l.alinhar } : {}),
  });
  const por = (em: Parte, campo: CampoEscrito, t: TextoDaArte) => {
    em.elementos.push(t);
    em.textos.push({ campo, elemento: t });
  };
  /** Um texto no alto do bloco; devolve a altura que ele tomou. */
  const texto = (em: Parte, campo: CampoEscrito, l: Letra, escrito: string, x: number, largura: number, disponivel: number): number => {
    const h = alturaDoTexto(ajustar(elemento(l, escrito, x, 0, largura, disponivel)));
    por(em, campo, elemento(l, escrito, x, 0, largura, h));
    return h;
  };

  const cabem = (b: Itens, listas: string[][], largura: number, disponivel: number, tamanho: number): boolean => listas.every((itens) => {
    let soma = (itens.length - 1) * b.vao;
    for (const item of itens) {
      const r = ajustar(elemento({ ...b, maximo: tamanho, minimo: tamanho }, item, 0, 0, largura, disponivel));
      if (r.cortado) return false;
      soma += alturaDoTexto(r);
    }
    return soma <= disponivel;
  });

  /**
   * Uma ou duas listas lado a lado, todos os itens no mesmo tamanho: o maior em que a mais alta cabe. Nem no menor: cada item
   * fica com a sua parte da altura e o que passar vira reticências (o app avisa). Devolve a altura da mais alta.
   */
  const empilhar = (em: Parte, campo: CampoEscrito, b: Itens, listas: string[][], x: number, largura: number, entre: number, disponivel: number): number => {
    const marcador = b.marcador ?? 0;
    const ateOTexto = 2 * marcador;
    let tamanho = b.maximo;
    while (tamanho > b.minimo && !cabem(b, listas, largura - ateOTexto, disponivel, tamanho)) tamanho -= 2;
    tamanho = Math.max(tamanho, b.minimo);
    const cabe = cabem(b, listas, largura - ateOTexto, disponivel, tamanho);
    let maior = 0;
    listas.forEach((itens, c) => {
      const doX = x + c * (largura + entre);
      let y = 0;
      for (const item of itens) {
        const parte = cabe ? disponivel : Math.trunc((disponivel - (itens.length - 1) * b.vao) / itens.length);
        if (marcador > 0) {
          // No meio da primeira linha.
          const doMarcador = y + Math.floor((tamanho * 115 - marcador * 100) / 200);
          em.elementos.push({ tipo: 'forma', lugar: { x: doX, y: doMarcador, largura: marcador, altura: marcador }, cor: cor('enfeite'), raio: Math.floor(marcador / 2) });
        }
        const um = vazia();
        const h = texto(um, campo, { ...b, maximo: tamanho, minimo: tamanho }, item, doX + ateOTexto, largura - ateOTexto, parte);
        juntar(em, um, y);
        y += h + b.vao;
      }
      maior = Math.max(maior, y - b.vao);
    });
    return maior;
  };

  /** Os cabeçalhos na mesma linha e, embaixo, os itens das duas colunas começando juntos. */
  const colunas = (em: Parte, b: Extract<Bloco, { tipo: 'colunas' }>, disponivel: number): number => {
    const largura = Math.floor((b.largura - b.entre) / 2);
    let cabecalho = 0;
    const listas = p.colunas.map((c, i) => {
      const titulo = limparTexto(c.titulo) || b.rotulos?.[i] || '';
      if (titulo) cabecalho = Math.max(cabecalho, texto(em, 'colunas', b.titulo, titulo, b.x + i * (largura + b.entre), largura, Math.trunc(disponivel / 3)));
      return preenchidos(c.itens);
    });
    if (listas.every((itens) => !itens.length)) return cabecalho;
    const inicio = cabecalho === 0 ? 0 : cabecalho + b.vao;
    const dosItens = vazia();
    const h = empilhar(dosItens, 'colunas', b, listas, b.x, largura, b.entre, disponivel - inicio);
    juntar(em, dosItens, inicio);
    return inicio + h;
  };

  /** Foto ou logo num círculo, com o nome e o @ ao lado. */
  const autor = (em: Parte, b: BlocoDeAutor): number => {
    const avatar = { x: b.x, y: 0, largura: b.altura, altura: b.altura };
    const comFoto = d.autor.imagemId !== null;
    if (comFoto) em.elementos.push({ tipo: 'foto', lugar: avatar, raio: Math.floor(b.altura / 2), indice: FOTO_DO_AUTOR });
    else if (comLogo) em.elementos.push({ tipo: 'logo', lugar: avatar });
    const recuo = comFoto || comLogo ? b.altura + b.vao : 0;
    const nome = limparTexto(d.autor.nome);
    const arroba = limparTexto(d.autor.arroba);
    const doNome = arroba ? Math.floor((b.altura * 3) / 5) : b.altura;
    por(em, 'autor', elemento({ ...b.nome, linhas: 1 }, nome || marca.nome, b.x + recuo, 0, b.largura - recuo, doNome));
    if (arroba) por(em, 'autor', elemento({ ...b.arroba, linhas: 1 }, `@${arroba}`, b.x + recuo, doNome, b.largura - recuo, b.altura - doNome));
    return b.altura;
  };

  if (comImagem) elementos.push({ tipo: 'foto', lugar: { x: 0, y: 0, largura: LARGURA_DA_ARTE, altura }, raio: 0, indice: FOTO_DA_PAGINA });
  if (d.comMarca && desenho.marca) {
    const { espaco, raio, tamanhos, ...basica } = desenho.marca;
    const m = tamanhos?.[d.tamanhoDaMarca] ?? basica;
    const y = fim - m.altura;
    if (comImagem) elementos.push({ tipo: 'forma', lugar: { x: m.x, y, largura: m.largura, altura: m.altura }, cor: fundo, raio });
    const lugar = { x: m.x + m.recuoX, y: y + m.recuoY, largura: m.largura - 2 * m.recuoX, altura: m.altura - 2 * m.recuoY };
    elementos.push(comLogo ? { tipo: 'logo', lugar }
      : elemento({ ...m.nome, linhas: 1 }, marca.nome, lugar.x, lugar.y, lugar.largura, lugar.altura));
    fim = y - espaco;
  }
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
  if (!blocos.length) return pronta();
  const alturaFixa = (b: Bloco): number => (b.tipo === 'forma' || b.tipo === 'autor' ? b.altura : 0);
  const recuo = comImagem ? desenho.painel.recuo : 0;
  const area = fim - margem;
  // Sobre a imagem o texto não toma a página inteira: a foto precisa aparecer.
  const cabe = (comImagem ? Math.trunc((area * desenho.painel.alturaMaxima) / 100) : area) - 2 * recuo;
  let usado = blocos.reduce((soma, b) => soma + alturaFixa(b), 0);
  let faltam = blocos.filter((b) => b.tipo !== 'forma' && b.tipo !== 'autor').length;
  const partes = blocos.map((b, i) => {
    const parte = vazia();
    if (b.tipo === 'forma') {
      parte.elementos.push({ tipo: 'forma', lugar: { x: b.x, y: 0, largura: b.largura, altura: b.altura }, cor: cor(b.cor), raio: b.raio });
      return { ...parte, altura: b.altura };
    }
    if (b.tipo === 'autor') return { ...parte, altura: autor(parte, b) };
    // Cada texto toma no máximo a sua parte do que ainda sobra.
    const disponivel = Math.trunc((cabe - usado - i * desenho.espaco) / faltam--);
    const h = b.tipo === 'texto' ? texto(parte, b.campo, b, campos[b.campo], b.x, b.largura, disponivel)
      : b.tipo === 'lista' ? empilhar(parte, 'itens', b, [preenchidos(p.itens)], b.x, b.largura, 0, disponivel)
        : colunas(parte, b, disponivel);
    usado += h;
    return { ...parte, altura: h };
  });
  const bloco = partes.reduce((soma, parte) => soma + parte.altura, 0) + (partes.length - 1) * desenho.espaco + 2 * recuo;
  const topo = margem + (p.posicao === 'TOPO' ? 0 : p.posicao === 'BASE' ? area - bloco : Math.trunc((area - bloco) / 2));
  if (comImagem) elementos.push({ tipo: 'forma', lugar: { x: desenho.painel.x, y: topo, largura: desenho.painel.largura, altura: bloco }, cor: fundo, raio: desenho.painel.raio });
  let y = topo + recuo;
  const tudo: Parte = { elementos, textos };
  for (const parte of partes) {
    juntar(tudo, parte, y);
    y += parte.altura + desenho.espaco;
  }
  return pronta();
}

function corDaPagina(d: DocumentoDoPost, p: PaginaDoPost, desenho: Desenho): (papel: Papel) => string {
  const papeis = p.fundo === 'DESTAQUE' ? desenho.noDestaque : desenho.cores;
  const doPost = { ...d.cores, sobreDestaque: textoSobre(d.cores.destaque) };
  return (papel) => doPost[papeis[papel]];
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
  | { tipo: 'vazia' }
  | { tipo: 'semImagem' }
  /** O texto não coube nem no menor tamanho: sai com reticências nestes formatos. */
  | { tipo: 'cortado'; campo: CampoEscrito; formatos: FormatoDaArte[] }
  /** Letras que a fonte escolhida não escreve (emoji): sairiam em branco. */
  | { tipo: 'letra'; campo: CampoEscrito; letras: string };

const CAMPOS_ESCRITOS: readonly CampoEscrito[] = ['titulo', 'texto', 'itens', 'colunas', 'autor'];

export function problemasDaPagina(d: DocumentoDoPost, p: PaginaDoPost, marca: { nome: string; temLogo: boolean }): ProblemaDaPagina[] {
  const problemas: ProblemaDaPagina[] = [];
  if (p.fundo === 'IMAGEM' && !p.imagemId) problemas.push({ tipo: 'semImagem' });
  else if (!escritoNaPagina(p) && p.fundo !== 'IMAGEM') problemas.push({ tipo: 'vazia' });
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

export function textoDoProblema(p: ProblemaDaPagina): string {
  switch (p.tipo) {
    case 'vazia': return 'Página sem título e sem texto.';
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

/** "Gasta de 1 a 2 créditos"; com a faixa de um valor só, "Gasta 1 crédito". */
export function textoDoConsumo(c: { minimo: number; maximo: number }): string {
  if (c.maximo <= c.minimo) return c.minimo === 1 ? 'Gasta 1 crédito' : `Gasta ${c.minimo} créditos`;
  return `Gasta de ${c.minimo} a ${c.maximo} créditos`;
}
