import type { AtualizacaoDaLista, PontoDaLista } from '../api/tipos';
import { dataEmBrasilia, hojeEmBrasilia, horaEmBrasilia } from './agendaPresencial';
import { dataSemAnoCorrente } from './datasRelativas';
import { dataParaTela, SEM_DADO } from './formatos';

/** O que a linha da atualização diz em chips (15/12): cada chip cabe numa linha só; o `tom` âmbar é só para o que pede olhar. */
export type ChaveDoChip = 'data' | 'pasta' | 'anterior' | 'treino';
export interface ChipDaAtualizacao { chave: ChaveDoChip; texto: string; dica: string | null; tom: 'neutro' | 'ambar' }

/** Dias de espera sem alarde: passou disso ("há 3 dias" em diante), o envio fica em âmbar. */
export const DIAS_DE_ESPERA_SEM_AVISO = 2;

type Entrada = Pick<AtualizacaoDaLista, 'dataAtualizacao' | 'enviadaEm' | 'inicioDaPasta' | 'fimDaPasta' | 'pastaAnterior' | 'diasComTreino'>;

const diasEntre = (dia: string, hoje: string) => Math.round((Date.parse(hoje) - Date.parse(dia)) / 86_400_000);

/** "hoje", "ontem", "há 3 dias" (dias de Brasília). */
export function tempoRelativo(dia: string, hoje: string): string {
  const d = diasEntre(dia, hoje);
  return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`;
}

/** Há quanto tempo o envio espera ("Enviada há 2 dias"), à direita do nome, com a data completa na dica; nulo sem envio. */
export function esperaDaAtualizacao(a: Pick<AtualizacaoDaLista, 'enviadaEm'>, agora: Date = new Date()): { texto: string; dica: string; tom: 'neutro' | 'ambar' } | null {
  if (!a.enviadaEm) return null;
  const hoje = hojeEmBrasilia(agora);
  const dia = dataEmBrasilia(a.enviadaEm);
  return {
    texto: `Enviada ${tempoRelativo(dia, hoje)}`, dica: `Enviada em ${dataParaTela(dia)} às ${horaEmBrasilia(a.enviadaEm)}`,
    tom: diasEntre(dia, hoje) > DIAS_DE_ESPERA_SEM_AVISO ? 'ambar' : 'neutro',
  };
}

/**
 * Os chips da linha, na ordem: "Data 15/12" (só sem envio; o envio vai ao lado do nome, `esperaDaAtualizacao`), "Pasta 11/12 – 13/12",
 * "Plano anterior" e os dias com treino ("1 dia com treino", "Nenhum treino registrado"). `poucosTreinos` é o ponto de atenção
 * `POUCOS_TREINOS` gravado no envio (a regra e o limite são do treinador): só com ele o chip de treino fica âmbar. Sem o número
 * de dias, nem no ponto, o chip não aparece: nunca um 0 inventado.
 */
export function chipsDaAtualizacao(a: Entrada, poucosTreinos: Pick<PontoDaLista, 'valorObservado'> | null = null, agora: Date = new Date()): ChipDaAtualizacao[] {
  const hoje = hojeEmBrasilia(agora);
  const chips: ChipDaAtualizacao[] = [];
  if (!a.enviadaEm) chips.push({ chave: 'data', texto: `Data ${dataSemAnoCorrente(a.dataAtualizacao, hoje)}`, dica: null, tom: 'neutro' });
  if (a.inicioDaPasta || a.fimDaPasta) {
    const ponta = (iso: string | null | undefined) => (iso ? dataSemAnoCorrente(iso, hoje) : SEM_DADO);
    chips.push({ chave: 'pasta', texto: `Pasta ${ponta(a.inicioDaPasta)} – ${ponta(a.fimDaPasta)}`, dica: null, tom: 'neutro' });
  }
  if (a.pastaAnterior) chips.push({ chave: 'anterior', texto: 'Plano anterior', dica: null, tom: 'neutro' });
  const dias = a.diasComTreino ?? poucosTreinos?.valorObservado;
  if (typeof dias === 'number') {
    chips.push({
      chave: 'treino', dica: poucosTreinos ? 'Poucos treinos registrados nesta pasta' : 'Dias com treino registrado no período da atualização',
      texto: dias === 0 ? 'Nenhum treino registrado' : `${dias} ${dias === 1 ? 'dia' : 'dias'} com treino`,
      tom: poucosTreinos ? 'ambar' : 'neutro',
    });
  }
  return chips;
}
