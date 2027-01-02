import { useEffect, useRef, useState } from 'react';

import { SEGUNDOS_MINIMOS, VozRecusada } from '../../dominio/gravacaoDeVoz';
import { gravar } from '../../servicos/gravadorDeVoz';
import { useAviso } from '../../ui/Aviso';
import { aoConfirmarNaSessao } from '../../ui/cacheDaSessao';
import { descartarGravacao, enviarGravacao, type FimDaVoz, type Gravacao, guardarGravacao, novaGravacao, useGravacao } from './gravacoes';

type Fase = { tipo: 'parada'; erro: string | null } | { tipo: 'pedindo' } | { tipo: 'gravando'; desde: number };

/**
 * Gravar, ouvir, descartar e enviar a mensagem de voz de uma conversa. Fechar a conversa no meio solta o microfone na hora e guarda
 * o que já foi gravado, como o rascunho do texto. `aoTerminar` só é chamado quando a pessoa pediu o envio.
 */
export function useGravadorDeVoz(conversaId: string, aoTerminar: (fim: FimDaVoz) => void) {
  const { avisar } = useAviso();
  const gravacao = useGravacao(conversaId);
  const [fase, setFase] = useState<Fase>({ tipo: 'parada', erro: null });
  const atual = useRef<{ parar: () => void; descartada: boolean } | null>(null);

  useEffect(() => () => {
    atual.current?.parar();
    atual.current = null;
  }, []);

  const descartadaComVolta = (g: Gravacao) => avisar('Gravação descartada.', 'neutro', { rotulo: 'Desfazer', aoTocar: () => guardarGravacao(conversaId, g) });

  const comecar = async () => {
    if (atual.current) return;
    const esta: { parar: () => void; descartada: boolean } = { parar: () => { esta.descartada = true; }, descartada: false };
    atual.current = esta;
    const guardar = aoConfirmarNaSessao((g: Gravacao) => guardarGravacao(conversaId, g));
    let erro: string | null = null;
    setFase({ tipo: 'pedindo' });
    try {
      const emCurso = await gravar();
      // Desistiu, ou fechou a conversa, com o pedido de permissão ainda aberto.
      if (esta.descartada) { emCurso.parar(); return; }
      esta.parar = emCurso.parar;
      const desde = performance.now();
      setFase({ tipo: 'gravando', desde });
      const bruto = await emCurso.terminou;
      const g = novaGravacao(bruto, (performance.now() - desde) / 1000);
      if (g.segundos < SEGUNDOS_MINIMOS) erro = esta.descartada ? null : 'A gravação ficou curta demais. Grave de novo.';
      else if (!bruto.size) throw new VozRecusada('falhou');
      else if (esta.descartada) descartadaComVolta(g);
      else guardar(g);
    } catch (e) {
      if (!esta.descartada) erro = (e instanceof VozRecusada ? e : new VozRecusada('falhou')).message;
    } finally {
      // Se outra gravação já começou, a tela é dela.
      if (atual.current === esta || atual.current === null) {
        atual.current = null;
        setFase({ tipo: 'parada', erro });
      }
    }
  };

  return {
    gravacao,
    fase,
    comecar: () => void comecar(),
    parar: () => atual.current?.parar(),
    descartar: () => {
      const esta = atual.current;
      if (esta) {
        esta.parar();
        esta.descartada = true;
        atual.current = null;
        setFase({ tipo: 'parada', erro: null });
      } else if (gravacao && !gravacao.enviando) {
        descartarGravacao(conversaId);
        descartadaComVolta(gravacao);
      }
    },
    enviar: () => void enviarGravacao(conversaId, aoTerminar),
  };
}

export type GravadorDeVoz = ReturnType<typeof useGravadorDeVoz>;
