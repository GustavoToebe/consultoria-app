import { BotaoProximoDoExercicio, TituloDoExercicio } from '../../aluno/TituloDoExercicio';
import { ArrowLeft, ArrowRight, Eye, FileDown, List, Play } from 'lucide-react-native';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';

import { CabecalhoDoGrupo } from '../../aluno/CabecalhoDoGrupo';
import { CartaoAguaDoDia } from '../../aluno/CartaoAguaDoDia';
import { SeletorDoDia, useDiaDaDieta } from '../../aluno/dieta/DiaDaDieta';
import { ConcluirTreino } from '../../aluno/ConcluirTreino';
import { DescansoManual } from '../../aluno/DescansoManual';
import { DietaDoAluno } from '../../aluno/DietaDoAluno';
import { ExercicioAluno } from '../../aluno/ExercicioAluno';
import { ExerciciosDoDia } from '../../aluno/ExerciciosDoDia';
import { HistoricoDoExercicio } from '../../aluno/HistoricoDoExercicio';
import { LinhaDaDivisao } from '../../aluno/LinhaDaDivisao';
import { CorpoDaListaDeCompras } from '../../aluno/ListaDeComprasDoAluno';
import { useListaNaMemoria } from '../../aluno/useListaDoAparelho';
import { OrientacoesDoTreinador } from '../../aluno/OrientacoesDoTreinador';
import { ResumoAoVivo } from '../../aluno/ResumoAoVivo';
import { SecaoDoInicio } from '../../aluno/SecaoDoInicio';
import { ehExercicioDeCardio } from '../../aluno/serieDoAluno';
import { TopoDoExercicio } from '../../aluno/TopoDoExercicio';
import { BotaoDoTreinoDoDia, CardioEObservacao, CartaoDoDia, EquipamentosDoDia, NOTA_DO_SALVAMENTO, OutrasDatas } from '../../aluno/treino/PecasDoDia';
import { useHojeIso } from '../../aluno/useDiaDeHoje';
import type { ConteudoDieta, ConteudoTreino, Sessao , PlacasDoExercicio } from '../../api/tipos';
import { acaoPrincipalDaDivisao } from '../../dominio/acaoDaDivisao';
import { posicaoNoGrupo } from '../../dominio/combinacoes';
import { contagemDeSeries } from '../../dominio/conclusaoDoTreino';
import { contagem } from '../../dominio/contagens';
import { equipamentosDoDia } from '../../dominio/equipamentosDoDia';
import { dataCurta, diaDaSemana } from '../../dominio/formatos';
import { ehDeHoje, letraDaDivisao } from '../../dominio/inicioDoAluno';
import { alimentosDaDieta } from '../../dominio/listaDeCompras';
import { configDoTreino } from '../../dominio/metodologia';
import { dietaDaPrevia, planoDaRefeicao, treinoDaPrevia, type PlanoNoEditor } from '../../dominio/previaDoAluno';
import { datasDoCartao } from '../../dominio/datasDaDivisao';
import { contagemDoExercicio, nomeComDia, sessoesDaSemana } from '../../dominio/semana';
import { daSemana, quantasSemanas, rotuloDaSemana, semanaSugerida } from '../../dominio/semanasDoTreino';
import { progressoDosExercicios, topoDoExercicio } from '../../dominio/telaDoExercicio';
import { tituloDoPlano } from '../../dominio/tituloDoPlano';
import { vezNoGrupo } from '../../dominio/vezNoGrupo';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, LARGURA_EDITOR, LARGURA_MENU_LATERAL, RAIO } from '../../tema/tokens';
import { ComAlergenosDoAluno } from '../dieta/ComAlergenosDoAluno';
import { Abas } from '../../ui/Abas';
import { AjudaDoCabecalho } from '../../ui/AjudaDoCabecalho';
import { ProvedorDoFundoDaArea } from '../../ui/fundoDaArea';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { MOTIVO_NA_PREVIA, ProvedorDaPrevia } from '../../ui/emPrevia';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Grade } from '../../ui/Grade';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { NoPlano } from '../../ui/NoPlano';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Texto } from '../../ui/Texto';
import { ContextoDaUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { AreaDaTelaContexto } from '../../ui/useAreaDaTela';
import { useCarregar } from '../../ui/useCarregar';
import { useCarregarDaSessao } from '../../ui/cacheDaSessao';
import { useMovimentoReduzido } from '../../ui/useMovimentoReduzido';
import { buscarFatores } from '../dieta/buscarFatores';
import { CHAVE_DOS_EXERCICIOS } from './cacheDosPlanos';
import { consultoria, linkDoVideoDoExercicio, listarExercicios, placasDoAlunoParaTreinador } from '../../api/rotas';
import type { ConteudoMobilidade } from '../../dominio/mobilidade';
import { MobilidadeComoOAluno } from '../mobilidade/PreviaDaMobilidade';


/** Texto exato da D4 do plano `ver-como-aluno`. */
export const TEXTO_DA_PREVIA = 'Prévia: é assim que o aluno vê. Nada é registrado aqui.';
/** D5: no PC a prévia tem a largura de um celular grande, para parecer a tela do aluno. */
const LARGURA_DO_CELULAR = 420;
/** Sem o pacote do aluno a prévia não sabe o arredondamento da consultoria: o mesmo padrão do `useSessaoDoDia` sem pacote. */
const BASE_SEM_PACOTE = { arredondamentoKg: 0.5, tipoTrabalho: 'WS' };
const SEM_EFEITO = () => undefined;
const NADA_FEITO = () => false;
const NADA_REGISTRADO = () => null;
const SEM_REGISTRO = () => undefined;
/** As descrições do ⓘ das telas do aluno (`app/aluno/treino.tsx` e `dieta.tsx`). */
const SOBRE_O_TREINO = 'As divisões da semana, do jeito que o treinador montou.';
const SOBRE_A_DIETA = 'A dieta que o seu treinador publicou, só para consulta.';

/**
 * O que a folha mostra. No treino, `abrirEm` é onde ela abre (e até onde o "Voltar" sobe): `semana` (o padrão: o plano do
 * aluno e a Semana de treino do Planejamento), `dia` (o Dia de treino: a sessão) ou `exercicio` (a Receita de séries, pelo
 * `planoDaReceitaDeSeries`). A dieta (plano do aluno e, depois, o modelo) abre sempre na aba Dieta; `refeicao` (o modelo de
 * uma refeição) mostra só as refeições dele nessa aba (`planoDaRefeicao`).
 */
export type PreviaDoPlano =
  | { tipo: 'treino'; estado: PlanoNoEditor<ConteudoTreino>; abrirEm?: 'semana' | 'dia' | 'exercicio' }
  | { tipo: 'dieta'; estado: PlanoNoEditor<ConteudoDieta>; refeicao?: boolean }
  | { tipo: 'mobilidade'; conteudo: ConteudoMobilidade };

/**
 * O botão "Ver como o aluno" (C34) e a folha, a mesma peça na barra do plano do aluno e no cabeçalho dos modelos (D7 de
 * 01/12): ícone de olho no celular, botão fantasma no PC. `previa` tira a cópia do que está na tela na hora do toque (salvo
 * ou não). Só leitura: fica fora do `escritaLiberada` e de permissão de escrita, como o PDF.
 */
export function BotaoVerComoAluno({ previa }: { previa: () => PreviaDoPlano }) {
  const { width } = useWindowDimensions();
  const [aberta, setAberta] = useState<PreviaDoPlano | null>(null);
  const abrir = () => setAberta(previa());
  return (
    <>
      {width < LARGURA_MENU_LATERAL
        ? <IconeBotao Icone={Eye} rotulo="Ver como o aluno" aoTocar={abrir} />
        : <Botao rotulo="Ver como o aluno" tipo="fantasma" Icone={Eye} aoTocar={abrir} />}
      {aberta ? <FolhaVerComoAluno previa={aberta} aoFechar={() => setAberta(null)} /> : null}
    </>
  );
}

/**
 * "Ver como o aluno" (C34; igual ao celular desde o lote 5A, 14/12, `docs/planos/ver-como-aluno-14-12.md`): o que está no
 * editor, salvo ou não, nas mesmas peças, ordem e textos das telas do aluno no celular (Treino, o dia, o exercício e Dieta),
 * só para ler. Não monta o `AlunoProvider` (ele grava pacote e fila no aparelho em nome de quem está logado) e nada aqui
 * grava: dentro de `ProvedorDaPrevia` as peças que registram (✓, Concluir, Descanso, copos de água, PDF) ficam
 * desabilitadas com o motivo, e o que depende do histórico do aluno mostra o estado de quem ainda não treinou. Os botões
 * que só andam entre as telas (Começar treino, Próximo, Anterior, Lista do dia, Outras datas, semanas, Lista de compras)
 * andam dentro da prévia, sem rota; a lista de compras guarda período, opções e marcações só na memória (15/12). As únicas chamadas são de leitura: os fatores da dieta e, no
 * treino, as placas do aluno e o padrão da consultoria. A folha é a tela inteira no celular e uma
 * "tela" de celular no PC, e a área é a `compacta` mesmo no PC, para as peças do aluno escolherem o desenho do celular.
 */
export function FolhaVerComoAluno({ previa, aoFechar }: { previa: PreviaDoPlano; aoFechar: () => void }) {
  // "Agora" da versão simulada: fixo enquanto a folha está aberta.
  const [agora] = useState(() => new Date());
  if (previa.tipo === 'mobilidade') {
    return (
      <FolhaDaPrevia aoFechar={aoFechar}>
        <Entrada chave="mobilidade">
          <TituloDaTela titulo="Mobilidade" />
          <MobilidadeComoOAluno conteudo={previa.conteudo} />
        </Entrada>
      </FolhaDaPrevia>
    );
  }
  return previa.tipo === 'treino'
    ? <ComPlacasDoAluno alunoId={previa.estado.plano.alunoId ?? null}><ComPadraoDoAquecimento><PreviaDoTreino estado={previa.estado} abrirEm={previa.abrirEm ?? 'semana'} agora={agora} aoFechar={aoFechar} /></ComPadraoDoAquecimento></ComPlacasDoAluno>
    : <PreviaDaDieta estado={previa.refeicao ? planoDaRefeicao(previa.estado) : previa.estado} refeicao={previa.refeicao ?? false} agora={agora} aoFechar={aoFechar} />;
}

/** Exercício → escolha kg ⇄ placas do aluno dono do plano (vazio no modelo ou sem permissão: tudo em kg). */
const PlacasDaPrevia = createContext<ReadonlyMap<string, PlacasDoExercicio>>(new Map());

/**
 * Lê (só GET, `REGISTRO_LER`) o que o aluno escolheu, para a prévia mostrar o exercício em placas como ele o vê. Falha ou sem
 * permissão: segue em kg, sem aviso (a prévia nunca grava nada).
 */
function ComPlacasDoAluno({ alunoId, children }: { alunoId: string | null; children: ReactNode }) {
  const { dados } = useCarregar(alunoId ? `previa-placas:${alunoId}` : null, () => placasDoAlunoParaTreinador(alunoId!));
  const mapa = useMemo(() => new Map((dados ?? []).map((p) => [p.exercicioId, p])), [dados]);
  return <PlacasDaPrevia.Provider value={mapa}>{children}</PlacasDaPrevia.Provider>;
}

/** "Anotar aquecimento e feeder" como a consultoria deixou: a escolha do aluno só existe no aparelho dele. */
const AquecimentoNaPrevia = createContext(false);

/** Só leitura, como as placas: enquanto carrega ou se falhar, vale desligado, o padrão de quem nunca mexeu. */
function ComPadraoDoAquecimento({ children }: { children: ReactNode }) {
  const { dados } = useCarregar('previa-aquecimento', () => consultoria());
  return <AquecimentoNaPrevia.Provider value={dados?.alunosAnotamAquecimento === true}>{children}</AquecimentoNaPrevia.Provider>;
}

/** A folha com a faixa da D4, a unidade em kg (D17), o modo prévia e a área de celular. `rodape`: a barra fixa da tela. */
function FolhaDaPrevia({ aoFechar, rodape, children }: { aoFechar: () => void; rodape?: ReactNode; children: ReactNode }) {
  return (
    <Folha visivel titulo="Ver como o aluno" largura={LARGURA_EDITOR} telaCheiaNoCelular aoFechar={aoFechar} faixa={<Alerta tom="atencao" texto={TEXTO_DA_PREVIA} />}
      rodape={rodape ? <View style={estilos.rodape}>{rodape}</View> : undefined}>
      {/* Decisão 17 (Gustavo, 04/11): a unidade do aluno fica no aparelho dele, então a prévia mostra em kg, que é como o plano é guardado. */}
      <ContextoDaUnidadeDeCarga.Provider value="kg">
        <ProvedorDaPrevia value>
          <AreaDaTelaContexto.Provider value={AREA_DO_CELULAR}>
            <TelaDoCelular>{children}</TelaDoCelular>
          </AreaDaTelaContexto.Provider>
        </ProvedorDaPrevia>
      </ContextoDaUnidadeDeCarga.Provider>
    </Folha>
  );
}

const AREA_DO_CELULAR = { faixa: 'compacta', largura: LARGURA_DO_CELULAR, faixaMedida: 'compacta' } as const;

/** No PC, uma "tela" de celular no meio da folha, com o fundo do app do aluno; no celular, a folha já tem essa largura. */
function TelaDoCelular({ children }: { children: ReactNode }) {
  const { cores, bordas } = useTema();
  const { width } = useWindowDimensions();
  const largo = width >= LARGURA_MENU_LATERAL;
  return (
    <View
      testID="previa-do-aluno"
      style={[estilos.tela, largo && [estilos.moldura, { backgroundColor: cores.fundo, borderColor: cores.borda, borderWidth: bordas.bloco }]]}>
      {/* A área do aluno é o `fundo` (no PC a folha herda o `painel` da navegação): o topo do exercício pinta com ele. */}
      <ProvedorDoFundoDaArea value={cores.fundo}>{children}</ProvedorDoFundoDaArea>
    </View>
  );
}

/**
 * O cabeçalho das telas do aluno (`ui/Cabecalho`): a seta, o título grande e o ⓘ com a descrição. Sem rota: a seta só volta
 * dentro da prévia e o ⓘ não tem "Saiba mais" (a Ajuda do treinador não é a do aluno). Nível 2: o h1 é o do editor.
 */
function TituloDaTela({ titulo, descricao, subtitulo, aoVoltar }: {
  titulo: string; descricao?: string; subtitulo?: string; aoVoltar?: () => void;
}) {
  // Na web toda `View` empilha à parte: com o balão do ⓘ aberto, cada caixa até a pilha da tela sobe por cima do que vem
  // depois (as abas das semanas, "Divisões da semana", o cartão "Água de hoje"), como no `ui/Cabecalho`.
  const [balaoAberto, setBalaoAberto] = useState(false);
  const porCima = balaoAberto ? estilos.porCima : null;
  return (
    <View style={[estilos.cabecalho, porCima]}>
      {aoVoltar ? <View style={estilos.seta}><IconeBotao Icone={ArrowLeft} rotulo="Voltar" moldura aoTocar={aoVoltar} /></View> : null}
      <View style={[estilos.textosDoCabecalho, porCima]}>
        <View style={[estilos.linhaDoTitulo, porCima]}>
          <Texto variante="titulo" nivel={2} style={estilos.encolhe}>{titulo}</Texto>
          {descricao ? <AjudaDoCabecalho texto={descricao} artigo={null} aoMudar={setBalaoAberto} /> : null}
        </View>
        {subtitulo ? <Texto variante="suave">{subtitulo}</Texto> : null}
      </View>
    </View>
  );
}

/**
 * Troca de "tela" sem segurar nada: um fade curto, nenhum com o movimento reduzido. A folha não remonta entre as "telas",
 * então a rolagem dela (a de dentro, não a do editor) volta ao início a cada troca, como numa rota nova do aluno.
 */
function Entrada({ chave, children }: { chave: string; children: ReactNode }) {
  const reduzido = useMovimentoReduzido();
  const { rolarAoInicio } = useRolagem();
  useEffect(() => { rolarAoInicio(); }, [chave, rolarAoInicio]);
  return (
    <Animated.View key={chave} style={estilos.pilha} entering={reduzido ? undefined : FadeIn.duration(160).reduceMotion(ReduceMotion.System)}>
      {children}
    </Animated.View>
  );
}

/**
 * O caminho do aluno: a aba Treino (divisões da semana) → o dia (`app/aluno/sessao/[uid]`) → o exercício (`.../[exercicio]`).
 * A navegação é estado local da folha; sem `href`, para nenhuma rota do aluno abrir com a sessão do treinador. O Dia de
 * treino abre na sessão e a Receita de séries no exercício (`abrirEm`), sem "Voltar" acima de onde abriu.
 */
function PreviaDoTreino({ estado, abrirEm, agora, aoFechar }: { estado: PlanoNoEditor<ConteudoTreino>; abrirEm: 'semana' | 'dia' | 'exercicio'; agora: Date; aoFechar: () => void }) {
  const hoje = useHojeIso();
  const { retornoHabilitado } = useSessao();
  const noCelular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const treino = treinoDaPrevia(estado, agora);
  // Treino por semanas: abre na semana que o aluno veria hoje (a sugerida pela data do início) e troca pelas abas, como ele.
  const quantas = quantasSemanas(treino.conteudo);
  const sugerida = semanaSugerida(quantas, treino.inicio, hoje);
  const [semana, setSemana] = useState(sugerida);
  const conteudo = daSemana(treino.conteudo, semana);
  const divisoes = sessoesDaSemana(conteudo);
  const primeira = divisoes[0];
  const [lugar, setLugar] = useState<{ sessao: string | null; exercicio: string | null; data: string | null }>(() => ({
    sessao: abrirEm === 'semana' ? null : primeira?.uid ?? null,
    exercicio: abrirEm === 'exercicio' ? primeira?.exercicios[0]?.uid ?? null : null,
    data: null,
  }));
  const config = configDoTreino(conteudo, BASE_SEM_PACOTE);
  const metodologia = config.metodologia;
  const sessao = divisoes.find((s) => s.uid === lugar.sessao) ?? null;
  const data = sessao ? lugar.data ?? hoje : hoje;
  const posicao = sessao && lugar.exercicio ? sessao.exercicios.findIndex((e) => e.uid === lugar.exercicio) : -1;
  const exercicio = sessao && posicao >= 0 ? sessao.exercicios[posicao] : null;
  const ir = (sessaoNova: string | null, exercicioNovo: string | null, dataNova: string | null = sessaoNova === lugar.sessao ? lugar.data : null) => {
    setLugar({ sessao: sessaoNova, exercicio: exercicioNovo, data: dataNova });
  };

  if (sessao && exercicio) {
    const daReceita = abrirEm === 'exercicio';
    if (daReceita) {
      return (
        <FolhaDaPrevia aoFechar={aoFechar}>
          <Entrada chave="receita">
            <TituloDaTela titulo={exercicio.nome || 'Exercício'} descricao="As séries desta receita num exercício, como o aluno as vê." />
            {exercicio.series.length
              ? <ExercicioDaPrevia sessao={sessao} posicao={posicao} data={data} versaoId={treino.versaoId} config={config} />
              : <Vazio titulo="Sem séries" texto="O aluno ainda não veria nenhuma série: adicione uma no editor." />}
          </Entrada>
        </FolhaDaPrevia>
      );
    }
    // O de `app/aluno/sessao/[uid]/[exercicio]`: a vez no grupo e o seguinte, o anterior e o fim, sem nada feito.
    const noGrupo = posicaoNoGrupo(sessao, posicao, metodologia);
    const vez = vezNoGrupo(noGrupo, (x) => x.series.length > 0);
    const depoisDoGrupo = sessao.exercicios[noGrupo ? noGrupo.grupo.inicio + noGrupo.tamanho : posicao + 1];
    const proximo = vez ?? depoisDoGrupo;
    const anterior = posicao > 0 ? sessao.exercicios[posicao - 1] : undefined;
    const { total } = contagemDeSeries(sessao, NADA_FEITO, metodologia);
    const resumoDoDia = `0 de ${total} ${total === 1 ? 'série feita' : 'séries feitas'} neste treino.`;
    const topo = topoDoExercicio(sessao, posicao);
    const listaDoDia = () => ir(sessao.uid, null);
    const conclusao = { versaoId: treino.versaoId, sessao, data, hoje, metodologia, feita: NADA_FEITO };
    return (
      <FolhaDaPrevia aoFechar={aoFechar} rodape={proximo ? (
        <BotaoProximoDoExercicio nome={proximo.nome} rotulo="Próximo" aoTocar={() => ir(sessao.uid, proximo.uid)} />
      ) : undefined}>
        <Entrada chave={`exercicio-${exercicio.uid}`}>
          {/* Encosta nas bordas da folha (no PC, nas laterais da moldura do celular), como o topo fixo do aluno nas da tela. */}
          <View style={[estilos.topoNaBorda, noCelular && estilos.topoNoAlto]}>
            <TopoDoExercicio titulo={topo.titulo} posicao={topo.posicao} aoVoltar={listaDoDia} progresso={progressoDosExercicios(sessao, NADA_FEITO, metodologia)}
              atual={posicao} versaoId={treino.versaoId} sessao={sessao} data={data} hoje={hoje} registroDe={SEM_REGISTRO} />
          </View>
          <View style={estilos.nome}>
            <TituloDoExercicio nome={exercicio.nome} nivel={2} />
            {data !== hoje ? <Texto numerico variante="suave">Registro de {dataCurta(data)}</Texto> : null}
          </View>
          {noGrupo ? (
            <Cartao>
              <View style={estilos.linhaGrupo}>
                <View style={estilos.textosDoGrupo}>
                  <CabecalhoDoGrupo bloco={noGrupo.grupo} metodologia={metodologia} />
                  <Texto numerico style={estilos.faixaDoGrupo}>Exercício {noGrupo.posicao} de {noGrupo.tamanho}</Texto>
                  <Texto numerico variante="suave">{vez ? `Depois: ${vez.nome || 'próximo do grupo'}` : 'Grupo feito.'}</Texto>
                </View>
                {vez ? <Botao rotulo="Ir" rotuloAcessivel={`Ir para ${vez.nome || 'o próximo do grupo'}`} tipo="secundario" Icone={ArrowRight} aoTocar={() => ir(sessao.uid, vez.uid)} /> : null}
              </View>
            </Cartao>
          ) : null}
          <ExercicioDaPrevia sessao={sessao} posicao={posicao} data={data} versaoId={treino.versaoId} config={config} />
          <View style={estilos.fim}>
            {!proximo ? (
              <>
                <Texto numerico variante="suave">{resumoDoDia}</Texto>
                {retornoHabilitado
                  ? <ConcluirTreino {...conclusao} tipo="primario" cheio avisarDataFutura comFilaDeMidia />
                  : <Botao rotulo="Voltar à lista do dia" Icone={List} tipo="secundario" cheio aoTocar={listaDoDia} />}
              </>
            ) : null}
            <LinhaDeAcoes alinhar="entre">
              {anterior ? <Botao rotulo="Anterior" rotuloAcessivel={`Anterior: ${anterior.nome}`} Icone={ArrowLeft} tipo="secundario" aoTocar={() => ir(sessao.uid, anterior.uid)} /> : <View />}
              {proximo || retornoHabilitado ? <Botao rotulo="Lista do dia" Icone={List} tipo="secundario" aoTocar={listaDoDia} /> : null}
            </LinhaDeAcoes>
          </View>
          <Texto variante="suave">{NOTA_DO_SALVAMENTO}</Texto>
        </Entrada>
      </FolhaDaPrevia>
    );
  }

  if (sessao) {
    // O de `app/aluno/sessao/[uid]` no celular: o cabeçalho com a seta, o cartão do dia, o começar, as outras datas e a lista.
    const { total } = contagemDeSeries(sessao, NADA_FEITO, metodologia);
    const pendente = sessao.exercicios.find((e) => e.series.length > 0);
    const acao = acaoPrincipalDaDivisao({ data, hoje, concluida: false, comecado: false, temPendente: !!pendente });
    const datas = datasDoCartao(sessao, treino.inicio, treino.fim, hoje, []);
    const conclusao = { versaoId: treino.versaoId, sessao, data, hoje, metodologia, feita: NADA_FEITO };
    return (
      <FolhaDaPrevia aoFechar={aoFechar}>
        <Entrada chave={`sessao-${sessao.uid}`}>
          <View style={estilos.topoDoDia}>
            <TituloDaTela titulo={nomeComDia(sessao) || 'Treino do dia'} subtitulo={contagem(sessao.exercicios.length, 'exercício programado', 'exercícios programados')}
              aoVoltar={abrirEm === 'semana' ? () => ir(null, null) : undefined} />
            <ResumoAoVivo versaoId={treino.versaoId} sessao={sessao} data={data} hoje={hoje} registroDe={SEM_REGISTRO} />
          </View>
          <CartaoDoDia data={data} hoje={hoje} feitas={0} total={total} recordesNoDia={0} largo={false} conclusao={conclusao} verResumo={false}
            exerciciosFeitos={0} exercicios={sessao.exercicios.length}
            acao={acao.principal && pendente ? <BotaoDoTreinoDoDia rotulo="Começar treino" Icone={Play} aoTocar={() => ir(sessao.uid, pendente.uid, data)} /> : null} />
          <EquipamentosDoDia equipamentos={equipamentosDoDia(sessao)} data={data} hoje={hoje} />
          {sessao.exercicios.length ? <OutrasDatas sessao={sessao} datas={datas} hoje={hoje} atual={data} situacaoEm={NADA_REGISTRADO} aoAbrir={(d) => ir(sessao.uid, null, d)} /> : null}
          <CardioEObservacao sessao={sessao} />
          {sessao.exercicios.length ? (
            <>
              <ExerciciosDoDia
                sessao={sessao}
                metodologia={metodologia}
                tipoTrabalho={config.tipoTrabalho}
                contagemDe={(e) => contagemDoExercicio(e, NADA_FEITO, metodologia)}
                cargaDoDia={() => null}
                ultimaCarga={() => null}
                aoAbrir={(e) => ir(sessao.uid, e.uid, data)}
                animar={false}
              />
              <ConcluirTreino {...conclusao} tipo={pendente ? 'secundario' : 'primario'} cheio />
              <Texto variante="suave">{NOTA_DO_SALVAMENTO}</Texto>
            </>
          ) : <Vazio titulo="Sem exercícios" texto="O aluno ainda não veria nenhum exercício: adicione um no editor." />}
        </Entrada>
      </FolhaDaPrevia>
    );
  }

  // O de `app/aluno/treino` no celular: o título com o ⓘ (sem o título do plano, 25/11), as semanas, as divisões, as
  // orientações e o PDF. O seletor de planos não aparece: com um plano só, o aluno também não o vê.
  return (
    <FolhaDaPrevia aoFechar={aoFechar}>
      <Entrada chave="divisoes">
        <TituloDaTela titulo="Treino" descricao={SOBRE_O_TREINO} />
        {quantas > 1 ? (
          <Abas abas={Array.from({ length: quantas }, (_, i) => ({ valor: String(i + 1), rotulo: rotuloDaSemana(i), ...(i === sugerida ? { detalhe: 'Agora' } : {}) }))}
            ativa={String(semana + 1)} aoMudar={(v) => setSemana(Number(v) - 1)} />
        ) : null}
        {divisoes.length ? (
          <SecaoDoInicio titulo="Divisões da semana">
            <Grade>
              {divisoes.map((s) => (
                <LinhaDaDivisao key={s.uid} sessao={s} letra={letraDaDivisao(conteudo, s)} hoje={ehDeHoje(s, diaDaSemana(new Date(`${hoje}T12:00:00`)))}
                  aoAbrir={s.exercicios.length ? () => ir(s.uid, null) : undefined} />
              ))}
            </Grade>
          </SecaoDoInicio>
        ) : (
          <Vazio titulo="Sem divisões" texto="O aluno ainda não veria nenhuma divisão: adicione uma no editor." />
        )}
        <OrientacoesDoTreinador objetivo={conteudo.objetivo} orientacoes={conteudo.orientacoes} />
        <NoPlano funcionalidade="PDF">
          <Botao rotulo="Baixar PDF do treino" tipo="secundario" cheio Icone={FileDown} desabilitado motivo={MOTIVO_NA_PREVIA} aoTocar={SEM_EFEITO} />
        </NoPlano>
      </Entrada>
    </FolhaDaPrevia>
  );
}

/**
 * O exercício como na tela do aluno, sem nada feito nem histórico: `ExercicioAluno previa` (✓ desabilitado, carga só na
 * memória), com o Descanso e o Histórico no lugar (desabilitados pela prévia).
 */
function ExercicioDaPrevia({ sessao, posicao, data, versaoId, config }: {
  sessao: Sessao; posicao: number; data: string; versaoId: string; config: ReturnType<typeof configDoTreino>;
}) {
  const [cargasDoDia, setCargasDoDia] = useState<Record<string, number | null>>({});
  const { retornoHabilitado, pode } = useSessao();
  const e = sessao.exercicios[posicao]!;
  // O vídeo próprio é da biblioteca, não do plano (a mesma lista que o editor já guardou na sessão).
  const biblioteca = useCarregarDaSessao(pode('BIBLIOTECA_LER') ? CHAVE_DOS_EXERCICIOS : null, () => listarExercicios());
  const video = biblioteca.dados?.find((x) => x.id === e.exercicioId)?.videoProprio;
  const escolhaDePlacas = useContext(PlacasDaPrevia).get(e.exercicioId ?? '') ?? null;
  const anotarAquecimento = useContext(AquecimentoNaPrevia);
  const noGrupo = posicaoNoGrupo(sessao, posicao, config.metodologia);
  // O descanso do plano: o do grupo (depois da volta) ou o da série a fazer, como na tela do aluno (na prévia nada está
  // feito, então a série a fazer é a primeira), senão o da primeira série que tiver.
  const descansoDoPlano = noGrupo && !noGrupo.descansoPorSerie
    ? noGrupo.descansoAposSegundos
    : ((e.series[0]?.descansoSegundos || e.series.find((s) => s.descansoSegundos)?.descansoSegundos) ?? null);
  return (
    <ExercicioAluno
      key={e.uid}
      previa
      placasDaPrevia={escolhaDePlacas}
      anotarAquecimento={anotarAquecimento}
      notaNaPrevia={retornoHabilitado}
      acaoDescanso={<DescansoManual sugeridoSegundos={descansoDoPlano} />}
      acaoHistorico={<HistoricoDoExercicio exercicio={e} ultimaVez={null} ultima={null} cardio={ehExercicioDeCardio(e)} />}
      exercicio={e}
      data={data}
      cargaDoDia={cargasDoDia[e.uid] ?? null}
      ultima={null}
      registroDe={SEM_EFEITO}
      config={config}
      aoMudarCargaDoDia={(kg) => setCargasDoDia((atual) => ({ ...atual, [e.uid]: kg }))}
      aoRegistrar={SEM_EFEITO}
      chaveDaExecucao={(serieUid) => `${versaoId}|${serieUid}|${data}`}
      descansoNaSerie={!noGrupo || noGrupo.descansoPorSerie}
      videoProprio={video && e.exercicioId ? { ...video, buscar: () => linkDoVideoDoExercicio(e.exercicioId!) } : null}
    />
  );
}

/**
 * A aba Dieta do aluno (`app/aluno/dieta`) com os fatores e o grupo da biblioteca nos itens (D7), buscados ao abrir, como a
 * lista de compras; a água no topo, como o aluno a vê (o cartão de quem ainda não marcou nada, com os copos desabilitados).
 * `refeicao`: o modelo de uma refeição, numa dieta só com ela (o Total do dia é o dela).
 */
function PreviaDaDieta({ estado, refeicao, agora, aoFechar }: { estado: PlanoNoEditor<ConteudoDieta>; refeicao: boolean; agora: Date; aoFechar: () => void }) {
  const ids = alimentosDaDieta(estado.conteudo);
  // A folha cobre o editor: o conteúdo não muda enquanto ela está aberta, então a chave só serve para buscar uma vez.
  const fatores = useCarregar(ids.length ? `previa-fatores:${ids.join(',')}` : null, () => buscarFatores(ids));
  const prontos = ids.length ? fatores.dados : [];
  // A lista de compras (15/12) é outra "tela" da prévia, como a do aluno (`app/aluno/lista-de-compras`); o estado dela fica
  // aqui, só na memória, para período e opções sobreviverem à volta para a dieta. Nada vai ao aparelho.
  const [naLista, setNaLista] = useState(false);
  const lista = useListaNaMemoria();
  const meta = estado.conteudo.aguaLitros;
  // Como no app do aluno (18/12): o cartão aparece sempre; sem "Água por dia", sem barra.
  const dia = useDiaDaDieta();
  const agua = (noApoio: boolean) => <CartaoAguaDoDia metaLitros={meta ?? null} botoesCheios={noApoio} data={dia.data} />;
  const versao = !fatores.erro && prontos ? dietaDaPrevia(estado, prontos, agora) : null;
  if (versao && naLista) {
    return (
      <FolhaDaPrevia aoFechar={aoFechar}>
        <Entrada chave="lista-de-compras">
          <TituloDaTela titulo="Lista de compras" aoVoltar={() => setNaLista(false)} />
          {/* O `app/aluno/lista-de-compras`: o nome do plano (o publicado tira o "(rascunho)"), depois a lista. */}
          <Texto variante="suave">{tituloDoPlano(versao.titulo, 'dieta', null)}</Texto>
          <CorpoDaListaDeCompras conteudo={versao.conteudo} lista={lista} />
        </Entrada>
      </FolhaDaPrevia>
    );
  }
  return (
    <FolhaDaPrevia aoFechar={aoFechar}>
      <Entrada chave="dieta">
        <TituloDaTela titulo="Dieta" descricao={refeicao ? 'Esta refeição na dieta do aluno; o total do dia conta só ela.' : SOBRE_A_DIETA} />
        {fatores.erro ? <MensagemErro texto={textoDoErro(fatores.erro)} erro={fatores.erro} tentarDeNovo={fatores.recarregar} /> : null}
        {!fatores.erro && !prontos ? <Esqueleto /> : null}
        {versao ? <SeletorDoDia {...dia} /> : null}
        {versao ? (
          <ComAlergenosDoAluno alunoId={estado.plano.alunoId ?? null}>
            <DietaDoAluno data={dia.data} versao={versao} salva={false} previa largo aguaNoCartao={!!meta} lado={agua} aoAbrirLista={() => setNaLista(true)} />
          </ComAlergenosDoAluno>
        ) : null}
      </Entrada>
    </FolhaDaPrevia>
  );
}

const estilos = StyleSheet.create({
  topoNaBorda: { marginHorizontal: -espaco(2) },
  topoNoAlto: { marginTop: -espaco(2) },
  tela: { width: '100%', maxWidth: LARGURA_DO_CELULAR, alignSelf: 'center' },
  moldura: { borderRadius: RAIO, padding: espaco(2) },
  // O vão da `Tela` do aluno (24): os blocos soltos têm o mesmo ritmo da tela dele.
  pilha: { gap: espaco(3) },
  rodape: { width: '100%', maxWidth: LARGURA_DO_CELULAR, alignSelf: 'center' },
  // `ui/Cabecalho`: a seta de 44 centrada na primeira linha do título e o ⓘ na mesma linha dele.
  cabecalho: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(0.5) },
  seta: { marginRight: espaco(0.5), marginTop: -7 },
  textosDoCabecalho: { flexShrink: 1, gap: espaco(0.5) },
  linhaDoTitulo: { flexDirection: 'row', alignItems: 'flex-start' },
  encolhe: { flexShrink: 1 },
  // O mesmo do `ui/Cabecalho`: acima da barra grudada dos editores (z 10) e dos blocos seguintes.
  porCima: { zIndex: 11 },
  topoDoDia: { gap: espaco(1.5) },
  nome: { gap: espaco(0.5), marginBottom: -espaco(1) },
  textosDoGrupo: { flex: 1, gap: espaco(0.5) },
  linhaGrupo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  faixaDoGrupo: { fontFamily: fontes.semi },
  fim: { marginTop: espaco(1), gap: espaco(1) },
});
