import type { FinanceiroDoAluno, FormaDeRecebimento } from '../api/financeiroTipos';
import { acaoDeLinkPreferida } from './acessoPausado';
import { rotuloDaAcaoDePagamento, TEXTO_COMBINE_COM_O_TREINADOR, type AcaoDePagamento } from './financeiro';
import { corpoDasFormas, type EstadoDasFormas } from './formasDeRecebimento';
import { somarDias } from './formatos';
import { cobrancaDeExemplo } from './recebimento';

/**
 * "O que o aluno vê" da aba Recebimento (22/12, `docs/planos/previa-do-recebimento-22-12.md`): monta a resposta fictícia do
 * `GET /aluno/financeiro` com as formas que estão na tela (salvas ou não), e quem desenha são as peças da Conta do aluno e da
 * tela de acesso pausado, pelas regras delas. Nada daqui vem de aluno, e a chave Pix e a InfiniteTag nunca entram no exemplo.
 */

export type SituacaoDaPrevia = 'A_VENCER' | 'VENCIDA' | 'PAUSADO' | 'PAGA';

export const SITUACOES_DA_PREVIA: readonly { valor: SituacaoDaPrevia; rotulo: string }[] = [
  { valor: 'A_VENCER', rotulo: 'A vencer' },
  { valor: 'VENCIDA', rotulo: 'Vencida' },
  { valor: 'PAUSADO', rotulo: 'Acesso pausado' },
  { valor: 'PAGA', rotulo: 'Paga' },
];

/** Quando vence a cobrança de exemplo, em dias a partir de hoje. */
const DIAS_ATE_VENCER: Readonly<Record<SituacaoDaPrevia, number>> = { A_VENCER: 5, VENCIDA: -3, PAUSADO: -20, PAGA: -2 };

/** WhatsApp fictício do "Falar com meu treinador": o `GET /eu` do treinador não traz o contato da consultoria, e nada é aberto. */
export const WHATSAPP_DE_EXEMPLO = '45999990000';

/** As formas que estão na tela, com o que a instalação oferece e o que já está pronto para o aluno. */
export interface FormasNaTela {
  estado: EstadoDasFormas;
  /** `configurada`: há uma InfiniteTag válida (salva ou digitada); `undefined` enquanto carrega. */
  infinitePay: { naInstalacao: boolean; configurada: boolean | undefined };
  overtrainingPay: { naInstalacao: boolean; ativa: boolean };
}

const infinitePayVale = (f: FormasNaTela) => f.infinitePay.naInstalacao && f.estado.infinitePay && f.infinitePay.configurada === true;
const overtrainingPayVale = (f: FormasNaTela) => f.overtrainingPay.naInstalacao && f.overtrainingPay.ativa && f.estado.overtrainingPay;

/** O que a API mandaria ao aluno nesta situação (como o `AlunoFinanceiroService`), com dados de exemplo. */
export function financeiroDeExemplo(situacao: SituacaoDaPrevia, f: FormasNaTela, hoje: string): FinanceiroDoAluno & { overtrainingPayDisponivel: boolean; cpfPagadorCadastrado: boolean } {
  const { estado } = f;
  const online = infinitePayVale(f);
  const pay = overtrainingPayVale(f);
  const aberta = { ...cobrancaDeExemplo(hoje, DIAS_ATE_VENCER[situacao]), aceitaLinkProprio: estado.linkProprio };
  const paga = situacao === 'PAGA';
  const formas: FormaDeRecebimento[] = [
    ...(online ? ['INFINITEPAY' as const] : []),
    ...(estado.linkProprio ? ['LINK_PROPRIO' as const] : []),
    // O Pix só vale ligado e com os dados completos, como no salvar.
    ...(estado.pix && corpoDasFormas(estado).ok ? ['PIX' as const] : []),
    'MANUAL',
  ];
  return {
    plano: {
      contratacaoId: 'previa', planoNome: 'Plano mensal', valorCentavos: aberta.valorCentavos, periodicidade: 'MENSAL', situacao: 'ATIVA',
      proximoVencimento: paga ? null : aberta.vencimento,
      linkDePagamento: estado.linkProprio ? 'https://exemplo.invalid' : null,
    },
    abertas: paga ? [] : [aberta],
    historico: paga ? [{ ...aberta, situacao: 'PAGA', vencida: false, forma: online || pay ? 'PIX' : 'PIX_DIRETO', pagoEm: somarDias(hoje, -2) }] : [],
    pagamentoOnline: online,
    formasDePagamento: formas,
    overtrainingPayDisponivel: pay,
    cpfPagadorCadastrado: true,
  };
}

/** "Ver como ficaria": as mesmas formas da tela, com a InfinitePay ligada e configurada. Só exemplo. */
export const comInfinitePayDeExemplo = (f: FormasNaTela): FormasNaTela => ({
  ...f, estado: { ...f.estado, infinitePay: true }, infinitePay: { ...f.infinitePay, configurada: true },
});

/** A comparação "Com a InfinitePay..." só para quem ainda não tem pagamento pelo app (e com a InfinitePay na instalação). */
export const podeCompararComInfinitePay = (f: FormasNaTela): boolean =>
  f.infinitePay.naInstalacao && f.infinitePay.configurada !== undefined && !infinitePayVale(f) && !overtrainingPayVale(f);

export const FALTA_SALVAR_A_INFINITETAG = 'Falta salvar a InfiniteTag para o botão aparecer';
/** InfinitePay ligada sem InfiniteTag: o aluno ainda não vê o botão. */
export const faltaSalvarAInfiniteTag = (f: FormasNaTela): boolean =>
  f.infinitePay.naInstalacao && f.estado.infinitePay && f.infinitePay.configurada === false;

export const FALTA_PIX = 'Pix: preencha os dados do Pix para o aluno ver o código.';
export const FALTA_OVERTRAINING_PAY = 'Overtraining Pay: conclua a homologação e a cobrança teste para o aluno pagar no aplicativo.';

/** As outras formas ligadas que o aluno ainda não vê, e por quê. */
export function oQueFaltaNaPrevia(f: FormasNaTela): string[] {
  return [
    ...(f.overtrainingPay.naInstalacao && f.estado.overtrainingPay && !f.overtrainingPay.ativa ? [FALTA_OVERTRAINING_PAY] : []),
    ...(f.estado.pix && !corpoDasFormas(f.estado).ok ? [FALTA_PIX] : []),
  ];
}

/** O que o leitor de tela ouve no lugar do desenho (as peças de dentro ficam fora do toque, do Tab e do leitor). */
export function resumoDaPrevia(situacao: SituacaoDaPrevia, acoes: readonly AcaoDePagamento[]): string {
  const inicio = `Prévia, ${SITUACOES_DA_PREVIA.find((s) => s.valor === situacao)?.rotulo}: `;
  if (situacao === 'PAGA') return `${inicio}a mensalidade aparece paga no histórico, sem nada a pagar.`;
  if (acoes.length === 0) return `${inicio}${TEXTO_COMBINE_COM_O_TREINADOR}`;
  const principal = situacao === 'PAUSADO' ? acaoDeLinkPreferida(acoes) : null;
  return `${inicio}botões ${acoes.map((a) => (a === principal ? 'Pagar agora' : rotuloDaAcaoDePagamento(a, acoes))).join(', ')}.`;
}
