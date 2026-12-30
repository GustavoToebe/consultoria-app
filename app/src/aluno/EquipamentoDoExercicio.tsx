import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { ExercicioPlano } from '../api/tipos';
import { faltaNaAcademia, opcoesDeEquipamento, tipoDoExercicio, type TipoDeEquipamento } from '../dominio/cargasPossiveis';
import { espaco } from '../tema/tokens';
import { useTema } from '../tema/TemaProvider';
import { Botao } from '../ui/Botao';
import { EscolhaEmFolha } from '../ui/EscolhaEmFolha';
import { Texto } from '../ui/Texto';

/** Guarda o equipamento do exercício: a escolha é uma só, aqui e no "Trocar" da folha "Carga e ajustes". */
export function useEscolherEquipamento() {
  const { preferencias, escolherPreferencia } = useTema();
  return (exercicioId: string, tipo: TipoDeEquipamento) =>
    escolherPreferencia({ tipoDeEquipamentoPorExercicio: { ...preferencias.tipoDeEquipamentoPorExercicio, [exercicioId]: tipo } });
}

/**
 * Com a academia cadastrada: o equipamento do exercício, que decide quais cargas dá para montar. Vem sugerido pelo campo
 * Equipamento da biblioteca e o aluno troca; sem sugestão (máquina, por exemplo) a linha pergunta, sem travar nada: até a
 * escolha, vale a sugestão de carga de sempre. A escolha vai para a conta do aluno, por exercício da biblioteca.
 */
export function EquipamentoDoExercicio({ exercicio }: { exercicio: ExercicioPlano }) {
  const { cores, preferencias } = useTema();
  const guardar = useEscolherEquipamento();
  const academia = preferencias.academia;
  const id = exercicio.exercicioId;
  if (!academia || !id) return null;
  const tipo = tipoDoExercicio(preferencias.tipoDeEquipamentoPorExercicio, exercicio);
  const falta = tipo ? faltaNaAcademia(tipo, academia) : null;
  return (
    <View style={estilos.bloco}>
      <View style={estilos.linha}>
        <EscolhaEmFolha<TipoDeEquipamento | null> rotulo="Equipamento" titulo={`Equipamento de ${exercicio.nome}`} valor={tipo} opcoes={opcoesDeEquipamento(academia, tipo)}
          rotuloDoValor="Escolher" aoMudar={(t) => { if (t) guardar(id, t); }} />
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
