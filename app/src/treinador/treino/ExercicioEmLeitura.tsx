import { HeartPulse, Link2, PlayCircle } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Configuracao, ExercicioPlano, Grupo } from '../../api/tipos';
import { descreverSeries } from '../../dominio/agrupamento';
import { textoExecucao } from '../../dominio/execucaoDoExercicio';
import { linhaDoExercicio } from '../../dominio/inspetorDoTreino';
import { nomeDaCombinacao } from '../../dominio/metodologia';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_TEXTO_CORRIDO, RAIO } from '../../tema/tokens';
import { abrirLinkExterno } from '../../ui/abrirLinkExterno';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { NumeroInvertido } from '../../ui/NumeroInvertido';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { linhaDoGrupo } from './CartaoGrupo';
import { SeriesEmLeitura } from './SeriesEmLeitura';

/**
 * Um exercício só para ler (visualização do treino e, no passo 3, dos modelos de treino): o cartão com o número e o nome,
 * o grupo muscular (da biblioteca, quando a pessoa pode lê-la) com a linha das séries, a tabela das séries (`SeriesEmLeitura`;
 * cardio, um bloco por linha, por extenso), a execução, a observação, as alternativas de troca e o vídeo. Nenhum campo,
 * alça nem ⋯: o que falta aparece como falta ("—" na tabela), sem as marcas de pendência do editor.
 */
export function ExercicioEmLeitura({ exercicio: e, numero, config, grupoMuscular }: {
  exercicio: ExercicioPlano;
  numero: number;
  config: Configuracao | null;
  grupoMuscular: string | null;
}) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const unidade = useUnidadeDeCarga();
  const cardio = e.modalidade === 'CARDIO';
  const execucao = textoExecucao(e);
  const alternativas = (e.alternativas ?? []).map((a) => a.nome).filter(Boolean);
  const nome = e.nome.trim() || 'Exercício sem nome';
  const abrirVideo = (url: string) => void abrirLinkExterno(url).then((ok) => { if (!ok) avisar('Não foi possível abrir o vídeo.', 'perigo'); });
  return (
    <Cartao nivel={3} titulo={nome}
      marcador={<View style={estilos.marcador}>
        <NumeroInvertido numero={numero} invertido={false} />
        {cardio ? <HeartPulse size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden /> : null}
      </View>}
      resumo={[grupoMuscular, linhaDoExercicio(e, config)].filter(Boolean).join(' · ')}
      style={estilos.cartao}>
      {e.series.length === 0 ? <Texto variante="suave">Sem séries.</Texto>
        : cardio ? (
          <View role="list" aria-label="Blocos de cardio" style={estilos.cardio}>
            {descreverSeries(e.series, config, unidade).map((t, i) => <Texto key={i} role="listitem" numerico>{t}</Texto>)}
          </View>
        ) : <SeriesEmLeitura series={e.series} config={config} semCarga={e.unidade === 'nenhuma'} semPendencias />}
      {execucao ? <Dado rotulo="Execução">{execucao}</Dado> : null}
      {e.observacao?.trim() ? <Dado rotulo="Observação">{e.observacao.trim()}</Dado> : null}
      {alternativas.length ? <Dado rotulo="Alternativas de troca">{alternativas.join(' · ')}</Dado> : null}
      {e.videoUrl ? (
        <View style={estilos.video}>
          <Botao rotulo="Abrir vídeo" rotuloAcessivel={`Abrir vídeo de ${nome}`} tipo="secundario" Icone={PlayCircle} aoTocar={() => abrirVideo(e.videoUrl ?? '')} />
        </View>
      ) : null}
    </Cartao>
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

/**
 * Exercícios feitos juntos (superset, circuito…), só para ler: a linha do grupo (o elo, o nome da combinação, quantos,
 * voltas e descanso, a mesma `linhaDoGrupo` da lista do editor), sem ser botão, e os membros embaixo, presos pelo fio.
 */
export function GrupoEmLeitura({ grupo, config, tamanho, children }: { grupo: Grupo; config: Configuracao | null; tamanho: number; children: ReactNode }) {
  const { cores } = useTema();
  const nome = nomeDaCombinacao(config, grupo.tecnica);
  return (
    <View style={estilos.grupo} role="group" aria-label={`${nome}, ${tamanho} exercícios feitos juntos`}>
      <View style={[estilos.linhaDoGrupo, { backgroundColor: cores.superficie3, borderColor: cores.divisor }]}>
        <Link2 size={18} color={cores.texto} strokeWidth={2} aria-hidden />
        <View style={estilos.textosDoGrupo}>
          <Texto style={estilos.nomeDoGrupo}>{nome}</Texto>
          <Texto variante="pequeno" numerico>{linhaDoGrupo(grupo, tamanho)}</Texto>
        </View>
      </View>
      <View style={[estilos.membros, { borderLeftColor: cores.bordaCampo }]}>{children}</View>
    </View>
  );
}

const estilos = StyleSheet.create({
  // Na grade da sessão: no mínimo ~480 de base, quantos couberem lado a lado; a linha estica os da mesma linha por igual.
  cartao: { flexGrow: 1, flexShrink: 1, flexBasis: 480, minWidth: 0 },
  marcador: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  cardio: { gap: espaco(0.5) },
  dado: { gap: 2 },
  texto: { maxWidth: LARGURA_TEXTO_CORRIDO },
  video: { flexDirection: 'row' },
  grupo: { flexBasis: '100%', gap: espaco(1) },
  linhaDoGrupo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25), minHeight: ALVO_TOQUE, borderRadius: RAIO, borderWidth: 1, paddingVertical: espaco(1), paddingHorizontal: espaco(1.25) },
  textosDoGrupo: { flex: 1, gap: 2 },
  nomeDoGrupo: { fontFamily: fontes.semi },
  // O fio prende os membros ao grupo sem mais uma caixa em volta; os membros seguem a grade da sessão.
  membros: { borderLeftWidth: 2, marginLeft: espaco(1.5), paddingLeft: espaco(1.25), flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
});
