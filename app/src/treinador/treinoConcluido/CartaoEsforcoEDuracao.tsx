import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ErroApi } from '../../api/cliente';
import { sessoesConcluidasDoAlunoParaTreinador } from '../../api/rotas';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { dataCurta, dataParaTela, somarDias } from '../../dominio/formatos';
import { esforcoEDuracao, type PontoPorTreino } from '../../dominio/treinoConcluidoEvolucao';
import { SEM_PERMISSAO_PARA_O_TEXTO } from '../../dominio/treinoConcluidoNaFicha';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { GraficoLinha } from '../../ui/GraficoLinha';
import { larguraDaData } from '../../ui/larguraDaData';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';

/** Dias para trás (hoje incluído). */
const DIAS = 90;
const LINHAS_RECENTES = 5;

/**
 * Esforço (0 a 10) e duração de cada treino concluído, na aba Evolução (30/11): dois gráficos (unidades diferentes) e a
 * tabela, que é também a alternativa em texto. Treino sem esforço fica fora do gráfico do esforço, nunca como zero, e
 * aparece "—" na tabela. Mesmo padrão do Progresso por exercício (`ProgressoDoExercicio`): linha na cor do texto,
 * gráficos só com a preferência ligada. Quem renderiza confere `REGISTRO_LER` e a chave do retorno.
 */
/** `esticar`: o último de uma pilha da Evolução da ficha cresce até a base da mais alta (09/12). */
export function CartaoEsforcoEDuracao({ alunoId, esticar }: { alunoId: string; esticar?: boolean }) {
  const crescer = esticar ? estilos.esticar : undefined;
  const { cores, preferencias, fatorTexto } = useTema();
  const [todas, setTodas] = useState(false);
  const hoje = hojeEmBrasilia();
  const de = somarDias(hoje, -(DIAS - 1));
  const { dados, erro, recarregar } = useCarregar(`esforco-duracao:${alunoId}:${de}:${hoje}`, () => sessoesConcluidasDoAlunoParaTreinador(alunoId, de, hoje));
  const titulo = 'Esforço e duração por treino';
  const periodo = `Últimos ${DIAS} dias`;
  if (!dados) {
    return (
      <Cartao style={crescer} titulo={titulo} periodo={periodo}>
        {erro ? (
          erro instanceof ErroApi && erro.semConexao
            ? <Texto variante="suave">Sem conexão: o esforço e a duração aparecem quando a internet voltar.</Texto>
            : <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} />
        ) : <Esqueleto texto="Carregando esforço e duração" cartoes={1} />}
      </Cartao>
    );
  }
  const { esforco, duracao, linhas, restrito } = esforcoEDuracao(dados.sessoes);
  if (!linhas.length) {
    return <Cartao style={crescer} titulo={titulo} periodo={periodo} descricao={`Nenhum treino concluído nos últimos ${DIAS} dias.`}>{null}</Cartao>;
  }
  const colData = { width: larguraDaData(fatorTexto), flexShrink: 0 } as const;
  const mostradas = todas ? linhas : linhas.slice(0, LINHAS_RECENTES);
  const pontos = (lista: PontoPorTreino[]) => lista.map((p) => ({ rotulo: dataCurta(p.data), valor: p.valor, data: p.data }));
  const semEsforco = linhas.length - esforco.length;
  return (
    // `key`: o Cartao do carregando ocupa o mesmo lugar sem `recolhivel`; sem remontar, o recolhido inicial (fechado) se perde.
    <Cartao key="com-dados" style={crescer} titulo={titulo} periodo={periodo} recolhivel
      descricao={restrito ? `Duração de cada treino. Esforço: ${SEM_PERMISSAO_PARA_O_TEXTO.toLowerCase()}.` : semEsforco > 0 ? `O que o aluno informou ao salvar cada treino. ${semEsforco === 1 ? '1 treino sem esforço fica' : `${semEsforco} treinos sem esforço ficam`} fora do gráfico.` : 'O que o aluno informou ao salvar cada treino.'}>
      {preferencias.graficos ? (
        <View style={estilos.graficos}>
          {esforco.length >= 2 ? (
            <View style={estilos.grafico}>
              <Texto variante="rotulo">Esforço (0 a 10)</Texto>
              <GraficoLinha pontos={pontos(esforco)} unidade="" escala={{ min: 0, max: 10 }} segmentos="retos" semArea semUltimo
                descricao="Esforço informado pelo aluno em cada treino, de 0 a 10" />
            </View>
          ) : null}
          {duracao.length >= 2 ? (
            <View style={estilos.grafico}>
              <Texto variante="rotulo">Duração (min)</Texto>
              <GraficoLinha pontos={pontos(duracao)} unidade="min" segmentos="retos" semArea semUltimo
                descricao="Duração de cada treino, em minutos" />
            </View>
          ) : null}
          {esforco.length < 2 && duracao.length < 2 ? <Texto variante="pequeno">O gráfico aparece quando houver pelo menos dois treinos com o valor.</Texto> : null}
        </View>
      ) : null}
      <View style={[estilos.tabela, { borderColor: cores.borda, backgroundColor: cores.superficie }]}>
        <View style={[estilos.linha, { backgroundColor: cores.superficie3 }]}>
          <Texto variante="secao" style={colData}>Data</Texto>
          <Texto variante="secao" style={estilos.colNome}>Treino</Texto>
          {restrito ? null : <Texto variante="secao" style={estilos.colNumero}>Esforço</Texto>}
          <Texto variante="secao" style={estilos.colNumero}>Duração</Texto>
        </View>
        {mostradas.map((l) => (
          <View key={l.chave} style={[estilos.linha, estilos.linhaDeDados, { borderColor: cores.borda }]}>
            <Texto numerico style={[colData, estilos.forte]}>{dataParaTela(l.data)}</Texto>
            <Texto style={estilos.colNome} numberOfLines={2}>{l.nome}</Texto>
            {restrito ? null : <Texto numerico style={estilos.colNumero}>{l.esforco}</Texto>}
            <Texto numerico style={estilos.colNumero}>{l.duracao}</Texto>
          </View>
        ))}
      </View>
      {linhas.length > LINHAS_RECENTES ? (
        <Botao rotulo={todas ? 'Mostrar menos' : `Ver todos os treinos (${linhas.length})`} tipo="fantasma" aoTocar={() => setTodas(!todas)} />
      ) : null}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  graficos: { gap: espaco(2) },
  grafico: { gap: espaco(0.5) },
  tabela: { borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(1.5), paddingVertical: espaco(1) },
  linhaDeDados: { borderTopWidth: StyleSheet.hairlineWidth },
  colNome: { flex: 2, minWidth: 0 },
  colNumero: { flex: 1, minWidth: 0, textAlign: 'right' },
  forte: { fontFamily: fontes.semi },
});
