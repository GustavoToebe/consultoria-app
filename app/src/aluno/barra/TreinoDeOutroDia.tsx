import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';

import { diaDaSemana } from '../../dominio/agenda';
import { dataParaTela } from '../../dominio/formatos';
import { treinosSemSalvar, type SerieDigitada } from '../../dominio/preenchidas';
import { textoDaCarga, type UnidadeDeCarga } from '../../dominio/unidadeDeCarga';
import { useAluno } from '../../offline/AlunoProvider';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { espaco } from '../../tema/tokens';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { useHojeIso, useMinuto } from '../useDiaDeHoje';
import { AindaTreinando } from './AindaTreinando';
import { ehTelaDaExecucao } from './TreinoEmAndamento';

/** "Supino, série 2: 40 kg, sem repetições": só o que o aluno digitou, nada completado. */
export function linhaDaDigitada({ rascunho: r }: SerieDigitada, unidade: UnidadeDeCarga): string {
  const nome = `${r.contexto?.exercicioNome ?? 'Exercício'}, série ${r.contexto?.numero ?? ''}`;
  if (r.etapas?.length) {
    const n = r.gravacao?.etapas?.length ?? 0;
    return `${nome}: ${n ? `${n} ${n === 1 ? 'etapa' : 'etapas'}` : 'etapas incompletas, não dá para salvar'}`;
  }
  const peso = r.contexto?.semCarga ? null : r.placas != null ? `${r.placas} ${r.placas === 1 ? 'placa' : 'placas'}` : r.carga === null ? 'sem peso' : textoDaCarga(r.carga, unidade);
  return `${nome}: ${[peso, r.repeticoes ? `${r.repeticoes} ${r.repeticoes === 1 ? 'repetição' : 'repetições'}` : 'sem repetições'].filter(Boolean).join(', ')}`;
}

/**
 * "Você tem um treino de sábado sem salvar" (28/12): o digitado de outro dia nunca vira registro nem some sozinho; o aluno
 * revisa e salva, na data do treino, ou descarta (com confirmação). Vem antes do "Ainda treinando?" e nunca por cima da
 * execução. "Agora não" pergunta de novo na próxima abertura.
 */
export function TreinoDeOutroDia() {
  const hoje = useHojeIso();
  const minuto = useMinuto();
  const { rascunhosDeSerie, registroDe, salvarPreenchidas, descartarRascunhos, carregando } = useAluno();
  const { avisar } = useAviso();
  const unidade = useUnidadeDeCarga();
  const execucao = ehTelaDaExecucao(usePathname());
  const [passo, setPasso] = useState<'pergunta' | 'revisar' | 'descartar'>('pergunta');
  const [adiado, setAdiado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (estado) => { if (estado === 'active') setAdiado(false); });
    return () => assinatura.remove();
  }, []);
  const treino = carregando || adiado || execucao ? undefined
    : treinosSemSalvar(rascunhosDeSerie, (ref) => !!registroDe(ref.planoVersaoId, ref.serieUid, ref.data)?.concluida, hoje, new Date(minuto))[0];
  if (!treino) return <AindaTreinando />;

  const chaves = treino.series.map((s) => s.chave);
  const dia = `${diaDaSemana(treino.data).toLocaleLowerCase('pt-BR')}, ${dataParaTela(treino.data)}`;
  const fazer = async (acao: () => Promise<void>) => {
    setOcupado(true);
    await acao().catch(() => { setAdiado(true); avisar('Não foi possível agora. O que você digitou continua guardado neste aparelho.', 'perigo'); });
    setOcupado(false);
    setPasso('pergunta');
  };
  const salvar = () => fazer(async () => {
    const daRevisao = new Map(treino.series.map((s) => [s.chave, s.rascunho.em]));
    const salvas = await salvarPreenchidas((ref, r) => [...daRevisao.values()].includes(r.em) && ref.data === treino.data, true);
    if (salvas.length < chaves.length) {
      setAdiado(true);
      avisar(`${salvas.length} de ${chaves.length} séries salvas. O restante continua guardado neste aparelho.`, 'perigo');
    } else avisar('Treino salvo.', 'sucesso');
  });
  const descartar = () => fazer(async () => { await descartarRascunhos(chaves); avisar('Treino descartado.', 'sucesso'); });

  if (passo === 'descartar') {
    return (
      <PainelConfirmacao visivel titulo="Descartar o que foi digitado?" perigo rotuloConfirmar="Descartar" rotuloCancelar="Voltar" carregando={ocupado}
        mensagem={`${chaves.length === 1 ? 'A série digitada' : `As ${chaves.length} séries digitadas`} em ${treino.sessaoNome} (${dia}) não ${chaves.length === 1 ? 'será salva' : 'serão salvas'}. Isso não tem volta.`}
        aoCancelar={() => setPasso('pergunta')} aoConfirmar={() => void descartar()} />
    );
  }
  if (passo === 'revisar') {
    return (
      <PainelConfirmacao visivel titulo="Revisar e salvar" rotuloConfirmar="Salvar" rotuloCancelar="Voltar" carregando={ocupado}
        mensagem={`${treino.sessaoNome}, ${dia}. Será salvo só o que você digitou, na data do treino.`}
        aoCancelar={() => setPasso('pergunta')} aoConfirmar={() => void salvar()}>
        <View style={{ gap: espaco(1) }}>{treino.series.map((s) => <Texto key={s.chave}>{linhaDaDigitada(s, unidade)}</Texto>)}</View>
      </PainelConfirmacao>
    );
  }
  return (
    <PainelConfirmacao visivel titulo={`Você tem um treino de ${diaDaSemana(treino.data).toLocaleLowerCase('pt-BR')} sem salvar`}
      mensagem={`${treino.sessaoNome}, ${dataParaTela(treino.data)}: ${chaves.length === 1 ? '1 série digitada' : `${chaves.length} séries digitadas`} neste aparelho.`}
      rotuloConfirmar="Revisar e salvar" rotuloCancelar="Agora não"
      aoCancelar={() => setAdiado(true)} aoConfirmar={() => setPasso('revisar')}>
      <Botao rotulo="Descartar" tipo="perigo" cheio aoTocar={() => setPasso('descartar')} />
    </PainelConfirmacao>
  );
}
