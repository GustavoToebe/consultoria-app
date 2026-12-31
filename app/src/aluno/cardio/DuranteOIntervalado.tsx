import { Pause, Play, SkipForward } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Cardio } from '../../api/tipos';
import { esforcoDaFase, nomeDaFase, tempoCurto, voltaDaFase, type TimerDoBloco } from '../../dominio/cardio';
import { textoDoTempo } from '../../dominio/descanso';
import { plural } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Botao } from '../../ui/Botao';
import { coresDaFase } from '../../ui/coresDaFase';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { fundoPintado } from '../../ui/superficiePintada';
import { Texto } from '../../ui/Texto';
import { useTelaAcesa } from '../useTelaAcesa';
import { rotuloDoTipo } from './alvoDoCardio';
import { TopoDoDurante, TRAVA_DO_CARDIO } from './DuranteOCardio';
import { ALTURA_DO_BOTAO, BotoesDaJanela, EtapaDaJanela, JANELA_BAIXA, type PropsDoDurante } from './EtapaDaJanela';
import { IconeDoCardio } from './IconeDoCardio';
import { TempoGigante } from './TempoGigante';
import { useRelogioDoIntervalado } from './useRelogioDoIntervalado';

/** Acima disto as barrinhas ficariam finas demais: vira uma barra só. */
const MAXIMO_DE_BARRINHAS = 20;
const SEGUNDOS_FINAIS = 3;

/**
 * O intervalado: a fase ocupa a tela, com o nome sempre escrito, a contagem gigante e o que vem depois. "Pausar" é o maior botão;
 * finalizar antes do fim pergunta. O fim da última fase abre o "Como foi?" e deixa o bloco feito (`useAcoesDoCardio.chegarAoFim`).
 */
export function DuranteOIntervalado({ andamento, cardio, aoFechar, aoPausarOuRetomar, aoFinalizar, aoDescartar, aoMudarTimer, aoChegarAoFim }: PropsDoDurante & {
  cardio: Cardio;
  aoMudarTimer: (timer: TimerDoBloco) => void;
  aoChegarAoFim: (parado: TimerDoBloco) => void;
}) {
  const { cores, variante } = useTema();
  const { width, height } = useWindowDimensions();
  const [confirmando, setConfirmando] = useState(false);
  const { timer } = andamento;
  const pausado = timer.pausadoEm != null;
  useTelaAcesa(!pausado, TRAVA_DO_CARDIO);
  const { relogio, anuncio, reler, pular } = useRelogioDoIntervalado({ timer, cardio, textoDoFim: 'Cardio concluído', aoTerminar: aoChegarAoFim });

  const fase = relogio?.fase ?? null;
  const volta = fase ? voltaDaFase(fase, cardio) : null;
  const total = cardio.intervalos?.voltas ?? 0;
  // No desaquecimento todos os intervalos já foram; no aquecimento, nenhum.
  const feitas = fase?.volta != null ? fase.volta - 1 : fase?.fase === 'AQUECIMENTO' ? 0 : total;
  const { pintada, contorno, destaque } = coresDaFase(pausado ? null : fase?.fase ?? null, cores, variante);
  const segundos = relogio?.segundos ?? 0;
  const noFim = !pausado && segundos > 0 && segundos <= SEGUNDOS_FINAIS;
  const baixa = height < JANELA_BAIXA;
  const teto = Math.max(baixa ? 72 : 96, Math.min(176, (height - 460) * 0.5));
  const esforco = fase ? esforcoDaFase(fase, cardio) : null;
  const faltam = total - feitas;
  const mudar = () => { aoPausarOuRetomar(); reler(pausado ? 'Cardio retomado' : 'Cardio pausado'); };
  const pularFase = () => { const novo = pular(timer); if (novo) aoMudarTimer(novo); };

  return (
    <EtapaDaJanela
      topo={(
        <TopoDoDurante aoFechar={aoFechar} aoDescartar={aoDescartar}>
          {volta ? null : <IconeDoCardio tipo={andamento.tipo} />}
          <Texto nivel={1} numerico numberOfLines={1} style={estilos.titulo}>{volta ? `Intervalo ${volta}` : rotuloDoTipo(andamento.tipo)}</Texto>
        </TopoDoDurante>
      )}
      rodape={(
        <BotoesDaJanela>
          <Botao rotulo={pausado ? 'Retomar' : 'Pausar'} rotuloAcessivel={pausado ? 'Retomar cardio' : 'Pausar cardio'} Icone={pausado ? Play : Pause} tipo="secundario" cheio style={[estilos.maior, baixa && estilos.dobro]} aoTocar={mudar} />
          <View style={[estilos.fila, baixa && estilos.dobro]}>
            <Botao rotulo="Pular fase" Icone={SkipForward} tipo="secundario" style={estilos.metade} aoTocar={pularFase} />
            <Botao rotulo="Finalizar" rotuloAcessivel="Finalizar cardio" tipo="secundario" style={estilos.metade} aoTocar={() => setConfirmando(true)} />
          </View>
        </BotoesDaJanela>
      )}>
      {/* Região viva separada do relógio: anuncia a troca de fase, a pausa e o fim, nunca cada segundo. */}
      <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite">{anuncio}</Texto>
      {total > MAXIMO_DE_BARRINHAS ? <BarraProgresso feitas={feitas} total={total} trilho={cores.superficie3} rotulo="Intervalos feitos" valorEmTexto={`${feitas} de ${total}`} /> : (
        <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={estilos.barrinhas}>
          {Array.from({ length: total }, (_, i) => (
            <View key={i} style={[estilos.barrinha, { backgroundColor: i < feitas ? cores.sucesso : i + 1 === fase?.volta ? cores.texto : cores.superficie3 }]} />
          ))}
        </View>
      )}
      <View testID="fase-do-cardio" style={[estilos.fase, pintada ? fundoPintado(pintada) : { backgroundColor: cores.superficie }, { borderColor: contorno }]}>
        <View style={estilos.textosDaFase}>
          <Texto nivel={2} style={estilos.nome}>{fase ? nomeDaFase(fase, cardio) : 'Terminado'}</Texto>
          {/* Sempre com uma linha: pausar não empurra o número. */}
          <Texto numerico style={estilos.esforco}>{pausado ? 'Pausado' : esforco ?? ' '}</Texto>
        </View>
        <View style={[estilos.contagem, { height: teto * 1.15 }]}>
          <TempoGigante texto={segundos < 60 ? String(segundos) : textoDoTempo(segundos)} tempo={`Faltam ${tempoCurto(segundos)} da fase`} largura={Math.min(width, 640) - espaco(10)}
            teto={noFim ? teto : teto * 0.84} cor={noFim ? destaque : pausado ? cores.textoSuave : cores.texto} />
        </View>
        {fase ? (
          <>
            <Texto numerico style={estilos.esforco}>de {fase.segundos < 60 ? plural(fase.segundos, 'segundo', 'segundos') : tempoCurto(fase.segundos)}</Texto>
            <View style={estilos.barra}>
              <BarraProgresso feitas={segundos} total={fase.segundos} cor={contorno} trilho={cores.superficie3}
                rotulo={`Tempo restante de ${nomeDaFase(fase, cardio).toLowerCase()}`} valorEmTexto={`${textoDoTempo(segundos)} de ${textoDoTempo(fase.segundos)}`} />
            </View>
          </>
        ) : null}
      </View>
      {relogio ? (
        <View style={[estilos.depois, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
          <View style={estilos.textos}>
            <Texto variante="suave">Depois</Texto>
            <Texto style={estilos.proxima}>{relogio.proxima ? nomeDaFase(relogio.proxima, cardio) : 'Fim do cardio'}</Texto>
          </View>
          {relogio.proxima ? <Texto numerico style={estilos.tempoDaProxima}>{textoDoTempo(relogio.proxima.segundos)}</Texto> : null}
        </View>
      ) : null}
      <PainelConfirmacao visivel={confirmando} titulo="Finalizar antes do fim?"
        mensagem={`${faltam > 0 ? `${faltam === 1 ? 'Falta 1 intervalo' : `Faltam ${faltam} intervalos`}. ` : ''}O tempo feito até aqui vai para o resumo.`}
        rotuloCancelar="Continuar o cardio" rotuloConfirmar="Finalizar agora"
        aoCancelar={() => setConfirmando(false)} aoConfirmar={() => { setConfirmando(false); aoFinalizar(); }} />
    </EtapaDaJanela>
  );
}

const estilos = StyleSheet.create({
  titulo: { fontFamily: fontes.semi, fontSize: 16, lineHeight: 22, flexShrink: 1 },
  barrinhas: { flexDirection: 'row', gap: espaco(0.5) },
  barrinha: { flex: 1, height: 5, borderRadius: 3 },
  fase: { flexGrow: 1, maxHeight: 520, borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(2.5), paddingVertical: espaco(3), alignItems: 'center', justifyContent: 'center', gap: espaco(1.5) },
  textosDaFase: { alignItems: 'center', gap: 2 },
  nome: { fontFamily: fontes.negrito, fontSize: 30, lineHeight: 38, textAlign: 'center' },
  esforco: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
  contagem: { justifyContent: 'center' },
  barra: { alignSelf: 'stretch', marginTop: espaco(0.5) },
  depois: { flexDirection: 'row', alignItems: 'center', gap: espaco(2), borderWidth: 1, borderRadius: RAIO, paddingHorizontal: espaco(2), paddingVertical: espaco(1.5) },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  proxima: { fontFamily: fontes.semi },
  tempoDaProxima: { fontFamily: fontes.semi, fontSize: 22, lineHeight: 28 },
  maior: { minHeight: espaco(8) },
  fila: { flexDirection: 'row', gap: espaco(1) },
  metade: { flex: 1, minWidth: 0, minHeight: ALTURA_DO_BOTAO },
  dobro: { flex: 1 },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
