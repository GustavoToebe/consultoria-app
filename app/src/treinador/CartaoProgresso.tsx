import { CalendarDays, ChevronDown, ChevronUp, ListChecks } from 'lucide-react-native';
import { useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ErroApi } from '../api/cliente';
import { execucoesDoAluno, historicoAluno, listarExercicios, notasDeExercicioDoAlunoParaTreinador, placasDoAlunoParaTreinador } from '../api/rotas';
import type { PlacasDoExercicio } from '../api/tipos';
import { hojeEmBrasilia } from '../dominio/financeiro';
import { somarDias } from '../dominio/formatos';
import { PERIODO_DO_PROGRESSO, rotuloDosExerciciosDoProgresso } from '../dominio/historicoDoAluno';
import { chipsDoGrupo } from '../dominio/filtrosDosCartoes';
import { agruparPorGrupo } from '../dominio/progresso';
import { cargasPorDivisao, opcoesDeProgresso, periodoMisturaVersoes, TEXTO_PERIODO_MISTURA_VERSOES, textoDoHistoricoVazio, totalDeRegistros } from '../dominio/relatorio';
import { LIMITE_PROGRESSO } from '../dominio/selecaoMultipla';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL } from '../tema/tokens';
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
import { useSessao } from '../sessao/SessaoProvider';
import { seriesDeTrabalhoPorData } from './placasNaFicha';
import { ProgressoDoExercicio } from './ProgressoDoExercicio';
import { normalizar } from './treino/FolhaBiblioteca';
import { useCarregarDaFicha } from './cacheDaFicha';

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
/** `esticar`: o último de uma pilha da Evolução da ficha cresce até a base da mais alta (09/12). */
export function CartaoProgresso({ alunoId, esticar }: { alunoId?: string; esticar?: boolean }) {
  const { avisar } = useAviso();
  const { preferencias, escolherPreferencia } = useTema();
  const [larguraDoCartao, setLarguraDoCartao] = useState(0);
  const duasColunas = larguraDoCartao >= LARGURA_DUAS_COLUNAS;
  const aoMedir = (e: LayoutChangeEvent) => setLarguraDoCartao(e.nativeEvent.layout.width);
  const hoje = hojeEmBrasilia();
  const de = somarDias(hoje, -DIAS_DA_LISTA);
  const { dados: dias, erro, recarregar } = useCarregarDaFicha(`exec-progresso:${alunoId ?? 'eu'}:${de}:${hoje}`, () =>
    alunoId ? execucoesDoAluno(alunoId, de, hoje) : historicoAluno(de, hoje), alunoId !== undefined);
  // Marcadores de nota (D5), só para o treinador: uma busca para o cartão inteiro. Falhar não mexe no gráfico nem na tabela.
  // shortcut: notas só do último ano (o limite da rota), como a lista de exercícios; ponto mais antigo fica sem marcador.
  const notas = useCarregarDaFicha(alunoId ? `notas-progresso:${alunoId}:${de}:${hoje}` : null, () => notasDeExercicioDoAlunoParaTreinador(alunoId!, de, hoje));
  // Placas por exercício (D6), só para o treinador: uma busca para o cartão; falhar só esconde a linha do peso da placa.
  const placas = useCarregarDaFicha(alunoId ? `placas:${alunoId}` : null, () => placasDoAlunoParaTreinador(alunoId!));
  // A modalidade de cada exercício (D20: a escolha de placas só vale em máquina) vem da biblioteca, na mesma busca do editor.
  // Sem `BIBLIOTECA_LER` nem pede: a modalidade fica desconhecida e a ficha mostra como antes.
  const { pode } = useSessao();
  const biblioteca = useCarregar(alunoId && pode('BIBLIOTECA_LER') ? 'biblioteca-exercicios' : null, () => listarExercicios());
  const mudarPlacas = (p: PlacasDoExercicio) =>
    placas.definir([...(placas.dados ?? []).filter((x) => x.exercicioId !== p.exercicioId), p], `placas:${alunoId}`);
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
  // Nasce fechado, como todo cartão recolhível (regra de 18/11).
  const [aberto, setAberto] = useState(false);
  if (!dias) {
    return (
      <Cartao style={esticar ? estilos.esticar : undefined} cabecalho={<CabecalhoDoProgresso comCorpo />}>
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
      <Cartao style={esticar ? estilos.esticar : undefined} cabecalho={<CabecalhoDoProgresso
        descricao={textoDoHistoricoVazio({ temRegistros: totalDeRegistros(cargasPorDivisao(dias)) > 0, graficosLigados: preferencias.graficos, papel, semProgresso: true }) ?? undefined} />}>
        {null}
      </Cartao>
    );
  }
  const opcoesDoGrupo = [{ valor: TODOS, rotulo: 'Todos' }, ...grupos.map((g) => ({ valor: g, rotulo: g }))];
  const avisoDosGraficos = textoDoHistoricoVazio({ temRegistros: true, graficosLigados: preferencias.graficos, papel });

  const bloco = (o: (typeof mostrados)[number]) => (
    <ProgressoDoExercicio key={o.valor} alunoId={alunoId} exercicioId={o.valor} nome={o.rotulo} grupo={o.grupo} aoTirar={() => tirar(o.valor)}
      notas={notas.dados?.notas}
      seriesPorData={alunoId ? seriesDeTrabalhoPorData(dias, o.valor) : undefined}
      placas={placas.dados?.find((p) => p.exercicioId === o.valor)} aoMudarPlacas={mudarPlacas}
      modalidade={biblioteca.dados?.find((x) => x.id === o.valor)?.modalidade} />
  );
  return (
    <>
    <View onLayout={aoMedir} style={esticar ? estilos.esticar : undefined}>
    <Cartao style={esticar ? estilos.esticar : undefined} cabecalho={<CabecalhoDoProgresso aberto={aberto} aoAlternar={() => setAberto((v) => !v)} comCorpo={aberto}
      descricao={aberto ? 'Histórico completo de cada exercício, somando todas as pastas.' : undefined}
      exercicios={{ rotulo: rotuloDosExerciciosDoProgresso(mostrados.length), aoTocar: () => setEscolhendo(true) }} />}>
      {aberto ? <>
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
      </> : null}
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

/**
 * Faixa do cartão (o mesmo desenho da faixa do `Cartao`: `superficie`, filete `divisor` embaixo quando há corpo) com três
 * linhas: o título, que com `aoAlternar` é um botão da largura toda (44 px, chevron no fim, `aria-expanded`); os filtros,
 * cada um com o rótulo escrito ("Período: 12 meses", "Exercícios: 1 escolhido"), lado a lado quando cabem e empilhados
 * quando não; e a descrição. Os filtros ficam à vista também com o cartão fechado. Local porque o `Cartao` não tem uma
 * linha de filtros abaixo do título nem o título recolhível na largura toda (sugestão para o design system no relatório).
 */
function CabecalhoDoProgresso({ aberto = false, aoAlternar, comCorpo = false, descricao, exercicios }: {
  aberto?: boolean;
  aoAlternar?: () => void;
  comCorpo?: boolean;
  descricao?: string;
  exercicios?: { rotulo: string; aoTocar: () => void };
}) {
  const { cores, bordas } = useTema();
  const recuo = espaco(useWindowDimensions().width >= LARGURA_MENU_LATERAL ? 2.5 : 2);
  const Seta = aberto ? ChevronUp : ChevronDown;
  const titulo = 'Progresso por exercício';
  const textoDoTitulo = <Texto variante="bloco" nivel={2} style={estilos.titulo}>{titulo}</Texto>;
  return (
    <View style={[estilos.faixa, { backgroundColor: cores.superficie, paddingHorizontal: recuo },
      comCorpo ? { borderBottomColor: cores.divisor, borderBottomWidth: bordas.bloco } : null]}>
      {aoAlternar ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${titulo}, ${aberto ? 'expandido' : 'recolhido'}`}
          accessibilityState={{ expanded: aberto }}
          aria-expanded={aberto}
          onPress={aoAlternar}
          style={({ pressed }) => [estilos.linhaDoTitulo, { opacity: pressed ? 0.7 : 1 }]}>
          {textoDoTitulo}
          <Seta size={18} color={cores.textoSuave} />
        </Pressable>
      ) : <View style={estilos.linhaDoTitulo}>{textoDoTitulo}</View>}
      <View style={estilos.filtros}>
        <View style={[estilos.periodo, { borderColor: cores.bordaCampo, backgroundColor: cores.superficie }]} accessibilityLabel={`Período: ${PERIODO_DO_PROGRESSO}`}>
          <CalendarDays size={14} color={cores.texto} />
          <Texto numerico variante="pequeno" cor={cores.texto} numberOfLines={1} style={estilos.textoDoPeriodo}>Período: {PERIODO_DO_PROGRESSO}</Texto>
        </View>
        {exercicios ? <Botao rotulo={exercicios.rotulo} tipo="secundario" tamanho="pequeno" Icone={ListChecks} aoTocar={exercicios.aoTocar} style={estilos.semEncolher} /> : null}
      </View>
      {descricao ? <Texto variante="suave">{descricao}</Texto> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  coluna: { flex: 1, gap: espaco(3) },
  faixa: { paddingVertical: espaco(1.5), gap: espaco(0.5) },
  linhaDoTitulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), minHeight: ALVO_TOQUE },
  titulo: { flexShrink: 1 },
  filtros: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: 0 },
  periodo: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), borderWidth: 1, borderRadius: 999, paddingVertical: 3, paddingHorizontal: espaco(1.25) },
  textoDoPeriodo: { fontFamily: fontes.semi },
  semEncolher: { flexShrink: 0 },
});
