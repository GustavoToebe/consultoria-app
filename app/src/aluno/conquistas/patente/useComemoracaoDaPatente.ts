import { useEffect, useRef, useState } from 'react';

import { obterNovidadesDaGamificacao, pedirComemoracaoDaPatente } from '../../../api/gamificacao';
import type { PatenteNova } from '../../../api/gamificacaoTipos';
import { subiuDeDivisao } from '../../../dominio/comemoracaoDaPatente';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useJanelaAberta } from '../../../ui/historicoDasFolhas';
import { usePasseio } from '../../../ui/Passeio';
import { useCarregar } from '../../../ui/useCarregar';
import { carregarTelaDaPatente } from './ComemoracaoDaPatente';

/** Autorizada pela API e ainda não mostrada (a pessoa saiu da tela no meio do pedido): aparece na próxima, sem pedir de novo. */
let guardada: { usuarioId: string; nova: PatenteNova } | null = null;

/** A API diz sim uma vez só por aluno, mesmo com dois aparelhos. Falhou, ou a tela cheia não carregou: fica para a próxima abertura. */
async function autorizar(usuarioId: string, nova: PatenteNova): Promise<boolean> {
  try {
    if (!subiuDeDivisao(nova.de, nova.para)) await carregarTelaDaPatente();
    const { comemorar } = await pedirComemoracaoDaPatente();
    if (comemorar) guardada = { usuarioId, nova };
    return comemorar;
  } catch {
    return false;
  }
}

/**
 * As novidades da gamificação e a vez de comemorar a patente: uma vez só, e nunca por cima de uma folha, de uma confirmação
 * ou do passeio (espera fechar); `ocupado` (treino em andamento) também espera. `chave` nula não busca. O que foi mostrado fica
 * até a tela sair: buscar de novo (a internet que voltou) não tira da frente.
 */
export function useComemoracaoDaPatente(chave: string | null, ocupado = false) {
  const usuarioId = useSessao().usuario?.id ?? '';
  const { dados } = useCarregar(chave, () => obterNovidadesDaGamificacao());
  const pendente = dados?.patenteNova ?? null;
  const janela = useJanelaAberta();
  const livre = usePasseio().situacao === 'encerrada' && !janela && !ocupado;
  const [nova, setNova] = useState<PatenteNova | null>(() => (guardada?.usuarioId === usuarioId ? guardada.nova : null));
  const [respondida, setRespondida] = useState(false);
  const [mostrando, setMostrando] = useState(false);
  const [fechada, setFechada] = useState(false);
  const pedida = useRef(false);
  useEffect(() => {
    if (!pendente || !livre || pedida.current) return;
    pedida.current = true;
    void autorizar(usuarioId, pendente).then((sim) => {
      if (sim) setNova(pendente);
      setRespondida(true);
    });
  }, [pendente, livre, usuarioId]);
  // Ajuste de estado na renderização (o padrão do React para "a condição passou a valer"), sem efeito.
  if (nova && livre && !mostrando) setMostrando(true);

  const naTela = mostrando ? nova : null;
  const divisao = !!naTela && subiuDeDivisao(naTela.de, naTela.para);
  return {
    novidades: dados,
    /** Tem patente nova e ainda não se sabe se é a vez dela: o resto da comemoração vem depois. */
    esperando: nova ? !mostrando : !!pendente && !respondida,
    divisao: divisao ? naTela : null,
    telaCheia: divisao || fechada ? null : naTela,
    /** Comemorou a patente nesta tela: a vibração já foi. */
    comemorou: !!naTela,
    fechar: () => setFechada(true),
    /** Quem mostrou avisa, no efeito de montagem. */
    aoMostrar: () => { guardada = null; },
  };
}
