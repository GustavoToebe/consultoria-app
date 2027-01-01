import { requisicao } from './cliente';

/**
 * Plano que a consultoria pode assinar (`GET /minha-conta/planos`, `CONTA_LER`). Os valores vêm da Central, em reais como o
 * `MinhaConta.valor`; o app nunca escreve preço. Limite nulo = sem limite. `baseAnual` existe no contrato, mas o anual ainda
 * não é oferecido (a Central responde `ANUAL_INDISPONIVEL`): o app não o mostra.
 */
export interface PlanoAssinavel {
  codigo: string;
  nome: string;
  baseMensal: number;
  baseAnual: number | null;
  valorPorAluno: number;
  limiteAlunos: number | null;
  limiteEquipe: number | null;
  funcionalidades: string[];
}

/** Corpo de `POST /minha-conta/assinatura`. Só `MENSAL` por enquanto; `documento` só quando a API pediu (`DOCUMENTO_OBRIGATORIO`). */
export interface PedidoDeAssinatura {
  planoCodigo: string;
  periodicidade: 'MENSAL';
  documento?: string;
  aceiteTermos: true;
}

/** A cobrança criada pela assinatura; o pagamento segue pelos fluxos da Minha conta (Pix no app ou a página do Asaas). */
export interface CobrancaDaAssinatura {
  cobrancaId: string;
  valor: number;
  vencimento: string;
  descricao: string;
}

export function planosAssinaveis(): Promise<PlanoAssinavel[]> {
  return requisicao<PlanoAssinavel[]>('/minha-conta/planos', { semCache: true });
}

/**
 * Cria a assinatura e a primeira cobrança. A `chave` (`Idempotency-Key`) é a mesma enquanto a tentativa não tem resposta do
 * servidor (`dominio/assinatura.tentativaPara`): repetir depois de uma falha de rede não cria outra cobrança. Prazo maior que
 * o padrão porque a API fala com a Central antes de responder.
 */
export function assinar(pedido: PedidoDeAssinatura, chave: string): Promise<CobrancaDaAssinatura> {
  return requisicao<CobrancaDaAssinatura>('/minha-conta/assinatura', {
    metodo: 'POST',
    corpo: pedido,
    cabecalhos: { 'Idempotency-Key': chave },
    limiteMs: 30_000,
  });
}

/** O que a consultoria já montou, só em números (`GET /minha-conta/resumo`, `CONTA_LER`). */
export interface ResumoDaConta {
  /** Os quatro vêm nulos para quem só vê os próprios alunos: são totais da consultoria inteira. */
  alunos: number | null;
  equipe: number | null;
  treinos: number | null;
  dietas: number | null;
}

export function resumoDaConta(): Promise<ResumoDaConta> {
  return requisicao<ResumoDaConta>('/minha-conta/resumo', { semCache: true });
}

/** Janela do fim do teste: o servidor reserva o dia para esta pessoa; `mostrar` só na primeira vez, em qualquer aparelho. */
export function reservarAvisoDoTeste(): Promise<{ mostrar: boolean }> {
  return requisicao<{ mostrar: boolean }>('/minha-conta/aviso-do-teste', { metodo: 'POST' });
}
