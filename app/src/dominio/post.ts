import type { CoresDoPost, DadosDoPost, DocumentoDoPost, PaginaDoPost, TextoGerado } from '../api/posts';
import type { Marca } from '../api/tipos';
import { contraste, textoSobre } from '../tema/tokens';
import desenhos from './desenhoDoPost.json';
import { ajustarTexto, ALTURAS, escreveNaFonte, FORMATOS_DA_ARTE, LARGURA_DA_ARTE, limparTexto, type Arte, type ElementoDaArte, type FonteDaArte, type FormatoDaArte, type TextoDaArte } from './arte';

/** Regras do editor de posts (sem tela). Os tetos são os de `ValidacaoDoPost` na API. */
export const PAGINAS_MAXIMAS = 10;
export const LIMITES_DO_POST = { titulo: 100, curto: 200, legenda: 2200, tituloDaPagina: 120, textoDaPagina: 500, textoAlternativo: 500, ideia: 500 } as const;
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

export type MarcaDoPost = Pick<Marca, 'nome' | 'corPrimaria' | 'fonteTitulo' | 'logoUrl'>;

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
  ({ titulo: '', texto: '', textoAlternativo: '', fundo: 'LISO', imagemId: null, foco: 'CENTRO', posicao: 'MEIO', ...mudanca });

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
      formato: 'FEED',
      fonte: marca.fonteTitulo,
      cores: paletasDoPost(marca.corPrimaria)[0].cores,
      comMarca: true,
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

/** Troca os textos e guarda a aparência das páginas que já existem; a página a mais copia o fundo liso padrão. */
export const comTextoGerado = (d: DocumentoDoPost, texto: TextoGerado): DocumentoDoPost =>
  ({ ...d, paginas: texto.paginas.map((p, i) => ({ ...(d.paginas[i] ?? novaPagina()), ...p })) });

// ---- Arte: o mesmo interpretador de `ArteDoPost` na API (`paridade-post/casos.json` trava os dois) ----

type Campo = 'titulo' | 'texto';
type Papel = 'fundo' | 'texto' | 'enfeite';
type Cores = Record<Papel, keyof CoresDoPost | 'sobreDestaque'>;
type Fonte = FonteDaArte | 'POST';
type BlocoDeTexto = { tipo: 'texto'; campo: Campo; x: number; largura: number; fonte: Fonte; cor: Papel; maximo: number; minimo: number; linhas: number };
type Bloco = { tipo: 'forma'; se?: Campo; x: number; largura: number; altura: number; raio: number; cor: Papel } | BlocoDeTexto;
/** Cada chave está explicada em `scripts/arte/gerar-desenho-do-post.mjs`. */
interface Desenho {
  margem: number;
  cores: Cores;
  noDestaque: Cores;
  marca: { x: number; largura: number; altura: number; recuoX: number; recuoY: number; espaco: number; raio: number; nome: { fonte: Fonte; cor: Papel; maximo: number; minimo: number } };
  painel: { x: number; largura: number; recuo: number; raio: number; alturaMaxima: number };
  espaco: number;
  pilha: Bloco[];
}
const { formatos: porFormato, ...base } = desenhos.padrao.texto as unknown as Desenho & { formatos?: Partial<Record<FormatoDaArte, Partial<Desenho>>> };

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
function alturaDoTexto(t: TextoDaArte): number {
  const r = ajustar(t);
  return Math.floor((r.linhas.length * r.tamanho * 115 + 99) / 100);
}

/** A arte e qual elemento escreve cada campo. Sobre a imagem o texto vai num painel da cor de fundo: o contraste é o das cores escolhidas. */
function montar(d: DocumentoDoPost, p: PaginaDoPost, formato: FormatoDaArte, marca: { nome: string; temLogo: boolean }): { arte: Arte; textos: { campo: Campo; elemento: TextoDaArte }[] } {
  const desenho: Desenho = { ...base, ...porFormato?.[formato] };
  const altura = ALTURAS[formato];
  const comImagem = p.fundo === 'IMAGEM' && p.imagemId !== null;
  const papeis = p.fundo === 'DESTAQUE' ? desenho.noDestaque : desenho.cores;
  const doPost = { ...d.cores, sobreDestaque: textoSobre(d.cores.destaque) };
  const cor = (papel: Papel) => doPost[papeis[papel]];
  const fonte = (f: Fonte): FonteDaArte => (f === 'POST' ? d.fonte : f);
  const fundo = cor('fundo');
  const campos: Record<Campo, string> = { titulo: limparTexto(p.titulo), texto: limparTexto(p.texto) };
  const { margem } = desenho;
  let fim = altura - margem;
  const elementos: ElementoDaArte[] = [];
  const textos: { campo: Campo; elemento: TextoDaArte }[] = [];
  const pronta = () => ({ arte: { largura: LARGURA_DA_ARTE, altura, fundo, elementos }, textos });
  const escrito = (b: BlocoDeTexto, y: number, h: number): TextoDaArte =>
    ({ tipo: 'texto', lugar: { x: b.x, y, largura: b.largura, altura: h }, texto: campos[b.campo], fonte: fonte(b.fonte), cor: cor(b.cor), maximo: b.maximo, minimo: b.minimo, linhas: b.linhas });

  if (comImagem) elementos.push({ tipo: 'foto', lugar: { x: 0, y: 0, largura: LARGURA_DA_ARTE, altura }, raio: 0, indice: 0 });
  if (d.comMarca) {
    const m = desenho.marca;
    const y = fim - m.altura;
    if (comImagem) elementos.push({ tipo: 'forma', lugar: { x: m.x, y, largura: m.largura, altura: m.altura }, cor: fundo, raio: m.raio });
    const lugar = { x: m.x + m.recuoX, y: y + m.recuoY, largura: m.largura - 2 * m.recuoX, altura: m.altura - 2 * m.recuoY };
    elementos.push(marca.temLogo ? { tipo: 'logo', lugar }
      : { tipo: 'texto', lugar, texto: marca.nome, fonte: fonte(m.nome.fonte), cor: cor(m.nome.cor), maximo: m.nome.maximo, minimo: m.nome.minimo, linhas: 1 });
    fim = y - m.espaco;
  }
  const blocos = desenho.pilha.filter((b) => {
    const campo = b.tipo === 'texto' ? b.campo : b.se;
    return !campo || campos[campo] !== '';
  });
  if (!blocos.length) return pronta();
  const recuo = comImagem ? desenho.painel.recuo : 0;
  const area = fim - margem;
  // Sobre a imagem o texto não toma a página inteira: a foto precisa aparecer.
  const cabe = (comImagem ? Math.floor((area * desenho.painel.alturaMaxima) / 100) : area) - 2 * recuo;
  let usado = blocos.reduce((soma, b) => soma + (b.tipo === 'forma' ? b.altura : 0), 0);
  let faltam = blocos.filter((b) => b.tipo === 'texto').length;
  const alturas = blocos.map((b, i) => {
    if (b.tipo === 'forma') return b.altura;
    // Cada texto toma no máximo a sua parte do que ainda sobra.
    const h = alturaDoTexto(escrito(b, 0, Math.floor((cabe - usado - i * desenho.espaco) / faltam--)));
    usado += h;
    return h;
  });
  const bloco = alturas.reduce((soma, h) => soma + h, 0) + (alturas.length - 1) * desenho.espaco + 2 * recuo;
  const topo = margem + (p.posicao === 'TOPO' ? 0 : p.posicao === 'BASE' ? area - bloco : Math.floor((area - bloco) / 2));
  if (comImagem) elementos.push({ tipo: 'forma', lugar: { x: desenho.painel.x, y: topo, largura: desenho.painel.largura, altura: bloco }, cor: fundo, raio: desenho.painel.raio });
  let y = topo + recuo;
  blocos.forEach((b, i) => {
    if (b.tipo === 'forma') elementos.push({ tipo: 'forma', lugar: { x: b.x, y, largura: b.largura, altura: b.altura }, cor: cor(b.cor), raio: b.raio });
    else {
      const elemento = escrito(b, y, alturas[i]);
      elementos.push(elemento);
      textos.push({ campo: b.campo, elemento });
    }
    y += alturas[i] + desenho.espaco;
  });
  return pronta();
}

export const arteDoPost = (d: DocumentoDoPost, p: PaginaDoPost, formato: FormatoDaArte, marca: { nome: string; temLogo: boolean }): Arte =>
  montar(d, p, formato, marca).arte;

// ---- O que conferir antes de baixar ----

export type ProblemaDaPagina =
  | { tipo: 'vazia' }
  | { tipo: 'semImagem' }
  /** O texto não coube nem no menor tamanho: sai com reticências nestes formatos. */
  | { tipo: 'cortado'; campo: 'titulo' | 'texto'; formatos: FormatoDaArte[] }
  /** Letras que a fonte escolhida não escreve (emoji): sairiam em branco. */
  | { tipo: 'letra'; campo: 'titulo' | 'texto'; letras: string };

export function problemasDaPagina(d: DocumentoDoPost, p: PaginaDoPost, marca: { nome: string; temLogo: boolean }): ProblemaDaPagina[] {
  const problemas: ProblemaDaPagina[] = [];
  const titulo = limparTexto(p.titulo);
  const texto = limparTexto(p.texto);
  if (p.fundo === 'IMAGEM' && !p.imagemId) problemas.push({ tipo: 'semImagem' });
  else if (!titulo && !texto && p.fundo !== 'IMAGEM') problemas.push({ tipo: 'vazia' });
  const cortados = { titulo: [] as FormatoDaArte[], texto: [] as FormatoDaArte[] };
  const fontes: Partial<Record<Campo, FonteDaArte>> = {};
  for (const formato of FORMATOS_DA_ARTE) {
    for (const { campo, elemento } of montar(d, p, formato, marca).textos) {
      fontes[campo] = elemento.fonte;
      if (ajustar(elemento).cortado) cortados[campo].push(formato);
    }
  }
  for (const campo of ['titulo', 'texto'] as const) {
    if (cortados[campo].length) problemas.push({ tipo: 'cortado', campo, formatos: cortados[campo] });
    const fonte = fontes[campo];
    const letras = fonte ? [...new Set(campo === 'titulo' ? titulo : texto)].filter((l) => !escreveNaFonte(l, fonte)).join(' ').trim() : '';
    if (letras) problemas.push({ tipo: 'letra', campo, letras });
  }
  return problemas;
}

const lista = (itens: readonly string[]) => (itens.length < 2 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`);
const NOME_DO_CAMPO = { titulo: 'O título', texto: 'O texto' } as const;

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

/** O que vai para a API; campo vazio vira nulo. Também é a base da comparação "alterado". */
export const dadosDoPost = (p: DadosDoPost): DadosDoPost => ({
  titulo: p.titulo.trim(),
  objetivo: p.objetivo?.trim() || null,
  publico: p.publico?.trim() || null,
  legenda: p.legenda?.trim() || null,
  documento: {
    ...p.documento,
    // Campo a campo, na ordem de `novaPagina`: o que é só da tela não vai junto.
    paginas: p.documento.paginas.map((x) => ({
      titulo: x.titulo.trim(), texto: x.texto.trim(), textoAlternativo: x.textoAlternativo.trim(),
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
    formato: p.documento.formato, fonte: p.documento.fonte,
    cores: { fundo: p.documento.cores.fundo, texto: p.documento.cores.texto, destaque: p.documento.cores.destaque },
    comMarca: p.documento.comMarca,
    paginas: p.documento.paginas.map((x) => novaPagina(x)),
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
