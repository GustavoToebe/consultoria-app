import { Check, Pause, Play } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { tempoDoCardio } from '../../dominio/cartaoDoCardio';
import type { CardioEmAndamento } from '../../offline/repositorioLocal';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { fundoPintado, superficiePintada } from '../../ui/superficiePintada';
import { Texto } from '../../ui/Texto';
import { chegouAoFim, rotuloDoTipo, segundosDoAndamento } from './alvoDoCardio';
import type { AcoesDoCardio } from './useAcoesDoCardio';
import { useAgora } from './useAgora';

/**
 * O cronômetro do cardio contínuo (e o tempo guardado de qualquer cardio que terminou sem ser salvo): o mesmo painel do timer
 * do intervalado, contando para cima. `de` completa o nome dos botões quando há mais de um bloco na tela ("do bloco 2").
 */
export function CronometroDoCardio({ andamento, acoes, de = '' }: { andamento: CardioEmAndamento; acoes: AcoesDoCardio; de?: string }) {
  const { cores, variante } = useTema();
  const pausado = andamento.timer.pausadoEm != null;
  const agora = useAgora(!pausado);
  const fim = chegouAoFim(andamento, agora);
  const pintada = superficiePintada(cores.informacao, cores.superficie, variante, cores);
  const tempo = tempoDoCardio(segundosDoAndamento(andamento, agora));
  const nome = (acao: string) => (de ? `${acao} cardio ${de}` : `${acao} cardio`);
  return (
    <View style={[estilos.painel, fundoPintado(pintada), { borderColor: pintada.borda }]} role="group" aria-label={de ? `Cronômetro ${de}` : 'Cronômetro do cardio'}>
      <View>
        <Texto variante="bloco" style={estilos.nome}>{rotuloDoTipo(andamento.tipo)}</Texto>
        {/* Sempre com texto: pausar não muda a altura do painel. */}
        <Texto variante="pequeno">{fim ? 'Terminado, falta salvar' : pausado ? 'Pausado' : 'Contando'}</Texto>
      </View>
      <Texto numerico style={estilos.numero} cor={cores.texto} accessibilityRole={fim ? undefined : 'timer'}>{tempo}</Texto>
      <View style={estilos.acoes}>
        <Botao rotulo={fim ? 'Salvar cardio' : 'Finalizar'} rotuloAcessivel={nome(fim ? 'Salvar' : 'Finalizar')} Icone={Check} aoTocar={() => acoes.finalizar()} />
        {fim ? null : (
          <Botao rotulo={pausado ? 'Retomar' : 'Pausar'} rotuloAcessivel={nome(pausado ? 'Retomar' : 'Pausar')} Icone={pausado ? Play : Pause} tipo="secundario" aoTocar={acoes.pausarOuRetomar} />
        )}
        <Botao rotulo="Descartar" rotuloAcessivel={nome('Descartar')} tipo="perigoTexto" aoTocar={acoes.pedirDescarte} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  painel: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: espaco(1) },
  nome: { fontFamily: fontes.semi, fontSize: 16 },
  numero: { fontFamily: fontes.negrito, fontSize: 32, lineHeight: 38 },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
