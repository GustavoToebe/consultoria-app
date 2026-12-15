import { BellRing, CalendarClock, Check, Gauge, Power, TriangleAlert, Send } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConfiguracaoDaSatisfacao as Configuracao } from '../../api/satisfacao';
import { FOLGA_DO_CARTAO } from '../../dominio/colunasDosLembretes';
import {
  COMO_FUNCIONA_A_SATISFACAO, ligarNaoEnvia, motivoDeAlterarConfiguracao, motivoDeQuemPede, passosDaSatisfacao, RESPOSTAS_IDENTIFICADAS, ROTULO_DO_PASSO, type EstadoDoPasso,
} from '../../dominio/satisfacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import {
  AreasDaPesquisa, BarraDaPesquisa, InterruptorDaPesquisa, TextoDasAreas, useRascunhoDaSatisfacao,
} from './ConfiguracaoDaSatisfacao';
import { PreviaDaSatisfacao } from './PreviaDaSatisfacao';

const COMO_FUNCIONA = comIcones(COMO_FUNCIONA_A_SATISFACAO, [Power, BellRing, CalendarClock, Gauge, TriangleAlert]);

/** Passos ao lado da prévia a partir desta área (passos ~480, vão 24, prévia ~360); na larga, "Como funciona" entra na coluna dos passos. */
const AREA_DUAS_COLUNAS = 900;
const AREA_TRES_COLUNAS = 1800;
/** Teto da coluna da prévia (é de celular): o resto da largura vai aos passos. */
const LARGURA_DA_PREVIA = 720;

/**
 * Satisfação ainda não configurada (desligada e sem resposta nenhuma, 14/12): o passo a passo no meio da tela, na largura
 * toda (regra "sem faixa vazia"). "Como funciona" (frases do domínio em `ListaComIcones`), os três passos numerados com o
 * estado (feito, agora, depois) e, ao lado na tela larga ou embaixo na estreita, "Como o aluno vê" com as áreas do rascunho.
 * Os interruptores e o "Salvar pesquisa" são os do painel "Configurar pesquisa" (o mesmo rascunho, `useRascunhoDaSatisfacao`);
 * o "Pedir avaliação" do passo 3 só vale com as áreas e a pesquisa ligada salvas. A tela remonta isto pela versão.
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
  const r = useRascunhoDaSatisfacao({ dados, motivo: motivoDeAlterarConfiguracao({ podeAlterar, soAlunosProprios }), aoSalvar, aoRecarregar, aoAlterar });
  const { passos, motivoDoPedido } = passosDaSatisfacao({
    jaSalvou: dados.versao !== null, areasMudaram: r.areasMudaram, ligadaSalva: dados.ligada, ligadaMudou: r.ligadaMudou, pediu: false,
  });
  const motivo = motivoDeQuemPede({ podeAlterar, soAlunosProprios }) ?? motivoDoPedido;
  const colunas = area >= AREA_TRES_COLUNAS ? 3 : area >= AREA_DUAS_COLUNAS ? 2 : 1;

  const comoFunciona = (
    <Cartao titulo="Como funciona">
      <View style={estilos.blocoDoTexto}>
        <ListaComIcones itens={COMO_FUNCIONA} colunas="auto" larguraDisponivel={Math.max(0, (colunas === 3 ? area - LARGURA_DA_PREVIA - espaco(3) : area) - FOLGA_DO_CARTAO)} />
        <Texto variante="pequeno">{RESPOSTAS_IDENTIFICADAS}</Texto>
      </View>
    </Cartao>
  );

  const passoAPasso = (
    <Cartao titulo="Passo a passo" style={colunas > 1 ? estilos.esticado : undefined}>
      {r.motivo ? <Texto variante="suave">{r.motivo}</Texto> : null}
      <View role="list" aria-label="Passo a passo" style={estilos.passos}>
        <Passo numero={1} titulo="Escolha as áreas avaliadas" estado={passos[0]}>
          <TextoDasAreas r={r} />
          <View style={estilos.controles}><AreasDaPesquisa r={r} solta /></View>
        </Passo>
        <Passo numero={2} titulo="Ligue a pesquisa" estado={passos[1]}>
          <Texto variante="pequeno">{ligarNaoEnvia(r.podeAlterar)}</Texto>
          <View style={[estilos.solta, estilos.controles]}>
            <InterruptorDaPesquisa r={r} descricao={r.ligadaMudou ? 'Falta salvar: toque em “Salvar pesquisa”.' : dados.ligada ? 'Ligada.' : 'Desligada: o aluno não vê convite.'} />
          </View>
        </Passo>
      </View>
      {/* Entre o 2 e o 3: as escolhas dos passos 1 e 2 só valem depois de salvar (a barra diz o que falta). */}
      <BarraDaPesquisa r={r} />
      <View role="list" aria-label="Último passo" style={estilos.passos}>
        <Passo numero={3} titulo="Peça a primeira avaliação" estado={passos[2]}>
          <Texto variante="pequeno">
            Só este passo envia o convite, a todos os alunos ativos com o app. Antes de enviar você vê quantos vão receber e quem fica de fora.
          </Texto>
          <View style={estilos.acao}>
            <Botao rotulo="Pedir avaliação" Icone={Send} desabilitado={!!motivo} motivo={motivo ?? undefined} aoTocar={aoPedir} />
          </View>
        </Passo>
      </View>
    </Cartao>
  );

  const previa = (
    <Cartao titulo="Como o aluno vê" descricao="Exemplo com as áreas ligadas agora. Nada é enviado daqui." style={colunas > 1 ? estilos.esticado : undefined}>
      <PreviaDaSatisfacao areas={r.areasLigadas} />
    </Cartao>
  );

  return (
    <View style={estilos.tudo} testID="passo-a-passo-da-satisfacao">
      <View style={estilos.topo}>
        <Texto variante="subtitulo" nivel={2}>Pesquisa de satisfação</Texto>
        <Texto variante="suave">Descubra o que os alunos acham do acompanhamento, área por área.</Texto>
      </View>
      {colunas === 3 ? (
        // Larga: "Como funciona" em cima dos passos, numa coluna só (em 3 colunas ele acabava cedo e deixava a coluna vazia
        // embaixo na tela alta); a prévia ao lado.
        <View style={estilos.linha}>
          <View style={[estilos.colunaDosPassos, estilos.pilha]}>{comoFunciona}{passoAPasso}</View>
          <View style={estilos.colunaDaPrevia}>{previa}</View>
        </View>
      ) : (
        <>
          {comoFunciona}
          {colunas === 2 ? (
            <View style={estilos.linha}>
              <View style={estilos.colunaDosPassos}>{passoAPasso}</View>
              <View style={estilos.colunaDaPrevia}>{previa}</View>
            </View>
          ) : <>{passoAPasso}{previa}</>}
        </>
      )}
    </View>
  );
}

/** Um passo: o marcador (número; ✓ quando feito), o título com o selo do estado e o conteúdo do passo, alinhado ao título. */
function Passo({ numero, titulo, estado, children }: { numero: number; titulo: string; estado: EstadoDoPasso; children: ReactNode }) {
  const { cores } = useTema();
  const feito = estado === 'feito';
  const atual = estado === 'atual';
  return (
    <View role="listitem" aria-current={atual ? 'step' : undefined} style={estilos.passo} testID={`passo-${numero}`}>
      <View aria-hidden style={[estilos.marcador, {
        backgroundColor: feito ? cores.sucessoSuave : atual ? cores.texto : cores.superficie2,
        borderColor: feito ? cores.sucesso : atual ? cores.texto : cores.divisor,
      }]}>
        {feito ? <Check size={18} color={cores.sucesso} strokeWidth={2.5} />
          : <Texto numerico style={[estilos.numero, { color: atual ? cores.superficie : cores.textoSuave }]}>{String(numero)}</Texto>}
      </View>
      <View style={estilos.conteudo}>
        <View style={estilos.cabecaDoPasso}>
          <Texto variante="bloco" nivel={3}>{`${numero}. ${titulo}`}</Texto>
          <Selo texto={ROTULO_DO_PASSO[estado]} tipo={feito ? 'sucesso' : 'neutro'} pilula={!feito} />
        </View>
        {children}
      </View>
    </View>
  );
}

const MARCADOR = 32;

const estilos = StyleSheet.create({
  tudo: { gap: espaco(3) },
  topo: { gap: espaco(0.5) },
  blocoDoTexto: { gap: espaco(2) },
  // Lado a lado as colunas fecham na mesma base (sem faixa vazia): cada cartão cresce até a base da linha.
  linha: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(3) },
  pilha: { gap: espaco(3) },
  // Nome da área e interruptor perto um do outro, mesmo com o cartão largo.
  controles: { maxWidth: 720 },
  colunaDosPassos: { flexGrow: 1.2, flexBasis: 0, minWidth: 0 },
  // A prévia é de celular: até 720 (o resto vai aos passos), nunca abaixo de 360.
  colunaDaPrevia: { flexGrow: 1, flexBasis: 0, minWidth: 360, maxWidth: LARGURA_DA_PREVIA },
  esticado: { flexGrow: 1 },
  passos: { gap: espaco(3) },
  passo: { flexDirection: 'row', gap: espaco(2), alignItems: 'flex-start' },
  marcador: { width: MARCADOR, height: MARCADOR, borderRadius: MARCADOR / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fontes.negrito, fontSize: 15, lineHeight: 20 },
  conteudo: { flex: 1, minWidth: 0, gap: espaco(1.5) },
  cabecaDoPasso: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), minHeight: MARCADOR },
  solta: { marginVertical: -espaco(1) },
  acao: { alignItems: 'flex-start' },
});
