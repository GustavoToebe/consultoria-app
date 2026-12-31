import { useEffect, useRef, useState } from 'react';

import { useAluno } from '../offline/AlunoProvider';
import { useSessao } from '../sessao/SessaoProvider';
import { useAviso } from '../ui/Aviso';
import { ConfirmarSaida, useSairDaConta } from '../ui/ConfirmarSaida';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { useAvisoAoSair } from './useAvisoAoSair';

/** Quanto o "Sair" espera o envio antes de perguntar assim mesmo (o envio segue por trás). */
export const ESPERA_DO_ENVIO_MS = 8000;
const DEMORA_DO_ENVIO_MS = 700;

/**
 * O "Sair" do aluno (Conta e bloqueio do contrato; dentro do `AlunoProvider`). Com algo por enviar e internet, tenta enviar
 * antes de mostrar o painel: se não sobrar nada, sai direto; sem internet, ou passado `ESPERA_DO_ENVIO_MS`, o painel abre.
 */
export function SairDoAluno({ visivel, aoFechar }: { visivel: boolean; aoFechar: () => void }) {
  const { online, enviarAntesDeSair } = useAluno();
  const { offline } = useSessao();
  const { avisar } = useAviso();
  const { pendente } = useSaidaGuardada();
  const sairDaConta = useSairDaConta();
  const { aviso, perda } = useAvisoAoSair();
  const [fase, setFase] = useState<'fechado' | 'enviando' | 'enviado' | 'pergunta' | 'saindo'>('fechado');
  if (visivel && fase === 'fechado') setFase(aviso && online && !offline ? 'enviando' : 'pergunta');
  if (!visivel && fase !== 'fechado') setFase('fechado');
  // Decidido uma vez, já com a fila de depois do envio: o painel aberto nunca vira uma saída sozinho.
  if (visivel && fase === 'enviado') setFase(aviso || pendente() ? 'pergunta' : 'saindo');

  const acoes = useRef({ enviarAntesDeSair, sairDaConta, aoFechar });
  useEffect(() => {
    acoes.current = { enviarAntesDeSair, sairDaConta, aoFechar };
  });
  useEffect(() => {
    if (fase === 'saindo') void acoes.current.sairDaConta(undefined, acoes.current.aoFechar);
    if (fase !== 'enviando') return;
    let vivo = true;
    const limite = setTimeout(() => setFase('pergunta'), ESPERA_DO_ENVIO_MS);
    // Só se demorar: envio que responde na hora não deixa um "Enviando" velho por cima do painel.
    const aviso = setTimeout(() => avisar('Enviando o que falta antes de sair…'), DEMORA_DO_ENVIO_MS);
    void acoes.current.enviarAntesDeSair().catch(() => undefined).then(() => {
      clearTimeout(aviso);
      if (vivo) setFase('enviado');
    });
    return () => {
      vivo = false;
      clearTimeout(limite);
      clearTimeout(aviso);
    };
  }, [fase, avisar]);

  return <ConfirmarSaida visivel={fase === 'pergunta'} aoFechar={aoFechar} aviso={aviso} perda={perda} />;
}
