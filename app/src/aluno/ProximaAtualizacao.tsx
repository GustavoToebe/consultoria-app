import { router } from 'expo-router';
import { CalendarDays, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ProximaAtualizacao as DadosDaProxima } from '../dominio/proximaAtualizacao';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, misturar, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { propsDeLink } from '../ui/propsDeLink';
import { Selo } from '../ui/Selo';
import { sobre } from '../ui/sobre';
import { Texto } from '../ui/Texto';

/**
 * Cartão da atualização no topo do Início (pedido do Saraiva, 01/12; na cor de ação desde 22/12), enquanto há o que enviar:
 * fundo suave, contorno e ícone na cor de ação, o mesmo desenho do botão `acao`. Antes do dia o cartão inteiro é o link, com a
 * seta. No dia e atrasada, a ação é o "Enviar" (tonal: o principal da tela é o botão do treino de hoje) e a atrasada leva o chip
 * "Atrasada". Quem monta decide se há o que mostrar (`dominio/proximaAtualizacao`, lida da cópia do `AlunoProvider`:
 * funciona sem internet) e, no computador, a largura máxima (`larguraDaFaixaDaAtualizacao`: a de uma coluna do Início).
 */
export function ProximaAtualizacao({ proxima, larguraMaxima }: { proxima: DadosDaProxima; larguraMaxima?: number }) {
  const { cores, bordas } = useTema();
  const abrir = () => router.navigate(proxima.destino);
  const contorno = misturar(cores.acaoSuave, cores.acao, 0.35);
  const base = [estilos.cartao, larguraMaxima ? { width: larguraMaxima, maxWidth: '100%' as const } : null, { backgroundColor: cores.acaoSuave, borderWidth: bordas.bloco, borderColor: contorno }];
  const icone = <CalendarDays size={20} color={cores.acao} strokeWidth={2} />;
  const titulo = <Texto style={[estilos.titulo, { color: cores.texto }]}>{proxima.texto}</Texto>;
  if (proxima.situacao === 'FUTURA') {
    return (
      <Pressable accessibilityRole="link" accessibilityLabel={`${proxima.texto}. Ver a atualização`} {...propsDeLink(proxima.destino, abrir)}
        style={(estado) => [base, sobre(estado) && { borderColor: cores.acao }]}>
        {icone}
        <View style={estilos.textos}>{titulo}</View>
        <ChevronRight size={20} color={cores.acao} />
      </Pressable>
    );
  }
  return (
    <View role="region" aria-label={proxima.texto} style={base}>
      {icone}
      <View style={estilos.textos}>
        {titulo}
        {proxima.situacao === 'ATRASADA' ? <Selo texto="Atrasada" tipo="perigo" /> : null}
      </View>
      {/* Sobre o fundo já tingido, o tonal precisa do fundo do cartão para continuar parecendo botão. */}
      <View><Botao rotulo="Enviar" rotuloAcessivel="Enviar a atualização" tipo="acao" aoTocar={abrir} style={{ backgroundColor: cores.superficie }} /></View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE + espaco(1), borderRadius: RAIO,
    paddingVertical: espaco(1.25), paddingHorizontal: espaco(1.5),
  },
  textos: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: espaco(0.5) },
  titulo: { fontFamily: fontes.semi },
});
