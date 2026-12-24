import type { CoresDoPost, DadosDoPost, DocumentoDoPost, PaginaDoPost, TextoGerado } from '../api/posts';
import type { Marca } from '../api/tipos';
import { contraste, textoSobre } from '../tema/tokens';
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

// ---- Arte: a mesma conta de `ArteDoPost` na API (`paridade-post/casos.json` trava as duas) ----

const MARGEM = 80;
/** O Instagram cobre o topo e o pé do Stories com os botões dele. */
const MARGEM_DO_STORIES = 250;
const PAINEL_X = 60;
const RECUO = 40;
const TEXTO_X = PAINEL_X + RECUO;
const TEXTO_LARGURA = LARGURA_DA_ARTE - 2 * TEXTO_X;
const RAIO_DO_PAINEL = 24;
const BARRA_LARGURA = 120;
const BARRA_ALTURA = 12;
const ESPACO = 36;
const MARCA_X = 240;
const MARCA_ALTURA = 128;
const MARCA_RECUO = 16;
const TITULO = { maximo: 112, minimo: 52, linhas: 6 };
const TEXTO = { maximo: 52, minimo: 36, linhas: 16 };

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

/** Sobre a imagem o texto vai num painel da cor de fundo: o contraste é o das cores escolhidas, qualquer que seja a foto. */
export function arteDoPost(d: DocumentoDoPost, p: PaginaDoPost, formato: FormatoDaArte, marca: { nome: string; temLogo: boolean }): Arte {
  const altura = ALTURAS[formato];
  const comImagem = p.fundo === 'IMAGEM' && p.imagemId !== null;
  const destaque = p.fundo === 'DESTAQUE';
  const fundo = destaque ? d.cores.destaque : d.cores.fundo;
  const cor = destaque ? textoSobre(d.cores.destaque) : d.cores.texto;
  const margem = formato === 'STORIES' ? MARGEM_DO_STORIES : MARGEM;
  let fim = altura - margem;
  const elementos: ElementoDaArte[] = [];
  const pronta = (): Arte => ({ largura: LARGURA_DA_ARTE, altura, fundo, elementos });
  const linhaDeTitulo = (texto: string, y: number, h: number): TextoDaArte =>
    ({ tipo: 'texto', lugar: { x: TEXTO_X, y, largura: TEXTO_LARGURA, altura: h }, texto, fonte: d.fonte, cor, ...TITULO });
  const linhaDeTexto = (texto: string, y: number, h: number): TextoDaArte =>
    ({ tipo: 'texto', lugar: { x: TEXTO_X, y, largura: TEXTO_LARGURA, altura: h }, texto, fonte: 'TEXTO', cor, ...TEXTO });

  if (comImagem) elementos.push({ tipo: 'foto', lugar: { x: 0, y: 0, largura: LARGURA_DA_ARTE, altura }, raio: 0, indice: 0 });
  if (d.comMarca) {
    const y = fim - MARCA_ALTURA;
    if (comImagem) elementos.push({ tipo: 'forma', lugar: { x: MARCA_X, y, largura: LARGURA_DA_ARTE - 2 * MARCA_X, altura: MARCA_ALTURA }, cor: fundo, raio: RAIO_DO_PAINEL });
    const lugar = { x: MARCA_X + RECUO, y: y + MARCA_RECUO, largura: LARGURA_DA_ARTE - 2 * (MARCA_X + RECUO), altura: MARCA_ALTURA - 2 * MARCA_RECUO };
    elementos.push(marca.temLogo ? { tipo: 'logo', lugar } : { tipo: 'texto', lugar, texto: marca.nome, fonte: d.fonte, cor, maximo: 48, minimo: 24, linhas: 1 });
    fim = y - ESPACO;
  }
  const recuo = comImagem ? RECUO : 0;
  const area = fim - margem;
  // Sobre a imagem o texto não toma a página inteira: a foto precisa aparecer.
  const cabe = (comImagem ? Math.floor((area * 7) / 10) : area) - 2 * recuo;
  const titulo = limparTexto(p.titulo);
  const texto = limparTexto(p.texto);
  if (!titulo && !texto) return pronta();
  const barra = titulo ? BARRA_ALTURA + ESPACO : 0;
  const alturaDoTitulo = titulo ? alturaDoTexto(linhaDeTitulo(titulo, 0, texto ? Math.floor((cabe - barra) / 2) : cabe - barra)) : 0;
  const entre = titulo && texto ? ESPACO : 0;
  const alturaDoCorpo = texto ? alturaDoTexto(linhaDeTexto(texto, 0, cabe - barra - alturaDoTitulo - entre)) : 0;
  const bloco = barra + alturaDoTitulo + entre + alturaDoCorpo + 2 * recuo;
  const topo = margem + (p.posicao === 'TOPO' ? 0 : p.posicao === 'BASE' ? area - bloco : Math.floor((area - bloco) / 2));
  if (comImagem) elementos.push({ tipo: 'forma', lugar: { x: PAINEL_X, y: topo, largura: LARGURA_DA_ARTE - 2 * PAINEL_X, altura: bloco }, cor: fundo, raio: RAIO_DO_PAINEL });
  const y = topo + recuo;
  if (titulo) {
    elementos.push({ tipo: 'forma', lugar: { x: (LARGURA_DA_ARTE - BARRA_LARGURA) / 2, y, largura: BARRA_LARGURA, altura: BARRA_ALTURA }, cor: destaque ? cor : d.cores.destaque, raio: BARRA_ALTURA / 2 });
    elementos.push(linhaDeTitulo(titulo, y + barra, alturaDoTitulo));
  }
  if (texto) elementos.push(linhaDeTexto(texto, y + barra + alturaDoTitulo + entre, alturaDoCorpo));
  return pronta();
}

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
  for (const formato of FORMATOS_DA_ARTE) {
    for (const e of arteDoPost(d, p, formato, marca).elementos) {
      if (e.tipo !== 'texto' || e.linhas === 1 || !ajustar(e).cortado) continue;
      cortados[e.linhas === TITULO.linhas ? 'titulo' : 'texto'].push(formato);
    }
  }
  for (const campo of ['titulo', 'texto'] as const) {
    if (cortados[campo].length) problemas.push({ tipo: 'cortado', campo, formatos: cortados[campo] });
    const fonte = campo === 'titulo' ? d.fonte : 'TEXTO';
    const letras = [...new Set(campo === 'titulo' ? titulo : texto)].filter((l) => !escreveNaFonte(l, fonte)).join(' ').trim();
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
