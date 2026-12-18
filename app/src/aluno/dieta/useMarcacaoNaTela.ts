import { useState } from 'react';

import type { Refeicao, RefeicaoMarcada } from '../../api/tipos';
import {
  alternarRefeicao, diaDaMarcacao, queFaltou, refeicaoMarcada, refeicoesDoDiaMarcado, type MarcacaoDaDietaDoAluno, type QueFaltou,
} from '../../dominio/marcacaoDaDieta';
import { useAgoraDaMarcacao } from './useAgoraDaMarcacao';

/** De onde vêm as marcações: o `AlunoProvider` (`useAluno().marcacaoDaDieta`), a prévia do treinador (nada grava) ou nada. */
export type FonteDaMarcacao = MarcacaoDaDietaDoAluno | 'previa' | null;

export interface MarcacaoNaTela {
  /** "Ver como o aluno": os checks aparecem desabilitados e nada é gravado. */
  previa: boolean;
  marcadas: RefeicaoMarcada[];
  /** Marcada com a tela aberta (o único ✓ verde); a que já estava marcada ao abrir, ou chegou do servidor, fica neutra. */
  acabouDeMarcar: (refeicaoUid: string) => boolean;
  /** As refeições que já passaram sem marcar (vazio na prévia). */
  faltas: QueFaltou[];
  /** O toque no check: marca a refeição (com os valores de agora) ou, já marcada, desmarca. Sem aviso nem desfazer. */
  alternar: (refeicao: Refeicao) => void;
}

const nada = () => undefined;

/**
 * A marcação por refeição na Dieta e no Início do aluno: as refeições marcadas do dia de Brasília (que vira sozinho à
 * meia-noite) e o toque, pelas regras de `dominio/marcacaoDaDieta`. Cada toque grava o dia inteiro (`gravarDia`), sem aviso:
 * tocar de novo desmarca. Nulo = sem marcação nesta tela (desligada, dieta de outro dia ou de outra pasta).
 */
export function useMarcacaoNaTela(fonte: FonteDaMarcacao, refeicoes: Refeicao[], permitida: boolean): MarcacaoNaTela | null {
  const agora = useAgoraDaMarcacao(refeicoes.map((r) => r.horario ?? '').filter(Boolean));
  // Só o toque acende o verde: as marcas que chegam depois (leitura do aparelho, baixa do servidor) não passam por aqui.
  const [deAgora, setDeAgora] = useState<{ data: string; uids: ReadonlySet<string> }>({ data: '', uids: new Set() });
  if (!fonte || !permitida) return null;
  if (fonte === 'previa') return { previa: true, marcadas: [], acabouDeMarcar: () => false, faltas: [], alternar: nada };
  if (!fonte.ativa) return null;

  const data = diaDaMarcacao(agora);
  const marcadas = fonte.diaDaMarcacao(data).refeicoesMarcadas;
  return {
    previa: false,
    marcadas,
    acabouDeMarcar: (uid) => deAgora.data === data && deAgora.uids.has(uid),
    faltas: queFaltou(refeicoes, marcadas, agora),
    alternar: (r) => {
      const marcava = !refeicaoMarcada(marcadas, r.uid);
      fonte.gravarDia(data, alternarRefeicao(marcadas, r), refeicoesDoDiaMarcado(refeicoes));
      setDeAgora((d) => {
        const uids = new Set(d.data === data ? d.uids : []);
        if (marcava) uids.add(r.uid); else uids.delete(r.uid);
        return { data, uids };
      });
    },
  };
}
