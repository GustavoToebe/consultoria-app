import { Play, Trash2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { tempoDoCardio } from '../../dominio/registroDeCardio';
import type { CardioEmAndamento } from '../../offline/repositorioLocal';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { chegouAoFim, rotuloDoTipo, segundosDoAndamento } from './alvoDoCardio';
import { useAcoesDoCardio } from './useAcoesDoCardio';
import { useAgora } from './useAgora';

/** Só esta linha redesenha a cada segundo: o Início e o Treino não. */
export function TempoDaFaixa({ andamento }: { andamento: CardioEmAndamento }) {
  const pausado = andamento.timer.pausadoEm != null;
  const agora = useAgora(!pausado);
  const situacao = chegouAoFim(andamento, agora) ? 'Terminado, falta salvar' : pausado ? 'Pausado' : null;
  return <Texto variante="suave" numerico>{[tempoDoCardio(segundosDoAndamento(andamento, agora)), situacao].filter(Boolean).join(' · ')}</Texto>;
}

/**
 * "Cardio em andamento" no Início e no Treino (D7), no desenho da `FaixaTreinoEmAndamento`: neutra e secundária. "Continuar" abre
 * a tela cheia aqui mesmo; as `pecas` ficam fora do cartão, porque salvar encerra o andamento e a janela segue no "Salvou".
 */
export function FaixaCardioEmAndamento() {
  const { andamento, abrir, pedirDescarte, pecas } = useAcoesDoCardio();
  const nome = rotuloDoTipo(andamento?.tipo);
  return (
    <>
      {andamento ? (
        <Cartao>
          <View style={estilos.linha}>
            <View style={estilos.textos}>
              <Texto variante="rotulo">Cardio em andamento</Texto>
              <Texto variante="subtitulo" numberOfLines={1}>{nome}</Texto>
              <TempoDaFaixa andamento={andamento} />
            </View>
            <View style={estilos.acoes}>
              <Botao rotulo="Continuar" rotuloAcessivel={`Continuar cardio: ${nome}`} tipo="secundario" Icone={Play} aoTocar={abrir} />
              <IconeBotao Icone={Trash2} rotulo={`Descartar cardio em andamento: ${nome}`} moldura aoTocar={pedirDescarte} />
            </View>
          </View>
        </Cartao>
      ) : null}
      {pecas}
    </>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0, gap: espaco(0.25) },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
});
