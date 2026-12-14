import { useFocusEffect } from 'expo-router';
import { CalendarRange, Filter, Receipt, Scale } from 'lucide-react-native';
import { Children, isValidElement, useCallback, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { painelFinanceiro, visaoGeralDoFinanceiro } from '../../api/rotas';
import {
  ATALHOS_DE_PERIODO, cartoesDoPainel, DEFINICOES_DO_PAINEL, hojeEmBrasilia, inadimplenciaParaTela, LIMITES_DOS_DADOS,
  liquidoParaTela, NOTA_VENCEU_NO_PERIODO, periodoDoPainel, rotuloDaForma, serieDoGrafico, valorEQuantidadeParaTela, venceuNoPeriodoParaTela,
  type AtalhoDePeriodo, type CartaoDoPainel, NOTA_CONSIDERA_GERADAS,
} from '../../dominio/financeiro';
import { FOLGA_DO_CARTAO } from '../../dominio/colunasDosLembretes';
import { LARGURA_COLUNA_DE_APOIO, PROPORCAO_DA_PRINCIPAL, quebrasNaColunaDeApoio, visaoGeralComColunaDeApoio } from '../../dominio/colunasDaVisaoGeral';
import { DESCRICAO_ENCERRARAM, grupoEncerraramSemRenovar, TITULO_ENCERRARAM, type GrupoEncerraram } from '../../dominio/encerraramSemRenovar';
import { centavosParaTela, dataParaTela } from '../../dominio/formatos';
import { rotuloDoMesNumerico } from '../../dominio/mesDaCompetencia';
import { contagemParaTela } from '../../dominio/numeros';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FORMULARIO } from '../../tema/tokens';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { CamposEmLinha } from '../../ui/CamposEmLinha';
import { Cartao } from '../../ui/Cartao';
import { CartaoDeIndicador, type TomDoIndicador } from '../../ui/CartaoDeIndicador';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { GraficoBarras } from '../../ui/GraficoBarras';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Tabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { EscolhaResponsabilidade, type Responsabilidade } from '../EscolhaResponsabilidade';
import { InadimplentesPorAluno } from './InadimplentesPorAluno';
import { ResultadoDoMes } from './ResultadoDoMes';

/**
 * Visão geral do financeiro (`GET /financeiro/painel`, só `FINANCEIRO_LER`). Todo número vem pronto da API em centavos;
 * a tela só formata. Valor nulo aparece como "—" (nunca zero inventado). Inadimplência, previsto e atrasado
 * "consideram as cobranças já geradas". O líquido é "indisponível": nenhuma taxa é descontada nem estimada.
 * Ordem do uso: os números do período, quem está com cobrança vencida (a lista que pede ação), o mês a mês (recebido e
 * movimento), renovações, próximos recebimentos e líquido, o resultado do mês, as quebras (forma e plano) e o "como
 * calculamos". Blocos da mesma linha dividem a largura medida (`LinhaDeBlocos`); sem largura, empilham nessa ordem.
 */
export function VisaoGeral({ escopo, aoMudarEscopo }: {
  escopo: Responsabilidade;
  aoMudarEscopo: (v: Responsabilidade) => void;
}) {
  const [atalho, setAtalho] = useState<AtalhoDePeriodo>('6m');
  const periodo = useMemo(() => periodoDoPainel(atalho, hojeEmBrasilia()), [atalho]);
  const meus = escopo === 'meus';
  const painel = useCarregar(`painel|${periodo.de}|${periodo.ate}|${meus}`, () => painelFinanceiro({ ...periodo, meus }));
  // A rota segue o escopo (não filtra por período). Falhar aqui não derruba a tela; o cartão só fica de fora.
  const renovacoes = useCarregar(`visao-geral-financeiro|${meus}`, () => visaoGeralDoFinanceiro({ meus }));
  const { recarregar: recarregarPainel } = painel;
  const { recarregar: recarregarRenovacoes } = renovacoes;
  const dados = painel.dados;
  // Voltando da ficha ou de outra tela, os números são buscados de novo (a lista de inadimplentes recarrega sozinha).
  useFocusEffect(useCallback(() => { recarregarPainel(); recarregarRenovacoes(); }, [recarregarPainel, recarregarRenovacoes]));
  const { largura: larguraDaVisao, aoMedir: aoMedirVisao } = useFaixaDeLargura();
  const comApoio = visaoGeralComColunaDeApoio(larguraDaVisao);
  // Alturas da inadimplência (com a lista) e das previsões, para escolher a coluna das quebras (`quebrasNaColunaDeApoio`).
  const [alturaDaInadimplencia, setAlturaDaInadimplencia] = useState(0);
  const [alturaDasPrevisoes, setAlturaDasPrevisoes] = useState(0);
  const quebrasNoApoio = comApoio && quebrasNaColunaDeApoio(alturaDaInadimplencia, alturaDasPrevisoes);
  // Uma baixa ou renegociação na lista muda os números do período e o cartão "Vencidas": o painel é buscado de novo.
  const inadimplencia = dados ? (
    <>
      <Inadimplencia painel={dados.inadimplencia} venceuNoPeriodo={dados.cartoes.venceuNoPeriodo} />
      <InadimplentesPorAluno meus={meus} aoMudar={recarregarPainel} />
    </>
  ) : null;
  const mensal = dados ? (
    <LinhaDeBlocos nome="mensal" minimo={MINIMO_MENSAL} preencher={quebrasNoApoio}>
      <Cartao titulo="Recebido e previsto por mês" descricao={`O previsto ${NOTA_CONSIDERA_GERADAS}.`} style={estilos.esticar}>
        {dados.serie.length === 0 ? <Texto variante="suave">Nenhum valor recebido ou previsto no período.</Texto> : <GraficoBarras barras={serieDoGrafico(dados.serie)} />}
      </Cartao>
      <Cartao titulo="Movimento de alunos" descricao="Contratações novas e encerradas em cada mês." style={estilos.esticar}>
        {dados.movimentoDeAlunos.length === 0 ? <Texto variante="suave">Nenhuma contratação nova ou encerrada no período.</Texto> : (
          <Tabela rotulo="Movimento de alunos por mês" linhas={dados.movimentoDeAlunos} chave={(m) => m.mes} larguraMinima={300} colunas={[
            { chave: 'mes', titulo: 'Mês', principal: true, flex: 1.4, render: (m) => <Texto numerico>{rotuloDoMesNumerico(m.mes)}</Texto> },
            { chave: 'novas', titulo: 'Novas', alinhar: 'direita', render: (m) => <Texto numerico>{contagemParaTela(m.contratacoesNovas)}</Texto> },
            { chave: 'encerradas', titulo: 'Encerradas', alinhar: 'direita', render: (m) => <Texto numerico>{contagemParaTela(m.contratacoesEncerradas)}</Texto> },
          ]} />
        )}
      </Cartao>
    </LinhaDeBlocos>
  ) : null;
  const previsoes = dados ? (
    <LinhaDeBlocos nome="previsoes" minimo={comApoio ? Infinity : MINIMO_CARTAO}>
      {/* Trocar o escopo muda a chave e o `useCarregar` guarda os dados do escopo anterior até a resposta: sem esta guarda, o número do outro escopo apareceria como o deste. */}
      {!renovacoes.dadosDeOutraChave && renovacoes.dados ? (
        <Cartao titulo="Renovações próximas" descricao="Contratações ativas com o fim do ciclo nos próximos 40 dias." style={estilos.esticar}>
          <CamposEmLinha>
            <CampoLeitura rotulo="Para renovar" numerico
              valor={`${renovacoes.dados.renovacoesProximasCount} ${renovacoes.dados.renovacoesProximasCount === 1 ? 'plano' : 'planos'}`} />
            <CampoLeitura rotulo="Valor dessas renovações" valor={centavosParaTela(renovacoes.dados.renovacoesProximasCentavos)} numerico />
            <CampoLeitura rotulo="Projeção anual" valor={centavosParaTela(renovacoes.dados.projecaoAnualCentavos)} numerico />
          </CamposEmLinha>
          <EncerraramSemRenovar grupo={grupoEncerraramSemRenovar(renovacoes.dados)} />
        </Cartao>
      ) : null}
      <Cartao titulo="Próximos recebimentos" descricao={`O previsto ${NOTA_CONSIDERA_GERADAS}.`} style={estilos.esticar}>
        {/* Base maior que a padrão (150): numa terça parte da linha "R$ 450,00 (3 cobranças)" quebrava; assim os dois
            empilham ali e só ficam lado a lado com o cartão na largura toda. */}
        <CamposEmLinha minimo={200}>
          <CampoLeitura rotulo="Próximos 7 dias" valor={valorEQuantidadeParaTela(dados.proximosRecebimentos.em7Dias)} numerico />
          <CampoLeitura rotulo="Próximos 30 dias" valor={valorEQuantidadeParaTela(dados.proximosRecebimentos.em30Dias)} numerico />
        </CamposEmLinha>
      </Cartao>
      <Liquido liquido={dados.liquido} />
    </LinhaDeBlocos>
  ) : null;
  // O resultado do mês não acompanha o filtro de período: a pílula junto ao título diz isso antes da descrição.
  const resultado = dados ? (
    <ResultadoDoMes resultado={dados.resultadoDoMes} somenteMeus={dados.somenteMeus} periodo="Mês atual" style={comApoio && !quebrasNoApoio ? estilos.esticar : null} />
  ) : null;
  const quebras = dados ? (
    <LinhaDeBlocos nome="quebras" minimo={quebrasNoApoio ? Infinity : MINIMO_TABELA} preencher={comApoio}>
      <Cartao titulo="Por forma de pagamento" style={estilos.esticar}>
        {dados.porForma.length === 0 ? <Texto variante="suave">Nenhum pagamento recebido no período.</Texto> : (
          <Tabela rotulo="Recebido por forma de pagamento" linhas={dados.porForma} chave={(f) => f.forma} larguraMinima={300} colunas={[
            { chave: 'forma', titulo: 'Forma', principal: true, flex: 1.4, render: (f) => <Texto>{rotuloDaForma(f.forma)}</Texto> },
            { chave: 'cobrancas', titulo: 'Cobranças', alinhar: 'direita', render: (f) => <Texto numerico>{contagemParaTela(f.cobrancas)}</Texto> },
            { chave: 'valor', titulo: 'Valor', alinhar: 'direita', largura: 110, render: (f) => <Texto numerico>{centavosParaTela(f.valorCentavos)}</Texto> },
          ]} />
        )}
      </Cartao>
      <Cartao titulo="Por plano" style={estilos.esticar}>
        {dados.porPlano.length === 0 ? <Texto variante="suave">Nenhum pagamento recebido no período.</Texto> : (
          <Tabela rotulo="Recebido por plano" linhas={dados.porPlano} chave={(p) => p.planoId} larguraMinima={300} colunas={[
            { chave: 'plano', titulo: 'Plano', principal: true, flex: 1.4, render: (p) => <Texto numberOfLines={2}>{p.nome}</Texto> },
            { chave: 'cobrancas', titulo: 'Cobranças', alinhar: 'direita', render: (p) => <Texto numerico>{contagemParaTela(p.cobrancas)}</Texto> },
            { chave: 'valor', titulo: 'Valor', alinhar: 'direita', largura: 110, render: (p) => <Texto numerico>{centavosParaTela(p.valorCentavos)}</Texto> },
          ]} />
        )}
      </Cartao>
    </LinhaDeBlocos>
  ) : null;

  return (
    <View style={estilos.coluna} onLayout={aoMedirVisao}>
      <View style={estilos.filtros}>
        <EscolhaResponsabilidade valor={escopo} aoMudar={aoMudarEscopo} />
        <View style={estilos.caber}>
          <Escolha rotulo="Período" opcoes={ATALHOS_DE_PERIODO} valor={atalho} aoMudar={setAtalho} />
        </View>
      </View>
      {painel.erro ? <MensagemErro texto={textoDoErro(painel.erro)} erro={painel.erro} tentarDeNovo={recarregarPainel} /> : null}
      {!dados && painel.carregando ? <Esqueleto /> : null}
      {dados ? (
        <>
          <Texto variante="suave" style={estilos.textoCorrido}>
            {dataParaTela(dados.periodo.de)} a {dataParaTela(dados.periodo.ate)}
            {dados.somenteMeus ? ' · só os seus alunos' : ''}. Onde aparece “—”, o número não está disponível.
          </Texto>
          <GradeDeIndicadores>
            {cartoesDoPainel(dados.cartoes).map((c) => (
              <CartaoDeIndicador key={c.chave} rotulo={c.titulo} valor={c.valor} detalhe={c.detalhe} motivo={c.motivo} nivelDoRotulo={2}
                tom={tomDoIndicador(c)} estado={c.enfase === 'zero' || c.enfase === 'indisponivel' ? c.enfase : 'valor'} />
            ))}
          </GradeDeIndicadores>
          {/* Tela larga (24/11; por proporção em 08/12): com espaço para a coluna de apoio, o que pede ação e o mês a mês ficam
              à esquerda (três partes) e as previsões e o resultado do mês empilham à direita (uma parte), em vez de sobrar uma
              faixa vazia ao lado. As quebras (forma e plano) vão para a coluna mais curta sem elas (09/12, sem faixa embaixo das
              colunas): com a lista de quem deve longa, para a direita (antes a de apoio acabava ~930 px antes); curta, embaixo do
              mês a mês. As duas colunas têm a altura da mais alta e o último bloco de cada uma cresce até a base. */}
          {comApoio ? (
            <View style={estilos.duasColunas} testID="visao-com-coluna-de-apoio">
              <View style={estilos.colunaPrincipal}>
                <View style={estilos.coluna} onLayout={(e) => setAlturaDaInadimplencia(e.nativeEvent.layout.height)}>{inadimplencia}</View>
                {mensal}
                {quebrasNoApoio ? null : quebras}
              </View>
              <View style={estilos.colunaDeApoio}>
                <View onLayout={(e) => setAlturaDasPrevisoes(e.nativeEvent.layout.height)}>{previsoes}</View>
                {resultado}
                {quebrasNoApoio ? quebras : null}
              </View>
            </View>
          ) : (
            <>{inadimplencia}{mensal}{previsoes}{resultado}{quebras}</>
          )}
          <Cartao titulo="Como calculamos estes números" recolhivel recolhido>
            <ComoCalculamos />
          </Cartao>
        </>
      ) : null}
    </View>
  );
}

/**
 * Tom de um número do período (cor como sinal, 25/11: sem azul nem roxo no Financeiro): recebido `sucesso`, a receber
 * `atencao`, vencidas `perigo`; recorrente, pagantes e valor médio ficam neutros (não são situação). A função de cor vem da
 * `enfase` de `cartoesDoPainel`; negativo, zero e "—" saem neutros. Os seis dividem a linha em colunas iguais
 * (`GradeDeIndicadores`): 6, 3 + 3, 2 ou 1.
 */
const TOM_DA_ENFASE: Partial<Record<CartaoDoPainel['enfase'], TomDoIndicador>> = { verde: 'sucesso', ambar: 'atencao', vermelho: 'perigo' };

function tomDoIndicador(c: CartaoDoPainel): TomDoIndicador {
  return TOM_DA_ENFASE[c.enfase] ?? 'neutro';
}

/**
 * Blocos de uma linha, pela largura medida do próprio contêiner (que já desconta o menu lateral): lado a lado e com a
 * mesma largura só quando todos cabem com `minimo` cada; senão um por linha, na mesma ordem. Nunca sobra coluna vazia:
 * dois dividem a linha ao meio e três que não cabem empilham, em vez de deixar um sozinho embaixo. Bloco ausente (`null`)
 * não ocupa lugar. Antes da medida, uma coluna.
 */
function LinhaDeBlocos({ nome, minimo, preencher = false, children }: { nome: string; minimo: number; preencher?: boolean; children: ReactNode }) {
  const { largura, aoMedir } = useFaixaDeLargura();
  const itens = Children.toArray(children);
  const lado = itens.length > 1 && largura >= minimo * itens.length + VAO * (itens.length - 1);
  // `preencher`: último bloco da coluna de apoio ou da principal; a linha cresce até a base da coluna e, empilhada, o último
  // cartão cresce com ela (lado a lado, todos esticam com a linha).
  return (
    <View testID={`linha-${nome}`} onLayout={aoMedir}
      style={[lado ? estilos.linha : null, preencher ? estilos.esticar : null, { gap: VAO }]}>
      {/* Mesma árvore empilhada e lado a lado (a chave é a do filho): mudar de largura não remonta o gráfico nem a tabela. */}
      {itens.map((item, i) => (
        <View key={isValidElement(item) ? item.key : i} testID={`linha-${nome}-${i}`}
          style={lado ? estilos.celula : preencher && i === itens.length - 1 ? estilos.esticar : null}>{item}</View>
      ))}
    </View>
  );
}

/**
 * Corpo de "Como calculamos estes números": um glossário (o nome do indicador em destaque e a explicação embaixo; são
 * definições, não passos, então sem número) em 2 a 4 colunas conforme a largura do cartão e, depois de uma divisória, as
 * regras que valem para vários números ao mesmo tempo.
 */
function ComoCalculamos() {
  const { cores, bordas } = useTema();
  const { largura, aoMedir } = useFaixaDeLargura();
  // A lista dos limites decide as colunas pela área da `Tela` (já medida no 1º desenho; o cartão ocupa a área toda), não
  // pela largura medida aqui, que é 0 até o `onLayout` e faria a lista saltar de 1 coluna para várias.
  const area = useAreaDaTela();
  const colunas = largura >= 2000 ? 4 : largura >= 1200 ? 3 : largura >= LARGURA_GLOSSARIO_DUAS ? 2 : 1;
  const celula = colunas > 1 ? (largura - VAO_GLOSSARIO * (colunas - 1)) / colunas : undefined;
  return (
    <>
      <View testID="glossario" onLayout={aoMedir} style={estilos.glossario}>
        {DEFINICOES_DO_PAINEL.map((d) => (
          <View key={d.termo} style={[estilos.definicao, celula === undefined ? estilos.inteira : { width: celula }]}>
            <Texto variante="subtitulo">{d.termo}</Texto>
            <Texto variante="suave">{d.explicacao}</Texto>
          </View>
        ))}
      </View>
      <View style={{ height: bordas.bloco, backgroundColor: cores.divisor }} />
      <View style={estilos.limites}>
        <Texto variante="subtitulo" nivel={3}>Períodos e limites dos dados</Texto>
        <ListaComIcones itens={LIMITES_COM_ICONE} colunas="auto" larguraDisponivel={Math.max(0, area.largura - FOLGA_DO_CARTAO)} />
      </View>
    </>
  );
}

/**
 * "Encerraram sem renovar": abaixo das renovações, no mesmo cartão e separado por uma divisória. Parcela única que passou do
 * término há até 30 dias; cada linha abre a ficha do aluno e leva o selo âmbar "Encerrado em dd/mm/aaaa". Sem ninguém, não
 * aparece (`grupo` nulo).
 */
function EncerraramSemRenovar({ grupo }: { grupo: GrupoEncerraram | null }) {
  const { cores, bordas } = useTema();
  if (!grupo) return null;
  return (
    <>
      <View style={{ height: bordas.bloco, backgroundColor: cores.divisor }} />
      <View style={estilos.encerraram} testID="encerraram-sem-renovar">
        <View style={estilos.tituloDoGrupo}>
          <Texto variante="subtitulo" nivel={3}>{TITULO_ENCERRARAM}</Texto>
          <Texto variante="suave" numerico>{grupo.resumo}</Texto>
        </View>
        <Texto variante="suave">{DESCRICAO_ENCERRARAM}</Texto>
        <View accessibilityRole="list" accessibilityLabel={TITULO_ENCERRARAM} style={estilos.lista}>
          {grupo.linhas.map((l) => (
            // O selo vai embaixo do valor (e não à direita): no celular, ao lado, ele espremia o nome em três linhas.
            <ItemDeLista key={l.chave} titulo={l.titulo} detalhe={l.detalhe} numerico href={`/treinador/alunos/${l.alunoId}?aba=ficha`} rotulo={l.rotulo}>
              <View style={estilos.seloDoGrupo}><Selo texto={l.selo} tipo="atencao" /></View>
            </ItemDeLista>
          ))}
        </View>
        {grupo.resto > 0 ? <Texto variante="suave">{`e mais ${grupo.resto} ${grupo.resto === 1 ? 'plano' : 'planos'}`}</Texto> : null}
      </View>
    </>
  );
}

/** Líquido: sempre "indisponível" por enquanto. Cartão pequeno, ao lado dos próximos recebimentos: não é um número da tela. */
function Liquido({ liquido }: { liquido: Parameters<typeof liquidoParaTela>[0] }) {
  const l = liquidoParaTela(liquido);
  return (
    <Cartao titulo="Líquido para você" style={estilos.esticar}>
      <Texto variante="bloco">{l.valor}</Texto>
      <Texto variante="suave">{l.detalhe}</Texto>
    </Cartao>
  );
}

/**
 * Inadimplência do período: o percentual e, ao lado, "Venceu neste período" (o vencido em aberto do período, de quanto foi
 * cobrado nele, e quantas cobranças), com a nota que separa esse número do cartão "Vencidas" (todas, de qualquer data; D1 de
 * `docs/planos/inadimplencia.md`). A lista de quem deve vem logo abaixo, no `InadimplentesPorAluno`, que tem outra base.
 */
function Inadimplencia({ painel, venceuNoPeriodo }: {
  painel: Parameters<typeof inadimplenciaParaTela>[0];
  venceuNoPeriodo: Parameters<typeof venceuNoPeriodoParaTela>[1];
}) {
  const i = inadimplenciaParaTela(painel);
  const venceu = venceuNoPeriodoParaTela(painel, venceuNoPeriodo);
  return (
    <Cartao titulo="Inadimplência no período" descricao={i.detalhe}>
      <View style={estilos.resumo} accessible accessibilityLabel={`Inadimplência: ${i.percentual}${venceu ? ` · ${venceu}` : ''}`}>
        <Texto variante="destaque" numerico>{i.percentual}</Texto>
        {venceu ? <Texto numerico>{venceu}</Texto> : null}
      </View>
      {venceu ? <View style={estilos.textoCorrido}><ListaComIcones itens={DO_VENCEU_NO_PERIODO} /></View> : null}
    </Cartao>
  );
}

const VAO = espaco(2);
/**
 * Largura mínima de cada bloco para ficar lado a lado. Mensal: o gráfico vira tabela abaixo de 420 px de desenho
 * (`GraficoBarras`), e 480 por cartão o mantém de pé com o recuo. Tabela das quebras: a `Tabela` empilha abaixo de 300
 * e 372 é a metade da grade de 760 das telas vizinhas (`dominio/grade`). Cartões de resumo (renovações, próximos,
 * líquido): com 360 cada, dois campos ainda cabem lado a lado; em 1280 px de janela (~1000 de conteúdo) os três empilham.
 */
const MINIMO_MENSAL = 480;
const MINIMO_TABELA = 372;
const MINIMO_CARTAO = 360;
/** O glossário passa a duas colunas quando cada uma tem ao menos ~270 px: a explicação não quebra palavra a palavra. */
const LARGURA_GLOSSARIO_DUAS = 560;
const VAO_GLOSSARIO = espaco(3);
/** Os `LIMITES_DOS_DADOS`, na ordem do domínio: geradas, resultado do mês e o filtro "Meus" (14/12, `ui/ListaComIcones`). */
const LIMITES_COM_ICONE = comIcones(LIMITES_DOS_DADOS, [Receipt, Scale, Filter]);
/** A `NOTA_VENCEU_NO_PERIODO`: o que entra neste número e como ele difere do cartão Vencidas. */
const DO_VENCEU_NO_PERIODO = comIcones(NOTA_VENCEU_NO_PERIODO, [CalendarRange, Receipt]);

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  // `stretch`: as duas colunas com a altura da mais alta (o último bloco de cada uma cresce, `preencher`).
  duasColunas: { flexDirection: 'row', alignItems: 'stretch', gap: VAO },
  // Por proporção, sem teto (08/12): a principal com três partes e a de apoio com uma, nunca abaixo do mínimo dela.
  colunaPrincipal: { flex: PROPORCAO_DA_PRINCIPAL, minWidth: 0, gap: espaco(2) },
  colunaDeApoio: { flex: 1, minWidth: LARGURA_COLUNA_DE_APOIO, gap: espaco(2) },
  linha: { flexDirection: 'row', alignItems: 'stretch' },
  celula: { flex: 1, minWidth: 0 },
  resumo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(1.5), rowGap: espaco(0.5) },
  glossario: { flexDirection: 'row', flexWrap: 'wrap', columnGap: VAO_GLOSSARIO, rowGap: espaco(2) },
  definicao: { gap: espaco(0.5) },
  inteira: { width: '100%' },
  limites: { gap: espaco(1.5) },
  textoCorrido: { maxWidth: LARGURA_FORMULARIO },
  filtros: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(3), rowGap: espaco(1.5), alignItems: 'flex-end' },
  caber: { flexShrink: 1, maxWidth: '100%' },
  lista: { gap: espaco(1) },
  esticar: { flexGrow: 1 },
  encerraram: { gap: espaco(1) },
  seloDoGrupo: { flexDirection: 'row', marginTop: espaco(0.5) },
  tituloDoGrupo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: espaco(1), rowGap: espaco(0.25) },
});
