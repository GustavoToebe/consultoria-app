import { PlayCircle } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { ExercicioPlano } from '../../api/tipos';
import { textoExecucao } from '../../dominio/execucaoDoExercicio';
import { linhaDoPerfilDoExercicio, linhasDoPerfil } from '../../dominio/perfilDeResistencia';
import { espaco, LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Texto } from '../../ui/Texto';

/** Há o que mostrar além das séries: execução, perfil de resistência, observação, alternativas ou vídeo. */
export const temDadosDoExercicio = (e: ExercicioPlano) =>
  !!(textoExecucao(e) || linhaDoPerfilDoExercicio(e) || e.observacao?.trim() || e.alternativas?.some((a) => a.nome) || e.videoUrl);

/**
 * "Nome de exibição e instruções" do exercício aberto, só para ler (visualização = editor em leitura, 14/12): no lugar dos
 * campos da `SecaoRecolhivel` do `CartaoExercicio`, os valores (execução, observação, alternativas de troca) e o vídeo,
 * que abre fora do app. O que falta não aparece; sem nada, "Sem instruções".
 */
export function DadosDoExercicioEmLeitura({ exercicio: e }: { exercicio: ExercicioPlano }) {
  const { avisar } = useAviso();
  const execucao = textoExecucao(e);
  const perfil = linhaDoPerfilDoExercicio(e);
  const alternativas = (e.alternativas ?? []).map((a) => a.nome).filter(Boolean);
  const nome = e.nome.trim() || 'Exercício sem nome';
  const abrirVideo = (url: string) => void abrirLinkExterno(url).then((ok) => { if (!ok) avisar('Não foi possível abrir o vídeo.', 'perigo'); });
  return (
    <View style={estilos.dados} testID="dados-do-exercicio-leitura">
      {!temDadosDoExercicio(e) ? <Texto variante="suave">Sem instruções.</Texto> : null}
      {execucao ? <Dado rotulo="Execução">{execucao}</Dado> : null}
      {perfil ? <Dado rotulo="Perfil de resistência">{[perfil, ...linhasDoPerfil(e.perfilDeResistencia).slice(1)].join('\n')}</Dado> : null}
      {e.observacao?.trim() ? <Dado rotulo="Observação para o aluno">{e.observacao.trim()}</Dado> : null}
      {alternativas.length ? <Dado rotulo="Alternativas de troca">{alternativas.join(' · ')}</Dado> : null}
      {e.videoUrl ? (
        <View style={estilos.video}>
          <Botao rotulo="Abrir vídeo" rotuloAcessivel={`Abrir vídeo de ${nome}`} tipo="secundario" Icone={PlayCircle} aoTocar={() => abrirVideo(e.videoUrl ?? '')} />
        </View>
      ) : null}
    </View>
  );
}

/** Rótulo pequeno em cima e o texto embaixo, na medida de leitura (a observação pode ser longa). */
function Dado({ rotulo, children }: { rotulo: string; children: string }) {
  return (
    <View style={estilos.dado}>
      <Texto variante="rotulo">{rotulo}</Texto>
      <Texto style={estilos.texto}>{children}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  dados: { gap: espaco(1.5) },
  dado: { gap: 2 },
  texto: { maxWidth: LARGURA_TEXTO_CORRIDO },
  video: { flexDirection: 'row' },
});
