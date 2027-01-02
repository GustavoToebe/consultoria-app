import { ArrowUp, Mic, Pause, Play, Square, Trash2 } from 'lucide-react-native';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { textoDoTempo } from '../../dominio/descanso';
import { SEGUNDOS_MAXIMOS } from '../../dominio/gravacaoDeVoz';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import type { Gravacao } from './gravacoes';
import type { GravadorDeVoz } from './useGravadorDeVoz';
import { useSemInternet } from './useSemInternet';

/** No lugar do campo de escrever enquanto a pessoa grava, ouve ou envia a mensagem de voz. `livre`: até quando a resposta vale. */
export function PainelDeVoz({ voz, livre }: { voz: GravadorDeVoz; livre: string }) {
  const { fase, gravacao } = voz;
  if (fase.tipo === 'pedindo') {
    return (
      <Painel icone={<IconeDoMicrofone />} titulo="Permita o microfone" detalhe={<Texto variante="pequeno">O navegador pede a permissão uma vez.</Texto>}
        acoes={<Botao rotulo="Cancelar" tipo="secundario" autoFocus aoTocar={voz.descartar} />} />
    );
  }
  if (fase.tipo === 'gravando') {
    return (
      <Painel icone={<IconeDoMicrofone />} titulo="Gravando" detalhe={<Relogio desde={fase.desde} aoChegarNoLimite={voz.parar} />}
        acoes={(
          <>
            <Botao rotulo="Descartar" tipo="secundario" Icone={Trash2} aoTocar={voz.descartar} />
            <Botao rotulo="Parar e ouvir" Icone={Square} autoFocus aoTocar={voz.parar} />
          </>
        )} />
    );
  }
  return gravacao ? <Pronta key={gravacao.idDoAparelho} gravacao={gravacao} livre={livre} voz={voz} /> : null;
}

const IconeDoMicrofone = () => {
  const { cores } = useTema();
  return <View style={estilos.icone}><Mic size={20} color={cores.texto} aria-hidden /></View>;
};

function Painel({ icone, titulo, detalhe, acoes, pe }: { icone: ReactNode; titulo: string; detalhe: ReactNode; acoes: ReactNode; pe?: ReactNode }) {
  return (
    <View role="group" aria-label="Mensagem de voz" style={estilos.painel}>
      <View style={estilos.linha}>
        <View style={estilos.estado}>
          {icone}
          <View style={estilos.textos}>
            <Texto role="status" style={estilos.titulo}>{titulo}</Texto>
            {detalhe}
          </View>
        </View>
        <View style={estilos.acoes}>{acoes}</View>
      </View>
      {pe}
    </View>
  );
}

/** O tempo decorrido. Fora da região viva: o leitor de tela não repete cada segundo. */
function Relogio({ desde, aoChegarNoLimite }: { desde: number; aoChegarNoLimite: () => void }) {
  const [segundos, setSegundos] = useState(0);
  const noLimite = useRef(aoChegarNoLimite);
  useEffect(() => { noLimite.current = aoChegarNoLimite; });
  useEffect(() => {
    const relogio = setInterval(() => {
      const passou = (performance.now() - desde) / 1000;
      setSegundos(Math.floor(passou));
      if (passou >= SEGUNDOS_MAXIMOS) noLimite.current();
    }, 250);
    return () => clearInterval(relogio);
  }, [desde]);
  return <Texto variante="pequeno" numerico>{`${textoDoTempo(segundos)} de ${textoDoTempo(SEGUNDOS_MAXIMOS)}`}</Texto>;
}

function Pronta({ gravacao: g, livre, voz }: { gravacao: Gravacao; livre: string; voz: GravadorDeVoz }) {
  const offline = useSemInternet();
  const { tocando, segundos, falhou, alternar } = useOuvir(g.bruto);
  const semInternet = offline && !g.enviando;
  const aviso = semInternet ? 'Sem internet: o áudio fica guardado aqui. Envie quando a conexão voltar.'
    : falhou ? 'Este navegador não conseguiu tocar o áudio, mas dá para enviar.'
      : g.segundos >= SEGUNDOS_MAXIMOS ? `A gravação parou no limite de ${SEGUNDOS_MAXIMOS / 60} minutos. Resposta livre até ${livre}` : `Resposta livre até ${livre}`;
  const total = textoDoTempo(Math.min(g.segundos, SEGUNDOS_MAXIMOS));
  return (
    <Painel icone={<IconeBotao Icone={tocando ? Pause : Play} rotulo={tocando ? 'Pausar' : 'Ouvir a gravação'} moldura aoTocar={alternar} />}
      titulo={g.enviando ? 'Enviando o áudio' : 'Áudio gravado'}
      detalhe={<Texto variante="pequeno" numerico>{tocando || segundos ? `${textoDoTempo(Math.floor(segundos))} de ${total}` : total}</Texto>}
      acoes={(
        <>
          <Botao rotulo="Descartar" tipo="secundario" Icone={Trash2} desabilitado={g.enviando} aoTocar={voz.descartar} />
          <Botao rotulo={g.erro ? 'Tentar de novo' : 'Enviar áudio'} Icone={ArrowUp} autoFocus carregando={g.enviando} desabilitado={semInternet} aoTocar={voz.enviar} />
        </>
      )}
      pe={(
        <>
          {g.erro ? <MensagemDeErro erro={g.erro} /> : null}
          <Texto variante="pequeno" aria-live="polite">{aviso}</Texto>
        </>
      )} />
  );
}

/** Ouvir antes de enviar: o áudio como o navegador gravou, que ele mesmo toca. Só roda na web, a única que grava. */
function useOuvir(audio: Blob) {
  const [tocando, setTocando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [falhou, setFalhou] = useState(false);
  const tocador = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => {
    const t = tocador.current;
    if (!t) return;
    t.pause();
    URL.revokeObjectURL(t.src);
    tocador.current = null;
  }, []);
  const alternar = () => {
    let t = tocador.current;
    if (!t) {
      t = tocador.current = new Audio(URL.createObjectURL(audio));
      const este = t;
      este.onplay = () => setTocando(true);
      este.onpause = () => setTocando(false);
      este.ontimeupdate = () => setSegundos(este.ended ? 0 : este.currentTime);
      este.onended = () => { setTocando(false); setSegundos(0); };
    }
    if (t.paused) t.play().then(() => setFalhou(false), (e: unknown) => { if ((e as Error).name !== 'AbortError') setFalhou(true); });
    else t.pause();
  };
  return { tocando, segundos, falhou, alternar };
}

const estilos = StyleSheet.create({
  painel: { gap: espaco(0.75) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  estado: { flexGrow: 1, flexShrink: 1, flexBasis: 180, flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  icone: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  textos: { flexShrink: 1, minWidth: 0 },
  titulo: { fontFamily: fontes.medio },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
