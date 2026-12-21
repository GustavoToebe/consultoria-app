import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { ExercicioPlano } from '../api/tipos';
import { faltaNaAcademia, NOME_DO_EQUIPAMENTO, TIPOS_DE_EQUIPAMENTO, tipoDoExercicio, type TipoDeEquipamento } from '../dominio/cargasPossiveis';
import { espaco } from '../tema/tokens';
import { useTema } from '../tema/TemaProvider';
import { Botao } from '../ui/Botao';
import { EscolhaEmFolha } from '../ui/EscolhaEmFolha';
import { Texto } from '../ui/Texto';

const DETALHE: Record<TipoDeEquipamento, string> = {
  BARRA: 'Só as anilhas contam, a barra fica fora do total.',
  PLACAS_POR_LADO: 'Máquina com anilhas dos dois lados.',
  PILHA: 'Máquina de pino.',
  PILHA_COM_AUXILIARES: 'Máquina de pino com os pesos soltos.',
  HALTER: 'A carga é a de cada halter.',
};

const OPCOES = TIPOS_DE_EQUIPAMENTO.map((t) => ({ valor: t, rotulo: NOME_DO_EQUIPAMENTO[t], detalhe: DETALHE[t] }));

/**
 * Com a academia cadastrada: o equipamento do exercício, que decide quais cargas dá para montar. Vem sugerido pelo campo
 * Equipamento da biblioteca e o aluno troca; sem sugestão (máquina, por exemplo) a linha pergunta, sem travar nada: até a
 * escolha, vale a sugestão de carga de sempre. A escolha fica neste aparelho, por exercício da biblioteca.
 */
export function EquipamentoDoExercicio({ exercicio }: { exercicio: ExercicioPlano }) {
  const { cores, preferencias, escolherPreferencia } = useTema();
  const academia = preferencias.academia;
  const id = exercicio.exercicioId;
  if (!academia || !id) return null;
  const tipo = tipoDoExercicio(preferencias.tipoDeEquipamentoPorExercicio, exercicio);
  const falta = tipo ? faltaNaAcademia(tipo, academia) : null;
  const escolher = (t: TipoDeEquipamento | null) => {
    if (t) escolherPreferencia({ tipoDeEquipamentoPorExercicio: { ...preferencias.tipoDeEquipamentoPorExercicio, [id]: t } });
  };
  return (
    <View style={estilos.bloco}>
      <View style={estilos.linha}>
        <EscolhaEmFolha<TipoDeEquipamento | null> rotulo="Equipamento" titulo={`Equipamento de ${exercicio.nome}`} valor={tipo} opcoes={OPCOES}
          rotuloDoValor="Escolher" aoMudar={escolher} />
      </View>
      {!tipo ? <Texto variante="pequeno">Escolha o equipamento para o app sugerir só cargas que dá para montar na sua academia.</Texto> : null}
      {falta ? (
        <View style={estilos.linha}>
          <Texto variante="pequeno" cor={cores.texto}>{falta}</Texto>
          <Botao rotulo="Minha academia" rotuloAcessivel="Abrir Minha academia na Conta" tipo="fantasma" tamanho="pequeno"
            aoTocar={() => router.push({ pathname: '/aluno/conta', params: { secao: 'academia' } })} />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
});
