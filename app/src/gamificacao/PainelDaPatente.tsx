import { StyleSheet, View } from 'react-native';

import type { ResumoDaGamificacao } from '../api/gamificacaoTipos';
import { nomeDaPatente, progressoDaPatente, textoDaSequencia, textoDasFolgas, textoDoXp } from '../dominio/gamificacao';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { BarraProgresso } from '../ui/BarraProgresso';
import { Patente } from '../ui/Patente';
import { Texto } from '../ui/Texto';

/** Patente, XP, barra até a próxima e a sequência: o miolo do cartão no Início, na tela de conquistas e na ficha. */
export function PainelDaPatente({ resumo }: { resumo: ResumoDaGamificacao }) {
  const { cores } = useTema();
  const nome = nomeDaPatente(resumo.patente);
  const progresso = progressoDaPatente(resumo.xp, resumo.patente, resumo.seguinte);
  return (
    <View style={estilos.linha}>
      <Patente patente={resumo.patente} tamanho={64} />
      <View style={estilos.textos}>
        <View style={estilos.topo}>
          <Texto variante="subtitulo">{nome}</Texto>
          <Texto variante="suave" numerico>{textoDoXp(resumo.xp)}</Texto>
        </View>
        <BarraProgresso feitas={progresso.feito} total={progresso.total} cor={cores.conquista} trilho={cores.faixaForte}
          rotulo="Progresso até a próxima patente" valorEmTexto={`${nome}. ${progresso.texto}.`} />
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
  textos: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: espaco(2) },
});
