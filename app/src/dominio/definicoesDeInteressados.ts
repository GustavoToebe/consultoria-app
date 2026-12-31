import type { Definicao } from './definicoes';

/**
 * "Como contamos" de Interessados › Indicadores (F15 de 12/11): o que cada número conta, conferido com
 * `IndicadoresDeInscricoes` na API. A mesma fonte do glossário e do ⓘ de cada cartão e tabela (14/12): o texto não muda.
 */
export const COMO_CONTAMOS_INTERESSADOS = [
  { termo: 'Entradas', explicacao: 'Inscrições recebidas no período, pela data em que chegaram.' },
  { termo: 'Pessoas', explicacao: 'Pessoas diferentes entre essas entradas, pelo WhatsApp: duas inscrições com o mesmo número contam como uma pessoa.' },
  { termo: 'Aceites', explicacao: 'Inscrições aceitas no período, pela data do aceite, mesmo que tenham entrado antes. Não é o número usado na conversão.' },
  {
    termo: 'Conversão das entradas',
    explicacao: 'Das entradas do período, quantas já viraram aluno até hoje, mesmo com o aceite depois do fim do período. O cartão mostra a conta ("2 de 12"); com poucas entradas a porcentagem muda muito, então leia as duas juntas.',
  },
  {
    termo: 'Dias até o aceite',
    explicacao: 'Da entrada ao aceite, nos aceites do período. A mediana é o valor do meio (metade levou menos, metade mais); a média soma todos e divide, e sobe com poucos casos demorados.',
  },
  { termo: 'Recusadas e desistências', explicacao: 'Encerramentos no período, pela data em que a inscrição foi encerrada. Reaberta e encerrada de novo, conta duas vezes.' },
  { termo: 'Reaberturas', explicacao: 'Atendimentos encerrados que voltaram no período. Reabrir não cria uma entrada nova.' },
  { termo: 'Perdas por motivo', explicacao: 'Os mesmos encerramentos de Recusadas e Desistências, pelo motivo escolhido ao encerrar.' },
  {
    termo: 'Entradas por origem',
    explicacao: 'As entradas do período pela origem registrada em cada inscrição: a que a pessoa respondeu ou, sem resposta, a do link; a equipe pode corrigi-la. Os aceites são os dessas entradas.',
  },
  { termo: 'Aguardando pagamento', explicacao: 'Inscrições em atendimento cujo pagamento está marcado como aguardando confirmação.' },
  { termo: 'Pagaram', explicacao: 'Inscrições do período com pagamento confirmado pela equipe ou pelo link de pagamento.' },
  { termo: 'Cortesias', explicacao: 'Inscrições aceitas sem cobrança (cortesia) no período, sem pagamento confirmado.' },
  { termo: '1º contato', explicacao: 'Da entrada ao primeiro contato registrado no app, nas entradas do período: mensagem preparada (copiada ou aberta no WhatsApp) ou a saída de "Nova" para "Em contato" ou "Em negociação". Conta só o primeiro ciclo.' },
  { termo: 'Respostas por contato', explicacao: 'Dos contatos registrados no período com "Respondeu" ou "Não respondeu", quantos tiveram resposta. Escolher "Depois" não conta.' },
  { termo: 'Em negociação (propostas)', explicacao: 'Soma do valor proposto das inscrições abertas hoje (Nova, Em contato e Em negociação), de qualquer entrada: não muda com o período.' },
  { termo: 'Aceitas com proposta', explicacao: 'Soma do valor proposto das inscrições aceitas no período. É o valor da proposta, não o que foi cobrado ou recebido.' },
  { termo: 'Funil das entradas', explicacao: 'Onde estão hoje as entradas do período, pela situação atual. A porcentagem é sobre o total de entradas.' },
  { termo: 'Por responsável', explicacao: 'As entradas do período pelo responsável atual. Os aceites são os dessas entradas, e a conversão é aceites sobre entradas.' },
  { termo: 'Link público e cadastro manual', explicacao: 'As entradas do período por como chegaram: pelo link de inscrição ou cadastradas pela equipe. Os aceites são os dessas entradas.' },
  { termo: 'Conversão por resposta', explicacao: 'As entradas do período separadas pela resposta a cada pergunta em destaque. Os aceites são os dessas entradas, e a conversão é aceites sobre entradas.' },
] as const satisfies readonly Definicao[];

export type TermoDeInteressados = (typeof COMO_CONTAMOS_INTERESSADOS)[number]['termo'];

/** A definição de um termo do "Como contamos" (o ⓘ do cartão). */
export const definicaoDeInteressados = (termo: TermoDeInteressados): string =>
  COMO_CONTAMOS_INTERESSADOS.find((d) => d.termo === termo)!.explicacao;
