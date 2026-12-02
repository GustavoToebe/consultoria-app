import { CalendarDays } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { ProximaAtualizacao as DadosDaProxima } from '../dominio/proximaAtualizacao';
import { espaco, fontes } from '../tema/tokens';
import { ItemDeLista } from '../ui/ItemDeLista';
import { Texto } from '../ui/Texto';

/**
 * "Sua próxima atualização: dd/mm" no topo do Início (pedido do Saraiva, 01/12), enquanto há pasta ativa. Destaque por lugar
 * e tamanho (a data maior, em números), sem cor de alerta: o atraso continua só em Suas pendências; depois do prazo vira uma
 * linha só, "Atualização marcada para dd/mm", sem a data grande. O item inteiro abre a atualização (antes da véspera, "Ver o
 * que vou responder"). Quem monta decide se há o que mostrar (`proximaAtualizacao`, lida da cópia do `AlunoProvider`: funciona
 * sem internet e não busca a API de novo) e, no computador, a largura máxima (`larguraDaFaixaDaAtualizacao`: a de uma coluna
 * do Início, nunca a linha toda). Regras em `dominio/proximaAtualizacao`.
 */
export function ProximaAtualizacao({ proxima, larguraMaxima }: { proxima: DadosDaProxima; larguraMaxima?: number }) {
  const item = (
    <ItemDeLista
      titulo={proxima.rotulo}
      Icone={CalendarDays}
      href={proxima.destino}
      rotulo={`${proxima.texto}${proxima.quando ? `, ${proxima.quando.toLowerCase()}` : ''}. Ver a atualização`}>
      {proxima.destaque ? (
        <View style={estilos.linha}>
          <Texto numerico style={estilos.data}>{proxima.data}</Texto>
          {proxima.quando ? <Texto variante="suave">{proxima.quando}</Texto> : null}
        </View>
      ) : null}
    </ItemDeLista>
  );
  return larguraMaxima ? <View style={{ width: larguraMaxima, maxWidth: '100%' }}>{item}</View> : item;
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(1) },
  data: { fontFamily: fontes.monoSemi, fontSize: 20, lineHeight: 26 },
});
