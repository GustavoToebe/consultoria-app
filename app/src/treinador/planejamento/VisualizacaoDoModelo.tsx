import { StyleSheet, View } from 'react-native';

import { listarReceitas } from '../../api/rotas';
import type { Configuracao, ConteudoTreino, Receita, TipoReceita } from '../../api/tipos';
import { subtituloVisivel } from '../../dominio/cabecalhoDoEditor';
import { blocosESeries, textoDeBlocosESeries } from '../../dominio/editorDeTreino';
import { normalizarTreino, seriesDaReceita } from '../../dominio/editorTreino';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { rotaDoEditorDoModelo } from '../../dominio/permissoes';
import { SUBTITULO_DO_MODELO, tituloDoModelo } from '../../dominio/planoDoAluno';
import { planoDaReceitaDeSeries } from '../../dominio/previaDoAluno';
import { blocosDaReceita, ehReceitaDeCardio } from '../../dominio/receitasDeCardio';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { MetodologiaEmLeitura } from '../marca/MetodologiaEmLeitura';
import type { PreviaDoPlano } from '../plano/FolhaVerComoAluno';
import { TelaDaVisualizacao } from '../plano/TelaDaVisualizacao';
import { trilhaDoPlano } from '../plano/trilha';
import { BlocosEmLeitura } from '../treino/BlocosEmLeitura';
import { SeriesEmLeitura } from '../treino/SeriesEmLeitura';
import EditorDeTreino from '../treino/EditorDeTreino';

/** Os tipos de modelo que esta visualização cobre (passo 3); dieta, refeição, mobilidade e pacote têm a sua. */
export const TIPOS_DA_VISUALIZACAO_DO_MODELO: ReadonlySet<TipoReceita> = new Set<TipoReceita>(['PLANO_TREINO', 'SESSAO_TREINO', 'SERIES', 'METODOLOGIA']);

/**
 * Visualização do modelo de treino (semana e dia), da receita de séries e da metodologia (rota
 * `/treinador/planejamento/modelo/[id]`, Frente 4 passo 3): o modelo salvo inteiro, só para ler, na casca da visualização
 * (`TelaDaVisualizacao`, a do treino do aluno), com o cabeçalho do editor do modelo. Modelo não tem versão publicada nem PDF:
 * sem selo de visibilidade e sem PDF. "Ver como o aluno" onde o editor tem (semana, dia e séries); "Editar" só com
 * `MODELO_ALTERAR`. Nada de "Aplicar ao aluno" aqui: é uma escrita (cria o plano do aluno) e fica no editor.
 */
export function VisualizacaoDoModelo({ receita: r }: { receita: Receita }) {
  const { pode } = useSessao();
  const treino = r.tipo === 'PLANO_TREINO' || r.tipo === 'SESSAO_TREINO';
  const unica = r.tipo === 'SESSAO_TREINO';
  // Receita de séries: a metodologia da consultoria (a primeira), como no editor; sem nenhuma, a padrão.
  const metodologias = useCarregar(r.tipo === 'SERIES' ? 'metodologias' : null, () => listarReceitas('METODOLOGIA'));
  const configDaConsultoria = (metodologias.dados?.[0]?.conteudo as Configuracao | undefined) ?? CONFIGURACAO_PADRAO;
  const cardio = r.tipo === 'SERIES' && ehReceitaDeCardio(r.conteudo);
  const tipo = tituloDoModelo(r.tipo, cardio);
  const nome = r.nome.trim();
  const conteudo = treino ? (normalizarTreino(r.conteudo) as ConteudoTreino) : null;
  const series = r.tipo === 'SERIES' ? seriesDaReceita(r.conteudo) : [];
  const previa = r.tipo === 'SERIES' ? (): PreviaDoPlano => ({ tipo: 'treino', abrirEm: 'exercicio', estado: planoDaReceitaDeSeries({ id: r.id, nome: r.nome }, series, configDaConsultoria) })
      : undefined;
  const sobre = r.descricao?.trim() ? (
    <Cartao titulo="Sobre o modelo">
      <View style={estilos.dado}>
        <Texto variante="rotulo">Descrição</Texto>
        <Texto style={estilos.leitura}>{r.descricao.trim()}</Texto>
      </View>
    </Cartao>
  ) : null;
  // Semana e dia de treino: o editor do modelo em leitura (14/12), o mesmo layout de quem edita.
  if (conteudo) {
    return <EditorDeTreino modelo unica={unica} leitura={{
      descricao: 'O modelo como está salvo, só para ler. Aplicar a um aluno cria uma cópia sem ligação com o modelo.',
      editar: pode('MODELO_ALTERAR') ? rotaDoEditorDoModelo(r.id) : null,
      antes: sobre,
    }} />;
  }
  return (
    <TelaDaVisualizacao
      colunas={false}
      cabecalho={{
        titulo: nome || tipo,
        subtitulo: subtituloVisivel(nome || tipo, SUBTITULO_DO_MODELO),
        descricao: 'O modelo como está salvo, só para ler. Aplicar a um aluno cria uma cópia sem ligação com o modelo.',
        trilha: trilhaDoPlano(true, null, tipo),
        voltar: '/treinador/planejamento',
      }}
      previa={previa}
      editar={pode('MODELO_ALTERAR') ? rotaDoEditorDoModelo(r.id) : null}>
      {/* A descrição (da folha do modelo): sempre em séries e metodologia, como no editor. */}
      <Cartao titulo="Sobre o modelo">
          <View style={estilos.dado}>
            <Texto variante="rotulo">Descrição</Texto>
            <Texto style={estilos.leitura}>{r.descricao?.trim() || '—'}</Texto>
          </View>
        </Cartao>
      {cardio ? <Cartao titulo="Prescrição do cardio"><BlocosEmLeitura blocos={blocosDaReceita(r.conteudo)} /></Cartao> : null}
      {r.tipo === 'SERIES' && !cardio ? (
        <Cartao titulo="Séries">
          {series.length ? (
            <View style={estilos.series}>
              <SeriesEmLeitura series={series} config={configDaConsultoria} semPendencias />
              <Texto variante="pequeno" numerico>{`Esta receita: ${textoDeBlocosESeries(blocosESeries(series))}`}</Texto>
            </View>
          ) : <Texto variante="suave">Esta receita não tem séries.</Texto>}
        </Cartao>
      ) : null}
      {r.tipo === 'METODOLOGIA' ? <MetodologiaEmLeitura configuracao={r.conteudo as Partial<Configuracao> | null} /> : null}
    </TelaDaVisualizacao>
  );
}

const estilos = StyleSheet.create({
  dado: { gap: 2 },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
  series: { gap: espaco(1) },
});
