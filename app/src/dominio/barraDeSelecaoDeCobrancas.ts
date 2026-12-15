import type { CobrancaResponse } from '../api/financeiroTipos';
import { ajusteNaFolha } from './ajusteDeCobranca';
import { contagemDoLote, podeCancelarCobranca, podeCopiarLink, podeRegistrarPagamento, problemaDoLote, totalDoLote } from './financeiro';
import { centavosParaTela } from './formatos';
import { ehCobradaPelaKiwify } from './kiwify';
import { motivoDeLoteComAlunosDiferentes, motivoDeRenegociarDesabilitado, motivoDeRenegociarOLoteDesabilitado, podeRenegociar } from './renegociar';

/**
 * Barra de seleção das Cobranças (D18, `docs/planos/folha-da-cobranca.md`): à esquerda a contagem e a soma das marcadas; à
 * direita as ações sobre elas, sempre nesta ordem, a principal primeiro e "Cancelar" (perigo) por último, depois de um
 * divisor. Ação que não existe para a consultoria não aparece (link sem recebimento online, exportar com a trava "Só os
 * próprios alunos"); ação que existe mas não vale agora fica desabilitada com o motivo. O que não cabe na largura vai para
 * "Mais", nunca com "Cancelar" como primeiro item do menu.
 */

export type ChaveDaAcaoDaBarra = 'REGISTRAR' | 'LINKS' | 'WHATSAPP' | 'RENEGOCIAR' | 'EXPORTAR' | 'CANCELAR';

export interface AcaoDaBarra {
  chave: ChaveDaAcaoDaBarra;
  rotulo: string;
  /** Por que está desabilitada; `null` = habilitada. */
  motivo: string | null;
}

export interface ResumoDaSelecao {
  /** "3 cobranças selecionadas". */
  contagem: string;
  /** "3 selecionadas", na barra compacta do rodapé. */
  curta: string;
  /** Soma exata dos valores mostrados, em centavos inteiros, já formatada ("R$ 450,00"). */
  total: string;
}

export function resumoDaSelecao(lote: readonly Pick<CobrancaResponse, 'valorCentavos'>[]): ResumoDaSelecao {
  const n = lote.length;
  return { contagem: contagemDoLote(n), curta: n === 1 ? '1 selecionada' : `${n} selecionadas`, total: centavosParaTela(totalDoLote(lote)) };
}

export function acoesDaBarra(
  lote: readonly CobrancaResponse[],
  { comLink, comExportar }: { comLink: boolean; comExportar: boolean },
): AcaoDaBarra[] {
  const problema = problemaDoLote(lote.length);
  const acoes: (AcaoDaBarra | false)[] = [
    { chave: 'REGISTRAR', rotulo: `Registrar pagamento (${lote.length})`, motivo: problema },
    comLink && { chave: 'LINKS', rotulo: 'Gerar links', motivo: problema },
    { chave: 'WHATSAPP', rotulo: 'Lembrar no WhatsApp', motivo: problema },
    { chave: 'RENEGOCIAR', rotulo: 'Renegociar', motivo: problema ?? motivoDeRenegociarOLoteDesabilitado(lote) ?? motivoDeLoteComAlunosDiferentes(lote) },
    comExportar && { chave: 'EXPORTAR', rotulo: 'Exportar', motivo: problema },
    { chave: 'CANCELAR', rotulo: 'Cancelar', motivo: problema },
  ];
  return acoes.filter((a): a is AcaoDaBarra => !!a);
}

/** O que fica à vista na barra e o que vai para o "Mais". */
export interface ArranjoDaBarra {
  /** A contagem e as ações numa linha só (senão as ações descem para a linha de baixo, na largura toda). */
  umaLinha: boolean;
  visiveis: AcaoDaBarra[];
  mais: AcaoDaBarra[];
}

const VAO = 8;
/** O divisor antes do "Cancelar" (1 px) e o vão a mais que ele pede. */
const DIVISOR = 1 + VAO;
/**
 * Largura estimada de um botão da barra (Geist semibold 15: uns 8,2 px por letra, 16 de recuo de cada lado e a borda),
 * escalada pelo tamanho do texto da pessoa. Uma estimativa folgada: errar para o "Mais" é melhor que quebrar a fila.
 */
export const larguraDoBotao = (rotulo: string, fator = 1): number => Math.ceil(rotulo.length * 8.2 * fator) + 34;
/** O "Mais" com a seta: "Mais", o ícone de 18 e o vão dele. */
export const larguraDoMais = (fator = 1): number => Math.ceil((4 * 8.2 + 26) * fator) + 34;
/** A contagem com a soma numa linha e, embaixo, "Limpar seleção" e "Selecionar todas desta página" pequenos. */
export const larguraDaContagem = (fator = 1): number => Math.ceil(360 * fator);

const larguraDas = (acoes: readonly AcaoDaBarra[], fator: number): number =>
  acoes.reduce((soma, a, i) => soma + larguraDoBotao(a.rotulo, fator) + (i > 0 ? VAO : 0) + (a.chave === 'CANCELAR' && i > 0 ? DIVISOR : 0), 0);

/**
 * Quantas cabem em `largura` (px), na ordem: todas, ou as primeiras que couberem junto do "Mais" (a principal sempre fica).
 * Se só o "Cancelar" sobraria para o menu, ele leva junto a anterior: o primeiro item do "Mais" nunca é o destrutivo.
 */
export function dividirAcoes(acoes: readonly AcaoDaBarra[], largura: number, fator = 1): { visiveis: AcaoDaBarra[]; mais: AcaoDaBarra[] } {
  if (larguraDas(acoes, fator) <= largura) return { visiveis: [...acoes], mais: [] };
  const mais = larguraDoMais(fator) + VAO;
  let k = 1;
  while (k < acoes.length - 1 && larguraDas(acoes.slice(0, k + 1), fator) + mais <= largura) k += 1;
  if (acoes[k]?.chave === 'CANCELAR' && k === acoes.length - 1 && k > 1) k -= 1;
  return { visiveis: acoes.slice(0, k), mais: acoes.slice(k) };
}

/**
 * A barra inteira medida (`largura`, px): com espaço para a contagem e todas as ações, uma linha só; senão as ações vão para
 * a linha de baixo e dividem a largura toda. `compacta` (a barra flutuante do rodapé): só a principal à vista e o resto no "Mais".
 */
export function arranjoDaBarra(acoes: readonly AcaoDaBarra[], largura: number, fator = 1, compacta = false): ArranjoDaBarra {
  if (compacta) return { umaLinha: true, visiveis: acoes.slice(0, 1), mais: acoes.slice(1) };
  const aoLado = largura - larguraDaContagem(fator) - 2 * VAO;
  if (larguraDas(acoes, fator) <= aoLado) return { umaLinha: true, visiveis: [...acoes], mais: [] };
  return { umaLinha: false, ...dividirAcoes(acoes, largura, fator) };
}

// ---- O ⋯ de cada linha ----

export type AcaoDaLinha = 'REGISTRAR' | 'WHATSAPP' | 'LINK' | 'VENCIMENTO' | 'RENEGOCIAR' | 'CANCELAR';

/**
 * As ações de uma cobrança no ⋯ da linha, nesta ordem, pelas mesmas regras do detalhe (`podeRegistrarPagamento`,
 * `podeCopiarLink`, `ajusteNaFolha`, `podeRenegociar`, `podeCancelarCobranca`): a que não se aplica não aparece; "Mudar
 * vencimento" e "Renegociar" que existem mas não valem agora vêm com o motivo. O link fica fora na cobrança da Kiwify (a API
 * recusaria com `COBRANCA_AUTOMATICA`) e sem recebimento online. Só para quem tem `FINANCEIRO_ALTERAR` (quem chama decide).
 */
export function acoesDaLinha(c: CobrancaResponse, { comLink }: { comLink: boolean }): { chave: AcaoDaLinha; motivo: string | null }[] {
  const ajuste = ajusteNaFolha(c, true);
  const lista: ({ chave: AcaoDaLinha; motivo: string | null } | false)[] = [
    podeRegistrarPagamento(c) && { chave: 'REGISTRAR', motivo: null },
    c.situacao === 'ABERTA' && { chave: 'WHATSAPP', motivo: null },
    comLink && podeCopiarLink(c, true) && !ehCobradaPelaKiwify(c) && { chave: 'LINK', motivo: null },
    !!ajuste && { chave: 'VENCIMENTO', motivo: ajuste.vencimentoPermitido ? null : ajuste.motivo },
    podeRenegociar(c) && { chave: 'RENEGOCIAR', motivo: motivoDeRenegociarDesabilitado(c) },
    podeCancelarCobranca(c) && { chave: 'CANCELAR', motivo: null },
  ];
  return lista.filter((a): a is { chave: AcaoDaLinha; motivo: string | null } => !!a);
}
