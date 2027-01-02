/**
 * Renovar a parcela única e adiantar mensalidade: quando oferecer cada ação, o antes e o depois que a API devolve em textos
 * e o corpo da confirmação. Nada é calculado aqui. Sem React.
 */
import type {
  AdiantamentoResponse, AdiantarRequest, CicloDaContratacao, CobrancaGerada, CobrancaResponse, ContratacaoResponse, GrupoDeAbertasDaContratacao,
  RenovacaoResponse, RenovarRequest,
} from '../api/financeiroTipos';
import { rotuloDaPeriodicidade } from './financeiro';
import { centavosParaTela, dataParaTela } from './formatos';
import { rotuloDoMesNumerico } from './mesDaCompetencia';
import type { LinhaDosTermos } from './trocaDePlano';

export const QUANTIDADES_PARA_ADIANTAR = [1, 2, 3, 4, 5, 6] as const;

export const AVISO_DO_ADIANTAMENTO = 'As mensalidades ficam em aberto. Nada é cobrado nem enviado agora.';
export const AVISOS_DEPOIS_DE_ADIANTAR = [
  'Cancelar uma mensalidade adiantada dispensa aquele mês: ela não é gerada de novo.',
  'Pausar a contratação não cancela as adiantadas: elas continuam em aberto, mesmo as do período parado.',
  'Encerrar a contratação sem cobrança de saída mantém essas mensalidades em aberto.',
  'Mensalidade adiantada e paga impede mudar a periodicidade do plano até o período passar.',
] as const;
export const AVISO_DA_RENOVACAO = 'A contratação atual é encerrada e começa um ciclo novo. Nada é cobrado nem enviado agora.';
/** Dar baixa na parcela única já encerrou a contratação. */
export const AVISO_DA_RENOVACAO_PAGA = 'Começa um ciclo novo com o mesmo plano. Nada é cobrado nem enviado agora.';

type DaContratacao = Pick<ContratacaoResponse, 'situacao' | 'periodicidade' | 'inicio' | 'contrato'>;

/** A Kiwify automática só a API sabe: a recusa dela aparece na prévia. */
export const podeAdiantar = (c: Omit<DaContratacao, 'inicio'>) =>
  c.situacao === 'ATIVA' && c.periodicidade !== 'PARCELA_UNICA' && !c.contrato;

/** `hoje` de Brasília. Ciclo que começa hoje ou depois ainda não se renova (é o que a renovação acabou de criar). */
export const podeRenovar = (c: DaContratacao, hoje: string) =>
  c.situacao === 'ATIVA' && c.periodicidade === 'PARCELA_UNICA' && !c.contrato && c.inicio < hoje;

/** Pagar a parcela única encerra a contratação: sem plano vigente, ela se renova se for a última do aluno (a lista vem da mais nova). */
export function pagaParaRenovar(
  contratacoes: readonly ContratacaoResponse[], cobrancas: readonly Pick<CobrancaResponse, 'contratacaoId' | 'tipo' | 'situacao'>[], hoje: string,
): ContratacaoResponse | null {
  const ultima = contratacoes[0];
  if (ultima?.situacao !== 'ENCERRADA' || !podeRenovar({ ...ultima, situacao: 'ATIVA' }, hoje)) return null;
  return cobrancas.some((c) => c.contratacaoId === ultima.id && c.tipo === 'MENSALIDADE' && c.situacao === 'PAGA') ? ultima : null;
}

const CICLO: readonly [string, (c: CicloDaContratacao) => string][] = [
  ['Plano', (c) => c.planoNome],
  ['Periodicidade', (c) => rotuloDaPeriodicidade(c.periodicidade)],
  ['Valor', (c) => centavosParaTela(c.valorCentavos)],
  ['Dia do vencimento', (c) => String(c.diaVencimento)],
  ['Início', (c) => dataParaTela(c.inicio)],
  ['Termina em', (c) => dataParaTela(c.terminoVigencia)],
];

const parcela = (c: CobrancaGerada) => `${centavosParaTela(c.valorCentavos)}, vence ${dataParaTela(c.vencimento)}`;
const linha = (c: CobrancaGerada) => ({ chave: c.competencia, competencia: rotuloDoMesNumerico(c.competencia), parcela: parcela(c) });
const grupo = (g: GrupoDeAbertasDaContratacao) => `${g.quantidade} em aberto, ${centavosParaTela(g.valorCentavos)}`;

export function renovacaoParaTela(r: RenovacaoResponse): { termos: LinhaDosTermos[]; cobranca: string; abertas: string | null } {
  const { quantidade, valorCentavos } = r.abertasQueContinuam;
  return {
    termos: CICLO.map(([rotulo, texto]) => {
      const [antes, depois] = [texto(r.antes), texto(r.depois)];
      return { rotulo, antes, depois, mudou: antes !== depois };
    }),
    cobranca: parcela(r.cobranca),
    abertas: quantidade === 0 ? null
      : `${quantidade} ${quantidade === 1 ? 'cobrança em aberto' : 'cobranças em aberto'} (${centavosParaTela(valorCentavos)}) ${
        quantidade === 1 ? 'continua como está' : 'continuam como estão'}.`,
  };
}

export function adiantamentoParaTela(r: AdiantamentoResponse) {
  return {
    novas: r.novas.map(linha),
    jaEmAberto: r.jaEmAberto.map(linha),
    total: centavosParaTela(r.totalCentavos),
    antes: grupo(r.abertasAntes),
    depois: grupo(r.abertasDepois),
  };
}

export const confirmacaoDoAdiantamento = (pedido: AdiantarRequest, previa: AdiantamentoResponse): AdiantarRequest =>
  ({ ...pedido, primeiraCompetencia: previa.novas[0].competencia });

export const confirmacaoDaRenovacao = (pedido: RenovarRequest, previa: RenovacaoResponse): RenovarRequest =>
  ({ ...pedido, valorCentavos: previa.depois.valorCentavos });
