import { Dumbbell, Scale, SlidersHorizontal, TrendingUp, Trophy } from 'lucide-react-native';
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { ErroApi } from '../../api/cliente';
import { execucoesDoAluno, listarExercicios, notasDeExercicioDoAlunoParaTreinador, placasDoAlunoParaTreinador } from '../../api/rotas';
import type { PlacasDoExercicio } from '../../api/tipos';
import { buscarNoPeriodo, chaveDoPeriodo, type Periodo } from '../../dominio/periodoDaEvolucao';
import {
  COMO_LEMOS_O_PROGRESSO, exerciciosDaEvolucao, ordenarExercicios, ORDENS_DOS_EXERCICIOS, tendenciaFalada, textoDaMarca, textoDaTendencia,
  type ExercicioNaEvolucao, type OrdemDosExercicios,
} from '../../dominio/tendenciaDoExercicio';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { BarraDeFiltros } from '../../ui/BarraDeFiltros';
import { Cartao } from '../../ui/Cartao';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { comIcones } from '../../ui/ListaComIcones';
import { MostrarMais, useMostrarMais } from '../../ui/MostrarMais';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { useCarregarDaFicha } from '../cacheDaFicha';
import { normalizar } from '../treino/FolhaBiblioteca';
import { DetalheDoExercicio } from './DetalheDoExercicio';
import { MiniGrafico } from './MiniGrafico';
import { VazioNoPeriodo } from './VazioNoPeriodo';

const TODOS = 'todos';
const VAO = espaco(1.5);
/** 3, 2 ou 1 coluna: nome, desenho e a melhor série cabem numa coluna de ~300 px. */
const colunasDaLista = (largura: number) => (largura >= 960 ? 3 : largura >= 620 ? 2 : 1);

/**
 * Progresso por exercício na aba Evolução da ficha (22/12): a lista de todos os exercícios com registro no período, cada um com o
 * desenho, a melhor série mais recente e a tendência; tocar abre o detalhe na largura toda, logo abaixo da linha dele. A conta é
 * de `dominio/tendenciaDoExercicio` e sai das execuções que o cartão busca (nenhum pedido por exercício); só os recordes pedem o
 * histórico inteiro, ao abrir o primeiro detalhe. O aluno segue com `CartaoProgresso`.
 */
export function ProgressoPorExercicio({ alunoId, periodo, aoVerTudo, pastas, esticar }: {
  alunoId: string;
  periodo: Periodo;
  /** Ausente quando já é "Tudo". */
  aoVerTudo?: () => void;
  pastas: readonly { titulo: string; inicio: string | null }[];
  /** O último de uma pilha da Evolução cresce até a base da mais alta (09/12). */
  esticar?: boolean;
}) {
  const hoje = useHojeEmBrasilia();
  const { pode } = useSessao();
  const { largura, aoMedir } = useFaixaDeLargura();
  const execucoes = (de: string, ate: string) => execucoesDoAluno(alunoId, de, ate);
  const chave = chaveDoPeriodo(periodo);
  const { dados: dias, erro, recarregar } = useCarregarDaFicha(`exec-evolucao:${alunoId}:${chave}`, () => buscarNoPeriodo(periodo, execucoes));
  // Notas e placas são complemento: falhar não mexe na lista nem no gráfico.
  const notas = useCarregarDaFicha(`notas-evolucao:${alunoId}:${chave}`, () =>
    buscarNoPeriodo(periodo, (de, ate) => notasDeExercicioDoAlunoParaTreinador(alunoId, de, ate).then((r) => r.notas)));
  const placas = useCarregarDaFicha(`placas:${alunoId}`, () => placasDoAlunoParaTreinador(alunoId));
  // Sem `BIBLIOTECA_LER` nem pede: a modalidade fica desconhecida e a escolha de placas segue como antes.
  const biblioteca = useCarregar(pode('BIBLIOTECA_LER') ? 'biblioteca-exercicios' : null, () => listarExercicios());
  const mudarPlacas = (p: PlacasDoExercicio) =>
    placas.definir([...(placas.dados ?? []).filter((x) => x.exercicioId !== p.exercicioId), p], `placas:${alunoId}`);
  const [aberto, setAberto] = useState<string | null>(null);
  const [ordem, setOrdem] = useState<OrdemDosExercicios>('RECENTES');
  const [grupo, setGrupo] = useState(TODOS);
  const [busca, setBusca] = useState('');
  const tudo: Periodo = { de: null, ate: hoje };
  const historico = useCarregarDaFicha(aberto ? `exec-evolucao:${alunoId}:${chaveDoPeriodo(tudo)}` : null, () => buscarNoPeriodo(tudo, execucoes));

  const todos = exerciciosDaEvolucao(dias ?? []);
  const grupos = [...new Set(todos.map((e) => e.grupo))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  // O grupo escolhido pode não ter treino no período novo: vale "todos" até ele voltar.
  const grupoEmUso = grupos.includes(grupo) ? grupo : TODOS;
  const termo = normalizar(busca.trim());
  const visiveis = ordenarExercicios(todos.filter((e) => (grupoEmUso === TODOS || e.grupo === grupoEmUso) && (!termo || normalizar(e.nome).includes(termo))), ordem);
  const { limite, mostrarMais } = useMostrarMais(`${termo}:${grupoEmUso}:${ordem}:${chave}`);
  const colunas = largura > 0 ? colunasDaLista(largura) : 1;
  const mostrados = visiveis.slice(0, limite);
  const linhas = Array.from({ length: Math.ceil(mostrados.length / colunas) }, (_, i) => mostrados.slice(i * colunas, (i + 1) * colunas));
  const inteiro = aberto && historico.dados ? exerciciosDaEvolucao(historico.dados).find((x) => x.chave === aberto) : undefined;
  const detalhe = (e: ExercicioNaEvolucao) => (
    <DetalheDoExercicio key={e.chave} alunoId={alunoId} exercicio={e} largura={largura} inteiro={inteiro} pastas={pastas} notas={notas.dados ?? []}
      placas={placas.dados?.find((p) => p.exercicioId === e.exercicioId)} modalidade={biblioteca.dados?.find((x) => x.id === e.exercicioId)?.modalidade}
      aoMudarPlacas={mudarPlacas} aoFechar={() => setAberto(null)} />
  );

  return (
    <Cartao titulo="Progresso por exercício" recolhivel style={esticar ? estilos.esticar : undefined}
      aoLadoDoTitulo={<DicaDeTexto rotulo="Como lemos o progresso" titulo="Como lemos o progresso" texto={COMO_LEMOS_O_PROGRESSO.join(' ')}
        itens={comIcones(COMO_LEMOS_O_PROGRESSO, [Trophy, TrendingUp, Scale, Dumbbell, SlidersHorizontal])} />}>
      <View onLayout={aoMedir} style={estilos.corpo}>
        {!dias && erro ? (
          erro instanceof ErroApi && erro.semConexao
            ? <Texto variante="suave">Sem conexão: o progresso aparece quando a internet voltar.</Texto>
            : <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} />
        ) : null}
        {!dias && !erro ? <Esqueleto texto="Carregando progresso" cartoes={1} /> : null}
        {dias && !todos.length ? <VazioNoPeriodo texto="Nenhum treino com série registrada neste período." aoVerTudo={aoVerTudo} /> : null}
        {todos.length ? (
          <>
            <BarraDeFiltros busca={{ valor: busca, aoMudar: setBusca, rotulo: 'Buscar exercício' }} valor={grupoEmUso} limpo={TODOS} aoAplicar={setGrupo}
              chips={grupoEmUso === TODOS ? [] : [{ chave: 'grupo', texto: `Grupo: ${grupoEmUso}` }]} aoTirar={() => setGrupo(TODOS)}
              painelLateral={{ titulo: 'Filtros de progresso' }}
              resultado={{ itens: { um: 'exercício', varios: 'exercícios' }, contar: (g) => todos.filter((e) => g === TODOS || e.grupo === g).length }}
              seletores={(g, mudar) => <ChipsDeUmaOpcao rotulo="Grupo muscular" valor={g} aoMudar={mudar}
                opcoes={[{ valor: TODOS, rotulo: 'Todos' }, ...grupos.map((x) => ({ valor: x, rotulo: x }))]} />} />
            <Escolha descricao="Ordem dos exercícios" opcoes={ORDENS_DOS_EXERCICIOS} valor={ordem} aoMudar={setOrdem} />
            {visiveis.length === 0 ? <Texto variante="suave">Nenhum exercício encontrado com esta busca.</Texto> : null}
            <View style={estilos.lista}>
              {linhas.map((linha) => {
                const doDetalhe = linha.find((e) => e.chave === aberto);
                return (
                  <Fragment key={linha[0].chave}>
                    <View style={estilos.linha}>
                      {linha.map((e) => <ItemDoExercicio key={e.chave} exercicio={e} aberto={e.chave === aberto} aoTocar={() => setAberto(e.chave === aberto ? null : e.chave)} />)}
                      {/* Lugar vazio da última linha, para as colunas continuarem alinhadas. */}
                      {Array.from({ length: colunas - linha.length }, (_, i) => <View key={i} style={estilos.lugar} />)}
                    </View>
                    {doDetalhe ? detalhe(doDetalhe) : null}
                  </Fragment>
                );
              })}
            </View>
            <MostrarMais limite={limite} total={visiveis.length} aoMostrarMais={mostrarMais} />
          </>
        ) : null}
        {dias && erro ? <Texto variante="pequeno">Não deu para atualizar agora: este é o último progresso carregado.</Texto> : null}
      </View>
    </Cartao>
  );
}

/** Um exercício da lista: a melhor série do último registro em destaque; a seta e o número da tendência ao lado, neutros. */
function ItemDoExercicio({ exercicio: e, aberto, aoTocar }: { exercicio: ExercicioNaEvolucao; aberto: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const melhor = textoDaMarca(e.registros[e.registros.length - 1].melhor, unidade);
  // Com mais de uma posição da alavanca, o que se vê é só da última: o cartão diz qual.
  const posicao = e.posicoes.length > 1 ? e.posicoes[0].rotulo : null;
  const tendencia = e.tendencia ? textoDaTendencia(e.tendencia, unidade)
    : e.registros.length > 1 ? 'Sem comparação' : posicao ? 'Primeiro nesta posição' : 'Primeiro registro';
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: aberto }} aria-expanded={aberto} onPress={aoTocar}
      accessibilityLabel={`${e.nome}, ${e.grupo}. ${posicao ? `${posicao}. ` : ''}${melhor}. ${e.tendencia ? tendenciaFalada(e.tendencia, unidade) : tendencia}`}
      style={(s) => [estilos.lugar, estilos.item, { borderColor: aberto ? cores.bordaCampo : cores.divisor, backgroundColor: aberto ? cores.superficie3 : sobre(s) ? cores.sobre : cores.superficie2 }]}>
      <View style={estilos.topoDoItem}>
        <View style={estilos.nomes}>
          <Texto numberOfLines={2} style={estilos.nome}>{e.nome}</Texto>
          <Texto variante="pequeno" numberOfLines={1}>{e.grupo}</Texto>
          {posicao ? <Texto variante="pequeno" numberOfLines={2}>{posicao}</Texto> : null}
        </View>
        <MiniGrafico registros={e.registros} />
      </View>
      <View style={estilos.base}>
        <Texto numerico style={estilos.nome}>{melhor}</Texto>
        <Texto numerico variante="pequeno" cor={e.tendencia && e.tendencia.direcao !== 'ESTAVEL' ? cores.texto : undefined}>{tendencia}</Texto>
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  corpo: { gap: espaco(2) },
  lista: { gap: VAO },
  linha: { flexDirection: 'row', alignItems: 'stretch', gap: VAO },
  lugar: { flex: 1, minWidth: 0 },
  item: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: espaco(1), minHeight: ALVO_TOQUE, justifyContent: 'space-between' },
  topoDoItem: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(1) },
  nomes: { flexShrink: 1, gap: 2 },
  nome: { fontFamily: fontes.semi },
  base: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: espaco(1) },
});
