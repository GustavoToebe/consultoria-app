/**
 * Colar texto no editor de modelo de contrato (11/12): converte o texto copiado do Word, do Google Docs, de um PDF ou do
 * WhatsApp no HTML do editor rico, sem rede e sem guardar nada.
 * - Cada linha é um parágrafo; a linha em branco também separa. Linha que não termina frase seguida de linha começando
 *   em minúscula é o mesmo parágrafo (a quebra de linha do PDF).
 * - Título (`h2`): linha curta toda em MAIÚSCULAS e sem `#TAG#` ou "1. Título" curto e sem pontuação no fim.
 *   Linha em MAIÚSCULAS com `#TAG#` é dado, não título.
 * - Lista: "- ", "• ", "* " viram `ul`; "1) " vira `ol`.
 * - `*negrito*` do WhatsApp vira `strong`. As `#TAGS#` ficam como estão.
 * O texto sai escapado; quem chama ainda passa o resultado pelo `sanitizarHtmlEditor`, como todo HTML do editor.
 */

const TITULO_MAXIMO = 80;
const TAG = /#[A-Za-z0-9_.]+#/;
const MARCADOR = /^[-•·*▪–]\s+(.*)$/;
const NUMERO_COM_PARENTESE = /^\d{1,3}\)\s+(.*)$/;
const NUMERO_COM_PONTO = /^\d{1,3}(\.\d{1,3})*\.?\s+\S/;
const FIM_DE_FRASE = /[.!?;:]$/;

/** Parágrafo e título têm uma linha (com as continuações já juntas); lista tem um item por linha. */
type Bloco = { tag: 'p' | 'h2' | 'ul' | 'ol'; linhas: string[] };

function escapar(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Linha curta em MAIÚSCULAS (sem `#TAG#`) ou "1. Título" curto sem pontuação no fim. */
export function ehTituloColado(linha: string): boolean {
  if (linha.length > TITULO_MAXIMO || /[.;:,]$/.test(linha)) return false;
  if (NUMERO_COM_PONTO.test(linha)) return true;
  // Linha com tag é dado ("CPF: #ALUNO.CPF#"), não título: as tags em maiúsculas não podem fazer dela um título.
  if (TAG.test(linha)) return false;
  const letras = linha.match(/\p{L}/gu) ?? [];
  return letras.length >= 3 && linha === linha.toLocaleUpperCase('pt-BR');
}

function negritoDoWhatsApp(html: string): string {
  return html.replace(/\*(\S(?:[^*\n]*\S)?)\*/g, '<strong>$1</strong>');
}

/** O HTML do editor para o texto colado (vazio para texto em branco). */
export function htmlDoTextoColado(texto: string): string {
  const blocos: Bloco[] = [];
  let atual: Bloco | null = null;
  for (const bruta of texto.replace(/\r\n?/g, '\n').replace(/ /g, ' ').split('\n')) {
    const linha = bruta.replace(/\s+/g, ' ').trim();
    if (!linha) {
      atual = null;
      continue;
    }
    const item = MARCADOR.exec(linha) ?? NUMERO_COM_PARENTESE.exec(linha);
    const tag: Bloco['tag'] = item ? (MARCADOR.test(linha) ? 'ul' : 'ol') : ehTituloColado(linha) ? 'h2' : 'p';
    const conteudo = item ? item[1] : linha;
    const fim = atual ? atual.linhas.length - 1 : -1;
    // Continuação: a linha anterior não fechou a frase e esta começa em minúscula (parágrafo ou item quebrado no PDF).
    if (atual && tag === 'p' && atual.tag !== 'h2' && !FIM_DE_FRASE.test(atual.linhas[fim]) && /^\p{Ll}/u.test(linha)) {
      atual.linhas[fim] = `${atual.linhas[fim]} ${linha}`;
      continue;
    }
    if (atual && (tag === 'ul' || tag === 'ol') && atual.tag === tag) {
      atual.linhas.push(conteudo);
      continue;
    }
    atual = { tag, linhas: [conteudo] };
    blocos.push(atual);
  }
  return blocos.map((b) => {
    const linhas = b.linhas.map((l) => negritoDoWhatsApp(escapar(l)));
    if (b.tag === 'ul' || b.tag === 'ol') return `<${b.tag}>${linhas.map((l) => `<li>${l}</li>`).join('')}</${b.tag}>`;
    return linhas.map((l) => `<${b.tag}>${l}</${b.tag}>`).join('');
  }).join('');
}
