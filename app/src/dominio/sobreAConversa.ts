import type { SobreAConversa } from '../api/tipos';
import type { TipoSelo } from '../ui/Selo';
import { dataEmBrasilia, horaEmBrasilia, nomeDoCompromisso } from './agendaPresencial';
import { dataCurta, plural } from './formatos';

export interface LinhaDoSobre {
  id: 'treino' | 'atualizacao' | 'plano' | 'compromisso';
  titulo: string;
  detalhe?: string;
  selo?: { texto: string; tipo: TipoSelo };
}

/** `2026-03-07` → "Aluno desde 03/2026". */
export const alunoDesde = (desde: string): string => `Aluno desde ${desde.slice(5, 7)}/${desde.slice(0, 4)}`;

/** As linhas do "Sobre o aluno". Bloco ausente (sem permissão na origem) não vira linha; bloco sem dado diz que não há. */
export function linhasDoSobre({ ultimoTreino: treino, atualizacao, plano, compromisso }: SobreAConversa, hoje: string, soAlunosProprios = false): LinhaDoSobre[] {
  const linhas: LinhaDoSobre[] = [];
  if (treino) {
    linhas.push(treino.data
      ? {
        id: 'treino', titulo: `Último treino: ${treino.data === hoje ? 'hoje' : dataCurta(treino.data)}`,
        detalhe: [treino.sessao, treino.series ? plural(treino.series, 'série', 'séries') : null].filter(Boolean).join(' · '),
      }
      : { id: 'treino', titulo: 'Nenhum treino concluído', detalhe: 'Nos últimos 90 dias' });
  }
  if (atualizacao) {
    linhas.push(atualizacao.data
      ? {
        id: 'atualizacao', titulo: `Atualização de ${dataCurta(atualizacao.data)}`,
        selo: atualizacao.esperandoRevisao ? { texto: 'Esperando a sua revisão', tipo: 'atencao' } : { texto: 'Revisada', tipo: 'neutro' },
      }
      : { id: 'atualizacao', titulo: 'Nenhuma atualização enviada' });
  }
  if (plano) {
    const selo: LinhaDoSobre['selo'] = plano.diasDeAtraso
      ? { texto: `Atrasado há ${plural(plano.diasDeAtraso, 'dia', 'dias')}`, tipo: 'perigo' }
      : plano.nome ? { texto: plano.proximoVencimento ? `Em dia · vence em ${dataCurta(plano.proximoVencimento)}` : 'Em dia', tipo: 'sucesso' } : undefined;
    linhas.push({ id: 'plano', titulo: plano.nome ?? 'Sem plano ativo', ...(selo ? { selo } : null) });
  }
  if (compromisso) {
    const { inicio, tipo } = compromisso;
    linhas.push({
      id: 'compromisso', titulo: 'Próximo compromisso',
      detalhe: inicio ? `${dataCurta(dataEmBrasilia(inicio))}, ${horaEmBrasilia(inicio)} · ${nomeDoCompromisso({ tipo: tipo ?? 'OUTRO' })}`
        // Com a trava dos próprios alunos a API só olha a agenda de quem pede.
        : soAlunosProprios ? 'Nada marcado na sua agenda' : 'Nada marcado',
    });
  }
  return linhas;
}
