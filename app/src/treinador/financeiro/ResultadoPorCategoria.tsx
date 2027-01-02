import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { ResultadoDoFinanceiro } from '../../api/financeiroTipos';
import { resultadoDoFinanceiro } from '../../api/rotas';
import { paraSetParams } from '../../dominio/filtrosComuns';
import { CHAVES_DO_EXTRATO, comOPeriodoDoExtrato, extratoDaCategoria, extratoParaEndereco, lerExtratoDoEndereco, mesDoResultado } from '../../dominio/filtrosDoFinanceiro';
import { periodoDoMes } from '../../dominio/financeiro';
import { centavosParaTela } from '../../dominio/formatos';
import { rotuloDoMesNumerico } from '../../dominio/mesDaCompetencia';
import {
  comparacao, comparadoCom, linhasDoResultado, mesDoResultadoPorExtenso, nomeDoMesComparado, nomeDoMesDoResultado, opcoesDeComparacao, textoDaComparacao, type LinhaDoResultado,
} from '../../dominio/movimentacoes';
import { mesVizinho } from '../../dominio/seletorDeMes';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { propsDeLink } from '../../ui/propsDeLink';
import { SeletorDeMes } from '../../ui/SeletorDeMes';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { ResumoDeValores, semMoeda } from './ResumoDeValores';

/**
 * Resultado do mês de Movimentações: quanto entrou, quanto saiu, o que sobrou e o que ficou na consultoria, por categoria e ao lado de
 * um mês anterior (sem escolha, o imediato). Tudo somado pela API, pela data em que o dinheiro entrou ou saiu. O mês é o do Extrato (as mesmas chaves do endereço),
 * então trocar de parte não o perde; tocar numa categoria abre o Extrato dela naquele mês. Sem dado é "—", nunca zero.
 */
export function ResultadoPorCategoria({ mudancas }: { /** Sobe quando algo muda fora daqui: busca de novo. */ mudancas: number }) {
  const hoje = useHojeEmBrasilia();
  const filtros = lerExtratoDoEndereco(useLocalSearchParams<Partial<Record<(typeof CHAVES_DO_EXTRATO)[number], string>>>(), hoje);
  const mes = mesDoResultado(filtros, hoje);
  // Quantos meses antes é a comparação: trocar o mês mantém a distância ("o mesmo mês do ano passado").
  const [atras, setAtras] = useState(1);
  const comparado = mesVizinho(mes, -atras);
  const leitura = useCarregar(`resultado|${mes}|${atras}|${mudancas}`, () => resultadoDoFinanceiro(mes, atras > 1 ? comparado : undefined));
  const { recarregar } = leitura;
  useFocusEffect(useCallback(() => { recarregar(); }, [recarregar]));
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;

  const dados = leitura.dados;
  const linhas = dados ? linhasDoResultado(dados) : [];
  const esmaecido = leitura.dadosDeOutraChave ? estilos.esmaecido : null;

  return (
    <View style={estilos.coluna}>
      {dados ? <View style={esmaecido}><Totais dados={dados} /></View> : null}
      <View style={estilos.topo}>
        <SeletorDeMes rotulo="Mês do resultado" escolha={{ mes }} hoje={hoje} ateOMes={hoje.slice(0, 7)} cheio={celular}
          aoEscolher={(e) => router.setParams(paraSetParams(CHAVES_DO_EXTRATO, extratoParaEndereco(comOPeriodoDoExtrato(filtros, e))))} />
        <View style={celular ? estilos.compararCheio : estilos.comparar}>
          <EscolhaSuspensa<number> rotulo="Comparação" titulo="Comparar com" semBusca rotuloFora valor={atras} opcoes={opcoesDeComparacao(mes)} aoMudar={setAtras} />
        </View>
      </View>
      {leitura.erro ? <MensagemErro texto={textoDoErro(leitura.erro)} erro={leitura.erro} tentarDeNovo={recarregar} /> : null}
      {!dados && leitura.carregando ? <Esqueleto /> : null}
      {dados ? (
        <View style={esmaecido}>
          {linhas.length > 0 ? (
            <Cartao titulo={`Resultado de ${nomeDoMesDoResultado(dados.mes)}`} resumo={textoDaComparacao(dados)}>
              <Quadro dados={dados} linhas={linhas} />
            </Cartao>
          ) : dados.totais ? (
            <Vazio titulo="Nada entrou nem saiu" texto={`Sem movimentação em ${mesDoResultadoPorExtenso(dados.mes)} nem em ${nomeDoMesComparado(dados.mes, dados.periodoAnterior.de)}.`} />
          ) : (
            <Vazio titulo="Sem dado deste mês" texto={`A consultoria ainda não usava o app em ${mesDoResultadoPorExtenso(dados.mes)}, e nada foi registrado com essa data.`} />
          )}
        </View>
      ) : null}
    </View>
  );
}

function Totais({ dados: { mes, totais, totaisAnteriores, periodoAnterior } }: { dados: ResultadoDoFinanceiro }) {
  const anterior = nomeDoMesComparado(mes, periodoAnterior.de);
  const parte = (rotulo: string, campo: 'receitasCentavos' | 'despesasCentavos' | 'resultadoCentavos', tom?: 'sucesso' | 'perigo') =>
    ({ rotulo, valorCentavos: totais?.[campo] ?? null, tom, detalhe: totais && totaisAnteriores ? comparadoCom(comparacao(totais[campo], totaisAnteriores[campo]), anterior) : undefined });
  return <ResumoDeValores partes={[parte('Receitas', 'receitasCentavos', 'sucesso'), parte('Despesas', 'despesasCentavos', 'perigo'), parte('Sobrou', 'resultadoCentavos')]} />;
}

/** A conta de cima para baixo, o mês ao lado do anterior; a categoria cadastrada é link para o Extrato dela no mês. */
function Quadro({ dados, linhas }: { dados: ResultadoDoFinanceiro; linhas: readonly LinhaDoResultado[] }) {
  const { cores } = useTema();
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const [mes, anterior] = [nomeDoMesDoResultado(dados.mes), nomeDoMesComparado(dados.mes, dados.periodoAnterior.de)];
  // No alto da coluna não cabe "dezembro de 2025": o ano vira "12/2025".
  const noAlto = anterior === nomeDoMesDoResultado(dados.periodoAnterior.de) ? anterior : rotuloDoMesNumerico(dados.periodoAnterior.de.slice(0, 7));
  const tom = (l: LinhaDoResultado) => (l.tipo === 'retirada' ? cores.atencao : l.grupo === 'RECEITA' ? cores.sucesso : l.grupo === 'DESPESA' ? cores.perigo : cores.texto);
  const comSeta = celular && linhas.some((l) => l.categoriaId);
  return (
    <View role="list" aria-label={`Resultado de ${mesDoResultadoPorExtenso(dados.mes)}`}>
      <View style={[estilos.colunas, celular && estilos.vaoNoCelular]} aria-hidden>
        <Texto variante="pequeno" numberOfLines={1} style={[estilos.valor, celular && estilos.valorNoCelular]}>{mes}</Texto>
        <Texto variante="pequeno" numberOfLines={1} style={[estilos.anterior, celular && estilos.anteriorNoCelular]}>{noAlto}</Texto>
        {comSeta ? <View style={estilos.seta} /> : null}
      </View>
      {linhas.map((l, i) => {
        const categoria = l.tipo === 'categoria';
        // A moeda aparece nos totais; nas categorias e no mês anterior, só o número.
        const atual = centavosParaTela(l.valorCentavos);
        const barra = categoria ? (
          <View style={[estilos.trilho, { backgroundColor: cores.superficie3 }]} aria-hidden>
            <View style={[estilos.barra, { backgroundColor: tom(l), width: `${(l.parte ?? 0) * 100}%` }]} />
          </View>
        ) : null;
        const conteudo = (
          <View style={estilos.textos}>
            <View style={[estilos.nomeEValores, celular && estilos.vaoNoCelular]}>
              <Texto style={[estilos.nome, !categoria && estilos.forte, celular || !categoria ? estilos.nomeLivre : null]}>{l.rotulo}</Texto>
              {celular ? null : <View style={estilos.meio}>{barra}</View>}
              <Texto numerico numberOfLines={1} cor={categoria || l.tipo === 'sobrou' || l.tipo === 'ficou' ? cores.texto : tom(l)}
                style={[estilos.valor, celular && estilos.valorNoCelular, !categoria && estilos.numeroForte]}>{categoria ? semMoeda(atual) : atual}</Texto>
              <Texto numerico numberOfLines={1} variante="pequeno" style={[estilos.anterior, celular && estilos.anteriorNoCelular]}>{semMoeda(centavosParaTela(l.anteriorCentavos))}</Texto>
            </View>
            {celular ? barra : null}
          </View>
        );
        const falada = `${l.rotulo}: ${atual}. ${anterior}: ${centavosParaTela(l.anteriorCentavos)}`;
        const separada = l.tipo === 'grupo' || l.tipo === 'sobrou' || l.tipo === 'retirada' || l.tipo === 'ficou';
        const moldura = [separada && i > 0 ? [estilos.separada, { borderColor: cores.divisor }] : null, l.tipo === 'sobrou' ? [estilos.faixa, { backgroundColor: cores.superficie2 }] : null];
        if (!l.categoriaId) {
          return (
            <View key={i} role="listitem" aria-label={falada} style={[estilos.linha, moldura]}>
              {conteudo}
              {comSeta ? <View style={estilos.seta} /> : null}
            </View>
          );
        }
        const href: Href = { pathname: '/treinador/financeiro', params: { aba: 'lancamentos', ...extratoParaEndereco(extratoDaCategoria(l.categoriaId, periodoDoMes(dados.mes))) } };
        return (
          <View key={i} role="listitem" style={moldura}>
            {/* Um passo do histórico, para o voltar trazer o Resultado de volta. */}
            <Pressable accessibilityRole="link" accessibilityLabel={`${falada}. Ver no Extrato`} {...propsDeLink(href, () => router.push(href))}
              style={(e) => [estilos.linha, sobre(e) ? { backgroundColor: cores.sobre } : null]}>
              {conteudo}
              {celular ? <View style={estilos.seta}><ChevronRight size={16} color={cores.textoSuave} aria-hidden /></View> : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  comparar: { width: 280 },
  compararCheio: { width: '100%' },
  esmaecido: { opacity: 0.6 },
  colunas: { flexDirection: 'row', justifyContent: 'flex-end', gap: espaco(1.5), paddingBottom: espaco(0.5) },
  linha: { minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(0.5) },
  separada: { borderTopWidth: 1, marginTop: espaco(0.5), paddingTop: espaco(0.5) },
  // A faixa sobra para os lados; o texto segue alinhado com as outras linhas.
  faixa: { marginHorizontal: -espaco(1), paddingHorizontal: espaco(1) },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  nomeEValores: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  nome: { width: 176 },
  nomeLivre: { flex: 1, width: 'auto', minWidth: 0 },
  meio: { flex: 1, minWidth: 0 },
  forte: { fontFamily: fontes.semi },
  // Largura mínima, não fixa: a coluna alinha e o valor grande empurra a barra ou o nome em vez de sair cortado.
  valor: { minWidth: 136, flexShrink: 0, textAlign: 'right' },
  valorNoCelular: { minWidth: 112 },
  // Com valor na casa dos milhões, "Despesas" ainda cabe inteira em 390 px.
  vaoNoCelular: { gap: espaco(1) },
  anterior: { minWidth: 104, flexShrink: 0, textAlign: 'right' },
  anteriorNoCelular: { minWidth: 76 },
  // A mesma fonte dos números das categorias, para as casas alinharem na coluna.
  numeroForte: { fontFamily: fontes.monoSemi },
  trilho: { height: 8, borderRadius: 4, overflow: 'hidden' },
  barra: { height: 8, borderRadius: 4 },
  seta: { width: 16 },
});
