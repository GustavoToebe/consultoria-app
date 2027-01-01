import { router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';

import { iniciarTimer, pausarTimer, retomarTimer, type TimerDoBloco } from '../../dominio/cardio';
import { ehDoPlano, tempoDoCardio } from '../../dominio/registroDeCardio';
import { novoUid } from '../../dominio/uid';
import { ErroApi } from '../../api/cliente';
import { useAluno } from '../../offline/AlunoProvider';
import { serieDoCardio } from '../../offline/cardiosDoServidor';
import type { CardioEmAndamento, RegistroCardioLocal } from '../../offline/repositorioLocal';
import { useAviso } from '../../ui/Aviso';
import { depoisDeFecharAsFolhas, marcarFolhaDoTopoFechando } from '../../ui/historicoDasFolhas';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { alvoDoAndamento, chegouAoFim, rotuloDoTipo, segundosDoAndamento, type AlvoDoCardio } from './alvoDoCardio';
import { JanelaDoCardio } from './JanelaDoCardio';

type Novo = Omit<CardioEmAndamento, 'id' | 'timer' | 'comecouEm' | 'avisouMeta'>;

/** Onde a janela do cardio está: contando, preenchendo o "Como foi?" ou no "Salvou" (só o cardio novo passa por ele). */
export type EtapaDoCardio = { em: 'durante' } | { em: 'como'; alvo: AlvoDoCardio } | { em: 'salvou'; registro: RegistroCardioLocal };

interface Opcoes {
  /** O ✓ do bloco pela tela que o mostra (com o descanso dela). Sem isto, o fim do intervalado marca pelo provedor. */
  aoMarcar?: () => void;
  /** A janela abriu por cima do próprio exercício: "Voltar ao treino" só fecha. */
  noExercicio?: boolean;
  /** Depois de fechar a janela, por onde for (a escolha volta à casa do cardio). */
  aoFechar?: () => void;
  /** Já abre no "Como foi?" (endereço `?modo=feito`). */
  inicial?: AlvoDoCardio;
}

/** "Esteira, 12:40", no instante em que o painel abre. */
const descrever = (e: CardioEmAndamento) => `${rotuloDoTipo(e.tipo)}, ${tempoDoCardio(segundosDoAndamento(e, Date.now()))}`;

/**
 * As ações do cardio do aluno e a janela em tela cheia delas. O cronômetro é um só no aparelho (D7) e sobrevive a sair da tela:
 * grava só nas mudanças (começar, pausar, retomar, finalizar), nunca a cada segundo. Começar outro pergunta antes o que fazer com
 * o atual. `pecas` são a janela e os painéis: quem usa o hook as desenha uma vez e FORA de qualquer condição de `andamento`,
 * porque salvar zera o andamento e a janela continua aberta no "Salvou".
 */
export function useAcoesDoCardio({ aoMarcar, noExercicio = false, aoFechar, inicial }: Opcoes = {}) {
  const { cardioEmAndamento: andamento, definirCardioEmAndamento, registros, registrar: registrarSerie, recusaDeComecar } = useAluno();
  const { avisar } = useAviso();
  const [etapa, setEtapa] = useState<EtapaDoCardio | null>(inicial ? { em: 'como', alvo: inicial } : null);
  const [descartando, setDescartando] = useState<string | null>(null);
  const [pendente, setPendente] = useState<{ novo: Novo; atual: string } | null>(null);

  const gravar = (e: CardioEmAndamento | null) => {
    definirCardioEmAndamento(e).catch(() => avisar('O cronômetro não foi guardado neste aparelho. Não feche o aplicativo antes de salvar.', 'perigo'));
  };
  const iniciar = (novo: Novo) => {
    const agora = Date.now();
    gravar({ ...novo, id: novoUid(), timer: iniciarTimer(agora), comecouEm: agora });
    setEtapa({ em: 'durante' });
  };
  const comecar = (novo: Novo) => {
    // Plano novo já no aparelho: o cronômetro nem começa (o registro seria recusado no fim).
    const recusa = ehDoPlano(novo) ? recusaDeComecar(novo.sessaoUid!, novo.data) : null;
    if (recusa) return avisar(recusa, 'perigo');
    if (andamento) setPendente({ novo, atual: descrever(andamento) });
    else iniciar(novo);
  };
  const mudarTimer = (timer: TimerDoBloco) => { if (andamento) gravar({ ...andamento, timer }); };
  const pausarOuRetomar = () => {
    if (!andamento) return;
    const agora = Date.now();
    mudarTimer(andamento.timer.pausadoEm != null ? retomarTimer(andamento.timer, agora) : pausarTimer(andamento.timer, agora));
  };
  /** Para o relógio e abre o "Como foi?": o tempo não corre enquanto o aluno preenche. Fechar sem salvar deixa pausado. */
  const finalizar = (timer?: TimerDoBloco) => {
    if (!andamento) return;
    const agora = Date.now();
    const parado = { ...andamento, timer: pausarTimer(timer ?? andamento.timer, agora) };
    gravar(parado);
    setEtapa({ em: 'como', alvo: alvoDoAndamento(parado, agora) });
  };
  /** A última fase do intervalado acabou: o bloco fica feito (como no ✓), mesmo que o aluno não salve o resumo. */
  const chegarAoFim = (parado: TimerDoBloco) => {
    if (!andamento) return;
    finalizar(parado);
    if (aoMarcar) return aoMarcar();
    const serie = ehDoPlano(andamento) ? serieDoCardio(andamento, registros) : null;
    if (serie) registrarSerie(serie).catch((erro) => avisar(erro instanceof ErroApi ? erro.message : 'O bloco não foi marcado como feito. Salve o cardio para marcar.', 'perigo'));
  };
  /** Abre o cronômetro; o que já terminou e parou vai direto ao "Como foi?", sem marcar nem vibrar de novo. */
  const abrir = () => {
    if (!andamento) return;
    const { pausadoEm } = andamento.timer;
    const terminou = pausadoEm != null && chegouAoFim(andamento, pausadoEm);
    setEtapa(terminou ? { em: 'como', alvo: alvoDoAndamento(andamento, pausadoEm) } : { em: 'durante' });
  };
  const fechar = () => {
    marcarFolhaDoTopoFechando();
    setEtapa(null);
    aoFechar?.();
  };
  /** Fecha a janela e abre outra tela. Com `aoFechar` a tela de baixo é passagem (a escolha): sai do histórico. */
  const irPara = (caminho: Href) => {
    marcarFolhaDoTopoFechando();
    setEtapa(null);
    depoisDeFecharAsFolhas(() => (aoFechar ? router.replace(caminho) : router.push(caminho)));
  };

  const pecas: ReactNode = (
    <>
      {etapa && (etapa.em !== 'durante' || andamento) ? (
        <JanelaDoCardio etapa={etapa} andamento={andamento} noExercicio={noExercicio} aoFechar={fechar} aoIrPara={irPara}
          aoPausarOuRetomar={pausarOuRetomar} aoMudarTimer={mudarTimer} aoFinalizar={() => finalizar()} aoChegarAoFim={chegarAoFim}
          aoAvisarMeta={() => { if (andamento) gravar({ ...andamento, avisouMeta: true }); }}
          aoDescartar={() => { if (andamento) setDescartando(descrever(andamento)); }}
          aoVoltarDoComoFoi={() => {
            const pausadoEm = andamento?.timer.pausadoEm;
            // Veio do cronômetro e ainda dá para continuar: volta a ele, pausado, com o tempo inteiro.
            if (etapa.em === 'como' && etapa.alvo.doCronometro && andamento && !(pausadoEm != null && chegouAoFim(andamento, pausadoEm))) setEtapa({ em: 'durante' });
            else fechar();
          }}
          aoSalvo={(registro) => { if (etapa.em === 'como' && etapa.alvo.registro) fechar(); else setEtapa({ em: 'salvou', registro }); }} />
      ) : null}
      <PainelConfirmacao visivel={!!pendente && !!andamento} titulo="Você já tem um cardio em andamento"
        mensagem={`${pendente?.atual ?? ''}. Finalize para salvar ou descarte para começar outro.`}
        rotuloCancelar="Voltar" rotuloConfirmar="Descartar e começar outro" perigo
        acaoPrincipal={{ rotulo: 'Finalizar o atual', aoTocar: () => { setPendente(null); finalizar(); } }}
        aoCancelar={() => setPendente(null)}
        aoConfirmar={() => { if (pendente) iniciar(pendente.novo); setPendente(null); }} />
      <PainelConfirmacao visivel={!!descartando && !!andamento} titulo="Descartar este cardio?"
        mensagem={`${descartando ?? ''}. O tempo do cronômetro é apagado e nada é registrado.`}
        rotuloCancelar="Manter" rotuloConfirmar="Descartar cardio" perigo
        aoCancelar={() => setDescartando(null)}
        aoConfirmar={() => { setDescartando(null); gravar(null); if (etapa) fechar(); }} />
    </>
  );
  return {
    andamento, comecar, abrir, chegarAoFim,
    /** A janela está aberta: é ela quem conta o intervalado. */
    aberta: etapa !== null,
    /** "Já fiz", "Registrar o que fiz" e "Editar": o "Como foi?" sem cronômetro. */
    registrar: (alvo: AlvoDoCardio) => setEtapa({ em: 'como', alvo }),
    pedirDescarte: () => { if (andamento) setDescartando(descrever(andamento)); },
    encerrar: () => gravar(null),
    pecas,
  };
}
