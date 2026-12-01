import type { Ref } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { NOME_MAXIMO, type ResultadoDoTreino } from '../../dominio/conclusaoDoTreino';
import { ROTULO_DO_RESULTADO } from '../../dominio/conclusaoNaTela';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { Texto } from '../../ui/Texto';

const OPCOES_DO_RESULTADO = (['COMPLETA', 'PARCIAL'] as const).map((valor) => ({ valor, rotulo: ROTULO_DO_RESULTADO[valor] }));

export interface NumeroDoResumo {
  rotulo: string;
  valor: string;
  /** Linha menor embaixo do valor ("15 de trabalho"). */
  detalhe?: string;
  /** O que o leitor de tela ouve no lugar do valor curto. */
  falado: string;
}

interface Props {
  nome: string;
  nomeDaSessao: string;
  numeros: NumeroDoResumo[];
  resultado: ResultadoDoTreino;
  textoDasMarcadas: string;
  erros: { nome?: string; resultado?: string };
  refNome?: Ref<TextInput>;
  aoMudarNome: (nome: string) => void;
  aoMudarResultado: (r: ResultadoDoTreino) => void;
}

/**
 * Topo do Salvar treino: o nome do registro (o da sessão, editável só aqui), os números do treino (duração, volume e
 * séries, como no resumo do treinador) e o resultado que a API exige, com a sugestão pelas séries marcadas.
 */
export function ResumoDoSalvar({ nome, nomeDaSessao, numeros, resultado, textoDasMarcadas, erros, refNome, aoMudarNome, aoMudarResultado }: Props) {
  const { cores } = useTema();
  return (
    <View style={estilos.bloco}>
      <Campo ref={refNome} rotulo="Nome do treino" valor={nome} aoMudar={aoMudarNome} maxLength={NOME_MAXIMO} placeholder={nomeDaSessao}
        erro={erros.nome} ajuda="Muda só neste registro. Em branco, fica o nome do plano." autoCapitalize="sentences" autoComplete="off" />
      <View style={estilos.numeros} accessibilityRole="summary">
        {numeros.map((n) => (
          <View key={n.rotulo} style={estilos.numero} accessible accessibilityLabel={n.falado}>
            <Texto variante="pequeno">{n.rotulo}</Texto>
            <Texto numerico style={[estilos.valor, { color: cores.texto }]}>{n.valor}</Texto>
            {n.detalhe ? <Texto variante="pequeno" numerico>{n.detalhe}</Texto> : null}
          </View>
        ))}
      </View>
      <View style={estilos.campo}>
        <Escolha rotulo="Resultado" opcoes={OPCOES_DO_RESULTADO} valor={resultado} aoMudar={aoMudarResultado} segmentosIguais erro={erros.resultado} />
        <Texto variante="pequeno" numerico>{textoDasMarcadas}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(2) },
  campo: { gap: espaco(0.5) },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(1) },
  numero: { flexGrow: 1, flexBasis: 90, minWidth: 0, gap: espaco(0.25) },
  valor: { fontFamily: fontes.semi, fontSize: 18 },
});
