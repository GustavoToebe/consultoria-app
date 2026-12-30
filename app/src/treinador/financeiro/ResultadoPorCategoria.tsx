import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { ChevronRight, Download, FileDown } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { ResultadoDoFinanceiro } from '../../api/financeiroTipos';
import { exportarResultadoDoFinanceiro, resultadoDoFinanceiro } from '../../api/rotas';
import { paraSetParams } from '../../dominio/filtrosComuns';
import { CHAVES_DO_EXTRATO, comOPeriodoDoExtrato, extratoDaCategoria, extratoParaEndereco, lerExtratoDoEndereco, mesDoResultado } from '../../dominio/filtrosDoFinanceiro';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { centavosParaTela } from '../../dominio/formatos';
import {
  comparacao, diferencaParaTela, linhasDoResultado, mesDoResultadoPorExtenso, nomeDoCsvDoResultado, textoDaComparacao, type LinhaDoResultado,
} from '../../dominio/movimentacoes';
import { mesPorExtenso } from '../../dominio/seletorDeMes';
import { imprimir } from '../../pdf/imprimir';
import { logoComoDataUri } from '../../pdf/logo';
import { documentoResultado } from '../../pdf/pdfResultado';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Incompleto, MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { NoPlano } from '../../ui/NoPlano';
import { propsDeLink } from '../../ui/propsDeLink';
import { SeletorDeMes } from '../../ui/SeletorDeMes';
import { sobre } from '../../ui/sobre';
import { Tabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { baixarCsv } from './baixarCsv';
import { ResumoDeValores } from './ResumoDeValores';

/**
 * Resultado do mês de Movimentações: quanto entrou, quanto saiu e o que sobrou, por categoria e ao lado do mês anterior. Tudo somado
 * pela API, pela data em que o dinheiro entrou ou saiu. O mês é o do Extrato (as mesmas chaves do endereço), então trocar de parte não
 * o perde; tocar numa categoria abre o Extrato dela naquele mês. Sem dado é "—", nunca zero.
 */
export function ResultadoPorCategoria() {
  const hoje = hojeEmBrasilia();
  const filtros = lerExtratoDoEndereco(useLocalSearchParams<Partial<Record<(typeof CHAVES_DO_EXTRATO)[number], string>>>(), hoje);
  const mes = mesDoResultado(filtros, hoje);
  const leitura = useCarregar(`resultado|${mes}`, () => resultadoDoFinanceiro(mes));
  const { recarregar } = leitura;
  useFocusEffect(useCallback(() => { recarregar(); }, [recarregar]));
  const { marca } = useSessao();
  const { avisar } = useAviso();
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const [gerando, setGerando] = useState<'csv' | 'pdf' | null>(null);
  // O erro é do mês em que nasceu: trocar de mês o tira.
  const [falha, setFalha] = useState<{ mes: string; erro: unknown } | null>(null);

  const dados = leitura.dados;
  const linhas = dados ? linhasDoResultado(dados) : [];
  const gerar = async (tipo: 'csv' | 'pdf', fazer: () => Promise<void>) => {
    setGerando(tipo);
    setFalha(null);
    try {
      await fazer();
      if (tipo === 'csv') avisar('Arquivo gerado.', 'sucesso');
    } catch (erro) {
      setFalha({ mes, erro });
    } finally {
      setGerando(null);
    }
  };
  const csv = () => gerar('csv', async () => baixarCsv(nomeDoCsvDoResultado(mes), await exportarResultadoDoFinanceiro(mes)));
  const pdf = () => gerar('pdf', async () => {
    if (!marca) return;
    // Trocou de mês e tocou antes de a tela carregar: o PDF é do mês escolhido, não do que ainda está à vista.
    const resultado = dados?.mes === mes ? dados : await resultadoDoFinanceiro(mes);
    await imprimir(documentoResultado({ marca, logoDataUri: await logoComoDataUri(marca), resultado, emitidoEm: new Date() }));
  });
  const doBotao = { tipo: 'secundario' as const, desabilitado: gerando !== null, style: celular ? estilos.metade : undefined };

  return (
    <View style={estilos.coluna}>
      <View style={estilos.topo}>
        <SeletorDeMes rotulo="Mês do resultado" escolha={{ mes }} hoje={hoje} ateOMes={hoje.slice(0, 7)} cheio={celular}
          aoEscolher={(e) => router.setParams(paraSetParams(CHAVES_DO_EXTRATO, extratoParaEndereco(comOPeriodoDoExtrato(filtros, e))))} />
        {linhas.length > 0 ? (
          <View style={[estilos.acoes, celular ? estilos.linhaToda : null]}>
            <Botao rotulo="Baixar CSV" Icone={Download} carregando={gerando === 'csv'} aoTocar={() => void csv()} {...doBotao} />
            {marca ? <NoPlano funcionalidade="PDF"><Botao rotulo="Baixar PDF" Icone={FileDown} carregando={gerando === 'pdf'} aoTocar={() => void pdf()} {...doBotao} /></NoPlano> : null}
          </View>
        ) : null}
      </View>
      {falha?.mes === mes ? <MensagemErro texto={`O arquivo não foi gerado. ${textoDoErro(falha.erro)}`} /> : null}
      {leitura.erro ? <MensagemErro texto={textoDoErro(leitura.erro)} erro={leitura.erro} tentarDeNovo={recarregar} /> : null}
      {!dados && leitura.carregando ? <Esqueleto /> : null}
      {dados ? (
        <View style={[estilos.coluna, leitura.dadosDeOutraChave ? estilos.esmaecido : null]}>
          <Totais dados={dados} />
          <Incompleto texto={textoDaComparacao(dados)} />
          {linhas.length > 0 ? (
            <Cartao titulo="Por categoria" descricao="Pela data em que o dinheiro entrou ou saiu, com as taxas nas despesas. Toque numa categoria para ver as movimentações dela no Extrato.">
              {celular ? <Lista dados={dados} linhas={linhas} /> : <Comparada dados={dados} linhas={linhas} />}
            </Cartao>
          ) : dados.totais ? (
            <Vazio titulo="Nada entrou nem saiu" texto={`Sem movimentação em ${mesDoResultadoPorExtenso(dados.mes)} nem no mês anterior.`} />
          ) : (
            <Vazio titulo="Sem dado deste mês" texto={`A consultoria ainda não usava o app em ${mesDoResultadoPorExtenso(dados.mes)}, e nada foi registrado com essa data.`} />
          )}
        </View>
      ) : null}
    </View>
  );
}

function Totais({ dados: { totais, totaisAnteriores } }: { dados: ResultadoDoFinanceiro }) {
  const parte = (rotulo: string, campo: 'receitasCentavos' | 'despesasCentavos' | 'resultadoCentavos', tom?: 'sucesso' | 'perigo') =>
    ({ rotulo, valorCentavos: totais?.[campo] ?? null, tom, detalhe: totais && totaisAnteriores ? diferencaParaTela(comparacao(totais[campo], totaisAnteriores[campo])) : undefined });
  return <ResumoDeValores partes={[parte('Receitas', 'receitasCentavos', 'sucesso'), parte('Despesas', 'despesasCentavos', 'perigo'), parte('Resultado', 'resultadoCentavos')]} />;
}

interface PropsDasLinhas { dados: ResultadoDoFinanceiro; linhas: readonly LinhaDoResultado[] }

/** O link da categoria: um passo do histórico, para o voltar trazer o Resultado de volta. */
const linkDoExtrato = (mes: string, categoriaId: string) => {
  const href: Href = { pathname: '/treinador/financeiro', params: { aba: 'lancamentos', ...extratoDaCategoria(mes, categoriaId) } };
  return propsDeLink(href, () => router.push(href));
};
const falada = (l: LinhaDoResultado, dados: ResultadoDoFinanceiro) =>
  `${l.rotulo}: ${centavosParaTela(l.valorCentavos)}. ${mesPorExtenso(dados.periodoAnterior.de)}: ${centavosParaTela(l.anteriorCentavos)}. Diferença: ${diferencaParaTela(l)}`;

/** PC: uma tabela só, na ordem da conta; os totais em semi negrito e as categorias recuadas. */
function Comparada({ dados, linhas }: PropsDasLinhas) {
  const { cores } = useTema();
  const valor = (texto: (l: LinhaDoResultado) => string) => function Valor(l: LinhaDoResultado) { return <Texto numerico style={[estilos.direita, l.tipo === 'categoria' ? null : estilos.numeroForte]}>{texto(l)}</Texto>; };
  return (
    <Tabela rotulo={`Resultado de ${mesDoResultadoPorExtenso(dados.mes)}`} linhas={linhas} chave={(l) => String(linhas.indexOf(l))} vao={espaco(2)}
      colunas={[
        { chave: 'categoria', titulo: 'Categoria', flex: 2, principal: true, render: (l) => (l.categoriaId ? (
          <Pressable accessibilityRole="link" accessibilityLabel={`${l.rotulo}: ver no Extrato`} {...linkDoExtrato(dados.mes, l.categoriaId)}
            style={(e) => [estilos.link, sobre(e) ? { backgroundColor: cores.sobre } : null]}>
            <Texto style={estilos.sublinhado}>{l.rotulo}</Texto>
          </Pressable>
        ) : <View style={[estilos.celula, l.tipo === 'categoria' ? estilos.recuada : null]}><Texto style={l.tipo === 'categoria' ? null : estilos.forte}>{l.rotulo}</Texto></View>) },
        { chave: 'mes', titulo: mesPorExtenso(dados.mes), minimo: 128, alinhar: 'direita', render: valor((l) => centavosParaTela(l.valorCentavos)) },
        { chave: 'anterior', titulo: mesPorExtenso(dados.periodoAnterior.de), minimo: 128, alinhar: 'direita', render: valor((l) => centavosParaTela(l.anteriorCentavos)) },
        { chave: 'diferenca', titulo: 'Diferença', flex: 1.4, minimo: 144, alinhar: 'direita', render: valor(diferencaParaTela) },
      ]} />
  );
}

/** Celular: uma linha por item, com o mês anterior embaixo; a categoria que abre o Extrato mostra a seta. */
function Lista({ dados, linhas }: PropsDasLinhas) {
  const { cores } = useTema();
  const anterior = mesPorExtenso(dados.periodoAnterior.de).split(' ')[0];
  return (
    <View role="list" aria-label={`Resultado de ${mesDoResultadoPorExtenso(dados.mes)}`}>
      {linhas.map((l, i) => {
        const total = l.tipo !== 'categoria';
        const conteudo = (
          <>
            <View style={estilos.textos}>
              <View style={estilos.nomeEValor}>
                <Texto style={[estilos.nome, total ? estilos.forte : null]}>{l.rotulo}</Texto>
                <Texto numerico style={total ? estilos.numeroForte : null}>{centavosParaTela(l.valorCentavos)}</Texto>
              </View>
              <Texto variante="pequeno">{`${anterior}: ${centavosParaTela(l.anteriorCentavos)}${l.diferencaCentavos === null ? '' : ` · ${diferencaParaTela(l)}`}`}</Texto>
            </View>
            <View style={estilos.seta}>{l.categoriaId ? <ChevronRight size={16} color={cores.textoSuave} aria-hidden /> : null}</View>
          </>
        );
        return (
          <View key={i} role="listitem" style={[estilos.linha, { borderColor: cores.divisor }]}>
            {l.categoriaId ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`${falada(l, dados)}. Ver no Extrato`} {...linkDoExtrato(dados.mes, l.categoriaId)}
                style={(e) => [estilos.corpo, sobre(e) ? { backgroundColor: cores.sobre } : null]}>{conteudo}</Pressable>
            ) : <View style={estilos.corpo}>{conteudo}</View>}
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1.5) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), marginLeft: 'auto' },
  linhaToda: { marginLeft: 0, flexBasis: '100%' },
  metade: { flex: 1 },
  esmaecido: { opacity: 0.6 },
  forte: { fontFamily: fontes.semi },
  // A mesma fonte dos números das categorias, para as casas alinharem na coluna.
  numeroForte: { fontFamily: fontes.monoSemi },
  direita: { textAlign: 'right' },
  celula: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  recuada: { paddingLeft: espaco(2) },
  link: { minHeight: ALVO_TOQUE, justifyContent: 'center', paddingLeft: espaco(2) },
  sublinhado: { textDecorationLine: 'underline' },
  linha: { borderBottomWidth: 1 },
  corpo: { minHeight: ALVO_TOQUE + espaco(1), flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(1) },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  nomeEValor: { flexDirection: 'row', justifyContent: 'space-between', gap: espaco(1.5) },
  nome: { flex: 1, minWidth: 0 },
  seta: { width: 16 },
});
