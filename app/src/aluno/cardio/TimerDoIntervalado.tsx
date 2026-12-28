import { Pause, Play, SkipForward, Square } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Cardio } from '../../api/tipos';
import { esforcoDaFase, iniciarTimer, nomeDaFase, pausarTimer, retomarTimer, tempoCurto, voltaDaFase, type TimerDoBloco } from '../../dominio/cardio';
import { textoDoTempo } from '../../dominio/descanso';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Botao } from '../../ui/Botao';
import { useEmPrevia } from '../../ui/emPrevia';
import { fundoPintado, superficiePintada } from '../../ui/superficiePintada';
import { Texto } from '../../ui/Texto';
import { useRelogioDoIntervalado } from './useRelogioDoIntervalado';

/** Relógio de parede lido nos toques (fora da renderização). */
const instante = () => Date.now();

/**
 * Timer do intervalado dentro do cartão do bloco, com o estado só dele: o da prévia "Ver como o aluno" e o do bloco que não é do
 * plano em uso (sem registro para guardar). No aluno, o intervalado do plano corre na tela cheia (`DuranteOIntervalado`). Painel
 * pintado de azul (`informacao`), a contagem de cada fase de `fasesDoBloco`, pausar, retomar, pular e parar; ao fim marca o
 * bloco pelo mesmo caminho do ✓ (`aoTerminar`), uma vez. O tique, a vibração e o anúncio são de `useRelogioDoIntervalado`.
 */
export function TimerDoIntervalado({ cardio, numero, feita, aoTerminar, aoMudarEmCurso }: {
  cardio: Cardio;
  /** Número do bloco, para os nomes acessíveis. */
  numero: number;
  feita: boolean;
  /** Marca o bloco como feito (o mesmo registro do ✓). */
  aoTerminar: () => void;
  /** Avisa quando o timer começa e quando acaba: o cartão da sanfona não recolhe (e não desmonta o timer) enquanto ele corre. */
  aoMudarEmCurso?: (emCurso: boolean) => void;
}) {
  const { cores, variante } = useTema();
  const emPrevia = useEmPrevia();
  const [timer, setTimer] = useState<TimerDoBloco | null>(null);
  const emCurso = timer !== null;
  useEffect(() => {
    aoMudarEmCurso?.(emCurso);
  }, [emCurso, aoMudarEmCurso]);
  const principal = useRef<View>(null);
  const { relogio: ativo, anuncio, anunciar, reler, irPara, pular: pularDaqui, esquecerFase } = useRelogioDoIntervalado({
    timer, cardio, textoDoFim: `Bloco ${numero} concluído`,
    aoTerminar: () => {
      setTimer(null);
      // Na prévia do treinador o timer roda, mas nada é marcado.
      if (!feita && !emPrevia) aoTerminar();
    },
  });

  const pausarOuRetomar = () => {
    const t = instante();
    if (!timer) {
      const novo = iniciarTimer(t);
      setTimer(novo);
      irPara(novo);
    } else if (timer.pausadoEm != null) {
      setTimer(retomarTimer(timer, t));
      reler('Timer retomado');
    } else {
      setTimer(pausarTimer(timer, t));
      reler('Timer pausado');
    }
  };
  const pular = () => {
    if (!timer) return;
    const novo = pularDaqui(timer);
    if (novo) setTimer(novo);
    else principal.current?.focus();
  };
  const parar = () => {
    setTimer(null);
    esquecerFase();
    anunciar('Timer parado');
    // O "Parar timer" some ao parar: o foco volta ao botão que fica ("Iniciar timer").
    principal.current?.focus();
  };

  const pintada = superficiePintada(cores.informacao, cores.superficie, variante, cores);
  const pausado = !!timer && timer.pausadoEm != null;
  const rotuloPrincipal = !timer ? 'Iniciar timer' : pausado ? 'Retomar' : 'Pausar';
  const fase = ativo?.fase ?? null;
  const volta = fase ? voltaDaFase(fase, cardio) : null;
  const esforco = fase ? esforcoDaFase(fase, cardio) : null;
  const depois = ativo ? (ativo.proxima ? `Depois: ${nomeDaFase(ativo.proxima, cardio)} ${tempoCurto(ativo.proxima.segundos)}` : 'Depois: fim do bloco') : null;

  return (
    <View
      style={[estilos.timer, ativo ? [estilos.painel, fundoPintado(pintada), { borderColor: pintada.borda }] : null]}
      accessibilityRole={ativo ? 'timer' : undefined}
      aria-label={ativo ? `Timer do bloco ${numero}` : undefined}>
      {/* Região viva separada do relógio: anuncia a troca de fase e o fim, nunca cada segundo. */}
      <Texto style={estilos.soParaLeitor} accessibilityLiveRegion="polite">{anuncio}</Texto>
      {ativo && fase ? (
        <>
          <View style={estilos.linha}>
            <View style={estilos.fase}>
              <Texto variante="bloco" style={estilos.nomeDaFase}>{nomeDaFase(fase, cardio)}</Texto>
              {esforco || pausado ? (
                <Texto variante="pequeno" numerico>{[esforco, pausado ? 'Pausado' : null].filter(Boolean).join(' · ')}</Texto>
              ) : null}
            </View>
            {volta ? <Texto numerico style={estilos.volta}>Intervalo {volta}</Texto> : null}
          </View>
          <Texto numerico style={estilos.numero} cor={cores.texto} accessibilityLabel={`${ativo.segundos} segundos restantes`}>{ativo.texto}</Texto>
          <BarraProgresso feitas={ativo.segundos} total={fase.segundos} cor={cores.informacao} trilho={cores.superficie2}
            rotulo={`Tempo restante de ${nomeDaFase(fase, cardio).toLowerCase()}`} valorEmTexto={`${ativo.texto} de ${textoDoTempo(fase.segundos)}`} />
          {depois ? <Texto variante="pequeno" numerico>{depois}</Texto> : null}
        </>
      ) : null}
      <View style={estilos.acoes}>
        <Botao
          ref={principal}
          rotulo={rotuloPrincipal}
          rotuloAcessivel={`${!timer ? 'Iniciar timer' : pausado ? 'Retomar timer' : 'Pausar timer'} do bloco ${numero}`}
          Icone={timer && !pausado ? Pause : Play}
          tipo="secundario"
          aoTocar={pausarOuRetomar}
        />
        {timer ? (
          pausado
            ? <Botao rotulo="Parar timer" rotuloAcessivel={`Parar timer do bloco ${numero}`} Icone={Square} tipo="secundario" aoTocar={parar} />
            : <Botao rotulo="Pular fase" rotuloAcessivel={`Pular fase do bloco ${numero}`} Icone={SkipForward} tipo="secundario" aoTocar={pular} />
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  timer: { gap: espaco(1) },
  painel: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5) },
  linha: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(1) },
  fase: { flex: 1, minWidth: 0, gap: 2 },
  nomeDaFase: { fontFamily: fontes.semi, fontSize: 16 },
  volta: { fontFamily: fontes.semi },
  numero: { fontFamily: fontes.negrito, fontSize: 32, lineHeight: 38 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  soParaLeitor: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
