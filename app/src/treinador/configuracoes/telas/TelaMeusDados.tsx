import { StyleSheet, View } from 'react-native';

import { espaco } from '../../../tema/tokens';
import { MeuPerfilEquipe } from '../../../treinador/equipe/MeuPerfilEquipe';
import { Cabecalho } from '../../../ui/Cabecalho';
import { Tela } from '../../../ui/Tela';
import { TrocarSenha } from '../../../ui/TrocarSenha';

/** Base de cada cartão: dois lado a lado a partir de 2 × 360 + o vão; abaixo disso empilham pelo `flexWrap`. */
const BASE_DO_CARTAO = 360;
const VAO = espaco(3);

/**
 * Meus dados (28/11): dois cartões, "Seus dados" (o e-mail de entrada só leitura na primeira linha, nome, telefone e o
 * perfil da equipe como selo) e "Trocar senha" (some sem conexão). Lado a lado e dividindo a área toda por igual (regra
 * "sem faixa vazia", 07/12: sem teto de 560). Na mesma linha os dois têm a mesma altura e os botões, no rodapé, ficam na mesma base.
 * Aberta pelo cartão do usuário e por Configurações › Meus dados.
 */
export function TelaMeusDados() {
  return (
    <Tela bordas={['top']}>
      <Cabecalho titulo="Meus dados" descricao="Seu e-mail de entrada, seu nome na equipe e sua senha." />
      <View style={estilos.cartoes}>
        <MeuPerfilEquipe style={estilos.cartao} />
        <TrocarSenha style={estilos.cartao} />
      </View>
    </Tela>
  );
}

const estilos = StyleSheet.create({
  cartoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: VAO },
  cartao: { flexGrow: 1, flexShrink: 1, flexBasis: BASE_DO_CARTAO, minWidth: 0 },
});
