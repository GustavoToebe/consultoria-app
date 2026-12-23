import { Play } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { dataCurta, somarDias } from '../../dominio/formatos';
import { proximaAtualizacao } from '../../dominio/proximaAtualizacao';
import { espaco } from '../../tema/tokens';
import { ChipData } from '../DatasDaDivisao';
import { avisoDaAtualizacao } from '../inicio/avisoDaAtualizacao';
import { CartaoDeAviso } from '../inicio/CartaoDeAviso';
import { BotaoDoTreinoDoDia } from '../treino/PecasDoDia';
import { useHojeEmBrasilia } from '../useDiaDeHoje';

const nada = () => undefined;

/** O principal do treino, a peça de verdade: também é a prévia dentro do seletor da cor personalizada. */
export const BotaoDaPreviaDoAluno = () => <BotaoDoTreinoDoDia rotulo="Começar treino" Icone={Play} aoTocar={nada} />;

/**
 * O que a cor de ação pinta para o aluno, com as peças de verdade (22/12): o "Começar treino", o cartão da atualização (daqui a
 * cinco dias, de exemplo) e a data escolhida. Quem monta (`ui/PreferenciasDoApp`) põe a cor em edição e deixa tudo inerte.
 */
export function PreviaDaAcaoDoAluno() {
  const hoje = useHojeEmBrasilia();
  const proxima = proximaAtualizacao({ dataAtualizacao: somarDias(hoje, 5), atrasoAte: null, fase: 'NENHUMA' }, hoje);
  return (
    <View style={estilos.pecas}>
      <BotaoDaPreviaDoAluno />
      {proxima ? <CartaoDeAviso {...avisoDaAtualizacao(proxima)} /> : null}
      <View style={estilos.data}>
        <ChipData rotulo={`Hoje · ${dataCurta(hoje)}`} descricao="Data escolhida" hoje atual situacao={null} ativo aoTocar={nada} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  pecas: { gap: espaco(1.5) },
  // O halo da data escolhida passa 3 px da borda dela.
  data: { flexDirection: 'row', padding: 3 },
});
