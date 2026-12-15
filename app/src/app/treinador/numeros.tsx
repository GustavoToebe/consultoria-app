import { useFocusEffect } from 'expo-router';
import { ClipboardCheck, Clock, Hourglass, Inbox, UserCheck, Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { numerosDaConsultoria } from '../../api/rotas';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { nomeDoMes } from '../../dominio/agendaCalendario';
import { percentualParaTela } from '../../dominio/financeiro';
import { SEM_DADO } from '../../dominio/formatos';
import { tomDoUsoPorContagem } from '../../dominio/minhaConta';
import { rotuloDoMesNumerico } from '../../dominio/mesDaCompetencia';
import { escalar } from '../../dominio/preferencias';
import { baseDoPercentualNoPrazo, contagemParaTela, DEFINICOES_DOS_NUMEROS, fraseDoTermo, linhasDaEquipe, MARCA_PARCIAL, mesAtual, mesesSemDadoNoInicio, motivoSemAtualizacoes, paraRevisarDaEquipe, percentualNoPrazo, REGRA_ALUNOS_ATIVOS, REGRA_ATUALIZACOES, REGRA_DA_EQUIPE, REGRA_DA_EQUIPE_ATUALIZACOES, resumoDasAtualizacoes, TERMOS_DA_EQUIPE, TERMOS_DOS_MESES, textoDoResumo, totalDoMes, type LinhaDaTabelaDaEquipe, type TermoDosNumeros } from '../../dominio/numeros';
import { espaco, fontes, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { ICONE_DO_SELO } from '../../treinador/iconesDosSelos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { Cabecalho } from '../../ui/Cabecalho';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { CartaoDeIndicador, type EstadoDoIndicador } from '../../ui/CartaoDeIndicador';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Esqueleto } from '../../ui/Esqueleto';
import { corDoNumero } from '../../ui/indicador';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { GlossarioDeMetricas, type MetricaDoGlossario } from '../../ui/GlossarioDeMetricas';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { Selo } from '../../ui/Selo';
import { Tabela } from '../../ui/Tabela';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

/**
 * Números da consultoria: só contagens dos últimos 6 meses (`GET /numeros`, `PAINEL_VER`, a guarda é `podeAcessarTela`).
 * Sem nome nem id de aluno. Valor que a API manda nulo aparece como "—" (nunca zero inventado); o mês corrente vem marcado
 * "até hoje" porque ainda não terminou. A tabela da equipe (supervisão, D1 e D16) só aparece quando a API a manda (com
 * `EQUIPE_LER`, D17): uma linha por membro ativo e "Sem responsável", só contagens, nunca nome nem id de aluno.
 * Números (19/11): indicadores no topo (só números que a tabela já mostra), duas colunas ("Mês a mês" e "Equipe hoje", com a
 * mesma altura) e mês em MM/AAAA. "Como contamos" (14/12) é o glossário de métricas numa linha própria embaixo, na largura
 * toda, recolhido (abrir não estica uma coluna só); cada cartão e tabela tem o ⓘ com a mesma definição.
 */
export default function NumerosDoTreinador() {
  const numeros = useCarregar('numeros', () => numerosDaConsultoria());
  const { recarregar } = numeros;
  useFocusEffect(useCallback(() => { recarregar(); }, [recarregar]));
  const [mesesVazios, setMesesVazios] = useState(false);

  const meses = numeros.dados?.meses;
  const temMeses = !!meses && meses.length > 0;
  const resumo = meses ? resumoDasAtualizacoes(meses) : null;
  // Uma tabela só, um mês por linha e o mais recente em cima (antes eram duas tabelas com a coluna do mês repetida).
  const linhasTodas = meses ? [...meses].reverse() : [];
  // Os meses sem dado do começo (os mais antigos, embaixo) ficam recolhidos até "Mostrar meses sem dados (N)".
  const semDado = meses ? mesesSemDadoNoInicio(meses) : 0;
  const linhas = mesesVazios ? linhasTodas : linhasTodas.slice(0, linhasTodas.length - semDado);
  const equipe = linhasDaEquipe(numeros.dados);
  const atual = meses ? mesAtual(meses) : null;
  const { width } = useWindowDimensions();
  const { bordas, fatorTexto } = useTema();
  // Texto maior pede tabela mais larga para os cabeçalhos não se encostarem.
  const minimoDosMeses = escalar(LARGURA_DA_TABELA, fatorTexto);
  const minimoDaEquipe = escalar(LARGURA_DA_EQUIPE, fatorTexto);
  // Medido no contêiner, não na janela: o menu lateral come parte da largura.
  const { largura: larguraDasColunas, aoMedir } = useFaixaDeLargura();
  // A largura da tabela da equipe, para saber se ela está em cartões (o mesmo limite da `Tabela`): no cartão o nome quebra
  // em linhas (no celular não há a dica do mouse); na tabela fica numa linha só, com reticências.
  const [larguraDaEquipe, setLarguraDaEquipe] = useState(0);
  const equipeEmCartoes = larguraDaEquipe > 0 && larguraDaEquipe < minimoDaEquipe;
  // Lado a lado só se as duas colunas, tirados o recuo e a borda de cada cartão (os do `Cartao` no PC), ainda forem
  // tabela; a esquerda leva a parte da largura proporcional ao mínimo dela, e a direita fica com o resto.
  const folga = 2 * (RECUO_DO_CARTAO + bordas.bloco);
  const minimoDaDireita = minimoDaEquipe;
  const livre = larguraDasColunas - ESPACO_ENTRE;
  const ladoALado = temMeses && !!equipe && livre >= minimoDosMeses + minimoDaDireita + 2 * folga;
  const esquerda = ladoALado ? { width: Math.floor(livre * (minimoDosMeses + folga) / (minimoDosMeses + minimoDaDireita + 2 * folga)) } : null;

  const percentual = atual ? percentualNoPrazo(atual) : null;
  const paraRevisar = paraRevisarDaEquipe(equipe);
  // A API manda nulo no mês sem atualização contável e a quem não pode vê-las: o cartão diz qual dos dois (01/12).
  const { pode } = useSessao();
  const motivoDoMes = atual ? motivoSemAtualizacoes(atual, pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER')) : undefined;
  // O mês por extenso nos títulos (02/12): o cartão conta só o mês atual, e a "Equipe hoje" soma também os anteriores.
  const nomeDoMesAtual = atual ? nomeDoMes(Number(atual.mes.slice(5, 7))) : '';
  const noMes = nomeDoMesAtual ? `em ${nomeDoMesAtual}` : 'no mês atual';

  return <Tela bordas={['top']} folga={width >= LARGURA_MENU_LATERAL ? espaco(3.5) : undefined}>
    <Cabecalho titulo="Números" mostrarMarca="celular"
      descricao={equipe ? 'Contagens da consultoria nos últimos 6 meses e da equipe hoje.' : 'Contagens da consultoria nos últimos 6 meses.'} />
    {numeros.erro ? <MensagemErro texto={textoDoErro(numeros.erro)} erro={numeros.erro} tentarDeNovo={recarregar} /> : null}
    {numeros.carregando && !meses ? <Esqueleto /> : null}
    {meses && meses.length === 0 ? <Vazio titulo="Sem números ainda" texto="Quando houver alunos e atualizações, as contagens aparecem aqui." /> : null}
    {/* Quatro por linha, 2 + 2 ou 1 (a mesma grade da Visão geral do Financeiro); "Para revisar" só existe com a equipe. */}
    {/* Largura (07/12, regra "sem faixa vazia", design 4.19): sem o teto de 1440, a tela ocupa a área toda ao lado do menu;
        indicadores e colunas vão até a borda, e as bordas direitas coincidem porque os dois blocos têm a largura toda. */}
    {temMeses ? <GradeDeIndicadores minimo={211}>
      <CartaoDeIndicador rotulo="Alunos ativos hoje" valor={contagemParaTela(atual?.alunosAtivos)} estado={estadoDe(atual?.alunosAtivos)} ajuda={REGRA_ALUNOS_ATIVOS} />
      <CartaoDeIndicador rotulo={`No prazo ${noMes}`} valor={percentualParaTela(percentual)} tom="sucesso"
        estado={percentual === null ? 'indisponivel' : percentual === 0 ? 'zero' : 'valor'}
        motivo={motivoDoMes} ajuda={REGRA_ATUALIZACOES}
        detalhe={atual ? baseDoPercentualNoPrazo(atual) : null} />
      <CartaoDeIndicador rotulo={`Atrasadas ${noMes}`} valor={contagemParaTela(atual?.atualizacoesAtrasadas)} tom="perigo"
        estado={estadoDe(atual?.atualizacoesAtrasadas)} motivo={motivoDoMes} ajuda={REGRA_ATUALIZACOES}
        detalhe={nomeDoMesAtual ? `Só as com prazo em ${nomeDoMesAtual}` : 'Só as com prazo neste mês'} />
      {equipe ? <CartaoDeIndicador rotulo="Para revisar" valor={contagemParaTela(paraRevisar)} tom="atencao"
        estado={estadoDe(paraRevisar)} detalhe="Hoje, somando a equipe" ajuda={fraseDoTermo('Para revisar')} /> : null}
    </GradeDeIndicadores> : null}
    {/* A mesma árvore empilhada e lado a lado (só o estilo muda): as tabelas não remontam ao trocar de modo. Empilhado, a
        ordem é Mês a mês, Equipe hoje; o glossário vem depois, numa linha própria. */}
    {temMeses || equipe ? <View onLayout={aoMedir} style={[estilos.colunas, ladoALado ? estilos.ladoALado : null]}>
      {temMeses ? <View style={[estilos.coluna, esquerda]}>
        <Cartao style={ladoALado ? estilos.esticado : undefined} titulo="Mês a mês" descricao={`Do mês atual para o mais antigo. ${LEGENDA}`}
          aoLadoDoTitulo={<DicaDeTexto rotulo="Sobre Mês a mês" texto={`${REGRA_ALUNOS_ATIVOS} ${REGRA_ATUALIZACOES}`} />}>
          <Tabela rotulo="Alunos ativos e atualizações de cada mês" larguraMinima={minimoDosMeses} linhas={linhas} chave={m => m.mes} colunas={[
            // O mês que ainda não terminou leva o selo neutro "até hoje" (com ícone, como os selos do estilo novo); o selo
            // desce para a linha de baixo, então a coluna do mês cede espaço a "Atualizações", a palavra mais longa.
            { chave: 'mes', titulo: 'Mês', principal: true, render: m => <View style={estilos.mes}>
              <Texto numerico>{rotuloDoMesNumerico(m.mes)}</Texto>
              {m.parcial ? <Selo texto={MARCA_PARCIAL} tipo="neutro" Icone={ICONE_DO_SELO.neutro} /> : null}
            </View> },
            { chave: 'ativos', titulo: 'Alunos ativos', alinhar: 'direita', render: m => <Contagem valor={m.alunosAtivos} /> },
            { chave: 'prazo', titulo: 'No prazo', alinhar: 'direita', render: m => <Contagem valor={m.atualizacoesNoPrazo} /> },
            { chave: 'atrasadas', titulo: 'Atrasadas', alinhar: 'direita', render: m => <Contagem valor={m.atualizacoesAtrasadas} /> },
            { chave: 'total', titulo: 'Atualizações', flex: 1.2, alinhar: 'direita', render: m => <Contagem valor={totalDoMes(m)} /> },
          ]} />
          {semDado > 0 ? (
            <View style={estilos.mostrarMeses}>
              <Botao tipo="fantasma" tamanho="pequeno" aoTocar={() => setMesesVazios((v) => !v)}
                rotulo={mesesVazios ? `Esconder meses sem dados (${semDado})` : `Mostrar meses sem dados (${semDado})`} />
            </View>
          ) : null}
          {resumo ? <Texto variante="suave">{textoDoResumo(resumo)}</Texto> : null}
        </Cartao>
      </View> : null}
      <View style={[estilos.coluna, ladoALado ? estilos.direita : null]}>
        {equipe ? <Cartao style={ladoALado ? estilos.esticado : undefined} titulo="Equipe hoje" descricao="Situação de hoje, não o histórico mês a mês: alunos ativos de cada membro, com o limite ao lado. Só contagens."
          aoLadoDoTitulo={<DicaDeTexto rotulo="Sobre Equipe hoje" texto={`${REGRA_DA_EQUIPE} ${REGRA_DA_EQUIPE_ATUALIZACOES}`} />}>
          {/* As colunas das tabelas do Financeiro: o nome com flex 2 e mínimo, os números com flex 1 à direita, vão de 24. */}
          <View onLayout={(e) => setLarguraDaEquipe(e.nativeEvent.layout.width)}>
          <Tabela rotulo="Alunos e atualizações de cada membro da equipe" larguraMinima={minimoDaEquipe} vao={VAO} alinharLinhas="topo"
            linhas={equipe} chave={l => l.chave} colunas={[
              { chave: 'nome', titulo: 'Membro', principal: true, flex: 2, minimo: MINIMO_DO_NOME, render: l => <NomeDoMembro nome={l.nome} umaLinha={!equipeEmCartoes} /> },
              // O selo "Acima do limite" desce para baixo do número quando a coluna aperta.
              { chave: 'alunos', titulo: 'Alunos ativos / limite', alinhar: 'direita', minimo: MINIMO_DO_LIMITE, render: l => <AlunosELimite linha={l} /> },
              { chave: 'atrasadas', titulo: 'Atrasadas', alinhar: 'direita', render: l => <Contagem valor={l.atrasadas} atraso tabular /> },
              { chave: 'revisar', titulo: 'Para revisar', alinhar: 'direita', render: l => <Contagem valor={l.paraRevisar} tabular /> },
            ]} />
          </View>
        </Cartao> : null}
      </View>
    </View> : null}
    {temMeses || equipe ? <GlossarioDeMetricas titulo="Como contamos" chave="numeros"
      metricas={[...(temMeses ? TERMOS_DOS_MESES : []), ...(equipe ? TERMOS_DA_EQUIPE : [])].map(metricaDo)} /> : null}
  </Tela>;
}

/**
 * Abaixo desta largura (da própria tabela, no texto padrão) as linhas de "Mês a mês" viram cartões. Com 480,
 * "Atualizações" e "Atrasadas" ainda não se encostam no cabeçalho.
 */
const LARGURA_DA_TABELA = 480;
/** Membro: flex 2 e no mínimo 220 px (o nome corta com reticências), como o nome do aluno nas tabelas do Financeiro. */
const MINIMO_DO_NOME = 220;
/** "Alunos ativos / limite" não encolhe abaixo disto: "4 / sem limite" cabe numa linha. */
const MINIMO_DO_LIMITE = 140;
/** Vão entre as colunas da equipe (o das tabelas do Financeiro). */
const VAO = 24;
/**
 * Abaixo desta largura a tabela da equipe vira cartões: o nome e o limite nos mínimos, "Atrasadas" e "Para revisar" com
 * 100, os três vãos e os 24 de recuo da linha. Lado a lado com "Mês a mês" precisa de um contêiner de uns 1245 px
 * (480 + 656, os recuos e bordas dos dois cartões e o vão; janela de uns 1550 com o menu aberto): 1920 e 1600 ficam em
 * duas colunas, 1440 e 1280 empilham.
 */
const LARGURA_DA_EQUIPE = MINIMO_DO_NOME + MINIMO_DO_LIMITE + 2 * 100 + 3 * VAO + 24;
/** Ícone de cada termo do "Como contamos" (14/12): o mesmo assunto do cartão ou da coluna. */
const ICONES_DOS_NUMEROS: Record<TermoDosNumeros, MetricaDoGlossario['icone']> = {
  'Alunos ativos no fim do mês': Users,
  'Atualização no prazo': UserCheck,
  Atrasada: Clock,
  Equipe: Inbox,
  'Na equipe, atrasadas': Hourglass,
  'Para revisar': ClipboardCheck,
};
function metricaDo(termo: TermoDosNumeros): MetricaDoGlossario {
  return { ...DEFINICOES_DOS_NUMEROS.find((d) => d.termo === termo)!, icone: ICONES_DOS_NUMEROS[termo] };
}
/** O mesmo espaço entre blocos da `Tela`. */
const ESPACO_ENTRE = espaco(3);
/** Recuo interno do `Cartao` a partir de 768 px de janela (lado a lado só acontece no PC). */
const RECUO_DO_CARTAO = espaco(2.5);

/** Legenda da tabela mensal (no próprio grupo, P5): o mês corrente é parcial e "—" (sem dado ou sem permissão) não é zero. */
const LEGENDA = `Mês atual: dados até hoje. ${SEM_DADO} = sem dado no mês, não é zero.`;

/** Estado do cartão de indicador: sem dado é indisponível ("—", nunca zero), zero fica sem tom. */
function estadoDe(v: number | null | undefined): EstadoDoIndicador {
  return typeof v !== 'number' ? 'indisponivel' : v === 0 ? 'zero' : 'valor';
}

/**
 * Contagem tabular: "—" (sem dado) e zero em tom secundário, o resto em `texto`; com `atraso`, o número acima de zero vai
 * em `perigo` (`corDoNumero`), só na tabela de hoje: o histórico mensal é número geral e fica neutro.
 */
function Contagem({ valor, atraso = false, tabular = false }: { valor: number | null | undefined; atraso?: boolean; tabular?: boolean }) {
  const { cores } = useTema();
  const texto = contagemParaTela(valor);
  const situacao = texto === SEM_DADO || texto === '0' ? 'zero' : atraso ? 'atraso' : 'geral';
  // `tabular` (Equipe hoje, 14/12): a fonte do app com algarismos de largura igual, não a mono.
  return <Texto numerico={!tabular} style={tabular ? estilos.tabular : undefined} cor={corDoNumero(cores, situacao)}>{texto}</Texto>;
}

/**
 * Na tabela, o nome numa linha só, com reticências; o leitor de tela lê o texto inteiro e, na web, o nome completo fica
 * também na dica do mouse (o react-native-web não repassa `title`, então vai direto no elemento). No cartão, inteiro.
 */
function NomeDoMembro({ nome, umaLinha }: { nome: string; umaLinha: boolean }) {
  const comDica = (el: View | null) => {
    if (Platform.OS === 'web' && el && 'setAttribute' in el && typeof el.setAttribute === 'function') el.setAttribute('title', nome);
  };
  return <View ref={comDica}><Texto numberOfLines={umaLinha ? 1 : undefined}>{nome}</Texto></View>;
}

/**
 * Alunos ativos do membro e o limite (14/12): o número na fonte do app com algarismos tabulares e, ao lado, o chip "sem
 * limite" (neutro) ou "de 200" na cor da barra de uso da Assinatura (a mesma regra, importada). "Sem responsável" não tem
 * limite: só o número.
 */
function AlunosELimite({ linha }: { linha: LinhaDaTabelaDaEquipe }) {
  const alunos = contagemParaTela(linha.alunosAtivos);
  const tom = typeof linha.limite === 'number' ? tomDoUsoPorContagem(linha.alunosAtivos, linha.limite) : null;
  return <View style={estilos.alunos} accessible accessibilityLabel={linha.limite === undefined ? alunos
    : linha.limite === null ? `${alunos}, sem limite` : `${alunos} de ${contagemParaTela(linha.limite)}`}>
    <Texto style={estilos.tabular}>{alunos}</Texto>
    {linha.limite === null ? <Selo texto="sem limite" tipo="neutro" pilula /> : null}
    {typeof linha.limite === 'number' ? <Selo texto={`de ${contagemParaTela(linha.limite)}`} tipo={tom ?? 'neutro'} pilula /> : null}
  </View>;
}

const estilos = StyleSheet.create({
  colunas: { gap: ESPACO_ENTRE, width: '100%' },
  // Lado a lado as duas colunas ficam na altura da mais alta (sem faixa vazia, 09/12): na mais curta, o cartão da tabela
  // ("Mês a mês" ou "Equipe hoje") cresce até a base; "Como contamos" continua logo abaixo da "Equipe hoje".
  ladoALado: { flexDirection: 'row', alignItems: 'stretch' },
  coluna: { gap: ESPACO_ENTRE },
  esticado: { flexGrow: 1 },
  direita: { flex: 1, minWidth: 0 },
  mostrarMeses: { alignItems: 'flex-start' },
  tabular: { fontFamily: fontes.medio, fontVariant: ['tabular-nums'] },
  mes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  // O número e o selo à direita da célula; na coluna apertada o selo quebra para baixo, também à direita.
  alunos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1) },
});
