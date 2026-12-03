import { HeartPulse, NotebookTabs, Plus } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';
import { BlocoAdicionar, BotaoDoBloco } from '../plano/BlocoAdicionar';

export const DESCRICAO_DO_ADICIONAR_NO_SIMPLES =
  'Escolha da biblioteca da consultoria ou use um modelo pronto. Ele nasce com as séries, repetições e descanso do exercício de cima.';
export const NOTA_DO_AVANCADO = 'Grupos, tipos de série e técnicas ficam no modo avançado.';

/**
 * Fim da lista do Simples: o bloco tracejado do `AdicionarProximoExercicio`, sem busca e sem "Criar grupo" (grupo é do
 * Avançado). No PC os botões ficam numa linha com a nota à direita (o desenho de 1440); no celular, um embaixo do outro na
 * largura toda (`BotaoDoBloco`, decisão de 26/11). Um destaque só: "Adicionar exercício" em `acao`.
 */
export function AdicionarProximoNoSimples({ estreito, aoNovoExercicio, aoNovoCardio, aoAbrirModelos }: {
  estreito: boolean;
  aoNovoExercicio: () => void;
  aoNovoCardio: () => void;
  aoAbrirModelos?: () => void;
}) {
  const nota = <Texto variante="pequeno" style={estreito ? null : estilos.nota}>{NOTA_DO_AVANCADO}</Texto>;
  if (estreito) {
    return (
      <BlocoAdicionar titulo="Adicionar próximo exercício" descricao={DESCRICAO_DO_ADICIONAR_NO_SIMPLES}>
        <BotaoDoBloco rotulo="Adicionar exercício" tipo="acao" Icone={Plus} aoTocar={aoNovoExercicio} />
        <BotaoDoBloco rotulo="Adicionar cardio" tipo="secundario" Icone={HeartPulse} aoTocar={aoNovoCardio} />
        {aoAbrirModelos ? <BotaoDoBloco rotulo="Modelos prontos" tipo="secundario" Icone={NotebookTabs} aoTocar={aoAbrirModelos} /> : null}
        {nota}
      </BlocoAdicionar>
    );
  }
  return (
    <BlocoAdicionar titulo="Adicionar próximo exercício" descricao={DESCRICAO_DO_ADICIONAR_NO_SIMPLES}>
      <View style={estilos.linha}>
        <Botao rotulo="Adicionar exercício" tipo="acao" Icone={Plus} aoTocar={aoNovoExercicio} />
        <Botao rotulo="Adicionar cardio" tipo="secundario" Icone={HeartPulse} aoTocar={aoNovoCardio} />
        {aoAbrirModelos ? <Botao rotulo="Modelos prontos" tipo="secundario" Icone={NotebookTabs} aoTocar={aoAbrirModelos} /> : null}
        {nota}
      </View>
    </BlocoAdicionar>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  // A nota vai para a ponta direita; sem espaço, desce para a linha de baixo.
  nota: { flexGrow: 1, flexBasis: 240, textAlign: 'right' },
});
