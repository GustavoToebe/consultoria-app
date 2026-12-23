import { X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { progressoAluno, progressoDoAluno } from '../api/rotas';
import type { NotaDoExercicioParaTreinador, PlacasDoExercicio, SerieFeita } from '../api/tipos';
import { dataCurta, dataParaTela, numeroParaTela, SEM_DADO } from '../dominio/formatos';
import { linhasDaTabela, pontosDoGrafico, progressoDaPosicao, resumoDoProgresso, textoDoResumo } from '../dominio/progresso';
import { escolhaDePlacasValeNaFicha } from '../dominio/cargaEmPlacas';
import { linhaDoMarcador, marcadoresDoExercicio, type MarcadorDeNota } from '../dominio/treinoConcluidoMarcadoresDeNota';
import { ROTULO_DA_NOTA, SELO_COM_NOTA, SEM_PERMISSAO_PARA_O_TEXTO } from '../dominio/treinoConcluidoNaFicha';
import { kgParaTela, textoDaCarga } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { ChipsDeUmaOpcao } from '../ui/ChipsDeFiltro';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { Selo } from '../ui/Selo';
import { textoDoErro } from '../ui/erros';
import { GraficoLinha } from '../ui/GraficoLinha';
import { IconeBotao } from '../ui/IconeBotao';
import { larguraDaData } from '../ui/larguraDaData';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { useSessao } from '../sessao/SessaoProvider';
import { FolhaPesoDaPlaca } from './FolhaPesoDaPlaca';
import { mostraPesoDaPlaca, NOTA_EM_PLACAS, pesosDasPlacas, temRegistroEmPlacas, textoDaCargaNoProgresso, textoDoPesoDaPlacaAtual } from './placasNaFicha';

/** Datas mostradas antes de "Ver todos os registros". */
const DATAS_RECENTES = 5;

/**
 * Um exercício do Progresso: nome e grupo, resumo do primeiro e do último registro com carga, gráfico (2 pontos ou
 * mais) e tabela das 5 datas mais recentes. Mostra só o que foi registrado; o que falta é "—". Cargas na cor do texto
 * (a marca não é dado); o "Último…" aparece uma vez só, no resumo.
 * O × só tira o exercício da comparação; não apaga nada.
 * Com `notas` (treinador, D5 de 30/11): a data em que o aluno escreveu nota no exercício ganha, no balão do ponto (tocar,
 * passar o mouse ou focar), a linha "Nota do aluno: …" e, na tabela (a alternativa em texto do gráfico), o selo "Com nota"
 * com o texto inteiro embaixo da linha; sem `ALUNO_SENSIVEL_LER`, só o selo e "Sem permissão para ver o texto".
 * shortcut: o ponto em si não muda de desenho (o `ui/GraficoLinha` não tem marcador por ponto); quando ganhar, marcar aqui.
 */
export function ProgressoDoExercicio({ alunoId, exercicioId, nome, grupo, aoTirar, notas, seriesPorData, placas, aoMudarPlacas, modalidade }: {
  /** Treinador: o aluno da ficha. Ausente = o próprio aluno logado (app do aluno). */
  alunoId?: string; exercicioId: string; nome: string; grupo: string; aoTirar: () => void;
  /** Notas do aluno (rota do treinador), já do cartão inteiro; ausente = sem marcadores (app do aluno, ou ainda chegando). */
  notas?: readonly NotaDoExercicioParaTreinador[];
  /** Treinador: as séries de trabalho do exercício por data (do histórico do cartão), para as placas de cada registro. */
  seriesPorData?: ReadonlyMap<string, SerieFeita[]>;
  /** Treinador: a escolha kg ⇄ placas e o peso da placa deste exercício do aluno; ausente = desconhecida. */
  placas?: PlacasDoExercicio;
  aoMudarPlacas?: (p: PlacasDoExercicio) => void;
  /** Treinador: a modalidade do exercício na biblioteca; ausente = desconhecida (`escolhaDePlacasValeNaFicha`). */
  modalidade?: string;
}) {
  const { cores, preferencias, fatorTexto } = useTema();
  const { pode } = useSessao();
  const [ajustando, setAjustando] = useState(false);
  // A escolha lembrada só vale em máquina (D20); os registros já feitos em placas seguem lidos como placas.
  const escolhaVale = escolhaDePlacasValeNaFicha(modalidade);
  const emPlacas = !!alunoId && ((escolhaVale && placas?.emPlacas) || (seriesPorData ? temRegistroEmPlacas(seriesPorData) : false));
  const linhaDoPeso = alunoId && escolhaVale && mostraPesoDaPlaca(placas) ? placas : null;
  // Cada um na unidade dele: o aluno na do aluno, o treinador na do treinador.
  const unidade = useUnidadeDeCarga();
  const colData = { width: larguraDaData(fatorTexto), flexShrink: 0 } as const;
  const { dados, erro, carregando, recarregar } = useCarregar(`prog:${alunoId ?? 'eu'}:${exercicioId}`, () =>
    alunoId ? progressoDoAluno(alunoId, exercicioId) : progressoAluno(exercicioId));
  const [todas, setTodas] = useState(false);
  const [posicao, setPosicao] = useState<string | null>(null);
  const daPosicao = progressoDaPosicao(dados ?? [], posicao);
  const resumo = dados ? textoDoResumo(resumoDoProgresso(daPosicao.pontos), unidade) : null;
  const pontos = pontosDoGrafico(daPosicao.pontos);
  const linhas = linhasDaTabela(daPosicao.pontos, todas ? null : DATAS_RECENTES);
  const marcadores = notas ? marcadoresDoExercicio(notas, exercicioId) : new Map<string, MarcadorDeNota>();
  const dica = (p: { rotulo: string; valor: number; data?: string }) => {
    const valor = `${p.rotulo} · ${numeroParaTela(p.valor, 1)} ${unidade}`;
    const m = p.data ? marcadores.get(p.data) : undefined;
    return m ? [valor, linhaDoMarcador(m)] : [valor];
  };
  return (
    <View style={[estilos.bloco, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
      <View style={estilos.topo}>
        <View style={estilos.nomes}>
          <Texto variante="bloco">{nome}</Texto>
          <Texto variante="pequeno">{grupo}</Texto>
        </View>
        <IconeBotao Icone={X} rotulo={`Tirar ${nome} do progresso`} aoTocar={aoTirar} />
      </View>
      {linhaDoPeso ? (
        <View style={estilos.peso}>
          <Texto numerico style={estilos.forte}>{textoDoPesoDaPlacaAtual(linhaDoPeso)}</Texto>
          {pode('ALUNO_ALTERAR') ? (
            <Botao rotulo="Ajustar peso da placa" tipo="secundario" tamanho="pequeno" rotuloAcessivel={`Ajustar peso da placa: ${nome}`} aoTocar={() => setAjustando(true)} />
          ) : null}
        </View>
      ) : null}
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {carregando && !dados && !erro ? <Esqueleto /> : null}
      {daPosicao.opcoes.length ? <ChipsDeUmaOpcao rotulo="Posição do seletor" opcoes={daPosicao.opcoes} valor={daPosicao.valor} aoMudar={setPosicao} /> : null}
      {dados && !resumo ? <Texto variante="suave">Sem registros com carga.</Texto> : null}
      {resumo ? <Texto variante="suave" numerico>{resumo}</Texto> : null}
      {emPlacas && resumo ? <Texto variante="pequeno">{NOTA_EM_PLACAS}</Texto> : null}
      {preferencias.graficos && pontos.length >= 2 ? (
        <GraficoLinha
          pontos={pontos.map((p) => ({ rotulo: dataCurta(p.data), valor: kgParaTela(p.carga, unidade) ?? p.carga, data: p.data }))}
          unidade={unidade}
          descricao={`Maior carga de trabalho de ${nome} por data${marcadores.size ? '. As datas com nota do aluno dizem a nota no ponto e na tabela' : ''}`}
          semUltimo
          textoDaDica={marcadores.size ? (p) => dica(p) : undefined}
          faladoDaDica={marcadores.size ? (p) => dica(p).join('. ') : undefined}
        />
      ) : null}
      {dados && dados.length > 0 ? (
        <View style={[estilos.tabela, { borderColor: cores.borda, backgroundColor: cores.superficie }]}>
          <View style={[estilos.linha, { backgroundColor: cores.superficie3 }]}>
            <Texto variante="secao" style={colData}>Data</Texto>
            <Texto variante="secao" style={estilos.colCarga}>Carga</Texto>
            <Texto variante="secao" style={estilos.colReps}>Reps</Texto>
          </View>
          {linhas.map((p) => {
            const m = marcadores.get(p.data);
            const doDia = alunoId ? seriesPorData?.get(p.data) : undefined;
            const pesos = doDia ? pesosDasPlacas(doDia) : null;
            return (
              <View key={p.data} style={[estilos.linhaDeDados, { borderColor: cores.borda }]}>
                <View style={estilos.linha}>
                  <Texto numerico style={[colData, estilos.forte]}>{dataParaTela(p.data)}</Texto>
                  <View style={estilos.colCarga}>
                    <Texto numerico style={[estilos.textoDireita, estilos.carga]}>
                      {alunoId ? textoDaCargaNoProgresso(p, doDia, unidade) : p.maiorCargaTrabalho === null ? SEM_DADO : textoDaCarga(p.maiorCargaTrabalho, unidade)}
                    </Texto>
                    {/* O peso da placa daquele registro, sob a própria carga (mudar o peso depois não reescreve o passado, D3). */}
                    {pesos ? <Texto numerico variante="pequeno" style={estilos.textoDireita}>{pesos}</Texto> : null}
                  </View>
                  <Texto numerico style={estilos.colReps}>{p.repeticoes ?? SEM_DADO}</Texto>
                </View>
                {m ? <NotaDaData marcador={m} /> : null}
              </View>
            );
          })}
        </View>
      ) : null}
      {daPosicao.pontos.length > DATAS_RECENTES ? (
        <Botao rotulo={todas ? 'Mostrar menos' : `Ver todos os registros (${daPosicao.pontos.length})`} tipo="fantasma" aoTocar={() => setTodas(!todas)} />
      ) : null}
      {ajustando && alunoId && linhaDoPeso ? (
        <FolhaPesoDaPlaca alunoId={alunoId} exercicioId={exercicioId} nome={nome} atual={linhaDoPeso} aoFechar={() => setAjustando(false)}
          aoSalvar={(p) => { setAjustando(false); aoMudarPlacas?.(p); }} />
      ) : null}
    </View>
  );
}

/** Embaixo da linha da data: o selo "Com nota" e, com a permissão, o texto inteiro (o balão do gráfico corta). */
function NotaDaData({ marcador }: { marcador: MarcadorDeNota }) {
  return (
    <View style={estilos.nota}>
      <Selo texto={SELO_COM_NOTA} />
      {marcador.textos.length ? (
        <View style={estilos.textoDaNota}>
          <Texto variante="rotulo">{ROTULO_DA_NOTA}</Texto>
          {marcador.textos.map((t, i) => <Texto key={i} variante="suave">{t}</Texto>)}
        </View>
      ) : <Texto variante="pequeno">{SEM_PERMISSAO_PARA_O_TEXTO}</Texto>}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1.5) },
  topo: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(1) },
  nomes: { flexShrink: 1, flexGrow: 1, gap: 2 },
  tabela: { borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  linha: { flexDirection: 'row', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  linhaDeDados: { borderTopWidth: StyleSheet.hairlineWidth },
  // A carga em placas ("6 placas (≈ 30 kg, estimado)") é mais larga que a de kg: ganha mais espaço que as repetições.
  colCarga: { flex: 2.4, minWidth: 0, alignItems: 'flex-end', gap: 2 },
  colReps: { flex: 0.8, minWidth: 0, textAlign: 'right' },
  textoDireita: { textAlign: 'right' },
  forte: { fontFamily: fontes.semi },
  carga: { fontFamily: fontes.negrito },
  peso: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5), rowGap: espaco(0.5) },
  nota: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingBottom: espaco(1) },
  textoDaNota: { flex: 1, minWidth: 160, gap: 2 },
});
