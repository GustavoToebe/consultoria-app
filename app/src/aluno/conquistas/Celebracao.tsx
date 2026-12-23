import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, ZoomIn } from 'react-native-reanimated';

import { marcarNovidadesVistas, obterNovidadesDaGamificacao } from '../../api/gamificacao';
import { NOME_DA_RARIDADE, resumoDoXp, textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Emblema } from '../../ui/Emblema';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { vibrar } from '../../ui/vibrar';

/**
 * O que o treino rendeu, no "Mandou bem!": o XP do dia e os emblemas ainda não vistos, que entram crescendo (parados com
 * "Reduzir animações") com uma vibração só. Aparecem uma vez: depois de mostrados são marcados como vistos. `chave` nula
 * (sem internet ou com a fila ainda enviando) não busca; sem novidade ou com falha, não ocupa lugar.
 */
export function Celebracao({ chave }: { chave: string | null }) {
  const { cores } = useTema();
  const reduzido = useMovimentoReduzido();
  const { dados } = useCarregar(chave, () => obterNovidadesDaGamificacao());
  const avisado = useRef(false);
  useEffect(() => {
    if (!dados || avisado.current || !(dados.emblemas.length || dados.conquistasAtualizadas)) return;
    avisado.current = true;
    if (dados.emblemas.length) vibrar.sucesso();
    // Falhou: continuam como novos e aparecem na tela de conquistas.
    void marcarNovidadesVistas().catch(() => undefined);
  }, [dados]);

  if (!dados) return null;
  const xp = resumoDoXp(dados.xpDeHoje);
  if (!xp.total && !dados.emblemas.length && !dados.conquistasAtualizadas) return null;
  return (
    <Cartao titulo="Conquistas">
      <View accessibilityLiveRegion="polite" style={estilos.pilha}>
        {dados.conquistasAtualizadas ? <Texto>Suas conquistas foram atualizadas.</Texto> : null}
        {xp.total ? (
          <View style={estilos.xp}>
            <Texto numerico style={estilos.total}>{`+${textoDoXp(xp.total)} hoje`}</Texto>
            {xp.linhas.map((l) => <Texto key={l.texto} variante="suave" numerico>{`${l.texto} · ${textoDoXp(l.pontos)}`}</Texto>)}
          </View>
        ) : null}
        {dados.emblemas.map((e, i) => (
          <View key={e.tipo} style={estilos.linha}>
            <Animated.View entering={reduzido ? undefined : ZoomIn.duration(320).delay(150 + i * 120).reduceMotion(ReduceMotion.System)}>
              <Emblema face={e} tamanho={72} />
            </Animated.View>
            <View style={estilos.textos}>
              <Texto style={estilos.titulo}>{e.titulo}</Texto>
              <Texto variante="pequeno" cor={cores.conquista}>{`Emblema novo · ${NOME_DA_RARIDADE[e.raridade]}`}</Texto>
              <Texto variante="pequeno">{e.descricao}</Texto>
            </View>
          </View>
        ))}
      </View>
      <Botao tipo="fantasma" Icone={ChevronRight} rotulo="Ver conquistas" aoTocar={() => router.push('/aluno/conquistas')} />
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  xp: { gap: 2 },
  total: { fontFamily: fontes.semi, fontSize: 24, lineHeight: 30 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  titulo: { fontFamily: fontes.semi },
});
