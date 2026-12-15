import {
  BadgeCheck, CalendarClock, Gift, Hourglass, Inbox, ListX, Minus, Percent, RotateCcw, Signpost, Tag, Timer, Trash2, UserCheck, Users, UserX,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { indicadoresInscricoes } from '../../api/rotas';
import { hojeEmBrasilia } from '../../dominio/agendaPresencial';
import { dataParaTela, SEM_DADO } from '../../dominio/formatos';
import { contagemParaTela } from '../../dominio/numeros';
import { analisesEmUmaLinha, arranjoDosGrupos, MINIMO_DO_CARTAO, VAO_DOS_CARTOES, VAO_DOS_GRUPOS } from '../../dominio/colunasDeInteressados';
import { COMO_CONTAMOS_INTERESSADOS, definicaoDeInteressados, type TermoDeInteressados } from '../../dominio/definicoesDeInteressados';
import { duasColunasCom } from '../../dominio/grade';
import {
  dias,
  intervaloDoPeriodo,
  linhasPorMotivo,
  linhasPorOrigem,
  PERIODOS_DOS_INDICADORES,
  porcentagem,
  type PeriodoDosIndicadores,
} from '../../dominio/inscricoes';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_TEXTO_CORRIDO } from '../../tema/tokens';
import { Cartao } from '../../ui/Cartao';
import { CartaoDeIndicador, type TomDoIndicador } from '../../ui/CartaoDeIndicador';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { GlossarioDeMetricas, type MetricaDoGlossario } from '../../ui/GlossarioDeMetricas';
import { Grade } from '../../ui/Grade';
import { GradeDeIndicadores } from '../../ui/GradeDeIndicadores';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { Tabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';

/** "Limites dos dados": o que os números não mostram. Sem fórmula nem prazo novos (a retenção é a da API). */
const LIMITES_DOS_DADOS: readonly ItemComIcone[] = [
  { icone: Trash2, texto: 'Recusadas e desistências sem atividade há mais de 180 dias são apagadas pela retenção, com o histórico delas, e saem das contas: períodos antigos mostram menos do que houve.' },
  { icone: Tag, texto: 'A origem conta como está registrada hoje: corrigir a origem de uma inscrição muda os períodos em que ela entra.' },
  { icone: CalendarClock, texto: 'As datas são as de Brasília.' },
  { icone: Minus, texto: `"${SEM_DADO}" quer dizer sem dado (conversão sem entradas, tempo sem nenhum aceite); zero é zero de verdade.` },
];

/** Ícone de cada termo no glossário (14/12); os cartões não têm ícone próprio. */
const ICONES: Record<TermoDeInteressados, MetricaDoGlossario['icone']> = {
  Entradas: Inbox,
  Pessoas: Users,
  Aceites: UserCheck,
  'Conversão das entradas': Percent,
  'Dias até o aceite': Timer,
  'Recusadas e desistências': UserX,
  Reaberturas: RotateCcw,
  'Perdas por motivo': ListX,
  'Entradas por origem': Signpost,
  'Aguardando pagamento': Hourglass,
  Pagaram: BadgeCheck,
  Cortesias: Gift,
};
const METRICAS: readonly MetricaDoGlossario[] = COMO_CONTAMOS_INTERESSADOS.map((d) => ({ ...d, icone: ICONES[d.termo] }));

/** Perdas e origens lado a lado só quando as duas tabelas cabem com ~360 px cada (abaixo disso, a `Tabela` vira cartões). */
const VAO_ANALISES = espaco(2);
const COLUNAS_DAS_ANALISES = duasColunasCom(360, VAO_ANALISES);

/**
 * Indicadores de conversão dos interessados: entradas, pessoas, aceites, conversão, tempo até o aceite, perdas por motivo
 * e entradas por origem, num período de datas de Brasília. Só contagens; sem dado vira "—", nunca zero inventado. Os doze
 * números em três grupos (Funil, Saídas, Pagamento; 14/12), lado a lado quando cabem (`arranjoDosGrupos`), cada cartão e
 * tabela com o ⓘ da definição do "Como contamos", que fica no fim, recolhido. O período e o intervalo efetivo andam
 * juntos; trocar o período esmaece os números até a resposta.
 */
export function Indicadores() {
  const { fatorTexto } = useTema();
  const { largura: larguraDosGrupos, aoMedir: aoMedirGrupos } = useFaixaDeLargura();
  const [periodo, setPeriodo] = useState<PeriodoDosIndicadores>('30');
  const { de, ate } = intervaloDoPeriodo(periodo, hojeEmBrasilia());
  const dados = useCarregar(`inscricoes:indicadores:${de}:${ate}`, () => indicadoresInscricoes(de, ate));
  const ind = dados.dados;
  // Tela larga (24/11): medida da área das análises, que decide se as quatro ficam numa linha só.
  const { largura, aoMedir } = useFaixaDeLargura();
  const perdas = ind ? (
    <Cartao titulo="Perdas por motivo" aoLadoDoTitulo={<Dica termo="Perdas por motivo" />} style={estilos.esticado}>
      {ind.porMotivo.length === 0 ? <Texto variante="suave">Nenhuma recusa ou desistência no período.</Texto> : (
        <Tabela rotulo="Perdas por motivo" linhas={linhasPorMotivo(ind)} chave={(l) => l.rotulo} colunas={[
          { chave: 'motivo', titulo: 'Motivo', flex: 2, principal: true, render: (l) => <Texto>{l.rotulo}</Texto> },
          { chave: 'quantidade', titulo: 'Quantidade', flex: 1, alinhar: 'direita', render: (l) => <Texto numerico>{contagemParaTela(l.quantidade)}</Texto> },
        ]} />
      )}
    </Cartao>
  ) : null;
  const origens = ind ? (
    <Cartao titulo="Entradas por origem" aoLadoDoTitulo={<Dica termo="Entradas por origem" />} style={estilos.esticado}>
      {ind.porOrigem.length === 0 ? <Texto variante="suave">Nenhuma entrada no período.</Texto> : (
        <Tabela rotulo="Entradas por origem" linhas={linhasPorOrigem(ind)} chave={(l) => l.rotulo} colunas={[
          { chave: 'origem', titulo: 'Origem', flex: 2, principal: true, render: (l) => <Texto>{l.rotulo}</Texto> },
          { chave: 'entradas', titulo: 'Entradas', flex: 1, alinhar: 'direita', render: (l) => <Texto numerico>{contagemParaTela(l.entradas)}</Texto> },
          { chave: 'aceites', titulo: 'Aceites', flex: 1, alinhar: 'direita', render: (l) => <Texto numerico>{contagemParaTela(l.aceites)}</Texto> },
        ]} />
      )}
    </Cartao>
  ) : null;
  const glossario = <GlossarioDeMetricas titulo="Como contamos" chave="interessados" metricas={METRICAS} />;
  const limites = (
    <Cartao titulo="Limites dos dados" style={estilos.esticado}>
      <View style={estilos.textoCorrido}><ListaComIcones itens={LIMITES_DOS_DADOS} /></View>
    </Cartao>
  );
  return (
    <>
      <View style={estilos.periodo}>
        <Escolha rotulo="Período" opcoes={PERIODOS_DOS_INDICADORES} valor={periodo} aoMudar={setPeriodo} />
        {ind ? <Texto variante="suave" numerico style={estilos.intervalo}>De {dataParaTela(ind.de)} a {dataParaTela(ind.ate)}</Texto> : null}
      </View>
      {dados.erro ? <MensagemErro texto={textoDoErro(dados.erro)} erro={dados.erro} tentarDeNovo={dados.recarregar} /> : null}
      {!ind && !dados.erro ? <Esqueleto /> : null}
      {ind ? (
        <>
          <View onLayout={aoMedirGrupos} style={dados.carregando ? estilos.esmaecido : null} accessibilityState={{ busy: dados.carregando }}>
            <GruposDeIndicadores largura={larguraDosGrupos} fatorTexto={fatorTexto} grupos={[
              { titulo: 'Funil', cartoes: [
                <Numero key="entradas" rotulo="Entradas" valor={ind.entradas} termo="Entradas" />,
                <Numero key="pessoas" rotulo="Pessoas" valor={ind.pessoas} termo="Pessoas" />,
                <Numero key="aceites" rotulo="Aceites" valor={ind.aceites} tom="sucesso" termo="Aceites" />,
                <Numero key="conversao" rotulo="Conversão das entradas" valor={ind.conversao} texto={porcentagem(ind.conversao)} medida motivo="Sem entradas no período"
                  detalhe={ind.entradas > 0 ? `${ind.aceitesDasEntradas} de ${ind.entradas} já viraram aluno` : undefined} termo="Conversão das entradas" />,
                <Numero key="dias" rotulo="Dias até o aceite (mediana)" valor={ind.diasAteAceite.mediana} texto={dias(ind.diasAteAceite.mediana)} medida motivo="Sem aceites no período"
                  detalhe={`Média: ${dias(ind.diasAteAceite.media)}`} termo="Dias até o aceite" />,
              ] },
              // D6: recusas e desistências neutras, para não tratar como falha.
              { titulo: 'Saídas', cartoes: [
                <Numero key="recusadas" rotulo="Recusadas" valor={ind.recusadas} termo="Recusadas e desistências" />,
                <Numero key="desistencias" rotulo="Desistências" valor={ind.desistencias} termo="Recusadas e desistências" />,
                <Numero key="reaberturas" rotulo="Reaberturas" valor={ind.reaberturas} termo="Reaberturas" />,
              ] },
              // "Inscritos" é o número de Entradas (`ind.entradas`): o ⓘ usa a definição de Entradas, sem texto novo.
              { titulo: 'Pagamento', cartoes: [
                <Numero key="inscritos" rotulo="Inscritos" valor={ind.entradas} detalhe="no período" termo="Entradas" />,
                <Numero key="aguardando" rotulo="Aguardando pagamento" valor={ind.aguardandoPagamento ?? 0}
                  tom={(ind.aguardandoPagamento ?? 0) > 0 ? 'atencao' : 'neutro'} detalhe="em atendimento" termo="Aguardando pagamento" />,
                <Numero key="pagaram" rotulo="Pagaram" valor={ind.pagaram ?? 0} tom="sucesso" detalhe="pagamento confirmado" termo="Pagaram" />,
                <Numero key="cortesias" rotulo="Cortesias" valor={ind.cortesias ?? 0} tom="neutro" detalhe="aceitas sem cobrança" termo="Cortesias" />,
              ] },
            ]} />
          </View>
          {/* Sem faixa vazia (09/12): os cartões lado a lado fecham na mesma linha (o mais curto cresce, com o vazio embaixo
              da tabela). Com espaço, as duas tabelas e os limites numa linha; antes disso, as tabelas lado a lado e os limites
              embaixo. "Como contamos" sempre no fim, em faixa inteira e recolhido (14/12). */}
          <View onLayout={aoMedir} style={estilos.analises}>
            {analisesEmUmaLinha(largura) ? (
              <Grade gap={VAO_ANALISES} colunas={() => 3}>{perdas}{origens}{limites}</Grade>
            ) : (
              <>
                <Grade gap={VAO_ANALISES} colunas={COLUNAS_DAS_ANALISES}>{perdas}{origens}</Grade>
                {limites}
              </>
            )}
            {glossario}
          </View>
        </>
      ) : null}
    </>
  );
}

/**
 * Um número do período no `CartaoDeIndicador` (cartão pintado, 23/11): cor só onde significa algo, o aceite em
 * `sucesso`; as outras contagens e medidas são neutras (antes, cores de destaque por medida, D6 de
 * `docs/planos/cores-de-destaque.md`). Zero de contagem fica apagado e "—" diz o motivo; `medida` (conversão, mediana) é
 * cálculo: o zero com base válida é um número como outro. O número cru decide o estado; `texto` é o que aparece.
 */
function Numero({ rotulo, valor, texto, tom = 'neutro', medida, detalhe, motivo, termo }: { rotulo: string; valor: number | null; texto?: string; tom?: TomDoIndicador; medida?: boolean; detalhe?: string; motivo?: string; termo: TermoDeInteressados }) {
  const estado = valor === null ? 'indisponivel' : valor === 0 && !medida ? 'zero' : 'valor';
  return <CartaoDeIndicador rotulo={rotulo} valor={texto ?? contagemParaTela(valor)} tom={tom} estado={estado} detalhe={detalhe} motivo={motivo} tamanho="medio"
    ajuda={definicaoDeInteressados(termo)} />;
}

/** ⓘ de uma tabela, com a definição do "Como contamos". */
function Dica({ termo }: { termo: TermoDeInteressados }) {
  return <DicaDeTexto rotulo={`Sobre ${termo}`} texto={definicaoDeInteressados(termo)} />;
}

/**
 * Largura de um grupo lado a lado: a parte fixa (os vãos de dentro) na base e o resto dividido pelo número de cartões, para
 * todo cartão da linha ter a mesma largura (com `flex: n` puro, o grupo de 3 ficava com cartões ~10 px mais largos).
 */
function larguraDoGrupo(cartoes: number) {
  return { flexGrow: cartoes, flexShrink: 1, flexBasis: (cartoes - 1) * VAO_DOS_CARTOES };
}

interface GrupoDeIndicadores {
  titulo: string;
  cartoes: ReactNode[];
}

/**
 * Os três grupos com o título pequeno (h3) em cima. `umaLinha`/`duasLinhas`: grupos da mesma linha lado a lado, cada um com
 * a largura de `larguraDoGrupo` (todo cartão da linha com a mesma largura) e esticados na altura (todos com a mesma altura);
 * `empilhado`: cada grupo na sua `GradeDeIndicadores` (linhas equilibradas, sem buraco). Antes da medida, empilhado.
 */
function GruposDeIndicadores({ grupos, largura, fatorTexto }: { grupos: GrupoDeIndicadores[]; largura: number; fatorTexto: number }) {
  const arranjo = arranjoDosGrupos(largura, fatorTexto);
  const titulo = (g: GrupoDeIndicadores) => <Texto variante="secao" nivel={3}>{g.titulo}</Texto>;
  if (arranjo === 'empilhado') {
    return (
      <View style={estilos.grupos}>
        {grupos.map((g) => (
          <View key={g.titulo} testID={`grupo-${g.titulo}`} style={estilos.grupo}>
            {titulo(g)}
            <GradeDeIndicadores vao={VAO_DOS_CARTOES} minimo={MINIMO_DO_CARTAO}>{g.cartoes}</GradeDeIndicadores>
          </View>
        ))}
      </View>
    );
  }
  const linhas = arranjo === 'umaLinha' ? [grupos] : [grupos.slice(0, 1), grupos.slice(1)];
  return (
    <View style={estilos.grupos}>
      {linhas.map((linha, i) => (
        <View key={i} style={estilos.linhaDeGrupos}>
          {linha.map((g) => (
            <View key={g.titulo} testID={`grupo-${g.titulo}`} style={[estilos.grupo, larguraDoGrupo(g.cartoes.length)]}>
              {titulo(g)}
              <View style={estilos.cartoesDoGrupo}>
                {g.cartoes.map((c, j) => <View key={j} style={estilos.celula}>{c}</View>)}
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Período e intervalo efetivo na mesma linha; o intervalo desce sob a escolha quando falta espaço.
  periodo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: espaco(2), rowGap: espaco(0.5) },
  // Na altura do texto das opções da `Escolha`, para ler como uma linha só.
  intervalo: { paddingBottom: espaco(1.25) },
  esmaecido: { opacity: 0.6 },
  grupos: { gap: espaco(3) },
  grupo: { gap: espaco(1), minWidth: 0 },
  linhaDeGrupos: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_DOS_GRUPOS },
  cartoesDoGrupo: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_DOS_CARTOES, flexGrow: 1 },
  celula: { flex: 1, minWidth: 0 },
  analises: { gap: espaco(3) },
  esticado: { flexGrow: 1 },
  textoCorrido: { maxWidth: LARGURA_TEXTO_CORRIDO },
});
