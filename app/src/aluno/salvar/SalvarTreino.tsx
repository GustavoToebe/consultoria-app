import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Configuracao, ExercicioPlano, Sessao } from '../../api/tipos';
import { exercicioEhDeMaquina } from '../../dominio/cargaEmPlacas';
import { ehSerieDeTrabalho } from '../../dominio/cargas';
import {
  contagemDeSeries, precisaAjustarDuracao, resultadoDaConclusao, validarConclusao, type ProblemasDaConclusao,
} from '../../dominio/conclusaoDoTreino';
import { conclusaoLiberada, motivoSemSeries } from '../../dominio/conclusaoComSeries';
import { campoDaDuracao, PERGUNTA_DURACAO_CURTA, segundosDoCampo, textoDaDuracao, textoDasSeriesMarcadas } from '../../dominio/conclusaoNaTela';
import { dataParaTela, hojeIso } from '../../dominio/formatos';
import { gravacaoDaPreenchida } from '../../dominio/marcarSerie';
import { papelDe } from '../../dominio/metodologia';
import { semCargaNaSerieIlegivel } from '../../dominio/modoDeCarga';
import { chaveDoRascunhoDaSerie, type ValoresDoRascunho } from '../../dominio/rascunhoDaSerie';
import {
  camposDoInicio, horasDasSeries, inicioDosCampos, inicioEDuracaoIniciais, mensagemDoDescarte, nomeDoRegistro, problemaDaMidia, problemaDoFim, textoDoFimEstimado, type MidiaEscolhida,
} from '../../dominio/salvarTreino';
import { mensagemDasInvalidas, perguntaDasPreenchidas, preenchidasSemMarcar, seriesComNumeroInvalido, type SerieComNumeroInvalido, type SeriePreenchida } from '../../dominio/salvarTreinoPreenchidasSemMarcar';
import { nomeComDia } from '../../dominio/semana';
import { serieDePreparacao } from '../../dominio/totaisDoTreino';
import { duracaoFalada, resumoDeSeries, seriesMarcadas, textoDoVolumeAoVivo, volumeDaSessao } from '../../dominio/treinoAoVivo';
import { apagarVideoCortado } from '../../../modules/cortar-video';
import { useAluno } from '../../offline/AlunoProvider';
import type { RegistroLocal } from '../../offline/repositorioLocal';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_LEITURA_DO_ALUNO, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { SeloSincronizacao } from '../SeloSincronizacao';
import { Cartao } from '../../ui/Cartao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { textoDoErro } from '../../ui/erros';
import { useUnidadeDeCarga } from '../../ui/unidadeDeCargaEmUso';
import { vibrar } from '../../ui/vibrar';
import { buscarConfiguracaoDeFotos } from '../atualizacao/fotos/configuracaoSalva';
import { FotoRecusada, type OrigemDaFoto } from '../atualizacao/fotos/prepararFoto';
import { caminhoDaConclusao, caminhoDaSessao } from '../useSessaoDoDia';
import { ComentarioEEsforco } from './ComentarioEEsforco';
import { escolherFotosDoTreino } from './escolherMidia';
import { InicioEDuracao } from './InicioEDuracao';
import { MidiaDoTreino } from './MidiaDoTreino';
import { chaveDoRascunho, esquecerRascunho, type MudancaDoSalvar, useRascunhoDoSalvar } from './rascunhoDoSalvar';
import { ResumoDoSalvar } from './ResumoDoSalvar';
import { useVideoComCorte } from './useVideoComCorte';

/**
 * Foco num campo depois de fechar um `PainelConfirmacao`. Na web o painel devolve o foco a quem o abriu (o "Salvar") só
 * quando termina de sair, num momento que varia (portal + `setTimeout` do Radix): o campo é focado logo depois dessa
 * devolução, ou em 500 ms se ela não vier.
 */
function focarDepoisDoPainel(alvo: { current: TextInput | null }) {
  if (Platform.OS !== 'web') {
    alvo.current?.focus();
    return;
  }
  const focar = () => {
    clearTimeout(reserva);
    document.removeEventListener('focusin', focar);
    setTimeout(() => alvo.current?.focus());
  };
  document.addEventListener('focusin', focar);
  const reserva = setTimeout(focar, 500);
}

/** Coluna central do formulário na tela larga (a mesma largura das telas de formulário do aluno). */
const LARGURA_DO_FORMULARIO = LARGURA_LEITURA_DO_ALUNO;

interface Props {
  versaoId: string;
  sessao: Sessao;
  data: string;
  metodologia: Configuracao | null;
  registroDe: (serieUid: string) => RegistroLocal | undefined;
  /** O exercício como vale no dia (a alternativa, se trocado). */
  diaDe: (e: ExercicioPlano) => ExercicioPlano;
  rascunhoDe: (e: ExercicioPlano, serieUid: string) => ValoresDoRascunho | null;
}

/** Pergunta aberta antes de gravar (uma de cada vez) ou a confirmação do descarte. */
type Pergunta = { tipo: 'invalidas'; series: SerieComNumeroInvalido[] } | { tipo: 'duracao' } | { tipo: 'preenchidas'; series: SeriePreenchida[] } | { tipo: 'descartar' } | null;

/**
 * "Salvar treino" (F3 de `docs/planos/execucao-e-fim-do-treino-30-11.md`): tela cheia aberta pelo "Concluir treino", com
 * nome, resumo e resultado, comentário e esforço, fotos e vídeo, início e duração, e "Descartar treino". Grava no aparelho
 * na hora (funciona sem internet; a mídia entra na fila e sobe depois) e vai para a comemoração. O que o aluno escreve fica
 * num rascunho em memória enquanto ele volta ao treino. No celular o "Salvar treino" fica num rodapé fixo (item 68); com o menu
 * lateral, no cabeçalho. O comentário é dado do aluno: nunca vai a aviso, log ou erro.
 */
export function SalvarTreino({ versaoId, sessao, data, metodologia, registroDe, diaDe, rascunhoDe }: Props) {
  const aluno = useAluno();
  const { usuario } = useSessao();
  const { avisar } = useAviso();
  const unidade = useUnidadeDeCarga();
  const { cores } = useTema();
  const noCelular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  const chave = chaveDoRascunho(usuario?.id ?? '', versaoId, sessao.uid, data);
  const feita = (uid: string) => !!registroDe(uid)?.concluida;
  const contagem = contagemDeSeries(sessao, feita, metodologia);

  // Estado montado uma vez: o rascunho em memória, senão o que já estava no registro (treino reaberto) e o início deste aparelho.
  const { form, mudar: mudarForm } = useRascunhoDoSalvar(chave, () => {
    const anterior = aluno.sessaoConcluidaDe(versaoId, sessao.uid, data);
    // Sem cronômetro a duração é a estimada pelas horas das séries (18/12); com ele, ou reaberto, agora menos o início.
    const ini = inicioEDuracaoIniciais({ reaberto: !!anterior, inicioGuardado: anterior?.inicioEm ?? aluno.inicioDoTreino(versaoId, sessao.uid, data), horasIso: horasDasSeries(sessao, registroDe), agora: new Date() });
    const campos = camposDoInicio(ini.inicio, data);
    return {
      nome: anterior?.nome ?? sessao.nome,
      comentario: anterior?.comentario ?? '',
      esforco: anterior?.esforco ?? null,
      resultado: null,
      diaDoInicio: campos.dia,
      horaDoInicio: campos.hora,
      minutos: campos.hora !== '' ? campoDaDuracao(ini.segundos) : '',
      midias: [],
      manteveDuracao: false,
    };
  });
  // As preenchidas ainda estão sendo salvas quando a tela abre: a sugestão acompanha a contagem até o aluno escolher.
  const resultado = resultadoDaConclusao(form.resultado, sessao, feita, new Set(), metodologia);
  const [inicioConhecido] = useState(form.horaDoInicio !== '');
  // "≈ 52 min": a duração veio dos horários das séries e o aluno não a mexeu (mexeu = vale o que digitou).
  const [minutosEstimados] = useState(() => {
    if (aluno.sessaoConcluidaDe(versaoId, sessao.uid, data)) return null;
    const e = inicioEDuracaoIniciais({ reaberto: false, inicioGuardado: aluno.inicioDoTreino(versaoId, sessao.uid, data), horasIso: horasDasSeries(sessao, registroDe), agora: new Date() });
    return e.estimada ? campoDaDuracao(e.segundos) : null;
  });
  const duracaoEstimada = minutosEstimados !== null && form.minutos === minutosEstimados;
  const [erros, setErros] = useState<ProblemasDaConclusao>({});
  const [erroDaMidia, setErroDaMidia] = useState<string | null>(null);
  const [pergunta, setPergunta] = useState<Pergunta>(null);
  const [salvando, setSalvando] = useState(false);
  const [descartando, setDescartando] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);
  const [midiaLigada, setMidiaLigada] = useState(false);
  const emCurso = useRef(false);
  const refNome = useRef<TextInput>(null);
  const refComentario = useRef<TextInput>(null);
  const refHora = useRef<TextInput>(null);
  const refMinutos = useRef<TextInput>(null);

  // A mídia só aparece com o armazenamento de fotos ligado no servidor (a última resposta guardada, sem conexão).
  const usuarioId = usuario?.id;
  const { online } = aluno;
  useEffect(() => {
    if (!usuarioId) return;
    let vale = true;
    void buscarConfiguracaoDeFotos(usuarioId, online).then((c) => {
      if (vale) setMidiaLigada(c?.habilitado === true);
    });
    return () => {
      vale = false;
    };
  }, [usuarioId, online]);

  const mudar = (parcial: MudancaDoSalvar, limpar?: (keyof ProblemasDaConclusao)[]) => {
    mudarForm(parcial);
    if (limpar?.length) setErros((antes) => ({ ...antes, ...Object.fromEntries(limpar.map((k) => [k, undefined])) }));
  };

  const inicio = inicioDosCampos(form.diaDoInicio, form.horaDoInicio);
  const inicioEm = 'inicioEm' in inicio ? inicio.inicioEm : null;
  const segundos = segundosDoCampo(form.minutos);
  const marcadas = seriesMarcadas(sessao, registroDe, metodologia);
  const volume = textoDoVolumeAoVivo(volumeDaSessao(sessao, registroDe, metodologia), unidade);
  const numeros = [
    // Sem duração válida (vazia ou 0) o resumo diz "—": o `textoDaDuracao` arredondaria para "1 min", um valor inventado.
    { rotulo: 'Duração', valor: segundos != null && segundos > 0 ? `${duracaoEstimada ? '≈ ' : ''}${textoDaDuracao(segundos)}` : '—', falado: `Duração: ${segundos != null && segundos > 0 ? duracaoFalada(segundos) : 'sem duração'}` },
    { rotulo: 'Volume', valor: volume, falado: `Volume: ${volume === '—' ? 'sem carga registrada' : volume}` },
    // D9: "N séries · M de trabalho": N sem aquecimento nem feeder (08/12) e M a contagem "x de y" da metodologia (sem o papel "outro").
    // O número grande como os outros dois; "M de trabalho" na linha de baixo (em 390 px a frase inteira quebrava em três linhas).
    { rotulo: 'Séries', valor: String(marcadas), detalhe: `${contagem.feitas} de trabalho`, falado: resumoDeSeries(marcadas, contagem.feitas) },
  ];

  /** Confere tudo antes das perguntas; com problema, o erro vai ao campo e o foco ao primeiro. */
  const conferir = (): boolean => {
    const agora = new Date();
    const v = validarConclusao({
      data, hoje: hojeIso(), agora, resultado, duracaoSegundos: segundos, comentario: form.comentario,
      nome: nomeDoRegistro(form.nome, sessao.nome), esforco: form.esforco, inicioEm,
    });
    const problemas: ProblemasDaConclusao = v.valida ? {} : { ...v.problemas };
    if ('erro' in inicio) problemas.inicio = inicio.erro;
    const doFim = problemas.inicio || problemas.duracao ? null : problemaDoFim(inicioEm, segundos, agora);
    if (doFim) problemas.duracao = doFim;
    setErros(problemas);
    const geral = problemas.data ?? problemas.geral;
    if (geral) avisar(geral, 'perigo');
    const primeiro = problemas.nome ? refNome : problemas.comentario ? refComentario : problemas.inicio ? refHora : problemas.duracao ? refMinutos : null;
    primeiro?.current?.focus();
    return Object.values(problemas).every((p) => !p);
  };

  const salvar = () => {
    if (emCurso.current || !conferir()) return;
    // Número inválido não vai: o aluno precisa saber quais antes de salvar.
    if (invalidas.length) setPergunta({ tipo: 'invalidas', series: invalidas });
    else seguir();
  };

  const seguir = () => {
    if (precisaAjustarDuracao(segundos) && !form.manteveDuracao) {
      setPergunta({ tipo: 'duracao' });
      return;
    }
    perguntarPreenchidas();
  };

  const preenchidasAgora = () => preenchidasSemMarcar(sessao.exercicios.map(diaDe), registroDe, rascunhoDe, (s) => serieDePreparacao(papelDe(metodologia, s.tipo)));
  // D1 (21/12): sem série marcada só salva marcando as preenchidas (ou na sessão só-guia); o `concluirTreino` confere de novo.
  const liberado = conclusaoLiberada(sessao, metodologia, feita);
  const uidsPreenchidos = new Set(preenchidasAgora().map((p) => p.serie.uid));
  const semNadaParaMarcar = !conclusaoLiberada(sessao, metodologia, (uid) => feita(uid) || uidsPreenchidos.has(uid));
  const invalidas = seriesComNumeroInvalido(sessao.exercicios.map(diaDe), registroDe, rascunhoDe);

  // As completas (e as etapas digitadas) deste treino entram ao abrir a tela; a pergunta fica para as que faltam número.
  const { salvarPreenchidas } = aluno;
  useEffect(() => {
    void salvarPreenchidas((ref, r) => ref.planoVersaoId === versaoId && ref.data === data && r.contexto?.sessaoUid === sessao.uid);
  }, [salvarPreenchidas, versaoId, data, sessao.uid]);

  const perguntarPreenchidas = () => {
    const series = preenchidasAgora();
    if (series.length) setPergunta({ tipo: 'preenchidas', series });
    else void gravar([]);
  };

  /** Marca as séries pedidas pela mesma gravação do ✓ (sem o descanso) e grava a conclusão. */
  const gravar = async (marcar: SeriePreenchida[], semMarcar: SeriePreenchida[] = []) => {
    if (emCurso.current) return;
    emCurso.current = true;
    setPergunta(null);
    setSalvando(true);
    try {
      for (const p of marcar) {
        const { emPlacas, pesoDaPlacaKg } = aluno.placasDoExercicio(p.exercicio.exercicioId);
        const registro = rascunhoDe(p.exercicio, p.serie.uid) ?? registroDe(p.serie.uid);
        const placas = registro?.placas;
        // Fora da máquina (D20) a escolha guardada não vale: grava kg como antes.
        const gravar = gravacaoDaPreenchida(p.carga, placas, emPlacas && exercicioEhDeMaquina(p.exercicio.modalidade), pesoDaPlacaKg,
          registro?.cargaExtra ?? null);
        const d = semCargaNaSerieIlegivel(p.serie, { ...gravar, repeticoes: p.repeticoes, concluida: true });
        await aluno.registrar({
          planoVersaoId: versaoId, sessaoUid: sessao.uid, exercicioUid: p.exercicio.uid, serieUid: p.serie.uid,
          exercicioId: p.exercicio.exercicioId, trabalho: ehSerieDeTrabalho(p.serie), data, carga: d.carga, repeticoes: d.repeticoes,
          concluida: true, observacao: null, etapas: null, referenciaCarga: null, referenciaOrigem: null,
          placas: d.carga != null ? d.placas : null, pesoDaPlacaKg: d.carga != null ? d.pesoDaPlacaKg : null,
          cargaExtra: d.carga != null ? d.cargaExtra : null,
          montagem: registro?.montagem ?? null,
        });

      }
      const r = await aluno.concluirTreino({
        planoVersaoId: versaoId, sessaoUid: sessao.uid, data, duracaoSegundos: segundos,
        resultado: resultadoDaConclusao(form.resultado, sessao, feita, new Set(marcar.map((p) => p.serie.uid)), metodologia),
        comentario: form.comentario, nome: nomeDoRegistro(form.nome, sessao.nome), esforco: form.esforco, inicioEm,
        midias: form.midias.map((m) => ({
          tipo: m.tipo, uriLocal: m.uri, tamanho: m.tamanho, arquivo: m.arquivo,
          duracaoSegundos: m.duracaoSegundos == null ? null : Math.max(1, Math.round(m.duracaoSegundos)),
        })),
      });
      if (r.ok) {
        // "Salvar sem elas": o aluno já respondeu, o digitado não volta a perguntar amanhã.
        await aluno.descartarRascunhos(semMarcar.map((p) => chaveDoRascunhoDaSerie({ planoVersaoId: versaoId, exercicioUid: p.exercicio.uid, exercicioId: p.exercicio.exercicioId, serieUid: p.serie.uid, data }))).catch(() => undefined);
        vibrar.sucesso();
        esquecerRascunho(chave);
        router.replace(caminhoDaConclusao(sessao.uid, data));
        return;
      }
      setErros(r.problemas);
      if (r.problemas.midia) setErroDaMidia(r.problemas.midia);
      const geral = r.problemas.data ?? r.problemas.geral;
      if (geral) avisar(geral, 'perigo');
    } catch (erro) {
      avisar(textoDoErro(erro), 'perigo');
    } finally {
      emCurso.current = false;
      setSalvando(false);
    }
  };

  const descartar = async () => {
    setDescartando(true);
    try {
      const r = await aluno.descartarTreino({ planoVersaoId: versaoId, sessaoUid: sessao.uid, data });
      setPergunta(null);
      if (!r.ok) {
        avisar(r.motivo, 'perigo');
        return;
      }
      form.midias.forEach((m) => { if (m.tipo === 'VIDEO') void apagarVideoCortado(m.uri); });
      esquecerRascunho(chave);
      avisar('Treino descartado.', 'sucesso');
      router.replace(caminhoDaSessao(sessao.uid, data));
    } catch (erro) {
      setPergunta(null);
      avisar(textoDoErro(erro), 'perigo');
    } finally {
      setDescartando(false);
    }
  };

  /** Confere contra o formulário de agora (o aluno pode ter digitado enquanto a mídia era preparada) e grava o que passa. */
  const guardarMidias = (midias: MidiaEscolhida[], recusa: string | null) => {
    let problema = recusa;
    const recusadas: MidiaEscolhida[] = [];
    mudar((atual) => {
      const aceitas: MidiaEscolhida[] = [];
      for (const m of midias) {
        const p = problemaDaMidia(m, [...atual.midias, ...aceitas]);
        if (p) {
          problema ??= p;
          recusadas.push(m);
        } else aceitas.push(m);
      }
      return { midias: [...atual.midias, ...aceitas] };
    });
    setErroDaMidia(problema);
    return recusadas;
  };
  const adicionar = async (escolher: () => Promise<{ midias: MidiaEscolhida[]; recusa: string | null }>) => {
    if (escolhendo) return;
    setEscolhendo(true);
    setErroDaMidia(null);
    try {
      const { midias, recusa } = await escolher();
      guardarMidias(midias, recusa);
    } catch (erro) {
      setErroDaMidia(erro instanceof FotoRecusada ? erro.message : 'Não deu para abrir o arquivo. Tente de novo.');
    } finally {
      setEscolhendo(false);
    }
  };
  const adicionarFotos = (origem: OrigemDaFoto) =>
    void adicionar(() => escolherFotosDoTreino(origem, Math.max(1, 4 - form.midias.filter((m) => m.tipo === 'FOTO').length)));
  const video = useVideoComCorte((cortado) => {
    // Depois da conferência de hoje (25 MB, um vídeo só); a que não passa tem o arquivo cortado apagado.
    guardarMidias([cortado], null).forEach((m) => void apagarVideoCortado(m.uri));
  });
  const adicionarVideo = () =>
    void adicionar(async () => {
      const v = await video.escolher();
      return { midias: v ? [v] : [], recusa: null };
    });
  const tirarMidia = (id: string) => {
    const m = form.midias.find((x) => x.id === id);
    if (m?.tipo === 'VIDEO') void apagarVideoCortado(m.uri);
    setErroDaMidia(null);
    mudar((atual) => ({ midias: atual.midias.filter((x) => x.id !== id) }));
  };

  const fimEstimado = textoDoFimEstimado(inicioEm, segundos);
  // O descarte também apaga as notas dos exercícios deste treino: a confirmação diz quantas há.
  const notasDoTreino = sessao.exercicios.filter((e) => aluno.notaDoExercicio(versaoId, e.uid, data)).length;
  // O que o `descartarTreino` apaga: toda série marcada (ou com alguma etapa feita), aquecimento incluído.
  const seriesParaApagar = sessao.exercicios.flatMap((e) => e.series).filter((s) => {
    const r = registroDe(s.uid);
    return !!r && (r.concluida || !!r.etapas?.some((e) => e.situacao === 'FEITA'));
  }).length;
  const preenchidas = pergunta?.tipo === 'preenchidas' ? pergunta.series : [];
  const listadas = pergunta?.tipo === 'invalidas' ? pergunta.series : [];

  // Um só na tela: no rodapé fixo do celular ou no cabeçalho.
  const botaoSalvar = (
    <Botao rotulo={noCelular ? 'Salvar treino' : 'Salvar'} rotuloAcessivel="Salvar treino" Icone={Check} cheio={noCelular} carregando={salvando}
      desabilitado={semNadaParaMarcar && !invalidas.length} motivo={motivoSemSeries(sessao, feita)} aoTocar={salvar} />
  );

  return (
    <View style={estilos.raiz}>
    <Tela bordas={noCelular ? ['top'] : ['top', 'bottom']} largura={LARGURA_DO_FORMULARIO}>
      <Cabecalho
        titulo="Salvar treino"
        subtitulo={`${nomeComDia(sessao)} · ${dataParaTela(data)}`}
        voltar={caminhoDaSessao(sessao.uid, data)}
        acoesNaLinha
        acoes={noCelular ? undefined : botaoSalvar}
      />
      {/* Aqui o treino é enviado: o rodapé do aluno não tem o selo na execução, então o "aguardando envio" fica no topo. */}
      <SeloSincronizacao noRodape />
      <View style={estilos.blocos}>
        <Cartao titulo="Resumo">
          <ResumoDoSalvar
            nome={form.nome} nomeDaSessao={sessao.nome} numeros={numeros} resultado={resultado}
            textoDasMarcadas={textoDasSeriesMarcadas(contagem.feitas, contagem.total)} erros={erros} refNome={refNome}
            aoMudarNome={(nome) => mudar({ nome }, ['nome'])} aoMudarResultado={(resultado) => mudar({ resultado }, ['resultado'])}
          />
        </Cartao>
        <Cartao titulo="Como foi o seu treino?" descricao="Seu treinador vê o comentário e o esforço.">
          <ComentarioEEsforco
            comentario={form.comentario} esforco={form.esforco} erros={erros} refComentario={refComentario}
            aoMudarComentario={(comentario) => mudar({ comentario }, ['comentario'])} aoMudarEsforco={(esforco) => mudar({ esforco }, ['esforco'])}
          />
        </Cartao>
        {midiaLigada ? (
          <Cartao titulo="Adicionar foto ou vídeo">
            <MidiaDoTreino
              midias={form.midias} online={online} ocupado={escolhendo} erro={erroDaMidia} aoAdicionarFotos={adicionarFotos}
              aoAdicionarVideo={adicionarVideo}
              aoRemover={tirarMidia}
            />
          </Cartao>
        ) : null}
        <Cartao titulo="Início e duração" descricao="Corrija se esqueceu de começar ou de concluir o treino.">
          <InicioEDuracao
            data={data} dia={form.diaDoInicio} hora={form.horaDoInicio} minutos={form.minutos} inicioConhecido={inicioConhecido} duracaoEstimada={duracaoEstimada}
            fimEstimado={fimEstimado} erros={erros} refHora={refHora} refMinutos={refMinutos} aoEnviar={salvar}
            aoMudarDia={(diaDoInicio) => mudar({ diaDoInicio }, ['inicio', 'duracao'])}
            aoMudarHora={(horaDoInicio) => mudar({ horaDoInicio }, ['inicio', 'duracao'])}
            aoMudarMinutos={(minutos) => mudar({ minutos, manteveDuracao: false }, ['duracao'])}
          />
        </Cartao>
        <View style={estilos.descartar}>
          <Botao rotulo="Descartar treino" tipo="fantasma" aoTocar={() => setPergunta({ tipo: 'descartar' })} />
          <Texto>Apaga as séries marcadas, as notas dos exercícios e as fotos e o vídeo escolhidos deste treino. Não dá para desfazer.</Texto>
        </View>
      </View>

      <PainelConfirmacao
        visivel={pergunta?.tipo === 'invalidas'} titulo="Número inválido" mensagem={mensagemDasInvalidas(listadas)}
        rotuloConfirmar="Corrigir" rotuloCancelar="Voltar"
        aoConfirmar={() => { setPergunta(null); if (listadas[0]) router.push(caminhoDaSessao(sessao.uid, data, listadas[0].exercicio.uid)); }}
        aoCancelar={() => setPergunta(null)}>
        {semNadaParaMarcar || listadas.some((x) => x.gravada) ? null : <Botao rotulo="Salvar sem elas" tipo="secundario" aoTocar={() => { setPergunta(null); seguir(); }} />}
      </PainelConfirmacao>
      <PainelConfirmacao
        visivel={pergunta?.tipo === 'duracao'} titulo="Duração curta" mensagem={PERGUNTA_DURACAO_CURTA}
        rotuloConfirmar="Manter" rotuloCancelar="Ajustar duração"
        aoConfirmar={() => { mudar({ manteveDuracao: true }); setPergunta(null); perguntarPreenchidas(); }}
        aoCancelar={() => { setPergunta(null); focarDepoisDoPainel(refMinutos); }}
      />
      <PainelConfirmacao
        visivel={pergunta?.tipo === 'preenchidas'} titulo="Séries sem marcar" mensagem={perguntaDasPreenchidas(preenchidas, (i) => serieDePreparacao(papelDe(metodologia, preenchidas[i]!.serie.tipo)))}
        rotuloConfirmar="Marcar e salvar" rotuloCancelar="Voltar"
        aoConfirmar={() => { if (pergunta?.tipo === 'preenchidas') void gravar(pergunta.series); }}
        aoCancelar={() => setPergunta(null)}>
        {/* Sem nenhuma marcada, salvar sem elas concluiria com 0 séries (D1): só "Marcar e salvar". */}
        {liberado ? <Botao rotulo="Salvar sem elas" tipo="secundario" aoTocar={() => { if (pergunta?.tipo === 'preenchidas') void gravar([], pergunta.series); }} /> : null}
      </PainelConfirmacao>
      <PainelConfirmacao
        visivel={pergunta?.tipo === 'descartar'} titulo="Descartar treino?" mensagem={mensagemDoDescarte(seriesParaApagar, notasDoTreino, form.midias.length > 0)}
        rotuloConfirmar="Descartar treino" perigo carregando={descartando}
        aoConfirmar={() => void descartar()} aoCancelar={() => setPergunta(null)}
      />
      {video.folhaDeCorte}
    </Tela>
    {noCelular ? (
      <SafeAreaView edges={['bottom']} style={[estilos.rodape, { backgroundColor: cores.superficie, borderTopColor: cores.divisor }]}>
        <View style={estilos.noRodape}>{botaoSalvar}</View>
      </SafeAreaView>
    ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  rodape: { borderTopWidth: 1 },
  noRodape: { width: '100%', maxWidth: LARGURA_DO_FORMULARIO, alignSelf: 'center', paddingHorizontal: espaco(2), paddingVertical: espaco(1) },
  blocos: { gap: espaco(2), paddingBottom: espaco(2) },
  descartar: { gap: espaco(1), alignItems: 'flex-start', marginTop: espaco(1) },
});
