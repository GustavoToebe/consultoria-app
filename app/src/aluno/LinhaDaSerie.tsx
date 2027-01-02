import { Check, CopyPlus, Pencil, Repeat, Timer, TriangleAlert, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Configuracao, PerfilPrescrito, Serie } from '../api/tipos';
import { lerMontagem, temAnilhas, totalDaMontagem } from '../dominio/aparelho';
import { avisoDeSerieSemCarga, textoDoNumeroInvalido } from '../dominio/avisoDaSerie';
import { erroDasPlacas, foiEmPlacas, pesoEfetivoDaPlaca, placasDaSugestao, podeTerCargaExtra, textoDasPlacas, textoDoRegistro } from '../dominio/cargaEmPlacas';
import { avisoDeRepeticoes } from '../dominio/avisoDeRepeticoes';
import { ehSerieDeTrabalho, seriesSeguintesDependemDesta, sobeDaAnterior, type SerieCalculada } from '../dominio/cargas';
import { checkHabilitado, comPlacas, marcarSerie, valoresDaSerie, type EntradaDaMarcacao } from '../dominio/marcarSerie';
import { papelDe } from '../dominio/metodologia';
import { serieDePreparacao } from '../dominio/totaisDoTreino';
import { erroDeLimite, textoDaSituacao } from '../dominio/preenchidas';
import type { MudancaDoRascunho, ValoresDoRascunho } from '../dominio/rascunhoDaSerie';
import type { Recorde } from '../dominio/recordesPessoais';
import type { repeticaoDaAnterior, repeticaoDaUltimaVez } from '../dominio/repetirSerie';
import { pedidoParaOAluno } from '../dominio/perfilDeResistencia';
import { cabeNosPontos, type PesoPorPonto } from '../dominio/pesoPorPonto';
import { metaDaLinhaDaSerie, repsRapidas } from '../dominio/telaDoExercicio';
import { lerCargaExtra, numeroDaCarga, textoDaCarga, textoDaCargaExtra, type CargaExtra } from '../dominio/unidadeDeCarga';
import { acompanharPendente, digitarPendente, valorExibido, type ValorPendente } from '../dominio/valorPendente';
import type { RegistroLocal } from '../offline/repositorioLocal';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { CampoDeCarga } from '../ui/CampoDeCarga';
import { CampoNumericoGrande } from '../ui/Campos';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { AlvoDoFoco, useFocoAoAbrir } from './AlvoDoFoco';
import { AparelhoDaSerie, type CargaEAjustesDoExercicio } from './AparelhoDaSerie';
import { SomaDaCargaExtra } from './CargaExtraDaSerie';
import { CargasQueDaParaMontar } from './CargasQueDaParaMontar';
import { CampoDePlacas } from './CampoDePlacas';
import { CartaoDaSerie } from './CartaoDaSerie';
import type { DadosSerie } from './ExercicioAluno';
import { FaixaDeProgressao } from './FaixaDeProgressao';
import { LinhaFechadaDaSerie } from './LinhaFechadaDaSerie';
import { MarcarSerie } from './MarcarSerie';
import { BotaoDaSerie, CabecalhoDaSerie, LinhaDoUltimoRegistro, RepsRapidas } from './PartesDaSerie';
import { ComecoDoRecado, RecadoDoTreinador } from './RecadoDoTreinador';
import { selosDaSerie, textosDaSerie } from './serieDoAluno';

/**
 * Uma série na tela do exercício, em sanfona (irmã da `TabelaDeBlocos` do treinador). Aberta (a da vez ou a que o aluno
 * tocou, `aberta`): cabeçalho num eixo só, "Série 3 · [tipo ⓘ]" à esquerda e a meta ("3 a 6 reps · até a falha") à direita;
 * observação, AMRAP e técnica logo abaixo; `[carga] [reps] [✓]` com 52 px e o raio dos controles; e um rodapé numa linha só,
 * com o "Último: 77,5 kg × 6" à esquerda e, à direita, os chips de repetição com um toque ("3 reps", "6 reps", que só
 * preenchem) e o "Repetir anterior". A frase da progressão (`avisoDeRepeticoes`) vem num bloco âmbar dentro do cartão.
 * Pendente e fora de foco: uma linha fechada de 12 px (`LinhaFechadaDaSerie`) que, ao toque, passa o foco para ela (registrar
 * fora de ordem). Feita e fechada: uma linha só com "Série 3 · [tipo]", o resumo ("60 kg × 3"), o lápis e o ✓ verde (que
 * desmarca em um toque); a frase da progressão fica numa faixa fina na base da própria linha. Sem − e + na carga (D17,
 * 01/12): o aluno digita. A carga sugerida fica apagada dentro do campo e só vira valor com o ✓ (`dominio/marcarSerie`).
 * Enquanto a série não está feita o digitado vai para o rascunho do aparelho a cada tecla (`salvarRascunho`) e, com carga e
 * repetições, vira registro sozinho ao trocar de série ou sair ("digitou, salvou", 28/12, `dominio/preenchidas`); desmarcada,
 * só volta a se marcar quando o aluno mudar um número. Com a série feita, cada mudança regrava o registro. O cartão fica pintado na cor do tipo, com a faixa reta à esquerda (`CartaoDaSerie`).
 * "Editar" (o lápis ou o corpo da linha feita) abre a série com o selo "Editando" e a borda de ação; o ✓ vira "Salvar"
 * (fecha com a série feita, nunca desmarca) e "Cancelar" regrava o que havia antes da edição; desmarcar só com o cartão
 * fechado (14/12). A edição grava a cada tecla, como antes.
 * Em placas (máquina sem o peso escrito, `docs/planos/placas-no-aluno.md`): o campo é de placas (`CampoDePlacas`) e o ✓
 * grava `carga = placas × peso` com as placas e o peso da placa. A série feita mostra o que foi ("6 placas × 8") e, ao
 * editar, continua no modo e com o peso do próprio registro; a ainda não feita segue o modo do exercício e o peso de agora.
 * Máquina, anilhas e carga extra ficam numa entrada só, "Carga e ajustes" (`AparelhoDaSerie`); com carga extra o campo da carga mostra a soma.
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
  aberta,
  aoAbrir,
  aoEditar,
  registro,
  rascunho,
  salvarRascunho,
  repetir,
  guia = false,
  repetirUltimaVez = null,
  aoRegistrar,
  ultimaDoExercicio,
  aoIniciarPausa,
  recordes,
  anterior,
  arredondamentoKg,
  emPlacas,
  pesoDaPlacaKg,
  ultimaDoExercicioAnterior,
  modalidade,
  cargaEAjustes,
  perfil,
  porPonto,
  exercicio,
  online,
  nasProximas = null,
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
  /** A série aberta da sanfona (a primeira não feita ou a que o aluno tocou): borda na cor de ação e os campos à mostra. */
  aberta: boolean;
  /** Toque na linha fechada de uma série pendente: passa o foco da sanfona para ela. */
  aoAbrir: () => void;
  /** Avisa a tela que esta série entrou (ou saiu) da edição: o cartão em edição é o único aberto, como qualquer outro. */
  aoEditar: (editando: boolean) => void;
  registro: RegistroLocal | undefined;
  /** O digitado desde a última gravação da série (não vale com ela feita). */
  rascunho: ValoresDoRascunho | null;
  salvarRascunho: (mudanca: MudancaDoRascunho | null) => void;
  repetir: ReturnType<typeof repeticaoDaAnterior>;
  /** Aquecimento ou feeder (anotar é opcional): o rodapé diz "Última vez: 60 kg × 3" e o "Repetir" só preenche os campos. */
  guia?: boolean;
  repetirUltimaVez?: ReturnType<typeof repeticaoDaUltimaVez>;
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
  /** Ultima carga de trabalho do exercicio antes desta data (a regra de progressao compara com ela). */
  ultimaDoExercicioAnterior?: { carga: number | null; repeticoes: number | null } | null;
  /** Modalidade do exercício (a do principal no dia trocado, como as placas): carga extra só em máquina. */
  modalidade: string | null | undefined;
  /** O tipo de equipamento, o que repetir da última vez e a memória de máquinas (`AparelhoDaSerie`). */
  cargaEAjustes: CargaEAjustesDoExercicio;
  /** O perfil de resistência pedido para esta série. */
  perfil: PerfilPrescrito | null;
  /** O peso de cada ponto da máquina (`dominio/pesoPorPonto`); nulo = o pedido não divide o peso, ou não há onde lançar. */
  porPonto: PesoPorPonto | null;
  exercicio: string;
  /** Há internet? Diz a situação da série ("Salva, aguardando internet"); ausente (prévia) = sem a linha. */
  online?: boolean;
  /** "Usar nas próximas": preenche (sem marcar) as seguintes com o digitado aqui; nulo = nada para copiar. */
  nasProximas?: { rotuloAcessivel: string; aplicar: () => void } | null;
}) {
  const { cores, preferencias } = useTema();
  const unidade = useUnidadeDeCarga();
  const [cargaInvalida, setCargaInvalida] = useState(false);
  const [repsInvalidas, setRepsInvalidas] = useState(false);
  // Editar guarda o modo e o peso do registro (apagar as placas no meio da edição não pode virar o campo para kg) e o que
  // o registro tinha, para o "Cancelar" regravar (a edição grava a cada tecla, como sempre).
  const [edicao, setEdicao] = useState<{ emPlacas: boolean; pesoKg: number; antes: DadosSerie; mudou: boolean } | null>(null);
  const [linhaEstreita, setLinhaEstreita] = useState(false);
  // Preencher por fora ("Repetir", "Carga e ajustes") remonta o campo da carga: o texto inválido que estava nele sai junto.
  const [vezDaCarga, setVezDaCarga] = useState(0);
  const alvoDoFoco = useFocoAoAbrir(aberta);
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
  const feita = !!registro?.concluida;
  // Não feita: o digitado e, sem ele, o que a série desmarcada tinha.
  const aberto = feita ? null : (rascunho ?? registro ?? null);
  const carga = semCampoDePeso ? null : feita ? (valorExibido(cargaAcompanhada, registro.carga) ?? null) : (aberto?.carga ?? null);
  const reps = feita ? (valorExibido(repsAcompanhadas, registro.repeticoes) ?? null) : (aberto?.repeticoes ?? null);
  // Feita: o modo e o peso do registro (mudar o peso não reescreve o passado). Não feita: o modo do exercício e o peso de agora.
  const registroEmPlacas = !!registro && foiEmPlacas(registro);
  const pesoDoRegistro = registroEmPlacas ? (registro.pesoDaPlacaKg as number) : pesoEfetivoDaPlaca(pesoDaPlacaKg);
  const emPlacasNaLinha = !semCampoDePeso && (feita ? (edicao ? edicao.emPlacas : registroEmPlacas) : emPlacas);
  const pesoDaLinha = feita ? (edicao ? edicao.pesoKg : pesoDoRegistro) : pesoEfetivoDaPlaca(pesoDaPlacaKg);
  const placas = feita ? (valorExibido(placasAcompanhadas, registro.placas) ?? null) : (aberto?.placas ?? null);
  const sugestaoDePlacas = emPlacasNaLinha ? placasDaSugestao(calculada.sugestao, pesoDaLinha, sobeDaAnterior(calculada.serie) ? 'cima' : 'proximo') : null;
  const erroDasPlacasNaLinha = emPlacasNaLinha && placas != null ? erroDasPlacas(placas, pesoDaLinha) : null;
  // Editar abre os campos; marcar ou desmarcar fecha (a série desmarcada volta a ser a aberta, `marcar` chama `aoAbrir`).
  if (editando && !feita) setEdicao(null);
  // Carga extra (registro ou rascunho): em placas ela só vale com as placas da base.
  const extraGravado = lerCargaExtra(feita ? registro.cargaExtra : aberto?.cargaExtra);
  const extraAtual = emPlacasNaLinha && placas == null ? null : extraGravado;
  const podeExtra = !semCampoDePeso && !emPlacasNaLinha;
  const mostraExtra = podeTerCargaExtra({ modalidade, semCampoDePeso, montagemGravada: extraAtual != null });
  const comExtra = mostraExtra && extraAtual != null;
  const montagemAtual = lerMontagem(feita ? registro.montagem : aberto?.montagem);
  // Anilhas de um lado só não têm total: o ✓ não pode gravar com elas o peso sugerido, que é o dos dois.
  const umLadoSo = !!montagemAtual && temAnilhas(montagemAtual) && totalDaMontagem(montagemAtual) == null;
  // Montagem gravada fora dos pontos ("Suporte 1") ou com carga extra: a série segue como foi lançada, com o pedido em texto.
  const pontos = porPonto && !semCampoDePeso && !emPlacasNaLinha && !extraAtual && (!montagemAtual || cabeNosPontos(montagemAtual, porPonto.divisao)) ? porPonto : null;
  const pedido = pedidoParaOAluno(perfil, !!pontos);
  const s = calculada.serie;
  const numero = indice + 1;
  const daSerie = `da série ${numero}`;
  const textos = textosDaSerie(s, { tipoTrabalho, semCarga, metodologia, descansoPorSerie: descansoNaSerie, unidade });
  const selos = selosDaSerie(s, metodologia, preferencias);
  const meta = metaDaLinhaDaSerie(s);
  const pausa = s.tecnica?.pausaSegundos != null && s.tecnica.pausaSegundos > 0 ? s.tecnica.pausaSegundos : null;

  const erroDoLimite = emPlacasNaLinha ? erroDeLimite(null, reps) : erroDeLimite(carga, reps);
  const invalido = cargaInvalida || repsInvalidas || erroDasPlacasNaLinha !== null || erroDoLimite !== null;
  // Feeder e aquecimento marcam sem carga (reunião de 08/12): o ✓ não espera carga nem sugestão.
  const dispensaCarga = serieDePreparacao(papelDe(metodologia, s.tipo));
  // Em placas a regra do ✓ é a mesma, com as placas no lugar dos kg (`comPlacas` faz a conta ao gravar).
  const entrada: EntradaDaMarcacao = emPlacasNaLinha
    ? { feita, carga: placas, repeticoes: reps, sugestaoKg: sugestaoDePlacas, sugestaoReps: calculada.sugestaoReps, semCampoDePeso: false, dispensaCarga, invalido }
    : { feita, carga, repeticoes: reps, sugestaoKg: semCampoDePeso || umLadoSo ? null : calculada.sugestao, sugestaoReps: calculada.sugestaoReps, semCampoDePeso, dispensaCarga, invalido };
  const valores = valoresDaSerie(entrada);
  const pronta = checkHabilitado(entrada);
  const motivo = feita || pronta || invalido ? null : !semCampoDePeso && !dispensaCarga && valores.carga === null ? (emPlacasNaLinha ? 'digite as placas' : 'digite a carga') : 'digite as repetições';
  const cargaKg = emPlacasNaLinha ? comPlacas({ carga: placas, cargaExtra: extraAtual }, pesoDaLinha).carga : carga;
  // A soma mostra o que o ✓ grava, inclusive com a base ainda na sugestão.
  const somaKg = emPlacasNaLinha ? comPlacas({ carga: valores.carga, cargaExtra: extraAtual }, pesoDaLinha).carga : valores.carga;

  /** Série ainda não feita: o digitado vai para o rascunho; na desmarcada, partindo do que o registro tinha. */
  const rascunhar = (m: MudancaDoRascunho) => {
    if (!registro) return salvarRascunho(m);
    const base = rascunho ? {} : { carga, repeticoes: reps, placas, cargaExtra: extraGravado, montagem: montagemAtual };
    const depois = { carga, repeticoes: reps, placas, ...m };
    // Sem número novo (apagou tudo, ou só trocou o aparelho) ela continua desmarcada, com o registro em dia.
    const mudouNumero = 'carga' in m || 'repeticoes' in m || 'placas' in m || 'invalido' in m;
    const vazia = depois.carga == null && depois.repeticoes == null && depois.placas == null && !m.invalido;
    if (vazia || (!rascunho && !mudouNumero)) return aoRegistrar({ carga: vazia ? null : carga, repeticoes: vazia ? null : reps, ...(!vazia && emPlacasNaLinha && placas != null && { placas, pesoDaPlacaKg: pesoDaLinha }), ...(!vazia && extraAtual && { cargaExtra: extraAtual }), montagem: ('montagem' in m ? m.montagem : montagemAtual) ?? null, concluida: false });
    salvarRascunho({ ...base, ...m });
  };
  /** Texto que não é número: a série não se salva sozinha, porque o número guardado é o último válido. */
  const validar = (cargaRuim: boolean, repsRuins: boolean) => {
    setCargaInvalida(cargaRuim);
    setRepsInvalidas(repsRuins);
    const ruim = cargaRuim || repsRuins;
    if (!feita && ruim !== !!rascunho?.invalido) rascunhar({ invalido: ruim });
  };
  const mudar = (parcial: Omit<MudancaDoRascunho, 'etapas' | 'gravacao'>) => {
    if (edicao && !edicao.mudou) setEdicao({ ...edicao, mudou: true });
    if (!feita) return rascunhar(parcial);
    if (emPlacasNaLinha) {
      // Só as repetições passam por aqui em placas: vão junto as placas que valem (as fora da faixa ficam só na caixa).
      if ('repeticoes' in parcial) setPendenteDasReps(digitarPendente(repsAcompanhadas, parcial.repeticoes ?? null, registro.repeticoes));
      const placasQueValem = erroDasPlacasNaLinha ? (registro.placas ?? null) : placas;
      aoRegistrar(comPlacas({ carga: placasQueValem, repeticoes: reps, concluida: true, cargaExtra: extraAtual, ...(montagemAtual && { montagem: montagemAtual }), ...parcial }, pesoDaLinha));
      return;
    }
    if ('carga' in parcial) setPendenteDaCarga(digitarPendente(cargaAcompanhada, parcial.carga ?? null, registro.carga));
    if ('repeticoes' in parcial) setPendenteDasReps(digitarPendente(repsAcompanhadas, parcial.repeticoes ?? null, registro.repeticoes));
    // Vai o que a caixa mostra nos dois campos (o outro pode ter uma tecla ainda não gravada); a montagem fica, salvo se a carga mudou.
    aoRegistrar({ carga, repeticoes: reps, concluida: true, ...(extraAtual && { cargaExtra: 'carga' in parcial ? null : extraAtual }), ...(montagemAtual && { montagem: montagemAtual }), ...parcial });
  };
  const mudarPlacas = (v: number | null, cargaExtra: CargaExtra | null = null, montagem = montagemAtual) => {
    if (edicao && !edicao.mudou) setEdicao({ ...edicao, mudou: true });
    const gravar = comPlacas({ carga: v, repeticoes: reps, concluida: feita, cargaExtra, montagem }, pesoDaLinha);
    if (!feita) return rascunhar({ placas: v, carga: gravar.carga, cargaExtra: gravar.cargaExtra, montagem });
    setPendenteDasPlacas(digitarPendente(placasAcompanhadas, v, registro.placas));
    // Fora da faixa fica só na caixa, com o erro: gravar mandaria placas que não fecham com a carga.
    if (v != null && gravar.carga == null) return;
    aoRegistrar(gravar);
  };
  const marcar = () => {
    const gravar = marcarSerie(entrada);
    // O ✓ com a carga sugerida leva a divisão que a faixa mostra, na máquina que a série já tiver.
    const sugerida = pontos?.sugestao && valores.cargaEhSugestao && !(montagemAtual && temAnilhas(montagemAtual)) ? pontos.sugestao.montagem : null;
    const montagem = sugerida && montagemAtual ? { ...montagemAtual, esquerdo: sugerida.esquerdo, direito: sugerida.direito } : sugerida ?? montagemAtual;
    const comMontagem = gravar && { ...gravar, ...(extraAtual && { cargaExtra: extraAtual }), ...(montagem && { montagem }) };
    if (comMontagem) aoRegistrar(emPlacasNaLinha ? comPlacas(comMontagem, pesoDaLinha) : comMontagem);
    // Desmarcar devolve os campos: a série desmarcada vira a aberta, mesmo com o foco em outra.
    if (feita) aoAbrir();
  };
  const preencherUltimaVez = (v: NonNullable<typeof repetirUltimaVez>) => {
    setCargaInvalida(false);
    setRepsInvalidas(false);
    setVezDaCarga(vezDaCarga + 1);
    rascunhar({ invalido: false, repetido: true, carga: v.carga, repeticoes: v.repeticoes, placas: v.placas, cargaExtra: v.cargaExtra, montagem: v.montagem });
  };
  const editar = () => {
    if (!registro) return;
    const antes: DadosSerie = { carga: registro.carga, repeticoes: registro.repeticoes, placas: registro.placas ?? null, pesoDaPlacaKg: registro.pesoDaPlacaKg ?? null, cargaExtra: registro.cargaExtra ?? null, montagem: registro.montagem ?? null, concluida: true };
    setEdicao({ emPlacas: registroEmPlacas, pesoKg: pesoDoRegistro, antes, mudou: false });
    aoEditar(true);
  };
  const limparEdicao = () => {
    setEdicao(null);
    setCargaInvalida(false);
    setRepsInvalidas(false);
    setPendenteDaCarga(undefined);
    setPendenteDasReps(undefined);
    setPendenteDasPlacas(undefined);
  };
  const fecharEdicao = () => {
    limparEdicao();
    aoEditar(false);
  };
  // Outra série tomou o lugar de aberta (a tela já limpou a edição dela): o que foi digitado já está gravado, a edição só fecha.
  if (editando && !aberta) limparEdicao();
  // As gravações saem em ordem: a do "Cancelar" chega depois das teclas da edição.
  const cancelarEdicao = () => {
    if (edicao?.mudou) aoRegistrar(edicao.antes);
    fecharEdicao();
  };
  const podeSalvar = !invalido && (reps != null || cargaKg != null);

  const avisoDasReps = avisoDeRepeticoes(s, reps, metodologia, arredondamentoKg, unidade, { carga: cargaKg, ultima: ultimaDoExercicioAnterior ?? null, placasPesoKg: emPlacasNaLinha ? pesoDaLinha : null });
  const semCargaNaSerie = avisoDeSerieSemCarga({ feita, carga: cargaKg, semCampoDePeso, ehTrabalho: ehSerieDeTrabalho(s) || papelDe(metodologia, s.tipo) === 'TRABALHO' });
  // N15: a carga digitada só conta para as seguintes com a série salva; o aviso só aparece enquanto ela está só digitada.
  const avisoDoMarcar = !semCampoDePeso && !feita && rascunho?.carga != null && seriesSeguintesDependemDesta(seriesDoExercicio, indice);
  const resumida = feita && !editando;
  const fechada = !feita && !aberta;
  const textoDaCargaFeita = registroEmPlacas ? textoDoRegistro(registro, unidade, 'aluno') : extraAtual ? textoDaCargaExtra(extraAtual) : carga != null ? textoDaCarga(carga, unidade) : '—';
  const resumo = semCampoDePeso ? `${reps ?? '—'} reps` : reps === null && cargaKg !== null ? `${textoDaCargaFeita}, sem repetições` : `${textoDaCargaFeita} × ${reps ?? '—'}`;
  const textoDoErro = cargaInvalida || repsInvalidas ? textoDoNumeroInvalido(cargaInvalida, repsInvalidas) : (erroDasPlacasNaLinha ?? erroDoLimite);
  const situacao = online === undefined || textoDoErro ? null : textoDaSituacao({ registro, rascunho, pronta, salvaSemReps: !valores.repeticoesEhSugestao, online });
  const linhaDaSituacao = situacao ? <Texto variante="pequeno" cor={cores.textoSuave}>{situacao}</Texto> : null;
  const rapidas = resumida ? [] : repsRapidas(s);

  // Recolher descarta o texto da caixa: o erro de "só números" não pode sobrar para a próxima vez que a série abrir.
  if (fechada && (cargaInvalida || repsInvalidas)) {
    setCargaInvalida(false);
    setRepsInvalidas(false);
  }
  if (fechada) {
    // A prévia da linha fechada: a sugestão ("~80 kg", "~12 placas") e a meta; sem sugestão, só a meta.
    const sugestaoNaPrevia = semCampoDePeso ? null : emPlacasNaLinha ? (sugestaoDePlacas != null ? textoDasPlacas(sugestaoDePlacas) : null) : calculada.sugestao != null ? textoDaCarga(calculada.sugestao, unidade) : null;
    // O que o aluno já digitou nesta série (rascunho ou registro desmarcado) vale mais que a sugestão: fechar não pode parecer que apagou.
    const digitado = reps != null || (semCampoDePeso ? false : emPlacasNaLinha ? placas != null : carga != null);
    const textoDigitado = semCampoDePeso ? `${reps} reps` : `${emPlacasNaLinha ? (placas != null ? textoDoRegistro({ carga: cargaKg, placas, pesoDaPlacaKg: pesoDaLinha, cargaExtra: extraAtual }, unidade, 'aluno') : '—') : carga != null ? textoDaCarga(carga, unidade) : '—'} × ${reps ?? '—'}`;
    const previa = [digitado ? textoDigitado : sugestaoNaPrevia ? `~${sugestaoNaPrevia}` : null, meta || null].filter(Boolean).join(' · ');
    return (
      <CartaoDaSerie testID={`serie-${s.uid}`} corDoTipo={selos.tipo?.cor ?? null} feita={false} ativa={false} compacto>
        <LinhaFechadaDaSerie titulo={`Série ${numero}`} tipo={selos.tipo} previa={previa} aoAbrir={aoAbrir} />
        <ComecoDoRecado texto={textos.alvoExtra} aoAbrir={aoAbrir} />
        {linhaDaSituacao}
        {registro?.situacao === 'FALHOU' ? <Texto numerico variante="pequeno" cor={cores.perigo}>Não enviado: {registro.motivo}</Texto> : null}
      </CartaoDaSerie>
    );
  }

  // A série feita fecha numa linha só: os avisos (progressão e "sem kg") descem como faixas na base, para não sumirem com a linha fechada.
  const avisoNaBase = resumida && (avisoDasReps || semCargaNaSerie) ? (
    <>
      {semCargaNaSerie ? <FaixaDeProgressao texto={semCargaNaSerie} forma="rodape" Icone={TriangleAlert} /> : null}
      {avisoDasReps ? <FaixaDeProgressao texto={avisoDasReps} forma="rodape" /> : null}
    </>
  ) : null;
  const temRodape = editando || anterior != null || rapidas.length > 0 || (!feita && (!!repetir || !!nasProximas));

  return (
    <CartaoDaSerie testID={`serie-${s.uid}`} corDoTipo={selos.tipo?.cor ?? null} feita={feita} ativa={aberta} editando={editando} compacto={resumida} rodape={avisoNaBase}>
      {resumida ? (
        <>
          <View style={estilos.linhaFeita}>
            {/* O corpo da linha toca para editar; quem usa leitor de tela ou teclado tem o lápis com o nome, então o corpo fica fora. */}
            <Pressable accessible={false} tabIndex={-1} onPress={editar} style={estilos.corpoDaFeita}>
              <View style={estilos.cabecalhoEsq}>
                <CabecalhoDaSerie compacto numero={numero} tipo={selos.tipo} tecnica={selos.tecnica} recordes={recordes} registro={null} />
              </View>
              <Texto numerico style={estilos.resumo} cor={cores.texto} accessibilityLabel={`Série ${numero} feita: ${resumo}`}>{resumo}</Texto>
            </Pressable>
            <BotaoDaSerie compacto Icone={Pencil} rotuloAcessivel={`Editar série ${numero}`} aoTocar={editar} />
            <MarcarSerie compacto estado="FEITA" numero={numero} ultimaDoExercicio={ultimaDoExercicio} aoTocar={marcar} />
          </View>
          <ComecoDoRecado texto={textos.alvoExtra} aoAbrir={editar} />
        </>
      ) : (
        <>
          <AlvoDoFoco ref={alvoDoFoco} rotulo={editando ? `Editando a série ${numero}` : `Série ${numero} aberta`} />
          <View style={estilos.cabecalho}>
            <View style={estilos.cabecalhoEsq}>
              <CabecalhoDaSerie numero={numero} tipo={selos.tipo} tecnica={selos.tecnica} recordes={recordes} registro={null} editando={editando} />
            </View>
            {meta ? <Texto numerico style={estilos.meta} cor={cores.texto}>{meta}</Texto> : null}
          </View>
          <RecadoDoTreinador texto={textos.alvoExtra} />
          {textos.amrap ? <Texto numerico>AMRAP: faça o máximo de repetições que conseguir e anote quantas fez.</Texto> : null}
          {textos.tecnica ? (
            <View style={estilos.tecnica}>
              <Texto numerico style={estilos.tecnicaTexto}>{textos.tecnica}</Texto>
              {pausa !== null && aoIniciarPausa ? (
                <Botao rotulo={`Pausa de ${pausa} s`} rotuloAcessivel={`Iniciar pausa de ${pausa} segundos da série ${numero}`} tipo="secundario" Icone={Timer} aoTocar={() => aoIniciarPausa(pausa)} />
              ) : null}
            </View>
          ) : null}
          {pedido.map((t) => <Texto key={t} numerico variante="pequeno">{t}</Texto>)}
          <View style={estilos.linhaDosCampos} onLayout={(e) => setLinhaEstreita(e.nativeEvent.layout.width < LINHA_ESTREITA)}>
            {semCampoDePeso ? (
              <View style={estilos.semPeso}>
                <Texto>{cargaIlegivel ? 'Carga: atualize o app para ver' : 'Sem carga'}</Texto>
              </View>
            ) : comExtra ? (
              <View style={estilos.peso}><SomaDaCargaExtra de={daSerie} cargaKg={somaKg} /></View>
            ) : emPlacasNaLinha ? (
              <View style={estilos.peso}>
                <CampoDePlacas
                  key={vezDaCarga}
                  numero={numero}
                  valor={placas}
                  sugestao={sugestaoDePlacas}
                  aoMudar={(v) => mudarPlacas(v)}
                  aoValidade={(v) => validar(!v, repsInvalidas)}
                />
              </View>
            ) : (
              <View style={estilos.peso}>
                <CampoDeCarga
                  key={vezDaCarga}
                  rotulo={`Carga da série ${numero}`}
                  rotuloOculto
                  rotuloAcessivel={`Carga da série ${numero}`}
                  valorKg={carga}
                  aoMudarKg={(v) => mudar({ carga: v, placas: null })}
                  aoValidade={(v) => validar(!v, repsInvalidas)}
                  placeholder={valores.cargaEhSugestao ? numeroDaCarga(calculada.sugestao, unidade) : undefined}
                />
              </View>
            )}
            <View style={estilos.reps}>
              {/* O "reps" é o sufixo pequeno e suave da caixa, simétrico ao "kg"; o placeholder é só o número da sugestão ou o traço. */}
              <CampoNumericoGrande
                rotulo="Reps"
                rotuloOculto
                rotuloAcessivel={`Repetições da série ${numero}`}
                inteiro
                sufixo="reps"
                valor={reps}
                aoMudar={(v) => mudar({ repeticoes: v })}
                aoValidade={(v) => validar(cargaInvalida, !v)}
                placeholder={valores.repeticoesEhSugestao ? String(calculada.sugestaoReps) : '—'}
              />
            </View>
            {editando ? (
              <BotaoDaSerie Icone={Check} forte texto={linhaEstreita ? undefined : 'Salvar'} desabilitado={!podeSalvar} rotuloAcessivel={podeSalvar ? `Salvar série ${numero}` : `Salvar série ${numero}: ${invalido ? 'corrija o número' : 'digite o peso ou as repetições'}`} aoTocar={fecharEdicao} />
            ) : (
              <MarcarSerie estado={feita ? 'FEITA' : pronta ? 'PRONTA' : 'INCOMPLETA'} numero={numero} ultimaDoExercicio={ultimaDoExercicio} motivo={motivo} aoTocar={marcar} />
            )}
          </View>
          {textoDoErro ? <Texto variante="pequeno" cor={cores.perigo} accessibilityLiveRegion="polite">{textoDoErro}</Texto> : null}
          {podeExtra && !comExtra && !feita && !pontos ? <CargasQueDaParaMontar numero={numero} calculada={calculada} aoUsar={(kg) => mudar({ carga: kg, placas: null })} /> : null}
          {!semCampoDePeso && (cargaEAjustes.aparelho || mostraExtra) ? (
            <AparelhoDaSerie numero={numero} exercicio={exercicio} modalidade={modalidade} {...cargaEAjustes} montagem={montagemAtual} passoKg={arredondamentoKg} porPonto={pontos}
              carga={{
                podeExtra: mostraExtra, valor: valores.carga, digitada: valores.carga != null && !valores.cargaEhSugestao,
                pesoDaPlacaKg: emPlacasNaLinha ? pesoDaLinha : null, extra: extraAtual,
                fixaKg: !emPlacasNaLinha && s.carga?.modo === 'CARGA_FIXA' ? s.carga.valorKg ?? null : null,
              }}
              aoMudar={({ montagem, carga: nova }) => {
                if (!nova) return mudar({ montagem });
                validar(false, repsInvalidas);
                setVezDaCarga(vezDaCarga + 1);
                if (emPlacasNaLinha) mudarPlacas(nova.placas, nova.cargaExtra, montagem);
                else mudar({ montagem, carga: nova.carga, cargaExtra: nova.cargaExtra, placas: null });
              }} />
          ) : null}
          {avisoDoMarcar ? <Texto numerico>As séries seguintes usam este peso depois que esta série for salva.</Texto> : null}
          {semCargaNaSerie ? <Texto accessibilityLiveRegion="polite">{semCargaNaSerie}</Texto> : null}
          {avisoDasReps ? <FaixaDeProgressao texto={avisoDasReps} forma="caixa" /> : null}
          {temRodape ? (
            // Uma linha só na base: à esquerda o "Último" (ou o "Cancelar" da edição), à direita os chips e o "Repetir anterior".
            <View testID={`rodape-da-serie-${numero}`} style={[estilos.rodape, { borderTopColor: cores.divisor }]}>
              <View style={estilos.rodapeEsq}>
                {editando ? (
                  <Botao rotulo="Cancelar" rotuloAcessivel={`Cancelar edição da série ${numero}`} tipo="secundario" tamanho="pequeno" Icone={X} aoTocar={cancelarEdicao} />
                ) : anterior != null ? <LinhaDoUltimoRegistro texto={anterior} numero={numero} rotulo={guia ? 'Última vez' : undefined} /> : null}
              </View>
              <View style={estilos.rodapeDir}>
                {rapidas.length ? <RepsRapidas numeros={rapidas} numero={numero} selecionado={reps} aoEscolher={(n) => { validar(cargaInvalida, false); mudar({ repeticoes: n }); }} /> : null}
                {repetirUltimaVez && !feita ? (
                  <Botao rotulo="Repetir" rotuloAcessivel={`Repetir a última vez na série ${numero}, sem marcar`} tipo="fantasma" tamanho="pequeno" Icone={Repeat} aoTocar={() => preencherUltimaVez(repetirUltimaVez)} />
                ) : null}
                {nasProximas && !feita ? (
                  <Botao rotulo="Usar nas próximas" rotuloAcessivel={nasProximas.rotuloAcessivel} tipo="fantasma" tamanho="pequeno" Icone={CopyPlus} aoTocar={nasProximas.aplicar} />
                ) : null}
                {repetir && !feita ? (
                  <Botao rotulo={repetir.rotulo} rotuloAcessivel={`${repetir.rotulo} da série ${indice} e marcar a série ${numero} como feita`} tipo="fantasma" tamanho="pequeno" Icone={Repeat}
                    aoTocar={() => aoRegistrar({ carga: repetir.carga, repeticoes: repetir.repeticoes, placas: repetir.placas, pesoDaPlacaKg: repetir.pesoDaPlacaKg, ...(repetir.cargaExtra && { cargaExtra: repetir.cargaExtra }), ...(repetir.montagem && { montagem: repetir.montagem }), concluida: true })
} />

                ) : null}
              </View>
            </View>
          ) : null}
        </>
      )}
      {linhaDaSituacao}
      {registro?.situacao === 'FALHOU' ? <Texto numerico variante="pequeno" cor={cores.perigo}>Não enviado: {registro.motivo}</Texto> : null}
    </CartaoDaSerie>
  );
}

/** Abaixo desta largura (em px) a linha dos campos mostra só o ✓ do "Salvar" (320 px de tela). */
const LINHA_ESTREITA = 300;

const estilos = StyleSheet.create({
  // Eixo único: título à esquerda, a meta tabular à direita na mesma linha (quebra só quando não cabe).
  cabecalho: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1), rowGap: espaco(0.5) },
  cabecalhoEsq: { flexShrink: 1, minWidth: 0 },
  meta: { marginLeft: 'auto', fontFamily: fontes.semi, textAlign: 'right', flexShrink: 1 },
  linhaFeita: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  corpoDaFeita: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: espaco(1), rowGap: espaco(0.25) },
  resumo: { marginLeft: 'auto', fontFamily: fontes.negrito, fontSize: 16, lineHeight: 22, textAlign: 'right' },
  tecnica: { gap: espaco(1), alignItems: 'flex-start' },
  tecnicaTexto: { fontFamily: fontes.semi },
  linhaDosCampos: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  peso: { flex: 1, minWidth: 0 },
  semPeso: { flex: 1, minWidth: 0, minHeight: 52, justifyContent: 'center' },
  // Carga e reps dividem o espaço por igual (pedido de 02/12); o ✓ fica com os 52 px dele.
  reps: { flex: 1, minWidth: 0 },
  rodape: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: espaco(1), borderTopWidth: 1, paddingTop: espaco(1) },
  rodapeEsq: { flexShrink: 1, minWidth: 0 },
  rodapeDir: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', gap: espaco(1) },
});
