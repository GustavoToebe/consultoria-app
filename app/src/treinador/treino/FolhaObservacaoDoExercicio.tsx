import { Pause, Timer } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { ExercicioPlano } from '../../api/tipos';
import { erroDaCadencia, erroDaIsometria, normalizarCadencia, temCadenciaEIsometria } from '../../dominio/execucaoDoExercicio';
import type { Problemas } from '../../dominio/validacaoDeSerie';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CampoNumerico } from '../../ui/Campos';
import { Folha, LARGURA_FOLHA } from '../../ui/Folha';
import { type ItemComIcone, ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { ForaDaBiblioteca, PerfilDoExercicio } from './PerfilDeResistencia';

const SOBRE_A_EXECUCAO: ItemComIcone[] = [
  { icone: Timer, texto: 'Cadência: descida-pausa embaixo-subida-pausa em cima, em segundos; X = o mais rápido possível.' },
  { icone: Pause, texto: 'Isometria: segure N s.' },
];

/** O teto da observação do exercício (o `@Size(max = 1000)` do `ConteudoTreino` na API). */
export const LIMITE_DA_OBSERVACAO = 1000;

/**
 * A observação que se grava a partir do texto digitado, a mesma na folha e no campo da linha do Simples: só espaços (ou
 * nada) vira nula; o resto fica como está, sem aparar as pontas (a folha grava a cada tecla: aparar comeria o espaço antes
 * da próxima palavra). O corte no limite é o mesmo do `maxLength`.
 */
export function observacaoDoTexto(texto: string): string | null {
  return texto.trim() ? texto.slice(0, LIMITE_DA_OBSERVACAO) : null;
}

/**
 * "Observação para o aluno" do ⋯ da linha do Simples (os campos do `CartaoExercicio`). Na musculação traz também cadência,
 * isometria e perfil de resistência, para não sumirem do Simples (a linha não tem onde mostrá-las). Cada mudança vai direto ao plano; "Concluir" só fecha.
 */
export function FolhaObservacaoDoExercicio({ exercicio: e, erros = {}, aoMudar, aoSalvarNaBiblioteca, aoFechar }: {
  exercicio: ExercicioPlano;
  erros?: Problemas;
  aoMudar: (e: ExercicioPlano) => void;
  /** Exercício fora da biblioteca, com permissão de mexer nela: o botão do aviso do perfil de resistência. */
  aoSalvarNaBiblioteca?: () => void;
  aoFechar: () => void;
}) {
  const mudar = (parcial: Partial<ExercicioPlano>) => aoMudar({ ...e, ...parcial });
  const comExecucao = temCadenciaEIsometria(e);
  return (
    <Folha visivel titulo="Observação para o aluno" aoFechar={aoFechar} largura={LARGURA_FOLHA}
      rodape={<Botao rotulo="Concluir" tipo="primario" aoTocar={aoFechar} />}>
      <View style={estilos.corpo}>
        <Texto variante="suave">{`Aparece para o aluno em ${e.nome.trim() || 'o exercício'}, abaixo do nome.`}</Texto>
        <Campo rotulo="Observação para o aluno" valor={e.observacao ?? ''} aoMudar={(t) => mudar({ observacao: observacaoDoTexto(t) })} linhas={3} maxLength={LIMITE_DA_OBSERVACAO} />
        {comExecucao ? (
          <View style={estilos.execucao}>
            <View style={estilos.cadencia}>
              <Campo rotulo="Cadência (opcional)" valor={e.cadencia ?? ''} aoMudar={(t) => mudar({ cadencia: normalizarCadencia(t) })}
                erro={erroDaCadencia(e.cadencia) ?? erros.cadencia} placeholder="3-1-1-0" autoCapitalize="characters" maxLength={15} />
            </View>
            <View style={estilos.isometria}>
              <CampoNumerico rotulo="Isometria (opcional)" inteiro sufixo="s" valor={e.isometriaSegundos ?? null}
                aoMudar={(isometriaSegundos) => mudar({ isometriaSegundos })} erro={erroDaIsometria(e.isometriaSegundos) ?? erros.isometriaSegundos} />
            </View>
          </View>
        ) : null}
        {comExecucao ? (
          <ListaComIcones itens={SOBRE_A_EXECUCAO} />
        ) : null}
        {comExecucao ? <ForaDaBiblioteca value={e.exercicioId === null ? { aoSalvar: aoSalvarNaBiblioteca } : null}>
          <PerfilDoExercicio exercicio={e} noSimples aoMudar={aoMudar} />
        </ForaDaBiblioteca> : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  execucao: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  cadencia: { flexGrow: 1, flexBasis: 200, minWidth: 0 },
  isometria: { flexGrow: 1, flexBasis: 140, minWidth: 0 },
});
