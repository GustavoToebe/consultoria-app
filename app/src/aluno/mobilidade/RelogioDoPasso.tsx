import { Pause, Play, RotateCcw } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, AppState, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { textoDoTempo } from '../../dominio/descanso';
import { iniciarRelogio, lerRelogio, pausarRelogio, retomarRelogio, type RelogioDaDose } from '../../dominio/doseEmTempo';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { AnelProgresso } from '../../ui/AnelProgresso';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';
import { vibrar } from '../../ui/vibrar';

/** Relógio de parede lido nos toques e no intervalo (fora da renderização). */
const instante = () => Date.now();

/**
 * O relógio do item com dose em tempo. Só começa no toque, conta pelo horário de término (`dominio/doseEmTempo`; o intervalo
 * só redesenha, então o app no fundo volta certo) e no fim vibra e diz "Tempo concluído": não marca nem avança. O estado é
 * daqui, sem encostar no descanso do treino, que segue contando na barra dele. Trocar de item desmonta e zera.
 */
export function RelogioDoPasso({ segundos }: { segundos: number }) {
  const { cores } = useTema();
  const { height } = useWindowDimensions();
  const [relogio, setRelogio] = useState<RelogioDaDose | null>(null);
  const [agora, setAgora] = useState(instante);
  const [anuncio, setAnuncio] = useState('');
  const contando = !!relogio && relogio.pausadoEm === undefined;

  const anunciar = (texto: string) => {
    setAnuncio(texto);
    // No iOS a região viva não é lida; no Android e na web, sim (anunciar nos dois repetiria).
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(texto);
  };
  const mudar = (novo: RelogioDaDose, t: number, texto: string) => {
    setRelogio(novo);
    setAgora(t);
    anunciar(texto);
  };

  useEffect(() => {
    if (!relogio || relogio.pausadoEm !== undefined) return;
    // O intervalo e a volta do `AppState` podem disparar antes de o efeito desligar: termina uma vez só.
    let acabou = false;
    const tique = () => {
      if (acabou) return;
      const t = instante();
      setAgora(t);
      if (lerRelogio(relogio, t).fase !== 'TERMINADO') return;
      acabou = true;
      clearInterval(intervalo);
      vibrar.sucesso();
      anunciar('Tempo concluído');
    };
    const intervalo = setInterval(tique, 250);
    const app = AppState.addEventListener('change', tique);
    return () => {
      clearInterval(intervalo);
      app.remove();
    };
  }, [relogio]);

  const total = textoDoTempo(segundos);
  const lido = relogio ? lerRelogio(relogio, agora) : null;
  const acabou = lido?.fase === 'TERMINADO';
  const comecar = (texto: string) => { const t = instante(); mudar(iniciarRelogio(segundos, t), t, texto); };
  const alternar = () => {
    if (!relogio) return;
    const t = instante();
    if (contando) mudar(pausarRelogio(relogio, t), t, 'Pausado');
    else mudar(retomarRelogio(relogio, t), t, 'Continuando');
  };
  // Janela baixa (celular pequeno, navegador com as barras): o anel encolhe para os botões do relógio caberem sem rolar.
  const tamanho = height < 720 ? 168 : 232;

  return (
    <View style={estilos.relogio}>
      <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite">{anuncio}</Texto>
      <View style={{ width: tamanho, height: tamanho }}>
        <AnelProgresso proporcao={lido ? lido.proporcao : 1} rotulo="Tempo restante" tamanho={tamanho} espessura={12} duracao={250}
          cor={cores.informacao} trilho={cores.superficie3} />
        <View style={estilos.centro} pointerEvents="none">
          <Texto numerico style={estilos.tempo} accessibilityRole="timer" accessibilityLabel={`${lido ? lido.segundos : segundos} segundos`}>{lido ? lido.texto : total}</Texto>
          <Texto numerico variante="suave">{acabou ? 'Tempo concluído' : relogio && !contando ? 'Pausado' : `de ${total}`}</Texto>
        </View>
      </View>
      <View style={estilos.botoes}>
        {!relogio ? <Botao rotulo={`Iniciar ${total}`} tipo="secundario" Icone={Play} aoTocar={() => comecar('Tempo iniciado')} />
          : !acabou ? <Botao rotulo={contando ? 'Pausar' : 'Continuar'} tipo="secundario" Icone={contando ? Pause : Play} aoTocar={alternar} /> : null}
        {relogio ? <Botao rotulo="Recomeçar" tipo="secundario" Icone={RotateCcw} aoTocar={() => comecar('Tempo reiniciado')} /> : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  relogio: { alignItems: 'center', gap: espaco(2) },
  centro: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  tempo: { fontFamily: fontes.negrito, fontSize: 48, lineHeight: 56 },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: espaco(1) },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
