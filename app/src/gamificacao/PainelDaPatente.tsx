import { Play } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ResumoDaGamificacao } from '../api/gamificacaoTipos';
import { nomeDaPatente, progressoDaPatente, textoDaSequencia, textoDasFolgas, textoDoFimDaTemporada, textoDoXp } from '../dominio/gamificacao';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../tema/tokens';
import { BarraProgresso } from '../ui/BarraProgresso';
import { Patente } from '../ui/Patente';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';

/**
 * Elo, XP, barra até o próximo e a sequência: o miolo do cartão no Início, na tela de conquistas e na ficha. Com temporada
 * em andamento, diz qual é e quando termina. Com `aoTocarNoSimbolo` (Conquistas do aluno), o símbolo é um botão que passa a
 * animação do elo de novo; `tamanho` é o do símbolo.
 */
export function PainelDaPatente({ resumo, aoTocarNoSimbolo, tamanho = 64 }: { resumo: ResumoDaGamificacao; aoTocarNoSimbolo?: () => void; tamanho?: number }) {
  const { cores } = useTema();
  const nome = nomeDaPatente(resumo.patente);
  const progresso = progressoDaPatente(resumo.xp, resumo.patente, resumo.seguinte);
  return (
    <View style={estilos.linha}>
      {aoTocarNoSimbolo ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Ver a animação do elo ${nome}`} onPress={aoTocarNoSimbolo}
          style={(estado) => [estilos.simbolo, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
          <Patente patente={resumo.patente} estilo={resumo.estiloDoElo} tamanho={tamanho} />
          <View aria-hidden style={[estilos.play, { backgroundColor: cores.superficie, borderColor: cores.bordaCampo }]}><Play size={10} color={cores.texto} fill={cores.texto} /></View>
        </Pressable>
      ) : <Patente patente={resumo.patente} estilo={resumo.estiloDoElo} tamanho={tamanho} />}
      <View style={estilos.textos}>
        {resumo.temporada ? (
          <View style={estilos.topo}>
            <Texto variante="pequeno" cor={cores.texto} style={estilos.temporada}>{resumo.temporada.nome}</Texto>
            <Texto variante="pequeno" numerico>{textoDoFimDaTemporada(resumo.temporada)}</Texto>
          </View>
        ) : null}
        <View style={estilos.topo}>
          <Texto variante="subtitulo">{nome}</Texto>
          <Texto variante="suave" numerico>{textoDoXp(resumo.xp)}</Texto>
        </View>
        <BarraProgresso feitas={progresso.feito} total={progresso.total} cor={cores.conquista} trilho={cores.faixaForte}
          rotulo="Progresso até o próximo elo" valorEmTexto={`${nome}. ${progresso.texto}.`} />
        {/* Lado a lado quando cabe (o cartão baixo mantém as colunas do Início niveladas); no celular, uma embaixo da outra. */}
        <View style={estilos.topo}>
          <Texto variante="pequeno" numerico>{progresso.texto}</Texto>
          <Texto variante="pequeno" numerico>{`${textoDaSequencia(resumo.sequencia)} · ${textoDasFolgas(resumo.sequencia.folgas)}`}</Texto>
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  simbolo: { borderRadius: RAIO_CONTROLE },
  play: { position: 'absolute', right: 0, bottom: 0, width: 20, height: 20, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  temporada: { fontFamily: fontes.semi },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: espaco(2) },
});
