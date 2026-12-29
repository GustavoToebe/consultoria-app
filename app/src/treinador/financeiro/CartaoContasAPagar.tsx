import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { contasAPagar } from '../../api/rotas';
import { centavosParaTela } from '../../dominio/formatos';
import { quantasContas, urgentesAPagar } from '../../dominio/movimentacoes';
import { podeChamarApi } from '../../dominio/permissoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** No Início: o que está atrasado e o que vence hoje, só para quem vê o financeiro. Sem nada (ou sem resposta), não aparece. */
export function CartaoContasAPagar() {
  const { pode, pagamentosHabilitados, soAlunosProprios } = useSessao();
  const ver = pagamentosHabilitados && pode('FINANCEIRO_LER') && podeChamarApi('/financeiro/a-pagar', soAlunosProprios);
  const consulta = useCarregar(ver ? 'inicio:contas-a-pagar' : null, () => contasAPagar());
  const { recarregar } = consulta;
  useFocusEffect(useCallback(() => { recarregar(); }, [recarregar]));
  const { cores } = useTema();
  const urgentes = ver && !consulta.erro ? urgentesAPagar(consulta.dados) : null;
  if (!urgentes) return null;
  const linhas = [
    { rotulo: 'Atrasadas', grupo: urgentes.atrasadas, cor: cores.perigo },
    { rotulo: 'Vencem hoje', grupo: urgentes.hoje, cor: cores.atencao },
  ].filter((l) => l.grupo.quantidade > 0);
  return (
    <Cartao titulo="Contas a pagar">
      {linhas.map((l) => (
        <View key={l.rotulo} style={estilos.linha}>
          <Texto variante="rotulo" cor={l.cor}>{l.rotulo}</Texto>
          <Texto numerico>{`${centavosParaTela(l.grupo.valorCentavos)} · ${quantasContas(l.grupo.quantidade)}`}</Texto>
        </View>
      ))}
      <View style={estilos.acao}>
        <Botao rotulo="Ver contas a pagar" tipo="secundario" aoTocar={() => router.push({ pathname: '/treinador/financeiro', params: { aba: 'lancamentos', parte: 'pagar' } })} />
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: espaco(1) },
  acao: { alignSelf: 'flex-start' },
});
