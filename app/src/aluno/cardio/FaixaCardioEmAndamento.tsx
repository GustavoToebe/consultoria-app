import { router } from 'expo-router';
import { Play, Trash2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { tempoDoCardio } from '../../dominio/cartaoDoCardio';
import { useAluno } from '../../offline/AlunoProvider';
import type { CardioEmAndamento } from '../../offline/repositorioLocal';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { IconeBotao } from '../../ui/IconeBotao';
import { Texto } from '../../ui/Texto';
import { caminhoDaSessao } from '../useSessaoDoDia';
import { CAMINHO_DO_CRONOMETRO, chegouAoFim, rotuloDoTipo, segundosDoAndamento } from './alvoDoCardio';
import { useAcoesDoCardio } from './useAcoesDoCardio';
import { useAgora } from './useAgora';

/** Onde o cronômetro continua: o exercício, se ainda for do plano em uso; senão a tela do cardio, que sempre o alcança. */
const caminhoDoAndamento = (e: CardioEmAndamento, versaoEmUso: string | undefined) =>
  e.planoVersaoId && e.planoVersaoId === versaoEmUso && e.sessaoUid && e.exercicioUid
    ? caminhoDaSessao(e.sessaoUid, e.data, e.exercicioUid)
    : CAMINHO_DO_CRONOMETRO as '/aluno';

/** Só esta linha redesenha a cada segundo: o Início e o Treino não. */
function TempoDaFaixa({ andamento }: { andamento: CardioEmAndamento }) {
  const pausado = andamento.timer.pausadoEm != null;
  const agora = useAgora(!pausado);
  const situacao = chegouAoFim(andamento, agora) ? 'Terminado, falta salvar' : pausado ? 'Pausado' : null;
  return <Texto variante="suave" numerico>{[tempoDoCardio(segundosDoAndamento(andamento, agora)), situacao].filter(Boolean).join(' · ')}</Texto>;
}

/** "Cardio em andamento" no Início e no Treino (D7), no desenho da `FaixaTreinoEmAndamento`: neutra e secundária. */
export function FaixaCardioEmAndamento() {
  const { pacote } = useAluno();
  const { andamento, pedirDescarte, pecas } = useAcoesDoCardio();
  if (!andamento) return null;
  const nome = rotuloDoTipo(andamento.tipo);
  return (
    <Cartao>
      <View style={estilos.linha}>
        <View style={estilos.textos}>
          <Texto variante="rotulo">Cardio em andamento</Texto>
          <Texto variante="subtitulo" numberOfLines={1}>{nome}</Texto>
          <TempoDaFaixa andamento={andamento} />
        </View>
        <View style={estilos.acoes}>
          <Botao rotulo="Continuar" rotuloAcessivel={`Continuar cardio: ${nome}`} tipo="secundario" Icone={Play}
            aoTocar={() => router.push(caminhoDoAndamento(andamento, pacote?.pacote.treino?.versaoId))} />
          <IconeBotao Icone={Trash2} rotulo={`Descartar cardio em andamento: ${nome}`} moldura aoTocar={pedirDescarte} />
        </View>
      </View>
      {pecas}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 0, gap: espaco(0.25) },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
});
