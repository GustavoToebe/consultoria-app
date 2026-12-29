import { PortalHost } from '@rn-primitives/portal';
import type { Href } from 'expo-router';
import { useEffect, useId, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { fasesDoBloco, type TimerDoBloco } from '../../dominio/cardio';
import type { CardioEmAndamento, RegistroCardioLocal } from '../../offline/repositorioLocal';
import { useTema } from '../../tema/TemaProvider';
import { ComMargemDaJanela, useMargemDaJanela } from '../../ui/FaixaDeAtualizacao';
import { escDeOutraCamada, semPapelNoModal } from '../../ui/Folha';
import { cancelarConfirmacaoDoTopo, useFolhaNoHistorico } from '../../ui/historicoDasFolhas';
import { PortalDaFolha } from '../../ui/portalDaFolha';
import { useTecladoDaWeb } from '../../ui/tecladoDaWeb';
import { CardioSalvo } from './CardioSalvo';
import { ComoFoi } from './ComoFoi';
import { DuranteOCardio } from './DuranteOCardio';
import { DuranteOIntervalado } from './DuranteOIntervalado';
import { VoltarDaJanela, type PropsDoDurante } from './EtapaDaJanela';
import type { EtapaDoCardio } from './useAcoesDoCardio';
import { useHistoricoDoCardio } from './useHistoricoDoCardio';

interface Props extends Omit<PropsDoDurante, 'andamento'> {
  etapa: EtapaDoCardio;
  andamento: CardioEmAndamento | null;
  noExercicio: boolean;
  aoMudarTimer: (timer: TimerDoBloco) => void;
  aoChegarAoFim: (parado: TimerDoBloco) => void;
  aoAvisarMeta: () => void;
  aoVoltarDoComoFoi: () => void;
  aoSalvo: (registro: RegistroCardioLocal) => void;
  aoIrPara: (caminho: Href) => void;
}

/**
 * O cardio em tela cheia, sem a barra de baixo: durante, "Como foi?" e "Salvou" numa janela só (uma entrada no histórico do
 * navegador), por cima da tela em que o aluno estava, que continua montada. Fechar não para o cronômetro. Confirmações e avisos
 * abrem dentro dela, como na `Folha`.
 */
export function JanelaDoCardio(props: Props) {
  const { etapa, aoFechar } = props;
  const voltar = useRef(aoFechar);
  useEffect(() => { if (etapa.em !== 'como') voltar.current = aoFechar; });
  const pedirParaVoltar = () => { if (!cancelarConfirmacaoDoTopo()) voltar.current(); };
  return (
    <Modal ref={semPapelNoModal} visible animationType="none" onRequestClose={() => { if (Platform.OS !== 'web' || !escDeOutraCamada()) pedirParaVoltar(); }}>
      <ComMargemDaJanela>
        <VoltarDaJanela.Provider value={voltar}><Conteudo {...props} aoVoltar={pedirParaVoltar} /></VoltarDaJanela.Provider>
      </ComMargemDaJanela>
    </Modal>
  );
}

const NOMES = { durante: 'Cardio em andamento', como: 'Como foi o cardio', salvou: 'Cardio salvo' } as const;

function Conteudo({ etapa, andamento, noExercicio, aoVoltar, aoMudarTimer, aoChegarAoFim, aoAvisarMeta, aoVoltarDoComoFoi, aoSalvo, aoIrPara, ...durante }: Props & { aoVoltar: () => void }) {
  const { cores } = useTema();
  const margem = useMargemDaJanela();
  const teclado = useTecladoDaWeb();
  const nome = useId();
  const [elemento, setElemento] = useState<HTMLElement | null>(null);
  const portal = { nome, elemento };
  useFolhaNoHistorico(aoVoltar, portal);
  // Quem estava com o foco ao abrir (web) volta a tê-lo ao fechar, se ainda existir.
  const [quemAbriu] = useState(() => (Platform.OS === 'web' ? (document.activeElement as HTMLElement | null) : null));
  useEffect(() => () => { if (quemAbriu?.isConnected) quemAbriu.focus(); }, [quemAbriu]);
  // Buscado enquanto o aluno preenche, para o recorde aparecer na hora em que ele salva.
  const { completo } = useHistoricoDoCardio(etapa.em !== 'durante');
  const doBloco = andamento?.cardio && fasesDoBloco(andamento.cardio).length ? andamento.cardio : null;
  return (
    <PortalDaFolha.Provider value={portal}>
      <GestureHandlerRootView style={estilos.cheia}>
        <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={[estilos.cheia, { backgroundColor: cores.fundo }, teclado ? { paddingBottom: teclado } : null]}>
          <View role="dialog" aria-modal aria-label={etapa.em === 'como' && etapa.alvo.registro ? 'Editar cardio' : NOMES[etapa.em]} accessibilityViewIsModal testID="janela-do-cardio"
            style={[estilos.cheia, { paddingTop: margem.top, paddingBottom: margem.bottom }]}>
            {etapa.em === 'como' ? <ComoFoi alvo={etapa.alvo} aoFechar={aoVoltarDoComoFoi} aoSalvo={aoSalvo} />
              : etapa.em === 'salvou' ? <CardioSalvo registro={etapa.registro} historico={completo} noExercicio={noExercicio} aoFechar={durante.aoFechar} aoIrPara={aoIrPara} />
                : !andamento ? null
                  : doBloco ? <DuranteOIntervalado {...durante} andamento={andamento} cardio={doBloco} aoMudarTimer={aoMudarTimer} aoChegarAoFim={aoChegarAoFim} />
                    : <DuranteOCardio {...durante} andamento={andamento} aoAvisarMeta={aoAvisarMeta} />}
          </View>
        </KeyboardAvoidingView>
        <View ref={(no) => { setElemento(Platform.OS === 'web' ? (no as unknown as HTMLElement | null) : null); }} style={StyleSheet.absoluteFill} pointerEvents="box-none"><PortalHost name={nome} /></View>
      </GestureHandlerRootView>
    </PortalDaFolha.Provider>
  );
}

const estilos = StyleSheet.create({ cheia: { flex: 1 } });
