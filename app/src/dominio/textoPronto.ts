import type { PaginaDoPost, TipoDePagina } from '../api/posts';
import { inteiroComMilhar } from './formatos';
import { hashtagsDe, LIMITES_DO_POST, PAGINAS_MAXIMAS } from './post';

/**
 * "Já tenho o texto": divide o que a pessoa colou nas páginas de um post, sem trocar nem cortar palavra. O que não couber numa
 * página continua na seguinte, e o que passar do limite de páginas aparece em `paginas.length`, para a tela avisar.
 */
export interface TextoDividido {
  paginas: Partial<PaginaDoPost>[];
  legenda: string;
  hashtags: string[];
}

/** "Página 1", "Slide 2/5", "Card 3 -": o resto da linha, se houver, já é da página. */
const COM_NOME = /^(?:p[áa]gina|slide|card|l[âa]mina)\s*\d{1,2}(?:\s*(?:\/|de)\s*\d{1,2})?\s*(?:[:.)\-–—]\s*(.*))?$/i;
const SO_NUMERO = /^(\d{1,2})\s*\/\s*(\d{1,2})$/;
const TRACO = /^(?:-{3,}|_{3,}|\*{3,}|={3,})$/;
const LEGENDA = /^legenda\s*:\s*(.*)$/i;
const HASHTAGS = /^#[\p{L}\p{N}_]+(?:[\s,;]+#[\p{L}\p{N}_]+)*$/u;
const ITEM = /^(?:[-•●▪*–]\s+|\d{1,2}[.)]\s+)(.+)$/;
const NUMERO_DO_ITEM = /^(\d{1,2})[.)]\s/;

/** "1/3" sozinho só é marca na sequência 1/m, 2/m…, que vira traço; "25/12", "24/7" e "3/4" solto são texto. */
function comMarcasNumeradas(linhas: readonly string[]): string[] {
  let proxima = 1;
  let total = 0;
  return linhas.map((linha) => {
    const [, n, m] = SO_NUMERO.exec(linha)?.map(Number) ?? [];
    if (n !== proxima || n > m || (total && m !== total)) return linha;
    proxima += 1;
    total = m;
    return '---';
  });
}

/** O que começa uma página: o resto da linha, vazio quando ela só separa; `null` quando é texto comum. */
function marcaDePagina(linha: string): string | null {
  if (TRACO.test(linha)) return '';
  const nome = COM_NOME.exec(linha);
  return nome ? nome[1] ?? '' : null;
}

/** Em partes de até `maximo`, de preferência no fim de uma frase; senão, entre palavras. */
function emPartes(texto: string, maximo: number): string[] {
  const partes: string[] = [];
  let resto = texto.trim();
  while (resto.length > maximo) {
    const pedaco = resto.slice(0, maximo + 1);
    const frase = Math.max(...['. ', '! ', '? ', '… '].map((f) => pedaco.lastIndexOf(f)));
    const palavra = pedaco.lastIndexOf(' ');
    const corte = frase > maximo / 3 ? frase + 1 : palavra > 0 ? palavra : maximo;
    partes.push(resto.slice(0, corte).trim());
    resto = resto.slice(corte).trim();
  }
  if (resto) partes.push(resto);
  return partes;
}

/** Uma lista só quando o corpo inteiro é de itens que cabem no tipo Lista; senão continua texto, com os marcadores. O tipo Lista
 *  numera de 1 em diante: numeração que não é 1, 2, 3 fica como texto. */
function itensDe(linhas: readonly string[]): string[] | null {
  if (linhas.some((l, i) => Number(NUMERO_DO_ITEM.exec(l)?.[1] ?? i + 1) !== i + 1)) return null;
  const itens = linhas.map((l) => ITEM.exec(l)?.[1].trim() ?? '');
  const cabe = itens.length >= 2 && itens.length <= LIMITES_DO_POST.itensDaLista && itens.every((i) => i && i.length <= LIMITES_DO_POST.itemDaLista);
  return cabe ? itens : null;
}

function paginasDoBloco(linhas: readonly string[]): Partial<PaginaDoPost>[] {
  // Título comprido demais ou item de lista na primeira linha: a página fica sem título, e nada se perde.
  const comTitulo = linhas[0].length <= LIMITES_DO_POST.tituloDaPagina && !ITEM.test(linhas[0]);
  const titulo = comTitulo ? linhas[0] : '';
  const corpo = comTitulo ? linhas.slice(1) : linhas;
  const itens = itensDe(corpo);
  if (itens) return [{ tipo: 'LISTA', titulo, itens }];
  const partes = emPartes(corpo.join(' '), LIMITES_DO_POST.textoDaPagina);
  if (!partes.length) return [{ tipo: 'TEXTO', titulo }];
  return partes.map((texto, i) => ({ tipo: 'TEXTO' as const, titulo: i === 0 ? titulo : '', texto }));
}

/** Pelo lugar no post: a primeira é a capa e a última, a chamada final, na cor invertida. A lista continua lista, e a imagem, onde está. */
export function comPapeis<P extends Partial<PaginaDoPost>>(paginas: readonly P[]): P[] {
  const fim = paginas.length - 1;
  return paginas.map((p, i) => {
    const tipo: TipoDePagina = p.tipo === 'LISTA' ? 'LISTA' : fim === 0 ? 'TEXTO' : i === 0 ? 'CAPA' : i === fim ? 'CHAMADA_FINAL' : 'TEXTO';
    return { ...p, tipo, fundo: p.imagemId ? 'IMAGEM' : tipo === 'CHAMADA_FINAL' ? 'DESTAQUE' : 'LISO' };
  });
}

export function dividirTexto(colado: string): TextoDividido {
  const linhas = comMarcasNumeradas(colado.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()));
  const doPost: string[] = [];
  const daLegenda: string[] = [];
  const hashtags: string[] = [];
  let naLegenda = false;
  for (const linha of linhas) {
    const legenda = LEGENDA.exec(linha);
    if (legenda) { naLegenda = true; if (legenda[1]) daLegenda.push(legenda[1]); }
    else if (HASHTAGS.test(linha)) hashtags.push(...hashtagsDe(linha));
    else {
      if (naLegenda && marcaDePagina(linha) !== null) naLegenda = false;
      (naLegenda ? daLegenda : doPost).push(linha);
    }
  }
  // Com as páginas marcadas, a linha em branco é só respiro dentro delas.
  const marcado = doPost.some((l) => marcaDePagina(l) !== null);
  const blocos: string[][] = [[]];
  for (const linha of doPost) {
    const marca = marcaDePagina(linha);
    if (marca !== null) blocos.push(marca ? [marca] : []);
    else if (linha) blocos.at(-1)!.push(linha);
    else if (!marcado) blocos.push([]);
  }
  const paginas = comPapeis(blocos.filter((b) => b.length).flatMap(paginasDoBloco));
  // Sem repetir. As que passam do limite do post ficam na legenda, à vista.
  const unicas = hashtagsDe(hashtags.join(' '));
  const sobra = unicas.slice(LIMITES_DO_POST.hashtags).map((h) => `#${h}`).join(' ');
  return { paginas, legenda: [daLegenda.join('\n').trim(), sobra].filter(Boolean).join('\n\n'), hashtags: unicas.slice(0, LIMITES_DO_POST.hashtags) };
}

/** Em que página entra cada imagem, na ordem: uma por página, da segunda em diante, e a primeira por último. */
export function lugaresDasImagens(paginas: number): number[] {
  return paginas <= 1 ? [0].slice(0, paginas) : [...Array.from({ length: paginas - 1 }, (_, i) => i + 1), 0];
}

/** O nome do post: o começo da primeira página que diz algo. */
export function nomeDoTexto(paginas: readonly Partial<PaginaDoPost>[]): string {
  const comeco = paginas.map((p) => p.titulo || p.texto || p.itens?.[0] || '').find(Boolean) ?? '';
  return comeco.length <= LIMITES_DO_POST.titulo ? comeco : `${comeco.slice(0, LIMITES_DO_POST.titulo - 1).replace(/\s+\S*$/, '')}…`;
}

/** Por que ainda não dá para montar; `null` libera. */
export function motivoDoTexto({ paginas, legenda }: TextoDividido, imagens: number): string | null {
  if (!paginas.length) return 'Cole o texto do post primeiro.';
  if (paginas.length > PAGINAS_MAXIMAS) return `Deu ${paginas.length} páginas, e o post tem até ${PAGINAS_MAXIMAS}. Junte algumas.`;
  if (legenda.length > LIMITES_DO_POST.legenda) return `A legenda tem ${legenda.length} caracteres, e o limite é ${LIMITES_DO_POST.legenda}.`;
  if (imagens > paginas.length) return `Há mais imagens (${imagens}) do que páginas (${paginas.length}). Tire algumas.`;
  return null;
}

// ---- "Ajustar com o Over" ----

/** O mesmo limite e a mesma conta de páginas da API (`AjusteDoTextoService`). */
const LIMITE_DO_AJUSTE = 6000;
export const paginasDoAjuste = (texto: string): number => Math.min(PAGINAS_MAXIMAS, Math.max(1, Math.ceil(texto.trim().length / 400)));

/** Por que não dá para pedir o ajuste deste texto; `null` libera. */
export function motivoDoAjuste(texto: string): string | null {
  const { length } = texto.trim();
  if (!length) return 'Cole o texto do post primeiro.';
  return length > LIMITE_DO_AJUSTE ? `O texto tem ${inteiroComMilhar(length)} caracteres, e o ajuste vai até ${inteiroComMilhar(LIMITE_DO_AJUSTE)}.` : null;
}

/** Post com o que o aluno escreveu não vai para a IA. */
export const podeAjustar = (paginas: readonly Pick<PaginaDoPost, 'tipo' | 'origens'>[]): boolean =>
  !paginas.some((p) => p.tipo === 'FEEDBACKS' || !!p.origens?.length);

/** A mesma chave enquanto o texto é o mesmo: repetir depois de cair a internet não cobra duas vezes. */
export function tentativaDoAjuste(anterior: { chave: string; texto: string } | null, texto: string, novaChave: () => string) {
  const limpo = texto.trim();
  return anterior?.texto === limpo ? anterior : { chave: novaChave(), texto: limpo };
}
