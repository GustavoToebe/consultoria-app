import { ArrowRightLeft, CalendarClock, Landmark, Percent } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { FolhaPrazosETaxas } from './FolhaPrazosETaxas';

const COMO_FUNCIONA: readonly ItemComIcone[] = [
  { icone: Landmark, nome: 'Quem recebe', texto: 'O Asaas é a empresa que processa os pagamentos. O aluno paga e o dinheiro entra numa conta Asaas em nome do titular cadastrado aqui.' },
  { icone: CalendarClock, nome: 'Quando cai', texto: 'Cada forma de pagamento tem o seu prazo. O valor já entra com as taxas descontadas.' },
  { icone: ArrowRightLeft, nome: 'Quando você pode sacar', texto: 'Quando o prazo termina, o saldo fica disponível para transferir ao seu banco.' },
];

/**
 * Passo 1 da ativação do Overtraining Pay: como o dinheiro anda no Asaas, em três frases, e a folha "Prazos e taxas". Com a
 * conta ativa (`resumido`), só o botão: quem já ativou não precisa da explicação toda vez.
 */
export function ComoFuncionaOAsaas({ resumido }: { resumido: boolean }) {
  const [aberta, setAberta] = useState(false);
  return (
    <View style={estilos.bloco}>
      {resumido ? null : <ListaComIcones titulo="Como o Asaas funciona" itens={COMO_FUNCIONA} compacta />}
      <LinhaDeAcoes>
        <Botao rotulo="Ver prazos e taxas" tipo="secundario" Icone={Percent} aoTocar={() => setAberta(true)} />
      </LinhaDeAcoes>
      <FolhaPrazosETaxas visivel={aberta} aoFechar={() => setAberta(false)} />
    </View>
  );
}

const estilos = StyleSheet.create({ bloco: { gap: espaco(1.5) } });
