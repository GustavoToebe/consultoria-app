import { useEffect, useRef, useState } from 'react';

import { obterNovidadesDaGamificacao, obterResumoDaGamificacao, pedirComemoracaoDaPatente, pedirFimDaTemporada } from '../../../api/gamificacao';
import type { EstiloDoElo, FimDeTemporada, PatenteNova } from '../../../api/gamificacaoTipos';
import { subiuDeDivisao } from '../../../dominio/comemoracaoDaPatente';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useJanelaAberta } from '../../../ui/historicoDasFolhas';
import { usePasseio } from '../../../ui/Passeio';
import { useCarregar } from '../../../ui/useCarregar';
import { carregarTelaDaPatente, carregarTelaDoFimDeTemporada } from './ComemoracaoDaPatente';

/** Uma comemoração que a API entrega uma vez só por aluno, mesmo com dois aparelhos. */
interface Vez<T> {
  /** Autorizada pela API e ainda não mostrada (a pessoa saiu da tela no meio do pedido): aparece na próxima, sem pedir de novo. */
  guardada: { usuarioId: string; item: T } | null;
  carregarTela: () => Promise<unknown>;
  pedir: () => Promise<T | null>;
}
/** O estilo do elo vem antes do pedido, que só acontece uma vez; sem resposta, a comemoração sai no Lapidado. */
async function noEstilo<T>(pedir: () => Promise<T | null>): Promise<(T & { estilo?: EstiloDoElo }) | null> {
  const estilo = await obterResumoDaGamificacao().then((r) => r.estiloDoElo, () => undefined);
  const item = await pedir();
  return item && { ...item, estilo };
}
const DA_PATENTE: Vez<PatenteNova & { estilo?: EstiloDoElo }> = {
  guardada: null, carregarTela: carregarTelaDaPatente, pedir: () => noEstilo(async () => (await pedirComemoracaoDaPatente()).patenteNova),
};
const DO_FIM_DE_TEMPORADA: Vez<FimDeTemporada & { estilo?: EstiloDoElo }> = {
  guardada: null, carregarTela: carregarTelaDoFimDeTemporada, pedir: () => noEstilo(async () => (await pedirFimDaTemporada()).fimDeTemporada),
};

/**
 * É o que a API devolve aqui que aparece: o XP pode ter mudado desde as novidades. A tela cheia carrega antes, para a vez não se
 * gastar sem ela. Falhou: fica para a próxima abertura.
 */
async function autorizar<T>(vez: Vez<T>, usuarioId: string): Promise<T | null> {
  try {
    await vez.carregarTela();
    const item = await vez.pedir();
    if (item) vez.guardada = { usuarioId, item };
    return item;
  } catch {
    return null;
  }
}
const soltar = <T>(vez: Vez<T>) => { vez.guardada = null; };

/** Pede a vez quando `livre` e mostra uma vez só. `aguarda`: este item ainda não pode aparecer. */
function useVez<T>(vez: Vez<T>, usuarioId: string, pendente: T | null, livre: boolean, aguarda?: (item: T) => boolean) {
  const [autorizada, setAutorizada] = useState<T | null>(() => (vez.guardada?.usuarioId === usuarioId ? vez.guardada.item : null));
  const [respondida, setRespondida] = useState(false);
  const [mostrando, setMostrando] = useState(false);
  const alvo = autorizada ?? pendente;
  const pode = livre && !(alvo && aguarda?.(alvo));
  const pedida = useRef(false);
  useEffect(() => {
    if (!pendente || !pode || pedida.current) return;
    pedida.current = true;
    void autorizar(vez, usuarioId).then((item) => {
      if (item) setAutorizada(item);
      setRespondida(true);
    });
  }, [vez, pendente, pode, usuarioId]);
  // Ajuste de estado na renderização (o padrão do React para "a condição passou a valer"), sem efeito.
  if (autorizada && pode && !mostrando) setMostrando(true);
  return {
    alvo,
    naTela: mostrando ? autorizada : null,
    /** Há uma pendente e ainda não se sabe se é a vez dela, ou ela espera a tela ficar livre. */
    esperando: autorizada ? !mostrando : !!pendente && !respondida,
  };
}

/**
 * As novidades da gamificação e a vez de comemorar a patente: uma vez só, e nunca por cima de uma folha, de uma confirmação
 * ou do passeio (espera fechar); `ocupado` (treino em andamento) também espera. `chave` nula não busca. O que foi mostrado fica
 * até a tela sair: buscar de novo (a internet que voltou) não tira da frente. `divisaoSoAVista`: o cartão pode estar fora da
 * tela (Início), então a subida de divisão só é pedida e mostrada depois de `aoVer`. `comFimDeTemporada`: a tela também mostra
 * o fim da temporada, que vem antes da patente; o "Mandou bem!" não mostra (o resultado do treino vem primeiro) e ele fica
 * para a próxima tela.
 */
export function useComemoracaoDaPatente(chave: string | null, { ocupado = false, divisaoSoAVista = false, comFimDeTemporada = false } = {}) {
  const usuarioId = useSessao().usuario?.id ?? '';
  const { dados } = useCarregar(chave, () => obterNovidadesDaGamificacao());
  const janela = useJanelaAberta();
  const livre = usePasseio().situacao === 'encerrada' && !janela && !ocupado;

  const doFim = useVez(DO_FIM_DE_TEMPORADA, usuarioId, (comFimDeTemporada && dados?.fimDeTemporada) || null, livre && comFimDeTemporada);
  const [fimFechado, setFimFechado] = useState(false);
  const fim = fimFechado ? null : doFim.naTela;

  const [fechada, setFechada] = useState(false);
  const [vista, setVista] = useState(!divisaoSoAVista);
  const aguarda = (p: PatenteNova) => !vista && subiuDeDivisao(p.de, p.para);
  const daPatente = useVez(DA_PATENTE, usuarioId, dados?.patenteNova ?? null, livre && !fim && !(comFimDeTemporada && doFim.esperando), aguarda);
  const { alvo, naTela } = daPatente;
  const divisao = !!naTela && subiuDeDivisao(naTela.de, naTela.para);
  return {
    novidades: dados,
    /** Tem patente nova e ainda não se sabe se é a vez dela: o resto da comemoração vem depois. */
    esperando: daPatente.esperando,
    divisao: divisao ? naTela : null,
    telaCheia: divisao || fechada ? null : naTela,
    /** Comemorou a patente nesta tela: a vibração já foi. */
    comemorou: !!naTela,
    /** O cartão precisa entrar na tela antes: quem o mostra chama `aoVer`. */
    esperaVista: !!alvo && aguarda(alvo),
    aoVer: () => setVista(true),
    fechar: () => setFechada(true),
    /** Quem mostrou avisa, no efeito de montagem. */
    aoMostrar: () => soltar(DA_PATENTE),
    /** O fim da temporada, em tela cheia: as props de `ComemoracaoDoFimDeTemporada`. */
    fimDeTemporada: { fim, aoMostrar: () => soltar(DO_FIM_DE_TEMPORADA), aoFechar: () => setFimFechado(true) },
  };
}
