import { BookOpen, CheckCheck, Play, StickyNotePlus, Trophy } from 'lucide-react-native';
import { Fragment, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AnteriorDoExercicio, Configuracao, DemonstracaoDoAluno, EtapaRegistrada, ExercicioPlano, OrigemDaReferencia, Serie, UltimaCarga } from '../api/tipos';
import { comCadastro, lerMontagem, maquinaDoExercicio, PREFIXO_DA_PRIMEIRA_MAQUINA, ultimaMontagemDe, type MontagemDoAparelho } from '../dominio/aparelho';
import { kgDasPlacas } from '../dominio/pilhaDaMaquina';
import { maquinaNova, registroParaRepetir } from '../dominio/cargaEAjustes';
import { cargaIlegivel as cargaDeFormaDesconhecida } from '../dominio/modoDeCarga';
import { pesoEfetivoDaPlaca, placasDaSugestao, textoDasPlacas } from '../dominio/cargaEmPlacas';
import { textoDaCarga, type CargaExtra } from '../dominio/unidadeDeCarga';
import { cargasPossiveisDoExercicio, tipoDoExercicio } from '../dominio/cargasPossiveis';

import { calcularCargasDoExercicio, cargaQueContaComoReferencia, ehSerieDeTrabalho, textoDaOrigem, passoDaCarga, usaCargaDeTrabalho } from '../dominio/cargas';
import { pedeDivisao, pedidoParaOAluno, perfilDaSerie } from '../dominio/perfilDeResistencia';
import { pesoPorPontoDaSerie, soNosPontos } from '../dominio/pesoPorPonto';
import { maquinaSemDivisao } from '../dominio/maquinaSemDivisao';
import { ehSerieSomenteGuia, papelDe } from '../dominio/metodologia';
import { InterruptorDoAquecimento } from './InterruptorDoAquecimento';
import { LinhaSomenteGuia } from './LinhaSomenteGuia';
import { contagemDoExercicio, seriesDaContagem } from '../dominio/semana';
import { etapasDaSerie } from '../dominio/etapas';
import { seriesParaMarcarTodas, type Digitado, type SerieParaMarcar } from '../dominio/marcarTodas';
import { foraDoLimite } from '../dominio/preenchidas';
import { textosDeExecucao } from '../dominio/execucaoDoExercicio';
import { aplicarRascunho, type MudancaDoRascunho, type RascunhosDeSerie, type ValoresDoRascunho } from '../dominio/rascunhoDaSerie';
import type { Recorde } from '../dominio/recordesPessoais';
import { mesmaPrescricao, repeticaoDaAnterior, repeticaoDaUltimaVez, usarNasProximas } from '../dominio/repetirSerie';
import { anteriorDaSerie, textoDoAnterior } from '../dominio/seriesAnteriores';
import { cabecalhoDoExercicio, contaEmBlocos, indiceDaSerieAtiva, placasDaBase, melhorWsDeHoje, metaDaLinhaDaSerie, recordeDaWs, textoDasSeriesFeitas, textoDoRecordeDaWs } from '../dominio/telaDoExercicio';
import { acompanharPendente, digitarPendente, type ValorPendente } from '../dominio/valorPendente';
import { videoValido } from '../dominio/video';
import { useAparelhosDoAluno, usePlacasDoExercicio } from '../offline/AlunoProvider';
import type { RegistroLocal } from '../offline/repositorioLocal';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, LARGURA_FORMULARIO, RAIO } from '../tema/tokens';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { Botao } from '../ui/Botao';
import { demonstracaoDe } from '../dominio/demonstracaoExercicio';
import { DemonstracaoDoExercicio } from '../ui/DemonstracaoDoExercicio';
import { Folha } from '../ui/Folha';
import { PrincipalComApoio } from '../ui/PrincipalComApoio';
import { ProvedorDaPrevia } from '../ui/emPrevia';
import { useAreaDaTela } from '../ui/useAreaDaTela';
import { fundoPintado, superficiePintada } from '../ui/superficiePintada';
import { Texto } from '../ui/Texto';
import { BlocoDaCargaDeTrabalho } from './BlocoDaCargaDeTrabalho';
import { exercicioPodeEmPlacas } from './exercicioEmPlacas';
import { CartaoSerieComEtapas } from './CartaoSerieComEtapas';
import { DicaDoRegistro } from './DicaDoRegistro';
import { colunasDoExercicio, TOPO_DA_COLUNA_DO_EXERCICIO } from './exercicio/colunasDoExercicio';
import { useVideoNaFolha } from './exercicio/useVideoNaFolha';
import { VideoProprioDoExercicio, type VideoParaVer } from './exercicio/VideoProprioDoExercicio';
import { VideoDoExercicio } from './exercicio/VideoDoExercicio';
import { BlocoDeCardio } from './cardio/BlocoDeCardio';
import { CartaoSerieDeCardio } from './CartaoSerieDeCardio';
import { EquipamentoDoExercicio } from './EquipamentoDoExercicio';

import { useEscolhaDePlacas } from './EscolhaDePlacas';
import { ESTREITO } from './PartesDaSerie';
import { RecadoDoTreinador } from './RecadoDoTreinador';
import { LinhaDaSerie } from './LinhaDaSerie';
import { AvisoSemDivisao } from './AvisoSemDivisao';
import { BotaoNaPrevia } from './BotaoNaPrevia';
import { BotaoDaNota, PainelDaNota, type DadosDaNotaDoExercicio } from './NotaDoExercicio';
import { ehExercicioDeCardio, selosDaSerie } from './serieDoAluno';

export interface DadosSerie {
  carga: number | null;
  repeticoes: number | null;
  concluida: boolean;
  /** Só nas séries com etapas (Cluster, Rest-pause): a lista inteira, trocada a cada gravação. */
  etapas?: EtapaRegistrada[] | null;
  referenciaCarga?: number | null;
  referenciaOrigem?: OrigemDaReferencia | null;
  /** Em placas (`dominio/cargaEmPlacas`): as placas e o peso da placa deste registro; `carga` segue em kg. Ausentes = em kg. */
  placas?: number | null;
  pesoDaPlacaKg?: number | null;
  /** Carga extra (base + adicional como digitados); `carga` é a soma em kg. Ausente/nulo = carga simples. */
  cargaExtra?: CargaExtra | null;
  /** Aparelho, ajustes e anilhas do dia (`dominio/aparelho`); nulo/ausente = sem aparelho. */
  montagem?: MontagemDoAparelho | null;
}

interface Props {
  exercicio: ExercicioPlano;
  /** Data do registro (ISO). */
  data: string;
  /** Carga de trabalho do dia que o aluno digitou (ou `null`). */
  cargaDoDia: number | null;
  /** Última carga de trabalho registrada antes desta data (servidor ou aparelho): base das sugestões e do recorde. */
  ultima: UltimaCarga | null;
  registroDe: (serieUid: string) => RegistroLocal | undefined;
  config: { arredondamentoKg: number; tipoTrabalho: string; metodologia?: Configuracao };
  aoMudarCargaDoDia: (carga: number | null) => void;
  aoRegistrar: (serieUid: string, dados: DadosSerie) => void;
  /** "Marcar todas": as séries por fazer, só com o digitado (`dominio/marcarTodas`). Sem ela (testes) não há o botão. */
  aoMarcarTodas?: (series: SerieParaMarcar[]) => void;
  /**
   * O digitado antes de a série ser salva, guardado no aparelho a cada mudança (`useSessaoDoDia.rascunhoDe`/`salvarRascunho`). Sem eles
   * (prévia do treinador, testes) fica só na memória da tela.
   */
  rascunhoDe?: (serieUid: string) => ValoresDoRascunho | null;
  salvarRascunho?: (serieUid: string, mudanca: MudancaDoRascunho | null) => void;
  /** Há internet? Liga a linha da situação de cada série ("Salva, aguardando internet"); ausente (prévia, testes) = sem ela. */
  online?: boolean;
  /** A série aberta da sanfona mudou (nulo = nenhuma): as outras já preenchidas são salvas. */
  aoAbrirSerie?: (serieUid: string | null) => void;
  /** Botão "Descanso 1:30" da linha de ações (`DescansoManual`); some na prévia. */
  acaoDescanso?: ReactNode;
  /**
   * A nota do exercício nesta data (D5), da rota do aluno com "Concluir treino" ligado: o botão "Nota" ao lado do Descanso e
   * o campo logo abaixo. Sem ela não há nota; na prévia o botão aparece desabilitado.
   */
  nota?: DadosDaNotaDoExercicio;
  /** Atalho para o histórico no cabeçalho das séries; some na prévia. */
  acaoHistorico?: ReactNode;
  /** Botão "Senti dor" da linha de ações (`SentiDor`); só a rota do aluno passa. */
  acaoDor?: ReactNode;
  /** Inicia o cronômetro com a pausa da técnica (cluster, rest pause); sem ele, o botão não aparece. `rotulo` vai na barra; `origem` liga o cronômetro à etapa. */
  aoIniciarPausa?: (segundos: number, rotulo?: string, opcoes?: { origem?: string; automatica?: boolean }) => void;
  /** Encerra a pausa que nasceu da etapa desfeita (só a dela). */
  aoCancelarPausa?: (origem: string) => void;
  /** Versão do plano, série e data da série (identidade da execução da pausa entre etapas). */
  chaveDaExecucao: (serieUid: string) => string;
  /** Imagem ou GIF do exercício (própria ou do catálogo), dentro do "Como fazer"; nulo = nada para mostrar. */
  demonstracao?: DemonstracaoDoAluno | null;
  /** Vídeo que a equipe enviou: vale antes do link do plano, e o botão aparece mesmo sem link. Também na prévia (`buscar` é de quem monta). */
  videoProprio?: VideoParaVer | null;
  /**
   * O descanso por série vale (padrão). Falso nos membros de superset, tri-set, giant set, circuito e
   * agonista-antagonista: o descanso é o do grupo, depois da volta, e não aparece na série.
   */
  descansoNaSerie?: boolean;
  /** Recordes pessoais de cada série nesta data (`serieUid` → recordes; Engajamento 0.2): a medalha ao lado do número. */
  recordes?: Record<string, Recorde[]>;
  /** A última vez do exercício (Engajamento 0.3): a linha "Último registro" de cada série; nulo = nunca feito ou chave desligada. */
  ultimaVez?: AnteriorDoExercicio | null;
  /**
   * "Ver como o aluno" (C34), só leitura: os botões de marcar e registrar ficam desabilitados e nada é gravado nem lido do
   * aparelho (as ações viram nada, não há registro, rascunho no aparelho, pausa nem demonstração).
   */
  previa?: boolean;
  /** Na prévia do treinador: a escolha kg ⇄ placas que o aluno fez neste exercício (o mesmo que ele vê); sem ela, kg. Só leitura. */
  placasDaPrevia?: { emPlacas: boolean; pesoDaPlacaKg: number | null } | null;
  /** Na prévia: o botão Nota no lugar (desabilitado), quando a tela do aluno o teria ("Concluir treino" ligado). */
  notaNaPrevia?: boolean;
  /** "Anotar aquecimento e feeder" (`useAnotarAquecimento`; na prévia, o padrão da consultoria): essas séries ganham os campos. */
  anotarAquecimento?: boolean;
  /** Muda a escolha do aluno; sem ela (prévia) o interruptor fica desabilitado. */
  aoAnotarAquecimento?: (ligado: boolean) => void;
  /**
   * Web larga, decidida pela rota com a mesma régua (`exercicio/colunasDoExercicio`): o exercício numa coluna de apoio à
   * esquerda, fixa ao rolar (`topo` da rota, meta com o Histórico e as seções Descanso, Vídeo embutido e "Como fazer"
   * aberto), a carga de trabalho com as séries numa coluna só (com o `fim` da rota embaixo) e, na faixa larga em diante, a
   * 3ª coluna com o próximo exercício e o histórico aberto. Sem ele (celular, prévia do treinador), o desenho de sempre.
   */
  emColunas?: {
    topo: ReactNode;
    fim: ReactNode;
    /** Altura das barras da rota fora da rolagem (topo e rodapé), medida: a coluna do exercício não passa da área que rola. */
    alturaForaDaRolagem: number;
    /** O cartão do próximo exercício (nulo no último). */
    proximo?: ReactNode;
    /** O histórico aberto, sem folha (`RecentesDoHistorico` e `PorDataDoHistorico`); nulo em cardio e exercício livre. */
    historico?: { recentes: ReactNode; porData: (comRotulo: boolean) => ReactNode } | null;
  };
}

const SEM_EFEITO = () => undefined;

/**
 * Na prévia as ações viram nada, o aparelho não é lido (`registroDe` sempre vazio, rascunho só na memória) e a
 * demonstração, que busca a imagem pela rota do aluno, não aparece. Um lugar só, para a garantia não depender de quem
 * monta a tela. O Descanso e o Histórico ficam no lugar: dentro da prévia eles mesmos se desabilitam (`useEmPrevia`). Sem `rascunhoDe`/`salvarRascunho` (prévia, testes) o digitado fica num mapa da própria tela.
 */
export function ExercicioAluno(props: Props) {
  const [naMemoria, setNaMemoria] = useState<RascunhosDeSerie>({});
  const memoria = {
    rascunhoDe: (uid: string) => naMemoria[uid] ?? null,
    salvarRascunho: (uid: string, m: MudancaDoRascunho | null) => setNaMemoria((antes) => aplicarRascunho(antes, uid, m, '')),
  };
  const p: Props = props.previa
    ? { ...props, ...memoria, registroDe: SEM_EFEITO, aoMudarCargaDoDia: props.aoMudarCargaDoDia ?? SEM_EFEITO, aoRegistrar: SEM_EFEITO, aoMarcarTodas: SEM_EFEITO, aoIniciarPausa: undefined, aoCancelarPausa: undefined, demonstracao: null, nota: undefined, online: undefined, aoAbrirSerie: undefined }
    : props.rascunhoDe && props.salvarRascunho ? props : { ...props, ...memoria };
  return (
    <ProvedorDaPrevia value={!!props.previa}>
      {props.previa ? <CorpoDoExercicio {...p} placas={props.placasDaPrevia ? { ...props.placasDaPrevia, definir: async () => ({ ok: true as const }) } : null} /> : <CorpoComPlacas {...p} />}
    </ProvedorDaPrevia>
  );
}

/** kg ⇄ placas do exercício (do aparelho do aluno; a prévia do treinador não tem `AlunoProvider` e fica em kg). */
type PlacasDaTela = ReturnType<typeof usePlacasDoExercicio>;

function CorpoComPlacas(p: Props) {
  const placas = usePlacasDoExercicio(p.exercicio.exercicioId);
  return <CorpoDoExercicio {...p} placas={placas} />;
}

/**
 * Exercício na tela do aluno (redesenho de 25/11, "Treino na academia"): a linha "Peso livre · 3 séries · meta da WS: 6 a 8
 * reps", três botões de mesma altura (Vídeo, Como fazer, Descanso), o bloco da carga de trabalho de hoje (só com séries em % da WS),
 * o cabeçalho "Séries 0 de 3 feitas" com o Histórico e uma linha por série. Com todas feitas e a WS de hoje acima da
 * anterior, o aviso de recorde. O nome do exercício (o h1) e a barra de baixo são da rota. Com `emColunas` (web larga), as
 * mesmas peças em duas colunas (`ui/PrincipalComApoio`).
 */
function CorpoDoExercicio(p: Props & { placas: PlacasDaTela | null }) {
  const unidade = useUnidadeDeCarga();
  const { cores, variante, preferencias } = useTema();
  const { aparelhos } = useAparelhosDoAluno();
  const area = useAreaDaTela();
  const e = p.exercicio;
  const [comoFazerAberto, abrirComoFazer] = useState(false);
  // Sanfona das séries: a aberta é a primeira não feita, ou a pendente que o aluno tocou para registrar fora de ordem.
  const [focoUid, setFocoUid] = useState<string | null>(null);
  // A série feita em edição ("Editando"): é a única aberta enquanto durar; abrir outra encerra a edição (o digitado já está gravado).
  const [editandoUid, setEditandoUid] = useState<string | null>(null);
  const [notaAberta, setNotaAberta] = useState(false);
  // O toque no "Nota" com o campo aberto chega depois do blur, que já fechou (e salvou): não reabre logo em seguida.
  const notaFechadaEm = useRef(0);
  const fecharNota = () => { notaFechadaEm.current = Date.now(); setNotaAberta(false); };
  const tocarNaNota = () => {
    if (notaAberta) return fecharNota();
    if (Date.now() - notaFechadaEm.current > 400) setNotaAberta(true);
  };
  const base = p.cargaDoDia ?? p.ultima?.carga ?? null;
  // A base digitada chega gravada depois (B1, 30/10): a caixa mostra o que foi digitado até lá; a conta usa a gravada.
  // A caixa só mostra o que o aluno digitou (D1, 02/11): a última carga fica apagada dentro dela, como sugestão.
  const [pendenteDaBase, setPendenteDaBase] = useState<ValorPendente<number | null> | undefined>(undefined);
  const baseAcompanhada = acompanharPendente(pendenteDaBase, p.cargaDoDia);
  if (baseAcompanhada !== pendenteDaBase) setPendenteDaBase(baseAcompanhada);
  const baseNaCaixa = baseAcompanhada ? baseAcompanhada.valor : p.cargaDoDia;
  const mudarBase = (v: number | null) => {
    setPendenteDaBase(digitarPendente(baseAcompanhada, v, p.cargaDoDia));
    p.aoMudarCargaDoDia(v);
  };
  const cargasDoDia: Record<string, number | null> = {};
  // Só a carga de série feita (ou com etapa feita) serve de referência: desmarcar tira da conta (31/10).
  for (const s of e.series) cargasDoDia[s.uid] = cargaQueContaComoReferencia(p.registroDe(s.uid));
  const temCargaManual = (baseNaCaixa ?? p.cargaDoDia) != null;
  // Placas (D5, D7 e D20): exercício de máquina da biblioteca, com peso e com alguma série sem etapas e de carga legível.
  // Fora da máquina a escolha lembrada (`em_placas`) é ignorada: tudo em kg, sem apagar a escolha.
  const placasDisponiveis = !!p.placas && exercicioPodeEmPlacas(e);
  const emPlacas = placasDisponiveis && !!p.placas?.emPlacas;
  const pesoDaPlacaKg = p.placas?.pesoDaPlacaKg ?? null;
  // A academia do aparelho (só do aluno: a prévia do treinador leria as preferências DELE) e nunca em placas.
  // Na máquina de pino valem as placas da máquina usada por último neste exercício.
  const daMaquina = e.exercicioId ? maquinaDoExercicio(aparelhos, e.exercicioId)?.pesos : null;
  const possiveis = p.previa ? null : cargasPossiveisDoExercicio(preferencias, e, emPlacas, kgDasPlacas(daMaquina, unidade));
  const cardio = ehExercicioDeCardio(e);
  const ultima = cardio ? null : (p.ultimaVez ?? null);
  // A escolha de tipo é do aluno: a prévia do treinador leria as preferências DELE.
  const tipoDeEquipamento = tipoDoExercicio((!p.previa && preferencias.tipoDeEquipamentoPorExercicio) || {}, e);
  // "Carga e ajustes": o registro que o cartão da série repete e a memória de máquinas (só exercício da biblioteca).
  const cargaEAjustesDaSerie = (i: number) => {
    const id = p.previa ? null : e.exercicioId;
    const daUltimaVez = anteriorDaSerie(ultima, e, i);
    const anterior = registroParaRepetir({
      hoje: i > 0 ? p.registroDe(e.series[i - 1]!.uid) : null, mesmaPrescricao: i > 0 && mesmaPrescricao(e.series[i - 1]!, e.series[i]!), ultima: daUltimaVez, guardada: id ? ultimaMontagemDe(aparelhos, id) : null, aparelhos,
    });
    return {
      tipo: tipoDeEquipamento,
      anterior: anterior && !id ? { ...anterior, montagem: null } : anterior,
      aparelho: id ? { exercicioId: id, data: p.data } : null,
    };
  };
  // Perfil de resistência: o peso de cada ponto só se lança onde há máquina guardada (exercício da biblioteca) e em kg; em placas
  // e na prévia o pedido vai em texto.
  const semCarga = e.unidade === 'nenhuma';
  const semPontos = p.previa || emPlacas || !e.exercicioId || semCarga;
  // A máquina da última vez, com o nome de agora; sem nenhuma, a primeira do exercício.
  const maquinaDosPontos = (i: number) => {
    const id = e.exercicioId!;
    const daVez = cargaEAjustesDaSerie(i).anterior?.montagem;
    if (daVez) return comCadastro(daVez, aparelhos);
    const primeira = maquinaDoExercicio(aparelhos, id) ?? maquinaNova(aparelhos, id, `${PREFIXO_DA_PRIMEIRA_MAQUINA}${id}`);
    return { aparelhoId: primeira.id, apelido: primeira.apelido, ajustes: [] };
  };
  const pelaCarga = calcularCargasDoExercicio(e, baseNaCaixa ?? base, cargasDoDia, {
    ...p.config, ultima: p.ultima, cargaManual: temCargaManual, unidade, cargasPossiveis: possiveis,
  });
  // "Minha máquina não divide o peso": a série volta ao peso total, com o pedido em texto (`dominio/maquinaSemDivisao`).
  const naoDividem = e.series.map((s) => {
    const divisao = p.previa || !e.exercicioId || semCarga ? null : perfilDaSerie(e, s)?.divisao;
    if (!divisao?.length) return null;
    const registro = p.registroDe(s.uid);
    const montagem = registro?.concluida ? registro.montagem : (p.rascunhoDe?.(s.uid)?.montagem ?? registro?.montagem);
    return maquinaSemDivisao(aparelhos, e.exercicioId!, lerMontagem(montagem), divisao);
  });
  const porPonto = e.series.map((s, i) => (semPontos || naoDividem[i] || !pedeDivisao(e, s) ? null : pesoPorPontoDaSerie({
    exercicio: e, indice: i, cargasDoDia, registroDe: p.registroDe, academia: preferencias.academia,
    cargaDeHoje: temCargaManual ? (baseNaCaixa ?? base) : null, sugestaoKg: pelaCarga[i]!.sugestao, maquina: maquinaDosPontos(i),
  })));
  // Com a divisão sugerida a carga é a soma dos pontos, para o ✓ gravar o mesmo número que a faixa mostra.
  const calculadas = pelaCarga.map((c, i) => { const d = porPonto[i]?.sugestao; return d ? { ...c, sugestao: d.totalKg } : c; });
  // "Repetir" copia a montagem de um registro anterior: ponto renomeado de lá para cá não entra no de hoje.
  const nosPontosDeHoje = <T extends { montagem?: MontagemDoAparelho | null }>(r: T | null, i: number): T | null =>
    r && { ...r, montagem: soNosPontos(r.montagem ?? null, porPonto[i]?.divisao) };
  const progressaoDeHoje = !temCargaManual ? calculadas.find((c) => c.progressao === 'SUBIR_CARGA') : undefined;
  const feita = (uid: string) => !!p.registroDe(uid)?.concluida;
  const contagem = contagemDoExercicio(e, feita, p.config.metodologia);
  const guia = (s: Serie) => ehSerieSomenteGuia(s, e, p.config.metodologia);
  // Aquecimento e feeder: com a anotação desligada só a linha da guia, menos o que já foi marcado, que continua à vista.
  const soLeitura = (s: Serie) => guia(s) && !p.anotarAquecimento && !feita(s.uid);
  const primeiraGuia = e.series.findIndex(guia);
  // A aberta de partida é sempre a de trabalho: a guia abre só com o toque.
  const ativa = indiceDaSerieAtiva(e.series, feita, guia);
  // Só decide a vibração do último ✓; a guia em branco nunca é "a que falta".
  const faltaUma = e.series.filter((s) => !guia(s) && !feita(s.uid)).length === 1;
  // O foco só vale enquanto a série tocada segue pendente: ao marcá-la, a sanfona volta para a primeira não feita.
  const focada = focoUid ? e.series.findIndex((s) => s.uid === focoUid && !feita(s.uid) && !soLeitura(s)) : -1;
  const editada = editandoUid ? e.series.findIndex((s) => s.uid === editandoUid && feita(s.uid)) : -1;
  const aberta = editada >= 0 ? editada : focada >= 0 ? focada : ativa;
  const uidAberta = e.series[aberta]?.uid ?? null;
  const { aoAbrirSerie } = p;
  const avisarAbertura = useEffectEvent(() => aoAbrirSerie?.(uidAberta));
  useEffect(() => { avisarAbertura(); }, [uidAberta]);
  const abrirSerie = (uid: string) => { setEditandoUid(null); setFocoUid(uid); };
  const passo = passoDaCarga(e, p.config.arredondamentoKg);
  // Forma de carga que o app não conhece: sem campo de peso, sem sugestão, carga "—" (`dominio/modoDeCarga`).
  const cargaIlegivel = (s: Serie) => !semCarga && !cardio && cargaDeFormaDesconhecida(s.carga);
  const escolhaDePlacas = useEscolhaDePlacas(placasDisponiveis && p.placas && !p.previa ? { nome: e.nome, emPlacas, pesoDaPlacaKg, definir: p.placas.definir, avisoNoCartao: usaCargaDeTrabalho(e), pedePorPonto: e.series.some((s, i) => !naoDividem[i] && !feita(s.uid) && !soLeitura(s) && pedeDivisao(e, s)) } : null);
  const naoDivide = naoDividem.find((m, i) => m && !feita(e.series[i]!.uid) && !soLeitura(e.series[i]!)) ?? null;
  const avisoSemDivisao = naoDivide ? <AvisoSemDivisao maquina={naoDivide} exercicio={e.nome} /> : null;
  const video = videoValido(e.videoUrl);
  const videoNaFolha = useVideoNaFolha(video ? e.videoUrl : null, 'Vídeo', e.nome);
  const [videoProprioAberto, setVideoProprioAberto] = useState(false);
  const abrirVideo = p.videoProprio ? () => setVideoProprioAberto(true) : video ? videoNaFolha.abrir : null;
  const comoFazer = [...(!e.progressao ? ['Foco em controle, não em carga.'] : []), ...textosDeExecucao(e)];
  // A observação do treinador não mora aqui (30/12): atrás do "Guia" ninguém a via; vai no recado, antes das séries (o cardio também).
  // Só com vídeo próprio a demonstração não tem imagem: o Guia não abre vazio.
  const temComoFazer = comoFazer.length > 0 || !!demonstracaoDe(p.demonstracao);
  const anterior = (i: number) => (ultima ? textoDoAnterior(anteriorDaSerie(ultima, e, i), semCarga || cargaIlegivel(e.series[i]), unidade) : null);
  const serieDeTrabalho = e.series.find(ehSerieDeTrabalho);
  // Recorde = bater a WS anterior (`recordeDaWs`), só com o exercício inteiro feito.
  const recorde = ativa === -1 && !cardio ? recordeDaWs(melhorWsDeHoje(e, p.registroDe), p.ultima) : null;
  const textoDoRecorde = recorde ? textoDoRecordeDaWs(recorde, p.config.tipoTrabalho, unidade) : null;
  const pintadoDoRecorde = superficiePintada(cores.atencao, cores.superficie, variante, cores);

  const acoes: { chave: string; peca: ReactNode }[] = [];
  if (abrirVideo) acoes.push({ chave: 'video', peca: <Botao rotulo="Vídeo" Icone={Play} rotuloAcessivel={`Vídeo de ${e.nome}`} tipo="secundario" cheio style={ESTREITO} aoTocar={abrirVideo} /> });
  if (temComoFazer) acoes.push({ chave: 'como', peca: <Botao rotulo="Guia" Icone={BookOpen} rotuloAcessivel={`Como fazer ${e.nome}`} tipo="secundario" cheio style={ESTREITO} aoTocar={() => abrirComoFazer(true)} /> });
  if (p.acaoDescanso) acoes.push({ chave: 'descanso', peca: p.acaoDescanso });
  // Na prévia, a Nota aparece onde o aluno a tem: só com "Concluir treino" ligado (é quando a tela dele recebe `nota`).
  // Na prévia, o mesmo `BotaoNaPrevia` do Descanso e do Histórico: o motivo não alarga a vaga e as três ações ficam numa
  // linha, como no celular do aluno (o `motivo` do `Botao` empurrava a "Nota" para a linha de baixo).
  const botaoDaNota = p.previa && p.notaNaPrevia
    ? <BotaoNaPrevia rotulo="Nota" rotuloAcessivel={`Adicionar nota de ${e.nome}`} Icone={StickyNotePlus} tipo="secundario" cheio style={ESTREITO} />
    : p.nota ? <BotaoDaNota nome={e.nome} comNota={!!p.nota.texto} aberto={notaAberta} aoTocar={tocarNaNota} /> : null;
  if (botaoDaNota) acoes.push({ chave: 'nota', peca: botaoDaNota });
  if (p.acaoDor) acoes.push({ chave: 'dor', peca: p.acaoDor });
  const painelDaNota = p.nota ? <PainelDaNota nota={p.nota} aberto={notaAberta} aoAbrir={() => setNotaAberta(true)} aoFechar={fecharNota} /> : null;

  const meta = <Texto>{cabecalhoDoExercicio(e, p.config.tipoTrabalho, p.config.metodologia)}</Texto>;
  const recado = <RecadoDoTreinador texto={e.observacao} testID="observacao-do-exercicio" />;
  const emBlocos = contaEmBlocos(e);
  const conteudoDoComoFazer = (
    <View style={estilos.comoFazer}>
      {p.demonstracao ? (
        <DemonstracaoDoExercicio exercicioId={e.exercicioId} nome={e.nome} imagens={p.demonstracao.imagens}
          imagemPropriaEm={p.demonstracao.imagemPropriaEm} papel="ALUNO" largura={240} altura={180} ampliavel />
      ) : null}
      {comoFazer.map((t) => <Texto key={t} numerico>{t}</Texto>)}
    </View>
  );
  const seloDoTrabalho = serieDeTrabalho ? selosDaSerie(serieDeTrabalho, p.config.metodologia, preferencias).tipo : null;
  // Sem carga anterior, as guias em % não têm de onde sair: o bloco vira uma pergunta só, logo antes da primeira delas.
  const perguntaACarga = p.ultima?.carga == null && e.series.some((s) => guia(s) && s.carga?.modo === 'PERCENTUAL_WS');
  const blocoDaCarga = usaCargaDeTrabalho(e) ? (
    <BlocoDaCargaDeTrabalho
      tipoTrabalho={p.config.tipoTrabalho}
      corDoTipo={seloDoTrabalho?.cor ?? null}
      marcadorDoTipo={seloDoTrabalho?.marcador ?? null}
      valorKg={baseNaCaixa}
      passo={passo}
      ultima={p.ultima}
      progressaoKg={progressaoDeHoje ? p.config.arredondamentoKg : null}
      aoMudarKg={mudarBase}
      placas={emPlacas ? { pesoKg: pesoEfetivoDaPlaca(pesoDaPlacaKg), informado: pesoDaPlacaKg != null } : null}
      aoInformarPeso={p.previa ? undefined : escolhaDePlacas.abrirPeso}
      nomeDoExercicio={e.nome}
      pergunta={perguntaACarga}
    />
  ) : null;
  const blocoNoTopo = perguntaACarga ? null : blocoDaCarga;
  // Com a academia cadastrada, o equipamento que decide as cargas possíveis (some na prévia, em placas, em cardio, sem carga e
  // na máquina de três pontos, que já é de anilhas).
  const equipamento = !p.previa && !semCarga && !cardio && !emPlacas && !porPonto.some(Boolean) ? <EquipamentoDoExercicio exercicio={e} /> : null;
  const contadas = seriesDaContagem(e, p.config.metodologia);
  const soTrabalhoNaContagem = contadas.every((serie) => {
    const papel = papelDe(p.config.metodologia, serie.tipo);
    return papel === 'TRABALHO' || papel === 'POS_TRABALHO';
  });
  let textoDoContador = emBlocos ? 'Blocos' : 'Séries';
  if (contagem.total > 0) {
    const explicitarTrabalho = !emBlocos && contagem.total < e.series.length && soTrabalhoNaContagem;
    textoDoContador = explicitarTrabalho
      ? `${contagem.feitas} de ${contagem.total} ${contagem.total === 1 ? 'série de trabalho feita' : 'séries de trabalho feitas'}`
      : textoDasSeriesFeitas(contagem, emBlocos);
  }
  const tituloDasSeries = (historico: ReactNode) => (
    <View style={estilos.tituloSeries}>
      <Texto variante="bloco" nivel={2} numerico>{textoDoContador}</Texto>
      {/* O "kg | Placas" compacto na mesma faixa, junto do Histórico; a linha do peso da placa desce logo abaixo (`linha`). */}
      <View style={estilos.acoesDoTitulo}>
        {escolhaDePlacas.seletor}
        {historico}
      </View>
    </View>
  );
  const previaDoGuia = (c: (typeof calculadas)[number]) => {
    const semPeso = semCarga || cargaIlegivel(c.serie);
    // Ajustado pelo aluno (só em placas): vale o do rascunho, e a carga de trabalho não o sobrescreve (hotfix de 17/12).
    const ajustadoKg = semPeso ? null : p.rascunhoDe?.(c.serie.uid)?.carga ?? null;
    const kg = semPeso ? null : c.sugestao;
    const pesoDaPlaca = pesoEfetivoDaPlaca(pesoDaPlacaKg);
    const peso = kg == null ? null : emPlacas ? (placasDaSugestao(kg, pesoEfetivoDaPlaca(pesoDaPlacaKg), 'proximo') ?? null) : null;
    const pesoTexto = ajustadoKg != null
      ? (emPlacas ? textoDasPlacas(placasDaBase(ajustadoKg, pesoDaPlaca) ?? 0) : textoDaCarga(ajustadoKg, unidade))
      : kg == null ? null : emPlacas && peso != null ? textoDasPlacas(peso) : textoDaCarga(kg, unidade);
    const ajuste = emPlacas && !p.previa && passo != null && (kg != null || ajustadoKg != null)
      ? { valorKg: ajustadoKg, sugestaoKg: kg, pesoKg: pesoDaPlaca, passo, aoMudarKg: (v: number | null) => p.salvarRascunho?.(c.serie.uid, { carga: v, placas: v == null ? null : placasDaBase(v, pesoDaPlaca) }) }
      : undefined;
    const repsTexto = c.sugestaoReps != null ? `${c.sugestaoReps} reps` : metaDaLinhaDaSerie(c.serie);
    return { ajustado: ajustadoKg != null, ajuste, peso: pesoTexto, reps: repsTexto, origem: textoDaOrigem(c, { metodologia: p.config.metodologia, tipoTrabalho: p.config.tipoTrabalho }) };
  };
  // "Usar nas próximas": o digitado na série por fazer, para os campos das seguintes (sem marcar).
  const nasProximas = (i: number) => {
    const serie = e.series[i]!;
    const v: Digitado | null | undefined = feita(serie.uid) ? null : (p.rascunhoDe?.(serie.uid) ?? p.registroDe(serie.uid));
    if (!v || v.invalido || foraDoLimite({ carga: v.carga, repeticoes: v.repeticoes, placas: v.placas })) return null;
    const origem = { ...v, placas: emPlacas ? v.placas : null, pesoDaPlacaKg: emPlacas ? pesoEfetivoDaPlaca(pesoDaPlacaKg) : null };
    const destinos = usarNasProximas(e.series, i, origem, {
      valoresDe: (uid) => p.rascunhoDe?.(uid) ?? p.registroDe(uid),
      recebe: (s) => !feita(s.uid) && !guia(s) && !etapasDaSerie(s),
      semCarga: semCarga || cargaIlegivel(serie), unidade, emPlacas,
    });
    if (!destinos.length) return null;
    const numeros = destinos.map((d) => d.numero);
    const quais = numeros.length > 1 ? `nas séries ${numeros.slice(0, -1).join(', ')} e ${numeros.at(-1)}` : `na série ${numeros[0]}`;
    return {
      rotuloAcessivel: `Usar nas próximas: ${destinos[0]!.repeticao.rotulo.replace('Repetir ', '')} ${quais}, sem marcar`,
      aplicar: () => {
        for (const { serie: s, numero, repeticao: r } of destinos) {
          p.salvarRascunho?.(s.uid, { invalido: false, repetido: true, carga: r.carga, repeticoes: r.repeticoes, placas: r.placas, cargaExtra: r.cargaExtra, montagem: nosPontosDeHoje(r, numero - 1)!.montagem });
        }
      },
    };
  };
  const propsDoBloco = (serie: Serie, i: number) => ({
    serie,
    numero: i + 1,
    feita: feita(serie.uid),
    ativa: i === aberta,
    aoAbrir: () => abrirSerie(serie.uid),
    ultimaDoExercicio: faltaUma && !guia(serie),
    emBlocos,
    aoMarcar: (concluida: boolean) => p.aoRegistrar(serie.uid, { carga: null, repeticoes: null, concluida }),
  });
  const cartoes = calculadas.map((c, i) =>
    soLeitura(c.serie) ? (
      <LinhaSomenteGuia key={c.serie.uid} serie={c.serie} numero={i + 1} tipo={selosDaSerie(c.serie, p.config.metodologia, preferencias).tipo} pedido={pedidoParaOAluno(perfilDaSerie(e, c.serie))} {...previaDoGuia(c)} />
    ) : cardio ? (
      p.previa
        ? <CartaoSerieDeCardio key={c.serie.uid} {...propsDoBloco(c.serie, i)} />
        : <BlocoDeCardio key={c.serie.uid} {...propsDoBloco(c.serie, i)} exercicio={e} data={p.data} execucao={p.chaveDaExecucao(c.serie.uid)} />
    ) : etapasDaSerie(c.serie) ? (
      <CartaoSerieComEtapas
        key={c.serie.uid}
        calculada={c}
        numero={i + 1}
        data={p.data}
        semCarga={semCarga || cargaIlegivel(c.serie)}
        cargaIlegivel={cargaIlegivel(c.serie)}
        perfil={perfilDaSerie(e, c.serie)}
        pontos={porPonto[i] ? { ...cargaEAjustesDaSerie(i), porPonto: porPonto[i], exercicio: e.nome } : null}
        metodologia={p.config.metodologia}
        tipoTrabalho={p.config.tipoTrabalho}
        arredondamentoKg={p.config.arredondamentoKg}
        descansoNaSerie={p.descansoNaSerie ?? true}
        baseDaUltimaVez={!temCargaManual && p.ultima?.carga != null}
        registro={p.registroDe(c.serie.uid)}
        execucao={p.chaveDaExecucao(c.serie.uid)}
        anterior={anterior(i)}
        modalidade={e.modalidade}
        etapasAnteriores={(i > 0 ? p.registroDe(e.series[i - 1]!.uid)?.etapas : null) ?? anteriorDaSerie(ultima, e, i)?.etapas}
        ativa={i === aberta}
        aoAbrir={() => abrirSerie(c.serie.uid)}
        rascunho={p.rascunhoDe?.(c.serie.uid) ?? null}
        salvarRascunho={(m) => p.salvarRascunho?.(c.serie.uid, m)}
        online={p.online}
        aoRegistrar={(d) => p.aoRegistrar(c.serie.uid, d)}
        aoIniciarPausa={p.aoIniciarPausa}
        aoCancelarPausa={p.aoCancelarPausa}
      />
    ) : (
      <LinhaDaSerie
        key={c.serie.uid}
        calculada={c}
        indice={i}
        semCarga={semCarga}
        cargaIlegivel={cargaIlegivel(c.serie)}
        tipoTrabalho={p.config.tipoTrabalho}
        metodologia={p.config.metodologia}
        seriesDoExercicio={e.series}
        descansoNaSerie={p.descansoNaSerie ?? true}
        aberta={i === aberta}
        aoAbrir={() => abrirSerie(c.serie.uid)}
        aoEditar={(editando) => setEditandoUid(editando ? c.serie.uid : null)}
        registro={p.registroDe(c.serie.uid)}
        rascunho={p.rascunhoDe?.(c.serie.uid) ?? null}
        salvarRascunho={(m) => p.salvarRascunho?.(c.serie.uid, m)}
        online={p.online}
        repetir={i > 0 && !guia(c.serie) ? nosPontosDeHoje(repeticaoDaAnterior(e.series[i - 1], c.serie, p.registroDe(e.series[i - 1]!.uid), semCarga || cargaIlegivel(c.serie), unidade, emPlacas), i) : null}
        ultimaDoExercicio={faltaUma && !guia(c.serie)}
        recordes={p.recordes?.[c.serie.uid] ?? null}
        // Na guia, sem nada anotado na última vez não há o que dizer ("Sem registro anterior" soaria como pendência).
        anterior={guia(c.serie) && !anteriorDaSerie(ultima, e, i) ? null : anterior(i)}
        guia={guia(c.serie)}
        repetirUltimaVez={guia(c.serie) ? nosPontosDeHoje(repeticaoDaUltimaVez(anteriorDaSerie(ultima, e, i), semCarga || cargaIlegivel(c.serie), emPlacas ? pesoEfetivoDaPlaca(pesoDaPlacaKg) : null), i) : null}
        arredondamentoKg={p.config.arredondamentoKg}
        emPlacas={emPlacas}
        pesoDaPlacaKg={pesoDaPlacaKg}
        ultimaDoExercicioAnterior={p.ultima}
        modalidade={e.modalidade}
        cargaEAjustes={cargaEAjustesDaSerie(i)}
        perfil={perfilDaSerie(e, c.serie)}
        porPonto={porPonto[i]!}
        exercicio={e.nome}
        nasProximas={i === aberta && !guia(c.serie) ? nasProximas(i) : null}
        aoRegistrar={(d) => {
          // Marcou a guia: abre a próxima guia por fazer, como nas outras séries; sem ela, volta à série de trabalho.
          if (guia(c.serie) && d.concluida && !feita(c.serie.uid)) setFocoUid(e.series.slice(i + 1).find((s) => guia(s) && !feita(s.uid))?.uid ?? null);
          p.aoRegistrar(c.serie.uid, d);
        }}
        aoIniciarPausa={p.aoIniciarPausa}
      />
    ),
  );
  // Só as repetições e o peso que o aluno digitou; com uma só por fazer o ✓ dela já resolve.
  const paraMarcar = p.aoMarcarTodas && !cardio
    ? seriesParaMarcarTodas(e, { registroDe: p.registroDe, rascunhoDe: (uid) => p.rascunhoDe?.(uid) ?? null, guia, emPlacas, pesoDaPlacaKg })
    : [];
  const marcarTodas = paraMarcar.length > 1 ? (
    <Botao rotulo="Marcar todas" rotuloAcessivel={`Marcar as ${paraMarcar.length} séries por fazer como feitas, só com o que você digitou`} Icone={CheckCheck}
      tipo="secundario" cheio desabilitado={p.previa} aoTocar={() => p.aoMarcarTodas?.(paraMarcar)} />
  ) : null;
  const dica = p.previa || cardio ? null : <DicaDoRegistro />;
  const series = primeiraGuia < 0 ? cartoes : [
    ...cartoes.slice(0, primeiraGuia),
    <Fragment key="antes-das-guias">
      {perguntaACarga && blocoDaCarga ? <View style={estilos.carga}>{blocoDaCarga}</View> : null}
      <InterruptorDoAquecimento ligado={!!p.anotarAquecimento} aoMudar={p.previa ? undefined : p.aoAnotarAquecimento} />
    </Fragment>,
    ...cartoes.slice(primeiraGuia),
  ];
  const avisoDeRecorde = recorde && textoDoRecorde ? (
    <View accessible accessibilityRole="summary" accessibilityLabel={`${textoDoRecorde.titulo}: ${textoDoRecorde.detalhe}`}
      style={[estilos.recorde, fundoPintado(pintadoDoRecorde), { borderColor: pintadoDoRecorde.borda }]}>
      <Trophy size={24} color={cores.atencao} />
      <View style={estilos.recordeTextos}>
        <Texto style={estilos.recordeTitulo}>{textoDoRecorde.titulo}</Texto>
        <Texto numerico cor={cores.texto}>{textoDoRecorde.detalhe}</Texto>
      </View>
    </View>
  ) : null;

  if (p.emColunas) {
    // Coluna do exercício (orientações de 26/11, 1.4): Descanso, Vídeo e Como fazer viram seções com título, empilhadas, sem
    // parecer abas; o vídeo toca embutido (o YouTube só monta depois do toque, "Abrir no YouTube" continua) e o "Como fazer"
    // fica aberto. O Descanso vem primeiro: é o que se toca a cada série e não pode cair fora da vista numa janela baixa.
    const secao = (titulo: string, conteudo: ReactNode) => (
      <View style={estilos.secao}>
        <Texto variante="bloco" nivel={2}>{titulo}</Texto>
        {conteudo}
      </View>
    );
    const { proximo = null, historico = null, alturaForaDaRolagem } = p.emColunas;
    const c = colunasDoExercicio(area.largura || null, area.faixa, { proximo: !!proximo, historico: !!historico });
    const extras = c?.colunasDosExtras ?? 0;
    const colunaDasSeries = (
      <View testID="coluna-das-series" style={estilos.colunaDasSeries}>
        <View style={estilos.exercicio}>
          {equipamento}
          {blocoNoTopo ? <View style={estilos.carga}>{blocoNoTopo}</View> : null}
          {dica}
          {tituloDasSeries(null)}
          {escolhaDePlacas.linha}
          {avisoSemDivisao}
          <View style={estilos.series}>{series}</View>
          {marcarTodas}
          {avisoDeRecorde}
        </View>
        {p.emColunas.fim}
      </View>
    );
    // 3ª coluna (larga e ultralarga): o próximo e o histórico aberto; com espaço para duas, a carga por data vai para a segunda.
    const secaoDoProximo = proximo ? secao('Próximo exercício', proximo) : null;
    const terceira = !c || !extras ? null : extras === 2 && historico ? (
      <View style={estilos.extrasEmDuas}>
        <View style={estilos.colunaDosExtras}>
          {secaoDoProximo}
          {secao('Histórico', <View style={estilos.secoesDoHistorico}>{historico.recentes}</View>)}
        </View>
        <View style={estilos.colunaDosExtras}>{secao('Carga por data', historico.porData(false))}</View>
      </View>
    ) : (
      <>
        {secaoDoProximo}
        {historico ? secao('Histórico', <View style={estilos.secoesDoHistorico}>{historico.recentes}{historico.porData(true)}</View>) : null}
      </>
    );
    return (
      <PrincipalComApoio
        apoioAEsquerda
        larguraDoApoio={c?.apoio}
        topoDoApoio={TOPO_DA_COLUNA_DO_EXERCICIO}
        alturaForaDaRolagem={alturaForaDaRolagem}
        rotuloDoApoio="Sobre o exercício"
        apoio={
          <>
            {p.emColunas.topo}
            <View style={estilos.tituloSeries}>
              <View style={estilos.meta}>{meta}</View>
              {/* Com o histórico aberto na 3ª coluna, o botão que abria a folha sairia repetido. */}
              {terceira && historico ? null : p.acaoHistorico}
            </View>
            {recado}
            {/* A nota mora ao lado do Descanso também aqui; o campo abre logo abaixo dos dois. */}
            {p.acaoDescanso || botaoDaNota || p.acaoDor ? secao(botaoDaNota ? (p.acaoDescanso ? 'Descanso e nota' : 'Nota') : p.acaoDescanso ? 'Descanso' : 'Dor', (
              <View style={estilos.descansoENota}>
                <View style={estilos.acoes}>
                  {p.acaoDescanso ? <View style={estilos.acao}>{p.acaoDescanso}</View> : null}
                  {botaoDaNota ? <View style={estilos.acao}>{botaoDaNota}</View> : null}
                  {p.acaoDor ? <View style={estilos.acao}>{p.acaoDor}</View> : null}
                </View>
                {painelDaNota}
              </View>
            )) : null}
            {p.videoProprio ? secao('Vídeo', <VideoProprioDoExercicio key={p.videoProprio.videoId} video={p.videoProprio} />)
              : video && e.videoUrl ? secao('Vídeo', <VideoDoExercicio videoUrl={e.videoUrl} nome={e.nome} aoAbrirFora={videoNaFolha.abrirFora} />) : null}
            {temComoFazer ? secao('Como fazer', conteudoDoComoFazer) : null}
          </>
        }
        principal={terceira && c ? (
          <PrincipalComApoio
            larguraDoApoio={c.extras}
            topoDoApoio={TOPO_DA_COLUNA_DO_EXERCICIO}
            alturaForaDaRolagem={alturaForaDaRolagem}
            rotuloDoApoio="Próximo exercício e histórico"
            idDoApoio="coluna-dos-extras"
            principal={colunaDasSeries}
            apoio={terceira}
          />
        ) : colunaDasSeries}
      />
    );
  }

  return (
    <View style={estilos.exercicio}>
      {meta}
      {recado}
      {acoes.length ? (
        <View style={estilos.acoes}>
          {acoes.map((a) => <View key={a.chave} style={estilos.acao}>{a.peca}</View>)}
        </View>
      ) : null}
      {painelDaNota}
      {p.videoProprio ? (
        <Folha visivel={videoProprioAberto} titulo="Vídeo" subtitulo={e.nome} aoFechar={() => setVideoProprioAberto(false)}>
          <VideoProprioDoExercicio video={p.videoProprio} jaAberto />
        </Folha>
      ) : videoNaFolha.folha}
      <Folha visivel={comoFazerAberto} titulo="Como fazer" aoFechar={() => abrirComoFazer(false)}>
        {conteudoDoComoFazer}
      </Folha>
      {equipamento}
      {blocoNoTopo}
      {dica}
      {tituloDasSeries(p.acaoHistorico)}

      {escolhaDePlacas.linha}
      {avisoSemDivisao}
      {/* Uma coluna só, na ordem (1, 2, 3...), também no tablet e na prévia: duas colunas liam 1-2 / 3-4. */}
      <View style={estilos.series}>{series}</View>
      {marcarTodas}
      {avisoDeRecorde}
    </View>
  );
}

const estilos = StyleSheet.create({
  exercicio: { gap: espaco(2) },
  // Com a Nota (30/11) são até quatro: o que não cabe na linha desce inteiro (sem quebrar "Descanso 1:30" em duas linhas).
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1), maxWidth: 560 },
  // Mesma altura e mesmo desenho; a largura parte do texto e divide a sobra, para "Descanso 1:30" caber numa linha em 390 px.
  acao: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0 },
  comoFazer: { gap: espaco(1.5) },
  descansoENota: { gap: espaco(1) },
  series: { gap: espaco(1.5) },
  secao: { gap: espaco(1.5) },
  meta: { flexShrink: 1, minWidth: 0 },
  // Web larga: as séries na largura da coluna (`colunasDoExercicio`) e a carga de trabalho, que é um campo e não uma faixa,
  // até a largura de formulário.
  colunaDasSeries: { width: '100%', gap: espaco(3) },
  extrasEmDuas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(4) },
  colunaDosExtras: { flex: 1, minWidth: 0, gap: espaco(3) },
  // 24 entre as partes do histórico, 8 dentro delas (o mesmo da folha do Histórico).
  secoesDoHistorico: { gap: espaco(3) },
  carga: { maxWidth: LARGURA_FORMULARIO },
  tituloSeries: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1) },
  // marginLeft auto: se o grupo desce para a linha de baixo (celular estreito), continua encostado à direita.
  acoesDoTitulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), marginLeft: 'auto' },
  recorde: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
  recordeTextos: { flex: 1, minWidth: 0, gap: 2 },
  recordeTitulo: { fontFamily: fontes.semi, fontSize: 16 },
});
