import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeIso } from '../aluno/useDiaDeHoje';
import { mesDeIso, mudarMes, NOMES_DOS_DIAS, semanasDoMes } from '../dominio/calendario';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { IconeBotao } from './IconeBotao';
import { Texto } from './Texto';
import { TracoDeHoje } from './TracoDeHoje';

/** Posição do botão que abriu o calendário, em coordenadas da janela. */
export interface Ancora {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Props {
  ancora: Ancora;
  /** Data atual do campo (ISO) ou `null`. */
  valor: string | null;
  aoEscolher: (iso: string) => void;
  /** Sem ele o rodapé não tem "Limpar" (campo que não pode ficar vazio). */
  aoLimpar?: () => void;
  aoFechar: () => void;
  /** Primeiro e último dia que se pode escolher (ISO); fora deles o dia fica apagado e não toca. */
  minimo?: string;
  maximo?: string;
}

const LARGURA = 280;
const ALTURA = 344;
const FOLGA = 8;
const CELULA = 36;

/**
 * Calendário compacto que abre colado ao campo (embaixo, ou em cima se faltar espaço), sem escurecer a tela: mês
 * anterior/próximo, dias dos meses vizinhos esmaecidos, "Hoje" e "Limpar". Tocar fora fecha. Hoje tem o número na cor da
 * marca e o `TracoDeHoje` embaixo, como na agenda; o dia escolhido é a seleção neutra (`sobre` + contorno; painel no cartão com borda `borda`, 17/11) e, quando
 * é também hoje, mostra os dois (o traço fica). O nome acessível do dia diz ", hoje".
 */
export function Calendario({ ancora, valor, aoEscolher, aoLimpar, aoFechar, minimo, maximo }: Props) {
  const hoje = useHojeIso();
  const { cores, marcaTexto } = useTema();
  const { width, height } = useWindowDimensions();
  const [visto, setVisto] = useState(() => mesDeIso(valor, hoje));
  const semanas = semanasDoMes(visto);

  const direita = ancora.x + ancora.w;
  const esquerda = Math.max(FOLGA, Math.min(direita - LARGURA, width - LARGURA - FOLGA));
  const abaixo = ancora.y + ancora.h + 4;
  const cabeEmbaixo = abaixo + ALTURA <= height - FOLGA;
  const topo = cabeEmbaixo ? abaixo : Math.max(FOLGA, ancora.y - ALTURA - 4);

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={aoFechar}>
      <Pressable style={StyleSheet.absoluteFill} onPress={aoFechar} accessibilityLabel="Fechar calendário" />
      <View
        accessibilityViewIsModal
        style={[estilos.painel, { left: esquerda, top: topo, backgroundColor: cores.superficie, borderColor: cores.borda }]}>
        <View style={estilos.cabecalho}>
          <IconeBotao Icone={ChevronLeft} rotulo="Mês anterior" aoTocar={() => setVisto((v) => mudarMes(v, -1))} />
          <Texto numerico style={estilos.titulo}>
            {String(visto.mes + 1).padStart(2, '0')}/{visto.ano}
          </Texto>
          <IconeBotao Icone={ChevronRight} rotulo="Próximo mês" aoTocar={() => setVisto((v) => mudarMes(v, 1))} />
        </View>
        <View style={estilos.linha}>
          {NOMES_DOS_DIAS.map((nome) => (
            <Texto key={nome} variante="pequeno" style={estilos.nomeDoDia}>{nome}</Texto>
          ))}
        </View>
        {semanas.map((semana, si) => (
          <View key={si} style={estilos.linha}>
            {semana.map((d) => {
              const escolhido = d.iso === valor;
              const ehHoje = d.iso === hoje;
              const fora = (!!minimo && d.iso < minimo) || (!!maximo && d.iso > maximo);
              const cor = escolhido ? cores.texto : d.doMes ? (ehHoje ? marcaTexto : cores.texto) : cores.textoSuave;
              return (
                <Pressable
                  key={d.iso}
                  accessibilityRole="button"
                  accessibilityLabel={`${d.iso.split('-').reverse().join('/')}${ehHoje ? ', hoje' : ''}`}
                  accessibilityState={{ selected: escolhido, disabled: fora }}
                  disabled={fora}
                  // Na web o `selected` de um botão não vira atributo: o `aria-current` diz o escolhido, como no `MiniCalendario`.
                  aria-current={escolhido ? 'date' : undefined}
                  onPress={() => aoEscolher(d.iso)}
                  style={({ pressed }) => [estilos.dia, escolhido && { backgroundColor: cores.sobre, borderColor: cores.bordaCampo }, { opacity: fora ? 0.3 : pressed ? 0.7 : d.doMes ? 1 : 0.6 }]}>
                  <Texto numerico style={[estilos.numeroDia, { color: cor }]}>{d.dia}</Texto>
                  {/* Hoje esmaecido no mês vizinho fica sem o traço: a 60% ele perderia o 3:1. */}
                  {ehHoje && d.doMes ? <TracoDeHoje /> : null}
                </Pressable>
              );
            })}
          </View>
        ))}
        <View style={[estilos.rodape, { borderColor: cores.divisor }]}>
          <Pressable accessibilityRole="button" disabled={(!!maximo && hoje > maximo) || (!!minimo && hoje < minimo)} onPress={() => aoEscolher(hoje)} style={({ pressed }) => [estilos.botaoRodape, pressed && { backgroundColor: cores.sobre }]}>
            <Texto style={[estilos.acao, { color: marcaTexto }]}>Hoje</Texto>
          </Pressable>
          {aoLimpar ? (
            <Pressable accessibilityRole="button" onPress={aoLimpar} style={({ pressed }) => [estilos.botaoRodape, pressed && { backgroundColor: cores.sobre }]}>
              <Texto style={[estilos.acao, { color: marcaTexto }]}>Limpar</Texto>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

/** Ícone para abrir o calendário dentro do campo de data. */
export function BotaoCalendario({ aoTocar }: { aoTocar: () => void }) {
  const { cores } = useTema();
  return <IconeBotao Icone={CalendarDays} rotulo="Abrir calendário" aoTocar={aoTocar} cor={cores.textoSuave} />;
}

const estilos = StyleSheet.create({
  painel: {
    position: 'absolute',
    width: LARGURA,
    height: ALTURA,
    borderWidth: 1,
    borderRadius: RAIO,
    paddingHorizontal: espaco(1),
    paddingTop: espaco(0.5),
  },
  cabecalho: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titulo: { fontFamily: fontes.semi, fontSize: 15 },
  linha: { flexDirection: 'row' },
  nomeDoDia: { flex: 1, textAlign: 'center', paddingVertical: espaco(0.5) },
  dia: { flex: 1, height: CELULA, alignItems: 'center', justifyContent: 'center', borderRadius: RAIO_CONTROLE, borderWidth: 1, borderColor: 'transparent' },
  numeroDia: { fontFamily: fontes.semi, fontSize: 15 },
  rodape: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 'auto', borderTopWidth: 1, paddingVertical: espaco(0.5) },
  botaoRodape: { minHeight: ALVO_TOQUE, justifyContent: 'center', paddingHorizontal: espaco(1.5), borderRadius: RAIO_CONTROLE },
  acao: { fontFamily: fontes.semi, fontSize: 14 },
});
