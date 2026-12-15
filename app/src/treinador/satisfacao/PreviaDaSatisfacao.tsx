import { StyleSheet, View } from 'react-native';

import type { AreaDaPergunta } from '../../api/satisfacao';
import { ConviteDaSatisfacao } from '../../aluno/satisfacao/CartaoSatisfacao';
import { FormularioDaSatisfacao } from '../../aluno/satisfacao/FormularioDaSatisfacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { ProvedorDaPrevia } from '../../ui/emPrevia';
import { Texto } from '../../ui/Texto';

const nada = () => undefined;

/**
 * "Como o aluno vê" (passo a passo da Satisfação, 14/12): o convite do Início e a avaliação com as áreas ligadas no rascunho,
 * pelos componentes do aluno em `ProvedorDaPrevia` (botões inertes, os passos andam sem responder, nada é enviado). Sem
 * `AlunoProvider` nem chamada de API. A chave das áreas remonta a avaliação: sem área ela tem 2 passos, com área, 3.
 */
export function PreviaDaSatisfacao({ areas }: { areas: readonly AreaDaPergunta[] }) {
  const { cores } = useTema();
  return (
    <ProvedorDaPrevia value>
      <View style={estilos.previa} testID="previa-da-satisfacao">
        <View style={estilos.parte}>
          <Texto variante="rotulo" nivel={3}>Convite no Início do app</Texto>
          <ConviteDaSatisfacao aoAdiar={nada} aoAvaliar={nada} />
        </View>
        <View style={estilos.parte}>
          <Texto variante="rotulo" nivel={3}>Tela da avaliação</Texto>
          <View style={[estilos.moldura, { backgroundColor: cores.fundo, borderColor: cores.divisor }]}>
            <FormularioDaSatisfacao key={areas.map((a) => a.codigo).join(',')} areas={areas} aoEnviado={nada} aoIndisponivel={nada} />
          </View>
        </View>
      </View>
    </ProvedorDaPrevia>
  );
}

const estilos = StyleSheet.create({
  previa: { gap: espaco(3) },
  parte: { gap: espaco(1) },
  // O fundo da tela do aluno em volta da avaliação, para ler como "outra tela" dentro do cartão.
  moldura: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
});
