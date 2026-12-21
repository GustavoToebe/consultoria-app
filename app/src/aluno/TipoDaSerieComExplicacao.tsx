import { Info } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTema } from '../tema/TemaProvider';
import type { CorDoTipoDeSerie, MarcadorDoTipo as Marcador } from '../dominio/coresDeSerie';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { MarcadorDoTipo, useCorDaSerie } from '../ui/CamadaDaSerie';
import { Folha } from '../ui/Folha';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';

/**
 * O nome do tipo no título da série ("Série 3 · Back off", A8 da reunião de 30/10): o próprio nome é o toque que abre a
 * explicação do treinador (antes era um selo ao lado do número, e o aluno não ligava o selo ao tipo da série). O ícone
 * diz que dá para tocar; o alvo tem 44 px. Com a cor de identificação do tipo (Frente G, D9 e D10) o nome vira um selo
 * colorido (guia de 11/11, pág. 17: pílula escura tingida com o texto na cor, sem contorno, igual ao `Selo categoria`); o
 * texto continua (D7) e a cor fica a mesma com o treino atrasado (o atraso vai em outro selo). No modo daltônico, o
 * marcador (letra e forma) vai antes do nome.
 */
export function TipoDaSerieComExplicacao({ nome, explicacao, numero, cor, marcador }: { nome: string; explicacao: string | null; numero: number; cor?: CorDoTipoDeSerie | null; marcador?: Marcador | null }) {
  const { cores } = useTema();
  const [aberto, abrir] = useState(false);
  // No modo "Cor de ação" das séries (preferência) o tipo fica neutro: é lido pelo nome, nunca só pela cor.
  const tom = useCorDaSerie(cor).categoria;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Explicação de ${nome}, série ${numero}`}
        onPress={() => abrir(true)}
        style={(estado) => [estilos.toque, { backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
        {tom ? (
          <View style={[estilos.selo, { backgroundColor: tom.fundo }]}>
            {marcador ? <MarcadorDoTipo marcador={marcador} tom={tom} /> : null}
            <Texto style={estilos.nomeNoSelo} cor={tom.cor}>{nome}</Texto>
            <Info size={14} color={tom.cor} />
          </View>
        ) : (
          <>
            {marcador ? <MarcadorDoTipo marcador={marcador} tom={null} /> : null}
            <Texto style={estilos.nome}>{nome}</Texto>
            <Info size={16} color={cores.textoSuave} />
          </>
        )}
      </Pressable>
      <Folha visivel={aberto} titulo={nome} aoFechar={() => abrir(false)}>
        {explicacao ? <Texto>{explicacao}</Texto> : <Texto variante="suave">Seu treinador não escreveu uma explicação para este item.</Texto>}
      </Folha>
    </>
  );
}

const estilos = StyleSheet.create({
  toque: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), borderRadius: RAIO, paddingHorizontal: espaco(0.5) },
  nome: { fontFamily: fontes.semi, fontSize: 16 },
  selo: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: espaco(1.25), minHeight: 28 },
  nomeNoSelo: { fontFamily: fontes.negrito, fontSize: 14, lineHeight: 20 },
});
