import { StyleSheet, View } from 'react-native';

import { textoDoQueFaltou, type QueFaltou } from '../../dominio/marcacaoDaDieta';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';

/**
 * Lembrete do que ficou sem marcar ("Faltou da refeição 2: Banana · 120 g") com "Marcar agora", que marca os itens da linha.
 * Tom neutro (o cartão comum, sem âmbar, sem "você esqueceu"), nada de push. Some quando a lista vem vazia: marcou, ou o dia
 * virou. Só por props, para a Dieta e o Início usarem a mesma peça.
 */
export function LembreteDoQueFaltou({ faltas, aoMarcarAgora }: { faltas: QueFaltou[]; aoMarcarAgora: (falta: QueFaltou) => void }) {
  if (!faltas.length) return null;
  return (
    <View testID="lembrete-do-que-faltou">
      <Cartao>
        {faltas.map((f) => (
          <View key={f.refeicaoUid} style={estilos.linha}>
            <Texto numerico style={estilos.texto}>{textoDoQueFaltou(f)}</Texto>
            <Botao rotulo="Marcar agora" tipo="secundario" tamanho="pequeno"
              rotuloAcessivel={`Marcar agora: ${f.itens.map((i) => i.nome.trim() || 'Alimento').join(', ')}`}
              aoTocar={() => aoMarcarAgora(f)} />
          </View>
        ))}
      </Cartao>
    </View>
  );
}

const estilos = StyleSheet.create({
  // O texto quebra antes de empurrar o botão; sem espaço, o botão desce para a linha de baixo.
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(0.5) },
  texto: { flexGrow: 1, flexShrink: 1, flexBasis: 200 },
});
