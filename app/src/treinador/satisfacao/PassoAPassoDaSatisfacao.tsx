import { BellRing, CalendarClock, Check, Gauge, Power, Send, TriangleAlert, UserRound } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import type { ConfiguracaoDaSatisfacao as Configuracao } from '../../api/satisfacao';
import { apoioGruda, TOPO_DO_APOIO } from '../../dominio/arranjoPrincipalComApoio';
import { FOLGA_DO_CARTAO } from '../../dominio/colunasDosLembretes';
import {
  arranjoDoPassoAPasso, COMO_FUNCIONA_A_SATISFACAO, ligarNaoEnvia, motivoDeAlterarConfiguracao, motivoDeQuemPede, passosDaSatisfacao, PESO_DO_PASSO_1,
  ROTULO_DO_PASSO, textoDoSalvoNoPasso, VAO_DO_PASSO_A_PASSO, VAO_DOS_PASSOS, type EstadoDoPasso,
} from '../../dominio/satisfacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { AreasDaPesquisa, InterruptorDaPesquisa, TextoDasAreas, useRascunhoDaSatisfacao, type RascunhoDaSatisfacao } from './ConfiguracaoDaSatisfacao';
import { PreviaDaSatisfacao } from './PreviaDaSatisfacao';

const COMO_FUNCIONA = comIcones(COMO_FUNCIONA_A_SATISFACAO, [Power, BellRing, CalendarClock, Gauge, TriangleAlert, UserRound]);

/** `position: sticky` existe no react-native-web (CSS), mas não no tipo do React Native (o mesmo da `PrincipalComApoio`). */
const grudada = { position: 'sticky', top: TOPO_DO_APOIO } as unknown as ViewStyle;
/** A rolagem por dentro da prévia, só quando ela é mais alta que a janela (`overflowY` também não está no tipo). */
const rolaPorDentro = { overflowY: 'auto' } as unknown as ViewStyle;

/**
 * Satisfação ainda não configurada (desligada e sem resposta nenhuma, 14/12; redesenho de 15/12): "Como funciona" (frases do
 * domínio em `ListaComIcones`, todas com ícone) e o "Passo a passo" numa coluna, "Como o aluno vê" na outra (embaixo no
 * celular). Os três passos ficam lado a lado na coluna larga, com a mesma altura, ligados pela linha de progresso no topo
 * e a ação no pé de cada um; na estreita, um embaixo do outro (`arranjoDoPassoAPasso`). O salvar mora no passo 2 (sem a barra
 * solta entre os passos) e o "Pedir avaliação" do passo 3 só vale com as áreas e a pesquisa ligada salvas.
 *
 * Alturas (regra corrigida de 15/12): cada cartão tem a altura do conteúdo e a diferença fica no fim da coluna mais curta,
 * nunca dentro de um cartão. Na web a prévia gruda ao rolar (mais alta que a janela, rola por dentro, como a
 * `PrincipalComApoio`) e a coluna dos passos gruda quando cabe na janela: a mais curta acompanha a rolagem da outra.
 * Os interruptores e o salvar são do mesmo rascunho do painel "Configurar pesquisa" (`useRascunhoDaSatisfacao`); a tela
 * remonta isto pela versão.
 */
export function PassoAPassoDaSatisfacao({ dados, podeAlterar, soAlunosProprios, aoSalvar, aoRecarregar, aoAlterar, aoPedir }: {
  dados: Configuracao;
  podeAlterar: boolean;
  /** Trava "Só os próprios alunos": os três passos ficam travados com o motivo (a API nega gravar a configuração, a prévia e o envio). */
  soAlunosProprios: boolean;
  aoSalvar: (nova: Configuracao) => void;
  aoRecarregar: () => void;
  aoAlterar: (alterado: boolean) => void;
  aoPedir: () => void;
}) {
  const { largura: area } = useAreaDaTela();
  const janela = useWindowDimensions();
  const [alturaDosPassos, setAlturaDosPassos] = useState(0);
  const r = useRascunhoDaSatisfacao({ dados, motivo: motivoDeAlterarConfiguracao({ podeAlterar, soAlunosProprios }), aoSalvar, aoRecarregar, aoAlterar });
  const { passos, motivoDoPedido } = passosDaSatisfacao({
    jaSalvou: dados.versao !== null, areasMudaram: r.areasMudaram, ligadaSalva: dados.ligada, ligadaMudou: r.ligadaMudou, pediu: false,
  });
  const motivo = motivoDeQuemPede({ podeAlterar, soAlunosProprios }) ?? motivoDoPedido;
  const arranjo = arranjoDoPassoAPasso(area);
  const naJanela = janela.height - TOPO_DO_APOIO - espaco(2);
  const web = Platform.OS === 'web' && arranjo.emColunas;
  const ladoALado = arranjo.passosLadoALado;

  const passo1 = (
    <>
      <TextoDasAreas r={r} />
      <AreasDaPesquisa r={r} solta colunas={arranjo.areasEmDuasColunas ? 2 : 1} />
    </>
  );
  const passo2 = (
    <>
      <Texto variante="pequeno">{ligarNaoEnvia(r.podeAlterar)}</Texto>
      <View style={estilos.solta}>
        <InterruptorDaPesquisa r={r} descricao={r.ligada ? 'Ligada.' : 'Desligada: o aluno não vê convite.'} />
      </View>
    </>
  );
  const passo3 = (
    <Texto variante="pequeno">
      Só este passo envia o convite, a todos os alunos ativos com o app. Antes de enviar você vê quantos vão receber e quem fica de fora.
    </Texto>
  );
  const pedir = <Botao rotulo="Pedir avaliação" Icone={Send} desabilitado={!!motivo} motivo={motivo ?? undefined} aoTocar={aoPedir} />;
  const salvar = r.podeAlterar ? <SalvarNoPasso r={r} /> : null;
  const props = (n: 0 | 1 | 2) => ({ estado: passos[n], ladoALado, ultimo: n === 2, linhaFeita: passos[n] === 'feito' });

  const comoFunciona = (
    <Cartao titulo="Como funciona">
      <ListaComIcones itens={COMO_FUNCIONA} colunas="auto" larguraDisponivel={Math.max(0, arranjo.larguraDosPassos - FOLGA_DO_CARTAO)} />
    </Cartao>
  );

  const passoAPasso = (
    <Cartao titulo="Passo a passo">
      {r.motivo ? <Texto variante="suave">{r.motivo}</Texto> : null}
      <View role="list" aria-label="Passo a passo" style={ladoALado ? estilos.passosLadoALado : estilos.passos}>
        <Passo numero={1} titulo="Escolha as áreas avaliadas" peso={PESO_DO_PASSO_1} {...props(0)}>{passo1}</Passo>
        <Passo numero={2} titulo="Ligue a pesquisa" acao={salvar} {...props(1)}>{passo2}</Passo>
        <Passo numero={3} titulo="Peça a primeira avaliação" acao={pedir} {...props(2)}>{passo3}</Passo>
      </View>
    </Cartao>
  );

  const previa = (
    <Cartao titulo="Como o aluno vê" descricao="Exemplo com as áreas ligadas agora.">
      <PreviaDaSatisfacao areas={r.areasLigadas} />
    </Cartao>
  );

  return (
    <View style={estilos.tudo} testID="passo-a-passo-da-satisfacao">
      <View style={estilos.topo}>
        <Texto variante="subtitulo" nivel={2}>Pesquisa de satisfação</Texto>
        <Texto variante="suave">Descubra o que os alunos acham do acompanhamento, área por área.</Texto>
      </View>
      {arranjo.emColunas ? (
        // `flex-start`: cada coluna com a altura do conteúdo (a sobra fica no fim da mais curta) e o `sticky` tem para onde andar.
        <View style={estilos.linha}>
          <View testID="coluna-dos-passos" onLayout={(e) => setAlturaDosPassos(e.nativeEvent.layout.height)}
            style={[estilos.colunaDosPassos, web && alturaDosPassos > 0 && apoioGruda(alturaDosPassos, naJanela) ? grudada : null]}>
            {comoFunciona}{passoAPasso}
          </View>
          <View testID="coluna-da-previa"
            style={[estilos.colunaDaPrevia, { width: arranjo.larguraDaPrevia }, web ? [grudada, rolaPorDentro, { maxHeight: naJanela }] : null]}>
            {previa}
          </View>
        </View>
      ) : <>{comoFunciona}{passoAPasso}<View testID="coluna-da-previa">{previa}</View></>}
    </View>
  );
}

/**
 * O salvar do passo 2 (15/12, no lugar da barra solta entre os passos): com qualquer alteração, "● Alterações não salvas"
 * (ponto âmbar), "Descartar" e "Salvar pesquisa" (o principal); sem pendência, "✓ Salvo" (nunca salva: o que falta, e o
 * "Salvar pesquisa" para gravar o padrão). O erro do salvar fica logo acima; "Descartar" devolve o foco ao estado.
 */
function SalvarNoPasso({ r }: { r: RascunhoDaSatisfacao }) {
  const { cores } = useTema();
  const status = useRef<View>(null);
  const nuncaSalva = r.dados.versao === null;
  const descartar = () => {
    r.descartar();
    requestAnimationFrame(() => status.current?.focus());
  };
  return (
    <View style={estilos.salvar}>
      {r.erro ? <MensagemErro texto={`Não foi possível salvar. ${textoDoErro(r.erro)}`} erro={r.erro} /> : null}
      <View ref={status} tabIndex={-1} aria-live="polite" style={estilos.status} testID="estado-da-pesquisa">
        {r.mudou ? <View aria-hidden style={[estilos.ponto, { backgroundColor: cores.atencao }]} />
          : nuncaSalva ? null : <Check size={16} color={cores.sucesso} strokeWidth={2.5} aria-hidden />}
        <Texto variante={r.mudou ? undefined : 'suave'} cor={r.mudou ? cores.texto : undefined} style={estilos.textoDoStatus}>
          {r.mudou ? 'Alterações não salvas' : textoDoSalvoNoPasso(r.dados)}
        </Texto>
      </View>
      {r.mudou || nuncaSalva ? (
        <View style={estilos.botoes}>
          <Botao rotulo="Salvar pesquisa" carregando={r.enviando} aoTocar={() => void r.salvar()} />
          {r.mudou ? <Botao rotulo="Descartar" tipo="secundario" desabilitado={r.enviando} aoTocar={descartar} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Um passo: o marcador (número; ✓ quando feito), o título com o selo do estado, o conteúdo e a ação no pé. Lado a lado o
 * marcador vai no topo, com o trecho da linha de progresso até o próximo (verde quando este está feito), e o passo é um poço
 * que estica até a altura da linha; empilhado, o marcador fica à esquerda (como antes).
 */
function Passo({ numero, titulo, estado, ladoALado, ultimo, linhaFeita, peso = 1, acao, children }: {
  numero: number; titulo: string; estado: EstadoDoPasso; ladoALado: boolean; ultimo: boolean; linhaFeita: boolean; peso?: number;
  acao?: ReactNode; children: ReactNode;
}) {
  const { cores } = useTema();
  const feito = estado === 'feito';
  const atual = estado === 'atual';
  const marcador = (
    <View aria-hidden style={[estilos.marcador, {
      backgroundColor: feito ? cores.sucessoSuave : atual ? cores.texto : cores.superficie2,
      borderColor: feito ? cores.sucesso : atual ? cores.texto : cores.divisor,
    }]}>
      {feito ? <Check size={18} color={cores.sucesso} strokeWidth={2.5} />
        : <Texto numerico style={[estilos.numero, { color: atual ? cores.superficie : cores.textoSuave }]}>{String(numero)}</Texto>}
    </View>
  );
  const conteudo = (
    <>
      <View style={estilos.cabecaDoPasso}>
        <Texto variante="bloco" nivel={3}>{`${numero}. ${titulo}`}</Texto>
        <Selo texto={ROTULO_DO_PASSO[estado]} tipo={feito ? 'sucesso' : 'neutro'} pilula={!feito} />
      </View>
      {children}
      {acao ? <View style={estilos.acao}>{acao}</View> : null}
    </>
  );
  if (!ladoALado) {
    return (
      <View role="listitem" aria-current={atual ? 'step' : undefined} style={estilos.passo} testID={`passo-${numero}`}>
        {marcador}
        <View style={estilos.conteudo}>{conteudo}</View>
      </View>
    );
  }
  return (
    <View role="listitem" aria-current={atual ? 'step' : undefined} style={[estilos.coluna, { flexGrow: peso }]} testID={`passo-${numero}`}>
      <View style={estilos.trilho}>
        {marcador}
        {ultimo ? null : <View aria-hidden testID={`linha-do-passo-${numero}`} style={[estilos.linhaDeProgresso, { backgroundColor: linhaFeita ? cores.sucesso : cores.divisor }]} />}
      </View>
      <View style={[estilos.poco, { backgroundColor: cores.superficie2 }]}>{conteudo}</View>
    </View>
  );
}

const MARCADOR = 32;

const estilos = StyleSheet.create({
  tudo: { gap: espaco(3) },
  topo: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DO_PASSO_A_PASSO },
  colunaDosPassos: { flex: 1, minWidth: 0, gap: espaco(3) },
  colunaDaPrevia: { flexShrink: 0 },
  passos: { gap: espaco(3) },
  // Os três passos lado a lado com a mesma altura (o mais alto manda), a ação de cada um no pé.
  passosLadoALado: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_DOS_PASSOS },
  coluna: { flexBasis: 0, minWidth: 0, gap: espaco(1.5) },
  trilho: { flexDirection: 'row', alignItems: 'center' },
  // O trecho atravessa o vão até o marcador do próximo passo.
  linhaDeProgresso: { flex: 1, height: 2, marginLeft: espaco(1), marginRight: -VAO_DOS_PASSOS, borderRadius: 1 },
  poco: { flex: 1, borderRadius: RAIO - 8, padding: espaco(2), gap: espaco(1.5) },
  passo: { flexDirection: 'row', gap: espaco(2), alignItems: 'flex-start' },
  marcador: { width: MARCADOR, height: MARCADOR, borderRadius: MARCADOR / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fontes.negrito, fontSize: 15, lineHeight: 20 },
  conteudo: { flex: 1, minWidth: 0, gap: espaco(1.5) },
  cabecaDoPasso: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), minHeight: MARCADOR },
  solta: { marginVertical: -espaco(1) },
  // `auto`: lado a lado, a ação desce ao pé do poço e as dos passos 2 e 3 ficam na mesma linha.
  acao: { marginTop: 'auto', paddingTop: espaco(0.5), alignItems: 'flex-start' },
  salvar: { gap: espaco(1), alignSelf: 'stretch' },
  status: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  ponto: { width: 8, height: 8, borderRadius: 4 },
  textoDoStatus: { flexShrink: 1 },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
});
