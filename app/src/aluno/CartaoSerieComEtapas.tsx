import { Pencil, RotateCcw, Timer } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import type { Configuracao, EtapaRegistrada, PerfilPrescrito } from '../api/tipos';
import { textoPausaComTimer } from '../dominio/agrupamento';
import { lerMontagem, totalDaMontagem } from '../dominio/aparelho';
import { modoComReferenciaExterna, sugestaoSobreReferencia, textoDaOrigem, type SerieCalculada } from '../dominio/cargas';
import { rotuloDescanso } from '../dominio/descanso';
import {
  aplicarAcao, avisoDoPesoPorPonto, baseDaProximaAcao, etapasDaSerie, faltaParaConcluir, feitoAteAgora, origemDaPausa, pausaDaAcao, proximaPendente, rotuloMasculino, sugestaoDaEtapa, textoDaCargaDaEtapa,
  seloDaSerieComEtapas, textoDaReferenciaCongelada, todasComSituacao, type AcaoNaEtapa, type EtapaPrevista, type UltimoLocalDeEtapas,
} from '../dominio/etapas';
import { textoDoNumeroInvalido } from '../dominio/avisoDaSerie';
import { podeTerCargaExtra } from '../dominio/cargaEmPlacas';
import { lerCargaExtra, textoDaCarga, textoDaCargaExtra, type CargaExtra } from '../dominio/unidadeDeCarga';
import { TEXTO_CARGA_ILEGIVEL } from '../dominio/modoDeCarga';
import { nomeDaSerieDeTrabalho } from '../dominio/metodologia';
import { aplicarEscolhaDoPainel, type EscolhaDoPainel } from '../dominio/painelDoCheck';
import { decidirCheckDaEtapa, dicaDaEtapa, gravacaoDasDigitadas, pesoDaEtapa, pesoDoCampo, primeiroCheckFeito } from '../dominio/pesoDasEtapas';
import { pedidoParaOAluno } from '../dominio/perfilDeResistencia';
import { cabeNosPontos, type PesoPorPonto, type SugestaoPorPonto } from '../dominio/pesoPorPonto';
import { erroDeLimite, textoDaSituacao } from '../dominio/preenchidas';
import type { EtapaDigitada, MudancaDoRascunho, ValoresDoRascunho } from '../dominio/rascunhoDaSerie';
import { estruturaDaSerie } from '../dominio/resumoDaSerie';
import { temEtapaEmPercentual } from '../dominio/validacaoDeSerie';
import { acompanharPendente, digitarPendente, valorExibido, type ValorPendente } from '../dominio/valorPendente';
import type { RegistroLocal } from '../offline/repositorioLocal';
import { useTema } from '../tema/TemaProvider';
import { useMarcadoAgora } from './useMarcadoAgora';
import { AparelhoDaSerie, type CargaEAjustesDoExercicio } from './AparelhoDaSerie';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { BotaoMarcar } from '../ui/BotaoMarcar';
import { useEmPrevia } from '../ui/emPrevia';
import { CampoNumericoGrande } from '../ui/Campos';
import { CampoDeCarga } from '../ui/CampoDeCarga';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { Texto } from '../ui/Texto';
import { BlocoDaCargaExtra, BotaoDaCargaExtra, SomaDaCargaExtra } from './CargaExtraDaSerie';
import { CartaoDaSerie } from './CartaoDaSerie';
import { AlvoDoFoco, useFocoAoAbrir } from './AlvoDoFoco';
import { LinhaFechadaDaSerie } from './LinhaFechadaDaSerie';
import type { DadosSerie } from './ExercicioAluno';
import { PainelDoCheck } from './PainelDoCheck';
import { CabecalhoDaSerie, DicaDoCampo, LinhaDoUltimoRegistro, MetaDaSerie, RotuloDeHoje } from './PartesDaSerie';
import { ComecoDoRecado, RecadoDoTreinador } from './RecadoDoTreinador';
import { selosDaSerie } from './serieDoAluno';

interface Props {
  calculada: SerieCalculada;
  numero: number;
  data: string;
  /** Sem campo de peso: exercício sem carga ou série de forma de carga desconhecida (`cargaIlegivel`). */
  semCarga: boolean;
  /** A forma de carga da série é mais nova que o app: mostra o texto "atualize o app" no lugar da carga. */
  cargaIlegivel?: boolean;
  /** O perfil de resistência pedido para esta série. */
  perfil?: PerfilPrescrito | null;
  /** O peso dividido entre os pontos da máquina, montado uma vez para todas as etapas; nulo = só o pedido em texto. */
  pontos?: (CargaEAjustesDoExercicio & { porPonto: PesoPorPonto; exercicio: string }) | null;
  metodologia?: Configuracao;
  /** Nome da série de trabalho da configuração ("WS") e as séries do exercício: só para a frase de onde saiu a carga. */
  tipoTrabalho?: string;
  /** Sem base do dia gravada a conta parte da última carga: a origem diz "da última vez", não "da base do dia". */
  baseDaUltimaVez?: boolean;
  /** Passo do arredondamento (sugestão sobre a referência congelada). */
  arredondamentoKg: number;
  /** O descanso da série vale (falso no grupo cujo descanso é depois da volta). */
  descansoNaSerie: boolean;
  registro: RegistroLocal | undefined;
  /** O digitado das etapas ainda sem o ✓ delas, guardado no aparelho a cada tecla (28/12). */
  rascunho: ValoresDoRascunho | null;
  salvarRascunho: (mudanca: MudancaDoRascunho | null) => void;
  /** Há internet? (a situação da série); ausente (prévia) = sem a linha. */
  online?: boolean;
  /** Versão do plano, série e data (`versaoId|serieUid|data`): com a posição da etapa, a identidade da pausa dela. */
  execucao: string;
  aoRegistrar: (d: DadosSerie) => void;
  aoIniciarPausa?: (segundos: number, rotulo?: string, opcoes?: { origem?: string; automatica?: boolean }) => void;
  /** Encerra o cronômetro que nasceu da etapa desfeita; o de outra origem segue. */
  aoCancelarPausa?: (origem: string) => void;
  /** O que foi feito nesta série da última vez ("40 kg × 4+4+2" ou "—"); nulo = sem a linha (Engajamento 0.3). */
  anterior?: string | null;
  /** Modalidade do exercício: a carga extra de cada etapa só em máquina, como na série simples. */
  modalidade: string | null | undefined;
  /** As etapas da série anterior de hoje ou desta série da última vez: a montagem para repetir com um toque. */
  etapasAnteriores?: readonly EtapaRegistrada[] | null;
  /** A série aberta da sanfona (a primeira não feita ou a que o aluno tocou): borda na cor de ação por cima da cor do tipo (`CartaoDaSerie`, 25/11). */
  ativa?: boolean;
  /** Com ele, a série pendente fora de foco vira a linha fechada da sanfona; o toque nela passa o foco para esta série. */
  aoAbrir?: () => void;
}

/**
 * Série com etapas (Cluster, Rest-pause) como UM cartão (Frente G, D12): a série continua uma só, com os blocos (ou a etapa
 * inicial e os rest-pauses, que o aluno lê assim desde a reunião de 08/12, não "retomada") dentro dela, a pausa entre eles, o bloco da vez marcado com "agora" e, no rodapé, "Feito até
 * agora: X de Y reps" e "Concluir série" (docs/series-etapas.md). Cada etapa tem a meta, o peso, as repetições e o ✓; "Não
 * fiz" marca a etapa como não realizada. Toda mudança grava no aparelho na hora (execução parcial salva), com o total e a
 * carga calculados como no servidor; o descanso da série só começa em "Concluir série"; a pausa entre etapas começa a cada
 * marcação de uma etapa que não é a última e acaba ao desfazer essa etapa (só a pausa dela). Editar, recarregar ou
 * sincronizar não a reinicia. O digitado sem o ✓ da etapa fica no rascunho e vira etapa feita ao trocar de série ou sair
 * ("digitou, salvou", `dominio/pesoDasEtapas.gravacaoDasDigitadas`), sem iniciar a pausa. O peso de cada etapa nasce vazio com a sugestão ao lado (D17, `dominio/pesoDasEtapas`). Em máquina,
 * cada etapa pode levar a própria carga extra (`CargaExtraDaSerie`), e a seguinte repete a montagem da anterior. Na máquina de três
 * pontos (`pontos`) o peso de cada ponto é montado uma vez, em cima das etapas, e cada etapa sem carga própria nasce com o total
 * (`dominio/pesoDasEtapas.pesoDaEtapa`); aí não há carga extra por etapa.
 */
export function CartaoSerieComEtapas(p: Props) {
  const { cores, preferencias } = useTema();
  const unidade = useUnidadeDeCarga();
  const emPrevia = useEmPrevia();
  const alvoDoFoco = useFocoAoAbrir(!!p.ativa);
  // O último registro montado aqui (com a execução dele): a prop pode atrasar o salvamento e a próxima etapa nasceria do dado velho.
  const ultimoLocal = useRef<UltimoLocalDeEtapas | null>(null);
  // O registro que o digitado forma: o salvamento automático grava este, sem passar por `agir`.
  const ultimaDigitada = useRef<UltimoLocalDeEtapas | null>(null);
  // A prop alcançou o local (ou o digitado salvo por cima dele): ela manda de novo, senão a próxima etapa apagaria a salva.
  useEffect(() => {
    const alcancou = (u: UltimoLocalDeEtapas | null) => !!u && baseDaProximaAcao(p.registro, u, p.execucao).alcancou;
    if (alcancou(ultimoLocal.current) || alcancou(ultimaDigitada.current)) ultimoLocal.current = null;
  }, [p.registro, p.execucao]);
  const s = p.calculada.serie;
  const previstas = etapasDaSerie(s) ?? [];
  const quantas = previstas.length;
  const registro = p.registro;
  const etapas = registro?.etapas ?? [];
  const feita = !!registro?.concluida;
  // Feita fica neutra; o verde só na série concluída agora, com a tela aberta (guia de 11/11).
  const agora = useMarcadoAgora(feita);
  const cluster = s.tecnica?.tipo === 'CLUSTER';
  const pausa = s.tecnica?.pausaSegundos != null && s.tecnica.pausaSegundos > 0 ? s.tecnica.pausaSegundos : null;
  const temPausa = !!s.tecnica && (s.tecnica.pausaSegundos != null || s.tecnica.pausaRespiracoes != null);
  const rotuloDaPausa = cluster ? 'Pausa entre os blocos' : 'Pausa antes do rest-pause';
  // Sugestão de cada etapa sobre a referência congelada na primeira etapa (ou a de agora, antes dela). A da série segue a
  // congelada só nos modos que partem dela.
  const referencia = registro?.referenciaCarga ?? p.calculada.referencia?.valor ?? null;
  const sugestaoDaSerie = p.semCarga ? null
    : registro?.referenciaCarga != null && modoComReferenciaExterna(s) ? sugestaoSobreReferencia(s, referencia, p.arredondamentoKg) : p.calculada.sugestao;
  const sugestaoDe = (prevista: EtapaPrevista) => (p.semCarga ? null : sugestaoDaEtapa(prevista, sugestaoDaSerie, referencia, p.arredondamentoKg));
  const ws = nomeDaSerieDeTrabalho(p.metodologia);
  const comPercentual = temEtapaEmPercentual(s.tecnica);
  const atual = proximaPendente(etapas, quantas);
  const selos = selosDaSerie(s, p.metodologia, preferencias);
  // Com etapa em %, a referência aparece antes da primeira etapa também (a de agora), para o aluno saber a base da conta.
  const referenciaCongelada = registro?.referenciaCarga != null
    ? textoDaReferenciaCongelada(registro.referenciaCarga, registro.referenciaOrigem, unidade)
    : comPercentual ? textoDaReferenciaCongelada(p.calculada.referencia?.valor, p.calculada.referencia?.origem, unidade) : null;
  const semDetalhe = !!registro && !registro.etapas && (registro.repeticoes != null || registro.carga != null || registro.concluida);
  // De onde saiu a carga sugerida (A9), ao lado da sugestão da etapa da vez. Com a referência já congelada na primeira
  // etapa, a linha dela já diz a origem.
  const origem = p.semCarga || registro?.referenciaCarga != null ? null : textoDaOrigem(p.calculada, { tipoTrabalho: p.tipoTrabalho, metodologia: p.metodologia, baseDaUltimaVez: p.baseDaUltimaVez });
  const falta = feita ? null : faltaParaConcluir(etapas, previstas);
  const nomeDoGrupo = cluster ? `Blocos do Cluster, série ${p.numero}` : `Etapas do Rest-pause, série ${p.numero}`;

  const digitadas = p.rascunho?.etapas ?? [];
  const montagem = lerMontagem(registro?.montagem);
  const montado = montagem ? totalDaMontagem(montagem) : null;
  // Etapa com carga extra e montagem fora dos pontos do treinador seguem como foram lançadas, com o pedido em texto.
  const comExtra = etapas.some((e) => e.cargaExtra) || digitadas.some((d) => d.cargaExtra);
  const pontos = p.pontos && !p.semCarga && !comExtra && (!montagem || cabeNosPontos(montagem, p.pontos.porPonto.divisao)) ? p.pontos : null;
  const seguemASerie = previstas.filter((x) => !x.carga).map((x) => x.posicao);
  const pesoFeito = montado ?? etapas.filter((e) => e.situacao === 'FEITA' && seguemASerie.includes(e.posicao) && e.carga != null).at(-1)?.carga ?? null;
  const aviso = pontos && avisoDoPesoPorPonto(montagem, [
    ...etapas.filter((e) => e.situacao === 'FEITA').map((e) => e.carga),
    ...digitadas.filter((d) => !etapas.some((e) => e.posicao === d.posicao)).map((d) => d.carga),
  ], cluster, unidade);
  /** Guarda o digitado com o registro que ele forma por cima de `base` (o de agora ou o que esta ação acabou de montar). */
  const guardar = (etapasDigitadas: EtapaDigitada[], base: Parameters<typeof gravacaoDasDigitadas>[0]['registro']) => {
    const gravacao = gravacaoDasDigitadas({ registro: base, digitadas: etapasDigitadas, previstas, semCarga: p.semCarga, referencia: p.calculada.referencia });
    ultimaDigitada.current = gravacao && { execucao: p.execucao, gravacao };
    p.salvarRascunho(etapasDigitadas.length ? { etapas: etapasDigitadas, gravacao } : null);
  };
  const digitar = (posicao: number, mudanca: Partial<EtapaDigitada>) => {
    const etapa: EtapaDigitada = { repeticoes: null, ...digitadas.find((d) => d.posicao === posicao), ...mudanca, posicao, desfeita: undefined };
    const vazia = etapa.repeticoes === null && etapa.carga === undefined && !etapa.invalido;
    guardar([...digitadas.filter((d) => d.posicao !== posicao), ...(vazia ? [] : [etapa])], baseDaProximaAcao(registro, ultimoLocal.current, p.execucao).base);
  };
  const agir = (acao: AcaoNaEtapa) => {
    const { base, alcancou } = baseDaProximaAcao(registro, ultimoLocal.current, p.execucao);
    if (alcancou) ultimoLocal.current = null;
    ultimaDigitada.current = null;
    const gravacao = aplicarAcao(base, acao, quantas, p.calculada.referencia);
    if (!gravacao) return;
    ultimoLocal.current = { execucao: p.execucao, gravacao };
    const pausaDeAgora = pausaDaAcao(base, acao, quantas);
    p.aoRegistrar({
      carga: gravacao.carga,
      repeticoes: gravacao.repeticoes,
      concluida: gravacao.concluida,
      etapas: gravacao.etapas,
      referenciaCarga: gravacao.referenciaCarga,
      referenciaOrigem: gravacao.referenciaOrigem,
      montagem: gravacao.montagem,
    });
    // Gravar a série apaga o rascunho dela: o digitado das outras etapas volta, por cima do registro novo.
    const resto = digitadas.filter((d) => !('posicao' in acao) || d.posicao !== acao.posicao);
    const desfeita = acao.tipo === 'DESFAZER' ? base?.etapas?.find((x) => x.posicao === acao.posicao && x.situacao === 'FEITA') : undefined;
    if (desfeita) resto.push({ posicao: desfeita.posicao, repeticoes: desfeita.repeticoes, carga: desfeita.carga, cargaExtra: desfeita.cargaExtra ?? null, desfeita: true });
    if (resto.length) guardar(resto, gravacao);
    if (!pausaDeAgora) return;
    if ('iniciar' in pausaDeAgora) {
      if (pausa !== null) p.aoIniciarPausa?.(pausa, rotuloDaPausa, { origem: origemDaPausa(p.execucao, pausaDeAgora.iniciar), automatica: true });
    } else {
      p.aoCancelarPausa?.(origemDaPausa(p.execucao, pausaDeAgora.cancelar));
    }
  };

  const situacao = p.online === undefined ? null : textoDaSituacao({ registro, rascunho: p.rascunho, pronta: false, salvaSemReps: false, online: p.online });
  const linhaDaSituacao = situacao ? <Texto variante="pequeno" cor={cores.textoSuave}>{situacao}</Texto> : null;

  // Etapa parcial recolhida: o andamento ("1 de 2 etapas feitas") vem antes da estrutura, para não parecer que nada foi feito.
  const feitasAteAgora = etapas.filter((e) => e.situacao === 'FEITA').length;
  const previaDaFechada = [feitasAteAgora > 0 ? `${feitasAteAgora} de ${quantas} ${cluster ? (quantas === 1 ? 'bloco feito' : 'blocos feitos') : (quantas === 1 ? 'etapa feita' : 'etapas feitas')}` : null, estruturaDaSerie(s, p.metodologia)].filter(Boolean).join(' · ');
  if (!feita && !p.ativa && p.aoAbrir) {
    return (
      <CartaoDaSerie testID={`serie-${s.uid}`} corDoTipo={selos.tipo?.cor ?? null} feita={false} ativa={false} compacto>
        <LinhaFechadaDaSerie titulo={`Série ${p.numero}`} tipo={selos.tipo} previa={previaDaFechada} aoAbrir={p.aoAbrir} />
        <ComecoDoRecado texto={s.alvoExtra} aoAbrir={p.aoAbrir} />
        {linhaDaSituacao}
      </CartaoDaSerie>
    );
  }

  return (
    <CartaoDaSerie testID={`serie-${s.uid}`} corDoTipo={selos.tipo?.cor ?? null} feita={feita} ativa={!!p.ativa}>
      <AlvoDoFoco ref={alvoDoFoco} rotulo={`Série ${p.numero} aberta`} />
      <CabecalhoDaSerie numero={p.numero} tipo={selos.tipo} tecnica={selos.tecnica} registro={seloDaSerieComEtapas(feita, etapas, quantas)} agora={agora} />
      <MetaDaSerie texto={estruturaDaSerie(s, p.metodologia)} />
      {pedidoParaOAluno(p.perfil, !!pontos).map((t) => <Texto key={t} numerico>{t}</Texto>)}
      <RecadoDoTreinador texto={s.alvoExtra} />
      {p.cargaIlegivel ? <Texto numerico>{TEXTO_CARGA_ILEGIVEL}</Texto> : null}
      {p.anterior != null ? <LinhaDoUltimoRegistro texto={p.anterior} numero={p.numero} /> : null}
      {!p.semCarga && referenciaCongelada ? <Texto numerico>{referenciaCongelada}</Texto> : null}
      {semDetalhe ? <Texto numerico variante="pequeno">Registro sem detalhe por {cluster ? 'bloco' : 'etapa'}: {registro!.repeticoes ?? '—'} reps{registro!.carga != null ? ` · ${textoDaCarga(registro!.carga, unidade)}` : ''}.</Texto> : null}
      <RotuloDeHoje />
      {pontos ? (
        <AparelhoDaSerie numero={p.numero} exercicio={pontos.exercicio} modalidade={p.modalidade} tipo={pontos.tipo} anterior={pontos.anterior} aparelho={pontos.aparelho}
          montagem={montagem} passoKg={p.arredondamentoKg} porPonto={pontos.porPonto}
          carga={{
            podeExtra: false, valor: pesoFeito ?? sugestaoDaSerie, digitada: pesoFeito != null, pesoDaPlacaKg: null, extra: null,
            fixaKg: s.carga?.modo === 'CARGA_FIXA' ? s.carga.valorKg ?? null : null,
          }}
          aoMudar={(m) => agir({ tipo: 'MONTAR', montagem: m.montagem, seguemASerie })} />
      ) : null}
      {aviso ? <Texto numerico variante="pequeno">{aviso}</Texto> : null}

      <View role="group" aria-label={nomeDoGrupo} style={[estilos.etapas, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
        {previstas.map((prevista, i) => {
          const anteriorFeita = i > 0 && etapas.some((e) => e.posicao === previstas[i - 1].posicao && e.situacao === 'FEITA');
          const daVez = atual === prevista.posicao && !feita;
          const cargaPrevista = p.semCarga ? null : textoDaCargaDaEtapa(prevista.carga, ws);
          const daSerie = pesoDaEtapa(prevista.posicao, previstas, etapas, montagem);
          const sugerida = !prevista.carga ? pontos?.porPonto.sugestao : null;
          return (
            <View key={prevista.posicao}>
              {i > 0 && temPausa ? (
                <View style={[estilos.pausa, { borderTopColor: cores.bordaCampo }]}>
                  <Timer size={14} color={cores.textoSuave} />
                  <Texto numerico style={estilos.textoDaPausa}>{`${rotuloDaPausa}: ${textoPausaComTimer(s.tecnica!)}.`}</Texto>
                  {pausa !== null && p.aoIniciarPausa && anteriorFeita ? (
                    <Botao rotulo="Pausa" rotuloAcessivel={`Iniciar a pausa depois de ${previstas[i - 1].rotulo.toLowerCase()} da série ${p.numero}`} tipo="fantasma" Icone={Timer}
                      aoTocar={() => p.aoIniciarPausa!(pausa, rotuloDaPausa, { origem: origemDaPausa(p.execucao, previstas[i - 1].posicao) })} />
                  ) : null}
                </View>
              ) : null}
              <LinhaDaEtapa prevista={prevista} numeroDaSerie={p.numero} registrada={etapas.find((e) => e.posicao === prevista.posicao)}
                digitada={digitadas.find((d) => d.posicao === prevista.posicao)} aoDigitar={(m) => digitar(prevista.posicao, m)}
                atual={daVez} comDivisao={i > 0 && !temPausa} sugestao={sugestaoDe(prevista)} semCarga={p.semCarga} agir={agir}
                cargaPrevista={cargaPrevista}
                // A sugestão fica na etapa da vez (com a origem) e nas de carga própria, que têm outra conta (D17).
                mostrarDica={daVez || cargaPrevista !== null}
                origem={daVez && !cargaPrevista ? origem : null}
                pesoDaSerie={daSerie.carga}
                extraDaSerie={daSerie.cargaExtra}
                // "Sim" na sugestão que é a soma dos pontos leva a divisão junto, na máquina e nos ajustes que a série já tiver.
                divisao={sugerida && { ...sugerida, montagem: { ...sugerida.montagem, ...montagem, esquerdo: sugerida.montagem.esquerdo, direito: sugerida.montagem.direito } }}
                extraAnterior={lerCargaExtra(p.etapasAnteriores?.find((e) => e.posicao === prevista.posicao)?.cargaExtra)}
                modalidade={pontos ? null : p.modalidade} passoKg={p.arredondamentoKg} serieConcluida={feita}
                painelJaUsado={primeiroCheckFeito(prevista.posicao, previstas, etapas)} />
            </View>
          );
        })}
      </View>

      <View style={estilos.rodape}>
        <Texto numerico style={estilos.feito} cor={cores.texto}>{feitoAteAgora(etapas, previstas, cluster ? 'blocos' : 'etapas', feita)}</Texto>
        {feita ? (
          <Botao rotulo="Reabrir" rotuloAcessivel={`Reabrir a série ${p.numero}`} tipo="fantasma" Icone={RotateCcw} desabilitado={emPrevia} aoTocar={() => agir({ tipo: 'REABRIR' })} />
        ) : (
          <Botao rotulo="Concluir série" rotuloAcessivel={`Concluir a série ${p.numero}`} tipo={todasComSituacao(etapas, quantas) ? 'primario' : 'secundario'}
            // O motivo ("Falta o bloco 3 para concluir.") aparece embaixo do botão desabilitado.
            desabilitado={emPrevia || !todasComSituacao(etapas, quantas)} motivo={falta ?? `Marque cada ${cluster ? 'bloco' : 'etapa'} como feito ou não feito.`}
            aoTocar={() => agir({ tipo: 'CONCLUIR' })} />
        )}
      </View>
      {feita ? <Texto variante="pequeno" cor={agora ? cores.sucesso : cores.textoSuave}>Série concluída.</Texto> : null}
      {p.descansoNaSerie && s.descansoSegundos != null && s.descansoSegundos > 0 ? <Texto>Descanso depois da série: {rotuloDescanso(s.descansoSegundos)}</Texto> : null}
      {linhaDaSituacao}
      {registro?.situacao === 'FALHOU' ? <Texto numerico variante="pequeno" cor={cores.perigo}>Não enviado: {registro.motivo}</Texto> : null}
    </CartaoDaSerie>
  );
}

function LinhaDaEtapa({ prevista, numeroDaSerie, registrada, digitada, aoDigitar, atual, comDivisao, sugestao, cargaPrevista, semCarga, agir, mostrarDica, origem, pesoDaSerie, extraDaSerie, extraAnterior, modalidade, passoKg, serieConcluida, painelJaUsado, divisao }: {
  prevista: EtapaPrevista;
  numeroDaSerie: number;
  registrada: EtapaRegistrada | undefined;
  /** O digitado antes do ✓ desta etapa e a gravação dele. */
  digitada: EtapaDigitada | undefined;
  aoDigitar: (mudanca: Partial<EtapaDigitada>) => void;
  /** A próxima etapa a fazer: fundo da superfície, barra à esquerda e "agora". */
  atual: boolean;
  /** Linha fina em cima (entre duas etapas sem a linha da pausa no meio). */
  comDivisao: boolean;
  sugestao: number | null;
  /** "90% da WS" quando a etapa tem carga própria; `null` = a carga da série. */
  cargaPrevista: string | null;
  semCarga: boolean;
  agir: (acao: AcaoNaEtapa) => void;
  /** Mostra a dica "Sugestão: X kg" enquanto o campo de peso está vazio. */
  mostrarDica: boolean;
  /** De onde saiu a sugestão (embaixo da dica). */
  origem: string | null;
  /** O peso que o aluno já deu a esta carga da série (`dominio/pesoDasEtapas`): preenche o campo ainda não mexido. */
  pesoDaSerie: number | null;
  /** A composição desse peso (`extraJaDado`), que a etapa ainda não mexida repete. */
  extraDaSerie: CargaExtra | null;
  extraAnterior: CargaExtra | null;
  /** Passo do − e do + da carga extra (o arredondamento da metodologia). */
  passoKg: number;
  modalidade: string | null | undefined;
  /** Série concluída: "Reabrir" antes de pôr carga extra numa etapa feita sem ela. */
  serieConcluida: boolean;
  /** O painel "Fez com X kg?" já teve a vez dele nesta série (D17: uma vez por série; `primeiroCheckFeito`). */
  painelJaUsado: boolean;
  /** A divisão por ponto sugerida para a série, se esta etapa segue a carga dela. */
  divisao: SugestaoPorPonto | null | undefined;
}) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  const emPrevia = useEmPrevia();
  // Antes de marcar: as repetições começam vazias (a meta não vira realizado) e o peso também (D17): a sugestão é só dica.
  // `undefined` = o aluno ainda não mexeu no campo de peso (vale o peso já dado na série); `null` = apagou de propósito.
  const repsDigitadas = digitada?.repeticoes ?? null;
  const cargaDigitada = digitada?.carga;
  // Anda junto com `cargaDigitada`: a composição do que foi digitado (nula = carga simples).
  const extraDigitado = digitada?.cargaExtra ?? null;
  const [extraAberto, setExtraAberto] = useState(false);
  const [repsInvalidas, setRepsInvalidas] = useState(false);
  const [cargaInvalida, setCargaInvalida] = useState(false);
  // Painel do ✓ (D17): aberto com a sugestão que ele pergunta; fecha ao escolher, ao digitar o peso ou com a etapa feita.
  const [painel, setPainel] = useState<number | null>(null);
  const campoDoPeso = useRef<TextInput>(null);
  const feita = registrada?.situacao === 'FEITA';
  const naoRealizada = registrada?.situacao === 'NAO_REALIZADA';
  const agora = useMarcadoAgora(feita);
  if ((feita || naoRealizada) && painel !== null) setPainel(null);
  // Etapa já feita: a edição só volta gravada depois (B1, 30/10); a caixa mostra o digitado até lá (`dominio/valorPendente`).
  const [pendenteDasReps, setPendenteDasReps] = useState<ValorPendente<number | null | undefined> | undefined>(undefined);
  const [pendenteDaCarga, setPendenteDaCarga] = useState<ValorPendente<number | null | undefined> | undefined>(undefined);
  const repsGravadas = feita ? registrada!.repeticoes : undefined;
  const cargaGravada = feita ? registrada!.carga : undefined;
  const repsAcompanhadas = acompanharPendente(pendenteDasReps, repsGravadas);
  const cargaAcompanhada = acompanharPendente(pendenteDaCarga, cargaGravada);
  if (repsAcompanhadas !== pendenteDasReps) setPendenteDasReps(repsAcompanhadas);
  if (cargaAcompanhada !== pendenteDaCarga) setPendenteDaCarga(cargaAcompanhada);
  const reps = feita ? (valorExibido(repsAcompanhadas, repsGravadas) ?? null) : repsDigitadas;
  const carga = semCarga ? null : feita ? (valorExibido(cargaAcompanhada, cargaGravada) ?? null) : pesoDoCampo(cargaDigitada, pesoDaSerie);
  // Acima do que o servidor aceita: o ✓ trava, como na série simples.
  const erroDoLimite = registrada ? null : erroDeLimite(carga, reps);
  const invalido = repsInvalidas || cargaInvalida || erroDoLimite !== null;
  const extra = semCarga ? null : feita ? lerCargaExtra(registrada!.cargaExtra) : cargaDigitada === undefined ? extraDaSerie : extraDigitado;
  const podeExtra = !naoRealizada && podeTerCargaExtra({ modalidade, semCampoDePeso: semCarga, montagemGravada: extra !== null });
  // O painel pergunta pelo peso vazio: se o campo ganhou um peso por outro caminho (outra etapa marcada preencheu as
  // vazias), a pergunta já não vale.
  if (painel !== null && carga !== null) setPainel(null);
  const editar = (parcial: { repeticoes?: number | null; carga?: number | null; cargaExtra?: CargaExtra | null }) => {
    if ('repeticoes' in parcial) setPendenteDasReps(digitarPendente(repsAcompanhadas, parcial.repeticoes ?? null, repsGravadas));
    if ('carga' in parcial) setPendenteDaCarga(digitarPendente(cargaAcompanhada, parcial.carga ?? null, cargaGravada));
    // Vão os dois valores que a caixa mostra: o outro campo pode ter uma tecla ainda não gravada.
    agir({ tipo: 'EDITAR', posicao, repeticoes: reps, ...(semCarga ? {} : { carga }), ...parcial });
  };
  const digitarCarga = (v: number | null, composicao: CargaExtra | null = null) => {
    setPainel(null);
    if (feita) return editar({ carga: v, cargaExtra: composicao });
    // A validade vai junto: `aoValidade` e `aoMudar` saem no mesmo evento, e esta mudança parte do digitado de antes dele.
    aoDigitar({ carga: v, cargaExtra: composicao, invalido: repsInvalidas });
  };
  const validar = (cargaRuim: boolean, repsRuins: boolean) => {
    setCargaInvalida(cargaRuim);
    setRepsInvalidas(repsRuins);
    if (!feita && (cargaRuim || repsRuins) !== !!digitada?.invalido) aoDigitar({ invalido: cargaRuim || repsRuins });
  };
  const nome = `${prevista.rotulo.toLowerCase()} da série ${numeroDaSerie}`;
  // "Bloco 1 feito", "Etapa inicial feita", "Rest-pause feito".
  const masculino = rotuloMasculino(prevista.rotulo);
  const feito = masculino ? 'feito' : 'feita';
  const daEtapa = `d${masculino ? 'o' : 'a'} ${nome}`;
  const posicao = prevista.posicao;
  const situacao = feita ? ` · ${feito}` : naoRealizada ? ` · não ${feito}` : atual ? ' · agora' : '';
  const dica = !feita && !naoRealizada && mostrarDica ? dicaDaEtapa({ campoVazio: carga === null, sugestaoKg: sugestao, cargaPropria: cargaPrevista !== null, semCampoDePeso: semCarga, unidade }) : null;

  // ✓: no primeiro da série com o peso vazio e com sugestão, abre o painel na tela; senão marca com o que está nos campos.
  const marcar = () => {
    setExtraAberto(false);
    if (feita) {
      agir({ tipo: 'DESFAZER', posicao });
      return;
    }
    const decisao = decidirCheckDaEtapa({ carga, repeticoes: reps, sugestaoKg: sugestao, semCampoDePeso: semCarga, primeiroCheckFeito: painelJaUsado });
    if (decisao.acao === 'PAINEL') {
      setPainel(decisao.sugestaoKg);
      return;
    }
    setPainel(null);
    agir({ tipo: 'FEITA', posicao, repeticoes: decisao.repeticoes, carga: decisao.carga, cargaExtra: extra });
  };
  const abrePainel = !feita && !semCarga && carga === null && sugestao !== null && !painelJaUsado;
  const escolher = (escolha: EscolhaDoPainel) => {
    if (painel === null) return;
    const r = aplicarEscolhaDoPainel(escolha, painel, reps);
    setPainel(null);
    if (r.gravar) agir({ tipo: 'FEITA', posicao, repeticoes: r.gravar.repeticoes, carga: r.gravar.carga, ...(divisao && r.gravar.carga === divisao.totalKg && { montagem: divisao.montagem }) });
    else campoDoPeso.current?.focus();
  };

  return (
    <View style={[
      estilos.etapa,
      comDivisao ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null,
      atual ? { backgroundColor: cores.superficie, borderLeftWidth: 3, borderLeftColor: cores.texto, paddingLeft: espaco(1.5) - 3 } : null,
    ]}>
      <View style={estilos.linhaDaEtapa}>
        <View style={estilos.nomeDaEtapa}>
          <Texto style={estilos.rotuloEtapa}>{prevista.rotulo}</Texto>
          <Texto numerico>{`Meta ${prevista.meta}${cargaPrevista ? ` · ${cargaPrevista}` : ''}${situacao}`}</Texto>
        </View>
        {naoRealizada ? (
          <Botao rotulo="Desfazer" rotuloAcessivel={`Desfazer: ${nome} não ${feito}`} tipo="fantasma" desabilitado={emPrevia} aoTocar={() => agir({ tipo: 'DESFAZER', posicao })} />
        ) : (
          <View style={estilos.campos}>
            {semCarga ? null : extraAberto || extra ? (
              <View style={estilos.soma}><SomaDaCargaExtra de={daEtapa} cargaKg={carga} /></View>
            ) : (
              <CampoDeCarga ref={campoDoPeso} rotulo="Peso" rotuloOculto rotuloAcessivel={`Peso, ${nome}`} valorKg={carga}
                aoMudarKg={(v) => digitarCarga(v)}
                aoValidade={(ok) => validar(!ok, repsInvalidas)} />
            )}
            <CampoNumericoGrande rotulo="Reps" rotuloOculto rotuloAcessivel={`Repetições feitas, ${nome}`} sufixo="reps" inteiro valor={reps}
              aoMudar={(v) => { if (feita) editar({ repeticoes: v }); else aoDigitar({ repeticoes: v, invalido: cargaInvalida }); }}
              aoValidade={(ok) => validar(cargaInvalida, !ok)} />
            <BotaoMarcar feito={feita} agora={agora} desabilitado={invalido} semVibrar={abrePainel}
              rotulo={invalido ? `${prevista.rotulo} ${feito}: corrija o número antes de marcar` : `${prevista.rotulo} ${feito}, série ${numeroDaSerie}`}
              aoTocar={marcar} />
          </View>
        )}
      </View>
      {invalido ? <Texto variante="pequeno" cor={cores.perigo} accessibilityLiveRegion="polite">{textoDoNumeroInvalido(cargaInvalida, repsInvalidas) ?? erroDoLimite}</Texto> : null}
      {dica ? <DicaDoCampo dica={dica} origem={origem} numero={numeroDaSerie} de={`${masculino ? 'o' : 'a'} ${nome}`} /> : null}
      {painel !== null ? <PainelDoCheck sugestaoKg={painel} numero={numeroDaSerie} aoEscolher={escolher} /> : null}
      {podeExtra && extraAberto ? (
        <BlocoDaCargaExtra de={daEtapa} cargaKg={carga ?? sugestao} cargaExtra={extra} anterior={extraAnterior} passoKg={passoKg}
          aoRecolher={() => setExtraAberto(false)} aoFechar={() => setExtraAberto(false)} aoMudar={(m) => digitarCarga(m.carga, m.cargaExtra)} />
      ) : null}
      {(!feita && !naoRealizada) || (podeExtra && !extraAberto && (extra || !serieConcluida)) ? (
        <LinhaDeAcoes>
          {!feita ? <Botao rotulo="Não fiz" rotuloAcessivel={`Não fiz: ${nome}`} tipo="secundario" desabilitado={emPrevia} aoTocar={() => { setExtraAberto(false); agir({ tipo: 'NAO_REALIZADA', posicao }); }} /> : null}
          {!podeExtra || extraAberto ? null : extra ? (
            // Recolhida, a montagem é uma linha só (a etapa seguinte já nasce com a da anterior).
            <Botao rotulo={textoDaCargaExtra(extra)} rotuloAcessivel={`Alterar a carga extra ${daEtapa}: ${textoDaCargaExtra(extra)}`} tipo="fantasma" tamanho="pequeno" Icone={Pencil}
              aoTocar={() => setExtraAberto(true)} />
          ) : !serieConcluida ? <BotaoDaCargaExtra de={daEtapa} aoTocar={() => { validar(false, repsInvalidas); setExtraAberto(true); }} /> : null}
        </LinhaDeAcoes>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  etapas: { borderWidth: 1, borderRadius: RAIO, overflow: 'hidden' },
  etapa: { paddingVertical: espaco(1.25), paddingHorizontal: espaco(1.5), gap: espaco(0.75) },
  linhaDaEtapa: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  // Largo: o nome à esquerda e os campos à direita numa linha; estreito (390 px), os campos descem para a linha de baixo.
  nomeDaEtapa: { flexGrow: 1, flexShrink: 1, flexBasis: 140, minWidth: 92, gap: 2 },
  rotuloEtapa: { fontFamily: fontes.semi },
  campos: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(1), flexGrow: 1, flexShrink: 0, flexBasis: 280, maxWidth: 420 },
  soma: { flex: 1, minWidth: 0 },
  pausa: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1), paddingVertical: espaco(0.5), paddingHorizontal: espaco(1.5), borderTopWidth: 1, borderStyle: 'dashed' },
  textoDaPausa: { flexShrink: 1 },
  rodape: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: espaco(1) },
  feito: { fontFamily: fontes.semi, fontSize: 15, lineHeight: 22, flexShrink: 1 },
});
