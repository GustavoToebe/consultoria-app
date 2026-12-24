import { Info, MessageSquareText } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { AvaliacaoFisica, CampoDaMedida } from '../../api/avaliacaoFisicaTipos';
import type { MetaDoPeso } from '../../api/tipos';
import { cmParaTela, graficoDaMedida, rotuloDaUnidade, serieDaMedida, type OpcaoDeMedida } from '../../dominio/avaliacaoFisica';
import { formatadorDeDatas, resumoDaMedida, type ResumoDaMedida } from '../../dominio/comparacaoDeAvaliacoes';
import { corDoTom } from '../../dominio/corDaVariacaoDoPeso';
import { dataParaTela } from '../../dominio/formatos';
import { deslocamentoDosLados, ladosIguaisEmTodas, linhasDaDicaDosDoisLados, TEXTO_LADOS_IGUAIS } from '../../dominio/ladosDoGrafico';
import { escalar } from '../../dominio/preferencias';
import { TEXTO_GRAFICOS_DESLIGADOS, TEXTO_GRAFICOS_DESLIGADOS_ALUNO } from '../../dominio/relatorio';
import { ROTULO_DESDE_A_ANTERIOR, ROTULO_DESDE_A_PRIMEIRA, variacoesDaMedida, type VariacoesDaMedida } from '../../dominio/variacaoDaMedida';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_FORMULARIO, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Interruptor } from '../../ui/Campos';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { OPCOES_PARA_BUSCAR } from '../../ui/EscolhaEmFolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { GraficoLinha } from '../../ui/GraficoLinha';
import { useDestaques } from '../../ui/NumeroDeDestaque';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { corDaVariacao, escalaDoGrafico, linhasDaDica, textoDaEscala, type SeriesDaEvolucao } from './apresentacao';

/** Datas da lista de uma medida antes de "Mostrar todas". */
const DATAS_DA_MEDIDA = 6;
/** A partir desta largura do bloco, o gráfico e a tabela das datas ficam lado a lado (o Histórico do aluno na largura toda). */
const LARGURA_LADO_A_LADO = 960;
/**
 * Colunas da tabela das datas: cada valor ("100,0 cm" em mono cabe; no par o cabeçalho é só "Direito"/"Esquerdo", para os
 * dois caberem em 390 junto da data), a medida sozinha (o nome inteiro no cabeçalho) e o teto da data (data e ⓘ).
 */
const LARGURA_DO_LADO = 84;
const LARGURA_DO_VALOR = 120;
const LARGURA_DA_DATA = 160;
/** Coluna do lado no resumo do aluno ("Esquerdo" no rótulo). */
const LARGURA_DO_ROTULO_DO_LADO = 72;

interface Props {
  avaliacoes: AvaliacaoFisica[];
  daEquipe: boolean;
  opcoes: OpcaoDeMedida[];
  campo: CampoDaMedida;
  aoEscolher: (c: CampoDaMedida) => void;
  series: SeriesDaEvolucao;
  verPar: boolean;
  aoVerPar: (v: boolean) => void;
  /** Meta efetiva do peso (a cor da variação do aluno em cintura, abdômen e quadril); sem ela, neutro. */
  meta?: MetaDoPeso | null;
  /** Ação ao lado do campo da medida (o "Comparar" do Histórico do aluno, 04/12: no topo do cartão empurrava o período para duas linhas). */
  acao?: ReactNode;
  /** Equipe (14/12): o "Comparar" pequeno no cabeçalho da tabela das datas. */
  comparar?: { aoTocar: () => void; motivo?: string };
}

/**
 * Uma medida por vez ao longo das datas: resumo (última medida e variação), gráfico de segmentos retos sem área (só os
 * pontos medidos, nunca interpolado) e a lista de todas as datas ("—" na que não teve a medida). Braço, coxa e
 * panturrilha podem mostrar direito (linha contínua, azul) e esquerdo (tracejada, violeta) juntos; onde os dois lados
 * coincidem, os marcadores se afastam um pouco e o balão traz os dois valores (`dominio/ladosDoGrafico`). Valores no azul
 * de indicador. No Histórico do aluno (28/11), sem o bloco "Histórico" da equipe: a variação segue a regra do Peso ("Desde
 * a anterior" e "Desde a primeira", com a cor da meta só onde a avaliação a tem). Limpeza de 04/12, só no aluno: o resumo
 * vira uma tabelinha (uma linha por lado, ou uma só com o selo "Direito e esquerdo iguais", e aí o gráfico tem uma linha
 * só), o esquerdo é contínuo com marcador quadrado e a legenda fica no topo, a escala fica só no eixo e a observação abre
 * dentro da tabela das datas. A equipe continua como era. Bloco largo: gráfico e tabela lado a lado.
 */
export function EvolucaoDaMedida({ avaliacoes, daEquipe, opcoes, campo, aoEscolher, series, verPar, aoVerPar, meta, acao, comparar }: Props) {
  const { preferencias, identificacao } = useTema();
  const azul = useDestaques().azul.cor;
  const violeta = identificacao.VIOLETA.cor;
  const [largura, setLargura] = useState(0);
  // Lado a lado, a tabela das datas tem a altura da coluna do gráfico e rola por dentro (14/12: sem área morta embaixo).
  const [alturaDoGrafico, setAlturaDoGrafico] = useState<number | null>(null);
  const { a, b, par, nome } = series;
  const grafico = graficoDaMedida(Math.max(a.pontos.length, b?.pontos.length ?? 0), preferencias.graficos);
  const escala = escalaDoGrafico([...a.pontos, ...(b?.pontos ?? [])].map((p) => p.valor));
  // Uma série só chega aqui (mesma origem e unidade).
  const u = rotuloDaUnidade(avaliacoes[0] ?? {});
  const legenda = textoDaEscala(escala, u);
  const qtd = (n: number) => (n === 1 ? '1 data' : `${n} datas`);
  const descricao = b
    ? `Gráfico de ${a.rotulo} (${qtd(a.pontos.length)}) e ${b.rotulo.toLowerCase()} (${qtd(b.pontos.length)}). ${legenda}`
    : `Gráfico de ${nome} com ${qtd(a.pontos.length)}. ${legenda}`;
  // Uma regra de data para o eixo e o balão: dd/mm, com o ano quando as datas do gráfico (as duas séries) abrangem mais de um.
  const formatar = formatadorDeDatas([...a.pontos, ...(b?.pontos ?? [])].map((p) => p.data));
  const comoPontos = (ps: { data: string; valor: number }[]) => ps.map((p) => ({ rotulo: formatar(p.data), valor: p.valor, data: p.data }));
  const deslocamento = b ? deslocamentoDosLados(a.pontos, b.pontos) : null;
  const iguais = b ? ladosIguaisEmTodas(a.pontos, b.pontos) : false;
  // No ponto em que os dois lados coincidem, o balão (de qualquer dos dois marcadores) traz os dois valores.
  const dicaDoPar = (s: 'A' | 'B', i: number) => {
    if (!b || !deslocamento || ((s === 'A' ? deslocamento.a[i] : deslocamento.b[i]) ?? 0) === 0) return null;
    const ponto = (s === 'A' ? a.pontos : b.pontos)[i];
    const outro = (s === 'A' ? b.pontos : a.pontos).find((p) => p.data === ponto.data);
    if (!outro) return null;
    const [direito, esquerdo] = s === 'A' ? [ponto, outro] : [outro, ponto];
    return linhasDaDicaDosDoisLados(ponto.data, { rotulo: a.rotulo, valor: direito.valor }, { rotulo: b.rotulo, valor: esquerdo.valor }, u);
  };
  const lado = largura >= LARGURA_LADO_A_LADO;
  // Só na ficha (texto A, 14/12): a tabela das datas na altura do gráfico, rolando por dentro. O Histórico do aluno continua
  // com as duas colunas da altura da maior (09/12) e o "Mostrar todas".
  const rolar = daEquipe && lado && grafico !== 'desligado';
  const resumo = (titulo: string, c: CampoDaMedida) => <Resumo titulo={titulo} resumo={resumoDaMedida(avaliacoes, c)} azul={azul} />;
  // Aluno com os dois lados iguais em todas as datas: um resumo e uma linha só no gráfico (a outra ficaria exatamente embaixo).
  const umLadoSo = !daEquipe && iguais;
  const serieDoGrafico = b && !umLadoSo ? b : null;
  const linhasDoResumo = (): LinhaDoResumo[] => {
    const linha = (rotulo: string | null, c: CampoDaMedida) => ({ rotulo, resumo: resumoDaMedida(avaliacoes, c), variacoes: variacoesDaMedida(avaliacoes, c, meta) });
    if (!b) return [linha(null, campo)];
    if (umLadoSo) return [linha(null, par?.direita.campo ?? campo)];
    return [linha('Direito', par?.direita.campo ?? campo), linha('Esquerdo', par?.esquerda.campo ?? campo)];
  };
  // Iguais no aluno: o balão de cada ponto (só a linha do direito) traz os dois lados.
  const dicaDosIguais = (i: number) => (umLadoSo && b
    ? linhasDaDicaDosDoisLados(a.pontos[i].data, { rotulo: a.rotulo, valor: a.pontos[i].valor }, { rotulo: b.rotulo, valor: b.pontos[i]?.valor ?? a.pontos[i].valor }, u)
    : null);

  return (
    <View style={estilos.bloco} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {/* Campo e interruptor não esticam na tela larga (4.10): param na largura de formulário. Na equipe (14/12), o resumo
          em mini cartões fica na mesma linha, à direita; sem largura, tudo empilha. */}
      <View style={daEquipe ? estilos.topoDaEquipe : null}>
      <View style={[estilos.escolha, daEquipe ? estilos.escolhaDaEquipe : null]}>
        <View style={acao ? estilos.escolhaComAcao : null}>
          <View style={acao ? estilos.campoDaEscolha : null}>
            {opcoes.length > 1 ? (
              <EscolhaSuspensa rotulo="Medida" valor={campo} opcoes={opcoes} aoMudar={aoEscolher} titulo="Escolher a medida"
                semBusca={opcoes.length <= OPCOES_PARA_BUSCAR} rotuloDaBusca="Buscar medida" textoVazio="Nenhuma medida encontrada." />
            ) : (
              <Texto variante="bloco">{nome}</Texto>
            )}
          </View>
          {acao ?? null}
        </View>
        {par && daEquipe ? (
          <View style={estilos.parComDica}>
            <View style={estilos.encolhe}>
              <Interruptor rotulo="Direito e esquerdo juntos" valor={verPar} aoMudar={aoVerPar} />
            </View>
            <DicaDeTexto rotulo="Sobre direito e esquerdo juntos" texto="Direito em linha contínua, esquerdo em linha tracejada, na mesma escala." />
          </View>
        ) : par ? (
          <Interruptor rotulo={`${par.direita.rotulo} e ${par.esquerda.rotulo.toLowerCase()} juntos`} valor={verPar} aoMudar={aoVerPar} />
        ) : null}
      </View>
      {/* Anuncia a troca de medida sem mover o foco (WCAG 4.1.3). */}
      {daEquipe ? (
        <View accessibilityLiveRegion="polite" style={estilos.resumos}>
          {b ? (
            <>
              {resumo(a.rotulo, par?.direita.campo ?? campo)}
              {resumo(b.rotulo, par?.esquerda.campo ?? campo)}
            </>
          ) : (
            resumo(nome, campo)
          )}
        </View>
      ) : null}
      </View>
      {series.semOutroLado ? <Texto variante="pequeno">{series.semOutroLado}</Texto> : null}

      {daEquipe ? null : (
        <View accessibilityLiveRegion="polite" style={estilos.resumoDoAluno}>
          {umLadoSo ? <Selo texto="Direito e esquerdo iguais" /> : null}
          <ResumoDoAluno nome={b ? `${a.rotulo} e ${b.rotulo.toLowerCase()}` : nome} linhas={linhasDoResumo()} azul={azul} />
        </View>
      )}

      <View style={lado ? [estilos.ladoALado, rolar ? estilos.ladoALadoDaEquipe : null] : estilos.bloco}>
        <View testID="coluna-do-grafico" style={lado ? estilos.colunaDoGrafico : estilos.bloco} onLayout={(e) => setAlturaDoGrafico(e.nativeEvent.layout.height)}>
          {grafico === 'linha' || grafico === 'ponto' ? (
            <GraficoLinha
              // Medida ou modo par novos montam o gráfico de novo: o balão e o ponto ativo não passam de uma medida para outra.
              key={`${campo}-${b ? 'par' : 'um'}`}
              pontos={comoPontos(a.pontos)}
              unidade={u}
              cor={azul}
              descricao={iguais ? `${descricao} ${TEXTO_LADOS_IGUAIS}.` : descricao}
              semUltimo
              segmentos="retos"
              semArea
              destacarUltimo
              escala={escala}
              // Aluno: a escala fica só no eixo (as duas pontas rotuladas pela `escala`) e na descrição para o leitor de tela.
              rotuloA={serieDoGrafico ? a.rotulo : undefined}
              serieB={serieDoGrafico ? { pontos: comoPontos(serieDoGrafico.pontos), cor: violeta, rotulo: serieDoGrafico.rotulo } : undefined}
              estiloDaSerieB={daEquipe ? 'tracejada' : 'quadrado'}
              // Equipe (14/12): a legenda no canto superior direito, com o selo dos lados iguais (explica a sobreposição).
              legendaNoTopo={daEquipe ? 'direita' : true}
              aoLadoDaLegenda={daEquipe && iguais && serieDoGrafico ? <Selo texto={TEXTO_LADOS_IGUAIS} Icone={Info} pilula /> : undefined}
              deslocamentoDoPonto={deslocamento && serieDoGrafico ? (s, i) => (s === 'A' ? deslocamento.a[i] : deslocamento.b[i]) ?? 0 : undefined}
              textoDaDica={(_p, i, s) => dicaDosIguais(i) ?? dicaDoPar(s, i)
                ?? (s === 'B' && b ? linhasDaDica(b.pontos, i, b.rotulo, formatar, u) : linhasDaDica(a.pontos, i, b ? a.rotulo : undefined, formatar, u))}
            />
          ) : null}
          {daEquipe && grafico === 'ponto' ? <Texto variante="pequeno">Com uma data só, o gráfico mostra o ponto; a linha aparece a partir de duas datas.</Texto> : null}
          {grafico === 'desligado' ? <Texto variante="pequeno">{daEquipe ? TEXTO_GRAFICOS_DESLIGADOS : TEXTO_GRAFICOS_DESLIGADOS_ALUNO}</Texto> : null}
        </View>
        <View style={lado ? [estilos.colunaDaTabela, rolar && alturaDoGrafico ? { height: alturaDoGrafico } : null] : estilos.bloco}>
          <DatasDaMedida key={campo} avaliacoes={avaliacoes} series={series} campo={campo} azul={azul} comObservacao={!daEquipe}
            rolar={rolar} comparar={comparar} />
        </View>
      </View>
    </View>
  );
}

function UltimaMedida({ ultima, azul }: { ultima: NonNullable<ResumoDaMedida['ultima']>; azul: string }) {
  return (
    <View style={estilos.numero}>
      <Texto variante="pequeno">Última medida</Texto>
      <Texto variante="numero" numerico cor={azul}>{ultima.texto}</Texto>
      <Texto variante="pequeno">em {ultima.dataCompleta}</Texto>
    </View>
  );
}

/** Equipe: "Última medida" e "Variação" desde a primeira data; com um registro só, diz isso em vez de inventar variação. */
function Resumo({ titulo, resumo, azul }: { titulo: string; resumo: ResumoDaMedida; azul: string }) {
  const { cores } = useTema();
  const { ultima, variacao } = resumo;
  if (!ultima) return null;
  const corDaVariacao = !variacao ? cores.textoSuave : variacao.direcao === 'aumento' || variacao.direcao === 'reducao' ? azul : variacao.direcao === 'igual' ? cores.texto : cores.textoSuave;
  return (
    <View testID="resumo-da-medida" style={[estilos.resumo, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
      <Texto variante="rotulo" cor={cores.texto}>{titulo}</Texto>
      <View style={estilos.numeros}>
        <UltimaMedida ultima={ultima} azul={azul} />
        <View style={estilos.numero}>
          <Texto variante="pequeno">Variação</Texto>
          {variacao ? (
            <>
              <Texto variante="numero" numerico cor={corDaVariacao}>{variacao.texto}</Texto>
              <Texto variante="pequeno">{resumo.desde}</Texto>
            </>
          ) : (
            <Texto variante="suave">Um registro só: a variação aparece a partir de duas datas.</Texto>
          )}
        </View>
      </View>
    </View>
  );
}

interface LinhaDoResumo { rotulo: string | null; resumo: ResumoDaMedida; variacoes: VariacoesDaMedida }

/**
 * Aluno (04/12): o resumo numa tabelinha, uma linha por lado (ou uma só, sem a coluna do lado): Última · Desde a anterior
 * · Desde a primeira. A última em azul e maior; a variação com seta e sinal na cor da meta só em cintura, abdômen e quadril
 * (neutro no resto, no zero e sem meta). As datas de referência ficam no que o leitor de tela ouve (a tabela das datas e o
 * gráfico já as mostram). Uma data só: "Primeira", pequeno. "Desde a primeira" só aparece quando alguma linha a tem
 * (com duas datas, a anterior já é a primeira).
 */
function ResumoDoAluno({ nome, linhas, azul }: { nome: string; linhas: LinhaDoResumo[]; azul: string }) {
  const { cores, fatorTexto } = useTema();
  const validas = linhas.filter((l) => l.resumo.ultima && l.variacoes.tipo !== 'semMedida');
  if (!validas.length) return null;
  const comLado = validas.some((l) => l.rotulo);
  const comPrimeira = validas.some((l) => l.variacoes.tipo === 'comAnterior' && l.variacoes.primeira);
  const colunaDoLado = { width: escalar(LARGURA_DO_ROTULO_DO_LADO, fatorTexto) };
  const titulos = ['Última', ROTULO_DESDE_A_ANTERIOR, ...(comPrimeira ? [ROTULO_DESDE_A_PRIMEIRA] : [])];
  return (
    <View role="table" accessibilityLabel={`Resumo de ${nome.toLowerCase()}`} style={estilos.resumoTabela}>
      <View role="row" style={estilos.resumoLinha}>
        {comLado ? <View role="columnheader" aria-label="Lado" style={colunaDoLado} /> : null}
        {titulos.map((t) => (
          <View key={t} role="columnheader" style={estilos.resumoCelula}><Texto variante="pequeno">{t}</Texto></View>
        ))}
      </View>
      {validas.map((l) => {
        const v = l.variacoes;
        const anterior = v.tipo === 'comAnterior' ? v.anterior : null;
        const primeira = v.tipo === 'comAnterior' ? v.primeira : null;
        const ultima = l.resumo.ultima as NonNullable<ResumoDaMedida['ultima']>;
        return (
          <View key={l.rotulo ?? 'medida'} role="row" style={estilos.resumoLinha}>
            {comLado ? <View role="rowheader" style={colunaDoLado}><Texto variante="rotulo" cor={cores.texto}>{l.rotulo}</Texto></View> : null}
            <View role="cell" style={estilos.resumoCelula} aria-label={`${ultima.texto}, em ${ultima.dataCompleta}`}>
              <Texto variante="bloco" numerico cor={azul}>{ultima.texto}</Texto>
            </View>
            <View role="cell" style={estilos.resumoCelula} aria-label={anterior ? anterior.falado : 'primeira medida'}>
              {anterior
                ? <Texto variante="pequeno" numerico cor={corDoTom(anterior.tom, cores)} style={estilos.forte}>{anterior.texto}</Texto>
                : <Texto variante="pequeno">{v.tipo === 'primeira' ? v.texto : ''}</Texto>}
            </View>
            {comPrimeira ? (
              <View role="cell" style={estilos.resumoCelula} aria-label={primeira ? primeira.falado : undefined}>
                {primeira ? <Texto variante="pequeno" numerico cor={corDaVariacao(primeira.tom, cores)}>{primeira.texto}</Texto> : null}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

interface LinhaDeData { id: string; data: string; a: number | null; b: number | null; observacao: string | null }

/**
 * Todas as datas, da mais nova à mais antiga; a que não teve a medida mostra "—" (texto suave). Tabela compacta (28/11): os
 * valores em mono, à direita, em colunas de largura fixa junto da data, em vez de espalhados pela largura do cartão. A
 * observação só aparece no Histórico do aluno (`comObservacao`; na ficha ela já está no histórico da equipe): um ícone de
 * nota ao lado da data, só onde há texto, que abre a observação DENTRO da tabela, numa faixa logo abaixo da linha (04/12:
 * o balão por cima cobria a linha de baixo). Várias podem ficar abertas.
 */
function DatasDaMedida({ avaliacoes, series, campo, azul, comObservacao, rolar, comparar }: {
  avaliacoes: AvaliacaoFisica[]; series: SeriesDaEvolucao; campo: CampoDaMedida; azul: string; comObservacao: boolean;
  /** Lado a lado: todas as datas, rolando por dentro na altura do gráfico (sem "Mostrar todas"). */
  rolar: boolean;
  comparar?: Props['comparar'];
}) {
  const { cores, bordas, fatorTexto, modo, preferencias } = useTema();
  // `rolagemNaAlturaDoVizinho`: a tabela tem a altura do gráfico ao lado de propósito (14/12); o guarda `rolagem-interna.ts` a pula.
  const barraFina = { dataSet: { rolagemFina: modo === 'ESCURO' && !preferencias.barrasEscuras ? 'clara' : 'tema', rolagemNaAlturaDoVizinho: 'sim' } } as object;
  const [todas, setTodas] = useState(false);
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(new Set());
  const alternar = (id: string) => setAbertas((atual) => {
    const nova = new Set(atual);
    if (!nova.delete(id)) nova.add(id);
    return nova;
  });
  const { b, par } = series;
  const u = rotuloDaUnidade(avaliacoes[0] ?? {});
  const campoA = b && par ? par.direita.campo : campo;
  const linhasA = serieDaMedida(avaliacoes, campoA).linhas;
  const linhasB = b && par ? serieDaMedida(avaliacoes, par.esquerda.campo).linhas : null;
  const observacoes = new Map(avaliacoes.map((av) => [av.id, av.observacao]));
  const linhas: LinhaDeData[] = linhasA.map((l, i) => ({
    id: l.id, data: l.data, a: l.valor, b: linhasB?.[i]?.valor ?? null, observacao: comObservacao ? (observacoes.get(l.id) ?? null) : null,
  }));
  const visiveis = todas || rolar ? linhas : linhas.slice(0, DATAS_DA_MEDIDA);
  // No par, "Direito"/"Esquerdo" no cabeçalho e o nome inteiro para o leitor de tela.
  const titulos = b ? [{ curto: 'Direito', nome: series.a.rotulo }, { curto: 'Esquerdo', nome: b.rotulo }] : [{ curto: series.nome, nome: series.nome }];
  const valor = { width: escalar(b ? LARGURA_DO_LADO : LARGURA_DO_VALOR, fatorTexto), alignItems: 'flex-end' as const };
  const data = { width: escalar(LARGURA_DA_DATA, fatorTexto), flexShrink: 1, minWidth: 0 };
  const celula = (v: number | null) => (
    <Texto numerico style={[estilos.forte, estilos.textoADireita]} cor={v === null ? cores.textoSuave : azul}>{v === null ? '—' : `${cmParaTela(v)} ${u}`}</Texto>
  );
  return (
    <>
      <View role="table" accessibilityLabel={`${b ? `${series.a.rotulo} e ${b.rotulo.toLowerCase()}` : series.nome} por data`}
        style={[estilos.tabela, rolar ? estilos.tabelaQueRola : null, { borderWidth: bordas.bloco, borderColor: cores.divisor }]}>
        {comparar ? (
          // O "Comparar" no topo da tabela, à direita (14/12): fora das linhas e das colunas, que ficam como eram.
          <View style={[estilos.barraDaTabela, { backgroundColor: cores.superficie3, borderTopLeftRadius: RAIO - bordas.bloco, borderTopRightRadius: RAIO - bordas.bloco }]}>
            <Botao rotulo="Comparar" tipo="secundario" tamanho="pequeno" aoTocar={comparar.aoTocar}
              desabilitado={!!comparar.motivo} motivo={comparar.motivo} />
          </View>
        ) : null}
        <View role="row" style={[estilos.linha, estilos.cabecalho, { backgroundColor: cores.superficie3, borderColor: cores.bordaCampo },
          comparar ? null : { borderTopLeftRadius: RAIO - bordas.bloco, borderTopRightRadius: RAIO - bordas.bloco }]}>
          <View role="columnheader" style={data}><Texto variante="secao">Data</Texto></View>
          {titulos.map((t) => (
            <View key={t.nome} role="columnheader" aria-label={`${t.nome} (${u})`} style={valor}>
              <Texto variante="secao" style={estilos.textoADireita}>{t.curto}</Texto>
            </View>
          ))}
        </View>
        <ScrollView style={rolar ? estilos.corpoQueRola : null} scrollEnabled={rolar} {...(rolar ? barraFina : {})}>
        {visiveis.map((l, i) => {
          const aberta = !!l.observacao && abertas.has(l.id);
          const divisoria = i < visiveis.length - 1 ? { borderBottomWidth: 1, borderColor: cores.divisor } : null;
          return (
            <View key={l.id} style={divisoria}>
              <View role="row" style={estilos.linha}>
                <View role="cell" style={[data, estilos.data]}>
                  {l.observacao ? (
                    // A data inteira é o alvo (a altura da linha, ≥ 44 px), com o ícone pequeno ao lado: cabe em 390 sem quebrar.
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Observação de ${dataParaTela(l.data)}`}
                      // `aria-expanded` direto, como no `CabecalhoDeGrupo`: só o `accessibilityState` não chega ao DOM na web.
                      aria-expanded={aberta}
                      accessibilityState={{ expanded: aberta }}
                      onPress={() => alternar(l.id)}
                      // `hovered` só existe na web (react-native-web): retorno ao passar o mouse, sem ser o único caminho.
                      style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [estilos.dataComNota, {
                        opacity: pressed ? 0.7 : 1,
                        backgroundColor: hovered ? cores.superficie3 : 'transparent',
                      }]}>
                      <Texto numerico style={estilos.forte}>{dataParaTela(l.data)}</Texto>
                      <MessageSquareText size={14} color={aberta ? cores.texto : cores.textoSuave} aria-hidden />
                    </Pressable>
                  ) : (
                    <Texto numerico style={estilos.forte}>{dataParaTela(l.data)}</Texto>
                  )}
                </View>
                <View role="cell" style={valor}>{celula(l.a)}</View>
                {b ? <View role="cell" style={valor}>{celula(l.b)}</View> : null}
              </View>
              {aberta ? (
                <View role="row" style={estilos.textoDaNota}>
                  <View role="cell" style={estilos.celulaDaNota}><Texto variante="suave">{l.observacao}</Texto></View>
                </View>
              ) : null}
            </View>
          );
        })}
        </ScrollView>
      </View>
      {!rolar && linhas.length > DATAS_DA_MEDIDA ? (
        <Botao rotulo={todas ? 'Mostrar só as últimas' : `Mostrar todas as datas (${linhas.length})`} tipo="fantasma" aoTocar={() => setTodas((v) => !v)} />
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  escolha: { gap: espaco(1.5), maxWidth: LARGURA_FORMULARIO },
  topoDaEquipe: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(2) },
  escolhaDaEquipe: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0, maxWidth: 420 },
  parComDica: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  encolhe: { flex: 1, minWidth: 0 },
  resumos: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: espaco(1.5), flexGrow: 1, flexShrink: 1, flexBasis: 320, minWidth: 0 },
  // Mini cartão de resumo (14/12): o poço do cartão, como os indicadores dentro de um `Cartao`.
  resumo: { flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0, maxWidth: 360, gap: espaco(0.5), borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  numero: { flexGrow: 1, flexBasis: 120, minWidth: 0, gap: 2 },
  forte: { fontFamily: fontes.semi },
  // Lado a lado, as duas colunas da altura da maior: a tabela das datas cresce até a base do gráfico com a legenda (09/12,
  // regra "sem faixa vazia embaixo das colunas"; antes ela acabava ~40 px antes). Empilhados, o `flexGrow` dela não faz nada.
  ladoALado: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(3) },
  // Ficha (14/12): a coluna do gráfico com a própria altura (medida) e a tabela com essa altura, rolando por dentro; esticar a
  // linha faria a coluna do gráfico crescer até a tabela inteira e a medida nunca encolheria.
  ladoALadoDaEquipe: { alignItems: 'flex-start' },
  colunaDoGrafico: { flex: 1, minWidth: 0, gap: espaco(1.5) },
  colunaDaTabela: { flexShrink: 0, gap: espaco(1.5) },
  // Sem `overflow: hidden`: o cabeçalho arredonda sozinho os cantos de cima.
  tabela: { alignSelf: 'flex-start', maxWidth: '100%', borderRadius: RAIO, flexGrow: 1 },
  tabelaQueRola: { flex: 1, minHeight: 0 },
  corpoQueRola: { flex: 1, minHeight: 0 },
  barraDaTabela: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: espaco(1), paddingTop: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), paddingHorizontal: espaco(1.5), minHeight: 48 },
  dataComNota: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', columnGap: espaco(0.5), minHeight: ALVO_TOQUE, borderRadius: 6, marginHorizontal: -espaco(0.5), paddingHorizontal: espaco(0.5) },
  // A observação aberta ocupa a largura que a tabela já tem (largura 0 + mínimo 100%): um texto longo não alarga a tabela.
  textoDaNota: { width: 0, minWidth: '100%' },
  celulaDaNota: { paddingHorizontal: espaco(1.5), paddingBottom: espaco(1.5) },
  resumoDoAluno: { gap: espaco(1), alignItems: 'flex-start' },
  resumoTabela: { alignSelf: 'stretch', maxWidth: LARGURA_FORMULARIO, gap: espaco(0.5) },
  resumoLinha: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1.5) },
  resumoCelula: { flex: 1, minWidth: 0 },
  escolhaComAcao: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: espaco(1.5) },
  campoDaEscolha: { flexGrow: 1, flexShrink: 1, flexBasis: 200, minWidth: 0 },
  cabecalho: { alignItems: 'flex-end', borderBottomWidth: 1, paddingVertical: espaco(1) },
  data: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.5) },
  textoADireita: { textAlign: 'right' },
});
