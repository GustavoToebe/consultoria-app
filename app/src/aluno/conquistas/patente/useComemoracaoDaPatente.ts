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

/**
 * A API devolve a comemoração uma vez só por aluno, mesmo com dois aparelhos, e é ela que aparece: o XP pode ter mudado desde
 * as novidades. A tela cheia carrega antes, para a vez não se gastar sem ela. Falhou: fica para a próxima abertura.
 */
async function autorizar(usuarioId: string): Promise<PatenteNova | null> {
  try {
    await carregarTelaDaPatente();
    const { patenteNova } = await pedirComemoracaoDaPatente();
    if (patenteNova) guardada = { usuarioId, nova: patenteNova };
    return patenteNova;
  } catch {
    return null;
  }
}

/**
 * As novidades da gamificação e a vez de comemorar a patente: uma vez só, e nunca por cima de uma folha, de uma confirmação
 * ou do passeio (espera fechar); `ocupado` (treino em andamento) também espera. `chave` nula não busca. O que foi mostrado fica
 * até a tela sair: buscar de novo (a internet que voltou) não tira da frente. `divisaoSoAVista`: o cartão pode estar fora da
 * tela (Início), então a subida de divisão só é pedida e mostrada depois de `aoVer`.
 */
export function useComemoracaoDaPatente(chave: string | null, { ocupado = false, divisaoSoAVista = false } = {}) {
  const usuarioId = useSessao().usuario?.id ?? '';
  const { dados } = useCarregar(chave, () => obterNovidadesDaGamificacao());
  const pendente = dados?.patenteNova ?? null;
  const janela = useJanelaAberta();
  const livre = usePasseio().situacao === 'encerrada' && !janela && !ocupado;
  const [nova, setNova] = useState<PatenteNova | null>(() => (guardada?.usuarioId === usuarioId ? guardada.nova : null));
  const [respondida, setRespondida] = useState(false);
  const [mostrando, setMostrando] = useState(false);
  const [fechada, setFechada] = useState(false);
  const [vista, setVista] = useState(!divisaoSoAVista);
  const alvo = nova ?? pendente;
  const esperaVista = !vista && !!alvo && subiuDeDivisao(alvo.de, alvo.para);
  const pedida = useRef(false);
  useEffect(() => {
    if (!pendente || !livre || esperaVista || pedida.current) return;
    pedida.current = true;
    void autorizar(usuarioId).then((autorizada) => {
      if (autorizada) setNova(autorizada);
      setRespondida(true);
    });
  }, [pendente, livre, esperaVista, usuarioId]);
  // Ajuste de estado na renderização (o padrão do React para "a condição passou a valer"), sem efeito.
  if (nova && livre && !esperaVista && !mostrando) setMostrando(true);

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
    /** O cartão precisa entrar na tela antes: quem o mostra chama `aoVer`. */
    esperaVista,
    aoVer: () => setVista(true),
    fechar: () => setFechada(true),
    /** Quem mostrou avisa, no efeito de montagem. */
    aoMostrar: () => { guardada = null; },
  };
}
