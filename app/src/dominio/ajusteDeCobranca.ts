import { codigoApi, erroDeConexao, errosPorCampo, mensagemApi } from '@plataforma/web';

import type { CobrancaResponse, DescontoRequest, PreviaDoDesconto } from '../api/financeiroTipos';
import { LIMITES } from './financeiro';
import { centavosDaTela, centavosParaTela, dataDaTela, dataParaTela } from './formatos';
import { somarMeses } from './saidaDoPlano';

/**
 * Ajustes de uma cobrança em aberto (item 5 de `docs/planos/inadimplencia.md`, D4): mudar o vencimento e dar desconto, com
 * `FINANCEIRO_ALTERAR`. Regra de ouro do financeiro: o app NUNCA calcula o valor final; o desconto passa pela prévia do
 * servidor (`POST /cobrancas/{id}/desconto/previa`). O motivo é opcional, até 300, e só sai no corpo do pedido: nunca é
 * mostrado em lugar nenhum, nem ao aluno.
 */

export const LIMITE_DO_MOTIVO_DO_AJUSTE = LIMITES.motivo;
/** Espera depois da última tecla antes de pedir a prévia do desconto. */
export const ATRASO_DA_PREVIA_MS = 400;
/** `ajuste.permitido` falso sem o texto da API (não deveria acontecer): ainda assim o motivo fica escrito. */
export const MOTIVO_AJUSTE_SEM_TEXTO = 'Esta cobrança não pode ser ajustada agora.';

export interface AjusteNaFolha {
  /** "Mudar vencimento" sempre aparece; habilitado só com `ajuste.permitido`. */
  vencimentoPermitido: boolean;
  /** "Dar desconto" só aparece quando a API deixa (`descontoPermitido`): nunca um botão que só responderia 409. */
  mostraDesconto: boolean;
  /** A linha escrita uma vez no grupo: por que o vencimento não muda ou, só o desconto indisponível, por que não há desconto. */
  motivo: string | null;
}

/**
 * O grupo "Ajustar a cobrança": só com `FINANCEIRO_ALTERAR`, só na cobrança ABERTA e só quando a API disse se pode (`ajuste`
 * ausente: nada aparece). `null` = esconder o grupo. Vencimento e desconto têm cada um o seu `permitido` (a parcela de
 * contrato fechado ou de acordo muda só o vencimento); o vencimento indisponível nunca fica sem o motivo escrito.
 */
export function ajusteNaFolha(cobranca: Pick<CobrancaResponse, 'situacao' | 'ajuste'>, podeAlterar: boolean): AjusteNaFolha | null {
  if (!podeAlterar || cobranca.situacao !== 'ABERTA' || !cobranca.ajuste) return null;
  const { permitido, motivo, descontoPermitido, descontoMotivo } = cobranca.ajuste;
  return {
    vencimentoPermitido: permitido,
    mostraDesconto: descontoPermitido,
    motivo: !permitido ? motivo?.trim() || MOTIVO_AJUSTE_SEM_TEXTO : !descontoPermitido ? descontoMotivo?.trim() || null : null,
  };
}

// ---- Mudar vencimento ----

/** O último dia aceito: hoje (Brasília) + 1 ano, preso ao fim do mês como o `plusYears` da API. */
export const limiteDoNovoVencimento = (hoje: string): string => somarMeses(hoje, 12);

export interface VencimentoValidado {
  iso: string | null;
  erro: string | null;
}

/** A nova data (`DD/MM/AAAA`): obrigatória, de hoje (Brasília) até 1 ano à frente e diferente da atual (a API dá 422 nos três). */
export function validarNovoVencimento(texto: string, atual: string, hoje: string): VencimentoValidado {
  const iso = dataDaTela(texto);
  if (iso === null) return { iso: null, erro: 'Informe a nova data de vencimento.' };
  if (iso === undefined) return { iso: null, erro: 'Data inválida. Use DD/MM/AAAA.' };
  if (iso < hoje) return { iso: null, erro: 'A nova data não pode ser antes de hoje.' };
  const limite = limiteDoNovoVencimento(hoje);
  if (iso > limite) return { iso: null, erro: `A nova data pode ir até ${dataParaTela(limite)}, um ano à frente.` };
  if (iso === atual.slice(0, 10)) return { iso: null, erro: 'Escolha uma data diferente do vencimento atual.' };
  return { iso, erro: null };
}

export const resumoDoVencimento = (atual: string, novo: string): string => `Vence em ${dataParaTela(atual)} → ${dataParaTela(novo)}`;

export const avisoDoVencimentoMudado = (cobranca: Pick<CobrancaResponse, 'vencimento'>): string =>
  `Vencimento mudado para ${dataParaTela(cobranca.vencimento)}.`;

// ---- Dar desconto ----

export type ModoDoDesconto = 'VALOR' | 'PERCENTUAL';

export const OPCOES_DO_MODO: readonly { valor: ModoDoDesconto; rotulo: string }[] = [
  { valor: 'VALOR', rotulo: 'Valor (R$)' },
  { valor: 'PERCENTUAL', rotulo: 'Percentual (%)' },
];

export const MENSAGEM_PERCENTUAL = 'Use um percentual de 0,01 a 100, com até 2 casas.';

/**
 * Percentual digitado ("10", "12,5", "0,01") → número com até 2 casas, de 0,01 a 100. Lido em centésimos inteiros (nada de
 * `parseFloat` com sobra). Vazio → `null`; fora da faixa ou com 3 casas → `undefined`.
 */
export function percentualDaTela(texto: string): number | null | undefined {
  const t = texto.trim().replace(/\s*%$/, '');
  if (!t) return null;
  const m = /^(\d{1,3})(?:[,.](\d{1,2}))?$/.exec(t);
  if (!m) return undefined;
  const centesimos = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  if (centesimos < 1 || centesimos > 10_000) return undefined;
  return centesimos / 100;
}

export interface DescontoDigitado {
  /** O corpo da prévia (exatamente um dos dois campos); `null` = vazio ou inválido, e nada é pedido. */
  corpo: DescontoRequest | null;
  /** Por que o texto não serve; `null` com o campo vazio (não é erro, só não há o que calcular). */
  erro: string | null;
}

/** O que foi digitado no modo escolhido vira o corpo da prévia e do desconto. O valor vem da máscara de centavos. */
export function descontoDigitado(modo: ModoDoDesconto, texto: string): DescontoDigitado {
  if (!texto.trim()) return { corpo: null, erro: null };
  if (modo === 'VALOR') {
    const valorCentavos = centavosDaTela(texto);
    return valorCentavos === null ? { corpo: null, erro: 'Valor inválido. Use reais, por exemplo 10,00.' } : { corpo: { valorCentavos }, erro: null };
  }
  const percentual = percentualDaTela(texto);
  return typeof percentual === 'number' ? { corpo: { percentual }, erro: null } : { corpo: null, erro: MENSAGEM_PERCENTUAL };
}

/** Identifica a entrada da prévia: a prévia só vale para a mesma chave (e o "Dar desconto" só habilita assim). */
export const chaveDoDesconto = (corpo: DescontoRequest): string =>
  corpo.valorCentavos !== undefined ? `V:${corpo.valorCentavos}` : `P:${corpo.percentual ?? ''}`;

/** As três linhas da prévia, como o servidor mandou (a tela não soma nem subtrai nada). */
export function linhasDaPrevia(previa: PreviaDoDesconto): { rotulo: string; valor: string; final: boolean }[] {
  return [
    { rotulo: 'Valor atual', valor: centavosParaTela(previa.valorAtualCentavos), final: false },
    { rotulo: 'Desconto', valor: `−${centavosParaTela(previa.descontoCentavos)}`, final: false },
    { rotulo: 'Valor final', valor: centavosParaTela(previa.valorFinalCentavos), final: true },
  ];
}

/** "Valor atual R$ X · Desconto R$ Y · Valor final R$ Z", para a confirmação. */
export const textoDaPrevia = (previa: PreviaDoDesconto): string =>
  `Valor atual ${centavosParaTela(previa.valorAtualCentavos)} · Desconto ${centavosParaTela(previa.descontoCentavos)} · Valor final ${centavosParaTela(previa.valorFinalCentavos)}`;

export const avisoDoDescontoDado = (cobranca: Pick<CobrancaResponse, 'valorCentavos'>): string =>
  `Desconto dado. A cobrança passou a ${centavosParaTela(cobranca.valorCentavos)}.`;

// ---- Comum ----

/** O motivo vai só se a pessoa escreveu algo (o tipo é `motivo?: string`: em branco, o campo nem vai). */
export const motivoParaEnvio = (texto: string): { motivo?: string } => {
  const motivo = texto.trim();
  return motivo ? { motivo } : {};
};

export type ErroDoAjuste =
  /** A cobrança mudou ou já não está aberta: a lista recarrega e a folha fecha. */
  | { tipo: 'recarregar'; mensagem: string }
  /** A mensagem da API no campo (`principal` = a data ou o desconto). `indisponivel`: a lista recarrega (o ajuste deixou de valer). */
  | { tipo: 'campo'; campo: 'principal' | 'motivo'; mensagem: string; indisponivel: boolean }
  /** Rede, 5xx, 403: a frase fica na folha. */
  | { tipo: 'geral'; mensagem: string };

export const AVISO_DE_CONFLITO_DO_AJUSTE = 'A cobrança foi alterada em outro lugar. Recarregamos para você conferir.';
const MENSAGEM_NAO_ABERTA = 'Esta cobrança não está mais em aberto. Recarregamos para você conferir.';

function statusDoErro(erro: unknown): number | null {
  return typeof erro === 'object' && erro !== null && 'status' in erro && typeof (erro as { status: unknown }).status === 'number'
    ? (erro as { status: number }).status : null;
}

/** Erros de `mudarVencimento`, `previaDoDesconto` e `darDesconto`, pelo código (nunca pelo texto). */
export function traduzirErroDoAjuste(erro: unknown, fase: 'previa' | 'confirmar'): ErroDoAjuste {
  const codigo = codigoApi(erro);
  if (codigo === 'CONFLITO_EDICAO') return { tipo: 'recarregar', mensagem: AVISO_DE_CONFLITO_DO_AJUSTE };
  if (codigo === 'COBRANCA_NAO_ABERTA' || statusDoErro(erro) === 404) return { tipo: 'recarregar', mensagem: MENSAGEM_NAO_ABERTA };
  if (codigo === 'AJUSTE_INDISPONIVEL') {
    return { tipo: 'campo', campo: 'principal', mensagem: mensagemApi(erro, MOTIVO_AJUSTE_SEM_TEXTO), indisponivel: true };
  }
  if (codigo === 'AJUSTE_INVALIDO') {
    const campos = errosPorCampo(erro);
    if (campos.motivo) return { tipo: 'campo', campo: 'motivo', mensagem: campos.motivo, indisponivel: false };
    const outro = Object.values(campos)[0];
    return { tipo: 'campo', campo: 'principal', mensagem: outro ?? mensagemApi(erro, 'Confira os dados do ajuste.'), indisponivel: false };
  }
  // Sem resposta o ajuste pode ter sido gravado: repetir manda a mesma `versao`, e o servidor responde conflito (recarrega) em vez de ajustar duas vezes.
  if (erroDeConexao(erro)) return { tipo: 'geral', mensagem: 'Sem conexão com o servidor. Confira a internet e tente de novo.' };
  return { tipo: 'geral', mensagem: mensagemApi(erro, fase === 'previa' ? 'Não foi possível calcular o valor final agora. Tente de novo.' : 'Não foi possível salvar o ajuste. Tente de novo.') };
}
