import type { AtualizacaoDaLista } from '../api/tipos';
import { dataEmBrasilia, hojeEmBrasilia, horaEmBrasilia } from './agendaPresencial';
import { dataSemAnoCorrente } from './datasRelativas';
import { dataParaTela, SEM_DADO } from './formatos';

/** O que a linha da atualização diz em chips (15/12): cada chip cabe numa linha só; o `tom` âmbar é só para o que pede olhar. */
export type ChaveDoChip = 'enviada' | 'data' | 'pasta' | 'anterior' | 'treino';
export interface ChipDaAtualizacao { chave: ChaveDoChip; texto: string; dica: string | null; tom: 'neutro' | 'ambar' }

type Entrada = Pick<AtualizacaoDaLista, 'dataAtualizacao' | 'enviadaEm' | 'inicioDaPasta' | 'fimDaPasta' | 'pastaAnterior' | 'diasComTreino'>;

/** "hoje", "ontem", "há 3 dias" (dias de Brasília). */
export function tempoRelativo(dia: string, hoje: string): string {
  const d = Math.round((Date.parse(hoje) - Date.parse(dia)) / 86_400_000);
  return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`;
}

/**
 * Os chips da linha, na ordem: "Enviada hoje" (a data completa na dica; sem envio, "Data 15/12"), "Pasta 11/12 – 13/12",
 * "Plano anterior" e os dias com treino ("1 dia com treino"; "Nenhum treino registrado" em âmbar quando é 0). Sem o número
 * de dias (a API ainda não o manda na lista) o chip de treino não aparece: nunca um 0 inventado.
 */
export function chipsDaAtualizacao(a: Entrada, agora: Date = new Date()): ChipDaAtualizacao[] {
  const hoje = hojeEmBrasilia(agora);
  const chips: ChipDaAtualizacao[] = [];
  if (a.enviadaEm) {
    const dia = dataEmBrasilia(a.enviadaEm);
    chips.push({ chave: 'enviada', texto: `Enviada ${tempoRelativo(dia, hoje)}`, dica: `Enviada em ${dataParaTela(dia)} às ${horaEmBrasilia(a.enviadaEm)}`, tom: 'neutro' });
  } else {
    chips.push({ chave: 'data', texto: `Data ${dataSemAnoCorrente(a.dataAtualizacao, hoje)}`, dica: null, tom: 'neutro' });
  }
  if (a.inicioDaPasta || a.fimDaPasta) {
    const ponta = (iso: string | null | undefined) => (iso ? dataSemAnoCorrente(iso, hoje) : SEM_DADO);
    chips.push({ chave: 'pasta', texto: `Pasta ${ponta(a.inicioDaPasta)} – ${ponta(a.fimDaPasta)}`, dica: null, tom: 'neutro' });
  }
  if (a.pastaAnterior) chips.push({ chave: 'anterior', texto: 'Plano anterior', dica: null, tom: 'neutro' });
  const dias = a.diasComTreino;
  if (typeof dias === 'number') {
    chips.push({
      chave: 'treino', dica: 'Dias com treino registrado no período da atualização',
      texto: dias === 0 ? 'Nenhum treino registrado' : `${dias} ${dias === 1 ? 'dia' : 'dias'} com treino`,
      tom: dias === 0 ? 'ambar' : 'neutro',
    });
  }
  return chips;
}
