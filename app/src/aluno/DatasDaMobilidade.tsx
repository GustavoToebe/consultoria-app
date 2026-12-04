import { CalendarDays, Check } from 'lucide-react-native';
import { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { dataCurta } from '../dominio/formatos';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { coresDaSelecao } from '../ui/selecao';
import { Texto } from '../ui/Texto';

/**
 * Escolha do dia para marcar a mobilidade ("19/10" com "Hoje" embaixo, "18/10"...): é um seletor na própria tela (grupo de
 * rádio), então o dia aberto segue a seleção neutra do app (`ui/selecao`, contorno de 2 px), e o desenho do chip é o das
 * datas do treino (`DatasDaDivisao`, 04/12): ✓ no dia com algum item feito, calendário nos outros. A água do dia usa
 * os mesmos chips (`assunto` "Água", ✓ = dia com registro). `arranjo="linha"` (água no apoio do PC, 28/11): os dias
 * anteriores numa linha só, rolável na horizontal e aberta no fim (o dia mais perto de hoje), e "Hoje" fixo à direita, fora
 * da rolagem; o mesmo grupo de rádio. O padrão quebra em várias linhas.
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
  const jaAbriuNoFim = useRef(false);
  const chip = (d: string) => {
    const escolhido = d === atual;
    const feito = comAlgoFeito(d);
    // Como os chips do treino (`DatasDaDivisao`, 04/12): ✓ no dia feito e o calendário no resto, "Hoje" escrito embaixo da
    // data. O dia aberto é a seleção neutra com o contorno de 2 px; todos com a mesma largura mínima e a mesma altura.
    const Icone = feito ? Check : CalendarDays;
    return (
      <Pressable
        key={d}
        accessibilityRole="radio"
        accessibilityLabel={`${assunto}, ${dataCurta(d)}${d === hoje ? ', hoje' : ''}${feito ? `, ${textoDoMarcado}` : ''}`}
        aria-checked={escolhido}
        accessibilityState={{ checked: escolhido }}
        onPress={() => { if (!escolhido) aoAbrir(d); }}
        style={({ pressed }) => [
          estilos.chip,
          {
            // Seleção neutra (`ui/selecao`): superfície de seleção + contorno forte, nunca inversão nem cor.
            backgroundColor: coresDaSelecao(cores, escolhido || pressed).fundo,
            borderColor: escolhido ? cores.texto : cores.bordaCampo,
            borderWidth: escolhido ? BORDA_DO_ESCOLHIDO : 1,
            // A borda mais grossa entra no lugar do respiro: o chip escolhido não muda de tamanho.
            paddingHorizontal: espaco(1) - (escolhido ? BORDA_DO_ESCOLHIDO - 1 : 0),
          },
        ]}>
        <View style={estilos.data}>
          <Icone size={16} color={feito ? cores.texto : cores.textoSuave} strokeWidth={2.5} aria-hidden />
          <Texto numerico style={[estilos.texto, { color: cores.texto }]}>{dataCurta(d)}</Texto>
        </View>
        {d === hoje ? <Texto variante="pequeno" style={[estilos.hojeTexto, { color: cores.texto }]}>Hoje</Texto> : null}
      </Pressable>
    );
  };
  const grupo = { accessibilityRole: 'radiogroup', accessibilityLabel: `Dia da ${assunto.toLowerCase()}` } as const;
  if (arranjo === 'linha') {
    const anteriores = datas.filter((d) => d !== hoje);
    return (
      <View style={estilos.linha} {...grupo}>
        {/* Abre no fim uma vez só (o ✓ que aparece depois muda a largura e não pode puxar a rolagem de quem voltou dias). */}
        <ScrollView ref={rolagem} horizontal style={estilos.rolagem} contentContainerStyle={estilos.anteriores}
          onContentSizeChange={() => { if (!jaAbriuNoFim.current) { jaAbriuNoFim.current = true; rolagem.current?.scrollToEnd({ animated: false }); } }}>
          {anteriores.map(chip)}
        </ScrollView>
        {datas.includes(hoje) ? <View style={estilos.hoje}>{chip(hoje)}</View> : null}
      </View>
    );
  }
  return <View style={estilos.chips} {...grupo}>{datas.map(chip)}</View>;
}

const FOLGA_DO_FOCO = 3;
/** Contorno do dia aberto (o mesmo peso do "Hoje" e da data aberta nos chips do treino). */
const BORDA_DO_ESCOLHIDO = 2;

const estilos = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  // `minWidth: 0`: sem ele a rolagem cresce até caber todos e empurra o "Hoje" para fora do cartão.
  rolagem: { flex: 1, minWidth: 0 },
  // Folga de 3 px em volta: a rolagem corta o que passa dela, e o anel de foco do chip fica fora dele. A barra de rolagem
  // da web fica embaixo dos chips, sem encostar neles.
  anteriores: { gap: espaco(1), padding: FOLGA_DO_FOCO, paddingBottom: espaco(1) },
  hoje: { paddingVertical: FOLGA_DO_FOCO },
  // Altura fixa para caber "Hoje" embaixo da data sem que o chip de hoje fique maior que os outros (como no treino); a
  // largura mínima deixa os dias com a mesma largura na grade que quebra.
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: ALVO_TOQUE + espaco(1.5),
    minWidth: espaco(11),
    borderRadius: RAIO,
    borderWidth: 1,
  },
  data: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  texto: { fontFamily: fontes.semi, fontSize: 15 },
  hojeTexto: { fontFamily: fontes.semi, lineHeight: 16 },
});
