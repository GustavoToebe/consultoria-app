import { useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';

import { ErroApi } from '../api/cliente';
import { execucoesDoAluno, historicoAluno, notasDeExercicioDoAlunoParaTreinador } from '../api/rotas';
import { hojeEmBrasilia } from '../dominio/financeiro';
import { somarDias } from '../dominio/formatos';
import { PERIODO_DO_PROGRESSO } from '../dominio/historicoDoAluno';
import { chipsDoGrupo } from '../dominio/filtrosDosCartoes';
import { agruparPorGrupo } from '../dominio/progresso';
import { cargasPorDivisao, opcoesDeProgresso, periodoMisturaVersoes, TEXTO_PERIODO_MISTURA_VERSOES, textoDoHistoricoVazio, totalDeRegistros } from '../dominio/relatorio';
import { LIMITE_PROGRESSO } from '../dominio/selecaoMultipla';
import { espaco } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { useTema } from '../tema/TemaProvider';
import { BarraDeFiltros } from '../ui/BarraDeFiltros';
import { Botao } from '../ui/Botao';
import { Interruptor } from '../ui/Campos';
import { Campo } from '../ui/Campo';
import { Cartao } from '../ui/Cartao';
import { MensagemErro, Vazio } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Escolha } from '../ui/Escolha';
import { Esqueleto } from '../ui/Esqueleto';
import { useEtapaDeFiltros } from '../ui/EtapaDeFiltros';
import { Folha } from '../ui/Folha';
import { SelecaoMultipla } from '../ui/SelecaoMultipla';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { ProgressoDoExercicio } from './ProgressoDoExercicio';
import { normalizar } from './treino/FolhaBiblioteca';

/** Largura do cartão a partir da qual os blocos ficam em duas colunas (abaixo disso o gráfico fica apertado). */
const LARGURA_DUAS_COLUNAS = 760;

/** A API aceita até 366 dias por consulta; os exercícios listados são os registrados no último ano. */
const DIAS_DA_LISTA = 364;
/** "Todos" do grupo muscular na folha de escolher: sem filtro. */
const TODOS = 'todos';

/**
 * Progresso por exercício na ficha do aluno (fora das pastas): os exercícios se escolhem numa folha (busca, filtro de grupo
 * muscular e caixas de seleção, até `LIMITE_PROGRESSO` de uma vez); o grupo é a etapa "Filtros de progresso" da mesma
 * folha (`ui/EtapaDeFiltros`), que só muda a lista visível e nunca as marcações. Cada marcado vira um bloco com o histórico
 * completo do aluno, de todas as pastas. Com o cartão largo (a partir de 760 px, medido nele e não na janela) os blocos ficam em duas colunas.
 */
export function CartaoProgresso({ alunoId }: { alunoId?: string }) {
  const { avisar } = useAviso();
  const { preferencias, escolherPreferencia } = useTema();
  const [larguraDoCartao, setLarguraDoCartao] = useState(0);
  const duasColunas = larguraDoCartao >= LARGURA_DUAS_COLUNAS;
  const aoMedir = (e: LayoutChangeEvent) => setLarguraDoCartao(e.nativeEvent.layout.width);
  const hoje = hojeEmBrasilia();
  const de = somarDias(hoje, -DIAS_DA_LISTA);
  const { dados: dias, erro, recarregar } = useCarregar(`exec-progresso:${alunoId ?? 'eu'}:${de}:${hoje}`, () =>
    alunoId ? execucoesDoAluno(alunoId, de, hoje) : historicoAluno(de, hoje));
  // Marcadores de nota (D5), só para o treinador: uma busca para o cartão inteiro. Falhar não mexe no gráfico nem na tabela.
  // shortcut: notas só do último ano (o limite da rota), como a lista de exercícios; ponto mais antigo fica sem marcador.
  const notas = useCarregar(alunoId ? `notas-progresso:${alunoId}:${de}:${hoje}` : null, () => notasDeExercicioDoAlunoParaTreinador(alunoId!, de, hoje));
  const [grupo, setGrupo] = useState(TODOS);
  const [busca, setBusca] = useState('');
  const [escolhendo, setEscolhendo] = useState(false);
  const etapa = useEtapaDeFiltros({ valor: grupo, limpo: TODOS, aoAplicar: setGrupo });
  const fecharEscolha = () => { etapa.reiniciar(); setEscolhendo(false); };
  // `null` = nada mexido ainda: começa só com o primeiro exercício marcado.
  const [escolhidos, setEscolhidos] = useState<ReadonlySet<string> | null>(null);
  const { grupos, exercicios: todos } = opcoesDeProgresso(dias ?? [], null);
  const termo = normalizar(busca.trim());
  const visiveis = todos.filter((o) => (grupo === TODOS || o.grupo === grupo) && (!termo || normalizar(o.rotulo).includes(termo)));
  const marcados = escolhidos ?? new Set(todos.slice(0, 1).map((o) => o.valor));
  const mostrados = todos.filter((o) => marcados.has(o.valor));
  const tirar = (valor: string) => {
    const novo = new Set(marcados);
    novo.delete(valor);
    setEscolhidos(novo);
  };
  // B6: o cartão não some mais em silêncio. Carregando, erro e vazio dizem o que está acontecendo; o caminho dos gráficos
  // muda com o papel (sem `alunoId` é o próprio aluno, no Histórico dele).
  const papel = alunoId ? 'TREINADOR' : 'ALUNO';
  const titulo = 'Progresso por exercício';
  if (!dias) {
    return (
      <Cartao titulo={titulo} periodo={PERIODO_DO_PROGRESSO}>
        {erro ? (
          erro instanceof ErroApi && erro.semConexao
            ? <Texto variante="suave">Sem conexão: o progresso aparece quando a internet voltar.</Texto>
            : <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} />
        ) : <Esqueleto texto="Carregando progresso" cartoes={1} />}
      </Cartao>
    );
  }
  if (grupos.length === 0) {
    // Vazio compacto (guia de 11/11, pág. 34): a frase vai na faixa, junto do período, e o cartão fica sem corpo.
    return (
      <Cartao titulo={titulo} periodo={PERIODO_DO_PROGRESSO}
        descricao={textoDoHistoricoVazio({ temRegistros: totalDeRegistros(cargasPorDivisao(dias)) > 0, graficosLigados: preferencias.graficos, papel, semProgresso: true }) ?? undefined}>
        {null}
      </Cartao>
    );
  }
  const opcoesDoGrupo = [{ valor: TODOS, rotulo: 'Todos' }, ...grupos.map((g) => ({ valor: g, rotulo: g }))];
  const avisoDosGraficos = textoDoHistoricoVazio({ temRegistros: true, graficosLigados: preferencias.graficos, papel });

  const bloco = (o: (typeof mostrados)[number]) => (
    <ProgressoDoExercicio key={o.valor} alunoId={alunoId} exercicioId={o.valor} nome={o.rotulo} grupo={o.grupo} aoTirar={() => tirar(o.valor)}
      notas={notas.dados?.notas} />
  );
  return (
    <>
    <View onLayout={aoMedir}>
    <Cartao
      titulo="Progresso por exercício"
      periodo={PERIODO_DO_PROGRESSO}
      descricao="Histórico completo de cada exercício, somando todas as pastas."
      recolhivel
      acoes={<Botao rotulo={`Escolher exercícios (${mostrados.length})`} tipo="secundario" aoTocar={() => setEscolhendo(true)} />}>
      {/* Preferência pessoal deste aparelho; vale também para o gráfico de peso. */}
      <Interruptor rotulo="Mostrar gráficos" valor={preferencias.graficos} aoMudar={(graficos) => escolherPreferencia({ graficos })} />
      {avisoDosGraficos ? <Texto numerico variante="pequeno">{avisoDosGraficos}</Texto> : null}
      {periodoMisturaVersoes(dias) ? <Texto numerico variante="pequeno">{TEXTO_PERIODO_MISTURA_VERSOES}</Texto> : null}
      {mostrados.length === 0 ? <Vazio titulo="Nenhum exercício marcado" texto="Escolha os exercícios que quer comparar." acao={{ rotulo: 'Escolher exercícios', aoTocar: () => setEscolhendo(true) }} /> : null}
      {duasColunas ? (
        <View style={estilos.colunas}>
          <View style={estilos.coluna}>{mostrados.filter((_, i) => i % 2 === 0).map(bloco)}</View>
          <View style={estilos.coluna}>{mostrados.filter((_, i) => i % 2 === 1).map(bloco)}</View>
        </View>
      ) : (
        <View style={estilos.coluna}>{mostrados.map(bloco)}</View>
      )}
    </Cartao>
    </View>
    {etapa.aberta ? (
      <Folha visivel={escolhendo} titulo="Filtros de progresso" aoFechar={etapa.fechar} rodape={etapa.rodape}>
        {etapa.corpo(<Escolha rotulo="Grupo muscular" valor={etapa.rascunho} opcoes={opcoesDoGrupo} aoMudar={etapa.mudar} />)}
        <Texto variante="pequeno">O grupo só muda a lista para escolher: os exercícios já marcados continuam.</Texto>
      </Folha>
    ) : (
    <Folha
      visivel={escolhendo}
      titulo="Escolher exercícios"
      aoFechar={fecharEscolha}
      rodape={<Botao rotulo="Concluir" cheio aoTocar={fecharEscolha} />}>
      <Campo rotulo="Buscar exercício" valor={busca} aoMudar={setBusca} />
      {grupos.length > 1 ? (
        etapa.barra(
          <BarraDeFiltros valor={grupo} limpo={TODOS} aoAplicar={setGrupo} chips={chipsDoGrupo(grupo, TODOS)} aoTirar={() => setGrupo(TODOS)}
            seletores={() => null} painelLateral={{ titulo: 'Filtros de progresso' }} naFolha={{ abrir: etapa.abrir }} />,
        )
      ) : null}
      {visiveis.length === 0 ? <Texto variante="suave">Nenhum exercício encontrado.</Texto> : null}
      {visiveis.length > 0 ? (
        <SelecaoMultipla
          rotulo="Exercícios"
          opcoes={visiveis.map(({ valor, rotulo }) => ({ valor, rotulo }))}
          grupos={grupo === TODOS ? agruparPorGrupo(visiveis).map((g) => ({
            titulo: g.grupo,
            resumo: `${g.opcoes.length} ${g.opcoes.length === 1 ? 'exercício' : 'exercícios'}`,
            opcoes: g.opcoes.map(({ valor, rotulo }) => ({ valor, rotulo })),
          })) : undefined}
          marcados={marcados}
          aoMudar={setEscolhidos}
          limite={LIMITE_PROGRESSO}
          aoPassarDoLimite={() => avisar(`Dá para comparar até ${LIMITE_PROGRESSO} exercícios de uma vez. Desmarque algum para incluir outro.`, 'perigo')}
        />
      ) : null}
    </Folha>
    )}
    </>
  );
}

const estilos = StyleSheet.create({
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  coluna: { flex: 1, gap: espaco(3) },
});
