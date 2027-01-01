import { History } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { progressoAluno } from '../api/rotas';
import type { AnteriorDoExercicio, ExercicioPlano, UltimaCarga } from '../api/tipos';
import { exercicioEhDeMaquina, foiEmPlacas, textoDoPesoDaPlaca, textoDoRegistro } from '../dominio/cargaEmPlacas';
import { dataParaTela, SEM_DADO } from '../dominio/formatos';
import { gruposDeRecordes, linhasDosRecordes } from '../dominio/historicoDoExercicio';
import { avisoDoGrafico, linhasDaTabela, pontosDoGrafico, progressoDaPosicao, resumoDoProgresso, textoDoResumo } from '../dominio/progresso';
import { anteriorDaSerie, textoDoAnterior } from '../dominio/seriesAnteriores';
import { montagensDoAparelho } from '../dominio/aparelho';
import { lerCargaExtra, textoDaCarga, textoDaCargaExtra } from '../dominio/unidadeDeCarga';

import { useEmPrevia } from '../ui/emPrevia';
import { BotaoNaPrevia } from './BotaoNaPrevia';
import { GraficoDoProgresso, NotaDaData, useNotasDoProgresso } from './notasNoProgresso';
import { useAluno } from '../offline/AlunoProvider';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { ChipsDeUmaOpcao } from '../ui/ChipsDeFiltro';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { IconeBotao } from '../ui/IconeBotao';
import { larguraDaData } from '../ui/larguraDaData';
import { Texto } from '../ui/Texto';
import { TextoDoAparelho } from '../ui/TextoDoAparelho';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { useCarregar } from '../ui/useCarregar';

/** Abaixo desta largura de janela o Histórico da faixa das séries vira só o ícone (nome acessível e alvo de 44 px mantidos). */
const LARGURA_DO_ICONE_SO = 430;

/** Datas mostradas antes de "Ver todos os registros" (as mesmas do Progresso). */
const DATAS_RECENTES = 5;

/**
 * "Histórico" do exercício (plano `docs/planos/treino-do-aluno-lacunas-cbum.md`, item 2 e D2): ícone na linha do "Como
 * fazer" que abre uma folha com a última vez e os recordes que já vêm no pacote (funcionam sem internet) e, com
 * internet, a carga por data da API. Segue o `exercicioId` do dia: no dia trocado, é o histórico da alternativa. Só o
 * que foi registrado; o que falta é "—". Sem exercício da biblioteca ou em cardio (não há carga para mostrar), não aparece.
 */
export function HistoricoDoExercicio(p: {
  exercicio: ExercicioPlano;
  ultimaVez: AnteriorDoExercicio | null;
  ultima: UltimaCarga | null;
  cardio: boolean;
}) {
  const [aberta, setAberta] = useState(false);
  const naPrevia = useEmPrevia();
  // Celular estreito (360/390): "Séries X de Y feitas" + "kg | Placas" + Histórico numa linha só pede o Histórico só como ícone.
  const soIcone = useWindowDimensions().width < LARGURA_DO_ICONE_SO;
  if (!temHistorico(p.exercicio, p.cardio)) return null;
  // "Ver como o aluno": o histórico é do aparelho e da conta do aluno; o botão fica no lugar, desabilitado.
  if (naPrevia) return <BotaoNaPrevia rotulo="Histórico" rotuloAcessivel={`Histórico de ${p.exercicio.nome}`} tipo="fantasma" Icone={History} />;
  return (
    <>
      {soIcone ? (
        <IconeBotao Icone={History} rotulo={`Histórico de ${p.exercicio.nome}`} aoTocar={() => setAberta(true)} />
      ) : (
        <Botao rotulo="Histórico" rotuloAcessivel={`Histórico de ${p.exercicio.nome}`} tipo="fantasma" Icone={History} aoTocar={() => setAberta(true)} />
      )}
      {aberta ? (
        <Folha visivel titulo="Histórico" aoFechar={() => setAberta(false)}>
          <ConteudoDoHistorico {...p} />
        </Folha>
      ) : null}
    </>
  );
}

/** Há histórico para mostrar: exercício da biblioteca e com carga (cardio não tem). */
export const temHistorico = (e: ExercicioPlano, cardio: boolean) => !!e.exercicioId && !cardio;

interface DadosDoHistorico { exercicio: ExercicioPlano; ultimaVez: AnteriorDoExercicio | null; ultima: UltimaCarga | null }

function ConteudoDoHistorico(p: DadosDoHistorico) {
  return (
    <View style={estilos.secoes}>
      <Texto variante="bloco" numerico>{p.exercicio.nome}</Texto>
      <RecentesDoHistorico {...p} />
      <PorDataDoHistorico exercicio={p.exercicio} />
    </View>
  );
}

/**
 * A última vez e os recordes (do pacote: funcionam sem internet). Na folha do Histórico e, na web larga, aberto na coluna do
 * próximo exercício (`ExercicioAluno`), sem folha.
 */
export function RecentesDoHistorico({ exercicio: e, ultimaVez, ultima }: DadosDoHistorico) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const { pacote, aparelhos: cadastrados } = useAluno();
  const { retornoHabilitado } = useSessao();
  const semCarga = e.unidade === 'nenhuma';
  // O pacote só traz os recordes com "Concluir treino" ligado; a seção some sem ele (como a medalha das séries).
  const recordes = retornoHabilitado ? pacote?.pacote.recordes : undefined;
  const exercicioId = e.exercicioId;
  // Em placas, o peso da placa usado em cada registro ("placa de 5 kg"), sem repetir: a carga em kg depende dele.
  const anteriores = ultimaVez ? e.series.map((_, i) => anteriorDaSerie(ultimaVez, e, i)) : [];
  const pesos = [...new Set(anteriores.flatMap((s) => (s && foiEmPlacas(s) ? [s.pesoDaPlacaKg as number] : [])))];
  const aparelhos = montagensDoAparelho(anteriores.map((s) => s ?? {}), unidade);
  // Carga extra: a montagem como foi digitada, ao lado da soma.
  const extraDaUltima = lerCargaExtra(ultima?.cargaExtra);

  return (
    <>
      <View style={estilos.secao}>
        <Texto variante="rotulo" cor={cores.texto}>{ultimaVez ? `Última vez · ${dataParaTela(ultimaVez.data)}` : 'Última vez'}</Texto>
        {ultimaVez ? (
          <View style={[estilos.tabela, { borderColor: cores.borda, backgroundColor: cores.superficie }]}>
            {e.series.map((s, i) => (
              <View key={s.uid} style={[estilos.linha, i > 0 && estilos.linhaDeDados, { borderColor: cores.borda }]}>
                <Texto numerico variante="suave" style={estilos.flex}>Série {i + 1}</Texto>
                <Texto numerico style={estilos.forte}>{textoDoAnterior(anteriores[i] ?? null, semCarga, unidade)}</Texto>
              </View>
            ))}
          </View>
        ) : ultima ? (
          <Texto numerico>
            Carga de trabalho: {textoDoRegistro(ultima, unidade, 'aluno')} × {ultima.repeticoes ?? SEM_DADO} em {dataParaTela(ultima.data)}
            {foiEmPlacas(ultima) ? ` (${textoDoPesoDaPlaca(ultima.pesoDaPlacaKg as number, 'kg')})` : ''}
            {!foiEmPlacas(ultima) && extraDaUltima ? ` (${textoDaCargaExtra(extraDaUltima)})` : ''}

          </Texto>
        ) : (
          <Texto variante="suave">Sem registro anterior deste exercício.</Texto>
        )}
        {pesos.length ? <Texto numerico variante="pequeno">Em placas: {pesos.map((p) => textoDoPesoDaPlaca(p, 'kg')).join(', ')}.</Texto> : null}
        {aparelhos ? <TextoDoAparelho numerico texto={aparelhos} /> : null}
      </View>
      {recordes && exercicioId ? (
        <View style={estilos.secao}>
          <Texto variante="rotulo" cor={cores.texto}>Recordes</Texto>
          <Texto variante="pequeno">Séries sem técnica, feitas antes de {dataParaTela(recordes.ate)}.</Texto>
          {gruposDeRecordes(recordes.exercicios, exercicioId, cadastrados).map((g) => (
            <View key={g.chave} style={estilos.secao}>
              {g.titulo ? <Texto numerico variante="pequeno">{g.titulo}</Texto> : null}
              <View style={[estilos.tabela, { borderColor: cores.borda, backgroundColor: cores.superficie }]}>
                {linhasDosRecordes(g.melhores, unidade).map((l, i) => (
                  <View key={l.rotulo} style={[estilos.linha, i > 0 && estilos.linhaDeDados, { borderColor: cores.borda }]}>
                    <Texto variante="suave" style={estilos.flex}>{l.rotulo}</Texto>
                    <Texto numerico style={estilos.forte}>{l.valor}</Texto>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
}

/** A carga por data (com internet, da API). `rotulo` falso quando quem monta já pôs o título (a coluna da web larga). */
export function PorDataDoHistorico({ exercicio: e, rotulo = true }: { exercicio: ExercicioPlano; rotulo?: boolean }) {
  const { cores } = useTema();
  const { online, placasDoExercicio } = useAluno();
  // Só a máquina fica em placas (D20): fora dela a escolha guardada não vale.
  const emPlacas = exercicioEhDeMaquina(e.modalidade) && placasDoExercicio(e.exercicioId).emPlacas;
  if (!e.exercicioId) return null;
  return (
    <View style={estilos.secao}>
      {rotulo ? <Texto variante="rotulo" cor={cores.texto}>Por data</Texto> : null}
      {/* A carga por data vem em kg; em placas, ela é a conta com o peso da placa. */}
      {emPlacas ? <Texto variante="pequeno">Em placas, os kg são estimados pelo peso da placa.</Texto> : null}
      {online ? <PorData exercicioId={e.exercicioId} nome={e.nome} /> : (
        <Texto variante="suave">Sem conexão. A carga por data aparece quando você estiver conectado à internet.</Texto>
      )}
    </View>
  );
}

/** A maior carga de trabalho por data (`GET /aluno/progresso`), como no Progresso: resumo, gráfico e as datas mais recentes. */
function PorData({ exercicioId, nome }: { exercicioId: string; nome: string }) {
  const { cores, preferencias, fatorTexto } = useTema();
  const unidade = useUnidadeDeCarga();
  const colData = { width: larguraDaData(fatorTexto), flexShrink: 0 } as const;
  const { dados, erro, carregando, recarregar } = useCarregar(`historico:${exercicioId}`, () => progressoAluno(exercicioId));
  const notas = useNotasDoProgresso()(exercicioId);
  const [todas, setTodas] = useState(false);
  const [posicao, setPosicao] = useState<string | null>(null);
  if (erro) return <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} />;
  if (carregando && !dados) return <Esqueleto texto="Carregando o histórico" cartoes={1} />;
  if (!dados) return null;
  if (!dados.length) return <Texto variante="suave">Nenhum registro deste exercício ainda.</Texto>;
  const daPosicao = progressoDaPosicao(dados, posicao);
  const resumo = textoDoResumo(resumoDoProgresso(daPosicao.pontos), unidade);
  const pontos = pontosDoGrafico(daPosicao.pontos);
  const aviso = avisoDoGrafico(pontos.length, preferencias.graficos, 'ALUNO');
  return (
    <>
      {daPosicao.opcoes.length ? <ChipsDeUmaOpcao rotulo="Máquina" opcoes={daPosicao.opcoes} valor={daPosicao.valor} aoMudar={setPosicao} /> : null}
      <Texto variante="suave" numerico>{resumo ?? 'Sem registros com carga.'}</Texto>
      {preferencias.graficos && pontos.length >= 2 ? (
        <GraficoDoProgresso nome={nome} pontos={pontos} unidade={unidade} notas={notas} />
      ) : null}
      {aviso ? <Texto variante="pequeno">{aviso}</Texto> : null}
      <View style={[estilos.tabela, { borderColor: cores.borda, backgroundColor: cores.superficie }]}>
        <View style={[estilos.linha, { backgroundColor: cores.superficie3 }]}>
          <Texto variante="secao" style={colData}>Data</Texto>
          <Texto variante="secao" style={estilos.colNumero}>Carga</Texto>
          <Texto variante="secao" style={estilos.colNumero}>Reps</Texto>
        </View>
        {linhasDaTabela(daPosicao.pontos, todas ? null : DATAS_RECENTES).map((x) => (
          <View key={x.data} style={[estilos.linhaDeDados, { borderColor: cores.borda }]}>
            <View style={estilos.linha}>
              <Texto numerico style={[colData, estilos.forte]}>{dataParaTela(x.data)}</Texto>
              <Texto numerico style={[estilos.colNumero, estilos.forte]}>
                {x.maiorCargaTrabalho === null ? SEM_DADO : textoDaCarga(x.maiorCargaTrabalho, unidade)}
              </Texto>
              <Texto numerico style={estilos.colNumero}>{x.repeticoes ?? SEM_DADO}</Texto>
            </View>
            <NotaDaData texto={notas.get(x.data)} />
          </View>
        ))}
      </View>
      {daPosicao.pontos.length > DATAS_RECENTES ? (
        <Botao rotulo={todas ? 'Mostrar menos' : `Ver todos os registros (${daPosicao.pontos.length})`} tipo="fantasma" aoTocar={() => setTodas(!todas)} />
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  // 24 px entre as seções, 8 px dentro delas (o grupo se lê pelo espaço, não por borda).
  secoes: { gap: espaco(3) },
  secao: { gap: espaco(1) },
  tabela: { borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  linhaDeDados: { borderTopWidth: StyleSheet.hairlineWidth },
  colNumero: { flex: 1, minWidth: 0, textAlign: 'right' },
  flex: { flex: 1, minWidth: 0 },
  forte: { fontFamily: fontes.semi },
});
