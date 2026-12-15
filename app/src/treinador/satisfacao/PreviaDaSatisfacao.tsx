import { Eye } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { AreaDaPergunta } from '../../api/satisfacao';
import { ConviteDaSatisfacao } from '../../aluno/satisfacao/CartaoSatisfacao';
import { FormularioDaSatisfacao } from '../../aluno/satisfacao/FormularioDaSatisfacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { ProvedorDaPrevia } from '../../ui/emPrevia';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

const nada = () => undefined;

/**
 * "Como o aluno vê" (passo a passo da Satisfação, 14/12): o convite do Início e a avaliação com as áreas ligadas no rascunho,
 * pelos componentes do aluno. O selo "Prévia: nada é enviado" abre a prévia (15/12). O convite fica FORA do `ProvedorDaPrevia`
 * para o "Avaliar" ter o desenho do app do aluno (dentro dele os dois botões saem desabilitados, com o motivo embaixo); os
 * toques não fazem nada. A avaliação fica dentro (os passos andam sem responder, o "Enviar" fica inerte). Sem `AlunoProvider`
 * nem chamada de API. A chave das áreas remonta a avaliação: sem área ela tem 2 passos, com área, 3.
 */
export function PreviaDaSatisfacao({ areas }: { areas: readonly AreaDaPergunta[] }) {
  const { cores } = useTema();
  return (
    <View style={estilos.previa} testID="previa-da-satisfacao">
      <Selo texto="Prévia: nada é enviado" pilula Icone={Eye} />
      <View style={estilos.parte}>
        <Texto variante="rotulo" nivel={3}>Convite no Início do app</Texto>
        <ConviteDaSatisfacao aoAdiar={nada} aoAvaliar={nada} />
      </View>
      <View style={estilos.parte}>
        <Texto variante="rotulo" nivel={3}>Tela da avaliação</Texto>
        <View style={[estilos.moldura, { backgroundColor: cores.fundo, borderColor: cores.divisor }]}>
          <ProvedorDaPrevia value>
            <FormularioDaSatisfacao key={areas.map((a) => a.codigo).join(',')} areas={areas} aoEnviado={nada} aoIndisponivel={nada} />
          </ProvedorDaPrevia>
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  previa: { gap: espaco(3) },
  parte: { gap: espaco(1) },
  // O fundo da tela do aluno em volta da avaliação, para ler como "outra tela" dentro do cartão.
  moldura: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
});
