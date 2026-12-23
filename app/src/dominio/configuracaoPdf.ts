import { colunasPorCelula } from './colunasPorCelula';
import { marcaParaTexto, textoSobre } from '../tema/tokens';

/**
 * Modelos e opções dos PDFs (plano `docs/planos/documentos-pdf-motor.md`, "Nova direção", D14 a D25). Um modelo é só um
 * conjunto COMPLETO de valores das opções, sem código próprio; a consultoria grava o modelo e as sobrescritas (só o que
 * ela mudou). A configuração é dado: nunca HTML nem CSS, e valor desconhecido cai no do modelo. A forma é a mesma que o
 * backend valida do outro lado.
 *
 * Para o CSS (`cssDasOpcoes`): o cabeçalho de tabela preenchido do `CLASSICO` e o leve do `MINIMALISTA` e do `MARCANTE`
 * seguem o `cabecalho.estilo` (FAIXA = preenchido com o destaque; LINHA e CARTAO = leve), porque `tabelas.estilo` só
 * escolhe linhas, listras ou cartões.
 *
 * Dois tipos de grupo (22/12, N2 e N3): os de ESTILO (`GRUPOS_DE_ESTILO`), que o modelo define e trocar de modelo zera; e os
 * de CONTEÚDO (rodapé e um grupo por documento), que têm o mesmo padrão em todo modelo e continuam quando o modelo muda.
 * O espelho é `OpcoesPdf.java`; o par é conferido pelos casos de `api/src/test/resources/paridade-opcoes-pdf`.
 */

const BOOLEANO = 'booleano' as const;

/** Limites dos textos livres (em unidades UTF-16, como o `String.length` dos dois lados). */
export const RODAPE_MAXIMO = 300;
export const TEXTO_LIVRE_MAXIMO = 1000;

/** Ordem e seções escondidas são listas sem repetição do que cada documento tem; os nomes ficam em `secoesDoPdf`. */
const secoes = <const O extends readonly string[], const E extends readonly string[]>(ordem: O, ocultas: E) =>
  ({ ordem: { varias: ordem }, ocultas: { varias: ocultas }, textoLivre: { texto: TEXTO_LIVRE_MAXIMO } });

/** Fonte única das opções: grupo → opção → lista fechada, `BOOLEANO`, `{ varias }` (lista sem repetição) ou `{ texto }` (limite). */
export const ESQUEMA = {
  cores: { destaque: ['MARCA', 'GRAFITE', 'AZUL', 'INDIGO', 'VERDE', 'TURQUESA', 'MAGENTA', 'BRONZE'] },
  texto: { fonte: ['SEM_SERIFA', 'SERIFADA', 'CONDENSADA'], tamanho: ['P', 'M', 'G'] },
  cabecalho: {
    estilo: ['FAIXA', 'LINHA', 'CARTAO'],
    logo: ['ESQUERDA', 'CENTRO'],
    tamanhoLogo: ['P', 'M', 'G'],
    mostrarNome: BOOLEANO,
  },
  tabelas: { estilo: ['LINHAS', 'LISTRADA', 'CARTOES'], densidade: ['COMPACTA', 'NORMAL', 'ESPACOSA'] },
  rodape: { texto: { texto: RODAPE_MAXIMO }, emissao: BOOLEANO, whatsapp: BOOLEANO, redes: BOOLEANO },
  treino: {
    ...secoes(['APRESENTACAO', 'SESSOES', 'GLOSSARIO', 'INSTRUCOES', 'TEXTO'], ['APRESENTACAO', 'GLOSSARIO', 'INSTRUCOES']),
    tabelaDaSemana: BOOLEANO,
    paginaPorSessao: BOOLEANO,
  },
  dieta: {
    ...secoes(
      ['IDENTIFICACAO', 'REFEICOES', 'ORIENTACOES', 'SUPLEMENTOS', 'ERGOGENICOS', 'PESO', 'LISTA', 'TEXTO'],
      ['IDENTIFICACAO', 'ORIENTACOES', 'SUPLEMENTOS', 'ERGOGENICOS', 'PESO'],
    ),
    formaPadrao: ['SIMPLES', 'DETALHADO'],
  },
  mobilidade: secoes(['ORIENTACOES', 'SECOES', 'TEXTO'], ['ORIENTACOES']),
  listaDeCompras: secoes(['LISTA', 'TEXTO'], []),
  cargas: secoes(['RESUMO', 'CARGAS', 'TEXTO'], ['RESUMO']),
  avaliacaoFisica: secoes(['MEDIDAS', 'PESO', 'GRAFICO', 'OBSERVACOES', 'TEXTO'], ['PESO', 'GRAFICO', 'OBSERVACOES']),
} as const;

type Esquema = typeof ESQUEMA;
type ValorDe<E> = E extends readonly (infer V)[] ? V : E extends { varias: readonly (infer V)[] } ? V[] : E extends { texto: number } ? string : boolean;
type Regra = readonly string[] | typeof BOOLEANO | { varias: readonly string[] } | { texto: number };

/** Valores completos de todas as opções (o que o gerador de CSS lê). */
export type ValoresPdf = { -readonly [G in keyof Esquema]: { -readonly [K in keyof Esquema[G]]: ValorDe<Esquema[G][K]> } };
/** Sobrescritas: só o que a consultoria mudou em relação ao modelo (já normalizadas por `normalizar`). */
export type OpcoesPdf = { [G in keyof ValoresPdf]?: Partial<ValoresPdf[G]> };

export type DestaquePdf = ValoresPdf['cores']['destaque'];

/** O que o modelo define; o resto (rodapé e seções) é conteúdo da consultoria e não muda com o modelo. */
const GRUPOS_DE_ESTILO = ['cores', 'texto', 'cabecalho', 'tabelas'] as const;
type EstiloPdf = Pick<ValoresPdf, (typeof GRUPOS_DE_ESTILO)[number]>;

export const MODELOS_PDF = [
  { id: 'CLASSICO', nome: 'Clássico', descricao: 'Faixa da marca no alto e cabeçalhos de tabela preenchidos com a cor de destaque.' },
  { id: 'MINIMALISTA', nome: 'Minimalista', descricao: 'Fundo limpo, divisórias finas na cor de destaque e cabeçalhos de tabela leves.' },
  { id: 'MARCANTE', nome: 'Marcante', descricao: 'Topo destacado na cor da marca e blocos em cartões de borda suave.' },
  { id: 'COMPACTO', nome: 'Compacto', descricao: 'Texto e logo menores e tabelas apertadas: cabe mais por página.' },
  { id: 'ELEGANTE', nome: 'Elegante', descricao: 'Letra serifada, logo centralizada e espaço de sobra nas tabelas.' },
  { id: 'ESPORTIVO', nome: 'Esportivo', descricao: 'Letra condensada, topo em cartão, logo grande e tabelas listradas.' },
] as const;

export type ModeloPdf = (typeof MODELOS_PDF)[number]['id'];

/** Valores de cada modelo. `CLASSICO`, `MINIMALISTA` e `MARCANTE` descrevem o visual de `pdf/cssDosTemas.ts` e `pdf/html.ts`. */
const ESTILOS: Record<ModeloPdf, EstiloPdf> = {
  CLASSICO: {
    cores: { destaque: 'MARCA' },
    texto: { fonte: 'SEM_SERIFA', tamanho: 'M' },
    cabecalho: { estilo: 'FAIXA', logo: 'ESQUERDA', tamanhoLogo: 'M', mostrarNome: true },
    tabelas: { estilo: 'LINHAS', densidade: 'NORMAL' },
  },
  MINIMALISTA: {
    cores: { destaque: 'MARCA' },
    texto: { fonte: 'SEM_SERIFA', tamanho: 'M' },
    cabecalho: { estilo: 'LINHA', logo: 'ESQUERDA', tamanhoLogo: 'M', mostrarNome: true },
    tabelas: { estilo: 'LINHAS', densidade: 'NORMAL' },
  },
  MARCANTE: {
    cores: { destaque: 'MARCA' },
    texto: { fonte: 'SEM_SERIFA', tamanho: 'M' },
    cabecalho: { estilo: 'CARTAO', logo: 'ESQUERDA', tamanhoLogo: 'M', mostrarNome: true },
    tabelas: { estilo: 'CARTOES', densidade: 'NORMAL' },
  },
  COMPACTO: {
    cores: { destaque: 'MARCA' },
    texto: { fonte: 'SEM_SERIFA', tamanho: 'P' },
    cabecalho: { estilo: 'FAIXA', logo: 'ESQUERDA', tamanhoLogo: 'P', mostrarNome: true },
    tabelas: { estilo: 'LINHAS', densidade: 'COMPACTA' },
  },
  ELEGANTE: {
    cores: { destaque: 'MARCA' },
    texto: { fonte: 'SERIFADA', tamanho: 'M' },
    cabecalho: { estilo: 'LINHA', logo: 'CENTRO', tamanhoLogo: 'M', mostrarNome: true },
    tabelas: { estilo: 'LINHAS', densidade: 'ESPACOSA' },
  },
  ESPORTIVO: {
    cores: { destaque: 'MARCA' },
    texto: { fonte: 'CONDENSADA', tamanho: 'M' },
    cabecalho: { estilo: 'CARTAO', logo: 'ESQUERDA', tamanhoLogo: 'G', mostrarNome: true },
    tabelas: { estilo: 'LISTRADA', densidade: 'NORMAL' },
  },
};

const SECOES_DO_PADRAO = { ocultas: [], textoLivre: '' };
/** Rodapé e seções de fábrica: sem rodapé próprio, todas as seções à vista na ordem de sempre (o PDF de antes das opções). */
const CONTEUDO_PADRAO: Omit<ValoresPdf, keyof EstiloPdf> = {
  rodape: { texto: '', emissao: false, whatsapp: false, redes: false },
  treino: { ordem: [...ESQUEMA.treino.ordem.varias], ...SECOES_DO_PADRAO, tabelaDaSemana: true, paginaPorSessao: false },
  dieta: { ordem: [...ESQUEMA.dieta.ordem.varias], ...SECOES_DO_PADRAO, formaPadrao: 'SIMPLES' },
  mobilidade: { ordem: [...ESQUEMA.mobilidade.ordem.varias], ...SECOES_DO_PADRAO },
  listaDeCompras: { ordem: [...ESQUEMA.listaDeCompras.ordem.varias], ...SECOES_DO_PADRAO },
  cargas: { ordem: [...ESQUEMA.cargas.ordem.varias], ...SECOES_DO_PADRAO },
  avaliacaoFisica: { ordem: [...ESQUEMA.avaliacaoFisica.ordem.varias], ...SECOES_DO_PADRAO },
};

/** Valor desconhecido, nulo ou ausente cai em `CLASSICO` (o que a API manda é conferido contra a lista, nunca confiado). */
export function modeloValido(valor: unknown): ModeloPdf {
  return MODELOS_PDF.find((m) => m.id === valor)?.id ?? 'CLASSICO';
}

/** Os valores completos do modelo (cópia: quem recebe pode mexer sem alterar o modelo). */
export function valoresDoModelo(modelo: unknown): ValoresPdf {
  return structuredClone({ ...ESTILOS[modeloValido(modelo)], ...CONTEUDO_PADRAO });
}

// Acesso genérico por grupo e chave (o `ESQUEMA` dirige tudo); os tipos públicos acima garantem a forma de fora.
type Registro = Record<string, Record<string, unknown>>;

/** Controle (menos quebra de linha e tab) e metade de par substituto: o jsonb do Postgres não guarda, e no papel não dizem nada. */
const PROIBIDO_NO_TEXTO = /[^\P{Cc}\n\r\t]|\p{Cs}/gu;

function aceita(regra: Regra, valor: unknown): boolean {
  if (regra === BOOLEANO) return typeof valor === 'boolean';
  if ('texto' in regra) return typeof valor === 'string' && valor.length <= regra.texto && valor.search(PROIBIDO_NO_TEXTO) < 0;
  if ('varias' in regra) return Array.isArray(valor) && valor.every((v) => regra.varias.includes(v)) && new Set(valor).size === valor.length;
  return typeof valor === 'string' && regra.includes(valor);
}

/** Listas pelo conteúdo e na ordem; o resto pelo valor. */
const igual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

function objeto(valor: unknown): Record<string, unknown> | null {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null;
}

/**
 * JSON desconhecido (objeto ou texto JSON) → sobrescritas seguras: só grupo, chave e valor conhecidos entram; o resto é
 * descartado, sem erro. Grupo que sobra vazio some.
 */
export function normalizar(json: unknown): OpcoesPdf {
  let bruto: unknown = json;
  if (typeof json === 'string') {
    try {
      bruto = JSON.parse(json);
    } catch {
      return {};
    }
  }
  const entrada = objeto(bruto);
  const saida: Registro = {};
  if (!entrada) return {};
  for (const [grupo, opcoes] of Object.entries(ESQUEMA)) {
    const dados = Object.hasOwn(entrada, grupo) ? objeto(entrada[grupo]) : null;
    if (!dados) continue;
    for (const [chave, regra] of Object.entries<Regra>(opcoes)) {
      if (Object.hasOwn(dados, chave) && aceita(regra, dados[chave])) (saida[grupo] ??= {})[chave] = dados[chave];
    }
  }
  return saida as OpcoesPdf;
}

/**
 * Modelo ⊕ sobrescritas: os valores completos. Modelo desconhecido = `CLASSICO`; sobrescrita inválida = o do modelo. A ordem
 * sai sempre com todas as seções: a que a gravação não conhecia (documento que ganhou seção depois) entra no fim.
 */
export function resolver(modelo: unknown, sobrescritas: unknown): ValoresPdf {
  const valores = valoresDoModelo(modelo) as unknown as Registro;
  const extras = normalizar(sobrescritas) as Registro;
  for (const grupo of Object.keys(extras)) {
    const { ordem } = extras[grupo];
    const todas = valores[grupo].ordem;
    Object.assign(valores[grupo], extras[grupo]);
    if (Array.isArray(ordem) && Array.isArray(todas)) valores[grupo].ordem = [...new Set([...ordem, ...todas])];
  }
  return valores as unknown as ValoresPdf;
}

/** Modelo escolhido e o que a consultoria mudou nele: o que se grava (`modelo` + `opcoes`). */
export interface ConfigPdf {
  modelo: ModeloPdf;
  sobrescritas: OpcoesPdf;
}

const eDeEstilo = (grupo: string) => (GRUPOS_DE_ESTILO as readonly string[]).includes(grupo);
const soOs = (sobrescritas: unknown, manter: (grupo: string) => boolean): OpcoesPdf =>
  normalizar(Object.fromEntries(Object.entries(normalizar(sobrescritas)).filter(([grupo]) => manter(grupo))));

/** Trocar de modelo zera o estilo mudado (D-F3: o editor mostra o Desfazer); rodapé e seções da consultoria continuam. */
export function trocarModelo(novo: unknown, atuais: OpcoesPdf = {}): ConfigPdf {
  return { modelo: modeloValido(novo), sobrescritas: soOs(atuais, (g) => !eDeEstilo(g)) };
}

/** "Restaurar o modelo": o estilo volta ao dele; rodapé e seções ficam. */
export function restaurar(atual: ConfigPdf): ConfigPdf {
  return trocarModelo(atual.modelo, atual.sobrescritas);
}

/** Um grupo só de volta ao padrão (o rodapé ou as seções de um documento). */
export function restaurarGrupo(atual: ConfigPdf, grupo: keyof ValoresPdf): ConfigPdf {
  return { modelo: atual.modelo, sobrescritas: soOs(atual.sobrescritas, (g) => g !== grupo) };
}

/** A mesma configuração só com o estilo: o que se perde ao trocar de modelo. */
export function soEstilo(config: ConfigPdf): ConfigPdf {
  return { modelo: config.modelo, sobrescritas: soOs(config.sobrescritas, eDeEstilo) };
}

/** O texto livre como ele pode ser gravado: sem controle, no limite e sem partir um emoji ao meio. */
export function textoAceito(texto: string, maximo: number): string {
  return texto.replace(PROIBIDO_NO_TEXTO, '').slice(0, maximo).replace(PROIBIDO_NO_TEXTO, '');
}

/**
 * Muda uma opção pelo nome dela (as seções, em que o documento é variável); valor igual ao do modelo tira a sobrescrita (a
 * configuração volta a ser a do modelo) e valor que a opção não aceita não entra (`normalizar`).
 */
export function mudarOpcao(atual: ConfigPdf, grupo: string, chave: string, valor: unknown): ConfigPdf {
  const sobrescritas: Registro = structuredClone(normalizar(atual.sobrescritas));
  const doModelo = (valoresDoModelo(atual.modelo) as unknown as Registro)[grupo];
  const g = { ...sobrescritas[grupo] };
  if (igual(doModelo[chave], valor)) delete g[chave];
  else g[chave] = valor;
  return { modelo: modeloValido(atual.modelo), sobrescritas: normalizar({ ...sobrescritas, [grupo]: g }) };
}

/** `mudarOpcao` com o valor conferido pelo tipo. */
export function definir<G extends keyof ValoresPdf, K extends keyof ValoresPdf[G] & string>(atual: ConfigPdf, grupo: G, chave: K, valor: ValoresPdf[G][K]): ConfigPdf {
  return mudarOpcao(atual, grupo, chave, valor);
}

/** Opções (grupo e chave) em que dois conjuntos de valores completos diferem. */
export function diferencas(a: ValoresPdf, b: ValoresPdf): { grupo: string; chave: string }[] {
  const [x, y] = [a, b] as unknown as [Registro, Registro];
  return Object.entries(ESQUEMA).flatMap(([grupo, opcoes]) =>
    Object.keys(opcoes)
      .filter((chave) => !igual(x[grupo][chave], y[grupo][chave]))
      .map((chave) => ({ grupo, chave })),
  );
}

/** Opções cujo valor resolvido difere do modelo. */
const alteradas = (config: ConfigPdf) => diferencas(resolver(config.modelo, config.sobrescritas), valoresDoModelo(config.modelo));

export function contarAlteracoes(config: ConfigPdf): number {
  return alteradas(config).length;
}

/** O estilo é o do modelo (sobrescrita igual ao valor dele não conta; rodapé e seções não são do modelo). */
export function eDoModelo(config: ConfigPdf): boolean {
  return contarAlteracoes(soEstilo(config)) === 0;
}

/** Alguma opção mudada, de estilo ou de conteúdo. */
export function personalizado(config: ConfigPdf): boolean {
  return contarAlteracoes(config) > 0;
}

/** Nome de cada opção na tela, no resumo das alterações. */
const ROTULOS: Record<string, Record<string, string>> = {
  cores: { destaque: 'Cor de destaque' },
  texto: { fonte: 'Fonte', tamanho: 'Tamanho do texto' },
  cabecalho: { estilo: 'Estilo do cabeçalho', logo: 'Posição da logo', tamanhoLogo: 'Tamanho da logo', mostrarNome: 'Nome da consultoria' },
  tabelas: { estilo: 'Estilo das tabelas', densidade: 'Densidade das tabelas' },
  rodape: { texto: 'Texto do rodapé', emissao: 'Data no rodapé', whatsapp: 'WhatsApp no rodapé', redes: 'Redes sociais no rodapé' },
  treino: { ...rotulosDasSecoes('do treino'), tabelaDaSemana: 'Tabela da semana', paginaPorSessao: 'Nova página por sessão' },
  dieta: { ...rotulosDasSecoes('da dieta'), formaPadrao: 'Forma padrão da dieta' },
  mobilidade: rotulosDasSecoes('da mobilidade'),
  listaDeCompras: rotulosDasSecoes('da lista de compras'),
  cargas: rotulosDasSecoes('do relatório de cargas'),
  avaliacaoFisica: rotulosDasSecoes('da avaliação física'),
};

function rotulosDasSecoes(de: string) {
  return { ordem: `Ordem das seções ${de}`, ocultas: `Seções escondidas ${de}`, textoLivre: `Texto livre ${de}` };
}

/** Texto curto para o cartão do modelo: "Sem alterações", "1 alteração: Fonte", "3 alterações: A, B e C", "5 alterações: A, B e mais 3". */
export function resumoDasAlteracoes(config: ConfigPdf): string {
  const nomes = alteradas(config).map(({ grupo, chave }) => ROTULOS[grupo][chave]);
  if (nomes.length === 0) return 'Sem alterações';
  const total = `${nomes.length} ${nomes.length === 1 ? 'alteração' : 'alterações'}`;
  if (nomes.length === 1) return `${total}: ${nomes[0]}`;
  if (nomes.length <= 3) return `${total}: ${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
  return `${total}: ${nomes[0]}, ${nomes[1]} e mais ${nomes.length - 2}`;
}

/**
 * Paleta de destaque (D23): `MARCA` vem da marca da consultoria (`cor: null`); as outras sete são FIXAS no código (Grafite
 * e as de `dominio/paletas.ts`), nunca lidas da configuração. Cada cor fixa dá ≥ 4,5:1 como texto sobre o branco do papel
 * (travado em `configuracaoPdf.test.ts`; `avaliarMarca` mede contra os fundos do tema do app, não contra o papel).
 */
export const PALETA_DE_DESTAQUE: readonly { id: DestaquePdf; nome: string; cor: string | null }[] = [
  { id: 'MARCA', nome: 'Cor da marca', cor: null },
  { id: 'GRAFITE', nome: 'Grafite', cor: '#374151' },
  { id: 'AZUL', nome: 'Azul', cor: '#2563EB' },
  { id: 'INDIGO', nome: 'Índigo', cor: '#4F46E5' },
  { id: 'VERDE', nome: 'Verde', cor: '#15803D' },
  { id: 'TURQUESA', nome: 'Turquesa', cor: '#0F766E' },
  { id: 'MAGENTA', nome: 'Magenta', cor: '#BE185D' },
  { id: 'BRONZE', nome: 'Bronze', cor: '#9A5B13' },
];

const BRANCO = '#FFFFFF';
const HEX = /^#[0-9A-Fa-f]{6}$/;
const NEUTRO = '#333333';

/**
 * As três cores do destaque no papel: `fundo` (faixa, linha, topo, cabeçalho de tabela), `texto` (título e link sobre o
 * branco, ≥ 4,5:1) e `sobreFundo` (texto sobre o `fundo`). `marca` é a cor da marca já em `#RRGGBB` (cor inválida usa o
 * neutro, como `corDaMarca` em `pdf/html.ts`). Mesma conta de `corDeTextoDaMarca` e `textoSobre`.
 */
export function coresDoDestaque(destaque: unknown, marca: string | null | undefined): { fundo: string; texto: string; sobreFundo: string } {
  const escolhida = PALETA_DE_DESTAQUE.find((p) => p.id === destaque);
  const fundo = escolhida?.cor ?? (typeof marca === 'string' && HEX.test(marca) ? marca : NEUTRO);
  return { fundo, texto: marcaParaTexto(fundo, BRANCO), sobreFundo: textoSobre(fundo) };
}

/**
 * Célula do cartão do modelo na galeria (seção 3.1 de `orientacoes-de-design-26-11.md`): nunca mais estreita que 220 (miniatura
 * ilegível). Sem teto desde 08/12 (regra "sem faixa vazia"): as células dividem a largura toda da grade e a miniatura cresce
 * com elas (o teto de 320 deixava uma faixa à direita da grade de 2560 px em diante).
 */
export const CELULA_MINIMA_DA_GALERIA = 220;

/** Cartões do modelo por linha na galeria: o maior divisor de 6 que cabe (6, 3, 2 ou 1; nunca 4 + 2), como `mesesPorLinhaDoAno`. */
export function colunasDaGaleria(largura: number, vao: number): number {
  const cabem = colunasPorCelula(largura, CELULA_MINIMA_DA_GALERIA, vao, 6);
  return [6, 3, 2].find((n) => n <= cabem) ?? 1;
}
