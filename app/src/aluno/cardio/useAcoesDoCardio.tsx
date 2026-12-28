import { useState, type ReactNode } from 'react';

import { tempoDoCardio } from '../../dominio/cartaoDoCardio';
import { iniciarTimer, pausarTimer, retomarTimer, type TimerDoBloco } from '../../dominio/cardio';
import { novoUid } from '../../dominio/uid';
import { useAluno } from '../../offline/AlunoProvider';
import type { CardioEmAndamento } from '../../offline/repositorioLocal';
import { useAviso } from '../../ui/Aviso';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { alvoDoAndamento, rotuloDoTipo, segundosDoAndamento, type AlvoDoCardio } from './alvoDoCardio';
import { FolhaDoCardio } from './FolhaDoCardio';

type Novo = Omit<CardioEmAndamento, 'id' | 'timer'>;

/** "Esteira, 12:40", no instante em que o painel abre. */
const descrever = (e: CardioEmAndamento) => `${rotuloDoTipo(e.tipo)}, ${tempoDoCardio(segundosDoAndamento(e, Date.now()))}`;

/**
 * As ações do cronômetro do cardio, que é um só no aparelho (D7) e sobrevive a sair da tela: grava só nas mudanças
 * (começar, pausar, retomar, finalizar), nunca a cada segundo. Começar outro pergunta antes o que fazer com o atual.
 * `pecas` são o resumo e os painéis: quem usa o hook os desenha uma vez.
 */
export function useAcoesDoCardio({ aoSalvar }: { aoSalvar?: () => void } = {}) {
  const { cardioEmAndamento: andamento, definirCardioEmAndamento } = useAluno();
  const { avisar } = useAviso();
  const [resumo, setResumo] = useState<AlvoDoCardio | null>(null);
  const [descartando, setDescartando] = useState<string | null>(null);
  const [pendente, setPendente] = useState<{ novo: Novo; atual: string } | null>(null);

  const gravar = (e: CardioEmAndamento | null) => {
    definirCardioEmAndamento(e).catch(() => avisar('O cronômetro não foi guardado neste aparelho. Não feche o aplicativo antes de salvar.', 'perigo'));
  };
  const iniciar = (novo: Novo) => gravar({ ...novo, id: novoUid(), timer: iniciarTimer(Date.now()) });
  const comecar = (novo: Novo) => (andamento ? setPendente({ novo, atual: descrever(andamento) }) : iniciar(novo));
  const mudarTimer = (timer: TimerDoBloco) => { if (andamento) gravar({ ...andamento, timer }); };
  const pausarOuRetomar = () => {
    if (!andamento) return;
    const agora = Date.now();
    mudarTimer(andamento.timer.pausadoEm != null ? retomarTimer(andamento.timer, agora) : pausarTimer(andamento.timer, agora));
  };
  /** Para o relógio e abre o resumo: o tempo não corre enquanto o aluno preenche. Fechar sem salvar deixa pausado. */
  const finalizar = (timer?: TimerDoBloco) => {
    if (!andamento) return;
    const agora = Date.now();
    const parado = { ...andamento, timer: pausarTimer(timer ?? andamento.timer, agora) };
    gravar(parado);
    setResumo(alvoDoAndamento(parado, agora));
  };

  const pecas: ReactNode = (
    <>
      {resumo ? <FolhaDoCardio alvo={resumo} aoFechar={() => setResumo(null)} aoSalvo={() => { setResumo(null); aoSalvar?.(); }} /> : null}
      <PainelConfirmacao visivel={!!pendente && !!andamento} titulo="Você já tem um cardio em andamento"
        mensagem={`${pendente?.atual ?? ''}. Finalize para salvar ou descarte para começar outro.`}
        rotuloCancelar="Voltar" rotuloConfirmar="Descartar e começar outro" perigo
        acaoPrincipal={{ rotulo: 'Finalizar o atual', aoTocar: () => { setPendente(null); finalizar(); } }}
        aoCancelar={() => setPendente(null)}
        aoConfirmar={() => { if (pendente) iniciar(pendente.novo); setPendente(null); }} />
      <PainelConfirmacao visivel={!!descartando && !!andamento} titulo="Descartar este cardio?"
        mensagem={`${descartando ?? ''}. O tempo do cronômetro é apagado e nada é registrado.`}
        rotuloCancelar="Manter" rotuloConfirmar="Descartar cardio" perigo
        aoCancelar={() => setDescartando(null)} aoConfirmar={() => { setDescartando(null); gravar(null); }} />
    </>
  );
  return { andamento, comecar, mudarTimer, pausarOuRetomar, finalizar, pedirDescarte: () => { if (andamento) setDescartando(descrever(andamento)); }, encerrar: () => gravar(null), pecas };
}

export type AcoesDoCardio = ReturnType<typeof useAcoesDoCardio>;
