import type { Ref } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { mascaraHora } from '../../dominio/agendaPresencial';
import { soMinutos } from '../../dominio/conclusaoNaTela';
import { opcoesDoDiaDoInicio } from '../../dominio/salvarTreino';
import { espaco } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';

interface Props {
  /** Data do treino (não muda, D2). */
  data: string;
  dia: string;
  hora: string;
  minutos: string;
  /** O aparelho sabia quando o treino começou (a ajuda muda). */
  inicioConhecido: boolean;
  /** A duração veio dos horários das séries (treino sem cronômetro) e ainda é a que o app calculou. */
  duracaoEstimada?: boolean;
  fimEstimado: string | null;
  erros: { inicio?: string; duracao?: string };
  refHora: Ref<TextInput>;
  refMinutos: Ref<TextInput>;
  aoMudarDia: (dia: string) => void;
  aoMudarHora: (hora: string) => void;
  aoMudarMinutos: (minutos: string) => void;
  aoEnviar: () => void;
}

/**
 * Início e duração editáveis (para quem esqueceu de começar ou de concluir). A data do treino não muda: o início só pode
 * ser no dia do treino ou na véspera (Brasília); a duração vai de 1 a 360 minutos. O fim estimado aparece com os dois
 * preenchidos, para a pessoa conferir que fazem sentido juntos.
 */
export function InicioEDuracao({
  data, dia, hora, minutos, inicioConhecido, duracaoEstimada, fimEstimado, erros, refHora, refMinutos, aoMudarDia, aoMudarHora, aoMudarMinutos, aoEnviar,
}: Props) {
  const ajudaDaHora = hora === '' ? (inicioConhecido ? 'Deixe em branco se não quiser informar.' : 'Não sabemos quando começou. Preencha se lembrar.') : 'Horário de Brasília.';
  return (
    <View style={estilos.bloco}>
      <Escolha rotulo="Dia do início" opcoes={opcoesDoDiaDoInicio(data)} valor={dia} aoMudar={aoMudarDia} segmentosIguais />
      <CamposEmLinha minimo={150}>
        <Campo ref={refHora} numerico rotulo="Hora do início" valor={hora} aoMudar={(t) => aoMudarHora(mascaraHora(t))}
          keyboardType="number-pad" inputMode="numeric" autoComplete="off" maxLength={5} placeholder="00:00" erro={erros.inicio} ajuda={ajudaDaHora}
          returnKeyType="done" onSubmitEditing={aoEnviar} />
        <Campo ref={refMinutos} numerico rotulo="Duração" valor={minutos} aoMudar={(t) => aoMudarMinutos(soMinutos(t))}
          keyboardType="number-pad" inputMode="numeric" autoComplete="off" maxLength={3} placeholder="—" sufixo="min" erro={erros.duracao}
          ajuda={duracaoEstimada ? 'estimada pelos horários das séries' : minutos === '' ? 'De 1 a 360 minutos. Deixe em branco se não souber.' : undefined}
          returnKeyType="done" onSubmitEditing={aoEnviar} />
      </CamposEmLinha>
      {fimEstimado ? <Texto variante="suave" numerico accessibilityLiveRegion="polite">{fimEstimado}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
});
