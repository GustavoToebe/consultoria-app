import { X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { progressoAluno, progressoDoAluno } from '../api/rotas';
import type { NotaDoExercicioParaTreinador } from '../api/tipos';
import { dataCurta, dataParaTela, numeroParaTela, SEM_DADO } from '../dominio/formatos';
import { linhasDaTabela, pontosDoGrafico, resumoDoProgresso, textoDoResumo } from '../dominio/progresso';
import { linhaDoMarcador, marcadoresDoExercicio, type MarcadorDeNota } from '../dominio/treinoConcluidoMarcadoresDeNota';
import { ROTULO_DA_NOTA, SELO_COM_NOTA, SEM_PERMISSAO_PARA_O_TEXTO } from '../dominio/treinoConcluidoNaFicha';
import { kgParaTela, textoDaCarga } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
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
export function ProgressoDoExercicio({ alunoId, exercicioId, nome, grupo, aoTirar, notas }: {
  /** Treinador: o aluno da ficha. Ausente = o próprio aluno logado (app do aluno). */
  alunoId?: string; exercicioId: string; nome: string; grupo: string; aoTirar: () => void;
  /** Notas do aluno (rota do treinador), já do cartão inteiro; ausente = sem marcadores (app do aluno, ou ainda chegando). */
  notas?: readonly NotaDoExercicioParaTreinador[];
}) {
  const { cores, preferencias, fatorTexto } = useTema();
  // Cada um na unidade dele: o aluno na do aluno, o treinador na do treinador.
  const unidade = useUnidadeDeCarga();
  const colData = { width: larguraDaData(fatorTexto), flexShrink: 0 } as const;
  const { dados, erro, carregando, recarregar } = useCarregar(`prog:${alunoId ?? 'eu'}:${exercicioId}`, () =>
    alunoId ? progressoDoAluno(alunoId, exercicioId) : progressoAluno(exercicioId));
  const [todas, setTodas] = useState(false);
  const resumo = dados ? textoDoResumo(resumoDoProgresso(dados), unidade) : null;
  const pontos = dados ? pontosDoGrafico(dados) : [];
  const linhas = dados ? linhasDaTabela(dados, todas ? null : DATAS_RECENTES) : [];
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
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {carregando && !dados && !erro ? <Esqueleto /> : null}
      {dados && !resumo ? <Texto variante="suave">Sem registros com carga.</Texto> : null}
      {resumo ? <Texto variante="suave" numerico>{resumo}</Texto> : null}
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
            <Texto variante="secao" style={estilos.colNumero}>Carga</Texto>
            <Texto variante="secao" style={estilos.colNumero}>Reps</Texto>
          </View>
          {linhas.map((p) => {
            const m = marcadores.get(p.data);
            return (
              <View key={p.data} style={[estilos.linhaDeDados, { borderColor: cores.borda }]}>
                <View style={estilos.linha}>
                  <Texto numerico style={[colData, estilos.forte]}>{dataParaTela(p.data)}</Texto>
                  <Texto numerico style={[estilos.colNumero, estilos.carga]}>
                    {p.maiorCargaTrabalho === null ? SEM_DADO : textoDaCarga(p.maiorCargaTrabalho, unidade)}
                  </Texto>
                  <Texto numerico style={estilos.colNumero}>{p.repeticoes ?? SEM_DADO}</Texto>
                </View>
                {m ? <NotaDaData marcador={m} /> : null}
              </View>
            );
          })}
        </View>
      ) : null}
      {dados && dados.length > DATAS_RECENTES ? (
        <Botao rotulo={todas ? 'Mostrar menos' : `Ver todos os registros (${dados.length})`} tipo="fantasma" aoTocar={() => setTodas(!todas)} />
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
  colNumero: { flex: 1, minWidth: 0, textAlign: 'right' },
  forte: { fontFamily: fontes.semi },
  carga: { fontFamily: fontes.negrito },
  nota: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingBottom: espaco(1) },
  textoDaNota: { flex: 1, minWidth: 160, gap: 2 },
});
