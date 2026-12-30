import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react-native';
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View, type PressableStateCallbackType } from 'react-native';

import { dataPorExtenso, semanasDoMes, somarMeses } from '../dominio/agendaCalendario';
import type { Periodo } from '../dominio/filtrosComuns';
import { dataParaTela, SEM_DADO, somarDias } from '../dominio/formatos';
import {
  limiteDosAnos, mesesDaGrade, mesPelaTecla, mesPorExtenso, mesVizinho, noLimite, periodoAoTocar, periodoParaEditar, textoDaEscolha, TEXTO_MAIS_LARGO,
  type EscolhaDeMes, type LimiteDosAnos, type MesNaGrade, type QuantidadeDoMes,
} from '../dominio/seletorDeMes';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, misturar, RAIO, RAIO_CONTROLE } from '../tema/tokens';
import { BalaoAncorado, DicaEscura, elementoDaWeb, foraDe, useDicaDePassar } from './Balao';
import { Botao } from './Botao';
import { visualDoChip } from './ChipsDeFiltro';
import { DicaDoBotao } from './DicaDoBotao';
import { Folha } from './Folha';
import { depoisDeFecharAsFolhas } from './historicoDasFolhas';
import { IconeBotao } from './IconeBotao';
import { DiaDaGrade, MesEmGrade } from './MesEmGrade';
import { sobre } from './sobre';
import { useTabEntreGatilhoEBalao } from './tabDoBalao';
import { Texto } from './Texto';
import { useTeclado } from './usoWeb';

const web = Platform.OS === 'web';
const LARGURA_DO_POPOVER = 336;
/** Do contorno ao realce de cada parte: 1 px da borda e 3 de folga, iguais nos quatro lados. */
const RECUO = 4;

interface Props {
  /** O que o mês filtra ("Mês de vencimento"): nome do grupo, começo do nome das setas e título do painel do celular. */
  rotulo: string;
  escolha: EscolhaDeMes;
  /** `AAAA-MM-DD` de Brasília. */
  hoje: string;
  aoEscolher: (escolha: EscolhaDeMes) => void;
  /**
   * Quantos itens cada mês tem, com os outros filtros em vigor: mostra o número, apaga o mês sem nenhum (que segue clicável) e
   * limita os anos. `meses` nulo (carregando ou falhou): a grade funciona sem isso. `texto`: "9 cobranças", "nenhuma cobrança".
   */
  contagem?: { meses: readonly QuantidadeDoMes[] | null | undefined; texto: (quantidade: number) => string };
  comProximos7Dias?: boolean;
  /** Só um mês por vez, até este (`AAAA-MM`): somem "Todos os meses" e "Escolher período", e mês depois dele não se escolhe. */
  ateOMes?: string;
  /** Celular: ocupa a linha. */
  cheio?: boolean;
}

/**
 * O seletor de mês do painel (22/12, `docs/planos/seletor-de-mes-22-12.md`): "‹ Dezembro 2026 ⌄ ›" dentro de uma borda só. As
 * três partes têm o mesmo realce, recuado da borda (o contorno fica sempre inteiro) e a largura é a do texto mais longo, então
 * as setas não andam debaixo do mouse. O nome abre, colado à esquerda, os atalhos e a grade de meses; "Escolher período" troca
 * o conteúdo do mesmo popover por um calendário. No celular o mesmo conteúdo vem numa folha de baixo. Não conhece regra de
 * negócio: quem usa passa a escolha em vigor, as contagens e o que fazer com a nova.
 */
export function SeletorDeMes({ rotulo, escolha, hoje, aoEscolher, contagem, comProximos7Dias, ateOMes, cheio }: Props) {
  const { cores, bordas } = useTema();
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const gatilho = useRef<View>(null);
  const grupo = useRef<View>(null);
  const balao = useRef<View>(null);
  const [aberto, setAberto] = useState(false);
  const noPopover = aberto && !celular;
  const mes = escolha && 'mes' in escolha ? escolha.mes : null;
  const anos = limiteDosAnos(contagem?.meses, hoje, mes);
  const limite = ateOMes ? { ...anos, ate: Number(ateOMes.slice(0, 4)) } : anos;
  const texto = textoDaEscolha(escolha, hoje);

  const fechar = (devolverFoco = false) => {
    setAberto(false);
    if (devolverFoco) gatilho.current?.focus();
  };
  // No celular é uma Folha: gravar no endereço espera ela devolver a entrada do histórico.
  const escolher = (nova: EscolhaDeMes) => { fechar(true); depoisDeFecharAsFolhas(() => aoEscolher(nova)); };
  const seta = (sentido: 1 | -1) => {
    const destino = mes ? mesVizinho(mes, sentido) : null;
    const semNada = destino && !noLimite(destino, limite) && contagem ? `${maiuscula(contagem.texto(0))} em ${destino.slice(0, 4)} com estes filtros.` : undefined;
    const passou = destino && ateOMes && destino > ateOMes ? 'Este é o último mês disponível.' : undefined;
    return { motivo: destino ? passou ?? semNada : 'Escolha um mês para navegar', aoTocar: () => { if (destino) aoEscolher({ mes: destino }); } };
  };

  // Esc: segura o `keydown` e fecha no `keyup`, antes do `Modal` de quem estiver por baixo (como a `DicaDeTexto`). Fora dos dois, fecha.
  useEffect(() => {
    if (!web || !noPopover) return undefined;
    const segurar = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === 'keyup') fechar(true);
    };
    const fora = (e: MouseEvent) => { if (foraDe(e.target, gatilho.current, balao.current)) fechar(); };
    document.addEventListener('keydown', segurar, true);
    document.addEventListener('keyup', segurar, true);
    document.addEventListener('mousedown', fora);
    return () => {
      document.removeEventListener('keydown', segurar, true);
      document.removeEventListener('keyup', segurar, true);
      document.removeEventListener('mousedown', fora);
    };
  });
  useTabEntreGatilhoEBalao(web && noPopover, gatilho, balao, () => fechar());

  const conteudo = <Conteudo escolha={escolha} mes={mes} hoje={hoje} limite={limite} contagem={contagem} comProximos7Dias={comProximos7Dias} ateOMes={ateOMes} aoEscolher={escolher} />;
  return (
    <>
      <View ref={grupo} role="group" aria-label={rotulo} style={[estilos.grupo, cheio && estilos.cheio, { backgroundColor: cores.campo }]} {...({ dataSet: { partes: 'sim' } } as object)}>
        <Parte rotulo={`${rotulo} anterior`} dica="Mês anterior" {...seta(-1)} estilo={estilos.seta}>
          {(cor) => <ChevronLeft size={20} color={cor} strokeWidth={2} aria-hidden />}
        </Parte>
        <Parte botao={gatilho} rotulo={`${rotulo}: ${texto}. Escolher.`} aberta={aberto} aoTocar={() => (aberto ? fechar() : setAberto(true))} estilo={cheio ? estilos.nomeCheio : undefined}>
          {() => (
            <>
              <View style={estilos.texto}>
                {/* Guarda a largura do texto mais longo, na fonte e no tamanho da pessoa. */}
                <Texto aria-hidden importantForAccessibility="no" numberOfLines={1} style={[estilos.nome, estilos.reserva]}>{TEXTO_MAIS_LARGO}</Texto>
                <Texto numberOfLines={1} accessibilityLiveRegion="polite" style={[estilos.nome, estilos.nomeAVista]}>{texto}</Texto>
              </View>
              {aberto ? <ChevronUp size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden /> : <ChevronDown size={16} color={cores.textoSuave} strokeWidth={2} aria-hidden />}
            </>
          )}
        </Parte>
        <Parte rotulo={`${rotulo} seguinte`} dica="Próximo mês" {...seta(1)} estilo={estilos.seta}>
          {(cor) => <ChevronRight size={20} color={cor} strokeWidth={2} aria-hidden />}
        </Parte>
        {/* Por cima das partes: nenhum estado delas apaga a borda. */}
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, estilos.contorno, { borderColor: cores.bordaCampo }]} />
      </View>
      {noPopover ? (
        <BalaoAncorado ancora={grupo} balaoRef={balao} aoFechar={() => fechar()} largura={LARGURA_DO_POPOVER} testID="popover-do-mes"
          propsDoBalao={{ role: 'dialog', 'aria-label': rotulo, accessibilityViewIsModal: true }}
          estilo={[estilos.popover, { backgroundColor: cores.superficie2, borderColor: cores.divisor, borderWidth: bordas.bloco }]}>
          {conteudo}
        </BalaoAncorado>
      ) : null}
      {aberto && celular ? <Folha visivel titulo={rotulo} aoFechar={() => fechar()}>{conteudo}</Folha> : null}
    </>
  );
}

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * Uma parte do seletor: alvo de 44 px com o realce recuado. Sem ter para onde ir (`motivo`) fica apagada e sem realce, mas
 * segue no Tab e diz o porquê na dica: a seta que chega ao último ano não perde o foco de quem a apertou.
 */
function Parte({ botao, rotulo, dica, motivo, aberta, aoTocar, estilo, children }: {
  botao?: RefObject<View | null>; rotulo: string; dica?: string; motivo?: string; aberta?: boolean; aoTocar: () => void;
  estilo?: object; children: (cor: string) => ReactNode;
}) {
  const { cores } = useTema();
  const proprio = useRef<View>(null);
  const alvo = botao ?? proprio;
  const id = useId();
  const textoDaDica = motivo ?? dica;
  const passar = useDicaDePassar(web && !!textoDaDica);
  // Pelas props, o `aria-disabled` viraria `disabled` no react-native-web e a parte sairia do Tab (como na `DicaDoBotao`).
  useEffect(() => {
    if (motivo) elementoDaWeb(alvo.current)?.setAttribute('aria-disabled', 'true');
    else elementoDaWeb(alvo.current)?.removeAttribute('aria-disabled');
  }, [alvo, motivo]);
  const fundo = (e: PressableStateCallbackType) => {
    if (motivo) return 'transparent';
    if (e.pressed) return misturar(cores.sobre, cores.texto, 0.1);
    return aberta || sobre(e) ? cores.sobre : 'transparent';
  };
  return (
    <>
      <Pressable ref={alvo} accessibilityRole="button" accessibilityLabel={rotulo} accessibilityHint={web ? undefined : textoDaDica}
        accessibilityState={web ? undefined : { disabled: !!motivo, expanded: aberta }}
        aria-haspopup={aberta === undefined ? undefined : 'dialog'} aria-expanded={aberta} aria-describedby={web && textoDaDica ? id : undefined}
        onHoverIn={passar.entrar} onHoverOut={passar.sair} onBlur={passar.desfocar}
        // O clique também foca: a dica do nome só abre no foco do teclado; a do motivo, em qualquer um (no toque não há mouse).
        onFocus={() => { if (motivo || elementoDaWeb(alvo.current)?.matches(':focus-visible')) passar.focar(); }}
        onPress={motivo ? undefined : aoTocar} style={[estilos.alvo, estilo]}>
        {(e) => <View style={[estilos.realce, { backgroundColor: fundo(e) }]}>{children(motivo ? cores.textoSuave : cores.texto)}</View>}
      </Pressable>
      {web && textoDaDica ? <View id={id} style={estilos.oculto}><Texto>{textoDaDica}</Texto></View> : null}
      {passar.aberta && textoDaDica ? <DicaEscura ancora={alvo} texto={textoDaDica} alinhar="centro" aoEntrar={passar.ficar} aoSair={passar.sair} /> : null}
    </>
  );
}

interface PropsDoConteudo extends Pick<Props, 'escolha' | 'hoje' | 'contagem' | 'comProximos7Dias' | 'ateOMes' | 'aoEscolher'> { mes: string | null; limite: LimiteDosAnos }

/** O que o popover e a folha mostram: os atalhos com a grade de meses ou, em "Escolher período", o calendário. */
function Conteudo({ escolha, mes, hoje, limite, contagem, comProximos7Dias, ateOMes, aoEscolher }: PropsDoConteudo) {
  const [noPeriodo, setNoPeriodo] = useState(false);
  if (noPeriodo) return <EscolhaDoPeriodo inicial={periodoParaEditar(escolha)} mes={mes ?? hoje.slice(0, 7)} hoje={hoje} aoVoltar={() => setNoPeriodo(false)} aoAplicar={(periodo) => aoEscolher({ periodo })} />;
  return (
    <View style={estilos.conteudo}>
      <View role="group" aria-label="Atalhos" style={estilos.atalhos}>
        <Atalho rotulo="Este mês" aoTocar={() => aoEscolher({ mes: hoje.slice(0, 7) })} />
        {comProximos7Dias ? <Atalho rotulo="Próximos 7 dias" marcado={!!escolha && 'proximos7Dias' in escolha} aoTocar={() => aoEscolher({ proximos7Dias: true })} /> : null}
        {ateOMes ? null : (
          <>
            <Atalho rotulo="Todos os meses" marcado={!escolha} aoTocar={() => aoEscolher(null)} />
            <Atalho rotulo="Escolher período" marcado={!!escolha && 'periodo' in escolha} aoTocar={() => setNoPeriodo(true)} />
          </>
        )}
      </View>
      <GradeDeMeses mes={mes} hoje={hoje} limite={limite} contagem={contagem} ateOMes={ateOMes} aoEscolher={(m) => aoEscolher({ mes: m })} />
    </View>
  );
}

function Atalho({ rotulo, marcado = false, aoTocar }: { rotulo: string; marcado?: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} accessibilityState={{ selected: marcado }} {...(web ? { 'aria-pressed': marcado } as object : null)}
      onPress={aoTocar} style={(e) => { const v = visualDoChip(cores, marcado, sobre(e)); return [estilos.atalho, { backgroundColor: v.fundo, borderColor: v.borda }]; }}>
      <Texto numberOfLines={1} style={[estilos.nome, { color: visualDoChip(cores, marcado, false).texto, fontFamily: marcado ? fontes.semi : fontes.medio }]}>{rotulo}</Texto>
    </Pressable>
  );
}

/** "‹ 2026 ›" e os 12 meses em 3 × 4: uma parada só no Tab, as setas andam (e viram o ano), Enter escolhe. */
function GradeDeMeses({ mes, hoje, limite, contagem, ateOMes, aoEscolher }: { mes: string | null; hoje: string; limite: LimiteDosAnos; contagem: Props['contagem']; ateOMes?: string; aoEscolher: (mes: string) => void }) {
  const [cursor, setCursor] = useState(mes ?? hoje.slice(0, 7));
  const grade = useRef<View>(null);
  const focar = useRef(true);
  const ano = Number(cursor.slice(0, 4));
  const depoisDoFim = (m: string) => !!ateOMes && m > ateOMes;
  const irPara = (m: string) => setCursor(ateOMes && depoisDoFim(m) ? ateOMes : m);
  // Ao abrir e a cada seta, o foco vai ao mês do cursor; trocar o ano pelas setas ‹ › deixa o foco nelas.
  useEffect(() => {
    if (focar.current) elementoDaWeb(grade.current)?.querySelector<HTMLElement>('[data-cursor]')?.focus({ preventScroll: true });
    focar.current = false;
  }, [cursor]);
  useTeclado(true, ({ key, alvo }) => {
    if (!alvo || !elementoDaWeb(grade.current)?.contains(alvo)) return false;
    const destino = mesPelaTecla(cursor, key, limite);
    if (!destino) return false;
    focar.current = true;
    irPara(destino);
    return true;
  });
  const trocarAno = (sentido: 1 | -1) => {
    const destino = `${ano + sentido}${cursor.slice(4)}`;
    return noLimite(destino, limite) ? () => irPara(destino) : undefined;
  };
  const [antes, depois] = [trocarAno(-1), trocarAno(1)];
  const semAno = (a: number) => (contagem ? `${maiuscula(contagem.texto(0))} em ${a} com estes filtros.` : undefined);
  return (
    <View style={estilos.meses}>
      <View style={estilos.ano}>
        <IconeBotao Icone={ChevronLeft} rotulo="Ano anterior" desabilitado={!antes} motivo={semAno(ano - 1)} aoTocar={() => antes?.()} />
        <Texto variante="subtitulo" numerico accessibilityLiveRegion="polite">{ano}</Texto>
        <IconeBotao Icone={ChevronRight} rotulo="Próximo ano" desabilitado={!depois} motivo={semAno(ano + 1)} aoTocar={() => depois?.()} />
      </View>
      <View ref={grade} role="group" aria-label={`Meses de ${ano}`} style={estilos.grade}>
        {mesesDaGrade(ano, { meses: contagem?.meses, hoje, escolhido: mes }).map((m) => (
          <CelulaDoMes key={m.mes} mes={m} noCursor={m.mes === cursor} contagem={contagem} desabilitado={depoisDoFim(m.mes)} aoTocar={() => aoEscolher(m.mes)} />
        ))}
      </View>
    </View>
  );
}

function CelulaDoMes({ mes: m, noCursor, contagem, desabilitado, aoTocar }: { mes: MesNaGrade; noCursor: boolean; contagem: Props['contagem']; desabilitado: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  const texto = m.escolhido ? cores.sobreAcao : m.quantidade === 0 || desabilitado ? cores.textoSuave : cores.texto;
  const rotulo = [mesPorExtenso(m.mes), m.quantidade === null ? null : contagem?.texto(m.quantidade), m.atual ? 'mês atual' : null].filter(Boolean).join(', ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={rotulo} accessibilityState={{ selected: m.escolhido, disabled: desabilitado }} disabled={desabilitado}
      {...(web ? { tabIndex: noCursor ? 0 : -1, 'aria-pressed': m.escolhido, 'aria-current': m.atual ? 'date' : undefined, dataSet: noCursor ? { cursor: 'sim' } : undefined } as object : null)}
      onPress={aoTocar}
      style={(e) => [estilos.celula, { backgroundColor: m.escolhido ? cores.acao : sobre(e) ? cores.sobre : 'transparent', borderColor: m.atual ? cores.bordaCampo : 'transparent' }]}>
      <Texto style={[estilos.mes, { color: texto, fontFamily: (m.quantidade === 0 || desabilitado) && !m.escolhido ? fontes.normal : fontes.semi }]}>{m.curto}</Texto>
      {/* Com as contagens, a linha do número fica guardada também no mês vazio: os nomes não desalinham. */}
      {m.quantidade === null ? null : <Texto numerico style={[estilos.quantidade, { color: m.escolhido ? cores.sobreAcao : cores.textoSuave }]}>{m.quantidade || ' '}</Texto>}
    </Pressable>
  );
}

/** O calendário de "Escolher período": o primeiro toque é o início, o segundo o fim; só "Aplicar" muda a lista. */
function EscolhaDoPeriodo({ inicial, mes, hoje, aoVoltar, aoAplicar }: { inicial: Periodo; mes: string; hoje: string; aoVoltar: () => void; aoAplicar: (p: Periodo) => void }) {
  const { cores } = useTema();
  const [periodo, setPeriodo] = useState(inicial);
  const [cursor, setCursor] = useState(inicial.de ?? (mes === hoje.slice(0, 7) ? hoje : `${mes}-01`));
  // O dia do cursor só aparece para quem anda pelas setas do teclado.
  const [peloTeclado, setPeloTeclado] = useState(false);
  const caixa = useRef<View>(null);
  useEffect(() => { elementoDaWeb(caixa.current)?.focus({ preventScroll: true }); }, []);
  const { de, ate } = periodo;
  const titulo = mesPorExtenso(cursor);
  const semanas = semanasDoMes(cursor, hoje).map((s) => s.map((d) => (d.doMes ? d : null))).filter((s) => s.some(Boolean));
  const escolher = (dia: string) => { setPeriodo(periodoAoTocar(periodo, dia)); setCursor(dia); };
  const irParaMes = (sentido: 1 | -1) => () => { setPeloTeclado(false); setCursor(`${somarMeses(cursor, sentido).slice(0, 7)}-01`); };
  const completo = !!de && !!ate;
  return (
    <View ref={caixa} role="group" aria-label="Escolher período" style={estilos.conteudo} {...(web ? { tabIndex: -1 } : null)}>
      <View style={estilos.pontas} accessibilityLiveRegion="polite">
        <Ponta rotulo="Início" data={de} esperando={!de || completo} />
        <Ponta rotulo="Fim" data={ate} esperando={!!de && !ate} />
      </View>
      <View>
        <MesEmGrade titulo={titulo} rotulo={`Dias de ${titulo}`} semanas={semanas} aoAnterior={irParaMes(-1)} aoProximo={irParaMes(1)}
          aoAndar={(dias) => { setPeloTeclado(true); setCursor(somarDias(cursor, dias)); }} aoEscolher={() => escolher(cursor)}
          desenharDia={(d) => {
            const [inicio, fim] = [d.data === de, d.data === ate];
            const ponta = inicio || fim;
            const dentro = completo && d.data >= de && d.data <= ate;
            return (
              <View style={[estilos.dia, dentro && { backgroundColor: cores.acaoSuave }, inicio && estilos.primeiro, (fim || !completo) && estilos.ultimo]}>
                <DiaDaGrade dia={d.dia} hoje={d.hoje} rotulo={`${dataPorExtenso(d.data)}${inicio ? ', início' : ''}${fim ? ', fim' : ''}`}
                  corDoNumero={ponta ? cores.sobreAcao : cores.texto} fundo={ponta ? cores.acao : undefined}
                  contorno={peloTeclado && d.data === cursor ? cores.anelFoco : undefined} sinal={<></>} aoTocar={() => { setPeloTeclado(false); escolher(d.data); }} />
              </View>
            );
          }} />
      </View>
      <View style={estilos.acoes}>
        <Botao rotulo="Voltar" tipo="secundario" aoTocar={aoVoltar} />
        <DicaDoBotao rotulo="Aplicar" motivo={completo ? undefined : 'Escolha o início e o fim.'}>
          {(motivo) => <Botao rotulo="Aplicar" desabilitado={!completo} motivo={motivo} aoTocar={() => aoAplicar(periodo)} />}
        </DicaDoBotao>
      </View>
    </View>
  );
}

function Ponta({ rotulo, data, esperando }: { rotulo: string; data: string | null; esperando: boolean }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.ponta, { borderColor: esperando ? cores.bordaCampo : cores.divisor }]}>
      <Texto variante="pequeno" cor="suave">{rotulo}</Texto>
      <Texto style={estilos.nome}>{data ? dataParaTela(data) : SEM_DADO}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { flexDirection: 'row', alignItems: 'center', height: ALVO_TOQUE, borderRadius: RAIO_CONTROLE, flexShrink: 0 },
  cheio: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  contorno: { borderWidth: 1, borderRadius: RAIO_CONTROLE },
  alvo: { height: ALVO_TOQUE, padding: RECUO, borderRadius: RAIO_CONTROLE },
  seta: { width: ALVO_TOQUE, flexShrink: 0 },
  nomeCheio: { flex: 1, minWidth: 0 },
  realce: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(0.75), paddingHorizontal: espaco(0.75), borderRadius: RAIO_CONTROLE - RECUO },
  texto: { flexShrink: 1, minWidth: 0 },
  // `userSelect` no próprio texto (o `Texto` liga a seleção): clicar várias vezes não seleciona o nome do mês.
  nome: { fontSize: 14, fontFamily: fontes.semi, fontVariant: ['tabular-nums'], userSelect: 'none' },
  reserva: { opacity: 0 },
  nomeAVista: { position: 'absolute', left: 0, right: 0, textAlign: 'center' },
  oculto: { display: 'none' },
  popover: { borderRadius: RAIO, padding: espaco(2) },
  conteudo: { gap: espaco(1.5) },
  atalhos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  // Dois por linha: "Escolher período" e "Próximos 7 dias" não cabem em quatro, e três deixariam um sozinho.
  atalho: { flexGrow: 1, flexBasis: '45%', minHeight: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espaco(1), borderWidth: 1, borderRadius: ALVO_TOQUE / 2 },
  meses: { gap: espaco(0.5) },
  ano: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.5) },
  // 30% com o vão: sempre três por linha.
  celula: { flexGrow: 1, flexBasis: '30%', height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: RAIO_CONTROLE },
  mes: { fontSize: 14, lineHeight: 18 },
  quantidade: { fontSize: 12, lineHeight: 14 },
  pontas: { flexDirection: 'row', gap: espaco(1) },
  ponta: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), minHeight: 36, paddingHorizontal: espaco(1.25), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  dia: { flex: 1, minWidth: 0, flexDirection: 'row' },
  primeiro: { borderTopLeftRadius: ALVO_TOQUE / 2, borderBottomLeftRadius: ALVO_TOQUE / 2 },
  ultimo: { borderTopRightRadius: ALVO_TOQUE / 2, borderBottomRightRadius: ALVO_TOQUE / 2 },
  acoes: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: espaco(1) },
});
