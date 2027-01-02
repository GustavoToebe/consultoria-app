import { router } from 'expo-router';
import { CircleAlert, CircleCheck, MessageSquareText, Trophy, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { TreinoConcluidoDaLista } from '../../api/tipos';
import { ROTULO_DO_RESULTADO } from '../../dominio/conclusaoNaTela';
import { dataParaTela } from '../../dominio/formatos';
import { textoDoRecorde } from '../../dominio/recordesPessoais';
import { FEITO_NO_PLANO_ANTERIOR } from '../../dominio/planoConcluido';
import {
  comRecorde, nomeRegistrado, O_QUE_FICA_RESTRITO, ROTULO_DA_NOTA, SELO_COM_NOTA, SEM_PERMISSAO_PARA_O_TEXTO, selosDasSeriesFeitas,
  textoDaDuracaoDoTreino, textoDoInicio, type ExercicioDoTreino,
} from '../../dominio/treinoConcluidoNaFicha';
import {
  chaveDaLinha, segmentosDoEsforco, seloDeRecorde, seriesDoQuadro, sessaoDaLinha, situacaoDasSeries, textoDasNotasDoAluno, tomDoResultado,
} from '../../dominio/treinosConcluidos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { aparenciaDoIndicador } from '../../ui/aparenciaDoIndicador';
import { AlvoDeRolagem } from '../../ui/AlvoDeRolagem';
import { Botao } from '../../ui/Botao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { LinkTexto } from '../../ui/LinkTexto';
import { propsDeLink } from '../../ui/propsDeLink';
import { useRolagem } from '../../ui/RolagemComTopo';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { fundoPintado } from '../../ui/superficiePintada';
import { Texto } from '../../ui/Texto';
import { TextoDoAparelho } from '../../ui/TextoDoAparelho';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { SeloDaSerieNaTela } from './SeloDaSerieNaTela';
import { pesosDasPlacas } from '../placasNaFicha';
import { montagensDoAparelho } from '../../dominio/aparelho';
import { semOQueOQuadroDiz } from '../../dominio/pedidoEFeito';
import { montagensDaCargaExtra } from '../../dominio/unidadeDeCarga';

import { BotaoDeVisto } from '../treinoConcluido/BotaoDeVisto';
import { FotoDoTreinoAberta, MidiasDoTreino } from '../treinoConcluido/MidiasDoTreino';
import { QuadroPedidoEFeito } from '../treinoConcluido/QuadroPedidoEFeito';
import { useRegistroDoTreino } from '../treinoConcluido/useRegistroDoTreino';

/** Largura do registro no PC (11/12, pedido do Gustavo: ~900): cabem os cinco números numa linha e as séries em selos. */
const LARGURA_DO_REGISTRO = 900;
/** O treino aberto e se os exercícios dele já estão na tela: só assim o "Visto e próximo" vale. */
type NaTela = { chave: string; exercicios: 'carregando' | 'visiveis' | 'erro' };
/** Tempo com os exercícios à vista antes de o "Visto e próximo" valer: o segundo toque de um duplo clique cai antes disso. */
const ESPERA_DO_PROXIMO_MS = 600;
const TABULAR = { fontVariant: ['tabular-nums' as const] };

/**
 * O treino aberto da lista "Treinos concluídos" do Início (11/12, `docs/planos/treinos-concluidos-modal-11-12.md`): modal
 * de 900 px (tela cheia no celular) com o aluno, a sessão e a data no cabeçalho, os números do treino em quadros, os
 * recordes, a observação do aluno, os exercícios com as séries nos selos da "Prescrição no envio" e as notas destacadas, e
 * as fotos e o vídeo. "Anterior" e "Próximo" (e ← →) passam pelos treinos da página aberta, na ordem e com os filtros da
 * lista, sem fechar. Com a permissão da ficha, "Marcar como visto" e, a principal, "Visto e próximo" (no último, "Visto e fechar"), que só vale com os exercícios do treino aberto na tela. Os mesmos dados e permissões da folha da ficha (`useRegistroDoTreino`); nada do aluno vai a log.
 */
export function ModalDoTreinoConcluido({ treino, visto, posicao, total, numero, totalDaLista, aoIr, aoFechar }: {
  treino: TreinoConcluidoDaLista | null;
  /** O "Visto" do treino aberto; sem a permissão (`REGISTRO_REAGIR`), nada. */
  visto?: { hoje: string; salvando: boolean; aoAlternar: () => void; aoVerEPassar: () => void };
  /** Lugar do treino na página aberta (0 = o primeiro) e quantos ela tem: Anterior/Próximo andam aqui dentro. */
  posicao: number; total: number;
  /** O número do treino na lista inteira, com os filtros (1 = o primeiro da página 1), e o total dela: "Treino 21 de 40". */
  numero: number; totalDaLista: number;
  aoIr: (passo: -1 | 1) => void; aoFechar: () => void;
}) {
  const largo = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const anterior = posicao > 0;
  const proximo = posicao < total - 1;
  // shortcut: só a página aberta da lista (a troca de página muda o endereço, que briga com o passo da folha no histórico); trocar se pedirem passar de página sem fechar.
  const acoes = [
    <Botao key="anterior" tipo="secundario" rotulo="‹ Anterior" rotuloAcessivel="Treino anterior" aoTocar={() => aoIr(-1)} cheio={largo ? undefined : false}
      desabilitado={!anterior} motivo="É o primeiro treino desta página." style={largo ? undefined : estilos.acaoNoCelular} />,
    <Botao key="proximo" tipo="secundario" rotulo="Próximo ›" rotuloAcessivel="Próximo treino" aoTocar={() => aoIr(1)} cheio={largo ? undefined : false}
      desabilitado={!proximo} motivo="É o último treino desta página." style={largo ? undefined : estilos.acaoNoCelular} />,
    <Botao key="fechar" tipo="secundario" rotulo="Fechar" aoTocar={aoFechar} cheio={largo ? undefined : false} style={largo ? undefined : estilos.acaoNoCelular} />,
  ];
  const t = treino;
  const [naTela, setNaTela] = useState<NaTela | null>(null);
  const exercicios = t && naTela?.chave === chaveDaLinha(t) ? naTela.exercicios : 'carregando';
  const vistoEProximo = useRef<View>(null);
  const passou = useRef(false);
  // Desabilitado enquanto o próximo carrega, o botão perde o foco: quem passou por ele, no teclado, continua nele.
  useEffect(() => {
    if (exercicios !== 'visiveis' || !passou.current) return;
    passou.current = false;
    if (Platform.OS === 'web' && !document.activeElement?.closest('button, a, input')) (vistoEProximo.current as unknown as HTMLElement | null)?.focus();
  }, [exercicios]);
  const acoesDoVisto = t && visto ? [
    <BotaoDeVisto key="visto" sessao={t.sessao} treino={`${sessaoDaLinha(t)}, ${t.aluno.nome}`} hoje={visto.hoje} salvando={visto.salvando} aoAlternar={visto.aoAlternar}
      style={largo ? undefined : estilos.vistoNoCelular} />,
    <Botao key="visto-e-proximo" ref={vistoEProximo} rotulo={proximo ? 'Visto e próximo' : 'Visto e fechar'} rotuloAcessivel={proximo ? 'Visto e próximo treino' : 'Visto e fechar o treino'}
      desabilitado={exercicios !== 'visiveis'} motivo={exercicios === 'erro' ? 'Os exercícios não carregaram.' : undefined}
      aoTocar={() => { passou.current = proximo; visto.aoVerEPassar(); }} cheio={largo ? undefined : false} style={largo ? undefined : estilos.acaoNoCelular} />,
  ] : null;
  return (
    <Folha visivel={!!t} titulo={t?.aluno.nome ?? 'Treino'} subtitulo={t ? `${sessaoDaLinha(t)} · ${dataParaTela(t.sessao.data)}` : undefined}
      iconeDoTitulo={t ? <IniciaisDePerfil nome={t.aluno.nome} tamanho={40} /> : null}
      acaoNoTopo={t && largo ? <AbrirFicha alunoId={t.aluno.id} /> : null}
      largura={LARGURA_DO_REGISTRO} telaCheiaNoCelular aoFechar={aoFechar}
      statusDoRodape={totalDaLista > 1 && largo ? <Texto variante="suave" style={TABULAR}>{`Treino ${numero} de ${totalDaLista}`}</Texto> : null}
      rodape={largo ? [...acoes, ...(acoesDoVisto ?? [])] : (
        <View style={estilos.rodapeNoCelular}>
          {acoesDoVisto ? <View style={estilos.acoesNoCelular}>{acoesDoVisto}</View> : null}
          <View style={estilos.acoesNoCelular}>{acoes}</View>
        </View>
      )}>
      {t ? <CorpoDoRegistro key={chaveDaLinha(t)} treino={t} largo={largo} aoIr={aoIr} anterior={anterior} proximo={proximo} aoMudarNaTela={setNaTela} /> : null}
    </Folha>
  );
}

/** "Abrir ficha do aluno": link (na web um `<a>`, Ctrl+clique abre outra guia) com o desenho do botão secundário. */
function AbrirFicha({ alunoId }: { alunoId: string }) {
  const { cores } = useTema();
  const href = `/treinador/alunos/${alunoId}` as const;
  return (
    <Pressable accessibilityRole="link" {...propsDeLink(href, () => router.navigate(href))}
      style={(e) => [estilos.botaoLink, { backgroundColor: sobre(e) ? cores.superficie3 : cores.superficie2, borderColor: sobre(e) ? cores.bordaCampo : cores.borda }]}>
      <Texto style={estilos.rotuloDoLink}>Abrir ficha do aluno</Texto>
    </Pressable>
  );
}

/** Seta do teclado vinda de um campo, vídeo, controle deslizante ou texto editável: é dele, não troca o treino. */
function setaDeOutroControle(alvo: EventTarget | null): boolean {
  const el = alvo as HTMLElement | null;
  return !!el?.closest?.('input, textarea, select, video, [contenteditable="true"], [role="slider"], [role="tablist"], [role="radiogroup"], [role="listbox"]');
}

function CorpoDoRegistro({ treino: t, largo, aoIr, anterior, proximo, aoMudarNaTela }: {
  treino: TreinoConcluidoDaLista; largo: boolean; aoIr: (passo: -1 | 1) => void; anterior: boolean; proximo: boolean; aoMudarNaTela: (v: NaTela) => void;
}) {
  const { cores } = useTema();
  const sessao = t.sessao;
  const r = useRegistroDoTreino(t.aluno.id, sessao);
  const { rolarAte } = useRolagem();
  const fotoAberta = r.aberta !== null;
  const chave = chaveDaLinha(t);
  const exercicios = r.exec.erro ? 'erro' : r.exercicios ? 'visiveis' : 'carregando';
  useEffect(() => {
    const relogio = setTimeout(() => aoMudarNaTela({ chave, exercicios }), exercicios === 'visiveis' ? ESPERA_DO_PROXIMO_MS : 0);
    return () => clearTimeout(relogio);
  }, [chave, exercicios, aoMudarNaTela]);
  // ← → passam de treino (só na web, que tem teclado; a foto aberta e os controles com seta própria ficam com a seta).
  useEffect(() => {
    if (Platform.OS !== 'web' || fotoAberta) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || setaDeOutroControle(e.target)) return;
      if (e.key === 'ArrowLeft' && anterior) aoIr(-1);
      else if (e.key === 'ArrowRight' && proximo) aoIr(1);
    };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [fotoAberta, anterior, proximo, aoIr]);

  if (r.aberta && sessao.id) {
    const aberta = r.aberta;
    return <FotoDoTreinoAberta alunoId={t.aluno.id} sessaoId={sessao.id} abertas={aberta} aoMudar={(indice) => r.setAberta({ ...aberta, indice })} aoVoltar={() => r.setAberta(null)} />;
  }
  const nome = nomeRegistrado(sessao);
  const comNota = (r.exercicios ?? []).filter((e) => e.nota);
  const chipDasNotas = textoDasNotasDoAluno(comNota.length);
  const recordes = seloDeRecorde(t);
  const comentario = sessao.comentario?.trim();
  return (
    <View style={estilos.corpo}>
      {largo ? null : <AbrirFicha alunoId={t.aluno.id} />}
      {nome ? <Texto variante="suave">{`O aluno registrou como “${nome}”.`}</Texto> : null}
      {r.planoAnterior ? <Texto variante="suave">{FEITO_NO_PLANO_ANTERIOR}</Texto> : null}

      <View style={estilos.numeros}>
        <View style={estilos.quadros}>
          <Quadro rotulo="Início" largo={largo}><Valor>{textoDoInicio(sessao) ?? '—'}</Valor></Quadro>
          <Quadro rotulo="Duração" largo={largo}><Valor>{textoDaDuracaoDoTreino(sessao) ?? '—'}</Valor></Quadro>
          <QuadroDasSeries treino={t} largo={largo} />
          {sessao.resultado ? <QuadroDoResultado resultado={sessao.resultado} largo={largo} /> : null}
          {r.restrito ? null : <QuadroDoEsforco esforco={sessao.esforco} largo={largo} />}
        </View>
        {chipDasNotas ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`${chipDasNotas}: ir para a primeira`} onPress={() => rolarAte([`nota:${comNota[0].chave}`])}
            style={(e) => [estilos.chipDasNotas, sobre(e) ? { opacity: 0.85 } : null]}>
            <Selo texto={chipDasNotas} tipo="atencao" Icone={MessageSquareText} corpo forte />
          </Pressable>
        ) : null}
      </View>

      {r.restrito ? (
        <View style={estilos.secao}>
          <Texto variante="rotulo">{O_QUE_FICA_RESTRITO}</Texto>
          <Texto variante="suave">{SEM_PERMISSAO_PARA_O_TEXTO}</Texto>
        </View>
      ) : null}

      {recordes ? (
        <View style={estilos.secao}>
          <Texto variante="bloco" nivel={3}>{recordes}</Texto>
          <View style={estilos.recordes}>
            {t.recordes.map((rec, i) => <CartaoDoRecorde key={`${rec.exercicioId}:${i}`} recorde={rec} />)}
          </View>
        </View>
      ) : null}

      {comentario ? <BlocoDoAluno rotulo="Observação do aluno" texto={comentario} /> : null}

      <View style={estilos.secao}>
        <Texto variante="bloco" nivel={3}>Exercícios</Texto>
        {r.regra ? (
          <View style={estilos.regra}>
            <Texto variante="pequeno">{r.regra}</Texto>
            {r.verRegras ? <LinkTexto href="/treinador/regras-de-atencao" texto="Regras de atenção" /> : null}
          </View>
        ) : null}
        {r.exec.erro ? <MensagemErro texto={textoDoErro(r.exec.erro)} erro={r.exec.erro} tentarDeNovo={r.exec.recarregar} /> : null}
        {r.erroDasNotas ? <MensagemErro texto="Não foi possível carregar as notas do aluno." erro={r.erroDasNotas} tentarDeNovo={r.notas.recarregar} /> : null}
        {!r.exercicios && !r.exec.erro ? <Esqueleto texto="Carregando os exercícios" cartoes={2} /> : null}
        {r.exercicios && !r.exercicios.length ? <Texto variante="suave">Nenhuma série registrada neste treino.</Texto> : null}
        {r.exercicios?.length ? (
          <View role="list" style={estilos.exercicios}>
            {r.exercicios.map((e) => (
              <AlvoDeRolagem key={e.chave} chave={`nota:${e.chave}`}>
                <CartaoDoExercicio exercicio={e} recorde={comRecorde(e, t.recordes)} corDoRecorde={cores.conquista} />
              </AlvoDeRolagem>
            ))}
          </View>
        ) : null}
      </View>

      {r.comMidias && sessao.id ? <MidiasDoTreino alunoId={t.aluno.id} sessaoId={sessao.id} lista={r.midias} aoAbrirFoto={r.setAberta} /> : null}
    </View>
  );
}

/** Um número do treino, no desenho dos cartões do Início (`aparenciaDoIndicador`): pintado só com situação (`cor`). */
function Quadro({ rotulo, cor = null, largo, children }: { rotulo: string; cor?: string | null; largo: boolean; children: ReactNode }) {
  const { cores, bordas, variante } = useTema();
  const a = aparenciaDoIndicador(cor, 'valor', 'pagina', cores, variante);
  return (
    <View style={[estilos.quadro, largo ? estilos.quadroLargo : estilos.quadroEstreito, { borderWidth: bordas.bloco, borderColor: a.borda },
      a.pintura ? fundoPintado(a.pintura) : { backgroundColor: a.fundo }]}>
      <Texto variante="rotulo" cor={a.rotulo}>{rotulo}</Texto>
      {children}
    </View>
  );
}

function Valor({ children, cor }: { children: string; cor?: string }) {
  return <Texto variante="titulo" cor={cor} style={TABULAR} numberOfLines={1}>{children}</Texto>;
}

function QuadroDasSeries({ treino, largo }: { treino: TreinoConcluidoDaLista; largo: boolean }) {
  const { cores, variante } = useTema();
  const situacao = situacaoDasSeries(treino);
  const cor = situacao === 'completas' ? cores.sucesso : situacao === 'incompletas' ? cores.atencao : null;
  const Icone = situacao === 'completas' ? CircleCheck : CircleAlert;
  const texto = aparenciaDoIndicador(cor, 'valor', 'pagina', cores, variante).valor;
  return (
    <Quadro rotulo="Séries" cor={cor} largo={largo}>
      <View style={estilos.valorComIcone} accessibilityLabel={`${seriesDoQuadro(treino)} séries${situacao === 'completas' ? ', completas' : situacao === 'incompletas' ? ', incompletas' : ''}`}>
        {cor ? <Icone size={20} color={cor} strokeWidth={2.25} aria-hidden /> : null}
        <Valor cor={texto}>{seriesDoQuadro(treino)}</Valor>
      </View>
    </Quadro>
  );
}

function QuadroDoResultado({ resultado, largo }: { resultado: NonNullable<TreinoConcluidoDaLista['sessao']['resultado']>; largo: boolean }) {
  const { cores } = useTema();
  const tom = tomDoResultado(resultado);
  return (
    <Quadro rotulo="Resultado" cor={tom ? cores[tom] : null} largo={largo}>
      <View style={estilos.chipDoQuadro}><Selo texto={ROTULO_DO_RESULTADO[resultado]} tipo={tom ?? 'neutro'} pilula corpo /></View>
    </Quadro>
  );
}

function QuadroDoEsforco({ esforco, largo }: { esforco: number | null | undefined; largo: boolean }) {
  const { cores } = useTema();
  const segmentos = segmentosDoEsforco(esforco);
  return (
    <Quadro rotulo="Esforço" largo={largo}>
      <Valor>{segmentos ? `${esforco}/10` : '—'}</Valor>
      {segmentos ? (
        <View style={estilos.barra} aria-hidden>
          {segmentos.map((s, i) => <View key={i} style={[estilos.segmento, { backgroundColor: s ? cores[s] : cores.divisor }]} />)}
        </View>
      ) : null}
    </Quadro>
  );
}

function CartaoDoRecorde({ recorde }: { recorde: TreinoConcluidoDaLista['recordes'][number] }) {
  const { cores, bordas, variante } = useTema();
  const unidade = useUnidadeDeCarga();
  const a = aparenciaDoIndicador(cores.conquista, 'valor', 'pagina', cores, variante);
  const conquista = { cor: cores.conquista, fundo: cores.conquistaSuave };
  return (
    <View style={[estilos.recorde, { borderWidth: bordas.bloco, borderColor: a.borda }, a.pintura ? fundoPintado(a.pintura) : null]}>
      <View style={estilos.nomeDoRecorde}>
        <Trophy size={18} color={cores.conquista} strokeWidth={2.25} aria-hidden />
        <Texto variante="bloco" style={estilos.encolhe}>{recorde.exercicioNome}</Texto>
      </View>
      <View style={estilos.selos}>
        {recorde.recordes.map((x, i) => <Selo key={i} texto={textoDoRecorde(x, unidade)} categoria={conquista} corpo forte />)}
      </View>
    </View>
  );
}

/**
 * O que o aluno escreveu (a observação do treino e a nota de cada exercício, 11/12): bloco âmbar com a borda forte à esquerda,
 * o balão e o rótulo em âmbar e o texto no tamanho e na cor do corpo (4,5:1 sobre o `atencaoSuave`, `contrasteDasPecas.test`).
 */
function BlocoDoAluno({ rotulo, texto, Icone = MessageSquareText }: { rotulo: string; texto: string; Icone?: LucideIcon }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.blocoDoAluno, { backgroundColor: cores.atencaoSuave, borderLeftColor: cores.atencao }]}>
      <View style={estilos.rotuloDoBloco}>
        <Icone size={16} color={cores.atencao} strokeWidth={2.25} aria-hidden />
        <Texto variante="rotulo" cor={cores.atencao}>{rotulo}</Texto>
      </View>
      <Texto cor={cores.texto}>{texto}</Texto>
    </View>
  );
}

function CartaoDoExercicio({ exercicio: e, recorde, corDoRecorde }: { exercicio: ExercicioDoTreino; recorde: boolean; corDoRecorde: string }) {
  const { cores, bordas } = useTema();
  const unidade = useUnidadeDeCarga();
  const pesos = pesosDasPlacas(e.series);
  const extras = montagensDaCargaExtra(e.series);
  const aparelhos = montagensDoAparelho(semOQueOQuadroDiz(e.series), unidade);
  const selos = selosDasSeriesFeitas(e.series, unidade);
  return (
    <View role="listitem" style={[estilos.exercicio, { borderWidth: bordas.bloco, borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
      <View style={estilos.nomeDoExercicio}>
        <Texto variante="bloco" style={estilos.encolhe}>{e.nome}</Texto>
        {recorde ? (
          <View role="img" aria-label="Recorde neste exercício"><Trophy size={18} color={corDoRecorde} strokeWidth={2.25} aria-hidden /></View>
        ) : null}
        {e.nota ? <Selo texto="Nota" tipo="atencao" Icone={MessageSquareText} /> : null}
      </View>
      {selos.length ? <View style={estilos.selos}>{selos.map((s) => <SeloDaSerieNaTela key={s.chave} selo={s} />)}</View> : null}
      {pesos ? <Texto variante="pequeno" style={TABULAR}>Em placas: {pesos}</Texto> : null}
      {extras ? <Texto variante="pequeno" style={TABULAR}>Carga extra: {extras}</Texto> : null}
      <QuadroPedidoEFeito exercicio={e.nome} series={e.series} />
      {aparelhos ? <TextoDoAparelho style={TABULAR} texto={aparelhos} /> : null}
      {e.nota ? (
        e.nota.texto ? <BlocoDoAluno rotulo={ROTULO_DA_NOTA} texto={e.nota.texto} /> : (
          <View style={estilos.semTexto}>
            <Selo texto={SELO_COM_NOTA} />
            <Texto variante="pequeno">{SEM_PERMISSAO_PARA_O_TEXTO}</Texto>
          </View>
        )
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  secao: { gap: espaco(1.5) },
  numeros: { gap: espaco(1.5) },
  quadros: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  // O desenho do `CartaoDeIndicador` (raio 16, respiro, rótulo em cima); no celular, duas colunas.
  quadro: { flexGrow: 1, minWidth: 0, borderRadius: 16, paddingVertical: espaco(1.5), paddingHorizontal: espaco(2), gap: espaco(0.75) },
  quadroLargo: { flexBasis: 140 },
  quadroEstreito: { flexBasis: '40%' },
  valorComIcone: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  chipDoQuadro: { minHeight: 32, justifyContent: 'center' },
  barra: { flexDirection: 'row', gap: 3 },
  segmento: { flex: 1, height: 6, borderRadius: 3 },
  chipDasNotas: { alignSelf: 'flex-start', minHeight: ALVO_TOQUE, justifyContent: 'center' },
  recordes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  recorde: { flexGrow: 1, flexBasis: 260, minWidth: 0, borderRadius: 16, padding: espaco(2), gap: espaco(1) },
  nomeDoRecorde: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  encolhe: { flexShrink: 1 },
  selos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.75) },
  regra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5) },
  exercicios: { gap: espaco(1.5) },
  exercicio: { borderRadius: RAIO, padding: espaco(2), gap: espaco(1.25) },
  nomeDoExercicio: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  semTexto: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  blocoDoAluno: { borderLeftWidth: 4, borderRadius: RAIO_CONTROLE, paddingVertical: espaco(1.25), paddingHorizontal: espaco(1.5), gap: espaco(0.5) },
  rotuloDoBloco: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  botaoLink: {
    minHeight: ALVO_TOQUE, paddingHorizontal: espaco(2), borderRadius: RAIO_CONTROLE, borderWidth: 1, justifyContent: 'center', alignItems: 'center',
    alignSelf: 'flex-start', marginRight: espaco(0.5),
  },
  rotuloDoLink: { fontFamily: fontes.semi, fontSize: 15 },
  acoesNoCelular: { flexDirection: 'row', gap: espaco(1), alignSelf: 'stretch' },
  rodapeNoCelular: { gap: espaco(1), alignSelf: 'stretch' },
  // Divide a fila com o "Visto e próximo": em 320 px o rótulo maior ainda cabe.
  vistoNoCelular: { width: undefined, flexGrow: 1, flexBasis: espaco(20), flexShrink: 1 },
  // Um terço para cada, com o motivo embaixo ou não: com base 0 o botão com motivo perdia o recuo e cortava o "Anterior".
  acaoNoCelular: { flexGrow: 1, flexBasis: '30%' },
});
