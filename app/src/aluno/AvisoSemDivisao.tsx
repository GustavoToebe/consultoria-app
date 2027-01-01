import { StyleSheet, View } from 'react-native';

import { comSemDivisao, type Aparelho } from '../dominio/aparelho';
import { useAparelhosDoAluno } from '../offline/AlunoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Texto } from '../ui/Texto';

/** Depois de "Minha máquina não divide o peso": o que mudou nas séries e o caminho de volta. É uma escolha lembrada, não uma pendência: neutro. */
export function AvisoSemDivisao({ maquina, exercicio }: { maquina: Aparelho; exercicio: string }) {
  const { cores } = useTema();
  const { alterar } = useAparelhosDoAluno();
  return (
    <View accessibilityLiveRegion="polite" style={[estilos.caixa, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <Texto style={estilos.texto}>{`${maquina.apelido}: não divide o peso. Lance o peso total; seu treinador vê que a máquina não tem esse ajuste.`}</Texto>
      <Botao rotulo="Dividir o peso" rotuloAcessivel={`Dividir o peso: ${exercicio}`} tipo="secundario" aoTocar={() => void alterar((atuais) => comSemDivisao(atuais, maquina, false))} />
    </View>
  );
}

const estilos = StyleSheet.create({
  // No celular o botão desce para a linha dele, sem espremer o texto.
  caixa: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5) },
  texto: { flexGrow: 1, flexShrink: 1, flexBasis: 260 },
});
