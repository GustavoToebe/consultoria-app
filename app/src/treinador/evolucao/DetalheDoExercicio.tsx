import { X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { NotaDoExercicioParaTreinador, PlacasDoExercicio } from '../../api/tipos';
import { escolhaDePlacasValeNaFicha, textoDoRegistro } from '../../dominio/cargaEmPlacas';
import { formatadorDeDatas } from '../../dominio/comparacaoDeAvaliacoes';
import { dataParaTela, SEM_DADO } from '../../dominio/formatos';
import { escalaRedonda } from '../../dominio/grafico';
import { escalar } from '../../dominio/preferencias';
import { metricaInicial, metricasDoExercicio, mudancasDePasta, pontosDaMetrica, textoDoVolume, type MetricaDoExercicio } from '../../dominio/graficoDoExercicio';
import { dataNaTabela } from '../../dominio/periodoDaEvolucao';
import { datasComRecorde, naPosicao, textoDaMarca, type ExercicioNaEvolucao, type RegistroDoDia } from '../../dominio/tendenciaDoExercicio';
import { linhaDoMarcador, marcadoresDoExercicio, type MarcadorDeNota } from '../../dominio/treinoConcluidoMarcadoresDeNota';
import { ROTULO_DA_NOTA, SELO_COM_NOTA, SEM_PERMISSAO_PARA_O_TEXTO } from '../../dominio/treinoConcluidoNaFicha';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { Escolha } from '../../ui/Escolha';
import { GraficoLinha } from '../../ui/GraficoLinha';
import { IconeBotao } from '../../ui/IconeBotao';
import { Selo } from '../../ui/Selo';
import { Tabela, type ColunaDaTabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { FolhaPesoDaPlaca } from '../FolhaPesoDaPlaca';
import { mostraPesoDaPlaca, NOTA_EM_PLACAS, pesosDasPlacas, textoDoPesoDaPlacaAtual } from '../placasNaFicha';
import { LINHAS_DA_TABELA, VerTodos } from './VerTodos';

/** Abaixo disto o gráfico e a tabela não cabem lado a lado. */
const LARGURA_LADO_A_LADO = 760;
/** Colunas próximas: a tabela só é mais larga quando a carga vem em placas, com o peso escrito ao lado. */
const LARGURA_DA_TABELA = 368;
const LARGURA_COM_PLACAS = 448;
/** Abaixo disto (celular), as colunas de número encolhem para sobrar espaço à carga. */
const LARGURA_ESTREITA = 420;
const RECORDE = '🏆';

/**
 * O detalhe de um exercício da Evolução (22/12), na largura toda da lista: o gráfico à esquerda e a tabela à direita, um embaixo
 * do outro no celular. Regras em `dominio/graficoDoExercicio` e `dominio/tendenciaDoExercicio`. `inteiro` chega depois (pede o
 * histórico todo): até lá, nenhum ponto leva o troféu. Com mais de uma posição da alavanca de resistência, tudo é de uma por vez. A nota do aluno vai no balão do ponto e na tabela.
 */
export function DetalheDoExercicio({ alunoId, exercicio, largura, inteiro, pastas, notas, placas, modalidade, aoMudarPlacas, aoFechar }: {
  alunoId: string;
  exercicio: ExercicioNaEvolucao;
  /** Largura de fora do painel, já medida pela lista. */
  largura: number;
  /** O mesmo exercício no histórico todo, para os recordes. */
  inteiro?: ExercicioNaEvolucao;
  pastas: readonly { titulo: string; inicio: string | null }[];
  notas: readonly NotaDoExercicioParaTreinador[];
  placas?: PlacasDoExercicio;
  /** A modalidade na biblioteca; ausente = desconhecida (`escolhaDePlacasValeNaFicha`). */
  modalidade?: string;
  aoMudarPlacas: (p: PlacasDoExercicio) => void;
  aoFechar: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { cores, fatorTexto, preferencias } = useTema();
  const { pode } = useSessao();
  const unidade = useUnidadeDeCarga();
  const [posicao, setPosicao] = useState(exercicio.posicoes[0].valor);
  const e = naPosicao(exercicio, posicao);
  const daPosicao = e.posicoes.find((p) => p.valor === posicao) ?? e.posicoes[0];
  const doHistorico = inteiro?.posicoes.find((p) => p.valor === daPosicao.valor);
  const recordes = datasComRecorde(doHistorico?.registros ?? []);
  const [metrica, setMetrica] = useState<MetricaDoExercicio>(() => metricaInicial(e));
  const [todas, setTodas] = useState(false);
  const [ajustando, setAjustando] = useState(false);
  const mudarPosicao = (valor: string) => {
    setPosicao(valor);
    setTodas(false);
    // A outra posição pode não ter a visão atual (só repetições, por exemplo).
    setMetrica(metricaInicial(naPosicao(exercicio, valor)));
  };
  const pontos = pontosDaMetrica(e, metrica, unidade);
  const formatar = formatadorDeDatas(pontos.map((p) => p.data));
  const marcos = mudancasDePasta(pastas, pontos.map((p) => p.data));
  const marcadores = e.exercicioId ? marcadoresDoExercicio(notas, e.exercicioId) : new Map<string, MarcadorDeNota>();
  const comRecorde = e.registros.some((r) => recordes.has(r.data));
  const comPlacas = e.registros.some((r) => r.melhor.placas != null);
  const linhaDoPeso = escolhaDePlacasValeNaFicha(modalidade) && mostraPesoDaPlaca(placas) ? placas : null;
  const [primeiro, ultimo] = [e.registros[0], e.registros[e.registros.length - 1]];
  const resumo = (r: RegistroDoDia) => `${textoDaMarca(r.melhor, unidade)} em ${dataNaTabela(r.data, hoje)}`;
  const dica = (p: { data?: string }, i: number) => {
    const ponto = pontos[i];
    const m = p.data ? marcadores.get(p.data) : undefined;
    return [`${dataNaTabela(ponto.data, hoje)} · ${ponto.texto}`, ...(recordes.has(ponto.data) ? [`${RECORDE} Recorde pessoal`] : []), ...(m ? [linhaDoMarcador(m)] : [])];
  };
  const comGrafico = preferencias.graficos && pontos.length >= 2;
  const lado = comGrafico && largura >= LARGURA_LADO_A_LADO;
  const maisRecentes = [...e.registros].reverse();
  const estreita = largura < LARGURA_ESTREITA;
  const comAno = maisRecentes.some((r) => dataNaTabela(r.data, hoje).length > 5);
  const px = (n: number) => escalar(n, fatorTexto);
  const [daData, dasReps, doVolume] = [px(comAno ? 84 : 48), px(estreita ? 40 : 52), px(estreita ? 72 : 88)];
  // A coluna da carga fica com a mesma largura em qualquer caso: o que as outras encolhem sai da tabela.
  const larguraDaTabela = px(comPlacas ? LARGURA_COM_PLACAS : LARGURA_DA_TABELA) - px(84 + 52 + 88) + daData + dasReps + doVolume;
  const colunas: ColunaDaTabela<RegistroDoDia>[] = [
    { chave: 'data', titulo: 'Data', largura: daData, render: (r) => <Texto numerico>{dataNaTabela(r.data, hoje)}</Texto> },
    { chave: 'carga', titulo: 'Carga', flex: 1, alinhar: 'direita', render: (r) => {
      const { carga, placas: n, pesoDaPlacaKg } = r.melhor;
      const pesos = pesosDasPlacas(r.series);
      return (
        <View style={estilos.celula}>
          <Texto numerico style={estilos.valor}>
            {recordes.has(r.data) ? `${RECORDE} ` : ''}
            {carga === null ? SEM_DADO : textoDoRegistro({ carga, placas: n, pesoDaPlacaKg }, unidade, 'treinador')}
          </Texto>
          {/* O peso da placa daquele registro (mudar o peso depois não reescreve o passado). */}
          {pesos ? <Texto numerico variante="pequeno" style={estilos.direita}>{pesos}</Texto> : null}
        </View>
      );
    } },
    { chave: 'reps', titulo: 'Reps', largura: dasReps, alinhar: 'direita', render: (r) => <Texto numerico style={estilos.valor}>{r.melhor.repeticoes ?? SEM_DADO}</Texto> },
    { chave: 'volume', titulo: 'Volume', largura: doVolume, alinhar: 'direita', render: (r) => <Texto numerico style={estilos.direita}>{textoDoVolume(r.volume, unidade) ?? SEM_DADO}</Texto> },
  ];
  return (
    <View role="region" aria-label={`Progresso de ${e.nome}`} style={[estilos.painel, { borderColor: cores.divisor }]}>
      <View style={estilos.topo}>
        <View style={estilos.nomes}>
          <Texto variante="bloco" nivel={3}>{e.nome}</Texto>
          <Texto variante="pequeno">{e.grupo}</Texto>
        </View>
        <IconeBotao Icone={X} rotulo={`Fechar ${e.nome}`} aoTocar={aoFechar} />
      </View>
      {linhaDoPeso ? (
        <View style={estilos.peso}>
          <Texto numerico>{textoDoPesoDaPlacaAtual(linhaDoPeso)}</Texto>
          {pode('ALUNO_ALTERAR') ? (
            <Botao rotulo="Ajustar peso da placa" tipo="secundario" tamanho="pequeno" rotuloAcessivel={`Ajustar peso da placa: ${e.nome}`} aoTocar={() => setAjustando(true)} />
          ) : null}
        </View>
      ) : null}
      {e.posicoes.length > 1 ? (
        <ChipsDeUmaOpcao rotulo="Posição da alavanca" opcoes={e.posicoes.map((p) => ({ valor: p.valor, rotulo: p.rotulo }))} valor={daPosicao.valor} aoMudar={mudarPosicao} />
      ) : null}
      <Texto numerico variante="suave">{primeiro === ultimo ? `Primeiro registro: ${resumo(primeiro)}` : `Primeiro: ${resumo(primeiro)} · Último: ${resumo(ultimo)}`}</Texto>
      <View style={lado ? estilos.lado : estilos.empilhado}>
        {preferencias.graficos ? (
          <View style={lado ? estilos.colunaDoGrafico : estilos.empilhado}>
            <Escolha descricao={`O que o gráfico de ${e.nome} mostra`} opcoes={metricasDoExercicio(e)} valor={metrica} aoMudar={setMetrica} />
            {comGrafico ? (
              <GraficoLinha
                // Outra visão, posição ou período: o ponto ativo é guardado por índice e não pode sobrar.
                key={`${daPosicao.valor}:${metrica}:${pontos.length}:${pontos[0].data}`}
                pontos={pontos.map((p) => ({ rotulo: formatar(p.data), valor: p.valor, data: p.data, comNota: marcadores.has(p.data) }))}
                unidade={metrica === 'REPS' ? '' : unidade}
                escala={escalaRedonda(pontos.map((p) => p.valor))}
                segmentos="retos" semArea semUltimo
                descricao={`${metrica === 'CARGA' ? 'Carga da melhor série' : metrica === 'REPS' ? 'Repetições da melhor série' : 'Volume'} de ${e.nome} por data, com ${pontos.length} registros. Os valores estão na tabela.`}
                rotuloDoPonto={(_, i) => ({ texto: pontos[i].texto, marca: recordes.has(pontos[i].data) ? RECORDE : undefined })}
                linhasNaData={marcos}
                textoDaDica={dica}
                faladoDaDica={(p, i) => dica(p, i).join('. ').replace(`${RECORDE} `, '')}
              />
            ) : <Texto variante="pequeno">O gráfico aparece a partir de dois registros.</Texto>}
            {comGrafico && comRecorde ? <Texto variante="pequeno">{`${RECORDE} Recorde pessoal de carga, repetições ou volume.`}</Texto> : null}
            {comGrafico && marcos.length ? (
              <Texto variante="pequeno" numerico>{`Linha vertical: a pasta mudou (${marcos.map((m) => `${m.rotulo}, ${dataNaTabela(m.data, hoje)}`).join('; ')}).`}</Texto>
            ) : null}
            {comPlacas ? <Texto variante="pequeno">{NOTA_EM_PLACAS}</Texto> : null}
          </View>
        ) : null}
        <View style={lado ? [estilos.colunaDaTabela, { width: larguraDaTabela }] : estilos.empilhado}>
          <Tabela rotulo={`Registros de ${e.nome}`} larguraMinima={0} larguraMaxima={larguraDaTabela} alinharLinhas="topo"
            linhas={todas ? maisRecentes : maisRecentes.slice(0, LINHAS_DA_TABELA)} chave={(r) => r.data} colunas={colunas}
            detalhe={marcadores.size ? (r) => {
              const m = marcadores.get(r.data);
              return m ? <NotaDaData textos={m.textos} data={r.data} /> : null;
            } : undefined} />
          <VerTodos total={e.registros.length} abertos={todas} aoAlternar={() => setTodas((v) => !v)} de={`registros de ${e.nome}`} />
        </View>
      </View>
      {ajustando && linhaDoPeso && e.exercicioId ? (
        <FolhaPesoDaPlaca alunoId={alunoId} exercicioId={e.exercicioId} nome={e.nome} atual={linhaDoPeso} aoFechar={() => setAjustando(false)}
          aoSalvar={(p) => { setAjustando(false); aoMudarPlacas(p); }} />
      ) : null}
    </View>
  );
}

/** Embaixo da linha da data: o selo "Com nota" e, com a permissão, o texto inteiro (o balão do gráfico corta). */
function NotaDaData({ textos, data }: { textos: readonly string[]; data: string }) {
  return (
    <View style={estilos.nota} accessibilityLabel={`Nota de ${dataParaTela(data)}`}>
      <Selo texto={SELO_COM_NOTA} />
      {textos.length ? (
        <View style={estilos.textoDaNota}>
          <Texto variante="rotulo">{ROTULO_DA_NOTA}</Texto>
          {textos.map((t, i) => <Texto key={i} variante="suave">{t}</Texto>)}
        </View>
      ) : <Texto variante="pequeno">{SEM_PERMISSAO_PARA_O_TEXTO}</Texto>}
    </View>
  );
}

const estilos = StyleSheet.create({
  painel: { borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: espaco(2), gap: espaco(1.5) },
  topo: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(1) },
  nomes: { flexShrink: 1, flexGrow: 1, gap: 2 },
  peso: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(0.5) },
  lado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  empilhado: { gap: espaco(1.5) },
  colunaDoGrafico: { flex: 1, minWidth: 0, gap: espaco(1.5) },
  colunaDaTabela: { flexShrink: 1, gap: espaco(1) },
  celula: { alignItems: 'flex-end', gap: 2 },
  direita: { textAlign: 'right' },
  valor: { textAlign: 'right', fontFamily: fontes.semi },
  nota: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(1) },
  textoDaNota: { flex: 1, minWidth: 160, gap: 2 },
});
