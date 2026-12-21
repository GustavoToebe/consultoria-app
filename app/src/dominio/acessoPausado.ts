import { ErroApi } from '@plataforma/web';

import type { CobrancaDoAluno } from '../api/financeiroTipos';
import { MENSAGEM_DO_ACESSO_PAUSADO } from './contatoDaConsultoria';
import type { AcaoDePagamento } from './financeiro';
import { centavosParaTela } from './formatos';
import { rotuloDoMesNumerico } from './mesDaCompetencia';

/** Código que a API devolve (403) em qualquer rota do aluno fora da whitelist quando o acesso está pausado por atraso. */
export const CODIGO_ACESSO_PAUSADO = 'ACESSO_PAUSADO_POR_ATRASO';

/**
 * O erro é o "acesso do aluno pausado por atraso" (403 `ACESSO_PAUSADO_POR_ATRASO`)?
 * O cliente avisa a sessão, que marca `acessoPausado: true` no perfil sem deslogar o aluno, levando-o à tela de regularização.
 */
export function ehAcessoPausado(erro: unknown): boolean {
  return erro instanceof ErroApi && erro.status === 403 && erro.codigo === CODIGO_ACESSO_PAUSADO;
}

/**
 * Ordena cobranças em aberto na tela de acesso pausado: as vencidas aparecem primeiro, e dentro de cada grupo pelo
 * vencimento mais antigo primeiro.
 */
export function ordenarCobrancasParaRegularizacao<T extends { vencida: boolean; vencimento: string }>(cobrancas: readonly T[]): T[] {
  return [...cobrancas].sort((a, b) => {
    if (a.vencida !== b.vencida) return a.vencida ? -1 : 1;
    return a.vencimento.localeCompare(b.vencimento);
  });
}

// ---- Tela "Seu acesso está pausado" (21/12, `docs/planos/acesso-pausado-do-aluno-21-12.md`) ----

type CobrancaDaTela = Pick<CobrancaDoAluno, 'id' | 'situacao' | 'vencida' | 'vencimento' | 'valorCentavos' | 'competencia' | 'cobrancaAutomatica'>;

/**
 * A cobrança segura a pausa? Espelha `RegraDaPausaAutomatica.maisAntigaVencida` (usada por `PagamentosDoAluno.reativarSeQuitou`):
 * em aberto, vencida (a API decide) e não cobrada pela Kiwify, cuja baixa depende de um webhook que o aluno não controla.
 * A de saída vencida também segura (o servidor não a tira).
 */
export function bloqueiaOAcesso(c: Pick<CobrancaDaTela, 'situacao' | 'vencida' | 'cobrancaAutomatica'>): boolean {
  return c.situacao === 'ABERTA' && c.vencida && c.cobrancaAutomatica !== 'KIWIFY';
}

/**
 * As duas listas da tela e o total para liberar: `vencidas` são só as que seguram a pausa (a mais antiga primeiro) e o total
 * soma só elas, em centavos; `proximas` são as outras em aberto (a vencer e a da Kiwify), que não bloqueiam.
 */
export function cobrancasDoAcessoPausado<T extends CobrancaDaTela>(abertas: readonly T[]): { vencidas: T[]; proximas: T[]; totalCentavos: number } {
  const ordenadas = ordenarCobrancasParaRegularizacao(abertas.filter((c) => c.situacao === 'ABERTA'));
  const vencidas = ordenadas.filter(bloqueiaOAcesso);
  const proximas = ordenadas.filter((c) => !bloqueiaOAcesso(c));
  return { vencidas, proximas, totalCentavos: vencidas.reduce((soma, c) => soma + c.valorCentavos, 0) };
}

export const textoDaQuantidadeDeVencidas = (n: number): string => `${n} ${n === 1 ? 'cobrança vencida' : 'cobranças vencidas'}`;

const diasDeHojeAte = (hoje: string, data: string) => Math.round((Date.parse(data.slice(0, 10)) - Date.parse(hoje.slice(0, 10))) / 86_400_000);

/** Selo vermelho da vencida, pelo dia de Brasília (`hoje` = `hojeEmBrasilia()`): "Vencida há 87 dias", "há 1 dia", "hoje". */
export function seloDaVencida(vencimento: string, hoje: string): string {
  const dias = -diasDeHojeAte(hoje, vencimento);
  if (dias <= 0) return 'Vencida hoje';
  return `Vencida há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

/**
 * Selo neutro da próxima (quem espera é o aluno: neutro, sem âmbar). A da Kiwify se paga sozinha: "Cobrança automática", só onde
 * o "Pagar" existe (`podePagar`; no celular sem a chave da loja o app não cita forma de pagamento, D16). A da Kiwify já vencida,
 * que não bloqueia, diz há quanto tempo venceu.
 */
export function seloDaProxima(c: Pick<CobrancaDaTela, 'vencimento' | 'cobrancaAutomatica'>, hoje: string, podePagar = true): string {
  if (c.cobrancaAutomatica === 'KIWIFY' && podePagar) return 'Cobrança automática';
  const dias = diasDeHojeAte(hoje, c.vencimento);
  if (dias < 0) return `Venceu há ${-dias} ${dias === -1 ? 'dia' : 'dias'}`;
  if (dias === 0) return 'Vence hoje';
  if (dias === 1) return 'Vence amanhã';
  return `Vence em ${dias} dias`;
}

/**
 * Texto pronto do WhatsApp com o mês de cada vencida (a competência; a avulsa não tem e vale o mês do vencimento):
 * "Oi! Meu acesso está pausado e quero regularizar a cobrança de 09/2026." Sem vencida, a frase sem o mês.
 */
export function mensagemDoAcessoPausado(vencidas: readonly Pick<CobrancaDaTela, 'competencia' | 'vencimento'>[]): string {
  const meses = [...new Set(vencidas.map((c) => rotuloDoMesNumerico(c.competencia ?? c.vencimento)))];
  if (meses.length === 0) return MENSAGEM_DO_ACESSO_PAUSADO;
  const lista = meses.length === 1 ? meses[0] : `${meses.slice(0, -1).join(', ')} e ${meses[meses.length - 1]}`;
  return `${MENSAGEM_DO_ACESSO_PAUSADO.slice(0, -1)} ${meses.length === 1 ? 'a cobrança' : 'as cobranças'} de ${lista}.`;
}

/** As ações que abrem um pagamento (link ou checkout), na ordem de preferência. O Pix copia e cola vai à chave do treinador: não é link. */
const ACOES_DE_LINK = ['PAGAR_OVERTRAINING_PAY', 'PAGAR_INFINITEPAY', 'PAGAR_LINK_PROPRIO'] as const;
export type AcaoDeLink = (typeof ACOES_DE_LINK)[number];

/** A ação de link preferida de uma cobrança (`acoesDePagamentoDoAluno`); nenhuma = `null`. */
export function acaoDeLinkPreferida(acoes: readonly AcaoDePagamento[]): AcaoDeLink | null {
  return ACOES_DE_LINK.find((a) => acoes.includes(a)) ?? null;
}

/**
 * A ação principal da tela: `pagar` quando alguma vencida tem link de pagamento nesta plataforma (cada uma com a sua ação
 * preferida, a mais antiga primeiro); `contato` quando nenhuma tem (o treinador registra à mão, ou o celular não pode pagar:
 * "Falar com meu treinador"); `verificar` sem vencida que bloqueia (o servidor ainda não destravou).
 */
export type AcaoPrincipalDoPausado =
  | { tipo: 'pagar'; porCobranca: { id: string; acao: AcaoDeLink }[] }
  | { tipo: 'contato' }
  | { tipo: 'verificar' };

export function acaoPrincipalDoPausado(vencidas: readonly { id: string; acoes: readonly AcaoDePagamento[] }[]): AcaoPrincipalDoPausado {
  if (vencidas.length === 0) return { tipo: 'verificar' };
  const porCobranca = vencidas.flatMap((c) => {
    const acao = acaoDeLinkPreferida(c.acoes);
    return acao ? [{ id: c.id, acao }] : [];
  });
  return porCobranca.length > 0 ? { tipo: 'pagar', porCobranca } : { tipo: 'contato' };
}

/** "Já paguei · verificar" no celular sem o "Pagar" (regra das lojas, D16): só informa, sem citar pagamento. */
export const AVISO_AINDA_PAUSADO_SEM_PAGAR = 'O acesso continua pausado: ainda há cobrança vencida em aberto. Verifique de novo em alguns instantes.';

/**
 * O que dizer quando a verificação volta ainda pausada, pelo meio que a tela ofereceu (o app não sabe por onde o aluno
 * pagou). Overtraining Pay e InfinitePay são Pix ou cartão e confirmam sozinhos em minutos (o app não tem boleto: a fatura
 * do Asaas é Pix ou cartão); link do treinador, Pix na chave dele e o combinado ele confirma à mão.
 */
export function avisoAoVerificar(acoesDasVencidas: readonly (readonly AcaoDePagamento[])[], podePagar: boolean): string {
  if (!podePagar) return AVISO_AINDA_PAUSADO_SEM_PAGAR;
  const automatico = acoesDasVencidas.some((a) => a.includes('PAGAR_OVERTRAINING_PAY') || a.includes('PAGAR_INFINITEPAY'));
  const manual = acoesDasVencidas.length === 0
    || acoesDasVencidas.some((a) => !a.includes('PAGAR_OVERTRAINING_PAY') && !a.includes('PAGAR_INFINITEPAY'))
    || acoesDasVencidas.some((a) => a.includes('PAGAR_LINK_PROPRIO') || a.includes('COPIAR_PIX'));
  const inicio = 'Ainda não recebemos a confirmação.';
  const doTreinador = 'Seu treinador confirma o pagamento feito direto a ele quando receber, e o acesso volta sozinho.';
  if (!automatico) return `${inicio} ${doTreinador}`;
  const online = 'Pagamentos por Pix ou cartão costumam ser confirmados em minutos.';
  return manual ? `${inicio} ${online} ${doTreinador}` : `${inicio} ${online}`;
}

/**
 * Aviso prévio da pausa automática (`avisoDePausa` do `GET /aluno/financeiro`, 3 dias antes): o mesmo texto no item de "Suas
 * pendências" e no topo do "Meu plano". Só informa (regra das lojas: nada de "pague", link nem "fale com o treinador"), então
 * vale igual no celular com a chave de pagamento desligada. `diasRestantes` 0 (ou menos, se a rotina ainda não rodou) = "hoje".
 */
export function textoDoAvisoDePausa(aviso: { diasRestantes: number; valorCentavos: number }): string {
  const quando = aviso.diasRestantes <= 0 ? 'hoje' : `em ${aviso.diasRestantes} ${aviso.diasRestantes === 1 ? 'dia' : 'dias'}`;
  return `Seu acesso será pausado ${quando} se a mensalidade de ${centavosParaTela(aviso.valorCentavos)} não for paga`;
}
