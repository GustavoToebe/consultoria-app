import { dataParaTela } from './formatos';

/** Trecho de uma linha: o texto entre `**` vem em negrito. */
export interface Trecho {
  texto: string;
  negrito: boolean;
}

/** Bloco do texto do termo ou do aviso (o texto vem da API em Markdown simples: `## seção`, `- item`, parágrafos). */
export type BlocoDoTexto =
  | { tipo: 'secao'; trechos: Trecho[] }
  | { tipo: 'item'; trechos: Trecho[] }
  | { tipo: 'paragrafo'; trechos: Trecho[] };

/** Seção numerada do documento para o índice "Nesta página": `id` estável (a mesma ordem dos blocos) e o rótulo como no texto. */
export interface SecaoDoDocumento {
  id: string;
  rotulo: string;
}

export const textoDosTrechos = (trechos: Trecho[]): string => trechos.map((t) => t.texto).join('');

/** Id do bloco `secao` de número `n` (0, 1, ...) do documento: prefixado para o termo e o aviso não colidirem no aceite. */
export const idDaSecao = (documento: string, n: number): string => `${documento.toLowerCase()}-secao-${n + 1}`;

/** Os blocos do documento, com o `id` de cada seção (o destino do índice e o `id` que ele observa na web). */
export function blocosDoDocumento(documento: string, texto: string): (BlocoDoTexto & { id?: string })[] {
  let n = 0;
  return blocosDoTexto(texto).map((b) => (b.tipo === 'secao' ? { ...b, id: idDaSecao(documento, n++) } : b));
}

/** As seções (`## 1. O que é este aplicativo`, ...) do documento, na ordem, para o índice. */
export function secoesDoDocumento(documento: string, texto: string): SecaoDoDocumento[] {
  return blocosDoDocumento(documento, texto).flatMap((b) => (b.id ? [{ id: b.id, rotulo: textoDosTrechos(b.trechos) }] : []));
}

/** Linha da tela (fração da altura da janela) que o título precisa passar para a seção dele ser a ativa do índice. */
export const LINHA_DA_SECAO_ATIVA = 0.3;
/** A rolagem do navegador para em fração de pixel: a 2 px do fim já é o fim. */
const FOLGA_DO_FIM = 2;

/** Quanto a página já rolou e quanto ainda falta rolar, em px. */
export interface RolagemDaPagina { rolado: number; falta: number }

/**
 * Seção ativa do índice "Nesta página" (Gustavo, 28/11 e 27/12), nesta ordem: o item tocado vale na hora e até a próxima
 * rolagem manual (quem chama esquece o toque ao rolar à mão); no topo da página, a primeira; daí em diante, a última cujo
 * título já passou da linha de leitura (`topos`: o topo de cada título em relação ao topo da janela; no limite exato conta
 * como passado), ou a primeira se nenhum passou. A linha fica em 30% da altura da tela e, no último trecho da rolagem, desce
 * até a base: as seções que terminam na última tela não chegariam aos 30%, e o índice pulava delas direto para a última.
 */
export function secaoAtiva(topos: readonly number[], alturaDaTela: number, { rolado, falta }: RolagemDaPagina, itemClicado: number | null): number {
  if (!topos.length) return 0;
  if (itemClicado !== null && itemClicado >= 0 && itemClicado < topos.length) return itemClicado;
  if (rolado <= 0) return 0;
  if (falta <= FOLGA_DO_FIM) return topos.length - 1;
  const parada = alturaDaTela * LINHA_DA_SECAO_ATIVA;
  // O trecho da descida: a altura que sobra abaixo da linha ou, na página curta, a rolagem inteira.
  const trecho = Math.min(alturaDaTela - parada, rolado + falta);
  // Ao quadrado: começa devagar, para não acender uma seção antes de quem lê chegar nela, e acelera perto do fim.
  const linha = parada + (alturaDaTela - parada) * Math.max(0, 1 - falta / trecho) ** 2;
  let atual = 0;
  topos.forEach((t, i) => { if (t <= linha) atual = i; });
  return atual;
}

/**
 * Linha abaixo do título: "Versão de 26/10/2026 · aceita por você em 28/11/2026". `versao` é a data ISO da versão;
 * `aceitoEm`, o instante do aceite (a data é a de Brasília), ou nulo/ausente (ainda não aceitou: só a versão).
 */
export function linhaDaVersao(versao: string, aceitoEm: string | null | undefined): string {
  const { versao: v, aceite } = partesDaVersao(versao, aceitoEm);
  return aceite ? `${v} · ${aceite.charAt(0).toLowerCase()}${aceite.slice(1)}` : v;
}

/** A versão e o aceite em linhas separadas (coluna "Versão e aceite" da tela larga): "Versão de 26/10/2026", "Aceita por você em 28/11/2026" ou nulo. */
export function partesDaVersao(versao: string, aceitoEm: string | null | undefined): { versao: string; aceite: string | null } {
  const ms = aceitoEm ? Date.parse(aceitoEm) : Number.NaN;
  // Brasília é UTC-3 o ano todo (sem horário de verão desde 2019), como no `dataEmBrasilia` da agenda.
  const aceite = Number.isNaN(ms) ? null : `Aceita por você em ${dataParaTela(new Date(ms - 3 * 3600 * 1000).toISOString().slice(0, 10))}`;
  return { versao: `Versão de ${dataParaTela(versao)}`, aceite };
}

export function trechosDaLinha(linha: string): Trecho[] {
  return linha
    .split('**')
    .map((texto, i) => ({ texto, negrito: i % 2 === 1 }))
    .filter((t) => t.texto !== '');
}

/** Divide o texto em seções, itens de lista e parágrafos. Linha vazia separa parágrafos; linha seguida sem lista junta. */
export function blocosDoTexto(texto: string): BlocoDoTexto[] {
  const blocos: BlocoDoTexto[] = [];
  let paragrafo: string[] = [];
  const fecharParagrafo = () => {
    if (paragrafo.length) blocos.push({ tipo: 'paragrafo', trechos: trechosDaLinha(paragrafo.join(' ')) });
    paragrafo = [];
  };
  let itemAberto: string | null = null;
  const fecharItem = () => {
    if (itemAberto !== null) blocos.push({ tipo: 'item', trechos: trechosDaLinha(itemAberto) });
    itemAberto = null;
  };
  for (const bruta of texto.replace(/\r\n/g, '\n').split('\n')) {
    const linha = bruta.trim();
    if (linha && itemAberto !== null && /^\s/.test(bruta) && !linha.startsWith('- ')) {
      itemAberto = `${itemAberto} ${linha}`;
      continue;
    }
    if (linha) fecharItem();
    if (!linha) {
      fecharItem();
      fecharParagrafo();
    } else if (linha.startsWith('#')) {
      fecharParagrafo();
      blocos.push({ tipo: 'secao', trechos: trechosDaLinha(linha.replace(/^#+\s*/, '')) });
    } else if (linha.startsWith('- ')) {
      fecharParagrafo();
      itemAberto = linha.slice(2);
    } else {
      paragrafo.push(linha);
    }
  }
  fecharItem();
  fecharParagrafo();
  return blocos;
}
