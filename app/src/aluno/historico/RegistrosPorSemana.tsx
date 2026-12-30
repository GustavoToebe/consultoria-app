import { NomeCompactoDoExercicio } from '../TituloDoExercicio';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Configuracao, DiaDeTreino } from '../../api/tipos';
import {
  letraDaDivisaoNoHistorico,
  linhaDoTreino,
  semanasDoHistorico,
  seriesDoRegistro,
  tituloDaSemana,
  treinosDaSemana,
} from '../../dominio/historicoDoAluno';
import { montagensDoAparelho } from '../../dominio/aparelho';
import { podeRegistrarEm } from '../../dominio/semana';
import { useTema } from '../../tema/TemaProvider';
import { nomeDaSerieNoHistorico } from '../serieDoAluno';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../../tema/tokens';
import { useCorDaDivisao } from '../../treinador/BlocoDaDivisao';
import { Botao } from '../../ui/Botao';
import { EntradaEmCascata, usePrimeiraLista } from '../../ui/EntradaEmCascata';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { TextoDoAparelho } from '../../ui/TextoDoAparelho';
import { useSecoesAbertas } from '../../ui/useSecoesAbertas';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';

type SessaoDoDia = DiaDeTreino['sessoes'][number];

interface Props {
  dias: DiaDeTreino[];
  /** Todos os dias do período, quando `dias` é só uma semana (as colunas do PC): decide se o único treino nasce aberto. */
  doPeriodo?: DiaDeTreino[];
  /** Nome da divisão da sessão (o mesmo das "Cargas por divisão"), para a mesma letra e a mesma cor. */
  nomeDaSessao: (s: SessaoDoDia) => string;
  letras: ReadonlyMap<string, string>;
  /** Datas do período buscado: só os treinos de dentro dele entram e contam. */
  periodo: { de: string; ate: string };
  /** O dia de hoje (Brasília, D4). */
  hoje: string;
  /** A metodologia do treino em uso: o tipo da série chega como código (WARM_UP, WORKING) e o nome sai dela. */
  metodologia: Configuracao;
  /** Abre a divisão naquela data para continuar ou editar; sem ele, ou sem a divisão no plano em uso, o botão não aparece. */
  aoContinuar?: (sessaoUid: string, data: string) => void;
  /** A divisão existe no plano em uso (a tela do dia só abre as dele). */
  noPlanoEmUso?: (sessaoUid: string) => boolean;
}

/**
 * "Por dia" do aluno (04/12, limpeza dos Registros e cargas): a semana numa linha ("Semana de 30/11 a 06/12 · 1 treino") e
 * uma linha por treino ("Sex 04/12 · Treino A · Upper · 1 exercício") que abre os exercícios, cada um com as séries em
 * texto curto ("WS 3 × 10 · 40 kg"). Sem a grade dos dias nem o "Fora do período": a linha já diz o dia. A cor da divisão
 * (D13) fica na barra da esquerda. A ficha do treinador continua com a `treinador/HistoricoPorSemana`.
 */
export function RegistrosPorSemana({ dias, doPeriodo, nomeDaSessao, letras, periodo, hoje, metodologia, aoContinuar, noPlanoEmUso }: Props) {
  const semanas = semanasDoHistorico(dias, periodo, hoje);
  const animar = usePrimeiraLista(semanas.length > 0, semanas.map((s) => s.inicio).join('|'));
  const treinos = semanas.flatMap(treinosDaSemanaComChave);
  // Nascem fechadas; um treino só no período inteiro nasce aberto (`docs/design-e-front.md` 4.8). Nas colunas cada semana é
  // uma peça: a conta usa o período todo, senão toda semana com um treino nasceria aberta só no PC.
  const secoes = useSecoesAbertas(semanasDoHistorico(doPeriodo ?? dias, periodo, hoje).flatMap(treinosDaSemanaComChave).map((t) => t.chave));
  return (
    <View style={estilos.lista}>
      {semanas.map((semana, i) => (
        <EntradaEmCascata key={semana.inicio} indice={i} animar={animar} style={estilos.semana}>
          <View style={estilos.cabecalhoDaSemana}>
            <Texto variante="subtitulo" numerico nivel={3}>{tituloDaSemana(semana)}</Texto>
            <Texto variante="suave" aria-hidden>·</Texto>
            <Texto variante="suave" numerico>{treinosDaSemana(semana)}</Texto>
          </View>
          {treinos.filter((t) => t.data >= semana.inicio && t.data <= semana.fim).map((t) => (
            <LinhaDoTreino key={t.chave} data={t.data} sessao={t.sessao} nome={nomeDaSessao(t.sessao)}
              letra={letraDaDivisaoNoHistorico(letras, nomeDaSessao(t.sessao))} metodologia={metodologia}
              aberta={secoes.estaAberta(t.chave)} aoAlternar={() => secoes.alternar(t.chave)}
              aoContinuar={aoContinuar && noPlanoEmUso?.(t.sessao.sessaoUid) && podeRegistrarEm(t.data, hoje) ? () => aoContinuar(t.sessao.sessaoUid, t.data) : undefined} />
          ))}
        </EntradaEmCascata>
      ))}
    </View>
  );
}

const treinosDaSemanaComChave = (s: { dias: DiaDeTreino[] }) =>
  s.dias.flatMap((d) => d.sessoes.map((x) => ({ chave: `${d.data}:${x.planoVersaoId}:${x.sessaoUid}`, data: d.data, sessao: x })));

function LinhaDoTreino({ data, sessao, nome, letra, aberta, aoAlternar, metodologia, aoContinuar }: {
  data: string; sessao: SessaoDoDia; nome: string; letra: string | null; aberta: boolean; aoAlternar: () => void; metodologia: Configuracao; aoContinuar?: () => void;
}) {
  const { cores, bordas } = useTema();
  const unidade = useUnidadeDeCarga();
  const cor = useCorDaDivisao(letra);
  const linha = linhaDoTreino(data, nome, letra, sessao.exercicios.length);
  const Seta = aberta ? ChevronUp : ChevronDown;
  return (
    <View
      testID={letra ? `divisao-${letra}` : undefined}
      style={[estilos.treino, { borderWidth: bordas.bloco, borderColor: cores.borda, backgroundColor: cores.superficie }, cor ? { borderLeftWidth: BARRA_DA_DIVISAO, borderLeftColor: cor.cor } : null]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={linha.nome}
        accessibilityState={{ expanded: aberta }}
        aria-expanded={aberta}
        onPress={aoAlternar}
        style={(e) => [estilos.faixa, { backgroundColor: sobre(e) ? cores.sobreNaFaixa : 'transparent' }]}>
        {/* Uma linha quando cabe; senão a contagem desce inteira, sem partir "2 exercícios" no meio. */}
        <View style={estilos.textoDaFaixa}>
          <Texto numerico style={estilos.forte}>{linha.data} · {linha.divisao}</Texto>
          <Texto numerico variante="suave">{linha.resumo}</Texto>
        </View>
        <Seta size={20} color={cores.textoSuave} />
      </Pressable>
      {aoContinuar ? (
        <View style={estilos.continuar}>
          <Botao rotulo="Continuar ou editar" tipo="secundario" aoTocar={aoContinuar} />
        </View>
      ) : null}
      {aberta ? (
        <View style={[estilos.exercicios, { borderTopColor: cores.divisor }]}>
          {sessao.exercicios.map((e) => {
            // Mesmo nome que o histórico do exercício mostra (`nomeDaSerieNoHistorico`): o código da série nunca aparece.
            const series = seriesDoRegistro(e.series.map((s) => ({ ...s, tipo: nomeDaSerieNoHistorico(s, metodologia) })), unidade);
            const aparelhos = montagensDoAparelho(e.series, unidade);
            return (
              <View key={e.exercicioUid} style={estilos.exercicio}>
                <NomeCompactoDoExercicio nome={e.nome} forte />
                {series.length ? series.map((s, i) => <Texto key={i} numerico variante="suave">{s}</Texto>) : <Texto variante="suave">—</Texto>}
                {aparelhos ? <TextoDoAparelho numerico texto={aparelhos} /> : null}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** A mesma barra da divisão das "Cargas por divisão" (`BlocoDaDivisao`). */
const BARRA_DA_DIVISAO = 6;

const estilos = StyleSheet.create({
  lista: { gap: espaco(3) },
  semana: { gap: espaco(1) },
  cabecalhoDaSemana: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(0.75) },
  treino: { borderRadius: RAIO, overflow: 'hidden' },
  faixa: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingVertical: espaco(1), paddingHorizontal: espaco(1.5) },
  textoDaFaixa: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(1) },
  forte: { fontFamily: fontes.semi },
  exercicios: { borderTopWidth: 1, paddingVertical: espaco(1.5), paddingHorizontal: espaco(1.5), gap: espaco(1.5) },
  exercicio: { gap: 2 },
  continuar: { alignItems: 'flex-start', paddingHorizontal: espaco(1.5), paddingBottom: espaco(1) },
});
