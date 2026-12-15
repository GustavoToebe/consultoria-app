import { Check, Pencil, Repeat, Timer, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Configuracao, Serie } from '../api/tipos';
import { avisoDeSerieSemCarga, textoDoNumeroInvalido } from '../dominio/avisoDaSerie';
import { cargaDasPlacas, erroDasPlacas, foiEmPlacas, pesoEfetivoDaPlaca, placasDaSugestao, textoDasPlacas } from '../dominio/cargaEmPlacas';
import { avisoDeRepeticoes } from '../dominio/avisoDeRepeticoes';
import { ehSerieDeTrabalho, seriesSeguintesDependemDesta, sobeDaAnterior, type SerieCalculada } from '../dominio/cargas';
import { checkHabilitado, comPlacas, marcarSerie, valoresDaSerie, type EntradaDaMarcacao } from '../dominio/marcarSerie';
import { papelDe } from '../dominio/metodologia';
import { serieDePreparacao } from '../dominio/totaisDoTreino';
import type { MudancaDoRascunho, RascunhoDaSerie } from '../dominio/rascunhoDaSerie';
import type { Recorde } from '../dominio/recordesPessoais';
import type { repeticaoDaAnterior } from '../dominio/repetirSerie';
import { metaDaLinhaDaSerie, repsRapidas } from '../dominio/telaDoExercicio';
import { numeroDaCarga, textoDaCarga } from '../dominio/unidadeDeCarga';
import { acompanharPendente, digitarPendente, valorExibido, type ValorPendente } from '../dominio/valorPendente';
import type { RegistroLocal } from '../offline/repositorioLocal';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { CampoDeCarga } from '../ui/CampoDeCarga';
import { CampoNumericoGrande } from '../ui/Campos';
import { fundoPintado, superficiePintada } from '../ui/superficiePintada';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { CampoDePlacas } from './CampoDePlacas';
import { CartaoDaSerie } from './CartaoDaSerie';
import type { DadosSerie } from './ExercicioAluno';
import { MarcarSerie } from './MarcarSerie';
import { BotaoDaSerie, CabecalhoDaSerie, LinhaDoUltimoRegistro, RepsRapidas } from './PartesDaSerie';
import { selosDaSerie, textosDaSerie } from './serieDoAluno';

/**
 * Uma série na tela do exercício (redesenho de 25/11): cabeçalho com "Série N" e o selo do tipo na cor dele; a meta fica
 * centralizada logo acima de `[kg] [reps] [✓]`, todos com 52 px (14/12), e, com as reps vazias, os botões de repetição com um
 * toque ("3" e "6", `repsRapidas`), que só preenchem: colados logo abaixo do campo de reps, depois da legenda (15/12). Sem − e + na carga (D17, 01/12): o aluno digita. Carga e reps têm a
 * mesma largura e a unidade fica logo depois do número ("102,5 kg", "12 placas"; 02/12). A carga sugerida fica apagada dentro do campo, com a
 * legenda "sugerido", e só vira valor com o ✓ (`dominio/marcarSerie`). Antes do ✓ o digitado vai para o rascunho do
 * aparelho (`salvarRascunho`); com registro (feita ou desmarcada), cada mudança regrava o registro, como sempre.
 * O cartão fica pintado na cor do tipo, com a faixa reta à esquerda (`CartaoDaSerie`, 25/11): a ativa (a primeira não
 * feita) ganha a borda de ação por cima, a pendente fica mais apagada e a feita continua na cor do tipo, com "90 kg × 7",
 * "Editar", o selo "Feita" e o ✓ verde. Em "Editar" o ✓ vira "Salvar" (fecha com a série feita, nunca desmarca) e
 * "Cancelar" regrava o que havia antes da edição; desmarcar só com o cartão fechado (14/12). A edição grava a cada tecla,
 * como antes.
 * Em placas (máquina sem o peso escrito, `docs/planos/placas-no-aluno.md`): o campo é de placas (`CampoDePlacas`) e o ✓
 * grava `carga = placas × peso` com as placas e o peso da placa. A série feita mostra o que foi ("6 placas × 8") e, ao
 * editar, continua no modo e com o peso do próprio registro; a ainda não feita segue o modo do exercício e o peso de agora.
 */
export function LinhaDaSerie({
  calculada,
  indice,
  semCarga,
  cargaIlegivel,
  tipoTrabalho,
  metodologia,
  seriesDoExercicio,
  descansoNaSerie,
  ativa,
  registro,
  rascunho,
  salvarRascunho,
  repetir,
  aoRegistrar,
  ultimaDoExercicio,
  aoIniciarPausa,
  recordes,
  anterior,
  arredondamentoKg,
  emPlacas,
  pesoDaPlacaKg,
}: {
  calculada: SerieCalculada;
  indice: number;
  semCarga: boolean;
  /** Forma de carga mais nova que o app: sem campo de peso; o texto "atualize o app" vem na técnica/meta. */
  cargaIlegivel: boolean;
  tipoTrabalho: string;
  metodologia?: Configuracao;
  seriesDoExercicio: readonly Serie[];
  descansoNaSerie: boolean;
  /** A primeira série não feita: borda na cor de ação. */
  ativa: boolean;
  registro: RegistroLocal | undefined;
  /** O digitado antes do ✓ (só vale sem registro). */
  rascunho: Pick<RascunhoDaSerie, 'carga' | 'repeticoes' | 'placas'> | null;
  salvarRascunho: (mudanca: MudancaDoRascunho | null) => void;
  repetir: ReturnType<typeof repeticaoDaAnterior>;
  aoRegistrar: (d: DadosSerie) => void;
  ultimaDoExercicio: boolean;
  aoIniciarPausa?: (segundos: number) => void;
  recordes: Recorde[] | null;
  /** O que foi feito nesta série da última vez ("60 kg × 8" ou "—"); nulo = sem a linha (chave do retorno desligada). */
  anterior: string | null;
  arredondamentoKg: number;
  /** O exercício está em placas (e pode: `podeRegistrarEmPlacas`); vale para a série ainda não feita. */
  emPlacas: boolean;
  /** Peso da placa de agora (nulo = nunca informado, conta 5 kg). */
  pesoDaPlacaKg: number | null;
}) {
  const { cores, variante } = useTema();
  const unidade = useUnidadeDeCarga();
  const [cargaInvalida, setCargaInvalida] = useState(false);
  const [repsInvalidas, setRepsInvalidas] = useState(false);
  // Editar guarda o modo e o peso do registro (apagar as placas no meio da edição não pode virar o campo para kg) e o que
  // o registro tinha, para o "Cancelar" regravar (a edição grava a cada tecla, como sempre).
  const [edicao, setEdicao] = useState<{ emPlacas: boolean; pesoKg: number; antes: DadosSerie; mudou: boolean } | null>(null);
  const [linhaEstreita, setLinhaEstreita] = useState(false);
  const editando = edicao !== null;
  // Série com registro: o número digitado só volta gravado depois (B1, 30/10); até lá a caixa mostra o digitado.
  const [pendenteDaCarga, setPendenteDaCarga] = useState<ValorPendente<number | null | undefined> | undefined>(undefined);
  const [pendenteDasReps, setPendenteDasReps] = useState<ValorPendente<number | null | undefined> | undefined>(undefined);
  const [pendenteDasPlacas, setPendenteDasPlacas] = useState<ValorPendente<number | null | undefined> | undefined>(undefined);
  const cargaAcompanhada = acompanharPendente(pendenteDaCarga, registro?.carga);
  const repsAcompanhadas = acompanharPendente(pendenteDasReps, registro?.repeticoes);
  const placasAcompanhadas = acompanharPendente(pendenteDasPlacas, registro?.placas);
  if (cargaAcompanhada !== pendenteDaCarga) setPendenteDaCarga(cargaAcompanhada);
  if (repsAcompanhadas !== pendenteDasReps) setPendenteDasReps(repsAcompanhadas);
  if (placasAcompanhadas !== pendenteDasPlacas) setPendenteDasPlacas(placasAcompanhadas);

  const semCampoDePeso = semCarga || cargaIlegivel;
  const carga = semCampoDePeso ? null : registro ? (valorExibido(cargaAcompanhada, registro.carga) ?? null) : (rascunho?.carga ?? null);
  const reps = registro ? (valorExibido(repsAcompanhadas, registro.repeticoes) ?? null) : (rascunho?.repeticoes ?? null);
  const feita = !!registro?.concluida;
  // Feita: o modo e o peso do registro (mudar o peso não reescreve o passado). Não feita: o modo do exercício e o peso de agora.
  const registroEmPlacas = !!registro && foiEmPlacas(registro);
  const pesoDoRegistro = registroEmPlacas ? (registro.pesoDaPlacaKg as number) : pesoEfetivoDaPlaca(pesoDaPlacaKg);
  const emPlacasNaLinha = !semCampoDePeso && (feita ? (edicao ? edicao.emPlacas : registroEmPlacas) : emPlacas);
  const pesoDaLinha = feita ? (edicao ? edicao.pesoKg : pesoDoRegistro) : pesoEfetivoDaPlaca(pesoDaPlacaKg);
  const placas = registro ? (valorExibido(placasAcompanhadas, registro.placas) ?? null) : (rascunho?.placas ?? null);
  const sugestaoDePlacas = emPlacasNaLinha ? placasDaSugestao(calculada.sugestao, pesoDaLinha, sobeDaAnterior(calculada.serie) ? 'cima' : 'proximo') : null;
  const erroDasPlacasNaLinha = emPlacasNaLinha && placas != null ? erroDasPlacas(placas, pesoDaLinha) : null;
  // Editar abre os campos; marcar ou desmarcar fecha (a série desmarcada já mostra os campos de novo).
  if (editando && !feita) setEdicao(null);
  const s = calculada.serie;
  const numero = indice + 1;
  const textos = textosDaSerie(s, { tipoTrabalho, semCarga, metodologia, descansoPorSerie: descansoNaSerie, unidade });
  const selos = selosDaSerie(s, metodologia);
  const meta = metaDaLinhaDaSerie(s);
  const pausa = s.tecnica?.pausaSegundos != null && s.tecnica.pausaSegundos > 0 ? s.tecnica.pausaSegundos : null;

  const invalido = cargaInvalida || repsInvalidas || erroDasPlacasNaLinha !== null;
  // Feeder e aquecimento marcam sem carga (reunião de 08/12): o ✓ não espera carga nem sugestão.
  const dispensaCarga = serieDePreparacao(papelDe(metodologia, s.tipo));
  // Em placas a regra do ✓ é a mesma, com as placas no lugar dos kg (`comPlacas` faz a conta ao gravar).
  const entrada: EntradaDaMarcacao = emPlacasNaLinha
    ? { feita, carga: placas, repeticoes: reps, sugestaoKg: sugestaoDePlacas, sugestaoReps: calculada.sugestaoReps, semCampoDePeso: false, dispensaCarga, invalido }
    : { feita, carga, repeticoes: reps, sugestaoKg: semCampoDePeso ? null : calculada.sugestao, sugestaoReps: calculada.sugestaoReps, semCampoDePeso, dispensaCarga, invalido };
  const valores = valoresDaSerie(entrada);
  const pronta = checkHabilitado(entrada);
  const motivo = feita || pronta || invalido ? null : !semCampoDePeso && !dispensaCarga && valores.carga === null ? (emPlacasNaLinha ? 'digite as placas' : 'digite a carga') : 'digite as repetições';
  const cargaKg = emPlacasNaLinha ? (placas == null ? null : cargaDasPlacas(placas, pesoDaLinha)) : carga;

  const mudar = (parcial: MudancaDoRascunho) => {
    if (edicao && !edicao.mudou) setEdicao({ ...edicao, mudou: true });
    if (emPlacasNaLinha) {
      // Só as repetições passam por aqui em placas: vão junto as placas que valem (as fora da faixa ficam só na caixa).
      if (registro) {
        if ('repeticoes' in parcial) setPendenteDasReps(digitarPendente(repsAcompanhadas, parcial.repeticoes ?? null, registro.repeticoes));
        const placasQueValem = erroDasPlacasNaLinha ? (registro.placas ?? null) : placas;
        aoRegistrar(comPlacas({ carga: placasQueValem, repeticoes: reps, concluida: feita, ...parcial }, pesoDaLinha));
      } else {
        salvarRascunho(parcial);
      }
      return;
    }
    if (registro) {
      if ('carga' in parcial) setPendenteDaCarga(digitarPendente(cargaAcompanhada, parcial.carga ?? null, registro.carga));
      if ('repeticoes' in parcial) setPendenteDasReps(digitarPendente(repsAcompanhadas, parcial.repeticoes ?? null, registro.repeticoes));
      // Vai o que a caixa mostra nos dois campos (o outro pode ter uma tecla ainda não gravada).
      aoRegistrar({ carga, repeticoes: reps, concluida: feita, ...parcial });
    } else {
      salvarRascunho(parcial);
    }
  };
  const mudarPlacas = (v: number | null) => {
    if (edicao && !edicao.mudou) setEdicao({ ...edicao, mudou: true });
    const kg = v == null ? null : cargaDasPlacas(v, pesoDaLinha);
    if (!registro) return salvarRascunho({ placas: v, carga: kg });
    setPendenteDasPlacas(digitarPendente(placasAcompanhadas, v, registro.placas));
    // Fora da faixa fica só na caixa, com o erro: gravar mandaria placas que não fecham com a carga.
    if (v != null && kg == null) return;
    aoRegistrar(comPlacas({ carga: v, repeticoes: reps, concluida: feita }, pesoDaLinha));
  };
  const marcar = () => {
    const gravar = marcarSerie(entrada);
    if (gravar) aoRegistrar(emPlacasNaLinha ? comPlacas(gravar, pesoDaLinha) : gravar);
  };
  const editar = () => {
    if (!registro) return;
    const antes: DadosSerie = { carga: registro.carga, repeticoes: registro.repeticoes, placas: registro.placas ?? null, pesoDaPlacaKg: registro.pesoDaPlacaKg ?? null, concluida: true };
    setEdicao({ emPlacas: registroEmPlacas, pesoKg: pesoDoRegistro, antes, mudou: false });
  };
  const fecharEdicao = () => {
    setEdicao(null);
    setCargaInvalida(false);
    setRepsInvalidas(false);
    setPendenteDaCarga(undefined);
    setPendenteDasReps(undefined);
    setPendenteDasPlacas(undefined);
  };
  // As gravações saem em ordem: a do "Cancelar" chega depois das teclas da edição.
  const cancelarEdicao = () => {
    if (edicao?.mudou) aoRegistrar(edicao.antes);
    fecharEdicao();
  };
  const podeSalvar = !invalido && reps != null;

  const avisoDasReps = avisoDeRepeticoes(s, reps, metodologia, arredondamentoKg, unidade);
  // Aviso da meta em destaque (C04, 08/12: o texto pequeno não era visto): o padrão pintado dos avisos (4.6), em âmbar.
  const pintadoDoAviso = superficiePintada(cores.atencao, cores.superficie, variante, cores);
  const semCargaNaSerie = avisoDeSerieSemCarga({ feita, carga: cargaKg, semCampoDePeso, ehTrabalho: ehSerieDeTrabalho(s) || papelDe(metodologia, s.tipo) === 'TRABALHO' });
  // N15: a carga digitada só conta para as seguintes com o ✓; o aviso só aparece enquanto há carga digitada e sem registro.
  const avisoDoMarcar = !semCampoDePeso && !registro && rascunho?.carga != null && seriesSeguintesDependemDesta(seriesDoExercicio, indice);
  const resumida = feita && !editando;
  const textoDaCargaFeita = registroEmPlacas ? textoDasPlacas(registro.placas as number) : carga != null ? textoDaCarga(carga, unidade) : '—';
  const resumo = semCampoDePeso ? `${reps ?? '—'} reps` : `${textoDaCargaFeita} × ${reps ?? '—'}`;
  const textoDoErro = cargaInvalida || repsInvalidas ? textoDoNumeroInvalido(cargaInvalida, repsInvalidas) : erroDasPlacasNaLinha;

  const rapidasDaMeta = resumida ? [] : repsRapidas(s);
  const rapidas = reps == null ? rapidasDaMeta : [];

  return (
    <CartaoDaSerie testID={`serie-${s.uid}`} corDoTipo={selos.tipo?.cor ?? null} feita={feita} ativa={ativa}>
      <CabecalhoDaSerie numero={numero} tipo={selos.tipo} tecnica={selos.tecnica} recordes={recordes} registro={feita ? 'FEITA' : null} agora={feita} />
      {resumida ? (
        <View style={estilos.linhaFeita} onLayout={(e) => setLinhaEstreita(e.nativeEvent.layout.width < LINHA_ESTREITA)}>
          <Texto numerico style={estilos.resumo} cor={cores.texto} accessibilityLabel={`Série ${numero} feita: ${resumo}`}>{resumo}</Texto>
          <BotaoDaSerie Icone={Pencil} texto={linhaEstreita ? undefined : 'Editar'} rotuloAcessivel={`Editar série ${numero}`} aoTocar={editar} />
          <MarcarSerie estado="FEITA" numero={numero} ultimaDoExercicio={ultimaDoExercicio} aoTocar={marcar} />
        </View>
      ) : (
        <>
          {textos.alvoExtra ? <Texto numerico variante="pequeno">Observação desta série: {textos.alvoExtra}</Texto> : null}
          {textos.amrap ? <Texto numerico variante="pequeno">AMRAP: faça o máximo de repetições que conseguir e anote quantas fez.</Texto> : null}
          {textos.tecnica ? (
            <View style={estilos.tecnica}>
              <Texto numerico style={estilos.tecnicaTexto}>{textos.tecnica}</Texto>
              {pausa !== null && aoIniciarPausa ? (
                <Botao rotulo={`Pausa de ${pausa} s`} rotuloAcessivel={`Iniciar pausa de ${pausa} segundos da série ${numero}`} tipo="secundario" Icone={Timer} aoTocar={() => aoIniciarPausa(pausa)} />
              ) : null}
            </View>
          ) : null}
          {meta ? <Texto numerico style={estilos.meta} cor={cores.texto}>{meta}</Texto> : null}
          <View style={estilos.linhaDosCampos}>
            {semCampoDePeso ? (
              <View style={estilos.semPeso}>
                <Texto variante="pequeno">{cargaIlegivel ? 'Carga: atualize o app para ver' : 'Sem carga'}</Texto>
              </View>
            ) : emPlacasNaLinha ? (
              <View style={estilos.peso}>
                <CampoDePlacas
                  numero={numero}
                  valor={placas}
                  sugestao={sugestaoDePlacas}
                  aoMudar={mudarPlacas}
                  aoValidade={(v) => setCargaInvalida(!v)}
                />
              </View>
            ) : (
              <View style={estilos.peso}>
                <CampoDeCarga
                  rotulo={`Carga da série ${numero}`}
                  rotuloOculto
                  rotuloAcessivel={`Carga da série ${numero}`}
                  valorKg={carga}
                  aoMudarKg={(v) => mudar({ carga: v, placas: null })}
                  aoValidade={(v) => setCargaInvalida(!v)}
                  placeholder={valores.cargaEhSugestao ? numeroDaCarga(calculada.sugestao, unidade) : undefined}
                  sufixoColado
                />
              </View>
            )}
            <View style={estilos.reps}>
              <CampoNumericoGrande
                rotulo="Reps"
                rotuloOculto
                rotuloAcessivel={`Repetições da série ${numero}`}
                inteiro
                valor={reps}
                aoMudar={(v) => mudar({ repeticoes: v })}
                aoValidade={(v) => setRepsInvalidas(!v)}
                placeholder={valores.repeticoesEhSugestao ? String(calculada.sugestaoReps) : rapidas.length ? 'reps' : '—'}
              />
            </View>
            {editando ? (
              <BotaoDaSerie Icone={Check} forte desabilitado={!podeSalvar} rotuloAcessivel={podeSalvar ? `Salvar série ${numero}` : `Salvar série ${numero}: ${invalido ? 'corrija o número' : 'digite as repetições'}`} aoTocar={fecharEdicao} />
            ) : (
              <MarcarSerie estado={feita ? 'FEITA' : pronta ? 'PRONTA' : 'INCOMPLETA'} numero={numero} ultimaDoExercicio={ultimaDoExercicio} motivo={motivo} aoTocar={marcar} />
            )}
          </View>
          {/* As legendas embaixo das caixas numa linha só (mesma linha de base): "sugerido" sob o peso e, sob as reps, os
              botões rápidos colados ao início do campo, no lugar da legenda (que vira o placeholder; com a legenda ao lado
              eles passavam para baixo do ✓ em 320 a 412 px). A linha guarda a altura dos botões: preencher as reps tira os
              botões sem a tela pular. */}
          <View testID={`legendas-da-serie-${numero}`} style={[estilos.linhaDasLegendas, rapidasDaMeta.length ? estilos.comRapidas : null]}>
            <View style={estilos.peso}>
              {valores.cargaEhSugestao && !semCampoDePeso ? <Texto variante="pequeno">sugerido</Texto> : null}
            </View>
            <View style={[estilos.reps, estilos.legendaDasReps]}>
              {rapidas.length
                ? <RepsRapidas numeros={rapidas} numero={numero} aoEscolher={(n) => mudar({ repeticoes: n })} />
                : <Texto variante="pequeno">{valores.repeticoesEhSugestao ? 'sugerido' : 'reps'}</Texto>}
            </View>
            <View style={estilos.vagaDoCheck} />
          </View>
          {editando ? (
            <View style={estilos.linhaDaEdicao}>
              <Botao rotulo="Cancelar" rotuloAcessivel={`Cancelar edição da série ${numero}`} tipo="secundario" Icone={X} aoTocar={cancelarEdicao} />
            </View>
          ) : null}
          {anterior != null ? <LinhaDoUltimoRegistro texto={anterior} numero={numero} /> : null}
          {textoDoErro ? <Texto variante="pequeno" cor={cores.perigo} accessibilityLiveRegion="polite">{textoDoErro}</Texto> : null}
          {avisoDoMarcar ? <Texto numerico variante="pequeno">As séries seguintes só usam este peso depois que você marcar a série como feita.</Texto> : null}
          {repetir && !feita ? (
            <Botao rotulo={repetir.rotulo} rotuloAcessivel={`${repetir.rotulo} da série ${indice} e marcar a série ${numero} como feita`} tipo="fantasma" Icone={Repeat}
              aoTocar={() => aoRegistrar({ carga: repetir.carga, repeticoes: repetir.repeticoes, placas: repetir.placas, pesoDaPlacaKg: repetir.pesoDaPlacaKg, concluida: true })} />
          ) : null}
        </>
      )}
      {semCargaNaSerie ? <Texto variante="pequeno" cor={cores.texto} accessibilityLiveRegion="polite">{semCargaNaSerie}</Texto> : null}
      {avisoDasReps ? (
        <View style={[estilos.aviso, fundoPintado(pintadoDoAviso), { borderColor: pintadoDoAviso.borda }]}>
          <Texto numerico style={estilos.textoDoAviso} cor={cores.texto} accessibilityLiveRegion="polite">{avisoDasReps}</Texto>
        </View>
      ) : null}
      {registro?.situacao === 'FALHOU' ? <Texto numerico variante="pequeno" cor={cores.perigo}>Não enviado: {registro.motivo}</Texto> : null}
    </CartaoDaSerie>
  );
}

/** Abaixo disto (em px) a linha da série feita mostra só o lápis do "Editar" (320 a 360 px de tela). */
const LINHA_ESTREITA = 340;

const estilos = StyleSheet.create({
  // A meta é o que o aluno procura no cartão (C05, 08/12): no tamanho das repetições da `MetaAoLado`, maior que o "Série N",
  // centralizada logo acima dos campos (14/12).
  meta: { fontFamily: fontes.semi, fontSize: 20, lineHeight: 26, textAlign: 'center' },
  linhaFeita: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  resumo: { flex: 1, minWidth: 0, fontFamily: fontes.negrito, fontSize: 20, lineHeight: 26 },
  tecnica: { gap: espaco(1), alignItems: 'flex-start' },
  tecnicaTexto: { fontFamily: fontes.semi },
  // As três caixas no topo: a legenda "sugerido" embaixo de uma não desalinha as outras.
  linhaDosCampos: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  peso: { flex: 1, minWidth: 0 },
  semPeso: { flex: 1, minWidth: 0, minHeight: 52, justifyContent: 'center' },
  // Carga e reps dividem o espaço por igual (pedido de 02/12); o ✓ fica com os 52 px dele.
  reps: { flex: 1, minWidth: 0 },
  // Legendas sob as caixas, centradas na altura dos botões rápidos (a mesma linha de base nas duas colunas).
  linhaDasLegendas: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), marginTop: -espaco(0.5) },
  comRapidas: { minHeight: ALVO_TOQUE },
  legendaDasReps: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  vagaDoCheck: { width: 52 },
  linhaDaEdicao: { alignItems: 'flex-end' },
  aviso: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5) },
  textoDoAviso: { fontFamily: fontes.semi },
});
