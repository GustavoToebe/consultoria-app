import { iniciarDescanso as novoDescanso, ajustarDescanso as ajustar, criarPedidosDeDescanso, descansoAoIniciar, semDescansoDe, terminado, type Descanso } from '../dominio/descanso';
import { vibrar } from '../ui/vibrar';
import { iniciarLembretesAtualizacao, reagendarLembretesAtualizacao } from '../aluno/atualizacao/lembretes';
import NetInfo from '@react-native-community/netinfo';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { aoResponderApi, ErroApi } from '../api/cliente';
import { comoDono } from '../api/dono';
import {
  aguaDoAluno,
  aparelhosDoAluno,
  conferirConexao,
  preferenciaDeAguaDoAluno,
  marcacoesDaDietaDoAluno,
  notasDeExercicioDoAluno,
  ultimasNotasDoAluno,
  cardiosDoAluno,
  historicoAluno,
  demonstracoesDoAluno,
  mobilidadeAluno,
  painelAluno,
  planosDaPastaAluno,
  registrosMobilidadeDoAluno,
  sessoesConcluidasDoAluno,
  guardarPlacasDoAluno,
  placasDoAluno,
  apagarMidiaDaSessao,
} from '../api/rotas';
import type { AguaRegistrada, PreferenciaDeAgua, RefeicaoMarcada, Atualizacao, DemonstracaoDoAluno, MarcacaoDoDia, MobilidadeDoAluno, NotasDoAlunoResponse, PastaDoAluno, PlacasDoExercicio, PlanosDaPasta, RefeicaoDoDiaMarcado, RegistroMobilidadeFeito, SessaoConcluidaDoServidor, DorRelatada } from '../api/tipos';
import type { Aparelho } from '../dominio/aparelho';
import { comPendencias, fundirDoServidor as fundirAparelhos, resolverConflito, type AparelhoLocal } from '../dominio/aparelhoSincronizado';
import { fundirAgua, type DiaDeAguaDoAluno } from '../dominio/aguaDoDia';
import { PREFERENCIA_DE_FABRICA } from '../dominio/preferenciaDeAgua';
import { diaDaMarcacao as hojeDaMarcacao, type MarcacaoDaDietaDoAluno } from '../dominio/marcacaoDaDieta';
import { diaFundido, fundirMarcacoes } from '../dominio/marcacaoFundida';
import { hojeDoCiclo } from '../dominio/cicloMenstrual';
import { inicioDaJanelaDeConclusao, inicioDoTreinoValido, validarConclusao, type ProblemasDaConclusao } from '../dominio/conclusaoDoTreino';
import { MOTIVO_SEM_SERIES, sessaoSoGuia, treinoTemSerieMarcada } from '../dominio/conclusaoComSeries';
import { todasAsSessoes } from '../dominio/semanasDoTreino';
import { seriesParaDesmarcar } from '../dominio/descartarTreino';
import { ehDoPlano, erroDaData, vinculoValido } from '../dominio/registroDeCardio';
import { cardiosLidosDoServidor, cardiosParaDescartar, cardiosParaMoverParaHoje, fundirCardios, serieDoCardio } from './cardiosDoServidor';
import { registrosParaMoverParaHoje } from '../dominio/moverTreinoParaHoje';
import { chaveDoDescarteDoTreino } from '../dominio/treinoEmAndamento';
import { validarMidia, type MidiaPendente, type TipoDeMidia } from '../dominio/midiaDoTreino';
import { chaveDaNota, ultimaNotaDoExercicio as ultimaNotaDe, validarNota, vistoDaNota as vistoDaNotaDe, type UltimaNota } from '../dominio/notaDoExercicio';
import { podeRegistrarEm } from '../dominio/semana';
import { filaVisivel } from '../dominio/filaVisivel';
import { hojeIso, somarDias } from '../dominio/formatos';
import { conclusaoDe, fundirConclusoes, totalDeConcluidos, type ConclusaoDoTreino } from '../dominio/sessoesConcluidas';
import { periodoDasConclusoes } from '../dominio/mapaDeTreinos';
import { periodoDaSemana } from '../dominio/progressoSemana';
import { fundirMarcas, type MarcaDeMobilidade } from '../dominio/mobilidadeFeita';
import { pacoteParaGuardar, podeGravarNoTreino } from '../dominio/pacoteNoTreino';
import { novoUid } from '../dominio/uid';
import { useSessao } from '../sessao/SessaoProvider';
import { abrirRepositorio } from './abrirRepositorio';
import { fundirComServidor, registrosDoServidor, trocarPeriodo } from './execucoesDoServidor';
import { limparDadosDoAluno } from './limparDadosDoAluno';
import { conciliarVideosGuardados } from './videosGuardados';
import { comMarcaDeSemDivisao } from '../dominio/maquinaSemDivisao';
import { chavesDoTreino, comContextoDoPlano, digitadas, ehDeAgora, registroDaPreenchida, type SerieDigitada } from '../dominio/preenchidas';
import { aplicarRascunho, chaveDoRascunhoDaSerie, referenciaDaChave, semRascunhosDaSerie, type MudancaDoRascunho, type RascunhoDaSerie, type ReferenciaDaSerie, type RascunhosDeSerie } from '../dominio/rascunhoDaSerie';
import { apagarMidiaLocal, apagarTodasAsMidiasLocais, conciliarMidiasLocais, guardarMidiaLocal } from './arquivoDeMidia';
import { EnviadorDeMidias } from './enviadorDeMidias';
import { enviarMidiaDoAparelho } from './enviarMidia';
import { chaveDaSessaoConcluida, chaveDoInicioDoTreino, proximoInstante, type DadosAgua, type DadosMobilidade, type DadosRegistro, type MarcacaoDoDiaLocal, type PacoteSalvo, type PreferenciaDeAguaLocal, type PreferenciaDeMarcacaoLocal, type RegistroAguaLocal, type RegistroLocal, type RegistroMobilidadeLocal, type RegistroNotaLocal, type RegistroSessaoConcluidaLocal, type RepositorioLocal, type CardioEmAndamento, type DadosCardio, type RegistroCardioLocal } from './repositorioLocal';
import { ehContratoPendente } from '../dominio/travaDoContrato';
import { erroDoPesoDaPlaca } from '../dominio/cargaEmPlacas';
import { aposEnvio, corpoDoPendente, definirNoAparelho, fundirDoServidor, lerPlacasSalvas, placasDoExercicio as placasDe, RECUSAS_DEFINITIVAS, SEM_PLACAS, type MudancaDePlacas, type PlacasSalvas } from './placasDoAluno';
import { ESPERAS_MS } from './sincronizacao';
import { criarSincronizador } from './enviosDoAluno';
import { registrarOcupacao } from '../plataforma/ocupado';

const naoGravados = new Set<string>();
registrarOcupacao(() => (naoGravados.size ? 'gravando' : null));

/** Plano que o aluno escolheu só para consultar (não é o vigente). */
export interface PlanoEscolhido {
  pasta: PastaDoAluno;
  planos: PlanosDaPasta;
}

export type EstadoEnvio = 'ocioso' | 'enviando' | 'semConexao' | 'erro';

/** Foto ou vídeo escolhido para anexar ao treino (D6). `arquivo` só na web (o navegador não tem caminho em disco). */
export interface NovaMidia {
  tipo: TipoDeMidia;
  uriLocal: string;
  /** Bytes. */
  tamanho: number;
  /** Vídeo: segundos (até 30). */
  duracaoSegundos?: number | null;
  arquivo?: Blob | null;
}

/** O que a tela manda ao concluir um treino. `resultado`, `duracaoSegundos` e os campos novos passam por `validarConclusao`. */
export interface DadosDaConclusao {
  planoVersaoId: string;
  sessaoUid: string;
  data: string;
  resultado: string | null;
  duracaoSegundos: number | null;
  /** Até 1000 (D3). */
  comentario: string | null;
  /** Nome do treino (≤ 120); em branco ou ausente = o da sessão. */
  nome?: string | null;
  /** 0 a 10; ausente ou nulo = não informou. */
  esforco?: number | null;
  /**
   * Início editado (instante ISO). Ausente (`undefined`) = o início deste aparelho, se for aceito pelo servidor (hoje ou a
   * véspera da `data`, não futuro); `null` = sem início.
   */
  inicioEm?: string | null;
  /** Fotos e vídeo do Salvar treino: entram na fila de mídia ligados a esta conclusão. */
  midias?: NovaMidia[];
}

/** Dados de uma nota de exercício (D5): `texto` em branco ou nulo apaga a nota. */
export interface DadosDaNota {
  planoVersaoId: string;
  sessaoUid: string;
  exercicioUid: string;
  /** Exercício da biblioteca do dia (a alternativa, se trocado); nulo = exercício livre. */
  exercicioId: string | null;
  data: string;
  texto: string | null;
}

export type ResultadoDaNota = { ok: true } | { ok: false; problema: string };
/** `definirPlacas`: `ok: false` só com peso da placa inválido (nada é gravado) ou sem exercício da biblioteca. */
export type ResultadoDasPlacas = ResultadoDaNota;
export type ResultadoDaMidia = { ok: true; midia: MidiaPendente } | { ok: false; problema: string };
export type ResultadoDoDescarte = { ok: true; series: number; notas: number } | { ok: false; motivo: string };

/** Identifica o treino (versão do plano, sessão e dia) ao reabrir. */
export interface ChaveDoTreino {
  planoVersaoId: string;
  sessaoUid: string;
  data: string;
}

/** Nada é lançado: `ok: false` traz os problemas por campo (ou `geral`) para a tela mostrar. */
export type ResultadoDaConclusao =
  /** `midiasNaoAdicionadas`: quantas fotos ou vídeos não entraram na fila (o arquivo não pôde ser copiado); a tela avisa. Ausente = todas entraram. */
  | { ok: true; registro: RegistroSessaoConcluidaLocal; midiasNaoAdicionadas?: number }
  | { ok: false; problemas: ProblemasDaConclusao };

const RETORNO_DESLIGADO = 'Não foi possível concluir o treino agora.';
const SO_TERMINAR = 'Há um plano novo. Nesta versão dá para terminar só o treino que já estava começado.';
const NOTA_DESLIGADA = 'Não foi possível salvar a nota agora.';
const MIDIA_DESLIGADA = 'Não foi possível adicionar o arquivo agora.';

/**
 * Data da conclusão conferida nos dois "hoje": o do aparelho e o de Brasília (o do servidor). Uma data que um dos dois
 * recusa viraria RECUSADO para sempre (aparelho em outro fuso perto da meia-noite).
 */
function problemaDeData(data: string): ProblemasDaConclusao | null {
  for (const hoje of [hojeIso(), hojeDoCiclo()]) {
    const v = validarConclusao({ data, hoje, resultado: 'PARCIAL', duracaoSegundos: null, comentario: null });
    if (!v.valida && v.problemas.data) return { data: v.problemas.data };
  }
  return null;
}

interface ValorAluno {
  atualizacao: Atualizacao | null;
  atualizarAtualizacao: (atualizacao: Atualizacao) => Promise<void>;
  descanso: Descanso | null;
  /**
   * `rotulo` diferencia a pausa entre etapas do descanso depois da série (barra do cronômetro). `origem` liga o cronômetro
   * à etapa que o iniciou (`cancelarDescansoDe`); `reserva` (de `reservarDescanso`) só deixa o início valer se nenhum outro
   * cronômetro foi iniciado desde a reserva, para uma gravação antiga não pisar numa pausa mais nova. `automatica` (a
   * marcação da etapa) não reinicia a pausa da mesma origem que já está ativa; o botão "Pausa" não a usa e reinicia.
   */
  iniciarDescanso: (segundos: number, rotulo?: string, opcoes?: { origem?: string; reserva?: number; automatica?: boolean }) => void;
  reservarDescanso: () => number;
  /** Encerra o cronômetro só se ele nasceu desta origem; qualquer outro (manual, de outra etapa, da série) segue. */
  cancelarDescansoDe: (origem: string) => void;
  ajustarDescanso: (segundos: number) => void;
  pularDescanso: () => void;
  repositorio: RepositorioLocal;
  /** Plano de outra pasta aberto para consulta (treino e dieta juntos); nulo = o plano vigente do pacote. */
  escolhida: PlanoEscolhido | null;
  /** Escolher a pasta vigente volta ao pacote salvo; outra pasta precisa de conexão. */
  escolherPasta: (pasta: PastaDoAluno) => Promise<void>;
  /** Cardios do aparelho mais os do servidor, sem os removidos (os tipos por exercício vêm em `pacote.pacote.tiposDeCardio`). */
  cardios: RegistroCardioLocal[];
  /** Só os gravados neste aparelho (a fila): o que o aviso de "Sair" conta. */
  cardiosNoAparelho: RegistroCardioLocal[];
  falhasDeCardio: RegistroCardioLocal[];
  /**
   * Cria, corrige ou remove (`removido: true`) um cardio; o do plano marca o ✓ da série na data dele (D14), e remover o
   * desmarca. Limites dos campos são da tela (`lerCampos`). Lança com a data fora do período ou o vínculo incompleto.
   */
  salvarCardio: (dados: DadosCardio) => Promise<RegistroCardioLocal>;
  /** Cronômetro em andamento (um por vez), guardado no aparelho; a tela o limpa ao salvar ou descartar. */
  cardioEmAndamento: CardioEmAndamento | null;
  definirCardioEmAndamento: (emAndamento: CardioEmAndamento | null) => Promise<void>;
  /** Pacote salvo no aparelho (plano publicado, marca, últimas cargas). */
  pacote: PacoteSalvo | null;
  /** Mobilidade publicada vigente (última vista neste aparelho); nulo = o aluno não tem e a aba não aparece. */
  mobilidade: MobilidadeDoAluno | null;
  /** Demonstração (fotos do catálogo e se há imagem ou vídeo próprio) dos exercícios dos planos; a última vista neste aparelho. */
  demonstracoes: DemonstracaoDoAluno[];
  /** Ainda lendo o aparelho na abertura. */
  carregando: boolean;
  /** Não deu para baixar o pacote e não há nada salvo. */
  erroPacote: unknown;
  /**
   * O pacote chegou, mas num formato que este app não lê (o treinador usou algo mais novo que o app instalado) e foi
   * descartado: a tela diz "Seu treinador usou algo novo. Atualize o app para ver o plano." em vez de ficar vazia.
   * Some quando um pacote legível é salvo.
   */
  pacoteRecusado: boolean;
  /**
   * Registros do aparelho mais as séries que já estão no servidor e o aparelho não tem (outro aparelho, ou antes de
   * sair e entrar de novo), estas com situação `ENVIADO`. Na mesma série e dia, o do aparelho ganha.
   */
  registros: RegistroLocal[];
  /** A semana de `data` ainda não veio do servidor nesta abertura: busca (sem conexão, a semana atual sai do aparelho). */
  carregarSemanaDoServidor: (data: string) => Promise<void>;
  /** A semana atual não veio do servidor: a tela mostra o que ficou salvo no aparelho. */
  semanaDoAparelho: boolean;
  /** Por `planoVersaoId|serieUid|data`. */
  registroDe: (planoVersaoId: string, serieUid: string, data: string) => RegistroLocal | undefined;
  cargasDeTrabalho: Record<string, number>;
  /**
   * O digitado das séries do aparelho ainda sem registro (`dominio/rascunhoDaSerie`), por `chaveDoRascunhoDaSerie`. Fora da
   * fila de envio até virar registro: pelo ✓ ou sozinho (`salvarPreenchidas`).
   */
  rascunhosDeSerie: RascunhosDeSerie;
  /** Guarda a mudança no estado na hora e no aparelho em seguida, a cada tecla; `null` apaga. Falha ao gravar nunca atrapalha a digitação. */
  salvarRascunhoDaSerie: (ref: ReferenciaDaSerie, mudanca: MudancaDoRascunho | null) => void;
  /**
   * "Digitou, salvou" (28/12): as séries preenchidas viram registro pela mesma fila do ✓, sem descanso e sem gravar início.
   * `quais` limita (uma série, um treino); `revisadas` = o aluno confirmou, então vai também a que tem só o peso. Devolve o
   * que gravou, para o aviso com "Desfazer". O app no fundo, a página fechando e a abertura chamam sozinhos.
   */
  salvarPreenchidas: (quais?: (ref: ReferenciaDaSerie, r: RascunhoDaSerie) => boolean, revisadas?: boolean) => Promise<SerieSalva[]>;
  /** Joga fora o digitado (o aluno pediu). */
  descartarRascunhos: (chaves: readonly string[]) => Promise<void>;
  /** Marcas de mobilidade: as do aparelho mais as que o servidor já tem (a do aparelho ganha). Só leitura. */
  marcasDeMobilidade: MarcaDeMobilidade[];
  /** O que a mobilidade tem no aparelho (inclui o que ainda não foi enviado). */
  mobilidadeNoAparelho: RegistroMobilidadeLocal[];
  /** Grava na hora e entra na mesma fila de envio das séries. Desmarcar é marcar com `feito: false`. */
  marcarMobilidade: (dados: DadosMobilidade) => Promise<void>;
  /**
   * Água marcada por dia (total em mililitros e as marcações): a do servidor (60 dias) e a do aparelho; no mesmo dia, a do
   * aparelho ganha (a que falhou não vale). Dia ausente = não registrou.
   */
  aguaPorDia: ReadonlyMap<string, DiaDeAguaDoAluno>;
  /** Recipientes e meta do aluno (a escolha ainda não enviada ganha; sem nada, o padrão de fábrica). */
  preferenciaDeAgua: PreferenciaDeAgua;
  /** Grava recipientes e meta na hora (lista inteira, na ordem da tela) e põe na fila. */
  definirPreferenciaDeAgua: (preferencia: PreferenciaDeAgua) => void;
  /** A água no aparelho (inclui o que ainda não foi enviado). */
  aguaNoAparelho: RegistroAguaLocal[];
  /** Água recusada pelo servidor, esperando "tentar de novo". */
  falhasDeAgua: RegistroAguaLocal[];
  /** Grava a água do dia na hora (o total e a lista inteira das marcações) e entra na mesma fila de envio. */
  marcarAgua: (dados: DadosAgua) => Promise<void>;
  /** "Senti dor": grava no aparelho e envia na fila, com ou sem internet. */
  relatarDor: (dor: DorRelatada) => Promise<void>;
  /**
   * Marcação de alimentos da dieta (preferência "Marcar alimentos da dieta" e os dias marcados): grava no aparelho na hora,
   * entra na mesma fila de envio e o dia do aparelho ganha do servidor. Em prévia a tela é quem decide não gravar.
   */
  marcacaoDaDieta: MarcacaoDaDietaDoAluno;
  /** Os dias de marcação no aparelho (inclui o que ainda não foi enviado); o aviso de "Sair" conta os não enviados. */
  marcacoesNoAparelho: MarcacaoDoDiaLocal[];
  /**
   * Conclui o treino (versão, sessão e dia): valida (`validarConclusao`; data de hoje até 60 dias atrás no "hoje" do
   * aparelho e no de Brasília), grava no aparelho na hora e entra na mesma fila de envio. Concluir de novo o mesmo treino
   * regrava o mesmo registro. Com `retornoHabilitado` falso não grava nada e devolve `ok: false`.
   */
  concluirTreino: (dados: DadosDaConclusao) => Promise<ResultadoDaConclusao>;
  /**
   * "Começar treino" (D1): grava o início deste treino no aparelho se ainda não houver (o primeiro vence; a primeira série
   * marcada é o plano B) e devolve o instante que vale. Só com "Concluir treino" ligado; desligado ou com falha, `null`.
   */
  iniciarTreino: (treino: ChaveDoTreino) => Promise<string | null>;
  recusaDeComecar: (sessaoUid: string, data: string) => string | null;
  /**
   * "Descartar treino": desmarca as séries do dia dessa sessão (voltam ao servidor como não feitas, o "apagar" que funciona
   * offline), apaga o início, o texto das notas e a mídia pendente. Treino concluído não descarta (`ok: false`: reabra antes).
   */
  descartarTreino: (treino: ChaveDoTreino) => Promise<ResultadoDoDescarte>;
  /** Treino marcado em data futura (registro antigo): leva as séries feitas e a carga do dia para hoje; nada é perdido. */
  moverTreinoParaHoje: (treino: ChaveDoTreino) => Promise<{ ok: true; movidas: number } | { ok: false; motivo: string }>;
  /**
   * "Descartar treino em andamento" (15/12, `docs/planos/descartar-treino-em-andamento-15-12.md`): tira só o andamento.
   * Apaga o início e grava a marca do descarte no aparelho (`chaveDoDescarteDoTreino`); as séries marcadas, as notas e o
   * que já foi enviado ficam. Nada vai ao servidor, então funciona sem internet e a volta da conexão não recria o
   * andamento. Treino concluído não descarta (`ok: false`).
   */
  descartarAndamento: (treino: ChaveDoTreino) => Promise<{ ok: true } | { ok: false; motivo: string }>;
  /** O texto da nota do exercício naquele dia (versão do plano, exercício do plano e data); `null` se não há. */
  notaDoExercicio: (planoVersaoId: string, exercicioUid: string, data: string) => string | null;
  /** Quando o treinador viu essa nota (o aluno vê "Visto"); `null` se não viu, se a nota mudou no aparelho depois ou sem dado do servidor. */
  vistoDaNota: (planoVersaoId: string, exercicioUid: string, data: string) => string | null;
  /**
   * A nota da última vez do exercício da biblioteca (o do dia: a alternativa, se trocado), do cache do servidor mais as notas do
   * aparelho, funciona offline. `antesDe` (data, exclusivo) deixa de fora a nota do próprio dia; `null` se não há.
   */
  ultimaNotaDoExercicio: (exercicioId: string | null | undefined, antesDe?: string) => { data: string; texto: string } | null;
  /** Grava a nota no aparelho na hora (validada por `validarNota`: ≤ 300; em branco apaga) e entra na fila de envio. */
  salvarNotaDoExercicio: (dados: DadosDaNota) => Promise<ResultadoDaNota>;
  /** As notas no aparelho (inclui as apagadas ainda não enviadas, `texto` nulo e o que ainda não foi enviado). Vazio com a chave desligada. */
  notasNoAparelho: RegistroNotaLocal[];
  /** Fila de mídia do treino, com o estado de cada item (`aguardando`, `enviando`, `enviada`, `falhou`). Vazio com a chave desligada. */
  midias: MidiaPendente[];
  /** Quantas mídias ainda vão ser enviadas (`aguardando` ou `enviando`): o que "Sair" apagaria. */
  midiasNaFila: number;
  /** Anexa uma foto ou vídeo a uma sessão concluída já gravada (`registro.id` do `concluirTreino`); envia só depois de o servidor aceitá-la. */
  adicionarMidia: (sessaoConcluidaId: string, midia: NovaMidia) => Promise<ResultadoDaMidia>;
  /** O item `falhou` volta a `aguardando`. `false` se não está em `falhou`. */
  reenviarMidia: (id: string) => Promise<boolean>;
  /** Tira o item da fila e apaga o arquivo do aparelho (o já enviado fica no servidor: apagar de lá é `apagarMidiaDaSessao`). */
  removerMidia: (id: string) => Promise<void>;
  /** Apaga do servidor a mídia já enviada (só com conexão: nada entra em fila) e o que sobrou dela no aparelho. */
  apagarMidiaEnviada: (sessaoConcluidaId: string, midiaId: string) => Promise<void>;
  /**
   * Reabre o treino: o MESMO registro com `concluida: false`, `resultado` e `duracaoSegundos` nulos, mantendo o
   * comentário. Só reabre o que está concluído (no aparelho ou no servidor); senão `ok: false` com `geral`.
   */
  reabrirTreino: (treino: ChaveDoTreino) => Promise<ResultadoDaConclusao>;
  /**
   * A conclusão daquele treino: a do aparelho ganha da do servidor, a que falhou não conta. Devolve o registro fundido
   * (olhe `concluida`: reaberto também é um registro) ou `null` se não há nenhum ou a chave está desligada.
   */
  sessaoConcluidaDe: (planoVersaoId: string, sessaoUid: string, data: string) => ConclusaoDoTreino | null;
  /**
   * Treinos concluídos em todo o histórico: o total do último GET mais as conclusões do aparelho que o servidor ainda não
   * confirmou (ver `totalDeConcluidos`). `null` = nunca baixou (ou chave desligada): a tela não inventa número.
   */
  totalConcluidos: number | null;
  /** Conclusões que a tela usa (aparelho e servidor fundidos, `fundirConclusoes`); vazio com "Concluir treino" desligado. */
  conclusoes: ConclusaoDoTreino[];
  /** O que o servidor devolveu (12 meses, com o nome da sessão) na única leitura do app; o mapa de treinos usa esta lista. */
  conclusoesDoServidor: SessaoConcluidaDoServidor[];
  /** A leitura acima já terminou (com resposta ou falha): falso só antes da primeira tentativa. */
  conclusoesDoServidorLidas: boolean;
  /** Instante (ISO) da primeira série marcada como feita daquele treino, só deste aparelho; `null` se não há. */
  inicioDoTreino: (planoVersaoId: string, sessaoUid: string, data: string) => string | null;
  /** Todos os inícios guardados no aparelho (`versao|sessao|data` → instante): a barra do treino em andamento os percorre. */
  iniciosDoTreino: Readonly<Record<string, string>>;
  /** Conclusões gravadas no aparelho (inclui o que ainda não foi enviado). Vazio com "Concluir treino" desligado. */
  sessoesConcluidasNoAparelho: RegistroSessaoConcluidaLocal[];
  /** Conclusões recusadas pelo servidor, esperando "tentar de novo". Vazio com "Concluir treino" desligado. */
  falhasDeConclusao: RegistroSessaoConcluidaLocal[];
  /** Séries, itens de mobilidade, água e conclusões ainda na fila (LOCAL); as conclusões só contam com "Concluir treino" ligado. */
  pendentes: number;
  /** Séries recusadas (a mobilidade recusada está em `falhasDeMobilidade`, a conclusão em `falhasDeConclusao`). */
  falhas: RegistroLocal[];
  falhasDeMobilidade: RegistroMobilidadeLocal[];
  envio: EstadoEnvio;
  mensagemEnvio: string | null;
  online: boolean;
  /** Grava a série no aparelho e põe na fila. Em placas: `placas` e `pesoDaPlacaKg` (a `carga` segue em kg); sem `placas`, as duas ficam nulas. */
  registrar: (dados: DadosRegistro) => Promise<RegistroLocal>;
  /** "Desfazer": desmarca só as que seguem como a ação gravou, sem correção nem digitação depois. */
  desfazerMarcacoes: (gravadas: readonly RegistroLocal[]) => Promise<void>;
  /** Escolha kg ⇄ placas e peso da placa por exercício da biblioteca (do servidor, guardada no aparelho; vale offline). */
  placasPorExercicio: PlacasSalvas['porExercicio'];
  /** Sem preferência (ou sem `exercicioId`): `{ emPlacas: false, pesoDaPlacaKg: null }`. */
  placasDoExercicio: (exercicioId: string | null | undefined) => { emPlacas: boolean; pesoDaPlacaKg: number | null };
  /**
   * Muda a escolha na hora (otimista) e no aparelho; envia ao servidor e, sem conexão ou com erro, reenvia na próxima
   * sincronização. Peso inválido (`erroDoPesoDaPlaca`) não grava nada e volta `ok: false`.
   */
  definirPlacas: (exercicioId: string, mudanca: MudancaDePlacas) => Promise<ResultadoDasPlacas>;
  salvarCargaDeTrabalho: (exercicioUid: string, data: string, carga: number | null) => Promise<void>;
  /** Memória de aparelhos do aluno (do aparelho e do servidor); `situacao: 'CONFLITO'` pede a escolha. */
  aparelhos: AparelhoLocal[];
  /** Grava a mudança no aparelho (`lembrarMontagem`, `arquivarAparelho`) e envia o que mudou de cadastro. */
  alterarAparelhos: (mudar: (atuais: AparelhoLocal[]) => Aparelho[]) => Promise<void>;
  resolverConflitoDoAparelho: (id: string, escolha: 'APARELHO' | 'SERVIDOR') => Promise<void>;
  /** Aparelhos que o servidor recusou (o `motivo` diz por quê); "Tentar de novo" reenvia. */
  falhasDeAparelhos: AparelhoLocal[];
  sincronizarAgora: () => Promise<void>;
  /** Antes do "Sair": manda séries e o resto da fila, depois as fotos e os vídeos, e só então termina. */
  enviarAntesDeSair: () => Promise<void>;
  tentarDeNovo: () => Promise<void>;
  /** Baixa o plano de novo, se o último download não for de agora. */
  atualizarPlano: () => Promise<void>;
}

const Contexto = createContext<ValorAluno | null>(null);

/** Desde quando buscar as séries do servidor ao abrir: o início do plano, no máximo os 60 dias que o registro aceita. */
function desdeDoPlano(inicio: string | null): string {
  const limite = somarDias(hojeIso(), -60);
  return inicio && inicio > limite ? inicio : limite;
}
const ESPERA_APOS_GRAVAR_MS = 2_000;
const INTERVALO_COM_PENDENCIA_MS = 60_000;

/** Uma série que se salvou sozinha: o registro e o que o aviso diz dela. */
export interface SerieSalva extends SerieDigitada {
  registro: RegistroLocal;
}

/**
 * Área do aluno sem depender de internet: o plano vem do pacote salvo; cada série marcada grava no
 * aparelho na hora e vai para o servidor depois. Envia 2 s depois de gravar, quando a rede volta (o aparelho avisa ou a
 * API responde), quando o app volta
 * para a frente, a cada 60 s se houver pendência e no "Sincronizar agora". Falha de rede espera 5 s, 15 s, 60 s, 5 min.
 */
/** Ao voltar para o app, o plano é baixado de novo no máximo uma vez neste intervalo. */
export const INTERVALO_ENTRE_DOWNLOADS_MS = 60_000;

export function AlunoProvider({ usuarioId, children }: { usuarioId: string; children: ReactNode }) {
  const sessao = useSessao();
  const { atualizarMarca, offline: sessaoOffline, retornoHabilitado, recarregarPerfil, contratoPendenteVencido } = sessao;
  const repositorio = useMemo(() => abrirRepositorio(usuarioId, novoUid), [usuarioId]);
  // Toda chamada ao servidor daqui é deste aluno, mesmo a que sai depois de a conta mudar.
  const meu = useCallback(<T,>(chamar: () => T) => comoDono(usuarioId, chamar), [usuarioId]);
  const [atualizacao,setAtualizacao]=useState<Atualizacao|null>(null);
  useEffect(()=>{iniciarLembretesAtualizacao(usuarioId);},[usuarioId]);
  const atualizarAtualizacao=useCallback(async (atual:Atualizacao)=>{
    await repositorio.salvarAtualizacao(atual);
    setAtualizacao(atual);
    await reagendarLembretesAtualizacao(usuarioId,atual).catch(()=>undefined);
  },[repositorio,usuarioId]);

  const [descanso, definirDescanso] = useState<Descanso | null>(null);
  const notificado = useRef<number | null>(null);
  // Estado mutável que precisa durar: `useState` com inicializador preguiçoso (o `useMemo` pode ser descartado).
  const [pedidosDeDescanso] = useState(criarPedidosDeDescanso);
  const reservarDescanso = pedidosDeDescanso.reservar;
  const iniciarDescanso = useCallback((segundos: number, rotulo?: string, opcoes?: { origem?: string; reserva?: number; automatica?: boolean }) => {
    if (!pedidosDeDescanso.admitir(opcoes?.reserva)) return;
    const novo = novoDescanso(segundos, Date.now(), rotulo, opcoes?.origem);
    definirDescanso(atual => descansoAoIniciar(atual, novo, !!opcoes?.automatica));
  }, [pedidosDeDescanso]);
  const cancelarDescansoDe = useCallback((origem: string) => definirDescanso(atual => semDescansoDe(atual, origem)), []);
  const ajustarDescanso = useCallback((segundos: number) => definirDescanso(atual => atual ? ajustar(atual, segundos, Date.now()) : null), []);
  const pularDescanso = useCallback(() => definirDescanso(null), []);
  useEffect(() => {
    if (!descanso) return;
    const verificar = () => {
      if (terminado(descanso, Date.now()) && AppState.currentState === 'active' && notificado.current !== descanso.terminaEm) {
        notificado.current = descanso.terminaEm;
        vibrar.sucesso();
      }
    };
    const intervalo = setInterval(verificar, 250);
    const app = AppState.addEventListener('change', verificar);
    return () => { clearInterval(intervalo); app.remove(); };
  }, [descanso]);

  const [pacote, setPacote] = useState<PacoteSalvo | null>(null);
  const [mobilidade, setMobilidade] = useState<MobilidadeDoAluno | null>(null);
  const [demonstracoes, setDemonstracoes] = useState<DemonstracaoDoAluno[]>([]);
  const [escolhida, setEscolhida] = useState<PlanoEscolhido | null>(null);
  const escolherPasta = useCallback(async (pasta: PastaDoAluno) => {
    setEscolhida(pasta.atual ? null : { pasta, planos: await meu(() => planosDaPastaAluno(pasta.id)) });
  }, [meu]);
  const [carregando, setCarregando] = useState(true);
  // Até os registros do aparelho serem lidos (antes disso não se sabe o que já está concluído).
  const [carregandoAparelho, setCarregandoAparelho] = useState(true);
  const [erroPacote, setErroPacote] = useState<unknown>(null);
  const [pacoteRecusado, setPacoteRecusado] = useState(false);
  const [registros, setRegistros] = useState<RegistroLocal[]>([]);
  const [mobilidadeLocal, setMobilidadeLocal] = useState<RegistroMobilidadeLocal[]>([]);
  const [marcasDoServidor, setMarcasDoServidor] = useState<RegistroMobilidadeFeito[]>([]);
  const [conclusoesLocais, setConclusoesLocais] = useState<RegistroSessaoConcluidaLocal[]>([]);
  const [aguaLocal, setAguaLocal] = useState<RegistroAguaLocal[]>([]);
  const [aguaDoServidor, setAguaDoServidor] = useState<AguaRegistrada[]>([]);
  const [marcacoesLocais, setMarcacoesLocais] = useState<MarcacaoDoDiaLocal[]>([]);
  const [marcacoesDoServidor, setMarcacoesDoServidor] = useState<MarcacaoDoDia[]>([]);
  const [preferenciaLocal, setPreferenciaLocal] = useState<PreferenciaDeMarcacaoLocal | null>(null);
  // A `ativa` que o servidor devolveu na última baixa; só vale sem preferência LOCAL pendente.
  const [ativaDoServidor, setAtivaDoServidor] = useState<boolean | null>(null);
  // Gravações em andamento: enquanto houver, uma releitura do aparelho não pisa no que a tela já mostra.
  const gravandoMarcacao = useRef(0);
  const [preferenciaDeAguaLocal, setPreferenciaDeAguaLocal] = useState<PreferenciaDeAguaLocal | null>(null);
  // Cada mudança do aluno nos recipientes conta aqui: a resposta do GET que começou antes dela é descartada (a dele ganha).
  const mudancasNaAgua = useRef(0);
  const [conclusoesDoServidor, setConclusoesDoServidor] = useState<SessaoConcluidaDoServidor[]>([]);
  const [totalDoServidor, setTotalDoServidor] = useState<number | null>(null);
  const [conclusoesLidas, setConclusoesLidas] = useState(false);
  const [inicios, setInicios] = useState<Record<string, string>>({});
  const [notasLocais, setNotasLocais] = useState<RegistroNotaLocal[]>([]);
  const [ultimasNotas, setUltimasNotas] = useState<UltimaNota[]>([]);
  // shortcut: as notas do servidor (só para o "Visto") ficam em memória, das 2 últimas semanas; sem conexão some o "Visto". Guardar no aparelho se o aluno pedir o "Visto" offline.
  const [notasDoServidor, setNotasDoServidor] = useState<NotasDoAlunoResponse['notas']>([]);
  const [midiasLocais, setMidiasLocais] = useState<MidiaPendente[]>([]);
  // A lista de mídia é relida a cada envio: só troca o estado quando algo mudou (evita redesenhar o app inteiro a cada ✓).
  const trocarMidias = useCallback((nova: MidiaPendente[]) => setMidiasLocais((antes) => (JSON.stringify(antes) === JSON.stringify(nova) ? antes : nova)), []);
  const [cardiosLocais, setCardiosLocais] = useState<RegistroCardioLocal[]>([]);
  const [cardiosRemotos, setCardiosRemotos] = useState<RegistroCardioLocal[]>([]);
  const [cardioEmAndamento, setCardioEmAndamento] = useState<CardioEmAndamento | null>(null);

  // A chave lida por ref: ela pode virar `true` depois da abertura (o /eu chega com o perfil) sem refazer a abertura inteira.
  const retornoRef = useRef(false);
  // O Sincronizador lê a chave a cada ciclo (`ligada`); o 503 `RETORNO_INDISPONIVEL` em pleno envio a desliga na hora, sem
  // esperar a sessão re-renderizar (senão o `baixarPacote` do mesmo ciclo ainda chamaria o GET das conclusões).
  const sincronizador = useMemo(
    () =>
      criarSincronizador(repositorio, usuarioId, {
        ligada: () => retornoRef.current,
        aoDesligar: () => {
          retornoRef.current = false;
        },
      }),
    [repositorio, usuarioId],
  );
  // A mídia tem fila e trava próprias: um vídeo grande nunca segura o envio das séries.
  const enviador = useMemo(
    () =>
      new EnviadorDeMidias(repositorio, (midia) => meu(() => enviarMidiaDoAparelho(midia)), {
        ligada: () => retornoRef.current,
        aoDesligar: () => {
          retornoRef.current = false;
        },
        aoMudar: () => void repositorio.listarMidias().then(trocarMidias, () => undefined),
      }),
    [repositorio, trocarMidias, meu],
  );
  const [doServidor, setDoServidor] = useState<RegistroLocal[]>([]);
  const [semanaDoAparelho, setSemanaDoAparelho] = useState(false);
  const semanasPedidas = useRef(new Set<string>());
  const [cargas, setCargas] = useState<Record<string, number>>({});
  // O digitado: o ref é a fonte da verdade (quem salva ao ir para o fundo lê na hora, sem esperar o desenho) e o estado acompanha.
  const [rascunhos, setRascunhos] = useState<RascunhosDeSerie>({});
  const rascunhosRef = useRef<RascunhosDeSerie>({});
  const rascunhosLidos = useRef<Promise<void>>(Promise.resolve());
  const ultimaDigitacao = useRef('');
  const trocarRascunhos = useCallback((mudar: (antes: RascunhosDeSerie) => RascunhosDeSerie) => {
    rascunhosRef.current = mudar(rascunhosRef.current);
    setRascunhos(rascunhosRef.current);
  }, []);
  // O que a pessoa já digitou antes de a leitura chegar vale mais que o lido (ver `salvarRascunhoDaSerie`).
  useEffect(() => {
    let vivo = true;
    rascunhosLidos.current = repositorio.lerRascunhosDeSerie().then((lidos) => { if (vivo) trocarRascunhos((agora) => ({ ...lidos, ...agora })); }, () => undefined);
    return () => { vivo = false; };
  }, [repositorio, trocarRascunhos]);
  const salvarRascunhoDaSerie = useCallback((ref: ReferenciaDaSerie, mudanca: MudancaDoRascunho | null) => {
    const chave = chaveDoRascunhoDaSerie(ref);
    // Sempre depois da última: o instante é a identidade do rascunho em `registrarPreenchida`.
    const em = proximoInstante(new Date(), ultimaDigitacao.current || null);
    ultimaDigitacao.current = em;
    // Atualiza antes de gravar: esperar o aparelho devolveria o número antigo à caixa (o mesmo B1 do `valorPendente`).
    trocarRascunhos((antes) => aplicarRascunho(antes, chave, mudanca, em));
    // Gravação que falhou deixa o número só na memória: a web não pode recarregar enquanto não gravar.
    repositorio.salvarRascunhoDeSerie(chave, mudanca, em).then(() => naoGravados.delete(chave), () => naoGravados.add(chave));
  }, [repositorio, trocarRascunhos]);
  const descartarRascunhos = useCallback(async (chaves: readonly string[]) => {
    trocarRascunhos((antes) => chaves.reduce((mapa, c) => aplicarRascunho(mapa, c, null, ''), antes));
    for (const c of chaves) await repositorio.salvarRascunhoDeSerie(c, null, '');
  }, [repositorio, trocarRascunhos]);
  // Depois de gravar a série: sai o rascunho dela que existia antes; o digitado durante a gravação fica.
  const esquecerGravados = useCallback((gravada: Pick<ReferenciaDaSerie, 'planoVersaoId' | 'serieUid' | 'data'>, existiam: RascunhosDeSerie) => {
    trocarRascunhos((agora) => {
      const daSerie = semRascunhosDaSerie(existiam, gravada);
      return daSerie === existiam ? agora : Object.fromEntries(Object.entries(agora).filter(([c, x]) => c in daSerie || existiam[c] !== x));
    });
  }, [trocarRascunhos]);

  // Placas por exercício (D5): o ref é a fonte da verdade (chamadas seguidas não partem de um estado velho) e o estado
  // acompanha. Toda mudança espera a leitura do aparelho, para não pisar no que estava guardado.
  // shortcut: as mudanças ainda não enviadas saem na sessão recusada (não entram na fila retida); reter se o aluno perder a escolha com frequência.
  const [placas, setPlacas] = useState<PlacasSalvas>(SEM_PLACAS);
  const placasRef = useRef<PlacasSalvas>(SEM_PLACAS);
  const placasLidas = useRef<Promise<void>>(Promise.resolve());
  const trocarPlacas = useCallback((novas: PlacasSalvas) => {
    if (novas === placasRef.current) return;
    placasRef.current = novas;
    setPlacas(novas);
    repositorio.salvarPlacas(novas).catch(() => undefined);
  }, [repositorio]);
  useEffect(() => {
    placasLidas.current = repositorio.lerPlacas().then(lerPlacasSalvas, () => SEM_PLACAS).then((lidas) => {
      placasRef.current = lidas;
      setPlacas(lidas);
    });
  }, [repositorio]);
  // Um envio por vez; mudança feita durante o envio pede outra volta. Sem conexão para; erro passageiro deixa o pendente na fila.
  const enviandoPlacas = useRef(false);
  const placasDeNovo = useRef(false);
  const enviarPlacas = useCallback(async () => {
    if (enviandoPlacas.current) {
      placasDeNovo.current = true;
      return;
    }
    enviandoPlacas.current = true;
    try {
      await placasLidas.current;
      do {
        placasDeNovo.current = false;
        for (const p of placasRef.current.pendentes) {
          let resposta: PlacasDoExercicio | null = null;
          try {
            resposta = await meu(() => guardarPlacasDoAluno(p.exercicioId, corpoDoPendente(p)));
          } catch (erro) {
            // Sem conexão: os outros também falhariam. Outro erro passageiro (409, 5xx): este fica e o próximo segue.
            if (!(erro instanceof ErroApi) || erro.semConexao) return;
            if (!RECUSAS_DEFINITIVAS.includes(erro.status)) continue;
          }
          trocarPlacas(aposEnvio(placasRef.current, p, resposta));
        }
      } while (placasDeNovo.current);
    } finally {
      enviandoPlacas.current = false;
    }
  }, [trocarPlacas, meu]);
  // Manda o que ficou e lê o do servidor (o mais novo vence). Sem conexão ou erro, fica com o do aparelho.
  const baixarPlacas = useCallback(async () => {
    await enviarPlacas();
    try {
      const doServidor = await meu(() => placasDoAluno());
      await placasLidas.current;
      trocarPlacas(fundirDoServidor(placasRef.current, doServidor));
    } catch {
      // Fica como está.
    }
  }, [enviarPlacas, trocarPlacas, meu]);
  const definirPlacas = useCallback(async (exercicioId: string, mudanca: MudancaDePlacas): Promise<ResultadoDasPlacas> => {
    if (!exercicioId) return { ok: false, problema: 'Exercício sem cadastro na biblioteca.' };
    const problema = mudanca.pesoDaPlacaKg === undefined ? null : erroDoPesoDaPlaca(mudanca.pesoDaPlacaKg);
    if (problema) return { ok: false, problema };
    await placasLidas.current;
    trocarPlacas(definirNoAparelho(placasRef.current, exercicioId, mudanca, new Date()));
    void enviarPlacas();
    return { ok: true };
  }, [trocarPlacas, enviarPlacas]);

  // Aparelhos (E1 1C): o repositório é a fonte (o envio também a muda); o estado só a espelha. Sem conexão fica o salvo.
  const [aparelhos, setAparelhos] = useState<AparelhoLocal[]>([]);
  const baixarAparelhos = useCallback(async () => {
    try {
      const doServidor = await meu(() => aparelhosDoAluno());
      setAparelhos(await repositorio.alterarAparelhos((a) => fundirAparelhos(a, doServidor)));
    } catch {
      // Fica como está.
    }
  }, [repositorio, meu]);

  const [envio, setEnvio] = useState<EstadoEnvio>('ocioso');
  const [mensagemEnvio, setMensagemEnvio] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const falhasSeguidas = useRef(0);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const montado = useRef(true);

  const recarregarRegistros = useCallback(
    () => Promise.all([
      repositorio.listar().then(setRegistros),
      repositorio.listarMobilidade().then(setMobilidadeLocal),
      repositorio.listarSessoesConcluidas().then(setConclusoesLocais),
      repositorio.listarAgua().then(setAguaLocal),
      repositorio.listarMarcacoesDaDieta().then((l) => { if (!gravandoMarcacao.current) setMarcacoesLocais(l); }),
      repositorio.lerPreferenciaDeMarcacao().then((p) => { if (!gravandoMarcacao.current) setPreferenciaLocal(p); }),
      repositorio.listarNotas().then(setNotasLocais),
      repositorio.listarMidias().then(setMidiasLocais),
      repositorio.lerAparelhos().then(setAparelhos),
      repositorio.listarCardios().then(setCardiosLocais),
    ]).then(() => undefined),
    [repositorio],
  );

  // Fotos e vídeo do treino que já podem ir (a sessão concluída foi aceita). Nunca falha para fora.
  const enviarMidias = useCallback(async () => {
    await enviador.enviarPendentes().catch(() => 0);
    await repositorio.listarMidias().then(trocarMidias, () => undefined);
  }, [enviador, repositorio, trocarMidias]);

  // Mobilidade vigente: 404 = o aluno não tem (some do aparelho); sem conexão ou erro = segue com a última salva.
  const baixarMobilidade = useCallback(async () => {
    try {
      // A pasta vai junto da versão no aparelho: a tela não oferece o plano anterior nem sem internet (`travadoPelaConclusao`).
      const { mobilidade: versao, pastaConcluidaEm, pastaAtual } = await meu(() => mobilidadeAluno());
      const nova: MobilidadeDoAluno = { ...versao, pastaConcluidaEm, pastaAtual };
      await repositorio.salvarMobilidade(nova);
      setMobilidade(nova);
    } catch (erro) {
      if (erro instanceof ErroApi && erro.status === 404) {
        await repositorio.salvarMobilidade(null);
        setMobilidade(null);
      }
    }
  }, [repositorio, meu]);

  // Demonstrações dos exercícios do plano: sem conexão ou erro, segue com a última lista salva (a imagem própria some,
  // as fotos do catálogo ficam no cache de disco do aparelho); com resposta, a lista nova substitui a antiga.
  const baixarDemonstracoes = useCallback(async () => {
    try {
      const nova = await meu(() => demonstracoesDoAluno());
      await repositorio.salvarDemonstracoes(nova);
      setDemonstracoes(nova);
      // Vídeo trocado, removido ou fora do plano: a cópia sai do aparelho.
      void conciliarVideosGuardados(usuarioId, nova.flatMap((d) => (d.videoProprio ? [d.videoProprio.videoId] : [])));
    } catch {
      // Mantém a última lista.
    }
  }, [repositorio, meu, usuarioId]);

  // Itens de mobilidade que o servidor já tem (60 dias para trás e para frente, a janela que ele aceita): só leitura.
  // Sem conexão ou erro, a tela segue com o que está no aparelho.
  const baixarMarcasDeMobilidade = useCallback(async () => {
    try {
      const hoje = hojeIso();
      setMarcasDoServidor(await meu(() => registrosMobilidadeDoAluno(somarDias(hoje, -60), somarDias(hoje, 60))));
    } catch {
      // Fica como está.
    }
  }, [meu]);

  // Água que o servidor já tem (os 60 dias que ele aceita, até hoje de Brasília): só leitura, em memória. Sem conexão ou
  // erro, a tela segue com o que está no aparelho.
  const baixarAgua = useCallback(async () => {
    try {
      const hoje = hojeDoCiclo();
      setAguaDoServidor(await meu(() => aguaDoAluno(somarDias(hoje, -60), hoje)));
    } catch {
      // Fica como está.
    }
    // Recipientes e meta: guardados no aparelho para a próxima vez sem internet; a escolha ainda LOCAL não é pisada.
    const antes = mudancasNaAgua.current;
    try {
      const doServidor = await meu(() => preferenciaDeAguaDoAluno());
      if (mudancasNaAgua.current !== antes) return;
      await repositorio.guardarPreferenciaDeAguaDoServidor({ recipientes: doServidor.recipientes, metaMl: doServidor.metaMl, metaDoTreinadorMl: doServidor.metaDoTreinadorMl ?? null });
      const guardada = await repositorio.lerPreferenciaDeAgua();
      if (mudancasNaAgua.current === antes && guardada) setPreferenciaDeAguaLocal(guardada);
    } catch {
      // Fica com a do aparelho (ou a de fábrica).
    }
  }, [repositorio, meu]);

  // Marcação da dieta que o servidor já tem (60 dias, até hoje de Brasília) e a preferência dele: só leitura, em memória. Sem
  // conexão ou erro, a tela segue com o aparelho. Nada do conteúdo vai a log.
  const baixarMarcacoes = useCallback(async () => {
    try {
      const hoje = hojeDaMarcacao();
      const r = await meu(() => marcacoesDaDietaDoAluno(somarDias(hoje, -60), hoje));
      setMarcacoesDoServidor(r.dias);
      setAtivaDoServidor(r.ativa);
    } catch {
      // Fica como está.
    }
  }, [meu]);

  // Cardios que o servidor já tem (60 dias, até hoje de Brasília): só leitura, em memória. Sem conexão, erro ou rota ainda
  // inexistente, a tela segue com o aparelho.
  const baixarCardios = useCallback(async () => {
    try {
      const hoje = hojeDoCiclo();
      setCardiosRemotos(cardiosLidosDoServidor(await meu(() => cardiosDoAluno(somarDias(hoje, -60), hoje))));
    } catch {
      // Fica como está.
    }
  }, [meu]);

  // Treinos concluídos que o servidor já tem (os 12 meses do mapa, `periodoDasConclusoes`) e o total do histórico: só
  // leitura, em memória, UMA chamada para o app todo (o mapa de treinos lê daqui, não busca de novo). Com a chave desligada
  // NUNCA chama a rota. Falha não é erro para o aluno: segue com o último, e a tentativa conta como lida (o mapa não fica
  // esperando para sempre sem internet).
  const baixarSessoesConcluidas = useCallback(async () => {
    if (!retornoRef.current) return;
    try {
      const { de, ate } = periodoDasConclusoes(hojeIso());
      const resposta = await meu(() => sessoesConcluidasDoAluno(de, ate));
      setConclusoesDoServidor(resposta.sessoes);
      setTotalDoServidor(resposta.totalConcluidos);
    } catch {
      // Fica como está.
    }
    setConclusoesLidas(true);
  }, [meu]);

  // "Última vez" das notas: o cache do servidor, lido de novo a cada abertura e depois de enviar. Sem conexão, rota ainda inexistente
  // (servidor antigo) ou chave desligada, segue com o último guardado no aparelho. O texto da nota nunca vai a log.
  const baixarUltimasNotas = useCallback(async () => {
    if (!retornoRef.current) return;
    try {
      const { ultimas } = await meu(() => ultimasNotasDoAluno());
      await repositorio.salvarUltimasNotas(ultimas);
      setUltimasNotas(ultimas);
    } catch {
      // Fica como está.
    }
    // O "Visto" do treinador em cada nota (só as do próprio aluno; o servidor decide pela sessão).
    try {
      const hoje = hojeDoCiclo();
      const { notas } = await meu(() => notasDeExercicioDoAluno(somarDias(hoje, -13), hoje));
      setNotasDoServidor(notas);
    } catch {
      // Fica como está.
    }
  }, [repositorio, meu]);

  // Chave ligada (abertura ou retomada): as conclusões LOCAL anteriores à janela que o servidor aceita (hoje de Brasília
  // - 60) saem da fila sem envio. Ficaram presas com a chave desligada e virariam falha que "Tentar de novo" nunca resolve.
  // Desligada, nada sai: elas ficam como estão até a chave voltar.
  const descartarConclusoesForaDaJanela = useCallback(async () => {
    if (!retornoRef.current) return;
    await repositorio.descartarSessoesConcluidasAntesDe(inicioDaJanelaDeConclusao(hojeDoCiclo())).catch(() => 0);
  }, [repositorio]);

  // Séries já no servidor, por semana (segunda a domingo). Só leitura: nada disso entra na fila nem no repositório, a não
  // ser a semana atual guardada para abrir sem internet (a mesma cópia que o "Sua semana" já usava). `desde` alarga a
  // busca para trás numa chamada só (o período do plano, para as datas das divisões).
  const carregarSemanaDoServidor = useCallback(async (data: string, forcar = false, desde?: string) => {
    const { inicio: inicioDaData, fim } = periodoDaSemana(data);
    const inicio = desde && desde < inicioDaData ? periodoDaSemana(desde).inicio : inicioDaData;
    const semanaAtual = periodoDaSemana(hojeIso());
    const semanas: string[] = [];
    for (let s = inicio; s <= fim; s = somarDias(s, 7)) semanas.push(s);
    if (!forcar && semanas.every((s) => semanasPedidas.current.has(s))) return;
    for (const s of semanas) semanasPedidas.current.add(s);
    const temAtual = semanas.includes(semanaAtual.inicio);
    try {
      const dias = await meu(() => historicoAluno(inicio, fim));
      setDoServidor((antes) => trocarPeriodo(antes, inicio, fim, registrosDoServidor(dias)));
      if (temAtual) {
        setSemanaDoAparelho(false);
        const daSemana = dias.filter((d) => d.data >= semanaAtual.inicio && d.data <= semanaAtual.fim);
        await repositorio.salvarHistoricoSemana({ inicio: semanaAtual.inicio, dias: daSemana }).catch(() => undefined);
      }
    } catch {
      // Sem conexão ou erro: tenta de novo na próxima vez que alguém pedir; a semana atual sai da cópia do aparelho.
      for (const s of semanas) semanasPedidas.current.delete(s);
      if (!temAtual) return;
      setSemanaDoAparelho(true);
      const salvo = await repositorio.lerHistoricoSemana().catch(() => null);
      if (salvo?.inicio === semanaAtual.inicio) {
        setDoServidor((antes) => trocarPeriodo(antes, semanaAtual.inicio, semanaAtual.fim, registrosDoServidor(salvo.dias)));
      }
    }
  }, [repositorio, meu]);

  // A versão nova que ficou esperando o treino acabar entra do próprio aparelho: sem resposta da API, ou quando o aluno
  // tenta começar outro treino (aí o já concluído não segura mais).
  const trocarVersaoRetida = useCallback(async (semFolga = false) => {
    const salvo = (await repositorio.lerPacote())?.pacote;
    if (!salvo?.retencao) return;
    const { retencao, ...resto } = salvo;
    const [registros, inicios, conclusoes, cardio] = await Promise.all([
      repositorio.listar(), repositorio.lerIniciosDoTreino(), repositorio.listarSessoesConcluidas(), repositorio.lerCardioEmAndamento(),
    ]);
    const novo = pacoteParaGuardar({ salvo, novo: { ...resto, treino: retencao.treino }, andamento: { registros, inicios, conclusoes, cardio, rascunhos: rascunhosRef.current }, hoje: hojeIso(), agora: new Date(), semFolga });
    if (novo.retencao) return;
    await repositorio.salvarPacote(novo);
    setPacote(await repositorio.lerPacote());
  }, [repositorio]);

  /** "Começar treino": com a versão nova já no aparelho, a antiga só termina o começado. `null` = pode começar. */
  const recusaDeComecar = useCallback((sessaoUid: string, data: string): string | null => {
    const p = pacote?.pacote;
    if (podeGravarNoTreino(p, { planoVersaoId: p?.treino?.versaoId, sessaoUid, data })) return null;
    void trocarVersaoRetida(true).catch(() => undefined);
    return SO_TERMINAR;
  }, [pacote, trocarVersaoRetida]);

  const ultimoDownload = useRef(0);
  const baixarPacote = useCallback(async () => {
    ultimoDownload.current = Date.now();
    // As conclusões não dependem do pacote: começam juntas (o mapa do Início espera por elas) e nunca falham para fora.
    const conclusoes = baixarSessoesConcluidas();
    const ultimas = baixarUltimasNotas();
    const doServidor = baixarPlacas();
    const dosAparelhos = baixarAparelhos();
    try {
      const recebido = await meu(() => painelAluno());
      // No meio do treino a versão em uso fica: trocar agora some com as séries já marcadas (`dominio/pacoteNoTreino`).
      const [salvo, registros, inicios, conclusoes, cardio] = await Promise.all([
        repositorio.lerPacote(), repositorio.listar(), repositorio.lerIniciosDoTreino(), repositorio.listarSessoesConcluidas(), repositorio.lerCardioEmAndamento(),
      ]);
      const novo = pacoteParaGuardar({ salvo: salvo?.pacote ?? null, novo: recebido, andamento: { registros, inicios, conclusoes, cardio, rascunhos: rascunhosRef.current }, hoje: hojeIso(), agora: new Date() });
      await repositorio.salvarPacote(novo);
      if(novo.atualizacao)await atualizarAtualizacao(novo.atualizacao);
      // Pacote num formato que este app não lê não entra: aqui volta o anterior, e a marca diz para atualizar o app.
      const guardado = await repositorio.lerPacote();
      setPacote(guardado);
      // A marca vem depois da leitura: `lerPacote` também a põe quando o guardado já não é legível.
      setPacoteRecusado(await repositorio.lerPacoteRecusado());
      setErroPacote(null);
      atualizarMarca(novo.marca);
      await baixarMobilidade();
      await baixarDemonstracoes();
      await baixarMarcasDeMobilidade();
      await baixarAgua();
      await baixarMarcacoes();
      await baixarCardios();
      await carregarSemanaDoServidor(hojeIso(), true, desdeDoPlano(guardado?.pacote.treino?.inicio ?? null));
    } catch (erro) {
      // Falhou: a próxima volta ao app tenta de novo, sem esperar o intervalo.
      ultimoDownload.current = 0;
      // A trava do contrato chegou antes do perfil: busca o /eu para a tela de assinar aparecer (sem esperar o `cliente`).
      if (ehContratoPendente(erro)) void recarregarPerfil().catch(() => undefined);
      // Sem conexão: segue com o pacote salvo. Sem pacote salvo, a tela explica.
      if (!(erro instanceof ErroApi && erro.semConexao)) setErroPacote(erro);
      else setErroPacote((atual: unknown) => atual ?? erro);
      await trocarVersaoRetida().catch(() => undefined);
      await carregarSemanaDoServidor(hojeIso(), true);
    }
    await conclusoes;
    await ultimas;
    await doServidor;
    await dosAparelhos;
  }, [baixarAparelhos, repositorio, atualizarMarca, atualizarAtualizacao, baixarMobilidade, baixarDemonstracoes, baixarMarcasDeMobilidade, baixarAgua, baixarMarcacoes, baixarCardios, baixarSessoesConcluidas, baixarUltimasNotas, baixarPlacas, carregarSemanaDoServidor, recarregarPerfil, trocarVersaoRetida, meu]);

  const sincronizar = useCallback(async () => {
    if (espera.current) {
      clearTimeout(espera.current);
      espera.current = null;
    }
    setEnvio('enviando');
    // As mudanças de placas têm fila própria e nunca seguram as séries.
    void enviarPlacas();
    const jaEnviando = sincronizador.emAndamento;
    const r = await sincronizador.sincronizar();
    await recarregarRegistros();
    // O que vem depois é de quem começou o envio: senão o plano baixaria duas vezes (a resposta do lote é uma "volta").
    if (jaEnviando) return;
    if (r.tipo === 'ok' || r.tipo === 'emAndamento') {
      falhasSeguidas.current = 0;
      setEnvio('ocioso');
      setMensagemEnvio(null);
      // Depois de enviar, atualiza o plano (o treinador pode ter publicado versão nova).
      if (r.tipo === 'ok' && r.enviados > 0) void baixarPacote();
      // A conclusão aceita libera a mídia dela; fila e trava próprias, sem esperar.
      if (r.tipo === 'ok') void enviarMidias();
    } else if (r.tipo === 'semConexao') {
      setEnvio('semConexao');
      const [series, mobilidade, conclusoes, agua, notas, marcacoes, preferencia, preferenciaDeAgua, dosAparelhos, cardios] = await Promise.all([
        repositorio.pendentes(1),
        repositorio.pendentesMobilidade(1),
        // Chave desligada: a conclusão (e a nota) na fila não é pendência (não é enviada) e não pede nova tentativa.
        retornoRef.current ? repositorio.pendentesSessoesConcluidas(1) : Promise.resolve([]),
        repositorio.pendentesAgua(1),
        retornoRef.current ? repositorio.pendentesNotas(1) : Promise.resolve([]),
        repositorio.pendentesMarcacoesDaDieta(1),
        repositorio.lerPreferenciaDeMarcacao(),
        repositorio.lerPreferenciaDeAgua(),
        repositorio.lerAparelhos(),
        repositorio.pendentesCardios(1),
      ]);
      const dores = await repositorio.pendentesDor();
      // Depois de sair da tela do aluno não há nova tentativa: a fila sai quando o dono voltar.
      if (!montado.current) return;
      if (dosAparelhos.some((a) => a.situacao === 'LOCAL') || series.length || mobilidade.length || conclusoes.length || agua.length || notas.length || marcacoes.length || preferencia?.situacao === 'LOCAL' || preferenciaDeAgua?.situacao === 'LOCAL' || cardios.length || dores.length) {
        const ms = ESPERAS_MS[Math.min(falhasSeguidas.current, ESPERAS_MS.length - 1)];
        falhasSeguidas.current++;
        espera.current = setTimeout(() => void sincronizar(), ms);
      }
    } else {
      setEnvio('erro');
      setMensagemEnvio(r.mensagem);
    }
  }, [sincronizador, repositorio, recarregarRegistros, baixarPacote, enviarMidias, enviarPlacas]);

  /** O treinador pode ter publicado com o app aberto. Quem acabou de baixar (envio, abertura) não baixa de novo. */
  const atualizarPlano = useCallback(async () => {
    if (Date.now() - ultimoDownload.current >= INTERVALO_ENTRE_DOWNLOADS_MS) await baixarPacote();
  }, [baixarPacote]);
  /** App de volta à frente ou internet de volta: primeiro envia (o envio já baixa), depois baixa se ainda não baixou. */
  const aoVoltar = useCallback(() => void sincronizar().finally(() => void atualizarPlano()), [sincronizar, atualizarPlano]);

  // Liga/desliga a chave. Na abertura quem baixa as conclusões é o `baixarPacote`; aqui só quando a chave vira `true`
  // depois (o /eu chegou com a sessão já aberta offline, ou voltou a ligar): baixa as conclusões do servidor e retoma o
  // envio das que ficaram LOCAL enquanto estava desligada. Declarado antes do efeito da abertura para o ref já estar certo.
  const montou = useRef(false);
  useEffect(() => {
    const virouLigada = retornoHabilitado && !retornoRef.current;
    retornoRef.current = retornoHabilitado;
    if (virouLigada && montou.current) {
      void baixarSessoesConcluidas();
      // Em callback de promessa (lint do React 19). Primeiro descarta o que saiu da janela de 60 dias; depois duas
      // passadas: se já havia um envio em andamento, ele pulou as conclusões (chave desligada quando começou) e a
      // primeira chamada só devolve esse; a segunda as envia.
      void descartarConclusoesForaDaJanela().then(() => sincronizar()).then(() => sincronizar());
    }
    montou.current = true;
  }, [retornoHabilitado, baixarSessoesConcluidas, descartarConclusoesForaDaJanela, sincronizar]);

  // Saiu da trava do contrato (assinou, ou a equipe cancelou ou prorrogou): o pacote baixado durante ela deu 403; baixa de
  // novo na hora, para o plano voltar junto com o menu (assinar libera na hora, D5).
  const estavaTravado = useRef(contratoPendenteVencido);
  useEffect(() => {
    const saiu = estavaTravado.current && !contratoPendenteVencido;
    estavaTravado.current = contratoPendenteVencido;
    if (saiu) void baixarPacote();
  }, [contratoPendenteVencido, baixarPacote]);

  // Abertura: confere a fila que uma sessão recusada deixou (vencida = apagada; dentro do prazo = volta a ser a fila
  // normal deste usuário), lê o aparelho e depois tenta baixar o pacote e enviar o que ficou.
  useEffect(() => {
    let vivo = true;
    repositorio.descartarFilaRetidaVencida().then(async (situacao) => {
      // Celular: os arquivos de foto e vídeo da fila vencida saem com ela.
      if (situacao === 'vencida' && Platform.OS !== 'web') await apagarTodasAsMidiasLocais(usuarioId);
      return repositorio.retomarFilaRetida();
    }).catch(() => undefined)
      .then(() => descartarConclusoesForaDaJanela())
      // O que ficou como falha por pasta concluída volta para a fila sozinho, só aqui na abertura (D6 revista em 29/12).
      // Depois do descarte, e sem a conclusão fora da janela: nada volta para ser apagado sem aviso.
      .then(() => repositorio.reenviarRecusadosDaPastaConcluida(inicioDaJanelaDeConclusao(hojeDoCiclo()))).catch(() => undefined)
      .then(() => Promise.all([repositorio.lerPacote(), repositorio.listar(), repositorio.lerCargasDeTrabalho(),repositorio.lerAtualizacao(),repositorio.lerMobilidade(),repositorio.listarMobilidade(),repositorio.lerDemonstracoes(),repositorio.listarSessoesConcluidas(),repositorio.lerIniciosDoTreino(),repositorio.listarAgua(),repositorio.listarMarcacoesDaDieta(),repositorio.lerPreferenciaDeMarcacao(),
        // Junto: o que ficou digitado é salvo logo depois e precisa saber se a máquina divide o peso.
        repositorio.lerAparelhos().catch((): AparelhoLocal[] => [])])).then(
      async (lidos) => [...lidos, await repositorio.lerPacoteRecusado()] as const,
    ).then(
      ([p, r, c, a, m, ml, dem, cl, ini, ag, mc, pf, ap, recusado]) => {
        if (!vivo) return;
        setPacoteRecusado(recusado);
        setAguaLocal(ag);
        // O toque do aluno durante a leitura inicial vence: a leitura do aparelho não o sobrescreve.
        if (!gravandoMarcacao.current) { setMarcacoesLocais(mc); setPreferenciaLocal(pf); }
        setConclusoesLocais(cl);
        setInicios(ini);
        void repositorio.listarNotas().then(setNotasLocais, () => undefined);
        void repositorio.lerPreferenciaDeAgua().then((pa) => vivo && pa && !mudancasNaAgua.current && setPreferenciaDeAguaLocal(pa), () => undefined);
        void repositorio.listarMidias().then(setMidiasLocais, () => undefined);
        setAparelhos(ap);
        void repositorio.listarCardios().then(setCardiosLocais, () => undefined);
        void repositorio.lerCardioEmAndamento().then((e) => vivo && setCardioEmAndamento((agora) => agora ?? e), () => undefined);
        void repositorio.lerUltimasNotas().then((u) => vivo && setUltimasNotas((agora) => (agora.length ? agora : u)), () => undefined);
        setPacote(p);
        setMobilidade(m);
        setDemonstracoes(dem);
        setRegistros(r);
        setMobilidadeLocal(ml);
        setCargas(c);
        const atual=a??p?.pacote.atualizacao??null;
        setAtualizacao(atual);
        void reagendarLembretesAtualizacao(usuarioId,atual).catch(()=>undefined);
        setCarregandoAparelho(false);
        void baixarPacote().finally(() => vivo && setCarregando(false));
        void sincronizar();
      },
      () => vivo && setCarregando(false),
    );
    return () => {
      vivo = false;
    };
  }, [repositorio, baixarPacote, sincronizar, descartarConclusoesForaDaJanela, usuarioId]);

  // Rede voltou (o aparelho avisou ou a API respondeu), app voltou para a frente.
  const aoVoltarAtual = useRef(aoVoltar);
  useEffect(() => { aoVoltarAtual.current = aoVoltar; }, [aoVoltar]);
  // Uma assinatura só: na web o NetInfo entrega a quem reassina o estado guardado, que pode ser um "sem rede" já velho.
  useEffect(() => {
    let conectado = true;
    let caiuEm = 0;
    const definir = (agora: boolean) => {
      const voltou = agora && !conectado;
      conectado = agora;
      setOnline(agora);
      if (!voltou) return;
      falhasSeguidas.current = 0;
      aoVoltarAtual.current();
    };
    const cancelarRede = NetInfo.addEventListener((estado) => {
      const agora = estado.isConnected !== false;
      if (!agora && conectado) caiuEm = Date.now();
      definir(agora);
    });
    // O navegador nem sempre avisa a volta. Resposta de pedido que saiu antes da queda não vale (a tela piscaria).
    const cancelarApi = aoResponderApi((saiuEm) => {
      if (!conectado && saiuEm >= caiuEm) definir(true);
    });
    const app = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active') return;
      void conferirConexao();
      aoVoltarAtual.current();
    });
    return () => {
      cancelarRede();
      cancelarApi();
      app.remove();
    };
  }, []);

  const estavaOffline = useRef(sessaoOffline);
  useEffect(() => {
    if (sessaoOffline) estavaOffline.current = true;
    else {
      const voltou = estavaOffline.current;
      estavaOffline.current = false;
      const relogio = setTimeout(() => (voltou ? aoVoltar() : void sincronizar()), 0);
      return () => clearTimeout(relogio);
    }
  }, [sessaoOffline, sincronizar, aoVoltar]);

  // Chave desligada: as conclusões seguem no aparelho e na fila, mas ficam fora da conta (selo, Conta, "Sair", excluir conta).
  const { pendentes: pendentesDaFila, falhasDeConclusao, sessoesConcluidasNoAparelho } = useMemo(
    () => filaVisivel(registros, mobilidadeLocal, conclusoesLocais, retornoHabilitado, aguaLocal, notasLocais, cardiosLocais),
    [registros, mobilidadeLocal, conclusoesLocais, retornoHabilitado, aguaLocal, notasLocais, cardiosLocais],
  );

  // A marcação da dieta e o aparelho pendentes também contam (selo, laço de 60 s, aviso do "Sair").
  const pendentes = pendentesDaFila + marcacoesLocais.filter((r) => r.situacao === 'LOCAL').length + aparelhos.filter((a) => a.situacao === 'LOCAL').length;

  // Mídia esperando: tenta de novo a cada 60 s (as esperas de cada item decidem quem vai de fato).
  const temMidiaNaFila = retornoHabilitado && midiasLocais.some((m) => m.estado === 'aguardando' || m.estado === 'enviando');
  useEffect(() => {
    if (!temMidiaNaFila) return;
    const relogio = setInterval(() => void enviarMidias(), INTERVALO_COM_PENDENCIA_MS);
    return () => clearInterval(relogio);
  }, [temMidiaNaFila, enviarMidias]);

  useEffect(() => {
    if (!pendentes) return;
    const relogio = setInterval(() => void sincronizar(), INTERVALO_COM_PENDENCIA_MS);
    return () => clearInterval(relogio);
  }, [pendentes, sincronizar]);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      if (espera.current) clearTimeout(espera.current);
    };
  }, []);

  // Ao sair da conta, os dados deste aluno saem do aparelho (o painel de sair avisa se havia pendência). Quando é o
  // servidor que recusa a sessão, sai tudo o que é dado sensível (plano, dieta, mobilidade, rascunhos, fotos locais...)
  // e fica só a fila de registros ainda não enviados, para o mesmo aluno enviar ao entrar de novo (`DIAS_FILA_RETIDA`).
  useEffect(
    () =>
      sessao.aoSair((id, motivo) => limparDadosDoAluno(id, motivo, id === repositorio.usuarioId ? repositorio : undefined), true),
    [sessao, repositorio],
  );

  // Web: apaga do IndexedDB a mídia deste aluno que a fila já não pede.
  useEffect(() => {
    const emUso = async () => (await repositorio.listarMidias()).filter((m) => m.estado !== 'enviada').map((m) => m.uriLocal);
    void conciliarMidiasLocais(usuarioId, emUso).catch(() => undefined);
  }, [repositorio, usuarioId]);

  // Trocou de usuário ou saiu da área do aluno: fecha a conexão do banco (reabre sozinho se voltar a ser usado).
  useEffect(() => () => void repositorio.fechar(), [repositorio]);

  const envioAgendado = useRef<ReturnType<typeof setTimeout> | null>(null);
  // As máquinas e o plano de agora, para a marca "Máquina sem esse ajuste" sair igual no ✓ e na série salva sozinha.
  const paraMarcar = useRef<{ aparelhos: AparelhoLocal[]; treino: PacoteSalvo['pacote']['treino'] | null }>({ aparelhos: [], treino: null });
  useEffect(() => { paraMarcar.current = { aparelhos, treino: pacote?.pacote.treino ?? null }; }, [aparelhos, pacote]);
  // O que já está concluído (deste aparelho ou do servidor), lido na hora por quem salva sozinho.
  const registrosRef = useRef<RegistroLocal[]>([]);
  useEffect(() => { registrosRef.current = fundirComServidor(registros, doServidor); }, [registros, doServidor]);
  const registrar = useCallback(
    async (dados: DadosRegistro) => {
      // Marcar em data futura nunca vale (a conclusão a recusa); desmarcar vale, para mover o treino de volta a hoje.
      if (dados.concluida && dados.data > hojeIso()) throw new Error('Não dá para marcar série em data futura.');
      if (dados.concluida && !podeGravarNoTreino(pacote?.pacote, dados)) throw new ErroApi(409, 'PLANO_NOVO', SO_TERMINAR);
      const existiam = rascunhosRef.current;
      const antes = registrosRef.current.find((r) => r.concluida && r.planoVersaoId === dados.planoVersaoId && r.serieUid === dados.serieUid && r.data === dados.data);
      const registro = await repositorio.registrar(comMarcaDeSemDivisao(dados, paraMarcar.current.aparelhos, paraMarcar.current.treino, antes?.montagem));
      // O repositório já apagou o rascunho da série; aqui só o estado da tela o acompanha.
      esquecerGravados(dados, existiam);
      // A primeira série feita do treino marca o início (só no aparelho, uma vez); falha aqui não atrapalha o registro.
      // Com a chave desligada nada é gravado (o app fica como era); ligada no meio do treino, o início só falta.
      if (dados.concluida && retornoRef.current) {
        const chave = chaveDoInicioDoTreino(dados.planoVersaoId, dados.sessaoUid, dados.data);
        await repositorio
          .marcarInicioDoTreino(chave, registro.alteradoEm)
          .then((instante) => setInicios((antes) => (antes[chave] ? antes : { ...antes, [chave]: instante })))
          .catch(() => undefined);
      }
      await recarregarRegistros();
      if (envioAgendado.current) clearTimeout(envioAgendado.current);
      envioAgendado.current = setTimeout(() => void sincronizar(), ESPERA_APOS_GRAVAR_MS);
      return registro;
    },
    [repositorio, recarregarRegistros, sincronizar, esquecerGravados, pacote],
  );

  const salvarPreenchidas = useCallback(
    async (quais: (ref: ReferenciaDaSerie, r: RascunhoDaSerie) => boolean = () => true, revisadas = false): Promise<SerieSalva[]> => {
      const existiam = rascunhosRef.current;
      const hoje = hojeIso();
      const feita = (ref: ReferenciaDaSerie) => registrosRef.current.some((r) => r.concluida && r.planoVersaoId === ref.planoVersaoId && r.serieUid === ref.serieUid && r.data === ref.data);
      const alvos = digitadas(existiam, feita, (ref, r) => ref.data <= hoje && quais(ref, r)).filter((s) => revisadas || s.situacao === 'COMPLETA');
      // Todas entram na fila do aparelho agora, sem esperar uma pela outra: a página pode estar fechando.
      const salvas = (await Promise.all(alvos.map(async (s): Promise<SerieSalva | null> => {
        const preenchida = registroDaPreenchida(s.chave, s.rascunho, (id) => placasDe(placasRef.current.porExercicio, id));
        const dados = preenchida && comMarcaDeSemDivisao(preenchida, paraMarcar.current.aparelhos, paraMarcar.current.treino);
        // Falhou ao gravar: o rascunho continua no aparelho e a próxima vez tenta de novo.
        const registro = dados && podeGravarNoTreino(pacote?.pacote, dados) && await repositorio.registrarPreenchida(dados, { chave: s.chave, em: s.rascunho.em }).catch(() => null);
        if (!registro) return null;
        esquecerGravados(registro, existiam);
        // Série com etapas: a etapa só com o peso (ou com número inválido) continua digitada.
        const resto = s.rascunho.etapas?.filter((e) => !registro.etapas?.some((g) => g.posicao === e.posicao)) ?? [];
        if (resto.length) salvarRascunhoDaSerie(referenciaDaChave(s.chave)!, { etapas: resto, gravacao: null, contexto: s.rascunho.contexto });
        return { ...s, registro };
      }))).filter((s): s is SerieSalva => s !== null);
      if (salvas.length) {
        // Indo para o fundo não há 2 s para esperar: o envio sai já.
        if (envioAgendado.current) clearTimeout(envioAgendado.current);
        if (AppState.currentState === 'active') envioAgendado.current = setTimeout(() => void sincronizar(), ESPERA_APOS_GRAVAR_MS);
        else void sincronizar();
        await recarregarRegistros();
      }
      return salvas;
    },
    [repositorio, recarregarRegistros, sincronizar, esquecerGravados, salvarRascunhoDaSerie, pacote],
  );

  // Bloqueou o celular, trocou de app, trocou ou fechou a aba: o preenchido é salvo já. Nunca em `inactive` (a central de
  // notificações do iOS, no meio da digitação). Se o processo morrer antes, o digitado já está no aparelho e a abertura salva.
  useEffect(() => {
    const salvarAgora = () => void salvarPreenchidas((ref, r) => ehDeAgora(ref, r, hojeIso(), new Date()));
    const app = AppState.addEventListener('change', (estado) => { if (estado === 'background') salvarAgora(); });
    const web = Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function';
    if (web) window.addEventListener('pagehide', salvarAgora);
    return () => {
      app.remove();
      if (web) window.removeEventListener('pagehide', salvarAgora);
    };
  }, [salvarPreenchidas]);

  // Abertura: o que ficou digitado quando o app foi morto. Só o treino de agora; o de outro dia espera a revisão do aluno.
  const abriu = useRef(false);
  useEffect(() => {
    if (carregandoAparelho || abriu.current) return;
    abriu.current = true;
    void rascunhosLidos.current.then(() => {
      // Digitado antes de 28/12 não dizia de que treino era: completa pelo plano, se ainda for a mesma versão.
      trocarRascunhos((antes) => comContextoDoPlano(antes, pacote?.pacote.treino ?? null));
      return salvarPreenchidas((ref, r) => ehDeAgora(ref, r, hojeIso(), new Date()));
    });
  }, [carregandoAparelho, pacote, salvarPreenchidas, trocarRascunhos]);

  const mudarAparelhos = useCallback(
    async (mudar: (atuais: AparelhoLocal[]) => AparelhoLocal[]) => {
      const novos = await repositorio.alterarAparelhos(mudar);
      // Já vale para a série gravada logo em seguida, antes de a tela se refazer.
      paraMarcar.current = { ...paraMarcar.current, aparelhos: novos };
      setAparelhos(novos);
      if (envioAgendado.current) clearTimeout(envioAgendado.current);
      envioAgendado.current = setTimeout(() => void sincronizar(), ESPERA_APOS_GRAVAR_MS);
    },
    [repositorio, sincronizar],
  );
  const alterarAparelhos = useCallback((mudar: (atuais: AparelhoLocal[]) => Aparelho[]) => mudarAparelhos((a) => comPendencias(a, mudar(a))), [mudarAparelhos]);
  const resolverConflitoDoAparelho = useCallback((id: string, escolha: 'APARELHO' | 'SERVIDOR') => mudarAparelhos((a) => resolverConflito(a, id, escolha)), [mudarAparelhos]);

  const marcarMobilidade = useCallback(
    async (dados: DadosMobilidade) => {
      await repositorio.registrarMobilidade(dados);
      await recarregarRegistros();
      if (envioAgendado.current) clearTimeout(envioAgendado.current);
      envioAgendado.current = setTimeout(() => void sincronizar(), ESPERA_APOS_GRAVAR_MS);
    },
    [repositorio, recarregarRegistros, sincronizar],
  );

  const marcarAgua = useCallback(
    async (dados: DadosAgua) => {
      await repositorio.registrarAgua(dados);
      await recarregarRegistros();
      if (envioAgendado.current) clearTimeout(envioAgendado.current);
      envioAgendado.current = setTimeout(() => void sincronizar(), ESPERA_APOS_GRAVAR_MS);
    },
    [repositorio, recarregarRegistros, sincronizar],
  );

  const relatarDor = useCallback(
    async (dor: DorRelatada) => {
      await repositorio.registrarDor(dor);
      if (envioAgendado.current) clearTimeout(envioAgendado.current);
      envioAgendado.current = setTimeout(() => void sincronizar(), ESPERA_APOS_GRAVAR_MS);
    },
    [repositorio, sincronizar],
  );

  const gravarDia = useCallback(
    (data: string, refeicoesMarcadas: RefeicaoMarcada[], refeicoes: RefeicaoDoDiaMarcado[]) => {
      // A tela reflete na hora; o aparelho grava em seguida (as gravações do mesmo repositório saem na ordem).
      setMarcacoesLocais((lista) => {
        const anterior = lista.find((r) => r.data === data);
        const novo: MarcacaoDoDiaLocal = { id: anterior?.id ?? '', data, refeicoesMarcadas, refeicoes, alteradoEm: anterior?.alteradoEm ?? '', situacao: 'LOCAL', motivo: null };
        return anterior ? lista.map((r) => (r.data === data ? novo : r)) : [...lista, novo];
      });
      gravandoMarcacao.current++;
      void repositorio
        .registrarMarcacaoDoDia({ data, refeicoesMarcadas, refeicoes })
        .catch(() => undefined)
        .then(() => {
          gravandoMarcacao.current--;
          return gravandoMarcacao.current ? undefined : repositorio.listarMarcacoesDaDieta().then(setMarcacoesLocais);
        })
        .catch(() => undefined);
      if (envioAgendado.current) clearTimeout(envioAgendado.current);
      envioAgendado.current = setTimeout(() => void sincronizar(), ESPERA_APOS_GRAVAR_MS);
    },
    [repositorio, sincronizar],
  );

  const definirAtiva = useCallback(
    (ativa: boolean) => {
      setPreferenciaLocal({ ativa, alteradoEm: new Date().toISOString(), situacao: 'LOCAL' });
      // O valor que o servidor mandou antes já não vale: a escolha nova ganha até a próxima baixa.
      setAtivaDoServidor(null);
      gravandoMarcacao.current++;
      void repositorio
        .gravarPreferenciaDeMarcacao(ativa)
        .then(setPreferenciaLocal)
        .catch(() => undefined)
        .then(() => {
          gravandoMarcacao.current--;
        });
      if (envioAgendado.current) clearTimeout(envioAgendado.current);
      envioAgendado.current = setTimeout(() => void sincronizar(), ESPERA_APOS_GRAVAR_MS);
    },
    [repositorio, sincronizar],
  );

  // Preferência pendente no aparelho ganha do servidor; sem ela, vale a do servidor, depois a do aparelho e, por fim, ligada.
  const ativaDaMarcacao = preferenciaLocal?.situacao === 'LOCAL' ? preferenciaLocal.ativa : (ativaDoServidor ?? preferenciaLocal?.ativa ?? true);
  const diasDaMarcacao = useMemo(() => fundirMarcacoes(marcacoesLocais, marcacoesDoServidor), [marcacoesLocais, marcacoesDoServidor]);
  const marcacaoDaDieta = useMemo<MarcacaoDaDietaDoAluno>(
    () => ({ ativa: ativaDaMarcacao, definirAtiva, diaDaMarcacao: (data) => diaFundido(diasDaMarcacao, data), gravarDia }),
    [ativaDaMarcacao, definirAtiva, diasDaMarcacao, gravarDia],
  );

  const definirPreferenciaDeAgua = useCallback(
    (p: PreferenciaDeAgua) => {
      mudancasNaAgua.current++;
      const minha = mudancasNaAgua.current;
      // A tela reflete na hora; o aparelho grava em seguida e põe na fila.
      // A meta do treinador (só leitura) continua a que o servidor mandou.
      setPreferenciaDeAguaLocal((atual) => ({ recipientes: p.recipientes, metaMl: p.metaMl, metaDoTreinadorMl: atual?.metaDoTreinadorMl, alteradoEm: '', situacao: 'LOCAL' }));
      void repositorio
        .gravarPreferenciaDeAgua(p)
        .then((gravada) => { if (mudancasNaAgua.current === minha) setPreferenciaDeAguaLocal(gravada); })
        .catch(() => undefined);
      if (envioAgendado.current) clearTimeout(envioAgendado.current);
      envioAgendado.current = setTimeout(() => void sincronizar(), ESPERA_APOS_GRAVAR_MS);
    },
    [repositorio, sincronizar],
  );
  const preferenciaDeAgua = useMemo<PreferenciaDeAgua>(
    () => (preferenciaDeAguaLocal ? { recipientes: preferenciaDeAguaLocal.recipientes, metaMl: preferenciaDeAguaLocal.metaMl, metaDoTreinadorMl: preferenciaDeAguaLocal.metaDoTreinadorMl ?? null } : PREFERENCIA_DE_FABRICA),
    [preferenciaDeAguaLocal],
  );

  const agendarEnvio = useCallback(() => {
    if (envioAgendado.current) clearTimeout(envioAgendado.current);
    envioAgendado.current = setTimeout(() => void sincronizar(), ESPERA_APOS_GRAVAR_MS);
  }, [sincronizar]);

  // Sem `esquecerGravados`: série com rascunho é pulada, e o digitado tem de continuar na tela.
  const desfazerMarcacoes = useCallback(
    async (gravadas: readonly RegistroLocal[]) => {
      try {
        await Promise.all(gravadas.map((g) => repositorio.desfazerMarcacao(g)));
      } finally {
        await recarregarRegistros();
        agendarEnvio();
      }
    },
    [repositorio, recarregarRegistros, agendarEnvio],
  );

  // Copia o arquivo para a pasta privada do usuário e põe na fila de mídia (o envio espera a sessão concluída ser aceita).
  const guardarEnfileirandoMidia = useCallback(
    async (sessaoConcluidaId: string, midia: NovaMidia): Promise<MidiaPendente> => {
      const uriLocal = await guardarMidiaLocal(usuarioId, midia.uriLocal, midia.tipo, midia.arquivo);
      return repositorio.adicionarMidia({ sessaoConcluidaId, tipo: midia.tipo, uriLocal, tamanho: midia.tamanho, duracaoSegundos: midia.duracaoSegundos ?? null });
    },
    [repositorio, usuarioId],
  );

  const concluirTreino = useCallback(
    async (dados: DadosDaConclusao): Promise<ResultadoDaConclusao> => {
      if (!retornoRef.current) return { ok: false, problemas: { geral: RETORNO_DESLIGADO } };
      const agora = new Date();
      // Sem `inicioEm` explícito vale o início deste aparelho, desde que o servidor o aceite (hoje ou a véspera da data do treino):
      // um treino lançado no dia seguinte não trava na conclusão por um início que o aluno nem digitou.
      let inicioEm = dados.inicioEm;
      if (inicioEm === undefined) {
        const local = await repositorio.inicioDoTreino(chaveDoInicioDoTreino(dados.planoVersaoId, dados.sessaoUid, dados.data));
        inicioEm = local && inicioDoTreinoValido(local, dados.data, agora) ? local : null;
      }
      const validacao = validarConclusao({
        data: dados.data,
        hoje: hojeIso(),
        resultado: dados.resultado,
        duracaoSegundos: dados.duracaoSegundos,
        comentario: dados.comentario,
        nome: dados.nome,
        esforco: dados.esforco,
        inicioEm,
        agora,
      });
      if (!validacao.valida) return { ok: false, problemas: validacao.problemas };
      const doData = problemaDeData(dados.data);
      if (doData) return { ok: false, problemas: doData };
      if (!podeGravarNoTreino(pacote?.pacote, dados)) return { ok: false, problemas: { geral: SO_TERMINAR } };
      // D1 (21/12): sem série marcada não conclui, a não ser a sessão só-guia. Lido agora, do aparelho e do servidor: o
      // "Salvar" acabou de marcar as preenchidas e o estado da tela ainda não as tem. O servidor confere de novo.
      const plano = pacote?.pacote.treino;
      const daVersao = plano?.versaoId === dados.planoVersaoId ? todasAsSessoes(plano.conteudo).find((x) => x.uid === dados.sessaoUid) : undefined;
      const metodologia = plano?.conteudo.metodologia?.configuracao;
      // Só pela sessão, como o servidor: anotar o aquecimento de uma sessão só-guia não a faz contar como treino com carga.
      const soGuia = !!daVersao && sessaoSoGuia(daVersao, metodologia);
      const locais = await repositorio.listarSessoesConcluidas();
      // A que já está concluída só é atualizada (comentário, esforço): não pede série de novo.
      const jaConcluida = !!conclusaoDe(fundirConclusoes(locais, conclusoesDoServidor), dados.planoVersaoId, dados.sessaoUid, dados.data)?.concluida;
      if (!soGuia && !jaConcluida && !treinoTemSerieMarcada(fundirComServidor(await repositorio.listar(), doServidor), dados, daVersao, metodologia)) {
        return { ok: false, problemas: { geral: `${MOTIVO_SEM_SERIES} para concluir o treino.` } };
      }
      // A mídia é conferida antes de gravar a conclusão: nada fica pela metade. Concluir de novo o mesmo treino conta o que já
      // está na fila dele (o mesmo registro), para não passar de 4 fotos nem de um vídeo.
      const novas = dados.midias ?? [];
      const existente = locais.find((c) => chaveDaSessaoConcluida(c) === chaveDaSessaoConcluida(dados));
      const jaNaFila = existente ? (await repositorio.listarMidias()).filter((m) => m.sessaoConcluidaId === existente.id) : [];
      const jaNoTreino = { fotos: jaNaFila.filter((m) => m.tipo === 'FOTO').length, video: jaNaFila.some((m) => m.tipo === 'VIDEO') };
      for (const m of novas) {
        const problema = validarMidia(m, jaNoTreino);
        if (problema) return { ok: false, problemas: { midia: problema } };
        if (m.tipo === 'FOTO') jaNoTreino.fotos++;
        else jaNoTreino.video = true;
      }
      const registro = await repositorio.registrarSessaoConcluida({
        planoVersaoId: dados.planoVersaoId,
        sessaoUid: dados.sessaoUid,
        data: validacao.registro.data,
        concluida: true,
        resultado: validacao.registro.resultado,
        duracaoSegundos: validacao.registro.duracaoSegundos,
        comentario: validacao.registro.comentario,
        nome: validacao.registro.nome,
        inicioEm: validacao.registro.inicioEm,
        esforco: validacao.registro.esforco,
        soGuia,
      });
      let naoAdicionadas = 0;
      for (const m of novas) {
        // Um arquivo ilegível (copia falhou) não derruba a conclusão, mas a tela precisa saber que ele não entrou.
        const entrou = await guardarEnfileirandoMidia(registro.id, m).then(() => true, () => false);
        if (!entrou) naoAdicionadas++;
      }
      await recarregarRegistros();
      agendarEnvio();
      return naoAdicionadas ? { ok: true, registro, midiasNaoAdicionadas: naoAdicionadas } : { ok: true, registro };
    },
    [repositorio, recarregarRegistros, agendarEnvio, guardarEnfileirandoMidia, pacote, doServidor, conclusoesDoServidor],
  );

  const reabrirTreino = useCallback(
    async (treino: ChaveDoTreino): Promise<ResultadoDaConclusao> => {
      if (!retornoRef.current) return { ok: false, problemas: { geral: RETORNO_DESLIGADO } };
      const doData = problemaDeData(treino.data);
      if (doData) return { ok: false, problemas: doData };
      const fundidas = fundirConclusoes(await repositorio.listarSessoesConcluidas(), conclusoesDoServidor);
      const atual = conclusaoDe(fundidas, treino.planoVersaoId, treino.sessaoUid, treino.data);
      if (!atual?.concluida) return { ok: false, problemas: { geral: 'Este treino não está concluído.' } };
      const registro = await repositorio.registrarSessaoConcluida({
        planoVersaoId: treino.planoVersaoId,
        sessaoUid: treino.sessaoUid,
        data: treino.data,
        concluida: false,
        resultado: null,
        duracaoSegundos: null,
        comentario: atual.comentario,
        // Reabrir não apaga o que o aluno escreveu no Salvar: só a conclusão (resultado e duração) volta a ser nula.
        nome: atual.nome ?? null,
        inicioEm: atual.inicioEm ?? null,
        esforco: atual.esforco ?? null,
      });
      await recarregarRegistros();
      agendarEnvio();
      return { ok: true, registro };
    },
    [repositorio, recarregarRegistros, agendarEnvio, conclusoesDoServidor],
  );

  const iniciarTreino = useCallback(
    async (treino: ChaveDoTreino): Promise<string | null> => {
      if (!retornoRef.current || !podeGravarNoTreino(pacote?.pacote, treino)) return null;
      const chave = chaveDoInicioDoTreino(treino.planoVersaoId, treino.sessaoUid, treino.data);
      try {
        const instante = await repositorio.marcarInicioDoTreino(chave, new Date().toISOString());
        setInicios((antes) => (antes[chave] === instante ? antes : { ...antes, [chave]: instante }));
        return instante;
      } catch {
        return null;
      }
    },
    [repositorio, pacote],
  );

  const salvarCardio = useCallback(
    async (dados: DadosCardio) => {
      // Tudo conferido antes de gravar. Remover não confere a data (o "Mover para hoje" apaga em data futura).
      if (!vinculoValido(dados)) throw new Error('Cardio do plano incompleto.');
      const problema = dados.removido ? null : erroDaData(dados.data, hojeDoCiclo());
      if (problema) throw new Error(problema);
      if (!dados.removido && !podeGravarNoTreino(pacote?.pacote, dados)) throw new ErroApi(409, 'PLANO_NOVO', SO_TERMINAR);
      // O ✓ (marcar ou desmarcar) primeiro, pelo mesmo caminho da série: se ele falhar, nada do cardio é gravado.
      const serie = ehDoPlano(dados) ? serieDoCardio(dados, fundirComServidor(await repositorio.listar(), doServidor)) : null;
      if (serie) await registrar(serie);
      const registro = await repositorio.registrarCardio(dados);
      await recarregarRegistros();
      agendarEnvio();
      return registro;
    },
    [repositorio, doServidor, registrar, recarregarRegistros, agendarEnvio, pacote],
  );

  const definirCardioEmAndamento = useCallback(
    async (emAndamento: CardioEmAndamento | null) => {
      setCardioEmAndamento(emAndamento);
      await repositorio.salvarCardioEmAndamento(emAndamento);
    },
    [repositorio],
  );

  const moverTreinoParaHoje = useCallback(
    async (treino: ChaveDoTreino): Promise<{ ok: true; movidas: number } | { ok: false; motivo: string }> => {
      const hoje = hojeIso();
      if (treino.data <= hoje) return { ok: false, motivo: 'Este treino já está em hoje ou em uma data passada.' };
      const { desmarcar, novos, inicioEm } = registrosParaMoverParaHoje(fundirComServidor(await repositorio.listar(), doServidor), treino, hoje);
      // Primeiro marca hoje, depois desmarca a data futura: se algo falhar no meio, nenhuma série se perde.
      for (const n of novos) await repositorio.registrar(n);
      for (const s of desmarcar) await repositorio.registrar(s);
      const cardios = cardiosParaMoverParaHoje(fundirCardios(await repositorio.listarCardios(), cardiosRemotos), treino, hoje);
      for (const c of [...cardios.novos, ...cardios.removidos]) await repositorio.registrarCardio(c);
      for (const uid of new Set(desmarcar.map((s) => s.exercicioUid))) {
        const velha = cargas[`${uid}|${treino.data}`];
        if (velha != null && cargas[`${uid}|${hoje}`] == null) setCargas(await repositorio.salvarCargaDeTrabalho(uid, hoje, velha));
        if (velha != null) setCargas(await repositorio.salvarCargaDeTrabalho(uid, treino.data, null));
      }
      if (retornoRef.current && inicioEm && inicioDoTreinoValido(inicioEm, hoje, new Date())) {
        const chave = chaveDoInicioDoTreino(treino.planoVersaoId, treino.sessaoUid, hoje);
        await repositorio.marcarInicioDoTreino(chave, inicioEm).then((i) => setInicios((antes) => (antes[chave] ? antes : { ...antes, [chave]: i }))).catch(() => undefined);
      }
      await recarregarRegistros();
      agendarEnvio();
      return { ok: true, movidas: desmarcar.length };
    },
    [repositorio, doServidor, cardiosRemotos, cargas, recarregarRegistros, agendarEnvio],
  );

  const descartarTreino = useCallback(
    async (treino: ChaveDoTreino): Promise<ResultadoDoDescarte> => {
      if (!retornoRef.current) return { ok: false, motivo: RETORNO_DESLIGADO };
      const locais = await repositorio.listarSessoesConcluidas();
      if (conclusaoDe(fundirConclusoes(locais, conclusoesDoServidor), treino.planoVersaoId, treino.sessaoUid, treino.data)?.concluida) {
        return { ok: false, motivo: 'Este treino já foi concluído. Reabra antes de descartar.' };
      }
      // As séries do servidor que este aparelho não tem também saem (`fundirComServidor`): o "apagar" é um registro novo, `concluida: false`.
      const series = seriesParaDesmarcar(fundirComServidor(await repositorio.listar(), doServidor), treino);
      for (const s of series) await repositorio.registrar(s);
      for (const c of cardiosParaDescartar(fundirCardios(await repositorio.listarCardios(), cardiosRemotos), treino)) await repositorio.registrarCardio(c);
      await descartarRascunhos(chavesDoTreino(rascunhosRef.current, treino));
      const notas = await repositorio.apagarNotasDoTreino(treino);
      const chave = chaveDoInicioDoTreino(treino.planoVersaoId, treino.sessaoUid, treino.data);
      await repositorio.apagarInicioDoTreino(chave);
      setInicios((antes) => Object.fromEntries(Object.entries(antes).filter(([k]) => k !== chave)));
      const conclusao = locais.find((c) => chaveDaSessaoConcluida(c) === chaveDaSessaoConcluida(treino));
      if (conclusao) for (const m of await repositorio.removerMidiasDaSessao(conclusao.id)) apagarMidiaLocal(m.uriLocal);
      await recarregarRegistros();
      agendarEnvio();
      return { ok: true, series: series.length, notas };
    },
    [repositorio, recarregarRegistros, agendarEnvio, conclusoesDoServidor, doServidor, cardiosRemotos, descartarRascunhos],
  );

  const descartarAndamento = useCallback(
    async (treino: ChaveDoTreino): Promise<{ ok: true } | { ok: false; motivo: string }> => {
      if (!retornoRef.current) return { ok: false, motivo: RETORNO_DESLIGADO };
      const locais = await repositorio.listarSessoesConcluidas();
      if (conclusaoDe(fundirConclusoes(locais, conclusoesDoServidor), treino.planoVersaoId, treino.sessaoUid, treino.data)?.concluida) {
        return { ok: false, motivo: 'Este treino já foi concluído.' };
      }
      // Só o andamento sai: o que já estava preenchido é salvo antes da marca, senão ele reabriria o treino depois.
      const doTreino = new Set(chavesDoTreino(rascunhosRef.current, treino));
      await salvarPreenchidas((ref) => doTreino.has(chaveDoRascunhoDaSerie(ref)));
      const chave = chaveDoInicioDoTreino(treino.planoVersaoId, treino.sessaoUid, treino.data);
      const marca = chaveDoDescarteDoTreino(treino.planoVersaoId, treino.sessaoUid, treino.data);
      // Depois de toda série deste treino (o `alteradoEm` pode estar um tico à frente do relógio): só atividade nova o reabre.
      const ultima = (await repositorio.listar())
        .filter((r) => r.planoVersaoId === treino.planoVersaoId && r.sessaoUid === treino.sessaoUid && r.data === treino.data)
        .map((r) => r.alteradoEm).sort().at(-1);
      const instante = proximoInstante(new Date(), ultima);
      await repositorio.apagarInicioDoTreino(chave);
      // O depósito dos inícios nunca sobrescreve: um segundo descarte no mesmo dia troca a marca apagando antes.
      await repositorio.apagarInicioDoTreino(marca);
      await repositorio.marcarInicioDoTreino(marca, instante);
      setInicios((antes) => ({ ...Object.fromEntries(Object.entries(antes).filter(([k]) => k !== chave)), [marca]: instante }));
      return { ok: true };
    },
    [repositorio, conclusoesDoServidor, salvarPreenchidas],
  );

  const salvarNotaDoExercicio = useCallback(
    async (dados: DadosDaNota): Promise<ResultadoDaNota> => {
      if (!retornoRef.current) return { ok: false, problema: NOTA_DESLIGADA };
      const validacao = validarNota(dados.texto);
      if (!validacao.valida) return { ok: false, problema: validacao.problema };
      if (!podeRegistrarEm(dados.data, hojeIso())) return { ok: false, problema: 'Esta data está fora do período aceito.' };
      await repositorio.registrarNota({ ...dados, texto: validacao.texto });
      await recarregarRegistros();
      agendarEnvio();
      return { ok: true };
    },
    [repositorio, recarregarRegistros, agendarEnvio],
  );

  const adicionarMidia = useCallback(
    async (sessaoConcluidaId: string, midia: NovaMidia): Promise<ResultadoDaMidia> => {
      if (!retornoRef.current) return { ok: false, problema: MIDIA_DESLIGADA };
      const doTreino = (await repositorio.listarMidias()).filter((m) => m.sessaoConcluidaId === sessaoConcluidaId);
      const problema = validarMidia(midia, { fotos: doTreino.filter((m) => m.tipo === 'FOTO').length, video: doTreino.some((m) => m.tipo === 'VIDEO') });
      if (problema) return { ok: false, problema };
      const item = await guardarEnfileirandoMidia(sessaoConcluidaId, midia);
      await recarregarRegistros();
      void enviarMidias();
      return { ok: true, midia: item };
    },
    [repositorio, guardarEnfileirandoMidia, recarregarRegistros, enviarMidias],
  );

  const reenviarMidia = useCallback(
    async (id: string): Promise<boolean> => {
      const voltou = await repositorio.reenviarMidia(id);
      await recarregarRegistros();
      if (voltou) void enviarMidias();
      return voltou;
    },
    [repositorio, recarregarRegistros, enviarMidias],
  );

  const removerMidia = useCallback(
    async (id: string): Promise<void> => {
      const saiu = await repositorio.removerMidia(id);
      if (saiu) apagarMidiaLocal(saiu.uriLocal);
      await recarregarRegistros();
    },
    [repositorio, recarregarRegistros],
  );

  const apagarMidiaEnviada = useCallback(
    async (sessaoConcluidaId: string, midiaId: string): Promise<void> => {
      await meu(() => apagarMidiaDaSessao(sessaoConcluidaId, midiaId));
      // O registro local (enviado) ainda ocupava a vaga deste treino.
      await removerMidia(midiaId);
      void baixarSessoesConcluidas();
    },
    [meu, removerMidia, baixarSessoesConcluidas],
  );

  const salvarCargaDeTrabalho = useCallback(
    async (exercicioUid: string, data: string, carga: number | null) => {
      setCargas(await repositorio.salvarCargaDeTrabalho(exercicioUid, data, carga));
    },
    [repositorio],
  );

  // Duas voltas: um ciclo já em andamento pode ter começado antes do último registro.
  const enviarAntesDeSair = useCallback(async () => {
    await sincronizar();
    await sincronizar();
    await enviarMidias();
  }, [sincronizar, enviarMidias]);

  const tentarDeNovo = useCallback(async () => {
    // Sem nada para enviar, só a chamada leve diz se a internet voltou.
    void conferirConexao();
    await repositorio.reenviarFalhas();
    setAparelhos(await repositorio.lerAparelhos());
    await sincronizar();
  }, [repositorio, sincronizar]);

  const valor = useMemo<ValorAluno>(() => {
    const todos = fundirComServidor(registros, doServidor);
    const indice = new Map(todos.map((r) => [`${r.planoVersaoId}|${r.serieUid}|${r.data}`, r]));
    // Com a chave desligada o aluno não vê conclusão nem total, mesmo que sobre algo em memória.
    const conclusoesFundidas = retornoHabilitado ? fundirConclusoes(conclusoesLocais, conclusoesDoServidor) : [];
    return {
      atualizacao,atualizarAtualizacao,
      descanso, iniciarDescanso, reservarDescanso, cancelarDescansoDe, ajustarDescanso, pularDescanso,
      repositorio,
      escolhida,
      escolherPasta,
      pacote,
      mobilidade,
      demonstracoes,
      carregando,
      erroPacote,
      pacoteRecusado,
      registros: todos,
      carregarSemanaDoServidor,
      semanaDoAparelho,
      registroDe: (v, s, d) => indice.get(`${v}|${s}|${d}`),
      cargasDeTrabalho: cargas,
      rascunhosDeSerie: rascunhos,
      salvarRascunhoDaSerie,
      salvarPreenchidas,
      descartarRascunhos,
      marcasDeMobilidade: fundirMarcas(mobilidadeLocal, marcasDoServidor),
      mobilidadeNoAparelho: mobilidadeLocal,
      marcarMobilidade,
      aguaPorDia: fundirAgua(aguaLocal, aguaDoServidor),
      aguaNoAparelho: aguaLocal,
      falhasDeAgua: aguaLocal.filter((r) => r.situacao === 'FALHOU'),
      marcarAgua,
      relatarDor,
      preferenciaDeAgua,
      definirPreferenciaDeAgua,
      marcacaoDaDieta,
      marcacoesNoAparelho: marcacoesLocais,
      cardios: fundirCardios(cardiosLocais, cardiosRemotos).filter((c) => !c.removido),
      cardiosNoAparelho: cardiosLocais,
      falhasDeCardio: cardiosLocais.filter((c) => c.situacao === 'FALHOU'),
      salvarCardio,
      cardioEmAndamento,
      definirCardioEmAndamento,
      concluirTreino,
      reabrirTreino,
      iniciarTreino,
      recusaDeComecar,
      moverTreinoParaHoje,
      descartarTreino,
      descartarAndamento,
      notaDoExercicio: (v, e, d) => (retornoHabilitado ? notasLocais.find((n) => chaveDaNota(n) === chaveDaNota({ planoVersaoId: v, exercicioUid: e, data: d }))?.texto ?? null : null),
      vistoDaNota: (v, e, d) => {
        if (!retornoHabilitado) return null;
        const chave = chaveDaNota({ planoVersaoId: v, exercicioUid: e, data: d });
        return vistoDaNotaDe(notasLocais.find((n) => chaveDaNota(n) === chave)?.texto, notasDoServidor.find((n) => chaveDaNota(n) === chave));
      },
      ultimaNotaDoExercicio: (exercicioId, antesDe) => (retornoHabilitado ? ultimaNotaDe(exercicioId, ultimasNotas, notasLocais, antesDe) : null),
      salvarNotaDoExercicio,
      notasNoAparelho: retornoHabilitado ? notasLocais : [],
      midias: retornoHabilitado ? midiasLocais : [],
      midiasNaFila: retornoHabilitado ? midiasLocais.filter((m) => m.estado === 'aguardando' || m.estado === 'enviando').length : 0,
      adicionarMidia,
      reenviarMidia,
      removerMidia,
      apagarMidiaEnviada,
      sessaoConcluidaDe: (v, s, d) => conclusaoDe(conclusoesFundidas, v, s, d),
      totalConcluidos: retornoHabilitado ? totalDeConcluidos(totalDoServidor, conclusoesDoServidor, conclusoesLocais) : null,
      conclusoes: conclusoesFundidas,
      conclusoesDoServidor,
      conclusoesDoServidorLidas: conclusoesLidas,
      inicioDoTreino: (v, s, d) => inicios[chaveDoInicioDoTreino(v, s, d)] ?? null,
      iniciosDoTreino: inicios,
      sessoesConcluidasNoAparelho,
      falhasDeConclusao,
      pendentes,
      falhas: registros.filter((r) => r.situacao === 'FALHOU'),
      falhasDeMobilidade: mobilidadeLocal.filter((r) => r.situacao === 'FALHOU'),
      envio,
      mensagemEnvio,
      online,
      registrar,
      desfazerMarcacoes,
      placasPorExercicio: placas.porExercicio,
      placasDoExercicio: (exercicioId) => placasDe(placas.porExercicio, exercicioId),
      definirPlacas,
      salvarCargaDeTrabalho,
      aparelhos,
      alterarAparelhos,
      resolverConflitoDoAparelho,
      falhasDeAparelhos: aparelhos.filter((a) => a.situacao === 'FALHOU'),
      sincronizarAgora: sincronizar,
      enviarAntesDeSair,
      tentarDeNovo,
      atualizarPlano,
    };
  }, [cardiosLocais, cardiosRemotos, salvarCardio, cardioEmAndamento, definirCardioEmAndamento, aparelhos, alterarAparelhos, resolverConflitoDoAparelho, placas, definirPlacas, atualizacao,atualizarAtualizacao,descanso, iniciarDescanso, reservarDescanso, cancelarDescansoDe, ajustarDescanso, pularDescanso, repositorio, escolhida, escolherPasta, pacote, mobilidade, demonstracoes, carregando, erroPacote, pacoteRecusado, registros, doServidor, mobilidadeLocal, marcasDoServidor, marcarMobilidade, aguaLocal, aguaDoServidor, marcarAgua, relatarDor, preferenciaDeAgua, definirPreferenciaDeAgua, marcacaoDaDieta, marcacoesLocais, conclusoesLocais, conclusoesDoServidor, conclusoesLidas, totalDoServidor, inicios, retornoHabilitado, sessoesConcluidasNoAparelho, falhasDeConclusao, concluirTreino, reabrirTreino, iniciarTreino, recusaDeComecar, moverTreinoParaHoje, descartarTreino, descartarAndamento, notasLocais, ultimasNotas, notasDoServidor, midiasLocais, salvarNotaDoExercicio, adicionarMidia, reenviarMidia, removerMidia, apagarMidiaEnviada, carregarSemanaDoServidor, semanaDoAparelho, cargas, pendentes, envio, mensagemEnvio, online, registrar, desfazerMarcacoes, salvarCargaDeTrabalho, rascunhos, salvarRascunhoDaSerie, salvarPreenchidas, descartarRascunhos, sincronizar, tentarDeNovo, atualizarPlano, enviarAntesDeSair]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useAluno(): ValorAluno {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useAluno fora do AlunoProvider');
  return valor;
}

const SEM_APARELHOS = { aparelhos: [] as AparelhoLocal[], alterar: async () => undefined, resolverConflito: async () => undefined, painel: null };

/** A memória de aparelhos; fora do `AlunoProvider` ("ver como o aluno") fica vazia e nada é gravado. */
export function useAparelhosDoAluno(): {
  aparelhos: AparelhoLocal[];
  alterar: ValorAluno['alterarAparelhos'];
  resolverConflito: ValorAluno['resolverConflitoDoAparelho'];
  painel: PacoteSalvo['pacote'] | null;
} {
  const valor = useContext(Contexto);
  return valor ? { aparelhos: valor.aparelhos, alterar: valor.alterarAparelhos, resolverConflito: valor.resolverConflitoDoAparelho, painel: valor.pacote?.pacote ?? null } : SEM_APARELHOS;
}

/** Atalho da tela do exercício: a escolha de placas dele e como mudá-la (sem `exercicioId` não há preferência). */
export function usePlacasDoExercicio(exercicioId: string | null | undefined) {
  const { placasDoExercicio, definirPlacas } = useAluno();
  return {
    ...placasDoExercicio(exercicioId),
    definir: (mudanca: MudancaDePlacas): Promise<ResultadoDasPlacas> => definirPlacas(exercicioId ?? '', mudanca),
  };
}
