import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { ErroApi } from '../../api/cliente';
import { sessoesConcluidasDoAlunoParaTreinador } from '../../api/rotas';
import { marcasDeMinutos } from '../../dominio/grafico';
import { corDaLetra, letraDaDivisaoNoHistorico, letrasDasDivisoes } from '../../dominio/historicoDoAluno';
import { buscarNoPeriodo, chaveDoPeriodo, dataNaTabela, periodoAnterior, type Periodo } from '../../dominio/periodoDaEvolucao';
import {
  comparacaoDaMedia, esforcoEDuracao, mediaDeMinutos, MINIMO_PARA_O_GRAFICO_DO_ESFORCO, textoDoEsforcoInformado, type LinhaPorTreino, type PontoPorTreino,
} from '../../dominio/treinoConcluidoEvolucao';
import { escalar } from '../../dominio/preferencias';
import { SEM_PERMISSAO_PARA_O_TEXTO } from '../../dominio/treinoConcluidoNaFicha';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Tabela, type ColunaDaTabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { useCarregarDaFicha } from '../cacheDaFicha';
import { VazioNoPeriodo } from '../evolucao/VazioNoPeriodo';
import { LINHAS_DA_TABELA, VerTodos } from '../evolucao/VerTodos';
import { GraficoDeTreinos } from './GraficoDeTreinos';

/** Abaixo disto os gráficos e a tabela não cabem lado a lado. */
const LARGURA_LADO_A_LADO = 860;
const LARGURA_DA_TABELA = 420;
/** Abaixo disto (celular), a data vai embaixo do nome do treino: quatro colunas não cabem. */
const LARGURA_ESTREITA = 420;
const NOTAS_DE_ESFORCO = [0, 2, 4, 6, 8, 10];

/**
 * Esforço (0 a 10) e duração de cada treino concluído, na aba Evolução (30/11; barras e período da aba desde 22/12). A duração é uma
 * barra por treino na cor da sessão, com a média e a comparação com o período anterior; o esforço só vira gráfico com três
 * respostas ou mais, senão é uma frase. Treino sem o valor fica fora daquele gráfico, nunca como zero, e aparece "—" na tabela,
 * que é também a alternativa em texto. Quem renderiza confere `REGISTRO_LER` e a chave do retorno.
 */
export function CartaoEsforcoEDuracao({ alunoId, periodo, aoVerTudo, esticar }: {
  alunoId: string;
  periodo: Periodo;
  /** Ausente quando já é "Tudo". */
  aoVerTudo?: () => void;
  /** O último de uma pilha da Evolução da ficha cresce até a base da mais alta (09/12). */
  esticar?: boolean;
}) {
  const hoje = useHojeEmBrasilia();
  const { preferencias, identificacao, cores, fatorTexto } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  const [todas, setTodas] = useState(false);
  const buscar = (p: Periodo) => buscarNoPeriodo(p, (de, ate) => sessoesConcluidasDoAlunoParaTreinador(alunoId, de, ate).then((r) => r.sessoes));
  const { dados, erro, recarregar } = useCarregarDaFicha(`esforco-duracao:${alunoId}:${chaveDoPeriodo(periodo)}`, () => buscar(periodo));
  // Só para a frase da comparação: sem ele (ou se falhar), a média fica sozinha.
  const anterior = periodoAnterior(periodo);
  const antes = useCarregarDaFicha(anterior ? `esforco-duracao:${alunoId}:${chaveDoPeriodo(anterior)}` : null, () => buscar(anterior as Periodo));

  const { esforco, duracao, linhas, restrito } = esforcoEDuracao(dados ?? []);
  const media = mediaDeMinutos(duracao);
  const comparacao = media !== null && anterior && antes.dados && !antes.dadosDeOutraChave
    ? comparacaoDaMedia(media, mediaDeMinutos(esforcoEDuracao(antes.dados).duracao)) : null;
  const sessoes = [...new Set([...duracao, ...esforco].map((p) => p.sessao))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const letras = letrasDasDivisoes(sessoes);
  const comEsforco = !restrito && esforco.length >= MINIMO_PARA_O_GRAFICO_DO_ESFORCO;
  const fraseDoEsforco = restrito ? `Esforço: ${SEM_PERMISSAO_PARA_O_TEXTO.toLowerCase()}.` : textoDoEsforcoInformado(esforco.length, linhas.length);
  const lado = largura >= LARGURA_LADO_A_LADO && preferencias.graficos;
  const parcial = [...duracao, ...(comEsforco ? esforco : [])].some((p) => p.parcial);
  const data = (iso: string) => dataNaTabela(iso, hoje);
  const dica = (valor: (p: PontoPorTreino) => string) => (p: PontoPorTreino) =>
    [`${p.nome} · ${data(p.data)}`, valor(p), ...(p.parcial ? ['Em parte: o aluno não fez o treino inteiro'] : [])];

  const estreita = largura > 0 && largura < LARGURA_ESTREITA;
  const px = (n: number) => escalar(n, fatorTexto);
  const daData = px(linhas.some((l) => data(l.data).length > 5) ? 84 : 48);
  const larguraDaTabela = px(LARGURA_DA_TABELA - 84) + daData;
  const colunas: ColunaDaTabela<LinhaPorTreino>[] = [
    ...(estreita ? [] : [{ chave: 'data', titulo: 'Data', largura: daData, render: (l: LinhaPorTreino) => <Texto numerico>{data(l.data)}</Texto> }]),
    { chave: 'treino', titulo: 'Treino', flex: 1, render: (l) => (
      <View>
        <Texto numberOfLines={2}>{l.nome}</Texto>
        {estreita ? <Texto numerico variante="pequeno">{data(l.data)}</Texto> : null}
      </View>
    ) },
    ...(restrito ? [] : [{ chave: 'esforco', titulo: 'Esforço', largura: px(estreita ? 60 : 76), alinhar: 'direita' as const, render: (l: LinhaPorTreino) => <Texto numerico style={estilos.valor}>{l.esforco}</Texto> }]),
    { chave: 'duracao', titulo: 'Duração', largura: px(estreita ? 68 : 84), alinhar: 'direita', render: (l) => <Texto numerico style={estilos.valor}>{l.duracao}</Texto> },
  ];

  return (
    <Cartao titulo="Esforço e duração por treino" recolhivel style={esticar ? estilos.esticar : undefined}
      aoLadoDoTitulo={<DicaDeTexto rotulo="Sobre o esforço e a duração" texto="O que o aluno informou ao salvar cada treino. A média conta só os treinos com duração." />}>
      <View onLayout={aoMedir} style={estilos.corpo}>
        {!dados && erro ? (
          erro instanceof ErroApi && erro.semConexao
            ? <Texto variante="suave">Sem conexão: o esforço e a duração aparecem quando a internet voltar.</Texto>
            : <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} />
        ) : null}
        {!dados && !erro ? <Esqueleto texto="Carregando esforço e duração" cartoes={1} /> : null}
        {dados && !linhas.length ? <VazioNoPeriodo texto="Nenhum treino concluído neste período." aoVerTudo={aoVerTudo} /> : null}
        {linhas.length ? (
          <>
            <View style={estilos.resumo}>
              {media === null ? <Texto variante="suave">Nenhum treino deste período tem a duração.</Texto> : (
                <View style={estilos.media}>
                  <Texto variante="subtitulo" numerico>{`Média: ${media} min`}</Texto>
                  {comparacao ? <Texto variante="suave" numerico>{comparacao}</Texto> : null}
                </View>
              )}
              {fraseDoEsforco ? <Texto variante="suave" numerico>{fraseDoEsforco}</Texto> : null}
            </View>
            <View style={lado ? estilos.lado : estilos.corpo}>
              {preferencias.graficos ? (
                <View style={lado ? estilos.colunaDosGraficos : estilos.corpo}>
                  {duracao.length ? (
                    <View style={estilos.grafico}>
                      <Texto variante="rotulo">Duração (min)</Texto>
                      <GraficoDeTreinos pontos={duracao} letras={letras} marcas={marcasDeMinutos(Math.max(...duracao.map((p) => p.valor)))} unidade="min" rotuloDaData={data}
                        descricao={`Duração de ${duracao.length} treinos, em minutos. Os valores estão na tabela.`} dica={dica((p) => `${p.valor} min`)} />
                    </View>
                  ) : null}
                  {comEsforco ? (
                    <View style={estilos.grafico}>
                      <Texto variante="rotulo">Esforço (0 a 10)</Texto>
                      <GraficoDeTreinos pontos={esforco} letras={letras} marcas={NOTAS_DE_ESFORCO} unidade="" rotuloDaData={data}
                        descricao={`Esforço informado em ${esforco.length} treinos, de 0 a 10. Os valores estão na tabela.`} dica={dica((p) => `Esforço ${p.valor} de 10`)} />
                    </View>
                  ) : null}
                  {duracao.length || comEsforco ? (
                    <View style={estilos.legenda}>
                      {sessoes.map((s) => {
                        const letra = letraDaDivisaoNoHistorico(letras, s);
                        return (
                          <View key={s} style={estilos.itemDaLegenda}>
                            <View style={[estilos.cor, { backgroundColor: letra ? identificacao[corDaLetra(letra)].cor : cores.textoSuave }]} />
                            <Texto variante="pequeno" cor={cores.texto}>{letra ? `${letra} · ${s}` : s}</Texto>
                          </View>
                        );
                      })}
                      {parcial ? <Texto variante="pequeno">Listrada: treino feito em parte</Texto> : null}
                    </View>
                  ) : null}
                </View>
              ) : null}
              <View style={lado ? [estilos.colunaDaTabela, { width: larguraDaTabela }] : estilos.grafico}>
                <Tabela rotulo="Esforço e duração de cada treino" larguraMinima={0} larguraMaxima={larguraDaTabela} linhas={todas ? linhas : linhas.slice(0, LINHAS_DA_TABELA)}
                  chave={(l) => l.chave} colunas={colunas} />
                <VerTodos total={linhas.length} abertos={todas} aoAlternar={() => setTodas((v) => !v)} de="treinos com esforço e duração" />
              </View>
            </View>
          </>
        ) : null}
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  corpo: { gap: espaco(2) },
  resumo: { gap: espaco(0.5) },
  media: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(1) },
  lado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(3) },
  colunaDosGraficos: { flex: 1, minWidth: 0, gap: espaco(2) },
  colunaDaTabela: { flexShrink: 1, gap: espaco(1) },
  grafico: { gap: espaco(1) },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(2), rowGap: espaco(0.5) },
  itemDaLegenda: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  cor: { width: 12, height: 12, borderRadius: 3 },
  valor: { textAlign: 'right', fontFamily: fontes.semi },
});
