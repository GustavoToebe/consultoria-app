import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { EstiloDoElo } from '../../api/gamificacaoTipos';
import { ENFEITES_DA_PATENTE, type CodigoDaPatente } from '../../dominio/comemoracaoDaPatente';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_MENU_LATERAL, RAIO } from '../../tema/tokens';
import { Patente } from '../../ui/Patente';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { FolhaDosElos } from './FolhaDosElos';

const ELOS = Object.keys(ENFEITES_DA_PATENTE) as CodigoDaPatente[];

/** "Todos os elos" embaixo do ranking: os oito símbolos, do menor para o maior; a faixa inteira abre a tela Elos. No `estilo` do aluno, como ela. */
export function FaixaDosElos({ estilo }: { estilo?: EstiloDoElo }) {
  const { cores } = useTema();
  const [aberta, setAberta] = useState(false);
  /** O mesmo recuo do `Cartao` do ranking, logo acima. */
  const recuo = espaco(useWindowDimensions().width >= LARGURA_MENU_LATERAL ? 2.5 : 2);
  return (
    <>
      <Pressable testID="faixa-dos-elos" accessibilityRole="button" accessibilityLabel="Todos os elos. Ver" onPress={() => setAberta(true)}
        style={(estado) => [estilos.faixa, { paddingHorizontal: recuo, backgroundColor: sobre(estado) ? cores.sobre : cores.superficie, borderColor: cores.divisor, boxShadow: cores.sombra }]}>
        <View style={estilos.linha}>
          <Texto variante="bloco">Todos os elos</Texto>
          <View style={estilos.ver}>
            <Texto style={estilos.forte}>Ver</Texto>
            <ChevronRight size={18} color={cores.texto} aria-hidden />
          </View>
        </View>
        <View style={[estilos.linha, estilos.simbolos]}>
          {ELOS.map((codigo) => <Patente key={codigo} patente={{ codigo, nome: '' }} estilo={estilo} tamanho={32} />)}
        </View>
      </Pressable>
      <FolhaDosElos aberta={aberta} aoFechar={() => setAberta(false)} />
    </>
  );
}

const estilos = StyleSheet.create({
  faixa: { borderWidth: 1, borderRadius: RAIO, paddingVertical: espaco(2), gap: espaco(1.5) },
  linha: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  simbolos: { maxWidth: 480 },
  ver: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  forte: { fontFamily: fontes.semi },
});
