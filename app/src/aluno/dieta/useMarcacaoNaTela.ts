import type { Refeicao, RefeicaoMarcada } from '../../api/tipos';
import {
  alternarRefeicao, diaDaMarcacao, queFaltou, refeicoesDoDiaMarcado, type MarcacaoDaDietaDoAluno, type QueFaltou,
} from '../../dominio/marcacaoDaDieta';
import { useAgoraDaMarcacao } from './useAgoraDaMarcacao';

/** De onde vêm as marcações: o `AlunoProvider` (`useAluno().marcacaoDaDieta`), a prévia do treinador (nada grava) ou nada. */
export type FonteDaMarcacao = MarcacaoDaDietaDoAluno | 'previa' | null;

export interface MarcacaoNaTela {
  /** "Ver como o aluno": os checks aparecem desabilitados e nada é gravado. */
  previa: boolean;
  marcadas: RefeicaoMarcada[];
  /** As refeições que já passaram sem marcar (vazio na prévia). */
  faltas: QueFaltou[];
  /** O toque no check: marca a refeição (com os valores de agora) ou, já marcada, desmarca. Sem aviso nem desfazer. */
  alternar: (refeicao: Refeicao) => void;
}

const nada = () => undefined;

/**
 * A marcação por refeição na Dieta e no Início do aluno: as refeições marcadas do dia (`data`, o escolhido na Dieta; sem ele,
 * o de Brasília, que vira sozinho à meia-noite) e o toque, pelas regras de `dominio/marcacaoDaDieta`. Cada toque grava o dia inteiro (`gravarDia`), sem aviso:
 * tocar de novo desmarca. Nulo = sem marcação nesta tela (desligada, dieta de outro dia ou de outra pasta).
 */
export function useMarcacaoNaTela(fonte: FonteDaMarcacao, refeicoes: Refeicao[], permitida: boolean, data?: string): MarcacaoNaTela | null {
  const agora = useAgoraDaMarcacao(refeicoes.map((r) => r.horario ?? '').filter(Boolean));
  if (!fonte || !permitida) return null;
  if (fonte === 'previa') return { previa: true, marcadas: [], faltas: [], alternar: nada };
  if (!fonte.ativa) return null;

  const hoje = diaDaMarcacao(agora);
  const dia = data ?? hoje;
  const marcadas = fonte.diaDaMarcacao(dia).refeicoesMarcadas;
  return {
    previa: false,
    marcadas,
    // O lembrete do que faltou é pelo relógio: só faz sentido em hoje.
    faltas: dia === hoje ? queFaltou(refeicoes, marcadas, agora) : [],
    alternar: (r) => fonte.gravarDia(dia, alternarRefeicao(marcadas, r), refeicoesDoDiaMarcado(refeicoes)),
  };
}
