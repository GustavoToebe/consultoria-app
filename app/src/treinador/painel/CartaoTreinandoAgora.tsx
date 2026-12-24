import { ChevronRight, Dumbbell } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { AlunoTreinando, TreinandoAgora } from '../../api/treinoAoVivo';
import {
  EXPLICACAO_DO_TREINANDO, SEM_ATUALIZACAO, textoDaQuantidade, textoDasSeries, textoDoUltimoSinal, VAZIO_DO_TREINANDO,
} from '../../dominio/treinandoAgora';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Alerta } from '../../ui/Estados';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { FolhaTreinoAoVivo } from '../treinoAoVivo/FolhaTreinoAoVivo';
import { RodapeVerTodos } from './RodapeVerTodos';

/** Quantos cabem no bloco antes do "Ver todos". */
const NO_BLOCO = 5;

/**
 * Corpo do bloco "Treinando agora" do Início (E2 2A): quantos, e por aluno o nome, a divisão, o exercício, as séries e o último
 * sinal ("Atrasado" depois de 90 s). Tocar abre o detalhe. Carregando e erro são os do bloco.
 */
export function CartaoTreinandoAgora({ dados, semAtualizacao }: { dados: TreinandoAgora; semAtualizacao: boolean }) {
  const { cores } = useTema();
  const [aberto, setAberto] = useState<AlunoTreinando | null>(null);
  const [todos, setTodos] = useState(false);
  const { itens } = dados;
  return (
    <View style={estilos.corpo}>
      {semAtualizacao ? <Alerta tom="atencao" texto={SEM_ATUALIZACAO} /> : null}
      {itens.length === 0 ? (
        <View style={estilos.vazio}>
          <Dumbbell size={18} aria-hidden color={cores.textoSuave} />
          <View style={estilos.textos}>
            <Texto variante="suave">{VAZIO_DO_TREINANDO}</Texto>
            <Texto variante="pequeno">{EXPLICACAO_DO_TREINANDO}</Texto>
          </View>
        </View>
      ) : (
        <>
          <Texto variante="suave" numerico accessibilityLiveRegion="polite">{textoDaQuantidade(itens.length)}</Texto>
          <View role="list" aria-label="Alunos treinando agora">
            {itens.slice(0, todos ? itens.length : NO_BLOCO).map((a) => {
              const onde = [a.sessao, a.exercicio].filter(Boolean).join(' · ');
              const andamento = `${textoDasSeries(a.seriesFeitas, a.seriesTotal)} · ${textoDoUltimoSinal(a.atualizadoHaSegundos)}`;
              return (
                <View key={a.alunoId} role="listitem" style={[estilos.item, { borderColor: cores.divisor }]}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${a.nome}: ${onde}, ${andamento}${a.atrasado ? ', atrasado' : ''}. Ver treino ao vivo`}
                    onPress={() => setAberto(a)} style={(e) => [estilos.linha, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
                    <IniciaisDePerfil nome={a.nome} tamanho={36} />
                    <View style={estilos.textos}>
                      <View style={estilos.nome}>
                        <Texto variante="bloco" numberOfLines={1} style={estilos.flex}>{a.nome}</Texto>
                        {a.atrasado ? <Selo texto="Atrasado" tipo="atencao" /> : null}
                      </View>
                      <Texto variante="suave" numberOfLines={2}>{onde}</Texto>
                      <Texto variante="pequeno" numerico>{andamento}</Texto>
                    </View>
                    <ChevronRight size={16} color={cores.textoSuave} aria-hidden />
                  </Pressable>
                </View>
              );
            })}
          </View>
          {!todos && itens.length > NO_BLOCO ? <RodapeVerTodos rotulo={`Ver todos treinando (${itens.length})`} aoTocar={() => setTodos(true)} /> : null}
        </>
      )}
      <FolhaTreinoAoVivo quem={aberto} aoFechar={() => setAberto(null)} />
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { flexGrow: 1, gap: espaco(1) },
  vazio: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25), paddingHorizontal: espaco(0.5) },
  item: { borderTopWidth: 1 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25), minHeight: ALVO_TOQUE, paddingVertical: espaco(1), paddingHorizontal: espaco(0.5), borderRadius: 8 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  nome: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  flex: { flex: 1, minWidth: 0 },
});
