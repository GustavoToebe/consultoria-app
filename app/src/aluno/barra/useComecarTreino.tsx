import { useState, type ReactNode } from 'react';

import { duracaoDoTreino } from '../../dominio/conclusaoDoTreino';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { useTreinoEmAndamentoAtual } from './TreinoEmAndamento';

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
 */
export function useComecarTreino(): { comecar: (alvo: { sessaoUid: string; data: string }, seguir: () => void) => void; painel: ReactNode } {
  const contexto = useTreinoEmAndamentoAtual();
  const [pendente, setPendente] = useState<(() => void) | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const andamento = contexto?.andamento ?? null;
  const comecar = (alvo: { sessaoUid: string; data: string }, seguir: () => void) => {
    if (!andamento || (andamento.sessao.uid === alvo.sessaoUid && andamento.data === alvo.data)) return seguir();
    setPendente(() => seguir);
  };
  const tempo = andamento ? tempoCurto(duracaoDoTreino(andamento.inicio, new Date())) : null;
  const painel = andamento && contexto ? (
    <PainelConfirmacao visivel={!!pendente} titulo="Treino em andamento"
      mensagem={`Você tem um treino em andamento (${andamento.sessao.nome}${tempo ? `, ${tempo}` : ''}).`}
      rotuloCancelar="Continuar esse treino" rotuloConfirmar="Descartar e começar o novo" perigo carregando={ocupado}
      aoCancelar={() => {
        setPendente(null);
        contexto.voltarAoTreino(contexto.exercicioAtual(andamento.sessao.uid, andamento.data));
      }}
      aoConfirmar={() => {
        const seguir = pendente;
        setOcupado(true);
        void contexto.descartar().then((ok) => {
          setOcupado(false);
          setPendente(null);
          if (ok) seguir?.();
        });
      }} />
  ) : null;
  return { comecar, painel };
}
