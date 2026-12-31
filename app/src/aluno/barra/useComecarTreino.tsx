import { useState, type ReactNode } from 'react';

import { duracaoDoTreino } from '../../dominio/conclusaoDoTreino';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { useRelogio } from '../useDiaDeHoje';
import { useTreinoEmAndamentoAtual, type ValorDoTreinoEmAndamento } from './TreinoEmAndamento';

/** "12 min", "1 h 5 min", "menos de 1 min" (recém-começado); sem início, nada. */
function tempoCurto(segundos: number | null): string | null {
  if (segundos === null) return null;
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  return h ? `${h} h ${m} min` : m ? `${m} min` : 'menos de 1 min';
}

/**
 * "Começar treino" com outro treino em andamento (pedido de 30/11): em vez de começar por cima, o painel "Você tem um treino
 * em andamento (Segunda - Costas, 12 min)" com "Continuar esse treino" (volta a ele) e "Descartar e começar o novo"
 * (descarta, depois começa). O mesmo treino (sessão e dia) segue direto. Painel na tela, nada de `alert()`/`confirm()`.
 * Na tela do exercício a mesma pergunta vem no primeiro ✓ ou na primeira série preenchida (28/12): o treino perguntado é o de
 * antes dela, porque a série já gravada faz deste o mais recente.
 */
export function useComecarTreino(): { comecar: (alvo: { sessaoUid: string; data: string }, seguir: () => void) => void; painel: ReactNode } {
  const contexto = useTreinoEmAndamentoAtual();
  const [pendente, setPendente] = useState<{ seguir: () => void; outro: NonNullable<ValorDoTreinoEmAndamento['andamento']> } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const andamento = contexto?.andamento ?? null;
  const comecar = (alvo: { sessaoUid: string; data: string }, seguir: () => void) => {
    if (!andamento || (andamento.sessao.uid === alvo.sessaoUid && andamento.data === alvo.data)) return seguir();
    setPendente({ seguir, outro: andamento });
  };
  const outro = pendente?.outro ?? andamento;
  const tempo = useRelogio(() => (outro ? tempoCurto(duracaoDoTreino(outro.inicio, new Date())) : null));
  const painel = outro && contexto ? (
    <PainelConfirmacao visivel={!!pendente} titulo="Treino em andamento"
      mensagem={`Você tem um treino em andamento (${outro.sessao.nome}${tempo ? `, ${tempo}` : ''}).`}
      rotuloCancelar="Continuar esse treino" rotuloConfirmar="Descartar e começar o novo" perigo carregando={ocupado}
      aoCancelar={() => {
        setPendente(null);
        contexto.voltarAoTreino(contexto.exercicioAtual(outro.sessao.uid, outro.data), outro);
      }}
      aoConfirmar={() => {
        const seguir = pendente?.seguir;
        setOcupado(true);
        void contexto.descartar(outro).then((ok) => {
          setOcupado(false);
          setPendente(null);
          if (ok) seguir?.();
        });
      }} />
  ) : null;
  return { comecar, painel };
}
