import { plural } from '../../dominio/formatos';
import { ETAPAS_DA_IMPORTACAO, type NumeroDaEtapa, type SituacaoDaEtapa } from '../../dominio/importacaoAssistida';
import { IndicadorDeEtapas } from '../../ui/IndicadorDeEtapas';

const TOTAL = ETAPAS_DA_IMPORTACAO.length;
const ESTADO = { concluida: 'concluída', atual: 'etapa atual', pendente: 'pendente' } as const;
const SITUACAO = { concluida: 'feita', atual: 'atual', pendente: 'futura' } as const;
/** "Etapa 3 de 5: Conferir termos e dúvidas, etapa atual, 2 pendências": o nome do botão de cada etapa. */
export const nomeDaEtapa = (n: number, s: SituacaoDaEtapa) =>
  `Etapa ${n} de ${TOTAL}: ${ETAPAS_DA_IMPORTACAO[n - 1].titulo}, ${ESTADO[s.estado]}${s.pendencias ? `, ${plural(s.pendencias, 'pendência', 'pendências')}` : ''}`;

/**
 * Trilha das etapas no topo da página (`ui/IndicadorDeEtapas`): as cinco num fio de ponta a ponta. Da faixa normal em
 * diante cada etapa mostra o nome e as pendências; na `compacta`, os números e o nome só da atual. Todas são botão e rolam
 * até a própria seção (`aoEscolher`).
 */
export function LinhaDasEtapas({ situacoes, compacta, aoEscolher }: {
  situacoes: readonly SituacaoDaEtapa[];
  compacta: boolean;
  aoEscolher: (n: NumeroDaEtapa) => void;
}) {
  const etapas = ETAPAS_DA_IMPORTACAO.map((e, i) => ({
    etapa: (i + 1) as NumeroDaEtapa, rotulo: e.titulo, situacao: SITUACAO[situacoes[i].estado], pendencias: situacoes[i].pendencias,
    nomeAcessivel: nomeDaEtapa(i + 1, situacoes[i]),
  }));
  const atual = etapas.find((e) => e.situacao === 'atual')?.etapa ?? (TOTAL as NumeroDaEtapa);
  return <IndicadorDeEtapas etapas={etapas} atual={atual} modo={compacta ? 'numeros' : 'nomes'} rotuloDaLista="Etapas da importação" abreTodas aoAbrir={aoEscolher} />;
}
