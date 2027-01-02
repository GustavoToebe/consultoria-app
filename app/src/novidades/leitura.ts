/**
 * Leitura dos arquivos de novidade (`app/novidades/AAAA-MM-DD-slug.md`): o frontmatter (um subconjunto pequeno de YAML) e o
 * corpo em markdown curto. Sem imports e só com tipos apagáveis: o gerador (`scripts/novidades/gerar.mjs`) importa este
 * arquivo direto pelo Node, o jest o testa e o app só usa os tipos (o módulo gerado já vem lido). Aqui ficam as regras de
 * FORMATO; o que depende do app (código de permissão que existe, rota que existe) é conferido no teste
 * `conteudo.test.ts`. Arquivo inválido quebra o gerador e o teste, nunca a tela: ele não entra no módulo gerado.
 */

export type TipoDaNovidade = 'novidade' | 'melhoria' | 'correcao';
export type SituacaoDaNovidade = 'rascunho' | 'publicado';
export type PublicoDaNovidade = 'treinador' | 'aluno' | 'interno';

export interface Capitulo {
  /** Como foi escrito ("1:05"). */
  tempo: string;
  segundos: number;
  titulo: string;
}

export interface Novidade {
  id: string;
  /** AAAA-MM-DD. */
  data: string;
  titulo: string;
  tipo: TipoDaNovidade;
  destaque: boolean;
  /** Quem recebe: `treinador` (o padrão), `aluno` (ainda sem tela) ou `interno` (só no `.md`: não entra no módulo gerado). */
  publico: PublicoDaNovidade;
  area: string;
  /** Vazio = todos; senão quem tem ALGUMA destas permissões. */
  para: string[];
  status: SituacaoDaNovidade;
  /** Rota interna ("Ver no app"). */
  link: string | null;
  /** https (YouTube toca no app; o resto abre fora). */
  video: string | null;
  capitulos: Capitulo[];
  resumo: string;
  /** Markdown curto (o renderizador seguro está em `markdown.ts`). */
  corpo: string;
  /** PRs ligados a esta novidade (`node scripts/novidades/pendentes.mjs`). */
  prs: number[];
}

/** Só estes arquivos são novidades; `README.md` e `modelo.md` ficam de fora pelo nome. */
export const NOME_DO_ARQUIVO = /^(\d{4}-\d{2}-\d{2})-[a-z0-9][a-z0-9-]*\.md$/;
/** O mesmo formato que a API valida no estado "já vi". */
export const FORMATO_DO_ID = /^[a-z0-9][a-z0-9-]{2,79}$/;
const FORMATO_DA_PERMISSAO = /^[A-Z][A-Z0-9_]*$/;
const TEMPO = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/;
export const TIPOS: readonly TipoDaNovidade[] = ['novidade', 'melhoria', 'correcao'];
const PUBLICOS: readonly PublicoDaNovidade[] = ['treinador', 'aluno', 'interno'];
const SITUACOES: readonly SituacaoDaNovidade[] = ['rascunho', 'publicado'];
/**
 * As áreas válidas (o filtro "Área" da página): uma forma só por área, sem variar singular, plural nem acento ("Treino", não
 * "Treinos"). Área nova entra aqui, no mesmo commit da primeira novidade que a usa.
 */
export const AREAS_DAS_NOVIDADES: readonly string[] = [
  'Agenda', 'Alunos', 'Atualizações', 'Biblioteca', 'Configurações', 'Contratos', 'Dieta', 'Equipe', 'Financeiro', 'Geral',
  'Importação', 'Interessados', 'Marca', 'Planejamento', 'Planos', 'Treino',
];

const CHAVES = ['id', 'data', 'titulo', 'tipo', 'destaque', 'publico', 'area', 'para', 'status', 'link', 'video', 'capitulos', 'resumo', 'prs'];
const PRIMEIRA_QUE_DIZ_O_PUBLICO = '2027-01-02';
export const TITULO_MAXIMO = 120;
export const RESUMO_MAXIMO = 400;

type Valor = string | boolean | number | null | Valor[] | { [chave: string]: Valor };

/** "2026-02-30" não existe; o ano fica entre 2020 e 2100 (erro de digitação vira problema, não data longe). */
export function dataValida(texto: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (!m) return false;
  const [a, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a < 2020 || a > 2100 || mes < 1 || mes > 12 || dia < 1) return false;
  const diasNoMes = [31, a % 4 === 0 && (a % 100 !== 0 || a % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1];
  return dia <= diasNoMes;
}

/** "1:05" → 65; "1:02:03" → 3723; formato errado → null. */
export function segundosDoTempo(tempo: string): number | null {
  const m = TEMPO.exec(tempo.trim());
  if (!m) return null;
  const [h, min, s] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])];
  if (s > 59 || (m[1] !== undefined && min > 59)) return null;
  return h * 3600 + min * 60 + s;
}

/** Tira o comentário `# ...` do fim da linha (só fora de aspas e depois de espaço: `#` dentro de URL ou título fica). */
function semComentario(linha: string): string {
  let aspas: string | null = null;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (aspas === '"' && c === '\\') { i++; continue; } // \" dentro de aspas duplas não fecha o valor
    if (aspas) { if (c === aspas) aspas = null; continue; }
    if (c === '"' || c === "'") aspas = c;
    else if (c === '#' && (i === 0 || /\s/.test(linha[i - 1]))) return linha.slice(0, i).trimEnd();
  }
  return linha.trimEnd();
}

/** Parte `a, "b, c", d` nas vírgulas de fora de aspas, colchetes e chaves. */
function partir(texto: string): string[] {
  const partes: string[] = [];
  let aspas: string | null = null;
  let nivel = 0;
  let atual = '';
  let escapado = false;
  for (const c of texto) {
    if (escapado) { escapado = false; atual += c; continue; }
    if (aspas === '"' && c === '\\') { escapado = true; atual += c; continue; }
    if (aspas) { if (c === aspas) aspas = null; atual += c; continue; }
    if (c === '"' || c === "'") aspas = c;
    else if (c === '[' || c === '{') nivel++;
    else if (c === ']' || c === '}') nivel--;
    if (c === ',' && nivel === 0) { partes.push(atual.trim()); atual = ''; continue; }
    atual += c;
  }
  if (atual.trim()) partes.push(atual.trim());
  return partes;
}

/** Posição do primeiro `:` de fora de aspas (o separador chave: valor). */
function doisPontos(texto: string): number {
  let aspas: string | null = null;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas === '"' && c === '\\') { i++; continue; }
    if (aspas) { if (c === aspas) aspas = null; continue; }
    if (c === '"' || c === "'") aspas = c;
    else if (c === ':') return i;
  }
  return -1;
}

function escalar(texto: string): Valor {
  const t = texto.trim();
  if (t === '') return null;
  // YAML: em aspas duplas `\"` e `\\` são escapes; em aspas simples a aspa vem dobrada (`''`).
  if (t.startsWith('"') && t.endsWith('"') && t.length >= 2) return t.slice(1, -1).replace(/\\(["\\])/g, '$1');
  if (t.startsWith("'") && t.endsWith("'") && t.length >= 2) return t.slice(1, -1).replace(/''/g, "'");
  if (t.startsWith('[') && t.endsWith(']')) return partir(t.slice(1, -1)).map(escalar);
  if (t.startsWith('{') && t.endsWith('}')) {
    const mapa: { [chave: string]: Valor } = {};
    for (const par of partir(t.slice(1, -1))) {
      const i = doisPontos(par);
      if (i < 0) throw new Error(`mapa sem "chave: valor" em "${par}"`);
      mapa[par.slice(0, i).trim()] = escalar(par.slice(i + 1));
    }
    return mapa;
  }
  if (t === 'true') return true;
  if (t === 'false') return false;
  if (t === 'null' || t === '~') return null;
  if (/^-?\d+$/.test(t)) return Number(t);
  return t;
}

/** O subconjunto de YAML do modelo: `chave: valor`, listas e mapas na linha, lista em bloco (`  - item`) e comentários. */
export function lerFrontmatter(texto: string): { [chave: string]: Valor } {
  const resultado: { [chave: string]: Valor } = {};
  let lista: Valor[] | null = null;
  for (const bruta of texto.split('\n')) {
    const linha = semComentario(bruta);
    if (!linha.trim()) continue;
    const item = /^\s+-\s*(.*)$/.exec(linha);
    if (item) {
      if (!lista) throw new Error(`item de lista sem chave: "${linha.trim()}"`);
      lista.push(escalar(item[1]));
      continue;
    }
    if (/^\s/.test(linha)) throw new Error(`linha recuada fora de lista: "${linha.trim()}"`);
    const i = doisPontos(linha);
    if (i < 0) throw new Error(`linha sem "chave: valor": "${linha.trim()}"`);
    const chave = linha.slice(0, i).trim();
    if (Object.hasOwn(resultado, chave)) throw new Error(`chave repetida: ${chave}`);
    const valor = linha.slice(i + 1).trim();
    if (valor === '') {
      lista = [];
      resultado[chave] = lista;
    } else {
      lista = null;
      resultado[chave] = escalar(valor);
    }
  }
  return resultado;
}

/** Links do corpo (`[texto](destino)`): só https ou rota interna. */
export const LINK_DO_CORPO = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;
export const rotaInterna = (destino: string): boolean => /^\/(?!\/)[^\s\\]*$/.test(destino);

function httpsValido(url: string): boolean {
  if (!/^https:\/\/[^/\\]/i.test(url) || url.includes('\\')) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/** A fonte do app não tem a seta: "Marca → Metodologia" sai como "Marca > Metodologia". */
export const semSeta = (t: string): string => t.replace(/→/g, '>');

const texto = (v: Valor | undefined): string | null => (typeof v === 'string' ? semSeta(v.trim()) : typeof v === 'number' ? String(v) : null);

export interface Leitura { novidade: Novidade | null; problemas: string[] }

/** Lê um arquivo. `problemas` vazio = válido (só então `novidade` vem preenchida). */
export function lerNovidade(nomeDoArquivo: string, conteudo: string): Leitura {
  const problemas: string[] = [];
  const nome = NOME_DO_ARQUIVO.exec(nomeDoArquivo);
  if (!nome) problemas.push('nome do arquivo fora do formato AAAA-MM-DD-slug.md');
  const limpo = conteudo.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const partes = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)([\s\S]*)$/.exec(limpo);
  if (!partes) return { novidade: null, problemas: [...problemas, 'falta o frontmatter entre linhas "---" no começo do arquivo'] };
  let campos: { [chave: string]: Valor };
  try {
    campos = lerFrontmatter(partes[1]);
  } catch (e) {
    return { novidade: null, problemas: [...problemas, `frontmatter: ${(e as Error).message}`] };
  }
  for (const chave of Object.keys(campos)) if (!CHAVES.includes(chave)) problemas.push(`chave desconhecida: ${chave}`);

  const id = texto(campos.id) ?? '';
  if (!FORMATO_DO_ID.test(id)) problemas.push('id: use 3 a 80 letras minúsculas, números e "-" (ex.: nov-2026-12-agenda)');
  const data = texto(campos.data) ?? '';
  if (!dataValida(data)) problemas.push('data: use uma data AAAA-MM-DD que exista');
  else if (nome && nome[1] !== data) problemas.push(`data: ${data} difere da data do nome do arquivo (${nome[1]})`);
  const titulo = texto(campos.titulo) ?? '';
  if (!titulo) problemas.push('titulo: obrigatório');
  else if (titulo.length > TITULO_MAXIMO) problemas.push(`titulo: até ${TITULO_MAXIMO} caracteres`);
  const tipo = texto(campos.tipo) as TipoDaNovidade;
  if (!TIPOS.includes(tipo)) problemas.push('tipo: novidade, melhoria ou correcao');
  const destaque = campos.destaque ?? false;
  if (typeof destaque !== 'boolean') problemas.push('destaque: true ou false');
  const publico = (texto(campos.publico) ?? 'treinador') as PublicoDaNovidade;
  if (!PUBLICOS.includes(publico)) problemas.push('publico: treinador, aluno ou interno');
  // As já publicadas não dizem para quem são e continuam do treinador; a nova tem de dizer.
  else if (campos.publico === undefined && data >= PRIMEIRA_QUE_DIZ_O_PUBLICO) problemas.push(`publico: obrigatório (${PUBLICOS.join(', ')})`);
  const area = texto(campos.area) ?? '';
  if (!area) problemas.push(`area: obrigatória (${AREAS_DAS_NOVIDADES.join(', ')})`);
  else if (!AREAS_DAS_NOVIDADES.includes(area)) problemas.push(`area: "${area}" não é uma área válida; use uma de ${AREAS_DAS_NOVIDADES.join(', ')} (ou inclua a nova em AREAS_DAS_NOVIDADES)`);
  const status = texto(campos.status) as SituacaoDaNovidade;
  if (!SITUACOES.includes(status)) problemas.push('status: rascunho ou publicado');
  const resumo = texto(campos.resumo) ?? '';
  if (!resumo) problemas.push('resumo: obrigatório');
  else if (resumo.length > RESUMO_MAXIMO) problemas.push(`resumo: até ${RESUMO_MAXIMO} caracteres`);

  const para = campos.para ?? [];
  const listaPara = Array.isArray(para) ? para : null;
  if (!listaPara || !listaPara.every((p) => typeof p === 'string' && FORMATO_DA_PERMISSAO.test(p))) {
    problemas.push('para: lista de códigos de permissão (ex.: [FINANCEIRO_LER]) ou [] para todos');
  }
  const prs = campos.prs ?? [];
  const listaPrs = Array.isArray(prs) ? prs : null;
  if (!listaPrs || !listaPrs.every((n) => typeof n === 'number' && Number.isInteger(n) && n > 0)) problemas.push('prs: lista de números de PR (ex.: [211, 210])');

  const link = texto(campos.link);
  if (link !== null && !rotaInterna(link)) problemas.push('link: rota interna do app, começando com "/" (ex.: /treinador/alunos)');
  const video = texto(campos.video);
  if (video !== null && !httpsValido(video)) problemas.push('video: só endereço https');

  const capitulos: Capitulo[] = [];
  const brutos = campos.capitulos ?? [];
  if (!Array.isArray(brutos)) problemas.push('capitulos: lista de { tempo: "0:00", titulo: "..." }');
  else {
    if (brutos.length && video === null) problemas.push('capitulos: só com video');
    let anterior = -1;
    brutos.forEach((c, i) => {
      const mapa = c !== null && typeof c === 'object' && !Array.isArray(c) ? c : null;
      const tempo = mapa ? texto(mapa.tempo) : null;
      const tituloDoCapitulo = mapa ? texto(mapa.titulo) : null;
      const segundos = tempo === null ? null : segundosDoTempo(tempo);
      if (segundos === null || !tituloDoCapitulo) {
        problemas.push(`capitulos[${i}]: precisa de tempo ("1:05") e titulo`);
        return;
      }
      if (segundos <= anterior) problemas.push(`capitulos[${i}]: o tempo tem de ser maior que o do capítulo anterior`);
      anterior = segundos;
      capitulos.push({ tempo: tempo as string, segundos, titulo: tituloDoCapitulo });
    });
  }

  const corpo = semSeta(partes[2].trim());
  // Aspa escapada que sobrou depois da leitura apareceria com a barra na tela (o texto do frontmatter já vem sem o escape).
  for (const [nomeDoCampo, valor] of [['titulo', titulo], ['resumo', resumo], ['corpo', corpo]] as const) {
    if (valor.includes('\\"')) problemas.push(`${nomeDoCampo}: tem \\" escapado; escreva só a aspa (")`);
  }
  if (/<\/?[a-zA-Z!]/.test(corpo)) problemas.push('corpo: sem HTML (use o markdown curto do modelo)');
  for (const m of corpo.matchAll(LINK_DO_CORPO)) {
    if (!rotaInterna(m[2]) && !httpsValido(m[2])) problemas.push(`corpo: o link "${m[2]}" precisa ser https ou rota interna`);
  }

  if (problemas.length) return { novidade: null, problemas };
  return {
    novidade: {
      id, data, titulo, tipo, destaque: destaque as boolean, publico, area, para: listaPara as string[], status, link, video, capitulos, resumo, corpo,
      prs: listaPrs as number[],
    },
    problemas,
  };
}

export interface ProblemaDoArquivo { arquivo: string; mensagem: string }

/** Ordem da lista e do módulo: mais nova primeiro; no mesmo dia, pelo id (estável). */
export const maisNovaPrimeiro = (a: Novidade, b: Novidade): number => (a.data === b.data ? a.id.localeCompare(b.id) : b.data.localeCompare(a.data));

/** Lê a pasta inteira (já filtrada pelo nome). Id repetido invalida os dois arquivos. */
export function lerTodas(arquivos: readonly { nome: string; conteudo: string }[]): { novidades: Novidade[]; problemas: ProblemaDoArquivo[] } {
  const problemas: ProblemaDoArquivo[] = [];
  const validas: { arquivo: string; novidade: Novidade }[] = [];
  for (const a of arquivos) {
    const { novidade, problemas: deste } = lerNovidade(a.nome, a.conteudo);
    for (const mensagem of deste) problemas.push({ arquivo: a.nome, mensagem });
    if (novidade) validas.push({ arquivo: a.nome, novidade });
  }
  const repetidos = new Set(validas.filter((v, i) => validas.findIndex((w) => w.novidade.id === v.novidade.id) !== i).map((v) => v.novidade.id));
  for (const v of validas) if (repetidos.has(v.novidade.id)) problemas.push({ arquivo: v.arquivo, mensagem: `id repetido: ${v.novidade.id}` });
  return { novidades: validas.map((v) => v.novidade).filter((n) => !repetidos.has(n.id)).sort(maisNovaPrimeiro), problemas };
}

/** O texto do módulo gerado (`src/novidades/gerado/novidades.ts`), igual no gerador e no teste de sincronia. As internas ficam de fora: não chegam ao app. */
export function moduloGerado(novidades: readonly Novidade[]): string {
  return [
    '// Gerado por `node scripts/novidades/gerar.mjs` a partir de app/novidades/*.md. Não edite à mão: edite o .md e gere de novo.',
    "import type { Novidade } from '../leitura';",
    '',
    `export const NOVIDADES: readonly Novidade[] = ${JSON.stringify(novidades.filter((n) => n.publico !== 'interno'), null, 2)};`,
    '',
  ].join('\n');
}
