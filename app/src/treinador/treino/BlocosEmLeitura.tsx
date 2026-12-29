import { StyleSheet, View } from 'react-native';

import type { Cardio } from '../../api/tipos';
import { partesDaPrevia, textoDoAquecimento } from '../../dominio/cardio';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { DesenhoDoTreino } from '../../ui/DesenhoDoTreino';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

/**
 * Os blocos de uma receita de cardio, só para ler (a prévia de "Usar receita" e a visualização do Planejamento): por bloco, o
 * modo ou o protocolo, o desenho do treino e a prescrição que o aluno lê.
 */
export function BlocosEmLeitura({ blocos }: { blocos: readonly Cardio[] }) {
  const { cores } = useTema();
  return (
    <View role="list" aria-label="Blocos de cardio" style={estilos.lista}>
      {blocos.map((c, i) => {
        const [modo, ...resto] = partesDaPrevia(c);
        const aquecimento = textoDoAquecimento(c);
        return (
          <View key={i} role="listitem" style={[estilos.bloco, { backgroundColor: cores.superficie2 }]}>
            <View style={estilos.titulo}>
              <Texto style={estilos.forte}>{`Bloco ${i + 1}`}</Texto>
              <Selo texto={modo} />
            </View>
            <DesenhoDoTreino cardio={c} />
            <View>
              <Texto numerico>{resto.join(' · ') || 'Sem prescrição'}</Texto>
              {aquecimento ? <Texto variante="pequeno" numerico>{aquecimento}</Texto> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: espaco(1) },
  bloco: { gap: espaco(1), padding: espaco(1.5), borderRadius: 12 },
  titulo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  forte: { fontFamily: fontes.semi },
});
