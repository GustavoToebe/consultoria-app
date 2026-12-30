import { X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { GraficoDoProgresso, NotaDaData } from '../aluno/notasNoProgresso';
import { progressoAluno } from '../api/rotas';
import { dataParaTela, SEM_DADO } from '../dominio/formatos';
import { linhasDaTabela, pontosDoGrafico, progressoDaPosicao, resumoDoProgresso, textoDoResumo } from '../dominio/progresso';
import type { notasPorData } from '../dominio/notaDoExercicio';
import { textoDaCarga } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { ChipsDeUmaOpcao } from '../ui/ChipsDeFiltro';
import { Esqueleto } from '../ui/Esqueleto';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { IconeBotao } from '../ui/IconeBotao';
import { larguraDaData } from '../ui/larguraDaData';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';

/** Datas mostradas antes de "Ver todos os registros". */
const DATAS_RECENTES = 5;

/**
 * Um exercício do Progresso: nome e grupo, resumo do primeiro e do último registro com carga, gráfico (2 pontos ou
 * mais) e tabela das 5 datas mais recentes. Mostra só o que foi registrado; o que falta é "—". Cargas na cor do texto
 * (a marca não é dado); o "Último…" aparece uma vez só, no resumo. O dia com nota do aluno leva um anel no ponto e a nota
 * embaixo da linha da tabela.
 * O × só tira o exercício da comparação; não apaga nada.
 */
export function ProgressoDoExercicio({ exercicioId, nome, grupo, notas, aoTirar }: {
  exercicioId: string; nome: string; grupo: string; notas: ReturnType<typeof notasPorData>; aoTirar: () => void;
}) {
  const { cores, preferencias, fatorTexto } = useTema();
  const unidade = useUnidadeDeCarga();
  const colData = { width: larguraDaData(fatorTexto), flexShrink: 0 } as const;
  const { dados, erro, carregando, recarregar } = useCarregar(`prog:eu:${exercicioId}`, () => progressoAluno(exercicioId));
  const [todas, setTodas] = useState(false);
  const [posicao, setPosicao] = useState<string | null>(null);
  const daPosicao = progressoDaPosicao(dados ?? [], posicao);
  const resumo = dados ? textoDoResumo(resumoDoProgresso(daPosicao.pontos), unidade) : null;
  const pontos = pontosDoGrafico(daPosicao.pontos);
  const linhas = linhasDaTabela(daPosicao.pontos, todas ? null : DATAS_RECENTES);
  return (
    <View style={[estilos.bloco, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
      <View style={estilos.topo}>
        <View style={estilos.nomes}>
          <Texto variante="bloco">{nome}</Texto>
          <Texto variante="pequeno">{grupo}</Texto>
        </View>
        <IconeBotao Icone={X} rotulo={`Tirar ${nome} do progresso`} aoTocar={aoTirar} />
      </View>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {carregando && !dados && !erro ? <Esqueleto /> : null}
      {daPosicao.opcoes.length ? <ChipsDeUmaOpcao rotulo="Posição da alavanca" opcoes={daPosicao.opcoes} valor={daPosicao.valor} aoMudar={setPosicao} /> : null}
      {dados && !resumo ? <Texto variante="suave">Sem registros com carga.</Texto> : null}
      {resumo ? <Texto variante="suave" numerico>{resumo}</Texto> : null}
      {preferencias.graficos && pontos.length >= 2 ? (
        <GraficoDoProgresso nome={nome} pontos={pontos} unidade={unidade} notas={notas} />
      ) : null}
      {dados && dados.length > 0 ? (
        <View style={[estilos.tabela, { borderColor: cores.borda, backgroundColor: cores.superficie }]}>
          <View style={[estilos.linha, { backgroundColor: cores.superficie3 }]}>
            <Texto variante="secao" style={colData}>Data</Texto>
            <Texto variante="secao" style={estilos.colCarga}>Carga</Texto>
            <Texto variante="secao" style={estilos.colReps}>Reps</Texto>
          </View>
          {linhas.map((p) => (
            <View key={p.data} style={[estilos.linhaDeDados, { borderColor: cores.borda }]}>
              <View style={estilos.linha}>
                <Texto numerico style={[colData, estilos.forte]}>{dataParaTela(p.data)}</Texto>
                <Texto numerico style={[estilos.colCarga, estilos.carga]}>{p.maiorCargaTrabalho === null ? SEM_DADO : textoDaCarga(p.maiorCargaTrabalho, unidade)}</Texto>
                <Texto numerico style={estilos.colReps}>{p.repeticoes ?? SEM_DADO}</Texto>
              </View>
              <NotaDaData texto={notas.get(p.data)} />
            </View>
          ))}
        </View>
      ) : null}
      {daPosicao.pontos.length > DATAS_RECENTES ? (
        <Botao rotulo={todas ? 'Mostrar menos' : `Ver todos os registros (${daPosicao.pontos.length})`} tipo="fantasma" aoTocar={() => setTodas(!todas)} />
      ) : null}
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
  colCarga: { flex: 2.4, minWidth: 0, textAlign: 'right' },
  colReps: { flex: 0.8, minWidth: 0, textAlign: 'right' },
  forte: { fontFamily: fontes.semi },
  carga: { fontFamily: fontes.negrito },
});
