import { Footprints, HeartPulse, Import, Moon, NotebookTabs, Plus } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { EstadoDaSessao } from '../../dominio/editorDeTreino';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';
import { BlocoAdicionar, BotaoDoBloco } from '../plano/BlocoAdicionar';

/**
 * Sessão sem exercício (`estadoDaSessao`): no treino e nos acessórios, o convite "Monte esta sessão" com as três ações
 * (o exercício é a principal); no dia de descanso, só a frase do que ele é, sem convite nem erro; no descanso ativo, a frase
 * e a única ação que ele aceita, "Adicionar cardio" (C01, 08/12). No lugar da lista e do editor vazios lado a lado e do
 * resumo de zeros (10/11).
 */
export function SessaoVazia({ estado, aoNovoExercicio, aoNovoCardio, aoAbrirModelos, aoTrazerPronto }: {
  estado: Exclude<EstadoDaSessao, 'preenchida'>;
  aoNovoExercicio: () => void;
  aoNovoCardio: () => void;
  /** Sem ele (dia de treino solto) não há "Usar modelo". */
  aoAbrirModelos?: () => void;
  /** Só com o plano sem exercício nenhum: arquivo ou texto como mais um jeito de começar. */
  aoTrazerPronto?: () => void;
}) {
  const { cores, bordas } = useTema();
  if (estado === 'descansoAtivo') {
    return (
      <View style={[estilos.ativo, { borderColor: cores.borda, borderWidth: bordas.item, backgroundColor: cores.superficie2 }]}>
        <View style={estilos.descansoLinha}>
          <Footprints size={18} color={cores.textoSuave} />
          <Texto variante="suave" style={estilos.flexivel}>Descanso ativo: esta sessão não leva exercícios de musculação. Adicione um cardio ou, para treinar neste dia, troque o tipo em “Editar sessão”.</Texto>
        </View>
        <View style={estilos.acao}><Botao rotulo="Adicionar cardio" tipo="acao" Icone={HeartPulse} aoTocar={aoNovoCardio} /></View>
      </View>
    );
  }
  if (estado === 'descanso') {
    return (
      <View style={[estilos.descanso, { borderColor: cores.borda, borderWidth: bordas.item, backgroundColor: cores.superficie2 }]}>
        <Moon size={18} color={cores.textoSuave} />
        <Texto variante="suave" style={estilos.flexivel}>Dia de descanso: esta sessão não leva exercícios. Para treinar neste dia, troque o tipo em “Editar sessão”.</Texto>
      </View>
    );
  }
  return (
    // Cresce no vazio (11/12, editor vazio até a base): a sessão nova vai até a base da janela, com as ações no centro.
    <BlocoAdicionar titulo="Monte esta sessão" descricao="Adicione exercícios ou comece com um modelo pronto." crescer={{}}>
      {/* Um destaque só por área (25/11): o exercício em `acao` (o `primario` é o Publicar da barra); o resto neutro. */}
      <BotaoDoBloco rotulo="Adicionar exercício" tipo="acao" Icone={Plus} aoTocar={aoNovoExercicio} />
      {aoAbrirModelos ? <BotaoDoBloco rotulo="Usar modelo" tipo="secundario" Icone={NotebookTabs} aoTocar={aoAbrirModelos} /> : null}
      {aoTrazerPronto ? <BotaoDoBloco rotulo="Trazer pronto" tipo="secundario" Icone={Import} aoTocar={aoTrazerPronto} /> : null}
      <BotaoDoBloco rotulo="Adicionar cardio" tipo="secundario" Icone={HeartPulse} aoTocar={aoNovoCardio} />
    </BlocoAdicionar>
  );
}

const estilos = StyleSheet.create({
  descanso: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), padding: espaco(1.5), borderRadius: RAIO },
  ativo: { gap: espaco(1.5), padding: espaco(1.5), borderRadius: RAIO },
  descansoLinha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  acao: { alignItems: 'flex-start' },
  flexivel: { flexShrink: 1 },
});
