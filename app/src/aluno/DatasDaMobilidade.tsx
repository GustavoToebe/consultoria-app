import { Check } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { dataCurta } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { Esmaecido, LARGURA_ESMAECIDO, useEsmaecimento } from '../ui/FaixaDeChips';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';

/** Folga em volta da fileira: a rolagem corta o que passa dela, e o halo e o anel de foco do chip ficam fora dele. */
const FOLGA = 3;
const VAO = espaco(1);

/**
 * Escolha do dia para marcar a mobilidade, no desenho das "Outras datas" do treino (`DatasDaDivisao`, limpeza de 04/12):
 * uma fileira só de chips da mesma altura, rolagem lateral com o esmaecido da `FaixaDeChips` quando não cabe, sem ícone de
 * calendário; "Hoje · dd/mm" é um chip igual aos outros. O dia aberto tem o destaque da cor de ação (`acaoSuave`, contorno
 * `acao` e halo, como o `SeletorDeSessoes`) e o ✓ pequeno diz só "dia com algo feito". Ao abrir, a fileira rola até o dia
 * aberto. Continua um grupo de rádio (o dia aberto é o marcado). A água do dia usa os mesmos chips (`assunto` "Água", ✓ =
 * dia com registro); `arranjo="linha"` (água no apoio do PC, 28/11) deixa o chip de hoje fixo à direita, fora da rolagem.
 * O padrão (`'quebrar'`, nome antigo) põe todos os dias na mesma fileira rolável.
 */
export function DatasDaMobilidade({
  datas,
  hoje,
  atual,
  comAlgoFeito,
  aoAbrir,
  assunto = 'Mobilidade',
  textoDoMarcado = 'com algo feito',
  arranjo = 'quebrar',
}: {
  datas: string[];
  hoje: string;
  /** A data que a tela está mostrando. */
  atual: string;
  comAlgoFeito: (data: string) => boolean;
  aoAbrir: (data: string) => void;
  /** Para o leitor de tela: "Mobilidade, 18/10" / "Dia da mobilidade". */
  assunto?: string;
  /** O que o ✓ quer dizer, para o leitor de tela. */
  textoDoMarcado?: string;
  arranjo?: 'quebrar' | 'linha';
}) {
  const { cores } = useTema();
  const rolagem = useRef<ScrollView>(null);
  const { direita, esquerda, medidas } = useEsmaecimento();
  const [largura, setLargura] = useState(0);
  // Largura de cada chip: a posição do dia aberto sai da soma das anteriores (na web o onLayout de um chip só dispara quando
  // ele muda de tamanho, e o ✓ que chega depois empurra os seguintes), como na referência.
  const [larguras, setLarguras] = useState<Readonly<Record<string, number>>>({});
  const hojeFixo = arranjo === 'linha' && datas.includes(hoje);
  const naRolagem = hojeFixo ? datas.filter((d) => d !== hoje) : datas;
  // Com hoje fixo fora da rolagem e aberto, a rolagem abre no fim (o dia mais perto de hoje).
  const alvo = naRolagem.includes(atual) ? atual : naRolagem[naRolagem.length - 1];

  // Rola só o necessário para o dia aberto caber inteiro (sem o esmaecido por cima).
  useEffect(() => {
    const indice = alvo === undefined ? -1 : naRolagem.indexOf(alvo);
    const anteriores = naRolagem.slice(0, indice).map((d) => larguras[d]);
    const propria = alvo === undefined ? undefined : larguras[alvo];
    if (!largura || indice < 0 || propria === undefined || anteriores.some((w) => w === undefined)) return;
    const x = FOLGA + anteriores.reduce<number>((soma, w) => soma + (w ?? 0) + VAO, 0);
    const fim = x + propria + (indice < naRolagem.length - 1 ? LARGURA_ESMAECIDO : FOLGA);
    if (fim > largura) rolagem.current?.scrollTo({ x: fim - largura, animated: false });
  }, [largura, larguras, naRolagem, alvo]);

  const chip = (d: string) => {
    const escolhido = d === atual;
    const feito = comAlgoFeito(d);
    const corDoTexto = escolhido ? cores.acao : cores.texto;
    return (
      <Pressable
        key={d}
        accessibilityRole="radio"
        accessibilityLabel={`${assunto}, ${dataCurta(d)}${d === hoje ? ', hoje' : ''}${feito ? `, ${textoDoMarcado}` : ''}`}
        aria-checked={escolhido}
        accessibilityState={{ checked: escolhido }}
        onPress={() => { if (!escolhido) aoAbrir(d); }}
        onLayout={(e: LayoutChangeEvent) => {
          const w = e.nativeEvent.layout.width;
          setLarguras((antes) => (antes[d] === w ? antes : { ...antes, [d]: w }));
        }}
        style={(estado) => [
          estilos.chip,
          escolhido
            ? { backgroundColor: cores.acaoSuave, borderColor: cores.acao, boxShadow: `0px 0px 0px ${FOLGA}px ${cores.acaoSuave}` }
            : { backgroundColor: sobre(estado) ? cores.sobre : cores.superficie2, borderColor: cores.borda },
        ]}>
        {feito ? <Check size={14} color={corDoTexto} strokeWidth={2.5} aria-hidden /> : null}
        <Texto numerico numberOfLines={1} style={[estilos.texto, { color: corDoTexto, fontFamily: escolhido ? fontes.semi : fontes.medio }]}>
          {d === hoje ? `Hoje · ${dataCurta(d)}` : dataCurta(d)}
        </Texto>
      </Pressable>
    );
  };

  return (
    <View style={estilos.linha} accessibilityRole="radiogroup" accessibilityLabel={`Dia da ${assunto.toLowerCase()}`}>
      <View style={estilos.area}>
        <ScrollView
          ref={rolagem}
          horizontal
          showsHorizontalScrollIndicator={false}
          {...medidas}
          onLayout={(e) => { medidas.onLayout(e); setLargura(e.nativeEvent.layout.width); }}
          contentContainerStyle={estilos.fileira}>
          {naRolagem.map(chip)}
        </ScrollView>
        {direita ? <Esmaecido cor={cores.superficie} lado="direita" /> : null}
        {esquerda ? <Esmaecido cor={cores.superficie} lado="esquerda" /> : null}
      </View>
      {hojeFixo ? <View style={estilos.hoje}>{chip(hoje)}</View> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // As duas folgas (fim da rolagem e volta do "Hoje" fixo) já somam parte do vão entre os chips.
  linha: { flexDirection: 'row', alignItems: 'center', gap: VAO - 2 * FOLGA },
  // `minWidth: 0`: sem ele a rolagem cresce até caber todos e empurra o "Hoje" fixo para fora do cartão.
  area: { position: 'relative', flex: 1, minWidth: 0 },
  fileira: { flexDirection: 'row', alignItems: 'center', gap: VAO, padding: FOLGA },
  hoje: { padding: FOLGA },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaco(0.5),
    minHeight: ALVO_TOQUE,
    minWidth: ALVO_TOQUE,
    paddingHorizontal: espaco(1.5),
    borderRadius: RAIO,
    borderWidth: 1,
  },
  texto: { fontSize: 14 },
});
