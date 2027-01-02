/**
 * Troca de plano da contratação: o antes e o depois que a API devolve (na prévia e na troca), em textos para a tela. Nada é
 * calculado aqui. Sem React.
 */
import type { EfeitoDaTroca, MudancaNaCobranca, TermosDaContratacao, TrocaDePlanoResponse } from '../api/financeiroTipos';
import { rotuloDaPeriodicidade } from './financeiro';
import { centavosParaTela, dataParaTela } from './formatos';
import { rotuloDoMesNumerico } from './mesDaCompetencia';
import { MESES } from './planosComerciais';
import { somarMeses } from './saidaDoPlano';

export const EFEITOS_DA_TROCA: readonly { valor: EfeitoDaTroca; rotulo: string; ajuda: string }[] = [
  { valor: 'PROXIMO_CICLO', rotulo: 'No próximo ciclo', ajuda: 'A mensalidade do ciclo em curso fica como está.' },
  { valor: 'IMEDIATO', rotulo: 'Agora', ajuda: 'A mensalidade em aberto do ciclo em curso também muda.' },
];

/** Vale nos dois efeitos: só o valor espera o ciclo. */
export const AVISO_DO_ACESSO = 'O que o plano inclui (treino e dieta) muda assim que você confirmar.';
export const AVISO_DAS_INTOCADAS = 'Cobranças pagas e vencidas não mudam.';

export interface LinhaDosTermos { rotulo: string; antes: string; depois: string; mudou: boolean }
export interface LinhaDaTroca { chave: string; competencia: string; acao: string; antes: string; depois: string; detalhe: string | null }

const simNao = (v: boolean) => (v ? 'Sim' : 'Não');

const TERMOS: readonly [string, (t: TermosDaContratacao) => string][] = [
  ['Plano', (t) => t.planoNome],
  ['Periodicidade', (t) => rotuloDaPeriodicidade(t.periodicidade)],
  ['Valor', (t) => centavosParaTela(t.valorCentavos)],
  ['Dia do vencimento', (t) => String(t.diaVencimento)],
  ['Tempo mínimo até', (t) => dataParaTela(t.minimoAte) || '—'],
  ['Inclui treino', (t) => simNao(t.incluiTreino)],
  ['Inclui dieta', (t) => simNao(t.incluiDieta)],
];

const ACOES: Record<MudancaNaCobranca['acao'], string> = { REFEITA: 'Refeita', CANCELADA: 'Cancelada', CRIADA: 'Nova', MANTIDA: 'Não muda' };
const MOTIVOS: Record<NonNullable<MudancaNaCobranca['motivo']>, string> = {
  CICLO_EM_CURSO: 'É do ciclo em curso.',
  COM_DESCONTO: 'Tem desconto.',
  PAGA_EM_PARTE: 'Já recebeu parte do pagamento.',
  SEM_MUDANCA: 'Mesmo valor e vencimento.',
};

const parcela = (valor: number | null, vencimento: string | null) =>
  valor === null ? '—' : `${centavosParaTela(valor)}, vence ${dataParaTela(vencimento)}`;

export function trocaParaTela(r: TrocaDePlanoResponse): { termos: LinhaDosTermos[]; cobrancas: LinhaDaTroca[] } {
  return {
    termos: TERMOS.map(([rotulo, texto]) => {
      const [antes, depois] = [texto(r.antes), texto(r.depois)];
      return { rotulo, antes, depois, mudou: antes !== depois };
    }),
    cobrancas: r.cobrancas.map((c) => ({
      chave: c.cobrancaId ?? `nova-${c.competencia}`,
      competencia: rotuloDoMesNumerico(c.competencia),
      acao: ACOES[c.acao],
      antes: parcela(c.valorAntesCentavos, c.vencimentoAntes),
      depois: parcela(c.valorDepoisCentavos, c.vencimentoDepois),
      detalhe: c.motivo ? MOTIVOS[c.motivo] : c.pagamentoGeradoDeixaDeValer ? 'O link antigo sai do app; se for pago, pode ir para Para conferir.' : null,
    })),
  };
}

/**
 * A primeira cobrança do plano novo que fica além de um período dele (o ano cancelado à mão e a troca para o mensal; o trimestre
 * ainda em curso): sem o aviso, a data passaria despercebida no meio da lista. Nula no caso comum.
 */
export function avisoDaPrimeiraDistante(r: TrocaDePlanoResponse, hoje: string): { titulo: string; texto: string } | null {
  const primeira = r.cobrancas.find((c) => c.acao === 'CRIADA' || c.acao === 'REFEITA');
  if (!primeira || primeira.competencia <= somarMeses(hoje, MESES[r.depois.periodicidade] ?? 1)) return null;
  return {
    titulo: `A primeira cobrança do plano novo será em ${rotuloDoMesNumerico(primeira.competencia)}`,
    texto: `Ela vence em ${dataParaTela(primeira.vencimentoDepois)}. Até lá, nenhuma cobrança do plano novo é criada.`,
  };
}
